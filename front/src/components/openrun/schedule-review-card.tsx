import { useState } from "react";
import { Star } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { cn } from "../../lib/utils";
import { formatHourLabelShort } from "../../utils/timeLabel";
import { Chip, chip, chipManual } from "./step-block";
import { describeRule } from "./participation-start-rule";
import type { PresetSource, PresetStore } from "./schedule-presets";

/**
 * 제출 직전에 고른 값을 한 장으로 되짚어 주고, 거기서 바로 즐겨찾기에 담는다.
 *
 * 왜 하단인가: 참가신청 시작일은 폼 맨 아래에 있는데 즐겨찾기 저장은 맨 위에
 * 있었다. 아래까지 내려 설정을 끝낸 뒤 다시 위로 올라가 "현재 설정 저장" 을
 * 누르고 이름을 넣어야 했다. 설정이 다 끝나는 자리에 저장 버튼이 있어야 한다.
 *
 * 상단 칩줄은 "불러오기", 이 카드는 "담아두기" 로 역할이 갈린다.
 */

const MAX_NAME_LENGTH = 20;

const MATCH_TYPE_LABEL: Record<string, string> = {
  NONE: "미지정",
  SINGLES: "단식",
  MEN_DOUBLES: "남복",
  WOMEN_DOUBLES: "여복",
  MIXED_DOUBLES: "혼복",
};

/**
 * 프리셋이 담는 값만 추려 지문을 만든다. 날짜·설명·예약자는 매번 달라지므로
 * 뺀다. 이게 같으면 이미 같은 설정이 즐겨찾기에 있는 것이라 또 담을 이유가 없다.
 *
 * 저장된 court_name 은 장소·번호·제목이 합쳐진 한 줄이라, 폼 쪽도 같은 방식으로
 * 합쳐서 견준다.
 */
function signature(
  courtName: string,
  v: {
    maxCapacity?: number;
    cost?: number;
    matchType?: string | null;
    numberOfCourts?: number;
    startTime?: string | null;
    participationRule?: string | null;
  }
): string {
  return [
    courtName.trim(),
    v.maxCapacity ?? "",
    v.cost ?? "",
    v.matchType && v.matchType !== "NONE" ? v.matchType : "",
    v.numberOfCourts ?? "",
    v.startTime ?? "",
    v.participationRule ?? "",
  ].join("|");
}

interface Props {
  source: PresetSource;
  store: PresetStore;
  /** 일정 날짜 (yyyy-MM-dd). 카드에만 쓰고 프리셋에는 담지 않는다. */
  scheduledDate: string;
  /** 참가신청 시작 일시. 규칙을 지금 날짜로 푼 결과. */
  participationStartAt: string | null;
  /** 클럽 일정이 아니면 참가신청 줄을 띄우지 않는다. */
  showParticipation: boolean;
}

export default function ScheduleReviewCard({
  source,
  store,
  scheduledDate,
  participationStartAt,
  showParticipation,
}: Props) {
  const { presets, busy, error, setError, save, full } = store;
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const currentCourtName = [source.courtVenue, source.courtNo, source.title]
    .filter(Boolean)
    .join(" ");
  const current = signature(currentCourtName, source);
  const already = presets.find(
    (p) => signature(p.courtName ?? "", p) === current
  );

  const dateLabel = scheduledDate
    ? format(new Date(scheduledDate + "T00:00:00"), "M월 d일 (E)", {
        locale: ko,
      })
    : "날짜 미정";
  const timeLabel = source.startTime
    ? formatHourLabelShort(source.startTime)
    : "";
  const courtLabel =
    [source.courtVenue, source.courtNo].filter(Boolean).join(" ") || "장소 미정";
  const ruleLabel = describeRule(source.participationRule);

  const rows: Array<[string, string]> = [
    ["언제", `${dateLabel} ${timeLabel}`.trim()],
    ["어디서", courtLabel],
  ];
  if (source.title) rows.push(["제목", source.title]);
  rows.push(["정원", `${source.maxCapacity ?? "-"}명`]);
  if (source.numberOfCourts) rows.push(["코트", `${source.numberOfCourts}면`]);
  if (source.matchType && source.matchType !== "NONE") {
    rows.push(["타입", MATCH_TYPE_LABEL[source.matchType] ?? source.matchType]);
  }
  rows.push([
    "비용",
    source.cost ? `${source.cost.toLocaleString()}원` : "참가비 없음",
  ]);
  if (showParticipation) {
    rows.push([
      "참가신청",
      participationStartAt
        ? `${format(new Date(participationStartAt), "M월 d일 (E) ", {
            locale: ko,
          })}${formatHourLabelShort(
            format(new Date(participationStartAt), "HH:mm")
          )}${ruleLabel ? ` · ${ruleLabel}` : ""}`
        : "등록하자마자 바로",
    ]);
  }

  const canSave = !full && Boolean(source.courtVenue) && !already;

  const doSave = async () => {
    if (await save(name, source)) {
      setNaming(false);
      setName("");
    }
  };

  return (
    <div className="mt-6 rounded-3xl bg-accent/60 p-2">
      <div className="rounded-2xl bg-card px-4 py-4 shadow-sm ring-1 ring-primary/20">
        <p className="mb-3 text-center text-sm font-bold">이렇게 등록할게요</p>

        <dl className="space-y-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-3">
              <dt className="w-16 shrink-0 text-xs font-semibold text-muted-foreground">
                {k}
              </dt>
              <dd className="min-w-0 flex-1 text-sm font-bold text-foreground">
                {v}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 border-t border-border pt-3">
          {already ? (
            <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Star size={13} className="text-primary" />
              이미 «{already.templateName}» 으로 저장되어 있어요
            </p>
          ) : naming ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="w-40">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void doSave();
                    }
                  }}
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="즐겨찾기 이름"
                  autoFocus
                />
              </div>
              <Chip selected onClick={() => void doSave()}>
                저장
              </Chip>
              <Chip
                selected={false}
                onClick={() => {
                  setNaming(false);
                  setName("");
                  setError("");
                }}
              >
                취소
              </Chip>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                disabled={!canSave || busy}
                onClick={() => setNaming(true)}
                title={
                  full
                    ? "즐겨찾기가 꽉 찼어요"
                    : canSave
                      ? undefined
                      : "장소를 먼저 골라주세요"
                }
                className={cn(
                  chip,
                  canSave
                    ? chipManual
                    : "border-2 border-dashed border-border bg-transparent text-muted-foreground cursor-not-allowed"
                )}
              >
                <Star size={13} className="mr-1 inline align-[-2px]" />
                {full ? "즐겨찾기가 꽉 찼어요" : "이 설정을 즐겨찾기에 저장"}
              </button>
            </div>
          )}

          {error && (
            <p className="mt-2 text-center text-xs text-rose-500">{error}</p>
          )}
        </div>
      </div>
    </div>
  );
}
