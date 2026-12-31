package com.example.openrunapi.domain.award.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDate;

public class TournamentAchievementDtos {

    @Getter
    @Setter
    @NoArgsConstructor
    public static class GrantRequest {
        @NotNull(message = "대상 클럽원을 선택해 주세요.")
        private Long userId;

        @NotBlank(message = "입상 내용을 적어 주세요.")
        @Size(max = 200, message = "입상 내용은 200자까지 쓸 수 있습니다.")
        private String note;

        @NotNull(message = "입상일을 선택해 주세요.")
        private LocalDate achievedOn;
    }

    @Getter
    @Builder
    @AllArgsConstructor
    public static class Response {
        private Long id;
        private Long userId;
        private String userName;
        private String note;
        private LocalDate achievedOn;
        private Long createdBy;
        private String createdByName;
    }
}
