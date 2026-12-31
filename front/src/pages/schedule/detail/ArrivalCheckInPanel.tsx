import React, { useCallback, useMemo, useState } from "react";
import { Clock, RotateCcw } from "lucide-react";
import { participantService } from "../../../services/participantService";
import type { Participant } from "../../../types/schedule";
import { cn } from "../../../lib/utils";

interface Props {
  scheduleId: number;
  participants: Participant[];
  /** 서버가 돌려준 갱신된 참가자 목록. 부모가 상태를 갈아끼운다. */
  onUpdated: (participants: Participant[]) => void;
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
 */
const ArrivalCheckInPanel: React.FC<Props> = ({ scheduleId, participants, onUpdated }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    () => checkedIn.map((p) => ({ participantId: p.id, late: p.late ?? false })),
    [checkedIn]
  );

  const submit = useCallback(
    async (arrivals: { participantId: number; late?: boolean }[]) => {
      setSaving(true);
      setError(null);
      try {
        onUpdated(await participantService.updateCheckIns(scheduleId, arrivals));
      } catch (e) {
        console.error("도착 체크 저장 실패", e);
        setError("저장하지 못했습니다. 다시 눌러주세요.");
      } finally {
        setSaving(false);
      }
    },
    [scheduleId, onUpdated]
  );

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
          </p>
          <p className="text-xs text-muted-foreground">
            도착한 순서대로 누르세요. 이 순서로 대진이 짜입니다.
          </p>
        </div>
        {checkedIn.length > 0 && (
          <button
            type="button"
            onClick={resetAll}
            disabled={saving}
            className="flex shrink-0 items-center gap-1 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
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
                disabled={saving}
                title="누르면 체크인 해제"
                className="flex min-h-11 items-center gap-1.5 px-2.5 text-sm disabled:opacity-50"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground tabular-nums">
                  {p.arrivalOrder}
                </span>
                <span className="font-medium">{p.userName}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLate(p.id, !p.late)}
                disabled={saving}
                title={p.late ? "지각 해제" : "지각 표시"}
                aria-pressed={p.late ?? false}
                className={cn(
                  "flex min-h-11 items-center gap-1 border-l px-2 text-[11px] disabled:opacity-50",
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
              disabled={saving}
              className="min-h-11 rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground hover:border-primary hover:text-foreground disabled:opacity-50"
            >
              {p.userName}
            </button>
          ))}
        </div>
      )}

      {notCheckedIn.length === 0 && (
        <p className="text-xs text-muted-foreground">전원 도착했습니다.</p>
      )}
    </div>
  );
};

export default ArrivalCheckInPanel;
