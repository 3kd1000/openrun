package com.example.openrunapi.domain.schedule.model.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * 도착 체크인 일괄 갱신 요청.
 *
 * 한 명씩 증분으로 보내지 않고 <b>현재 상태 전체</b>를 보낸다. 되돌리기와 순서
 * 변경이 공짜로 되고, (schedule_id, arrival_order) 유니크 인덱스와 중간 상태에서
 * 충돌할 일도 없기 때문이다. 목록에 없는 참가자는 체크인이 해제된다.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class CheckInRequest {

    /** 도착한 순서대로 나열한 참가자. 리스트 순서가 곧 arrival_order 다. */
    private List<Arrival> arrivals;

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Arrival {
        private Long participantId;

        /**
         * 지각 여부. null 이면 서버가 "체크인 시각 > 모임 시작 시각"으로 추정한다.
         * 총무가 토글하면 true/false 가 명시적으로 넘어오고 추정을 덮어쓴다.
         */
        private Boolean late;
    }
}
