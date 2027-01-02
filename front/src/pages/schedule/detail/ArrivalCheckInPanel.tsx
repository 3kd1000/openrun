import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock, RotateCcw } from "lucide-react";
import { participantService } from "../../../services/participantService";
import type { Participant } from "../../../types/schedule";
import { cn } from "../../../lib/utils";

type ArrivalInput = { participantId: number; late?: boolean };

/** 200ms 조용해지면 서버로 한 번에 보낸다. 빠른 연속 탭을 하나의 요청으로 합친다. */
const SYNC_DEBOUNCE_MS = 200;

interface Props {
  scheduleId: number;
  participants: Participant[];
  /** 서버가 돌려준 갱신된 참가자 목록. 부모가 상태를 갈아끼운다. */
  onUpdated: (participants: Participant[]) => void;
  /**
   * 선착순 대진을 바로 만들 때 부모가 실행할 콜백. 버튼은 도착 체크가 완료되어
   * 8~9명이 모두 찍혔을 때만 노출된다. 호출 전에 보류 중인 체크인을 flush 해
   * 서버가 최신 도착 순서를 본 상태에서 대진을 짜게 한다. 없으면 버튼이 뜨지 않는다.
   */
  onQuickCreateArrival?: () => void | Promise<void>;
  /** 이미 대진이 있는지. 있으면 버튼이 "다시 만들기" 가 된다. */
  drawExists?: boolean;
  /**
   * 경기 결과가 하나라도 입력됐는지. 서버는 결과가 있는 대진의 재생성을 거부하므로
   * (validateNoGameResults) 버튼을 아예 잠근다. 예전에는 버튼이 활성이라 총무가
   * "누르면 오늘 입력한 결과가 날아가나" 를 눌러 보기 전까지 알 수 없었다.
   */
  hasGameResults?: boolean;
}

/**
 * 도착 체크 패널 (운영진 전용).
 *
 * 선착순 대진의 입력이다. 총무가 도착한 순서대로 이름을 누르면 1, 2, 3… 이
 * 붙고, 그 순서가 그대로 대진표의 번호가 된다. 일찍 온 사람이 더 많은 게임을
 * 한다.
 *
 * <h3>왜 참가자 수정 화면이 아닌가</h3>
 * 참가자 수정은 "누가 오느냐"를 정하는 화면이고 전날에도 쓴다. 거기에 도착
 * 순서를 얹으면 전날 체크박스를 누른 순서가 도착 순서로 저장되는 사고가 난다.
 *
 * <h3>왜 탭할 때마다 저장하는가</h3>
 * 사람이 20분에 걸쳐 한 명씩 도착한다. 모달을 열어두고 버티는 대신 누를 때마다
 * 서버에 남긴다. 서버는 증분이 아니라 전체 목록을 받으므로 되돌리기와 순서
 * 변경이 같은 호출로 처리된다.
 *
 * <h3>탭 반응 속도</h3>
 * 두 가지를 같이 쓴다. (1) 낙관적 업데이트: 탭 즉시 로컬에서 번호를 매겨
 * 부모로 올린다. 화면은 서버 왕복을 기다리지 않는다. (2) 디바운스: 연속 탭을
 * {@link SYNC_DEBOUNCE_MS}ms 동안 묶어 한 번만 서버에 보낸다. 서버가 idempotent
 * 하게 전체 상태를 받는 구조여서 중간 탭은 버려도 최종 상태만 맞으면 된다.
 * 응답이 돌아오면 늦게 도착한 것은 seq 로 걸러 낸다.
 */
const ArrivalCheckInPanel: React.FC<Props> = ({
  scheduleId,
  participants,
  onUpdated,
  onQuickCreateArrival,
  drawExists = false,
  hasGameResults = false,
}) => {
  const [saving, setSaving] = useState(false);
  const [creatingDraw, setCreatingDraw] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 최신 요청인지 판별하는 시퀀스. 늦게 도착한 응답이 새 탭의 결과를 덮어쓰지
  // 않게 한다. 요청을 보낼 때 ++seq, 응답에서 seq 가 여전히 최신이면 적용.
  const seqRef = useRef(0);

  // 보류 중인 디바운스 타이머와 보낼 payload. 마지막 payload 하나만 들고 있는다.
  const pendingRef = useRef<{ arrivals: ArrivalInput[]; timer: ReturnType<typeof setTimeout> } | null>(null);

  // 언마운트/탭숨김 시 fire-and-forget 으로 flush 할 수 있게, 항상 최신 scheduleId 를 본다.
  const scheduleIdRef = useRef(scheduleId);
  useEffect(() => {
    scheduleIdRef.current = scheduleId;
  }, [scheduleId]);

  // 대진에 들어갈 수 있는 사람만 체크인 대상이다.
  const confirmed = useMemo(
    () => participants.filter((p) => p.status === "CONFIRMED"),
    [participants]
  );

  const checkedIn = useMemo(
    () =>
      confirmed
        .filter((p) => p.arrivalOrder != null)
        .sort((a, b) => (a.arrivalOrder ?? 0) - (b.arrivalOrder ?? 0)),
    [confirmed]
  );

  const notCheckedIn = useMemo(
    () => confirmed.filter((p) => p.arrivalOrder == null),
    [confirmed]
  );

  /** 현재 체크인 상태를 서버가 받는 형태로 만든다. */
  const currentArrivals = useCallback(
    (): ArrivalInput[] => checkedIn.map((p) => ({ participantId: p.id, late: p.late ?? false })),
    [checkedIn]
  );

  /** 서버를 기다리지 않고 부모 상태를 바로 갈아치운다. 번호는 배열 순서 그대로 1부터. */
  const applyOptimistic = useCallback(
    (arrivals: ArrivalInput[]) => {
      const byPid = new Map<number, { order: number; late?: boolean }>();
      arrivals.forEach((a, i) => byPid.set(a.participantId, { order: i + 1, late: a.late }));
      onUpdated(
        participants.map((p) => {
          const u = byPid.get(p.id);
          if (!u) {
            return p.arrivalOrder != null ? { ...p, arrivalOrder: null } : p;
          }
          return { ...p, arrivalOrder: u.order, late: u.late ?? p.late ?? false };
        })
      );
    },
    [participants, onUpdated]
  );

  /** 디바운스 타이머 발화 시 실제 서버 호출. pendingRef 를 비우고 보낸다. */
  const flush = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;

    const mySeq = ++seqRef.current;
    setError(null);
    try {
      const result = await participantService.updateCheckIns(scheduleIdRef.current, pending.arrivals);
      if (mySeq === seqRef.current) onUpdated(result);
    } catch (e) {
      console.error("도착 체크 저장 실패", e);
      if (mySeq === seqRef.current) setError("저장하지 못했습니다. 다시 눌러주세요.");
    } finally {
      if (mySeq === seqRef.current) setSaving(false);
    }
  }, [onUpdated]);

  /** 탭이 들어오면 기존 타이머 취소하고 새로 건다. 마지막 탭 기준으로 한 번만 보낸다. */
  const scheduleSync = useCallback((arrivals: ArrivalInput[]) => {
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    setSaving(true);
    const timer = setTimeout(() => {
      void flush();
    }, SYNC_DEBOUNCE_MS);
    pendingRef.current = { arrivals, timer };
  }, [flush]);

  const submit = useCallback(
    (arrivals: ArrivalInput[]) => {
      applyOptimistic(arrivals);
      scheduleSync(arrivals);
    },
    [applyOptimistic, scheduleSync]
  );

  // 탭을 숨기면 즉시 보낸다. 유저가 다른 앱을 보는 사이에도 서버는 최신이 된다.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flush]);

  // 언마운트 시 보류 중인 탭을 fire-and-forget 으로 내보낸다. SPA 네비게이션에서
  // XHR 은 계속 살아서 완료된다. 컴포넌트가 사라진 뒤라 결과는 버린다.
  useEffect(() => {
    return () => {
      const pending = pendingRef.current;
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingRef.current = null;
      participantService
        .updateCheckIns(scheduleIdRef.current, pending.arrivals)
        .catch((e) => console.error("도착 체크 flush 실패(언마운트)", e));
    };
  }, []);

  /** 미체크인 → 맨 뒤에 추가. late 를 보내지 않아 서버가 시각으로 추정한다. */
  const addArrival = (participantId: number) =>
    submit([...currentArrivals(), { participantId }]);

  /** 체크인 해제. 뒤 번호는 서버가 1부터 다시 매긴다. */
  const removeArrival = (participantId: number) =>
    submit(currentArrivals().filter((a) => a.participantId !== participantId));

  const toggleLate = (participantId: number, late: boolean) =>
    submit(
      currentArrivals().map((a) =>
        a.participantId === participantId ? { ...a, late } : a
      )
    );

  const resetAll = () => submit([]);

  /** 선착순 대진 바로 생성. 보류 중인 체크인을 먼저 보내 서버가 최신 순서를
   *  본 뒤 대진을 짜게 한다. 부모가 실제 생성 호출을 맡는다. */
  const handleQuickCreate = async () => {
    if (!onQuickCreateArrival) return;
    setCreatingDraw(true);
    try {
      await flush();
      await onQuickCreateArrival();
    } finally {
      setCreatingDraw(false);
    }
  };

  /** 선착순 대진 버튼 노출 조건: 콜백이 있고, 도착 체크가 8~9명이며,
   *  확정 인원 전원이 찍힌 상태. 아직 안 찍힌 사람이 있으면 버튼이 뜨면 혼란. */
  const arrivalDrawReady =
    !!onQuickCreateArrival &&
    (checkedIn.length === 8 || checkedIn.length === 9) &&
    checkedIn.length === confirmed.length;

  // 결과가 들어간 뒤로는 버튼을 숨긴다. 잠긴 버튼을 남겨 두면 "왜 안 눌리지" 가
  // 되고, 결과까지 입력한 시점에는 대진을 다시 만들 일 자체가 없다.
  const showQuickCreate = arrivalDrawReady && !hasGameResults;

  if (confirmed.length === 0) return null;

  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            도착 체크{" "}
            <span className="text-muted-foreground">
              {checkedIn.length}/{confirmed.length}
            </span>
            {saving && (
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                저장 중…
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            도착한 순서대로 누르세요. 이 순서로 대진이 짜입니다.{" "}
            <span className="opacity-70">(이 영역은 운영진에게만 보여요)</span>
          </p>
        </div>
        {checkedIn.length > 0 && (
          <button
            type="button"
            onClick={resetAll}
            className="flex shrink-0 items-center gap-1 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-muted"
          >
            <RotateCcw size={14} />
            전체 해제
          </button>
        )}
      </div>

      {error && <p className="mb-2 text-xs text-destructive">{error}</p>}

      {checkedIn.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {checkedIn.map((p) => (
            <div
              key={p.id}
              className={cn(
                "flex items-center overflow-hidden rounded-lg border",
                p.late ? "border-amber-400 bg-amber-50" : "border-primary/40 bg-primary/5"
              )}
            >
              <button
                type="button"
                onClick={() => removeArrival(p.id)}
                title="누르면 체크인 해제"
                className="flex min-h-11 items-center gap-1.5 px-2.5 text-sm"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground tabular-nums">
                  {p.arrivalOrder}
                </span>
                <span className="font-medium">{p.userName}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLate(p.id, !p.late)}
                title={p.late ? "지각 해제" : "지각 표시"}
                aria-pressed={p.late ?? false}
                className={cn(
                  "flex min-h-11 items-center gap-1 border-l px-2 text-[11px]",
                  p.late
                    ? "border-amber-400 bg-amber-100 font-semibold text-amber-800"
                    : "border-border text-muted-foreground"
                )}
              >
                <Clock size={12} />
                지각
              </button>
            </div>
          ))}
        </div>
      )}

      {notCheckedIn.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {notCheckedIn.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => addArrival(p.id)}
              className="min-h-11 rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground hover:border-primary hover:text-foreground"
            >
              {p.userName}
            </button>
          ))}
        </div>
      )}

      {notCheckedIn.length === 0 && (
        <p className="text-xs text-muted-foreground">전원 도착했습니다.</p>
      )}

      {showQuickCreate && (
        <>
          <button
            type="button"
            onClick={handleQuickCreate}
            disabled={creatingDraw}
            className="mt-3 flex w-full items-center justify-center rounded-md bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-60"
          >
            {creatingDraw
              ? "대진 생성 중…"
              : drawExists
                ? `선착순 대진 다시 만들기 (${checkedIn.length}명)`
                : `선착순 대진 생성 (${checkedIn.length}명)`}
          </button>
          {drawExists && !creatingDraw && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              지금 있는 대진을 지우고 새로 짭니다. 경기 결과를 입력한 뒤에는 다시 만들 수 없어요.
            </p>
          )}
        </>
      )}

      {arrivalDrawReady && hasGameResults && (
        <p className="mt-3 text-xs text-muted-foreground">
          경기 결과가 입력되어 대진을 다시 만들 수 없습니다.
        </p>
      )}
    </div>
  );
};

export default ArrivalCheckInPanel;
