import { useEffect, useMemo, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "../../lib/utils";
import { scheduleService } from "../../services/scheduleService";
import type { VenueSuggestion } from "../../types/schedule";

/**
 * 장소 → 번호 2단계 코트 선택기.
 *
 * 왜 2단계인가: 운영 일정 318건에서 코트명 58종이 실제로는 장소 45개였다.
 * '골드' 하나가 골드1 / 골드 2번 / 골드7번 / 골드CC 등 13가지로 갈라져 있었고
 * 기흥은 코트가 A·B 둘뿐인데 표기가 6가지였다. 평면 추천은 칩 6개로 68% 를
 * 덮지만, 장소/번호를 나누면 같은 6개로 92% 를 덮는다.
 *
 * 번호를 고정 다이얼로 두지 않는 이유: 숫자만이 아니다. 골드는 1~9, 기흥은
 * A·B, 왕배는 1·2·5·8 처럼 띄엄띄엄이라 그 장소의 실제 이력만 띄운다.
 *
 * 두 단계를 늘 함께 쌓아 보여준다. 처음에 한 단계씩 교체하는 방식으로 만들었더니
 * 장소를 고르는 순간 장소 칩이 사라지고 번호 칩이 그 자리에 들어와서, 화면이
 * 바뀐 걸 알아채지 못하고 번호를 안 고른 채 저장하는 일이 생겼다.
 * 끝난 단계는 접어서 요약만 남기되 자리는 지킨다.
 */

type Step = "venue" | "no";

export interface CourtValue {
  courtVenue: string;
  courtNo: string | null;
}

interface CourtPickerProps {
  clubId: number | null;
  value: CourtValue;
  onChange: (v: CourtValue) => void;
}

const chip =
  "min-h-11 min-w-11 rounded-2xl px-4 py-2 text-sm font-medium " +
  "transition-all active:scale-95 cursor-pointer select-none";

/** 한 단계를 감싸는 틀. 지금 고르는 단계만 떠 보이게 한다. */
function StepBlock({
  index,
  label,
  active,
  done,
  summary,
  onReopen,
  children,
}: {
  index: number;
  label: string;
  active: boolean;
  done: boolean;
  summary?: string;
  onReopen: () => void;
  children?: React.ReactNode;
}) {
  // 끝난 단계는 한 줄 요약으로 접는다. 눌러서 다시 펼 수 있다.
  if (!active) {
    return (
      <button
        type="button"
        onClick={onReopen}
        className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-muted/50"
      >
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            done ? "bg-primary text-white" : "bg-muted text-muted-foreground"
          )}
        >
          {done ? <Check size={13} /> : index}
        </span>
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="ml-auto text-sm font-semibold">
          {summary ?? <span className="text-muted-foreground/60">선택 안 함</span>}
        </span>
      </button>
    );
  }

  return (
    <div className="rounded-2xl bg-card px-4 py-5 shadow-sm ring-2 ring-primary/25">
      <div className="mb-4 flex flex-col items-center gap-1.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
          {index}
        </span>
        <p className="text-base font-semibold">{label}</p>
      </div>
      {children}
    </div>
  );
}

export default function CourtPicker({ clubId, value, onChange }: CourtPickerProps) {
  const [venues, setVenues] = useState<VenueSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<Step>(value.courtVenue ? "no" : "venue");
  const [manualVenue, setManualVenue] = useState(false);
  const [manualNo, setManualNo] = useState(false);

  useEffect(() => {
    if (!clubId) return;
    let alive = true;
    setLoading(true);
    scheduleService
      .getCourtSuggestions(clubId)
      .then((res) => {
        if (alive) setVenues(res.venues ?? []);
      })
      .catch((err) => {
        // 칩은 편의 기능이다. 실패해도 직접 입력으로 등록할 수 있어야 한다.
        console.error("코트 이력 조회 실패:", err);
        if (alive) setManualVenue(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [clubId]);

  const selected = useMemo(
    () => venues.find((v) => v.venue === value.courtVenue),
    [venues, value.courtVenue]
  );
  const numbers = selected?.courtNos ?? [];
  // 이 장소에 번호 이력이 있는데 아직 안 골랐다면 짚어준다.
  const numberExpected = numbers.length > 0 && !value.courtNo;

  const pickVenue = (venue: string) => {
    const next = venues.find((v) => v.venue === venue);
    onChange({ courtVenue: venue, courtNo: null });
    setManualNo(false);
    setManualVenue(false);
    // 번호가 없는 장소는 2단계를 열어도 고를 게 없다 (펀펀, 공세 등)
    setStep((next?.courtNos.length ?? 0) > 0 ? "no" : "venue");
  };

  return (
    <div className="space-y-1.5 rounded-3xl bg-muted/40 p-2">
      {/* ── 1단계: 장소 ── */}
      <StepBlock
        index={1}
        label="어디에서 하나요?"
        active={step === "venue"}
        done={!!value.courtVenue}
        summary={value.courtVenue || undefined}
        onReopen={() => setStep("venue")}
      >
        {loading ? (
          <div className="flex flex-wrap justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-11 w-24 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {venues.map((v) => (
              <button
                key={v.venue}
                type="button"
                onClick={() => pickVenue(v.venue)}
                className={cn(
                  chip,
                  value.courtVenue === v.venue
                    ? "bg-primary text-white shadow-sm"
                    : "bg-muted/70 text-foreground hover:bg-muted"
                )}
              >
                {v.venue}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setManualVenue((m) => !m)}
              className={cn(
                chip,
                "border border-dashed border-border bg-transparent text-muted-foreground"
              )}
            >
              <Pencil size={13} className="mr-1 inline-block" />
              직접 입력
            </button>
          </div>
        )}

        {manualVenue && (
          <Input
            autoFocus
            value={value.courtVenue}
            onChange={(e) => onChange({ ...value, courtVenue: e.target.value })}
            placeholder="예: 올림픽공원"
            className="mt-3 text-center"
          />
        )}
      </StepBlock>

      {/* ── 2단계: 번호 ──
          장소를 아직 안 골랐어도 접힌 줄로 자리를 지킨다. 2단계가 있다는 걸
          처음부터 보여주려는 것이다. */}
      <StepBlock
        index={2}
        label="몇 번 코트인가요?"
        active={step === "no"}
        done={!!value.courtNo}
        summary={value.courtNo || undefined}
        onReopen={() => value.courtVenue && setStep("no")}
      >
        {!value.courtVenue ? (
          <p className="text-center text-sm text-muted-foreground">
            장소를 먼저 골라주세요.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap justify-center gap-2">
              {numbers.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    onChange({ ...value, courtNo: value.courtNo === n ? null : n });
                    setManualNo(false);
                  }}
                  className={cn(
                    chip,
                    "text-center",
                    value.courtNo === n
                      ? "bg-primary text-white shadow-sm"
                      : "bg-muted/70 text-foreground hover:bg-muted"
                  )}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setManualNo((m) => !m)}
                className={cn(
                  chip,
                  "border border-dashed border-border bg-transparent text-muted-foreground"
                )}
              >
                <Pencil size={13} className="mr-1 inline-block" />
                직접 입력
              </button>
            </div>
            {manualNo && (
              <Input
                autoFocus
                maxLength={10}
                value={value.courtNo ?? ""}
                onChange={(e) => onChange({ ...value, courtNo: e.target.value || null })}
                placeholder="예: 3 또는 B"
                className="mt-3 text-center"
              />
            )}
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {numbers.length > 0
                ? "번호가 없는 코트라면 비워두세요."
                : "이 장소는 번호를 쓴 적이 없어요. 비워두거나 직접 입력하세요."}
            </p>
          </>
        )}
      </StepBlock>

      {/* 번호 이력이 있는 장소인데 안 골랐을 때만. 막지는 않는다 */}
      {numberExpected && step !== "no" && (
        <p className="px-4 pb-1 text-center text-xs text-amber-600">
          {value.courtVenue}에는 코트 번호가 있어요. 2번을 눌러 골라주세요.
        </p>
      )}
    </div>
  );
}
