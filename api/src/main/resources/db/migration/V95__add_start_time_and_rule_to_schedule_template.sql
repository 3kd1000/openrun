-- 즐겨찾기(프리셋)에 "모임 시작 시각" 과 "참가신청 규칙" 을 함께 담는다.
--
-- 지금까지 프리셋은 코트·정원·비용·모임타입·코트수만 들고 있었다. 그래서
-- 불러온 뒤에도 시작 시각과 참가신청 시작일을 매번 다시 골라야 했는데,
-- 운영 데이터를 보면 둘 다 사실상 고정이다(21시 98.8%, 전달 27일 21시 93.8%).
-- 매번 달라지는 건 날짜 하나뿐이라, 나머지를 프리셋에 묶는다.
--
-- participation_rule 을 기존 participation_start_pattern 에 얹지 않고 새로
-- 만드는 이유: 기존 컬럼은 "매달 27일 21:00" 이라는 사람이 읽는 형식에
-- 정규식 검증이 걸려 있고 PARTICIPATION_START 타입 4건이 그 형식으로 들어
-- 있다. 규칙은 "매월/매주/바로열기 + 날짜 + 시각" 을 기계가 읽는 형식이라
-- 담을 수 없다. 기존 컬럼과 그 데이터는 건드리지 않는다.
--
-- 형식
--   start_time        : "21:00" (HH:mm)
--   participation_rule: "off" | "monthly:<1-31|last>:<0-23>" | "weekly:<0-6>:<0-23>"
ALTER TABLE schedule_template ADD COLUMN IF NOT EXISTS start_time VARCHAR(5);
ALTER TABLE schedule_template ADD COLUMN IF NOT EXISTS participation_rule VARCHAR(30);

COMMENT ON COLUMN schedule_template.start_time IS '모임 시작 시각 HH:mm';
COMMENT ON COLUMN schedule_template.participation_rule IS '참가신청 규칙 off|monthly:D:H|weekly:W:H';
