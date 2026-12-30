import { useCallback, useEffect, useState } from "react";
import { Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "../../lib/utils";
import { scheduleTemplateService } from "../../services/scheduleTemplateService";
import type { ScheduleTemplate } from "../../types/scheduleTemplate";
import { Chip, ChipField, chip, chipManual } from "./step-block";
import { describeRule } from "./participation-start-rule";
import { formatHourLabelShort } from "../../utils/timeLabel";

/**
 * 일정 등록 즐겨찾기(프리셋).
 *
 * 한 번 걷어냈다가 되살렸다. 걷어낼 때 근거로 "SCHEDULE 템플릿이 전부
 * created == updated 라 재사용된 적이 없다" 를 들었는데 이건 틀린 추론이었다.
 * updated_at 은 프리셋을 "수정" 할 때만 바뀐다. 불러 쓰는 것은 읽기라 아무
 * 흔적도 남기지 않으므로, 그 수치로는 사용 여부를 알 방법이 애초에 없었다.
 * 실제로는 클럽 총무가 꾸준히 쓰고 있었다.
 *
 * 서버(테이블 · API)는 그대로 살아 있어서 화면만 새 칩 UI 에 맞춰 다시 붙였다.
 */

/** 한 사용자가 가질 수 있는 프리셋 수. 서버 제약이 아니라 화면이 길어지지 않게 두는 선. */
const MAX_PRESETS = 5;
const MAX_NAME_LENGTH = 20;

/** 프리셋이 폼에 풀어 놓는 값. */
export interface PresetPayload {
  courtVenue: string;
  courtNo: string | null;
  title: string;
  maxCapacity?: number;
  cost?: number;
  matchType?: string | null;
  numberOfCourts?: number;
  /** 모임 시작 시각 "21:00" */
  startTime?: string | null;
  /** 참가신청 규칙. 날짜가 정해져야 실제 일시가 나오므로 규칙 그대로 넘긴다. */
  participationRule?: string | null;
}

/** 프리셋으로 저장할 현재 폼 값. */
export interface PresetSource {
  courtVenue: string;
  courtNo: string | null;
  title: string;
  maxCapacity?: number;
  cost?: number;
  matchType?: string | null;
  numberOfCourts?: number;
  startTime?: string | null;
  participationRule?: string | null;
}

/**
 * 프리셋의 court_name 은 V91(장소/번호/제목 분리) 이전에 저장된 통짜 문자열이다.
 * V91 마이그레이션과 같은 규칙으로 풀어서 새 폼의 세 칸에 넣는다.
 *
 * 여기서 못 가르는 이름(예: "남4) 목요일 귀뚜라미")은 통째로 장소에 들어간다.
 * 불러온 뒤 두어 번 눌러 고치면 되는 수준이라, 이것 때문에 테이블을 바꾸지는 않는다.
 */
export function splitCourtName(raw: string | undefined | null): {
  courtVenue: string;
  courtNo: string | null;
  title: string;
} {
  const name = (raw ?? "").trim();
  if (!name) return { courtVenue: "", courtNo: null, title: "" };

  // V91 이 손으로 집어 준 예외들
  const known: Record<string, [string, string]> = {
    "펀펀 정기모임": ["펀펀", "정기모임"],
    "파미르 가을 운동회": ["파미르", "가을 운동회"],
    "동2방 교류전": ["동2방", "교류전"],
  };
  if (known[name]) {
    const [venue, title] = known[name];
    return { courtVenue: venue, courtNo: null, title };
  }

  let venue = name.replace(/\s*테니스장$/, "").trim() || name;

  // "골드 3", "기흥 A" 처럼 끝이 번호/알파벳이면 떼어낸다.
  const m = venue.match(/^(.*[^0-9A-Za-z\s])\s*([0-9]{1,2}|[A-Za-z])$/);
  if (m && m[1].trim().length >= 2) {
    const no = /^[A-Za-z]$/.test(m[2]) ? m[2].toUpperCase() : String(parseInt(m[2], 10));
    return { courtVenue: m[1].trim(), courtNo: no, title: "" };
  }

  // "골드CC" → "골드" 같은 표기 통일
  if (venue === "골두" || venue === "골드CC") venue = "골드";
  if (venue === "공세동") venue = "공세";

  return { courtVenue: venue, courtNo: null, title: "" };
}

/** 폼의 장소/번호/제목을 프리셋이 들고 있는 한 줄짜리 이름으로 되돌린다. */
function joinCourtName(s: PresetSource): string {
  return [s.courtVenue, s.courtNo, s.title].filter(Boolean).join(" ").trim();
}

/** 칩에 곁들일 한 줄 요약. 정원이 핵심이라 맨 앞에 둔다. */
function summarize(p: ScheduleTemplate): string {
  const parts: string[] = [];
  if (p.startTime) parts.push(formatHourLabelShort(p.startTime));
  if (p.maxCapacity) parts.push(`${p.maxCapacity}명`);
  if (p.numberOfCourts) parts.push(`${p.numberOfCourts}면`);
  if (p.cost) parts.push(`${Math.round(p.cost / 1000)}천원`);
  const rule = describeRule(p.participationRule);
  if (rule) parts.push(`신청 ${rule}`);
  return parts.join(" · ");
}

/**
 * 프리셋 목록과 저장·삭제를 한 군데서 쥔다.
 *
 * 상단 칩줄과 제출 전 확인 카드가 같은 목록을 봐야 한다. 각자 불러오면
 * 카드에서 저장한 게 위쪽 칩줄에 안 나타난다.
 */
export function useSchedulePresets() {
  const [presets, setPresets] = useState<ScheduleTemplate[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const all = await scheduleTemplateService.getUserTemplates();
      setPresets(all.filter((t) => t.templateType === "SCHEDULE"));
    } catch {
      // 즐겨찾기를 못 불러와도 일정 등록 자체는 막지 않는다.
      setPresets([]);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (name: string, source: PresetSource) => {
      const trimmed = name.trim();
      if (!trimmed) return false;
      setBusy(true);
      setError("");
      try {
        await scheduleTemplateService.createTemplate({
          templateType: "SCHEDULE",
          templateName: trimmed.slice(0, MAX_NAME_LENGTH),
          courtName: joinCourtName(source),
          maxCapacity: source.maxCapacity,
          cost: source.cost,
          matchType: source.matchType,
          numberOfCourts: source.numberOfCourts,
          startTime: source.startTime,
          participationRule: source.participationRule,
        });
        await reload();
        return true;
      } catch {
        setError("같은 이름이 이미 있거나 저장에 실패했습니다.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload]
  );

  const remove = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        await scheduleTemplateService.deleteTemplate(id);
        await reload();
      } catch {
        setError("삭제에 실패했습니다.");
      } finally {
        setBusy(false);
      }
    },
    [reload]
  );

  return { presets, busy, error, setError, save, remove, full: presets.length >= MAX_PRESETS };
}

export type PresetStore = ReturnType<typeof useSchedulePresets>;

/** 프리셋을 폼에 풀 수 있는 형태로 바꾼다. */
export function toPayload(p: ScheduleTemplate): PresetPayload {
  const { courtVenue, courtNo, title } = splitCourtName(p.courtName);
  return {
    courtVenue,
    courtNo,
    title,
    maxCapacity: p.maxCapacity,
    cost: p.cost,
    matchType: p.matchType,
    numberOfCourts: p.numberOfCourts,
    startTime: p.startTime,
    participationRule: p.participationRule,
  };
}

interface Props {
  /** 지금 폼에 들어 있는 값. "현재 설정 저장" 이 이걸 그대로 담는다. */
  source: PresetSource;
  onApply: (payload: PresetPayload) => void;
  store: PresetStore;
}

export default function SchedulePresets({ source, onApply, store }: Props) {
  const { presets, busy, error, setError, save, remove, full } = store;
  const [appliedId, setAppliedId] = useState<number | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const apply = (p: ScheduleTemplate) => {
    setAppliedId(p.id);
    onApply(toPayload(p));
  };

  const doSave = async () => {
    if (await save(name, source)) {
      setNaming(false);
      setName("");
    }
  };

  const doRemove = async (id: number) => {
    if (appliedId === id) setAppliedId(null);
    await remove(id);
  };

  const canSave = !full && Boolean(source.courtVenue);

  // 비었다고 통째로 숨기면 기능이 있다는 걸 알 길이 없다. 처음 쓰는 사람에게
  // 가장 중요한 게 "이런 게 있다" 라서, 빈 상태에서도 자리를 지키고 안내를 둔다.
  const hint = full
    ? `최대 ${MAX_PRESETS}개까지 저장됩니다`
    : presets.length === 0
      ? "아래를 채운 뒤 저장해두면 다음부터 한 번에 불러옵니다"
      : "눌러서 한 번에 채웁니다";

  return (
    <ChipField label="즐겨찾기" hint={hint}>
      {presets.map((p) => (
        <span key={p.id} className="relative inline-flex">
          <Chip selected={appliedId === p.id} onClick={() => apply(p)}>
            <Star size={14} className="mr-1 inline align-[-2px]" />
            {p.templateName}
            {/* 이름만으로는 "펀펀 8명" 과 "펀펀 4명" 을 가를 수 없다.
                무엇이 담겼는지 눌러보기 전에 보이게 한다. */}
            {summarize(p) && (
              <span
                className={cn(
                  "ml-1.5 text-xs font-semibold",
                  appliedId === p.id ? "text-white/75" : "text-muted-foreground"
                )}
              >
                {summarize(p)}
              </span>
            )}
          </Chip>
          <button
            type="button"
            aria-label={`${p.templateName} 즐겨찾기 삭제`}
            disabled={busy}
            onClick={() => doRemove(p.id)}
            className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-white text-muted-foreground shadow-sm hover:border-rose-400 hover:text-rose-500"
          >
            <X size={12} />
          </button>
        </span>
      ))}

      {naming ? (
        <span className="inline-flex items-center gap-1.5">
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
        </span>
      ) : (
        !full && (
          <button
            type="button"
            disabled={!canSave}
            onClick={() => setNaming(true)}
            title={canSave ? undefined : "장소를 먼저 골라주세요"}
            className={cn(
              chip,
              canSave
                ? chipManual
                : "border-2 border-dashed border-border bg-transparent text-muted-foreground cursor-not-allowed"
            )}
          >
            + 현재 설정 저장
          </button>
        )
      )}

      {error && (
        <p className="mt-1 w-full text-xs text-rose-500">{error}</p>
      )}
    </ChipField>
  );
}
