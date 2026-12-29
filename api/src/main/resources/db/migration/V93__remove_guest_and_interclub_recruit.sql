-- 게스트 모집 / 교류전 모집 기능 제거
--
-- 운영 데이터 근거 (2026-12-29 기준):
--   external_request 48건이 전부 type=JOIN 이고, GUEST/INTERCLUB 요청은 0건.
--   posts 1건, 즉 모집 문의글도 사실상 없다.
--   schedule 317건 중 guest_recruit_open / interclub_recruit_open 이 true 인 건도 없다.
--
-- 클럽 밖의 사람을 불러 모으는 그림을 기대하고 만들었지만, 실제 사용은
-- 전부 클럽 내부 운영(일정 등록 / 참가 신청 / 대진 / 결과)에 쏠려 있었다.
-- 화면·API·DTO를 모두 걷어냈으므로 컬럼도 함께 정리한다.
--
-- external_request 테이블 자체는 가입신청(JOIN)이 계속 쓰므로 남긴다.

ALTER TABLE schedule DROP COLUMN IF EXISTS guest_recruit_open;
ALTER TABLE schedule DROP COLUMN IF EXISTS guest_recruit_note;
ALTER TABLE schedule DROP COLUMN IF EXISTS interclub_recruit_open;
ALTER TABLE schedule DROP COLUMN IF EXISTS interclub_recruit_note;

ALTER TABLE club_policy DROP COLUMN IF EXISTS interclub_recruitment_open;
