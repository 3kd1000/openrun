-- 코트명을 장소 / 코트번호 / 제목 셋으로 쪼갠다.
--
-- 배경: court_name 이 자유 입력이라 같은 코트가 여러 표기로 갈라져 있었다.
--   골드  → 골드1, 골드 2번, 골드7번, 골드8, 골드CC 등 13가지
--   기흥  → 코트는 A·B 둘뿐인데 기흥A/기흥a/기흥B/기흥b/기흥 B/기흥B코트 6가지
--   골두6 은 골드6 오타이고, '동백 2번' 과 '동백 2코트' 는 같은 코트다.
-- 이 상태로는 코트별 집계가 불가능하고, 등록할 때마다 전체를 타이핑해야 했다.
--
-- court_name 은 삭제하지 않고 표시용 파생값으로 남긴다.
--   표시명 = 장소 + 번호 + 제목 (있는 것만)
-- 이 규칙이면 '펀펀 정기모임', '파미르 가을 운동회' 가 그대로 재현되므로
-- 화면 12곳과 검색 코드를 건드리지 않아도 된다.
--
-- 아이디 목록이 아니라 문자열 패턴으로 쓴 이유: dev_db 도 같은 변환을 받아야
-- 하는데 그쪽은 데이터가 다르다.

ALTER TABLE schedule ADD COLUMN court_venue VARCHAR(100);
ALTER TABLE schedule ADD COLUMN court_no    VARCHAR(10);
ALTER TABLE schedule ADD COLUMN title       VARCHAR(100);

COMMENT ON COLUMN schedule.court_venue IS '코트 장소. 예: 골드, 공세, 기흥';
COMMENT ON COLUMN schedule.court_no    IS '코트 번호. 숫자만이 아니라 A/B/C 도 있어 문자열이다';
COMMENT ON COLUMN schedule.title       IS '일정 제목. 비우면 표시명이 "장소 번호" 가 된다';

-- ── 1) 일단 전부 장소 = 원본 ─────────────────────────────────────────
UPDATE schedule SET court_venue = btrim(court_name);

-- ── 2) 행사 이름이 섞인 것은 제목으로 떼어낸다 ────────────────────────
-- 장소와 행사명의 경계는 기계적으로 가를 수 없어, 확인된 것만 명시한다.
UPDATE schedule SET court_venue = '펀펀',   title = '정기모임'
 WHERE btrim(court_name) = '펀펀 정기모임';
UPDATE schedule SET court_venue = '파미르', title = '가을 운동회'
 WHERE btrim(court_name) = '파미르 가을 운동회';
UPDATE schedule SET court_venue = '동2방',  title = '교류전'
 WHERE btrim(court_name) = '동2방 교류전';

-- ── 3) 꼬리의 단위어를 떼어낸다: '번코트','번','코트','존' ─────────────
-- 반드시 바로 앞이 번호(숫자/알파벳)일 때만 단위어로 본다. 이 조건이 없으면
-- '센터코트', '지금배수지코트' 처럼 이름의 일부인 '코트' 까지 떼어버린다.
-- '번 코트' 처럼 사이가 띄어진 표기도 받는다. '골드 1번 코트' 가 대표적이다.
-- 대체 순서상 '번 코트' 가 '번' 보다 먼저 와야 한다. 아니면 '번' 만 떼고
-- '골드 1 코트' 가 남는다.
UPDATE schedule
   SET court_venue = btrim(regexp_replace(
         court_venue, '([0-9A-Za-z])[[:space:]]*(번[[:space:]]*코트|번|코트|존)$', '\1'))
 WHERE title IS NULL
   AND court_venue ~ '([0-9A-Za-z])[[:space:]]*(번[[:space:]]*코트|번|코트|존)$'
   AND length(btrim(regexp_replace(
         court_venue, '([0-9A-Za-z])[[:space:]]*(번[[:space:]]*코트|번|코트|존)$', '\1'))) >= 2;

-- ── 4) 꼬리의 코트번호를 분리한다 ────────────────────────────────────
-- 장소 쪽이 영숫자가 아닌 글자(한글 등)로 끝나야 쪼갠다. 이 조건 하나로
-- '골드CC'(앞 글자도 알파벳)가 골드C + C 로 잘못 갈라지는 걸 막는다.
UPDATE schedule s
   SET court_venue = btrim(m[1]),
       court_no    = CASE WHEN m[2] ~ '^[A-Za-z]$' THEN upper(m[2])
                          ELSE (m[2])::int::text END
  FROM (
    SELECT id,
           regexp_match(court_venue,
                        '^(.*[^0-9A-Za-z[:space:]])[[:space:]]*([0-9]{1,2}|[A-Za-z])$') AS m
      FROM schedule
     WHERE title IS NULL
  ) x
 WHERE s.id = x.id
   AND x.m IS NOT NULL
   AND length(btrim(x.m[1])) >= 2;

-- ── 5) 번호를 뗀 뒤에 '테니스장' 접미사를 떼어낸다 ────────────────────
-- 순서가 중요하다. '둔전테니스장 B코트' 는 번호를 먼저 떼야 둔전 + B 가 된다.
-- 공원 / 체육공원 / 테니스파크는 고유명사의 일부라 건드리지 않는다.
UPDATE schedule
   SET court_venue = btrim(regexp_replace(court_venue, '[[:space:]]*테니스장$', ''))
 WHERE court_venue ~ '테니스장$'
   AND length(btrim(regexp_replace(court_venue, '[[:space:]]*테니스장$', ''))) >= 2;

-- ── 6) 표기 통일 (운영자가 직접 확인해 준 것만) ───────────────────────
-- 약어 확장을 추측으로 하면 안 된다. 아래는 전부 들은 내용이다.
UPDATE schedule SET court_venue = '골드'           WHERE court_venue IN ('골두', '골드CC');
UPDATE schedule SET court_venue = '공세'           WHERE court_venue = '공세동';
UPDATE schedule SET court_venue = '신천생활체육공원' WHERE court_venue = '신천';
UPDATE schedule SET court_venue = '양지근린공원'    WHERE court_venue = '양지';
UPDATE schedule SET court_venue = '수지체육공원'    WHERE court_venue = '수체공';
UPDATE schedule SET court_venue = '수원올림픽공원'  WHERE court_venue = '수원올공';

-- ── 7) 빈 값 방어 후 NOT NULL ────────────────────────────────────────
UPDATE schedule SET court_venue = btrim(court_name)
 WHERE court_venue IS NULL OR btrim(court_venue) = '';

ALTER TABLE schedule ALTER COLUMN court_venue SET NOT NULL;

-- ── 8) 표시명 재계산 ─────────────────────────────────────────────────
-- 장소 + 번호 + 제목 순으로 전부 이어붙인다. 번호는 어느 코트인지를 가리키므로
-- 제목이 있다고 밀어내면 안 된다.
UPDATE schedule
   SET court_name = court_venue
                 || coalesce(' ' || court_no, '')
                 || coalesce(' ' || title, '');

CREATE INDEX idx_schedule_club_venue ON schedule (club_id, court_venue);
