-- 선착순(ARRIVAL) 대진 방식을 schedule.draw_type 허용값에 추가
-- V66 에서 ('AA','AB','SEED','MANUAL') 로 정의된 제약을 교체한다.
ALTER TABLE schedule DROP CONSTRAINT IF EXISTS schedule_draw_type_check;
ALTER TABLE schedule ADD CONSTRAINT schedule_draw_type_check
    CHECK (draw_type IN ('AA', 'AB', 'SEED', 'MANUAL', 'ARRIVAL'));
