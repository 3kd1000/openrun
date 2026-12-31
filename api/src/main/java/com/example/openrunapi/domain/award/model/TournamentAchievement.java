package com.example.openrunapi.domain.award.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 외부 대회 입상 기록.
 *
 * {@link AwardWinner} 와 분리된 이유는 V96 마이그레이션 주석 참고 —
 * 어워드는 시즌 경쟁이고 입상은 1회성 사건이라 유니크 제약이 맞지 않는다.
 */
@Entity
@Table(name = "tournament_achievement")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TournamentAchievement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "club_id", nullable = false)
    private Long clubId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    /** 총무가 증빙을 보고 적는 한 줄. 예: "2026 용인시장배 동배부 3위" */
    @Column(name = "note", nullable = false, length = 200)
    private String note;

    @Column(name = "achieved_on", nullable = false)
    private LocalDate achievedOn;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "created_by")
    private Long createdBy;
}
