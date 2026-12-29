package com.example.openrunapi.domain.schedule.model.dto;

import com.example.openrunapi.domain.schedule.model.MatchType;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class UpdateScheduleRequest {

    /** 구버전 클라이언트 호환용 표시명. 신규는 courtVenue 를 쓴다. */
    @Size(max = 100, message = "코트명은 100자를 초과할 수 없습니다.")
    private String courtName;

    /**
     * 코트 장소. 예: 골드, 공세, 기흥
     * 신규 클라이언트는 이쪽을 보낸다.
     */
    @Size(max = 100, message = "장소는 100자를 초과할 수 없습니다.")
    private String courtVenue;

    /**
     * 코트 번호. A/B/C 같은 문자 번호도 있어 문자열이다.
     * 코트를 여러 개 쓰면 쉼표로 이어붙인다: "1,6".
     */
    @Size(max = 40, message = "코트 번호는 40자를 초과할 수 없습니다.")
    private String courtNo;

    /** 일정 제목. 비우면 표시명이 "장소 번호" 가 된다 */
    @Size(max = 100, message = "제목은 100자를 초과할 수 없습니다.")
    private String title;

    /**
     * 구버전은 courtName, 신규는 courtVenue 를 보낸다. 둘 다 비면 거른다.
     */
    @AssertTrue(message = "코트 장소는 필수입니다.")
    public boolean isCourtLocationPresent() {
        return (courtVenue != null && !courtVenue.isBlank())
                || (courtName != null && !courtName.isBlank());
    }

    @NotNull(message = "일정 시간은 필수입니다")
    private LocalDateTime scheduledAt;

    @NotNull(message = "최대 정원은 필수입니다")
    @Min(value = 1, message = "최대 정원은 1명 이상이어야 합니다")
    private Integer maxCapacity;

    private BigDecimal cost;

    private String description;

    private Long reservedByUserId;

    private LocalDateTime participationStartAt;

    private MatchType matchType;

    @Min(value = 30, message = "기간은 최소 30분 이상이어야 합니다.")
    private Integer durationMinutes;

    @Min(value = 1, message = "코트 수는 1 이상이어야 합니다.")
    private Integer numberOfCourts;
}
