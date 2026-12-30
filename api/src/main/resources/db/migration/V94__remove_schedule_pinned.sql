-- 일정 고정(PIN) 기능 제거.
--
-- 일정 상세의 "일정 고정 / 고정 해제" 버튼과, 클럽 탭·캘린더뷰·리스트뷰에서
-- 고정된 일정에 붙던 별표 표시를 함께 걷어냈다.
-- 운영 데이터 기준 318건 중 고정된 일정은 1건(id 362)뿐이었다.
--
-- 이 컬럼이 사라지면서 SCHEDULE_MAINTENANCE 배치의 "과거 일정 pinned 자동 OFF"
-- 절반도 할 일이 없어져 함께 제거했다. 배치는 클럽 활동 요약 갱신만 남는다.
ALTER TABLE schedule DROP COLUMN IF EXISTS pinned;
