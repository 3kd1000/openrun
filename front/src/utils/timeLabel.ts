/**
 * "21:00" 같은 24시간 문자열을 사람이 말하는 대로 바꾼다.
 *
 * 테니스 일정은 정시 단위라 분은 버린다. 운영 데이터에서 클럽 1의 일정은
 * 96.9% 가 06:00 이고, 사람들은 그걸 "여섯시"라고 부르지 "06:00" 이라 하지 않는다.
 *
 * 12시는 둘 다 헷갈리는 자리라 괄호로 못박는다.
 *   0  → 오전 12시 (자정)
 *   6  → 오전 6시
 *   12 → 오후 12시 (정오)
 *   21 → 오후 9시
 */
export function formatHourLabel(hhmm: string): string {
  const hour = Number(hhmm.slice(0, 2));
  if (!Number.isFinite(hour)) return hhmm;
  if (hour === 0) return "오전 12시 (자정)";
  if (hour === 12) return "오후 12시 (정오)";
  if (hour < 12) return `오전 ${hour}시`;
  return `오후 ${hour - 12}시`;
}

/** 요약 줄처럼 좁은 자리에서는 괄호 설명을 뺀다. */
export function formatHourLabelShort(hhmm: string): string {
  const hour = Number(hhmm.slice(0, 2));
  if (!Number.isFinite(hour)) return hhmm;
  if (hour === 0) return "오전 12시";
  if (hour < 12) return `오전 ${hour}시`;
  if (hour === 12) return "오후 12시";
  return `오후 ${hour - 12}시`;
}
