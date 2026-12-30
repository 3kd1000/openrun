import { useEffect, useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "../../lib/utils";
import { scheduleService } from "../../services/scheduleService";
import type { VenueSuggestion } from "../../types/schedule";
import {
  StepBlock,
  StepDoneButton,
  chip,
  chipIdle,
  chipManual,
  chipPicked,
} from "./step-block";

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

/**
 * 처음에 보여줄 장소 칩 수.
 *
 * 운영 클럽 1의 최근 1년 장소가 23종까지 늘었다. 전부 깔면 칩만 네 줄이다.
 * 빈도를 보면 골드 128 · 펀펀 58 · 공세 54 · 기흥 11 · 왕배 9 · 신역 8 로
 * 여섯 번째까지가 92.4% 이고, 7위부터는 2건 이하, 12위부터는 전부 1건짜리
 * 일회성이다(수원올림픽공원, 남산 등). 그래서 6에서 끊고 나머지는 접는다.
 * 5 로 끊으면 아직 쓰는 신역이 잘리고, 10 이면 1건짜리까지 올라온다.
 */
const VENUE_CHIP_LIMIT = 6;

export type CourtStep = "venue" | "no";

export interface CourtValue {
  courtVenue: string;
  courtNo: string | null;
}

interface CourtPickerProps {
  clubId: number | null;
  value: CourtValue;
  onChange: (v: CourtValue) => void;
  /** 앞 단계가 있으면 번호를 이어서 매긴다. 장소 = startIndex, 번호 = startIndex + 1 */
  startIndex?: number;
  /** 지금 펼쳐진 단계. 폼 전체가 하나만 펼치도록 바깥에서 쥔다. */
  activeStep: CourtStep | null;
  onActiveStepChange: (s: CourtStep | null) => void;
}

export default function CourtPicker({
  clubId,
  value,
  onChange,
  startIndex = 1,
  activeStep,
  onActiveStepChange,
}: CourtPickerProps) {
  const step = activeStep;
  const setStep = onActiveStepChange;
  const [venues, setVenues] = useState<VenueSuggestion[]>([]);
  const [loading, setLoading] = useState(false);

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

  // court_no 는 "1,6" 처럼 쉼표로 이어붙인 목록이다.
  const picked = useMemo(
    () =>
      (value.courtNo ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    [value.courtNo]
  );
  const setPicked = (list: string[]) =>
    onChange({ ...value, courtNo: list.length ? list.join(",") : null });
  const toggleNo = (n: string) =>
    setPicked(
      picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n]
    );

  // 이력에 없는 장소를 직접 넣으면, 저장 전까지는 화면에서만 칩으로 들고 있는다.
  // 번호 단계와 동작을 맞춘다: 타이핑 → "추가" → 칩으로 올라오고 선택된다.
  const [extraVenues, setExtraVenues] = useState<string[]>([]);
  const [draftVenue, setDraftVenue] = useState("");

  // 이력에 없는 번호를 직접 넣으면, 저장 전까지는 화면에서만 칩으로 들고 있는다.
  const [extraNos, setExtraNos] = useState<string[]>([]);
  const [draftNo, setDraftNo] = useState("");
  const addDraftNo = () => {
    const n = draftNo.trim();
    if (!n) return;
    setExtraNos((prev) => (prev.includes(n) ? prev : [...prev, n]));
    if (!picked.includes(n)) setPicked([...picked, n]);
    setDraftNo("");
  };
  const allNumbers = useMemo(
    () => [...numbers, ...extraNos.filter((n) => !numbers.includes(n))],
    [numbers, extraNos]
  );

  // 수정 화면에서 들어온 장소가 추천 목록에 없을 수 있다(오래된 코트, 한 번만 쓴 곳).
  // 그대로 두면 고른 값이 칩으로 보이지 않으므로 목록에 끼워 넣는다.
  useEffect(() => {
    const v = value.courtVenue;
    if (!v) return;
    setExtraVenues((prev) => (prev.includes(v) ? prev : [...prev, v]));
  }, [value.courtVenue]);

  const [venuesExpanded, setVenuesExpanded] = useState(false);

  const suggestionNames = useMemo(() => venues.map((v) => v.venue), [venues]);

  /** 직접 넣은 장소는 접기 대상이 아니다. 방금 만든 걸 숨기면 안 된다. */
  const extras = useMemo(
    () => extraVenues.filter((x) => !suggestionNames.includes(x)),
    [extraVenues, suggestionNames]
  );

  const allVenues = useMemo(() => {
    let shown = venuesExpanded
      ? suggestionNames
      : suggestionNames.slice(0, VENUE_CHIP_LIMIT);
    // 고른 장소가 접힌 쪽에 있으면 칩이 사라져 버린다. 그때만 끌어올린다.
    if (
      value.courtVenue &&
      suggestionNames.includes(value.courtVenue) &&
      !shown.includes(value.courtVenue)
    ) {
      shown = [...shown, value.courtVenue];
    }
    return [...shown, ...extras];
  }, [suggestionNames, extras, venuesExpanded, value.courtVenue]);

  const hiddenVenueCount = venuesExpanded
    ? 0
    : Math.max(0, suggestionNames.length - VENUE_CHIP_LIMIT);

  const addDraftVenue = () => {
    const name = draftVenue.trim();
    if (!name) return;
    setExtraVenues((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setDraftVenue("");
    pickVenue(name);
  };

  const pickVenue = (venue: string) => {
    const next = venues.find((v) => v.venue === venue);
    onChange({ courtVenue: venue, courtNo: null });
    setExtraNos([]);
    setManualNo(false);
    setManualVenue(false);
    // 번호가 없는 장소는 2단계를 열어도 고를 게 없다 (펀펀, 공세 등)
    setStep((next?.courtNos.length ?? 0) > 0 ? "no" : "venue");
  };

  return (
    <>
      {/* ── 장소 ── */}
      <StepBlock
        index={startIndex}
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
            {allVenues.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => pickVenue(v)}
                className={cn(
                  chip,
                  value.courtVenue === v ? chipPicked : chipIdle
                )}
              >
                {v}
              </button>
            ))}
            {hiddenVenueCount > 0 && (
              <button
                type="button"
                onClick={() => setVenuesExpanded(true)}
                className={cn(chip, chipIdle, "font-semibold text-muted-foreground")}
              >
                더보기 +{hiddenVenueCount}
              </button>
            )}
            {venuesExpanded && suggestionNames.length > VENUE_CHIP_LIMIT && (
              <button
                type="button"
                onClick={() => setVenuesExpanded(false)}
                className={cn(chip, chipIdle, "font-semibold text-muted-foreground")}
              >
                접기
              </button>
            )}
            <button
              type="button"
              onClick={() => setManualVenue((m) => !m)}
              className={cn(
                chip,
                chipManual
              )}
            >
              <Pencil size={13} className="mr-1 inline-block" />
              직접 입력
            </button>
          </div>
        )}

        {manualVenue && (
          <div className="mt-3 flex justify-center gap-2">
            <Input
              autoFocus
              maxLength={50}
              value={draftVenue}
              onChange={(e) => setDraftVenue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDraftVenue();
                }
              }}
              placeholder="예: 올림픽공원"
              className="max-w-44 text-center"
            />
            <button
              type="button"
              onClick={addDraftVenue}
              disabled={!draftVenue.trim()}
              className={cn(chip, draftVenue.trim() ? chipPicked : chipIdle)}
            >
              추가
            </button>
          </div>
        )}

        <StepDoneButton
          onClick={() => setStep(numbers.length > 0 ? "no" : null)}
          disabled={!value.courtVenue}
          label={numbers.length > 0 ? "다음" : "완료"}
        />
      </StepBlock>

      {/* ── 2단계: 번호 ──
          장소를 아직 안 골랐어도 접힌 줄로 자리를 지킨다. 2단계가 있다는 걸
          처음부터 보여주려는 것이다. */}
      <StepBlock
        index={startIndex + 1}
        label="몇 번 코트인가요?"
        active={step === "no"}
        done={!!value.courtNo}
        summary={picked.length ? picked.join(" · ") : undefined}
        onReopen={() => value.courtVenue && setStep("no")}
      >
        {!value.courtVenue ? (
          <p className="text-center text-sm text-muted-foreground">
            장소를 먼저 골라주세요.
          </p>
        ) : (
          <>
            {/* 여러 개 고를 수 있다. 같은 장소에서 코트 둘을 잡는 날이
                운영 기준 10% 인데, 지금까지는 별개 일정 두 건으로 등록됐다. */}
            <div className="flex flex-wrap justify-center gap-2">
              {allNumbers.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleNo(n)}
                  className={cn(
                    chip,
                    "text-center",
                    picked.includes(n) ? chipPicked : chipIdle
                  )}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setManualNo((m) => !m)}
                className={cn(chip, chipManual)}
              >
                <Pencil size={13} className="mr-1 inline-block" />
                직접 입력
              </button>
            </div>

            {manualNo && (
              <div className="mt-3 flex justify-center gap-2">
                <Input
                  autoFocus
                  maxLength={6}
                  value={draftNo}
                  onChange={(e) => setDraftNo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addDraftNo();
                    }
                  }}
                  placeholder="예: 3 또는 B"
                  className="max-w-32 text-center"
                />
                <button
                  type="button"
                  onClick={addDraftNo}
                  disabled={!draftNo.trim()}
                  className={cn(chip, draftNo.trim() ? chipPicked : chipIdle)}
                >
                  추가
                </button>
              </div>
            )}

            <p className="mt-3 text-center text-xs text-muted-foreground">
              {picked.length > 1
                ? `코트 ${picked.length}개를 한 일정으로 잡습니다.`
                : allNumbers.length > 0
                  ? "여러 개 골라도 됩니다. 번호가 없는 코트라면 비워두세요."
                  : "이 장소는 번호를 쓴 적이 없어요. 비워두거나 직접 입력하세요."}
            </p>
          </>
        )}

        {/* 마지막 단계다. 눌러서 접어야 "다 골랐다" 가 눈에 보인다.
            번호는 필수가 아니라서 안 골라도 누를 수 있게 둔다. */}
        <StepDoneButton onClick={() => setStep(null)} />
      </StepBlock>

      {/* 번호 이력이 있는 장소인데 안 골랐을 때만. 막지는 않는다 */}
      {numberExpected && step !== "no" && (
        <p className="px-4 pb-1 text-center text-xs text-amber-600">
          {value.courtVenue}에는 코트 번호가 있어요. {startIndex + 1}번을 눌러
          골라주세요.
        </p>
      )}
    </>
  );
}
