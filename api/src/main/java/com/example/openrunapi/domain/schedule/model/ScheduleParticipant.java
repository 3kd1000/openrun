package com.example.openrunapi.domain.schedule.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;

@Getter
@Entity
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
@Table(name = "schedule_participant")
public class ScheduleParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "schedule_id", nullable = false)
    private Long scheduleId;

    @Column(name = "user_id")
    private Long userId;

    /**
     * 외부 승인 게스트(또는 외부요청 기반 참가자) 여부
     * - true면 스케줄 참가자 목록 UI에서 '게스트'로 표시 가능
     * - 랭킹/스코어보드 집계에서 제외하는 용도로도 활용 가능
     */
    @Column(name = "guest_name", length = 50)
    private String guestName;

    @Column(name = "as_guest", nullable = false)
    private boolean asGuest = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ParticipantStatus status;

    @Column(name = "position", nullable = false)
    private Integer position;

    @CreatedDate
    @Column(name = "joined_at", updatable = false, nullable = false)
    private LocalDateTime joinedAt;

    /**
     * 도착 순서. 1부터 시작하고 체크인 전이면 null.
     *
     * 신청 순서(position)와 다르다. position 은 전날 누가 먼저 신청했느냐이고,
     * 이쪽은 당일 코트에 누가 먼저 왔느냐다. 선착순 대진은 이 값으로 짠다.
     */
    @Column(name = "arrival_order")
    private Integer arrivalOrder;

    /** 체크인 시각. 지각 자동 추정의 근거로만 쓰고 최종 판정은 isLate 가 한다. */
    @Column(name = "checked_in_at")
    private OffsetDateTime checkedInAt;

    /**
     * 지각 여부. 참가 승점 1점이 여기 걸린다.
     *
     * 체크인 시각으로 자동 추정하되 총무가 고칠 수 있다. 총무가 이미 도착해
     * 있는 사람들을 한꺼번에 탭하면 시각만으로는 정시 도착자까지 지각으로
     * 찍히기 때문이다. 지각비를 걷는 주체가 총무라 판단 기준도 거기 있다.
     */
    @Column(name = "is_late", nullable = false)
    private boolean late = false;

    @Builder
    public ScheduleParticipant(Long scheduleId, Long userId, String guestName, ParticipantStatus status, Integer position, Boolean asGuest) {
        this.scheduleId = scheduleId;
        this.userId = userId;
        this.guestName = guestName;
        this.status = status;
        this.position = position;
        this.asGuest = Boolean.TRUE.equals(asGuest);
    }

    public void cancel() {
        this.status = ParticipantStatus.CANCELLED;
    }

    public void confirm() {
        this.status = ParticipantStatus.CONFIRMED;
    }

    public void waitlist() {
        this.status = ParticipantStatus.WAITING;
    }

    public boolean isCancelled() {
        return this.status == ParticipantStatus.CANCELLED;
    }

    public boolean isConfirmed() {
        return this.status == ParticipantStatus.CONFIRMED;
    }

    public boolean isWaiting() {
        return this.status == ParticipantStatus.WAITING;
    }

    public void pending() {
        this.status = ParticipantStatus.PENDING;
    }

    public void reject() {
        this.status = ParticipantStatus.REJECTED;
    }

    public boolean isPending() {
        return this.status == ParticipantStatus.PENDING;
    }

    public boolean isRejected() {
        return this.status == ParticipantStatus.REJECTED;
    }

    public boolean isGuest() {
        return this.userId == null && this.guestName != null;
    }

    public void updateGuestName(String guestName) {
        if (this.userId == null) {
            this.guestName = guestName;
        }
    }

    /**
     * 도착 체크인. order 는 1부터이고 같은 일정 안에서 겹칠 수 없다
     * (uq_schedule_participant_arrival).
     *
     * late 는 호출자가 정한다. 자동 추정은 "체크인 시각 > 모임 시작 시각"
     * 이지만, 총무가 도착해 있는 사람들을 몰아서 탭하는 경우를 구제해야 해서
     * 엔티티가 시각을 보고 스스로 판정하지 않는다.
     */
    public void checkIn(int order, OffsetDateTime at, boolean late) {
        this.arrivalOrder = order;
        this.checkedInAt = at;
        this.late = late;
    }

    /** 체크인 취소. 잘못 누른 경우를 되돌린다. 지각 표시도 같이 지운다. */
    public void clearCheckIn() {
        this.arrivalOrder = null;
        this.checkedInAt = null;
        this.late = false;
    }

    /** 지각 여부만 총무가 수정한다. 체크인하지 않은 사람에게는 의미가 없다. */
    public void markLate(boolean late) {
        this.late = late;
    }

    public boolean isCheckedIn() {
        return this.arrivalOrder != null;
    }

    public enum ParticipantStatus {
        CONFIRMED,  // 확정
        WAITING,    // 대기
        CANCELLED,  // 취소
        PENDING,    // 승인 대기 (공개일정 전용)
        REJECTED    // 거절됨 (공개일정 전용)
    }
}
