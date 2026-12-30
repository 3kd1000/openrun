import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "../../lib/utils";
import { StepDoneButton, chip, chipIdle, chipPicked } from "./step-block";
import { NativeSelect } from "./native-select";
import { formatHourLabel, formatHourLabelShort } from "../../utils/timeLabel";

/**
 * 참가신청이 열리는 시각을, 아웃룩 규칙처럼 "주기 → 날짜 → 시각" 으로 고른다.
 *
 * 예전에는 날짜 + 시 + 분 입력칸 세 개를 매번 채워야 했다. 운영 데이터를 보면
 * 그렇게 받을 이유가 없었다 (일정 240건 기준):
 *   - 237건(98.8%) 이 일정이 있는 달의 "바로 전 달" 에 열린다
 *   - 225건(93.8%) 이 27일, 237건(98.8%) 이 21시
 *   - 분은 240건 전부 :00 → 분 입력칸 자체를 없앴다
 * 그래서 기본값을 "매월 27일 오후 9시" 로 두고, 세 번만 누르면 끝나게 했다.
 *
 * 저장되는 값은 예전과 똑같은 참가신청 시작 일시 하나다. 규칙은 그 값을
 * 계산하는 방법일 뿐이라 서버와 DB 는 바뀌지 않는다.
 */

type Mode = "off" | "monthly" | "weekly" | "custom";
/** 매월 규칙의 날짜. "last" 는 말일. */
type MonthDay = number | "last";

const DEFAULT_DAY: MonthDay = 27;
const DEFAULT_HOUR = 21;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const pad = (n: number) => String(n).padStart(2, "0");
const lastDayOf = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();
const toLocalIso = (d: Date, hour: number) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00:00`;

/** 일정이 있는 달의 전 달, 그 달의 N일. */
function monthlyDate(scheduledDate: string, day: MonthDay): Date | null {
  if (!scheduledDate) return null;
  const s = new Date(scheduledDate + "T00:00:00");
  if (Number.isNaN(s.getTime())) return null;
  const y = s.getFullYear();
  const m0 = s.getMonth() - 1; // Date 가 음수 달과 연도 넘김을 알아서 처리한다
  const base = new Date(y, m0, 1);
  const last = lastDayOf(base.getFullYear(), base.getMonth());
  const d = day === "last" ? last : Math.min(day, last);
  return new Date(base.getFullYear(), base.getMonth(), d);
}

/** 일정 날짜 직전의 해당 요일. */
function weeklyDate(scheduledDate: string, weekday: number): Date | null {
  if (!scheduledDate) return null;
  const s = new Date(scheduledDate + "T00:00:00");
  if (Number.isNaN(s.getTime())) return null;
  const back = (s.getDay() - weekday + 7) % 7 || 7; // 같은 요일이면 한 주 전
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() - back);
}

/**
 * 규칙을 문자열 하나로 굳힌다. 즐겨찾기는 "계산된 일시" 가 아니라 "규칙" 을
 * 저장해야 한다. 일시는 일정 날짜에 따라 매번 달라지기 때문이다.
 *
 *   "off" | "monthly:27:21" | "monthly:last:21" | "weekly:3:19"
 *
 * 날짜 지정(custom)은 특정 하루라 되풀이할 수 없다. 저장하지 않는다(null).
 */
export type ParticipationRule = string;

export function encodeRule(
  mode: Mode,
  day: MonthDay,
  weekday: number,
  hour: number
): ParticipationRule | null {
  if (mode === "off") return "off";
  if (mode === "monthly") return `monthly:${day}:${hour}`;
  if (mode === "weekly") return `weekly:${weekday}:${hour}`;
  return null; // custom
}

interface DecodedRule {
  mode: Mode;
  day: MonthDay;
  weekday: number;
  hour: number;
}

export function decodeRule(rule: string | null | undefined): DecodedRule | null {
  if (!rule) return null;
  if (rule === "off") {
    return { mode: "off", day: DEFAULT_DAY, weekday: 0, hour: DEFAULT_HOUR };
  }
  const [kind, a, b] = rule.split(":");
  const hour = Number(b);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (kind === "monthly") {
    const day: MonthDay = a === "last" ? "last" : Number(a);
    if (day !== "last" && (!Number.isInteger(day) || day < 1 || day > 31)) return null;
    return { mode: "monthly", day, weekday: 0, hour };
  }
  if (kind === "weekly") {
    const weekday = Number(a);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return null;
    return { mode: "weekly", day: DEFAULT_DAY, weekday, hour };
  }
  return null;
}

/** 규칙 + 일정 날짜 → 실제 참가신청 시작 일시. 프리셋을 불러올 때 쓴다. */
export function resolveRule(
  scheduledDate: string,
  rule: string | null | undefined
): string | null {
  const d = decodeRule(rule);
  if (!d || d.mode === "off") return null;
  const base =
    d.mode === "monthly"
      ? monthlyDate(scheduledDate, d.day)
      : weeklyDate(scheduledDate, d.weekday);
  return base ? toLocalIso(base, d.hour) : null;
}

/** 규칙을 사람이 읽는 한 줄로. 즐겨찾기 칩 요약에 쓴다. */
export function describeRule(rule: string | null | undefined): string | null {
  const d = decodeRule(rule);
  if (!d) return null;
  if (d.mode === "off") return "바로 열기";
  const time = formatHourLabelShort(`${pad(d.hour)}:00`);
  if (d.mode === "monthly") {
    return `전달 ${d.day === "last" ? "말일" : `${d.day}일`} ${time}`;
  }
  return `${WEEKDAYS[d.weekday]}요일 ${time}`;
}

interface Props {
  /** 일정 날짜 (yyyy-MM-dd). 규칙은 이 날짜를 기준으로 계산된다. */
  scheduledDate: string;
  value: string | null;
  onChange: (v: string | null) => void;
  /**
   * 즐겨찾기에서 불러온 규칙. 있으면 value 를 되짚는 대신 이걸로 칩을 맞춘다.
   *
   * value(계산된 일시) 만으로는 규칙을 정확히 되짚을 수 없다. "매월 말일" 은
   * 31일로 읽히고 "매주 목" 은 날짜 지정으로 읽힌다. 규칙을 아는 경우에는
   * 추측하지 않는다. 바뀔 때 다시 읽히도록 부모가 key 로 remount 한다.
   */
  initialRule?: string | null;
  /** 규칙이 바뀔 때마다 알려준다. 즐겨찾기 저장이 이 값을 담는다. */
  onRuleChange?: (rule: ParticipationRule | null) => void;
}

export default function ParticipationStartRule({
  scheduledDate,
  value,
  onChange,
  initialRule,
  onRuleChange,
}: Props) {
  // 즐겨찾기에서 규칙을 그대로 받았으면 그걸 쓴다. 추측보다 정확하다.
  const seeded = decodeRule(initialRule);

  // 기존 일정을 수정할 때는 저장된 값에서 규칙을 되짚는다.
  // 전 달 + 해당 일자로 맞아떨어지면 "매월", 아니면 "직접".
  const [mode, setMode] = useState<Mode>(() => {
    if (seeded) return seeded.mode;
    if (!value) return "off";
    const d = new Date(value);
    const guess = monthlyDate(scheduledDate, d.getDate());
    const sameMonth =
      guess &&
      guess.getFullYear() === d.getFullYear() &&
      guess.getMonth() === d.getMonth();
    return sameMonth ? "monthly" : "custom";
  });
  const [day, setDay] = useState<MonthDay>(() =>
    seeded ? seeded.day : value ? new Date(value).getDate() : DEFAULT_DAY,
  );
  const [weekday, setWeekday] = useState(() =>
    seeded ? seeded.weekday : value ? new Date(value).getDay() : 0,
  );
  const [hour, setHour] = useState(() =>
    seeded ? seeded.hour : value ? new Date(value).getHours() : DEFAULT_HOUR,
  );
  // 펼친 상태인지. 다 고르고 "완료" 를 누르면 접혀서 한 줄 요약만 남는다.
  // 접혀 있어야 "설정이 끝났다" 가 눈에 보인다.
  const [editing, setEditing] = useState(false);
  const [customDate, setCustomDate] = useState(() =>
    value ? value.slice(0, 10) : "",
  );
  const [dayManual, setDayManual] = useState(
    () => mode === "monthly" && day !== 27 && day !== 28,
  );
  const [hourManual, setHourManual] = useState(
    () => mode !== "off" && hour !== 21 && hour !== 19,
  );

  // 규칙이 바뀌면 실제 일시를 다시 계산해 위로 올린다.
  const resolved =
    mode === "off"
      ? null
      : mode === "monthly"
        ? monthlyDate(scheduledDate, day)
        : mode === "weekly"
          ? weeklyDate(scheduledDate, weekday)
          : customDate
            ? new Date(customDate + "T00:00:00")
            : null;
  const resolvedIso = resolved ? toLocalIso(resolved, hour) : null;

  // 이미 지난 시각이면 "열려요" 가 거짓말이 된다.
  // 1월 일정을 1월에 들어와서 등록하면 전달 27일은 벌써 지났다. 그 경우를 짚어준다.
  const alreadyOpen = !!resolvedIso && new Date(resolvedIso) <= new Date();
  const schedLabel = scheduledDate
    ? format(new Date(scheduledDate + "T00:00:00"), "M월 d일", { locale: ko })
    : "";

  useEffect(() => {
    if (resolvedIso !== value) onChange(resolvedIso);
    // value 를 의존성에 넣으면 부모가 돌려준 값으로 다시 돌아 루프가 된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedIso]);

  // 즐겨찾기 저장이 담을 수 있도록 규칙 자체도 올려보낸다.
  const encoded = encodeRule(mode, day, weekday, hour);
  useEffect(() => {
    onRuleChange?.(encoded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoded]);

  const summaryText =
    mode === "off"
      ? "등록하자마자 바로 신청할 수 있어요."
      : resolved
        ? `${schedLabel} 일정, ${format(resolved, "M월 d일 (E)", {
            locale: ko,
          })} ${formatHourLabelShort(`${pad(hour)}:00`)}${
            alreadyOpen ? "부터 열려 있어요." : "에 열려요."
          }`
        : "날짜를 고르면 언제 열리는지 알려드릴게요.";

  // ── 접힌 모습 ──
  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex w-full items-center gap-3 rounded-2xl bg-accent/50 px-4 py-3 text-left transition-colors hover:bg-accent/80"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <Check size={13} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-muted-foreground">
            참가신청
          </span>
          <span className="block text-sm font-bold text-foreground">
            {summaryText}
          </span>
          {alreadyOpen && (
            <span className="block text-xs font-semibold text-amber-600">
              이미 지난 시각이라, 등록하면 바로 신청을 받습니다.
            </span>
          )}
        </span>
        <span className="shrink-0 text-sm font-bold text-primary">바꾸기</span>
      </button>
    );
  }

  const modeChip = (m: Mode, label: string) => (
    <button
      key={m}
      type="button"
      onClick={() => setMode(m)}
      className={cn(chip, mode === m ? chipPicked : chipIdle)}
    >
      {label}
    </button>
  );

  return (
    <div className="rounded-2xl bg-accent/50 p-3">
      <p className="mb-3 text-center text-sm font-bold">
        참가신청을 언제 열까요?
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        {modeChip("off", "바로 열기")}
        {modeChip("monthly", "매월")}
        {modeChip("weekly", "매주")}
        {modeChip("custom", "날짜 지정")}
      </div>

      {mode === "monthly" && (
        <>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            일정 <span className="font-bold text-accent-foreground">전달</span>
            의 며칠에 열까요?
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            {([27, 28, "last"] as MonthDay[]).map((d) => (
              <button
                key={String(d)}
                type="button"
                onClick={() => {
                  setDay(d);
                  setDayManual(false);
                }}
                className={cn(
                  chip,
                  day === d && !dayManual ? chipPicked : chipIdle,
                )}
              >
                {d === "last" ? "말일" : `${d}일`}
              </button>
            ))}
            {dayManual ? (
              <div className="w-28">
                <NativeSelect
                  value={typeof day === "number" ? day : 1}
                  onChange={(e) => setDay(Number(e.target.value))}
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}일
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDayManual(true)}
                className={cn(chip, chipIdle)}
              >
                다른 날
              </button>
            )}
          </div>
        </>
      )}

      {mode === "weekly" && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {WEEKDAYS.map((w, i) => (
            <button
              key={w}
              type="button"
              onClick={() => setWeekday(i)}
              className={cn(chip, weekday === i ? chipPicked : chipIdle)}
            >
              {w}
            </button>
          ))}
        </div>
      )}

      {mode === "custom" && (
        <div className="mx-auto mt-3 max-w-xs">
          <input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
      )}

      {mode !== "off" && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {[21, 19].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                setHour(h);
                setHourManual(false);
              }}
              className={cn(
                chip,
                hour === h && !hourManual ? chipPicked : chipIdle,
              )}
            >
              {formatHourLabelShort(`${pad(h)}:00`)}
            </button>
          ))}
          {hourManual ? (
            <div className="w-40">
              <NativeSelect
                value={hour}
                onChange={(e) => setHour(Number(e.target.value))}
              >
                {Array.from({ length: 24 }, (_, i) => i).map((h) => (
                  <option key={h} value={h}>
                    {formatHourLabel(`${pad(h)}:00`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setHourManual(true)}
              className={cn(chip, chipIdle)}
            >
              다른 시각
            </button>
          )}
        </div>
      )}

      {/* 규칙만 보면 실제로 언제 열리는지 안 와닿는다. 계산 결과를 그대로 보여준다.
          "1월 일정 → 12월 27일" 처럼 두 날짜를 같이 보여야 한 눈에 검산이 된다. */}
      <p className="mt-3 text-center text-xs text-accent-foreground">
        {mode === "off" ? (
          "등록하자마자 바로 신청할 수 있어요."
        ) : resolved ? (
          <>
            <span className="font-semibold">{schedLabel} 일정</span>,{" "}
            <span className="font-bold">
              {format(resolved, "M월 d일 (E)", { locale: ko })}{" "}
              {formatHourLabelShort(`${pad(hour)}:00`)}
            </span>
            {alreadyOpen ? "부터 열려 있어요." : "에 열려요."}
          </>
        ) : (
          "날짜를 고르면 언제 열리는지 알려드릴게요."
        )}
      </p>

      {/* 이미 지난 시각이면 등록하자마자 신청을 받게 된다. 의도한 게 아닐 수 있다. */}
      {alreadyOpen && (
        <p className="mt-1.5 text-center text-xs font-semibold text-amber-600">
          이미 지난 시각이라, 등록하면 바로 신청을 받습니다.
        </p>
      )}

      <StepDoneButton onClick={() => setEditing(false)} />
    </div>
  );
}
