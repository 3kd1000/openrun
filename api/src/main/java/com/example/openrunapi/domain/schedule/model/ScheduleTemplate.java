package com.example.openrunapi.domain.schedule.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;

@Getter
@Entity
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
@Table(name = "schedule_template",
        uniqueConstraints = @UniqueConstraint(
                name = "idx_schedule_template_user_type_name",
                columnNames = {"user_id", "template_type", "template_name"}
        ),
        indexes = {
                @Index(name = "idx_schedule_template_user_id", columnList = "user_id")
        }
)
public class ScheduleTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "template_type", length = 30, nullable = false)
    private TemplateType templateType;

    @Column(name = "template_name", length = 20, nullable = false)
    private String templateName;

    @Column(name = "court_name", length = 100)
    private String courtName;

    @Column(name = "max_capacity")
    private Integer maxCapacity;

    @Column(name = "cost", precision = 10, scale = 2)
    private BigDecimal cost;

    @Column(name = "court_address", length = 200)
    private String courtAddress;

    @Column(name = "region", length = 50)
    private String region;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_type", length = 20)
    private MatchType matchType;

    @Column(name = "number_of_courts")
    private Integer numberOfCourts;

    @Column(name = "participation_start_pattern", length = 50)
    private String participationStartPattern;

    /** 모임 시작 시각 "21:00". 날짜는 매번 다르지만 시각은 사실상 고정이라 프리셋에 담는다. */
    @Column(name = "start_time", length = 5)
    private String startTime;

    /** 참가신청 규칙. "off" | "monthly:27:21" | "weekly:3:19" */
    @Column(name = "participation_rule", length = 30)
    private String participationRule;

    @CreatedDate
    @Column(name = "created_at", updatable = false, nullable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    public ScheduleTemplate(Long userId, TemplateType templateType, String templateName,
                            String courtName, Integer maxCapacity, BigDecimal cost,
                            String courtAddress, String region, MatchType matchType,
                            Integer numberOfCourts, String participationStartPattern,
                            String startTime, String participationRule) {
        this.userId = userId;
        this.templateType = templateType;
        this.templateName = templateName;
        this.courtName = courtName;
        this.maxCapacity = maxCapacity;
        this.cost = cost;
        this.courtAddress = courtAddress;
        this.region = region;
        this.matchType = matchType;
        this.numberOfCourts = numberOfCourts;
        this.participationStartPattern = participationStartPattern;
        this.startTime = startTime;
        this.participationRule = participationRule;
    }

    /**
     * 템플릿 업데이트
     * templateType은 변경되지 않음
     */
    public void update(String templateName, String courtName, Integer maxCapacity,
                       BigDecimal cost, String courtAddress, String region,
                       MatchType matchType, Integer numberOfCourts,
                       String participationStartPattern,
                       String startTime, String participationRule) {
        this.templateName = templateName;
        // templateType에 따라 관련 필드만 업데이트
        if (this.templateType == TemplateType.SCHEDULE) {
            this.courtName = courtName;
            this.maxCapacity = maxCapacity;
            this.cost = cost;
            this.courtAddress = courtAddress;
            this.region = region;
            this.matchType = matchType;
            this.numberOfCourts = numberOfCourts;
            this.startTime = startTime;
            this.participationRule = participationRule;
        } else if (this.templateType == TemplateType.PARTICIPATION_START) {
            this.participationStartPattern = participationStartPattern;
        }
    }
}
