import React from "react";
import { useAwardWinners } from "../../contexts/AwardWinnersContext";
import { awardService, type TierName } from "../../services/awardService";
import type { AwardType } from "../../types/club";

/**
 * 어워드 타입별 라벨.
 *
 * 아이콘은 뺐다. 1.05em 아이콘이 칩 높이를 글자 줄 박스(1em)보다 높게
 * 끌어올려서 글자가 위로 붙어 보였고, 불꽃·트로피·달력의 잉크 비율이
 * 서로 달라 같은 크기로 지정해도 불꽃만 작아 보였다. 아이콘을 빼니
 * 칩 폭이 108px → 89px 로 줄어 360px 폰의 2단 참가자 목록에도 들어간다.
 */
const AWARD_CONFIG: Record<AwardType, { label: string }> = {
  ATTENDANCE: { label: "참여왕" },
  POINTS: { label: "승점왕" },
  BOOKING: { label: "예약왕" },
};

/**
 * 외부 대회 입상 뱃지.
 *
 * AwardType 에 끼워넣지 않았다. 어워드는 시즌마다 클럽원끼리 경쟁해 한 명이
 * 1위를 먹는 것이고, 입상은 외부 대회에서 일어난 1회성 사건이라 테이블부터
 * 다르다(tournament_achievement). 다만 노출은 같은 칩을 쓰고,
 * **어워드보다 우선한다** — 가지고 있으면 이것 하나만 보여준다.
 */
const TOURNAMENT_LABEL = "입상";

/**
 * 티어별 테두리 색.
 *
 * 배경을 티어색으로 칠해봤더니 골드·플래티넘이 보기 싫었다. 글씨가 읽히려면
 * 배경을 어둡게 눌러야 해서 금색도 하늘색도 탁해졌기 때문이다.
 * 그래서 배경은 전부 같은 짙은 남회색으로 두고(흰 글씨 10.35:1), 티어는
 * 테두리로만 구분한다. 테두리는 글씨를 얹지 않으니 대비 제약이 없어
 * 진짜 금속색을 그대로 쓸 수 있다.
 *
 * 색약까지 고려해 최악 쌍 ΔE 16.0(protan) / 18.4(정상) 가 되도록 골랐다.
 * 처음 고른 실버 #CBD5E1 은 플래티넘과 ΔE 14.0 으로 붙어서 바꿨다.
 *
 * 색을 전혀 구분 못 해도 "3회" 가 적혀 있어 등급을 읽을 수 있다.
 * 색은 보조 수단이다.
 */
const CHIP_BG = "#334155";
const TIER_RING: Record<TierName, string | null> = {
  bronze: "#CD7F32",
  silver: "#E7E5E4",
  gold: "#FFD700",
  platinum: "#38BDF8",
  rainbow: null, // 그라데이션이라 box-shadow 로 안 된다. .tier-rainbow-ring 참고
};

/**
 * 칩의 위아래 패딩이 비대칭인 이유.
 *
 * CSS 는 글자의 실제 픽셀이 아니라 폰트에 적힌 ascent/descent 로 정렬한다.
 * 이 폰트는 0.850 + 0.255 = 1.105em 을 선언하는데 line-height:1 이 그걸
 * 1em 으로 눌러서 베이스라인이 위로 밀리고, 잉크가 위에 치우친다.
 *
 * 100px 로 확대 렌더해 실측하니 위 19px / 아래 23px, 즉 2px(0.02em) 위로
 * 치우쳤다. 그래서 대칭 .18em 대신 위 .20em / 아래 .16em 을 준다.
 * 높이는 .36em 으로 같고, 잉크만 한가운데로 온다.
 *
 * 예전에는 이걸 글자에 translateY 로 걸었는데 의미가 틀렸다. 움직여야 하는
 * 건 글자가 아니라 박스 여백이고, 텍스트에 transform 을 걸면 서브픽셀
 * 렌더링이 흐려진다.
 *
 * 표준 해법은 text-box-trim 이다. 폰트 메타데이터 대신 실제 글자 높이로
 * 줄 박스를 잘라줘서 이 상수 자체가 필요 없어진다. 다만 Chrome 133+ /
 * Safari 18.2+ 가 필요해 아직 검증하지 못했다.
 *
 * 남는 어긋남은 있다. "2회" 만 보면 받침이 없어 베이스라인 아래에 잉크가
 * 아예 없어 더 떠 보이는데, 거기 맞춰 더 내리면 받침 있는 "승점왕" 이
 * 바닥으로 처진다. 정렬로 풀 수 있는 문제가 아니라 글자 모양의 성질이다.
 */
const CHIP_PADDING = "0.20em 0.55em 0.16em";

/* 칩은 px 가 아니라 em 이다. 11px 로 고정해두면 주변 글자 크기가 바뀌어도
 * 칩만 그대로 남아 따로 논다. 글꼴·패딩·모서리·아이콘을 전부 em 으로 두면
 * 어느 맥락에 놓이든 이름과 같은 비율을 유지한다. */

/**
 * 칩 글자 크기. 어느 화면에서나 같은 값을 쓴다.
 *
 * 한때 미디어쿼리로 폰에서만 줄였는데, 그건 기기 폭으로 칸 너비를
 * 추측하는 방식이라 구간마다 숫자를 새로 맞춰야 했다. 아이콘을 빼서
 * 칩이 89px 로 줄어든 뒤로는 0.85em 하나로 360px 부터 데스크톱까지
 * 전부 들어가므로, 구간을 나눌 이유가 없어졌다.
 *
 * em 이라 주변 글자 크기를 따라간다. 참가자 목록(text-sm, 14px)에서는
 * 11.9px, 더 큰 글씨 옆에 놓이면 그만큼 같이 커진다.
 */
const BADGE_FONT_SIZE = "0.85em";

/**
 * 뱃지는 한 사람당 하나만 노출한다.
 *
 * 2개 이상 달리면 2단 참가자 목록(칸 147px)에서 칩 하나가 89px 이라
 * 줄마다 접혀 3줄까지 늘어났다. 그래서 가장 많이 받은 것 하나만 보여준다.
 *
 * 횟수가 같으면 이 순서로 고른다. 백엔드의 primaryAward 는 티어 기준인데
 * 티어는 5회에서 상한이 걸려 7회와 5회가 동률이 되어버리므로 쓰지 않는다.
 */
const AWARD_PRIORITY: AwardType[] = ["POINTS", "ATTENDANCE", "BOOKING"];

const pickPrimaryAward = (
  counts: Partial<Record<AwardType, number>>,
  allowed?: AwardType[]
): AwardType | null => {
  let best: AwardType | null = null;
  for (const type of AWARD_PRIORITY) {
    if (allowed && !allowed.includes(type)) continue;
    const c = counts[type] ?? 0;
    // 우선순위 순으로 돌며 '더 많을 때만' 교체하므로, 동률이면 앞선 쪽이 남는다.
    if (c > 0 && (best === null || c > (counts[best] ?? 0))) best = type;
  }
  return best;
};

const TIER_LABEL: Record<TierName, string> = {
  bronze: "브론즈",
  silver: "실버",
  gold: "골드",
  platinum: "플래티넘",
  rainbow: "레인보우",
};

/**
 * 어워드/입상 칩 하나.
 *
 * UserNameWithBadge 안에만 있던 걸 모듈 레벨로 꺼냈다. 멤버 프로필 상세가
 * 왼쪽 테두리만 티어색인 자체 태그를 따로 그리고 있어서 목록의 뱃지와
 * 전혀 다르게 보였는데, 같은 칩을 쓰려면 이름 없이도 칩만 그릴 수 있어야 한다.
 */
export const AwardChip: React.FC<{
  /** 어워드 타입, 또는 외부 대회 입상 */
  kind: AwardType | "TOURNAMENT";
  count: number;
  /** 직전 시즌 수상이면 코너에 점을 찍는다. 입상에는 시즌 개념이 없다. */
  isCurrent?: boolean;
  showTier?: boolean;
}> = ({ kind, count, isCurrent = false, showTier = true }) => {
  const isTournament = kind === "TOURNAMENT";
  const label = isTournament ? TOURNAMENT_LABEL : AWARD_CONFIG[kind]?.label;
  if (!label) return null;

  // 티어는 수상 횟수 그대로다. 1회=브론즈 … 5회+=레인보우. 입상도 같은 규칙.
  const tierName: TierName = awardService.getTierName(awardService.calculateTier(count));
  const ring = showTier ? TIER_RING[tierName] : null;
  const isRainbow = showTier && tierName === "rainbow";

  const title = [
    isTournament ? `외부 대회 ${TOURNAMENT_LABEL}` : label,
    count > 0 ? `${count}회` : null,
    showTier ? `(${TIER_LABEL[tierName]})` : null,
    isCurrent ? "· 직전 시즌 수상" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={`relative inline-flex items-center rounded-[.36em] leading-none font-semibold whitespace-nowrap${
        isRainbow ? " tier-rainbow-ring" : ""
      }`}
      style={{
        fontSize: BADGE_FONT_SIZE,
        padding: CHIP_PADDING,
        background: CHIP_BG,
        color: "#FFFFFF",
        ...(ring ? { boxShadow: `inset 0 0 0 2px ${ring}` } : {}),
      }}
      title={title}
    >
      <span>
        {label}
        {count > 0 && ` ${count}회`}
      </span>
      {isCurrent && (
        <span className="absolute -top-0.5 -right-0.5 flex w-1.5 h-1.5" aria-hidden="true">
          <span className="animate-ping absolute inline-flex w-full h-full rounded-full bg-primary opacity-75" />
          <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-primary ring-1 ring-white" />
        </span>
      )}
    </span>
  );
};

interface UserNameWithBadgeProps {
  userId: number | null;
  userName: string;
  className?: string;
  showBadge?: boolean;
  awardTypes?: AwardType[] | string[];
  showTier?: boolean;
  /** 본인 이름을 색으로 강조한다. 예전의 "(나)" 꼬리표를 대신한다. */
  highlight?: boolean;
  /** 가진 뱃지를 전부 노출한다. 가로가 넉넉한 목록(클럽원 목록)에서만 켠다. */
  showAllBadges?: boolean;
}

const UserNameWithBadge: React.FC<UserNameWithBadgeProps> = ({
  userId,
  userName,
  className = "",
  showBadge = true,
  awardTypes,
  showTier = true,
  highlight = false,
  showAllBadges = false,
}) => {
  const { achievements, getWinnerAwardTypes } = useAwardWinners();

  // 게스트(userId=null)이면 뱃지 없이 이름만 표시
  if (userId == null) {
    return <span className={className}>{userName}</span>;
  }

  const nameNode = (
    <span className={highlight ? "font-bold text-primary" : undefined}>{userName}</span>
  );

  if (!showBadge) {
    return <span className={`inline-flex items-center gap-1 ${className}`}>{nameNode}</span>;
  }

  const achievement = achievements.get(userId);
  const counts: Partial<Record<AwardType, number>> = achievement?.awardCounts ?? {};
  const tournamentCount = achievement?.tournamentCount ?? 0;
  const currentAwardTypes = getWinnerAwardTypes(userId);
  const allowed = awardTypes as AwardType[] | undefined;

  /**
   * 기본은 한 사람당 뱃지 하나다. 2단 참가자 목록(칸 147px)에서는 칩 하나가
   * 89px 이라 2개만 달려도 줄마다 접혀 3줄까지 늘어났기 때문이다.
   *
   * showAllBadges 는 한 줄에 한 명씩 나오는 클럽원 목록처럼 가로가 넉넉한
   * 곳에서만 켠다. 그 경우 래퍼에 flex-wrap 을 줘서, 칩이 넘치면 이름이
   * 잘리는 대신 다음 줄로 접히게 한다.
   */
  const chips: React.ReactNode[] = [];
  if (tournamentCount > 0) {
    chips.push(<AwardChip key="TOURNAMENT" kind="TOURNAMENT" count={tournamentCount} showTier={showTier} />);
  }
  if (showAllBadges) {
    for (const type of AWARD_PRIORITY) {
      if (allowed && !allowed.includes(type)) continue;
      const c = counts[type] ?? 0;
      if (c > 0) {
        chips.push(
          <AwardChip
            key={type}
            kind={type}
            count={c}
            isCurrent={currentAwardTypes.includes(type)}
            showTier={showTier}
          />
        );
      }
    }
  } else if (tournamentCount === 0) {
    // 입상이 있으면 그것만. 없을 때만 어워드 대표 뱃지 하나를 보여준다.
    const primary = pickPrimaryAward(counts, allowed);
    if (primary) {
      chips.push(
        <AwardChip
          key={primary}
          kind={primary}
          count={counts[primary] ?? 0}
          isCurrent={currentAwardTypes.includes(primary)}
          showTier={showTier}
        />
      );
    }
  }

  return (
    <span
      className={`inline-flex items-center gap-1 ${showAllBadges ? "flex-wrap" : ""} ${className}`}
    >
      {chips}
      {nameNode}
    </span>
  );
};

export default UserNameWithBadge;
