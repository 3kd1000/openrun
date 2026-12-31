-- 외부 대회 입상 기록.
--
-- 기존 award_winner 와 일부러 분리했다. 어워드는 "시즌 단위로 클럽원끼리
-- 경쟁해 한 명이 1위를 먹는" 구조라 (club_id, award_type, period) 유니크가
-- 걸려 있다. 입상은 시즌도 랭킹도 없는 1회성 사건이고, 같은 날 여러 건도
-- 가능해야 해서 그 제약을 쓸 수 없다.
--
-- club_id 를 둔 이유: 운영진이 증빙을 보고 부여하는 방식이라, 클럽에 묶지
-- 않으면 누구나 자기 클럽을 만들어 클럽장이 된 뒤 셀프 부여할 수 있다.
-- 클럽에 묶으면 그렇게 만든 뱃지는 그 가짜 클럽 안에서만 보인다.
CREATE TABLE tournament_achievement (
    id          BIGSERIAL PRIMARY KEY,
    club_id     BIGINT       NOT NULL REFERENCES club(id)  ON DELETE CASCADE,
    user_id     BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note        VARCHAR(200) NOT NULL,
    achieved_on DATE         NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by  BIGINT       REFERENCES users(id)
);

CREATE INDEX idx_tournament_achievement_club_user ON tournament_achievement (club_id, user_id);
CREATE INDEX idx_tournament_achievement_user      ON tournament_achievement (user_id);
