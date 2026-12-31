-- 선착순 대진: 도착 순서 체크인과 라운드 기록
--
-- 배경: 8명 정원으로 운영하면 한 명만 지각해도 7명이 되어 2코트(복식 8명)를
-- 못 돌린다. 1코트만 돌아 3명이 그냥 쉬게 된다. 그래서 정원을 9로 올려
-- 버퍼를 두고, 대진을 전날 미리 짜는 대신 당일 도착 순서로 현장에서 짠다.
--
-- 8게임(2코트 x 4라운드) 예산은 그대로이므로 9명이면 5명이 4게임,
-- 4명이 3게임을 한다. 늦게 온 순서대로 앞 라운드에 쉬므로, 지각자가
-- 들어가는 게임이 자연히 뒤로 밀린다.

-- 도착 순서. 1부터 시작하며 체크인하지 않았으면 NULL.
ALTER TABLE schedule_participant ADD COLUMN arrival_order INT;

-- 체크인 시각. 지각 자동 추정의 근거로만 쓰고, 최종 판정은 is_late 가 한다.
ALTER TABLE schedule_participant ADD COLUMN checked_in_at TIMESTAMPTZ;

-- 지각 여부. 참가 승점 1점이 여기에 걸린다.
-- 체크인 시각으로 자동 추정하되 총무가 고칠 수 있다. 총무가 도착한 사람들을
-- 몰아서 탭하면 시각만으로는 정시 도착자가 지각으로 찍히기 때문이다.
ALTER TABLE schedule_participant ADD COLUMN is_late BOOLEAN NOT NULL DEFAULT false;

-- 같은 일정 안에서 도착 순서는 중복될 수 없다. NULL 은 여럿 허용된다.
CREATE UNIQUE INDEX uq_schedule_participant_arrival
    ON schedule_participant (schedule_id, arrival_order)
    WHERE arrival_order IS NOT NULL;

-- 라운드 번호. 지금까지는 DrawService 가 (순번 / 코트수) 로 계산해서 응답에만
-- 싣고 버렸다. 지각자 합류로 남은 라운드를 다시 짤 때 라운드가 기준이 되는데,
-- 세션 중 코트 수를 수정하면 유도값이 조용히 어긋나므로 컬럼으로 박는다.
ALTER TABLE match ADD COLUMN round_no INT;

-- 기존 경기는 생성 당시 규칙(순번 / 코트수, 코트수 미지정이면 2)으로 채운다.
UPDATE match m
SET round_no = ((m.match_number - 1) / GREATEST(COALESCE(s.number_of_courts, 2), 1)) + 1
FROM schedule s
WHERE s.id = m.schedule_id
  AND m.round_no IS NULL
  AND m.match_number IS NOT NULL;
