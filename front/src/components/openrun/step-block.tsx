import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * 일정 등록의 "한 단계" 공통 틀.
 *
 * 단계를 늘 함께 쌓아 보여준다. 처음에 한 단계씩 교체하는 방식으로 만들었더니
 * 장소를 고르는 순간 장소 칩이 사라지고 번호 칩이 그 자리에 들어와서, 화면이
 * 바뀐 걸 알아채지 못하고 번호를 안 고른 채 저장하는 일이 생겼다.
 * 끝난 단계는 접어서 요약만 남기되 자리는 지킨다.
 *
 * 색 규칙: 회색은 "꺼져 있다"로 읽힌다. 아직 안 온 단계도 누를 수 있으므로
 * 회색을 쓰지 않고, 흰 바탕 + 주색 테두리/글자로 "순서를 기다리는 중"을 나타낸다.
 */

export const chip =
  "min-h-11 min-w-11 rounded-2xl px-4 py-2 text-sm font-bold " +
  "transition-all active:scale-95 cursor-pointer select-none";

/** 고르지 않은 칩. 흰 바탕 위에 또 연한 회색을 깔면 비활성처럼 보여서,
 *  테두리를 또렷하게 줘 "누를 수 있는 것"으로 읽히게 한다. */
export const chipIdle =
  "border-2 border-primary/35 bg-white text-foreground " +
  "hover:border-primary hover:bg-accent";

/** 고른 칩. 꽉 찬 주색 + 옅은 후광. */
export const chipPicked =
  "border-2 border-primary bg-primary text-white " +
  "shadow-md shadow-primary/25 ring-4 ring-primary/15";

/** 직접 입력. 점선으로 "다른 길"임을 보인다. */
export const chipManual =
  "border-2 border-dashed border-primary/40 bg-transparent text-accent-foreground " +
  "hover:border-primary hover:bg-accent";

/** 단계들을 담는 바깥 틀. */
export function StepGroup({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1.5 rounded-3xl bg-accent/60 p-2">{children}</div>;
}

export function StepBlock({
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
  summary?: React.ReactNode;
  onReopen: () => void;
  children?: React.ReactNode;
}) {
  // 끝났거나 아직 차례가 아닌 단계는 한 줄 요약으로 접는다. 눌러서 펼 수 있다.
  if (!active) {
    return (
      <button
        type="button"
        onClick={onReopen}
        className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-white/70"
      >
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            done
              ? "bg-primary text-white"
              : "border-2 border-primary/45 bg-white text-primary"
          )}
        >
          {done ? <Check size={13} /> : index}
        </span>
        <span className="text-sm font-semibold text-accent-foreground">{label}</span>
        <span className="ml-auto text-sm font-bold text-foreground">
          {summary ?? <span className="font-semibold text-primary/55">고르기</span>}
        </span>
      </button>
    );
  }

  return (
    <div className="rounded-2xl bg-card px-4 py-5 shadow-lg shadow-primary/10 ring-2 ring-primary/45">
      <div className="mb-4 flex flex-col items-center gap-1.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
          {index}
        </span>
        <p className="text-base font-bold">{label}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * 단계 안의 "완료" 버튼.
 *
 * 고르기만 하고 끝나면 끝난 건지 아닌지 알 수가 없다. 눌러서 접히는 동작이 있어야
 * "이 단계는 처리했다" 가 눈으로 확인된다.
 */
export function StepDoneButton({
  onClick,
  disabled,
  label = "완료",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div className="mt-4 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          "min-h-11 rounded-2xl px-8 text-sm font-bold transition-all",
          "active:scale-95 disabled:cursor-not-allowed",
          disabled
            ? "bg-muted text-muted-foreground opacity-60"
            : "bg-primary text-white shadow-md shadow-primary/25"
        )}
      >
        {label}
      </button>
    </div>
  );
}

/** 라벨 + 칩 한 줄. 세부 설정처럼 고를 값이 몇 개뿐인 항목에 쓴다. */
export function ChipField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">
        {label}
        {hint && <span className="ml-1.5 font-normal">{hint}</span>}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** 칩 하나. 고르면 주색으로 찬다. */
export function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(chip, selected ? chipPicked : chipIdle)}
    >
      {children}
    </button>
  );
}
