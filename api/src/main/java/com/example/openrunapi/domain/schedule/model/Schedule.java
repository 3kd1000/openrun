package com.example.openrunapi.domain.schedule.model;

import com.example.openrunapi.domain.draw.model.DrawType;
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

@Getter
@Entity
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EntityListeners(AuditingEntityListener.class)
@Table(name = "schedule", indexes = {
    @Index(name = "idx_schedule_club_id", columnList = "club_id"),
    @Index(name = "idx_schedule_scheduled_at", columnList = "scheduled_at"),
    @Index(name = "idx_schedule_club_id_scheduled_at", columnList = "club_id, scheduled_at")
})
public class Schedule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "club_id")
    private Long clubId;

    /**
     * 표시용 파생값이다. 직접 세팅하지 말고 syncCourtName() 으로만 갱신한다.
     * 규칙: 장소 + (제목 ?? 번호). 화면 12곳과 검색이 이 값을 읽는다.
     */
    @Column(name = "court_name", length = 100, nullable = false)
    private String courtName;

    /** 코트 장소. 예: 골드, 공세, 기흥 */
    @Column(name = "court_venue", length = 100, nullable = false)
    private String courtVenue;

    /**
     * 코트 번호. 숫자만이 아니라 A/B/C 도 있어 문자열이다.
     * 같은 장소에서 코트를 여러 개 쓰면 쉼표로 이어붙인다: "1,6".
     */
    @Column(name = "court_no", length = 40)
    private String courtNo;

    /** 일정 제목. 비우면 표시명이 "장소 번호" 가 된다 */
    @Column(name = "title", length = 100)
    private String title;

    @Column(name = "scheduled_at", nullable = false)
    private LocalDateTime scheduledAt;

    @Column(name = "max_capacity", nullable = false)
    private Integer maxCapacity;

    @Column(name = "current_participants", nullable = false)
    private Integer currentParticipants = 0;

    @Column(name = "cost", precision = 10, scale = 2)
    private BigDecimal cost;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "reserved_by_user_id")
    private Long reservedByUserId;

    @Column(name = "participation_start_at")
    private LocalDateTime participationStartAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "draw_type", length = 10)
    private DrawType drawType;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_type", length = 20)
    private MatchType matchType;

    @Column(name = "is_draw_valid")
    private Boolean isDrawValid = false;

    @Column(name = "draw_created_at")
    private LocalDateTime drawCreatedAt;

    @Column(name = "pinned", nullable = false)
    private Boolean pinned = false;

    @Column(name = "guest_recruit_open", nullable = false)
    private Boolean guestRecruitOpen = false;

    @Column(name = "guest_recruit_note", columnDefinition = "TEXT")
    private String guestRecruitNote;

    @Column(name = "interclub_recruit_open", nullable = false)
    private Boolean interclubRecruitOpen = false;

    @Column(name = "interclub_recruit_note", columnDefinition = "TEXT")
    private String interclubRecruitNote;

    @Column(name = "duration_minutes")
    private Integer durationMinutes = 120;

    @Column(name = "number_of_courts")
    private Integer numberOfCourts;

    @Column(name = "court_address", length = 200)
    private String courtAddress;

    @Column(name = "region", length = 50)
    private String region;

    @Enumerated(EnumType.STRING)
    @Column(name = "schedule_type", nullable = false, length = 10)
    private ScheduleType scheduleType;

    @Column(name = "created_by_user_id")
    private Long createdByUserId;

    public void setCreatedByUserId(Long createdByUserId) {
        this.createdByUserId = createdByUserId;
    }

    @CreatedDate
    @Column(name = "created_at", updatable = false, nullable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    public Schedule(Long clubId, String courtName, String courtVenue, String courtNo, String title,
                    LocalDateTime scheduledAt,
                    Integer maxCapacity, BigDecimal cost, String description, Long reservedByUserId,
                    LocalDateTime participationStartAt, MatchType matchType, Integer durationMinutes,
                    Integer numberOfCourts, String courtAddress, String region, Long createdByUserId,
                    ScheduleType scheduleType) {
        this.clubId = clubId;
        this.courtVenue = resolveVenue(courtVenue, courtName);
        this.courtNo = blankToNull(courtNo);
        this.title = blankToNull(title);
        syncCourtName();
        this.scheduledAt = scheduledAt;
        this.maxCapacity = maxCapacity;
        this.cost = cost;
        this.description = description;
        this.reservedByUserId = reservedByUserId;
        this.participationStartAt = participationStartAt;
        this.matchType = matchType;
        this.durationMinutes = durationMinutes != null ? durationMinutes : 120;
        this.numberOfCourts = numberOfCourts;
        this.courtAddress = courtAddress;
        this.region = region;
        this.createdByUserId = createdByUserId;
        this.scheduleType = scheduleType != null ? scheduleType : ScheduleType.CLUB;
    }

    public void update(String courtName, String courtVenue, String courtNo, String title,
                       LocalDateTime scheduledAt,
                       Integer maxCapacity, BigDecimal cost, String description, Long reservedByUserId,
                       LocalDateTime participationStartAt, MatchType matchType, Integer durationMinutes,
                       Integer numberOfCourts) {
        this.courtVenue = resolveVenue(courtVenue, courtName);
        this.courtNo = blankToNull(courtNo);
        this.title = blankToNull(title);
        syncCourtName();
        this.scheduledAt = scheduledAt;
        this.maxCapacity = maxCapacity;
        this.cost = cost;
        this.description = description;
        this.reservedByUserId = reservedByUserId;
        this.participationStartAt = participationStartAt;
        this.matchType = matchType;
        this.durationMinutes = durationMinutes != null ? durationMinutes : 120;
        this.numberOfCourts = numberOfCourts;
    }

    /**
     * 표시명을 장소 + 번호 + 제목 순으로 이어 만든다.
     *
     * 처음에는 제목이 번호 자리를 대신하게 만들었는데, 그러면 '골드 4' 에
     * '운동회' 를 붙였을 때 표시명이 '골드 운동회' 가 되어 코트 번호가 사라진다.
     * 번호는 어느 코트로 가야 하는지를 가리키므로 빠지면 안 된다.
     * 셋을 다 이어도 과거 데이터는 그대로 재현된다. 제목이 달린 건들은
     * 전부 번호가 없는 장소였기 때문이다 (펀펀 정기모임, 파미르 가을 운동회).
     *
     * 예) 골드 + 4            -> "골드 4"
     *     골드 + 4 + 운동회    -> "골드 4 운동회"
     *     펀펀 + 정기모임       -> "펀펀 정기모임"
     *     공세                -> "공세"
     */
    private void syncCourtName() {
        StringBuilder sb = new StringBuilder(this.courtVenue);
        if (this.courtNo != null) sb.append(' ').append(this.courtNo);
        if (this.title != null) sb.append(' ').append(this.title);
        String name = sb.toString();
        // court_name 은 varchar(100) 이다. 넘치면 뒤를 자른다.
        this.courtName = name.length() > 100 ? name.substring(0, 100) : name;
    }

    /**
     * 구버전 클라이언트는 아직 courtName 만 보낸다. 그 경우 통째로 장소로 받는다.
     * 새 클라이언트가 courtVenue 를 보내면 그쪽이 우선이다.
     */
    private static String resolveVenue(String courtVenue, String courtName) {
        String v = blankToNull(courtVenue);
        if (v != null) return v;
        String n = blankToNull(courtName);
        if (n != null) return n;
        throw new IllegalArgumentException("코트 장소가 비어 있다. courtVenue 또는 courtName 중 하나는 있어야 한다.");
    }

    private static String blankToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    public void incrementParticipants() {
        this.currentParticipants++;
    }

    public void decrementParticipants() {
        if (this.currentParticipants > 0) {
            this.currentParticipants--;
        }
    }

    public boolean isFull() {
        return this.currentParticipants >= this.maxCapacity;
    }

    public boolean hasAvailableSlot() {
        return this.currentParticipants < this.maxCapacity;
    }

    // === Draw 관련 비즈니스 메서드 ===

    /**
     * 대진 생성 시 호출
     */
    public void createDraw(DrawType drawType) {
        this.drawType = drawType;
        this.isDrawValid = true;
        this.drawCreatedAt = LocalDateTime.now();
    }

    /**
     * 참가자 변경으로 대진 무효화
     */
    public void invalidateDraw() {
        if (this.drawType != null) {
            this.isDrawValid = false;
        }
    }

    /**
     * 대진 존재 여부
     */
    public boolean hasDraw() {
        return this.drawType != null;
    }

    /**
     * 유효한 대진 존재 여부
     */
    public boolean hasValidDraw() {
        return this.drawType != null && Boolean.TRUE.equals(this.isDrawValid);
    }

    /**
     * 대진 삭제
     */
    public void deleteDraw() {
        this.drawType = null;
        this.isDrawValid = false;
        this.drawCreatedAt = null;
    }

    public void updatePinned(boolean pinned) {
        this.pinned = pinned;
    }

    public void updateGuestRecruit(Boolean open, String note) {
        if (open != null) this.guestRecruitOpen = open;
        if (note != null) this.guestRecruitNote = note;
    }

    public void updateInterclubRecruit(Boolean open, String note) {
        if (open != null) this.interclubRecruitOpen = open;
        if (note != null) this.interclubRecruitNote = note;
    }

    public void updatePublicFields(String courtAddress, String region) {
        this.courtAddress = courtAddress;
        this.region = region;
    }

    public boolean isPublicSchedule() {
        return this.scheduleType == ScheduleType.PUBLIC;
    }

    public boolean isClubSchedule() {
        return this.scheduleType == ScheduleType.CLUB;
    }
}
