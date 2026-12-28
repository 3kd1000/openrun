package com.example.openrunapi.domain.schedule.model.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

import java.util.List;

/**
 * 일정 등록 화면의 장소/번호 칩에 쓰는 이력.
 *
 * 운영 데이터를 보고 정한 방식이다. 코트명을 평면으로 추천하면 칩 6개로 68% 를
 * 덮지만, 장소와 번호를 나누면 같은 6개로 92% 를 덮는다. '골드1~6' 처럼 번갈아
 * 쓰는 코트가 많아 최근순은 36% 에 그치므로 빈도순을 쓴다.
 */
@Getter
@AllArgsConstructor
public class CourtSuggestionResponse {

    private final List<VenueSuggestion> venues;

    @Getter
    @AllArgsConstructor
    public static class VenueSuggestion {
        /** 장소명. 예: 골드 */
        private final String venue;
        /** 이 장소로 등록된 일정 수. 정렬 근거를 화면에서도 쓸 수 있게 내려준다 */
        private final long useCount;
        /**
         * 이 장소에서 실제로 쓴 코트 번호만. 고정 다이얼이 맞지 않는 이유가 여기 있다.
         * 골드는 1~9, 기흥은 A·B, 왕배는 1·2·5·8 처럼 띄엄띄엄이다.
         * 비어 있으면 번호 단계를 건너뛴다 (펀펀·공세가 그렇다).
         */
        private final List<String> courtNos;
    }
}
