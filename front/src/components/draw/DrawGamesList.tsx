/**
 * DrawGamesList.tsx
 * 대진표 게임 리스트 컴포넌트
 *
 * DrawCreateModal과 DrawViewModal에서 공통으로 사용하는
 * 게임 리스트 렌더링 로직을 분리한 재사용 가능한 컴포넌트
 */

import React from "react";
import type { DrawGame } from "../../services/drawService";
import {
  groupGamesByRound,
  getSortedRounds,
  getRosterFromGames,
  getRestingPlayers,
} from "../../utils/DrawFormatUtils";
import { isNotEmpty, isScoreSet } from "../../utils/isEmpty";
import { Trash2Icon } from "../common/Icons";
import { cn } from "../../lib/utils";

export interface DrawGamesListProps {
  /** 대진표 게임 목록 */
  games: DrawGame[];
  /** 참가 인원수 (라운드당 게임 수 계산용) */
  playerCount?: number;
  /** 코트 수 (지정 시 해당 값 우선 적용) */
  numberOfCourts?: number | null;
  /** 편집 모드 활성화 여부 (DrawViewModal에서 결과 입력 시 사용) */
  isEditMode?: boolean;
  /** 스코어 변경 핸들러 (편집 모드에서 사용) */
  onScoreChange?: (matchId: number, team: "A" | "B", value: string) => void;
  /** 매치별 스코어 임시 저장 Map (편집 모드에서 사용) */
  matchScores?: Map<number, { teamAScore: string; teamBScore: string }>;
  /** 결과 초기화 핸들러 (편집 모드에서 사용) */
  onResetResult?: (matchId: number) => void;
  /** 컨테이너 className 오버라이드 */
  className?: string;
}

/**
 * DrawGamesList 컴포넌트
 * 대진표의 게임 목록을 라운드별로 그룹화하여 표시합니다.
 *
 * 색상: 프로젝트 CSS 변수 사용 (--color-bg-*, --color-text-*, --color-primary)
 * shadcn 색상(--secondary 등)은 테마 충돌로 사용하지 않음
 */
const DrawGamesList: React.FC<DrawGamesListProps> = ({
  games,
  playerCount,
  numberOfCourts,
  isEditMode = false,
  onScoreChange,
  matchScores,
  onResetResult,
  className,
}) => {
  // 라운드별로 그룹화 (인원수 기반으로 라운드당 게임 수 계산)
  const gamesByRound = groupGamesByRound(games, playerCount, numberOfCourts);
  const sortedRounds = getSortedRounds(gamesByRound);
  // 선착순 대진처럼 인원이 코트 수의 배수가 아닐 때 라운드별 휴식자를 표시한다.
  const roster = getRosterFromGames(games);

  return (
    <div className={cn("flex flex-col gap-2 overflow-y-auto pr-1 flex-1 min-h-0", className)}>
      {sortedRounds.map((round) => {
        const resting = getRestingPlayers(roster, gamesByRound[round]);
        return (
        <div key={round} className="flex flex-col gap-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-base font-bold text-[var(--color-primary)] py-1 border-b-2 border-[var(--color-primary)] min-w-[80px] max-[768px]:text-sm max-[768px]:min-w-[70px]">
              라운드 {round}
            </span>
            {resting.length > 0 && (
              <span className="text-sm text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] rounded-full px-2 py-0.5 max-[768px]:text-xs">
                휴식 {resting.join(", ")}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1">
            {gamesByRound[round].map((game) => {
              const matchId = game.matchId;
              const scores = matchId ? matchScores?.get(matchId) : undefined;
              const hasExistingResult =
                isScoreSet(game.teamAScore) &&
                isScoreSet(game.teamBScore) &&
                (game.teamAScore !== 0 || game.teamBScore !== 0);

              const displayTeamAScore =
                isEditMode && scores?.teamAScore !== undefined
                  ? scores.teamAScore
                  : isScoreSet(game.teamAScore) && game.teamAScore !== undefined
                  ? game.teamAScore.toString()
                  : "";
              const displayTeamBScore =
                isEditMode && scores?.teamBScore !== undefined
                  ? scores.teamBScore
                  : isScoreSet(game.teamBScore) && game.teamBScore !== undefined
                  ? game.teamBScore.toString()
                  : "";

              const teamANames = game.teamA.join(", ");
              const teamBNames = game.teamB.join(", ");

              const isTeamAWinner = !isEditMode && game.result === "TEAM_A_WIN";
              const isTeamBWinner = !isEditMode && game.result === "TEAM_B_WIN";
              const isDraw = !isEditMode && game.result === "DRAW";
              const hasResult = isTeamAWinner || isTeamBWinner || isDraw;

              /** 팀 이름 칩.
               *  여백(px/py)은 승패와 상관없이 늘 같게 준다. 예전에는 승자와
               *  무승부에만 px-1.5 를 붙여서, 어느 쪽이 이겼느냐에 따라 이름이
               *  좌우로 6px 씩 밀렸다. 같은 라운드의 두 게임을 위아래로 보면
               *  이름 칸이 어긋나 보이던 원인이다.
               *  색은 "승자를 띄우는" 게 아니라 "패자를 물리는" 쪽으로 준다.
               *  초록 글씨는 검은 글씨보다 약해서, 승자만 초록으로 칠하면
               *  오히려 패자가 더 진하게 읽힌다. */
              const teamClass = (outcome: "win" | "lose" | "draw" | null) =>
                cn(
                  "rounded px-1.5 py-0.5 text-base whitespace-nowrap overflow-hidden text-ellipsis min-w-0",
                  "max-[768px]:text-sm max-[359px]:text-xs",
                  outcome === "win" &&
                    "bg-[var(--color-emerald)] text-white font-bold",
                  outcome === "draw" && "bg-amber-100 text-amber-800 font-bold",
                  // 패배에는 색을 주지 않는다. 로즈 계열을 넣어 봤는데 승/무/패가
                  // 전부 칠해지니 산만하고 승자가 안 튄다. 물러나 있는 쪽이 낫다.
                  outcome === "lose" &&
                    "font-medium text-[var(--color-text-secondary)]",
                  outcome === null && "font-medium text-[var(--color-text-primary)]",
                );

              const outcomeA = !hasResult
                ? null
                : isDraw
                ? "draw"
                : isTeamAWinner
                ? "win"
                : "lose";
              const outcomeB = !hasResult
                ? null
                : isDraw
                ? "draw"
                : isTeamBWinner
                ? "win"
                : "lose";

              /** 스코어도 이름과 같은 색을 입는다. 승/무 글자 칩을 따로 붙여 봤더니
               *  좁은 화면(아이폰 16 등)에서 "세 글자 이름 + 칩" 이 들어가면서
               *  이름이 잘렸다. 글자를 늘리는 대신 이미 자리를 차지하고 있는
               *  스코어에 같은 강조를 줘서 한 덩어리로 읽히게 한다. */
              const scoreClass = (outcome: typeof outcomeA) =>
                cn(
                  "rounded px-1 py-0.5 min-w-[20px] text-center text-base font-bold",
                  "max-[768px]:text-sm max-[359px]:text-xs",
                  outcome === "win" && "bg-[var(--color-emerald)] text-white",
                  outcome === "draw" && "bg-amber-100 text-amber-800",
                  (outcome === "lose" || outcome === null) &&
                    "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]",
                );

              return (
                <div
                  key={game.gameNo}
                  className={cn(
                    "grid items-center gap-1 px-2 py-1 rounded border-l-[3px] border-l-transparent",
                    // 기본 배경: 프로젝트 CSS 변수 사용
                    // 결과가 있어도 행 배경은 그대로 둔다. 행까지 초록으로 깔면
                    // 승자 강조가 배경에 묻혀 누가 이겼는지 안 보인다.
                    "bg-[var(--color-bg-secondary)]",
                    // 편집 모드: 3컬럼, 읽기 모드: 2컬럼
                    isEditMode ? "grid-cols-[auto_1fr_auto]" : "grid-cols-[auto_1fr]",
                    // border-left 색상 (승리: 에메랄드, 무승부: 앰버)
                    (isTeamAWinner || isTeamBWinner) && "border-l-[var(--color-emerald)]",
                    isDraw && "border-l-amber-500",
                    // 반응형
                    "max-[768px]:px-1.5 max-[768px]:gap-0.5",
                  )}
                >
                  {/* 게임 번호 */}
                  <span className="text-sm font-bold text-[var(--color-text-secondary)] min-w-[35px] text-left max-[359px]:text-xs max-[359px]:min-w-[30px]">
                    게임{game.gameNo}
                  </span>

                  {/* 게임 내용: 팀A [스코어] : [스코어] 팀B */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-0.5 min-w-0">
                    {/* 팀 A 섹션 */}
                    <div className="flex items-center gap-1 justify-end min-w-0">
                      <span className={teamClass(outcomeA)}>{teamANames}</span>
                      {matchId && (
                        <>
                          {isEditMode ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              max="7"
                              className="w-7 px-1 py-0.5 text-center text-base font-bold border border-[var(--color-text-primary)] rounded bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] outline-none max-[768px]:w-6 max-[768px]:text-sm max-[359px]:w-5 max-[359px]:text-xs"
                              value={displayTeamAScore}
                              onChange={(e) =>
                                onScoreChange?.(matchId, "A", e.target.value)
                              }
                              placeholder="0"
                            />
                          ) : hasExistingResult ? (
                            <span className={scoreClass(outcomeA)}>
                              {displayTeamAScore}
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>

                    {/* 구분자 */}
                    <span className="text-[var(--color-text-tertiary)] font-bold px-0.5 shrink-0">:</span>

                    {/* 팀 B 섹션 */}
                    <div className="flex items-center gap-1 justify-start min-w-0">
                      {matchId && (
                        <>
                          {isEditMode ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              max="7"
                              className="w-7 px-1 py-0.5 text-center text-base font-bold border border-[var(--color-text-primary)] rounded bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] outline-none max-[768px]:w-6 max-[768px]:text-sm max-[359px]:w-5 max-[359px]:text-xs"
                              value={displayTeamBScore}
                              onChange={(e) =>
                                onScoreChange?.(matchId, "B", e.target.value)
                              }
                              placeholder="0"
                            />
                          ) : hasExistingResult ? (
                            <span className={scoreClass(outcomeB)}>
                              {displayTeamBScore}
                            </span>
                          ) : null}
                        </>
                      )}
                      <span className={teamClass(outcomeB)}>{teamBNames}</span>
                    </div>
                  </div>

                  {/* 편집 모드: 리셋 버튼 */}
                  {isEditMode && (
                    <div className="min-w-[28px] flex justify-end items-center">
                      {matchId && onResetResult ? (
                        <button
                          type="button"
                          className={cn(
                            "p-1 bg-transparent border-none rounded cursor-pointer inline-flex items-center justify-center transition-colors",
                            "text-[var(--color-text-tertiary)]",
                            "hover:text-red-600 hover:bg-red-50",
                            "active:scale-95",
                            "disabled:cursor-default",
                            !(hasExistingResult && isNotEmpty(game.result)) && "invisible pointer-events-none"
                          )}
                          onClick={() => onResetResult(matchId)}
                          title="결과 삭제"
                          disabled={!hasExistingResult || !isNotEmpty(game.result)}
                        >
                          <Trash2Icon size={14} />
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        );
      })}
    </div>
  );
};

export default DrawGamesList;
