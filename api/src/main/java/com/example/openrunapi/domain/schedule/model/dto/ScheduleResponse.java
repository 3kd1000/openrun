package com.example.openrunapi.domain.schedule.model.dto;

import com.example.openrunapi.common.service.PermissionService;
import com.example.openrunapi.domain.club.model.Club;
import com.example.openrunapi.domain.club.repository.ClubRepository;
import com.example.openrunapi.domain.schedule.model.Schedule;
import com.example.openrunapi.domain.user.model.User;
import com.example.openrunapi.domain.user.repository.UserRepository;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
public class ScheduleResponse {

    private final Long id;
    private final Long clubId;
    private final String clubName;
    private final String scheduleType;
    private final String courtName;   // 표시용 파생값. 장소 + (제목 ?? 번호)
    private final String courtVenue;
    private final String courtNo;
    private final String title;
    private final String courtAddress;
    private final String region;
    private final Long createdByUserId;
    private final LocalDateTime scheduledAt;
    private final Integer maxCapacity;
    private final Integer currentParticipants;
    private final BigDecimal cost;
    private final String description;
    private final Long reservedByUserId;
    private final String reservedByUserName;
    private final LocalDateTime participationStartAt;
    private final String drawType;
    private final String matchType;
    private final Boolean isDrawValid;
    private final LocalDateTime drawCreatedAt;
    private final Integer durationMinutes;
    private final Integer numberOfCourts;
    private final LocalDateTime createdAt;
    private final LocalDateTime updatedAt;
    private final Boolean isScheduleAdmin;   // 관리자 역할 (클럽: ADMIN/OWNER, 공개: 생성자) — PIN, 모집설정용
    private final Boolean canManageSchedule; // 편집/삭제/대진 권한 (생성자 OR 관리자)

    /**
     * 이 일정의 대진에 경기 결과가 하나라도 입력됐는지.
     *
     * <p>결과가 있으면 서버가 대진 재생성·삭제를 거부한다({@code validateNoGameResults}).
     * 화면이 그걸 미리 알아야 버튼을 잠글 수 있어서 내려 준다. 예전에는 버튼이 멀쩡히
     * 활성이라 누르고 나서야 에러로 알았고, 총무 입장에서는 "누르면 기록이 날아가나"
     * 를 알 수 없었다.
     *
     * <p>상세 조회에서만 채운다. 목록 조회는 일정마다 한 번씩 더 세는 셈이 되므로
     * {@code null} 로 둔다 — 목록에는 쓸 일도 없다.
     */
    private final Boolean hasGameResults;

    public ScheduleResponse(Schedule schedule, ClubRepository clubRepository, UserRepository userRepository) {
        this(schedule, clubRepository, userRepository, null, null, null);
    }

    public ScheduleResponse(Schedule schedule, ClubRepository clubRepository, UserRepository userRepository, PermissionService permissionService, Long requestUserId) {
        this(schedule, clubRepository, userRepository, permissionService, requestUserId, null);
    }

    public ScheduleResponse(Schedule schedule, ClubRepository clubRepository, UserRepository userRepository, PermissionService permissionService, Long requestUserId, Boolean hasGameResults) {
        this.hasGameResults = hasGameResults;
        this.id = schedule.getId();
        this.clubId = schedule.getClubId();

        this.scheduleType = schedule.getScheduleType() != null ? schedule.getScheduleType().name() : null;

        // 클럽명 조회 (clubId가 null이 아닌 경우에만 수행)
        this.clubName = schedule.getClubId() != null ?
                clubRepository.findById(schedule.getClubId()).map(Club::getName).orElse(null) : null;

        this.courtName = schedule.getCourtName();
        this.courtVenue = schedule.getCourtVenue();
        this.courtNo = schedule.getCourtNo();
        this.title = schedule.getTitle();
        this.courtAddress = schedule.getCourtAddress();
        this.region = schedule.getRegion();
        this.createdByUserId = schedule.getCreatedByUserId();
        this.scheduledAt = schedule.getScheduledAt();
        this.maxCapacity = schedule.getMaxCapacity();
        this.currentParticipants = schedule.getCurrentParticipants();
        this.cost = schedule.getCost();
        this.description = schedule.getDescription();
        this.reservedByUserId = schedule.getReservedByUserId();

        // 예약자 이름 조회 (userRepository가 제공된 경우에만)
        if (schedule.getReservedByUserId() != null && userRepository != null) {
            this.reservedByUserName = userRepository.findById(schedule.getReservedByUserId())
                    .map(User::getName)
                    .orElse(null);
        } else {
            this.reservedByUserName = null;
        }

        this.participationStartAt = schedule.getParticipationStartAt();
        this.drawType = schedule.getDrawType() != null ? schedule.getDrawType().name() : null;
        this.matchType = schedule.getMatchType() != null ? schedule.getMatchType().name() : null;
        this.isDrawValid = schedule.getIsDrawValid();
        this.drawCreatedAt = schedule.getDrawCreatedAt();
        this.durationMinutes = schedule.getDurationMinutes() != null ? schedule.getDurationMinutes() : 120;
        this.numberOfCourts = schedule.getNumberOfCourts();
        this.createdAt = schedule.getCreatedAt();
        this.updatedAt = schedule.getUpdatedAt();

        // 권한 체크 (공개 일정과 클럽 일정 구분)
        if (permissionService != null && requestUserId != null) {
            if (schedule.isPublicSchedule()) {
                this.isScheduleAdmin = requestUserId.equals(schedule.getCreatedByUserId());
                this.canManageSchedule = this.isScheduleAdmin;
            } else {
                this.isScheduleAdmin = permissionService.canManageSchedule(requestUserId, schedule.getClubId());
                this.canManageSchedule = requestUserId.equals(schedule.getCreatedByUserId()) || this.isScheduleAdmin;
            }
        } else {
            this.isScheduleAdmin = null;
            this.canManageSchedule = null;
        }
    }
}
