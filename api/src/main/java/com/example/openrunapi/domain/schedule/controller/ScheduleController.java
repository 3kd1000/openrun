package com.example.openrunapi.domain.schedule.controller;

import com.example.openrunapi.domain.draw.model.DrawType;
import com.example.openrunapi.domain.draw.model.dto.CreateDrawRequest;
import com.example.openrunapi.domain.draw.model.dto.CreateDrawRequestWithIds;
import com.example.openrunapi.domain.draw.model.dto.DrawResponse;
import com.example.openrunapi.domain.draw.service.DrawService;
import com.example.openrunapi.domain.schedule.model.dto.BatchParticipationRequest;
import com.example.openrunapi.domain.schedule.model.dto.BatchParticipationResponse;
import com.example.openrunapi.domain.schedule.model.dto.CourtSuggestionResponse;
import com.example.openrunapi.domain.schedule.model.dto.CreateScheduleRequest;
import com.example.openrunapi.domain.schedule.model.dto.UpdateScheduleRequest;
import com.example.openrunapi.domain.schedule.model.dto.ScheduleResponse;
import com.example.openrunapi.domain.schedule.model.dto.ScheduleCursorResponse;
import com.example.openrunapi.domain.schedule.model.dto.CreatePublicScheduleRequest;
import com.example.openrunapi.domain.schedule.model.dto.PublicScheduleResponse;
import com.example.openrunapi.domain.schedule.model.dto.AddGuestParticipantRequest;
import com.example.openrunapi.domain.schedule.model.dto.UpdateGuestNameRequest;
import com.example.openrunapi.domain.schedule.model.dto.ParticipantResponse;
import com.example.openrunapi.domain.schedule.model.MatchType;
import com.example.openrunapi.domain.schedule.service.ScheduleParticipantService;
import com.example.openrunapi.domain.schedule.service.ScheduleService;
import com.example.openrunapi.domain.user.model.dto.UserResponse;
import com.example.openrunapi.domain.user.service.UserService;
import com.example.openrunapi.common.service.PermissionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import com.example.openrunapi.common.exception.AuthenticationRequiredException;
import com.example.openrunapi.common.exception.PermissionDeniedException;
import com.example.openrunapi.common.utils.TimeValidationUtils;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api/schedules")
@RequiredArgsConstructor
public class ScheduleController {

    private final ScheduleService scheduleService;
    private final DrawService drawService;
    private final ScheduleParticipantService participantService;
    private final PermissionService permissionService;
    private final UserService userService;

    /**
     * 일정 생성
     */
    @PostMapping
    public ResponseEntity<ScheduleResponse> createSchedule(
            @Valid @RequestBody CreateScheduleRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = resolveUserId(userDetails);
        ScheduleResponse response = scheduleService.createSchedule(request, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * 모든 일정 조회
     * - clubId가 있는 경우: 해당 클럽의 멤버만 조회 가능
     * - clubId가 없는 경우: System Admin만 전체 일정 조회 가능
     */
    @GetMapping
    public ResponseEntity<List<ScheduleResponse>> getAllSchedules(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam(required = false) Long clubId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime end,
            @RequestParam(required = false, defaultValue = "false") Boolean upcoming) {

        Long userId = requireUserId(userDetails);

        List<ScheduleResponse> responses;

        if (clubId != null) {
            // 클럽 멤버십 체크
            permissionService.requireClubMembership(userId, clubId);

            if (upcoming) {
                // 특정 클럽의 향후 일정
                responses = scheduleService.getUpcomingSchedules(clubId);
            } else if (start != null && end != null) {
                // 특정 클럽의 날짜 범위 일정
                responses = scheduleService.getSchedulesByDateRange(clubId, start, end);
            } else {
                // 특정 클럽의 모든 일정
                responses = scheduleService.getSchedulesByClubId(clubId);
            }
        } else {
            // 전체 일정 조회는 System Admin만 가능
            if (!permissionService.isSystemAdmin(userId)) {
                throw new PermissionDeniedException("전체 일정 조회는 관리자만 가능합니다.");
            }
            responses = scheduleService.getAllSchedules();
        }

        return ResponseEntity.ok(responses);
    }

    /**
     * 커서 기반 페이지네이션 일정 조회 (Infinite Scroll 리스트뷰용)
     * - direction=PAST: pivotDate 이전 일정 조회 (과거 방향)
     * - direction=FUTURE: pivotDate 이후 일정 조회 (미래 방향)
     */
    @GetMapping("/cursor")
    public ResponseEntity<ScheduleCursorResponse> getSchedulesByCursor(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam Long clubId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime pivotDate,
            @RequestParam(required = false) Long cursorId,
            @RequestParam(defaultValue = "FUTURE") String direction,
            @RequestParam(defaultValue = "30") int size) {

        Long userId = requireUserId(userDetails);

        // 클럽 멤버십 체크
        permissionService.requireClubMembership(userId, clubId);

        // size 제한 (최대 50)
        int limitedSize = Math.min(size, 50);

        // cursorId는 2페이지부터 온다. 첫 페이지(없음)는 서비스에서 그 시각 전체를
        // 포함하도록 경계값으로 채운다.
        ScheduleCursorResponse response;
        if ("PAST".equalsIgnoreCase(direction)) {
            response = scheduleService.getSchedulesByClubIdPast(clubId, pivotDate, cursorId, limitedSize);
        } else {
            response = scheduleService.getSchedulesByClubIdFuture(clubId, pivotDate, cursorId, limitedSize);
        }

        return ResponseEntity.ok(response);
    }

    /**
     * 특정 일정 조회 (공개 접근 허용)
     */
    @GetMapping("/{scheduleId}")
    public ResponseEntity<ScheduleResponse> getScheduleById(
            @PathVariable Long scheduleId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = resolveUserId(userDetails);
        ScheduleResponse response = scheduleService.getScheduleById(scheduleId, userId);
        return ResponseEntity.ok(response);
    }

    /**
     * 일정 수정
     */
    @PutMapping("/{scheduleId}")
    public ResponseEntity<ScheduleResponse> updateSchedule(
            @PathVariable Long scheduleId,
            @Valid @RequestBody UpdateScheduleRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ScheduleResponse response = scheduleService.updateSchedule(scheduleId, request, userId);
        return ResponseEntity.ok(response);
    }

    /**
     * 일정 삭제
     */
    @DeleteMapping("/{scheduleId}")
    public ResponseEntity<Void> deleteSchedule(
            @PathVariable Long scheduleId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        scheduleService.deleteSchedule(scheduleId, userId);
        return ResponseEntity.noContent().build();
    }

    /**
     * 일정 등록 화면의 장소/번호 칩 이력 조회.
     *
     * 코트명을 매번 타이핑하던 걸 없애기 위한 엔드포인트다. 클럽이 최근 쓴
     * 장소를 빈도순으로, 각 장소에서 실제로 쓴 코트 번호와 함께 준다.
     */
    @GetMapping("/court-suggestions")
    public ResponseEntity<CourtSuggestionResponse> getCourtSuggestions(
            @RequestParam Long clubId,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        requireUserId(userDetails);
        return ResponseEntity.ok(scheduleService.getCourtSuggestions(clubId));
    }

    /**
     * 내가 참여한 일정 ID 목록 조회
     */
    @GetMapping("/my-participations")
    public ResponseEntity<List<Long>> getMyParticipations(@AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        List<Long> scheduleIds = scheduleService.getMyParticipatingScheduleIds(userId);
        return ResponseEntity.ok(scheduleIds);
    }

    /**
     * 일정 참가신청/취소 배치 처리
     * - 여러 일정에 대해 한 번에 참가신청 또는 취소
     * - 각 작업은 독립적으로 처리 (일부 실패해도 나머지는 계속 진행)
     */
    @PostMapping("/participants/batch")
    public ResponseEntity<BatchParticipationResponse> batchParticipation(
            @RequestBody BatchParticipationRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        BatchParticipationResponse response = participantService.batchParticipation(userId, request);
        return ResponseEntity.ok(response);
    }

    /**
     * 클럽용 대진 생성 (DB 저장) - userName 기반 (기존 API)
     */
    @PostMapping("/{scheduleId}/draw")
    public ResponseEntity<DrawResponse> createDrawForSchedule(
            @PathVariable Long scheduleId,
            @Valid @RequestBody CreateDrawRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {

        // 권한 체크: 호스트 또는 운영진 이상
        Long userId = requireUserId(userDetails);
        scheduleService.validateDrawManagePermission(scheduleId, userId);

        // 일정 존재 확인 및 조회
        ScheduleResponse scheduleResponse = scheduleService.getScheduleById(scheduleId, userId);

        // 대진 생성 (draw_statistics 자동 증가 포함)
        DrawResponse response = drawService.generateDrawSequence(request, scheduleResponse.getNumberOfCourts());

        // Match 테이블에 저장
        scheduleService.saveMatchesFromDraw(scheduleId, scheduleResponse, response, request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * 클럽용 대진 생성 (DB 저장) - userId 기반 (신규 API, 동명이인 문제 해결)
     * MANUAL 타입인 경우 프론트에서 직접 구성한 대진을 저장
     */
    @PostMapping("/{scheduleId}/draw/with-ids")
    public ResponseEntity<DrawResponse> createDrawForScheduleWithIds(
            @PathVariable Long scheduleId,
            @Valid @RequestBody CreateDrawRequestWithIds request,
            @AuthenticationPrincipal UserDetails userDetails) {

        // 권한 체크: 호스트 또는 운영진 이상
        Long userId = requireUserId(userDetails);
        scheduleService.validateDrawManagePermission(scheduleId, userId);

        // 일정 존재 확인 및 조회
        ScheduleResponse scheduleResponse = scheduleService.getScheduleById(scheduleId, userId);

        // MANUAL 타입: DrawService 우회, 직접 Match 저장
        if (request.getDrawType() == DrawType.MANUAL) {
            DrawResponse response = scheduleService.saveManualDraw(scheduleId, scheduleResponse, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        }

        // 선착순(ARRIVAL): 명단과 순서를 요청이 아니라 DB 의 도착 체크인에서 읽는다.
        // 요청 DTO 는 회원과 게스트를 따로 담고 변환 시 게스트를 뒤에 붙이기 때문에,
        // 중간 순번으로 도착한 게스트가 맨 뒤로 밀려 게임 수가 틀어진다.
        if (request.getDrawType() == DrawType.ARRIVAL) {
            ScheduleParticipantService.ArrivalRoster roster = participantService.getArrivalRoster(scheduleId);
            request = new CreateDrawRequestWithIds(
                    roster.userIds(), List.of(), DrawType.ARRIVAL, List.of(), List.of(),
                    roster.orderedNames().size(), null, roster.guestNames(), null, null, null);
            CreateDrawRequest arrivalRequest = new CreateDrawRequest(
                    roster.orderedNames(), null, DrawType.ARRIVAL, null, null, roster.orderedNames().size());
            DrawResponse arrivalResponse =
                    drawService.generateDrawSequence(arrivalRequest, scheduleResponse.getNumberOfCourts());
            scheduleService.saveMatchesFromDrawWithIds(scheduleId, scheduleResponse, arrivalResponse, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(arrivalResponse);
        }

        // 자동 대진 (AA, AB, SEED)
        // userId를 userName으로 변환하여 CreateDrawRequest 생성
        CreateDrawRequest drawRequest = convertToCreateDrawRequest(request);

        // 대진 생성 (draw_statistics 자동 증가 포함)
        DrawResponse response = drawService.generateDrawSequence(drawRequest, scheduleResponse.getNumberOfCourts());

        // Match 테이블에 저장 (userId 기반)
        scheduleService.saveMatchesFromDrawWithIds(scheduleId, scheduleResponse, response, request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * CreateDrawRequestWithIds를 CreateDrawRequest로 변환
     */
    private CreateDrawRequest convertToCreateDrawRequest(
            CreateDrawRequestWithIds request) {
        List<String> guestNames = request.getGuestNames() != null ? request.getGuestNames() : List.of();

        // userId를 userName으로 변환 + 게스트 이름 합산
        List<String> userNames = new ArrayList<>(scheduleService.convertUserIdsToNames(request.getUserIds()));
        userNames.addAll(guestNames);

        // SEED 타입: 시드 회원 이름 + 시드 게스트 이름
        List<String> seedUserNames = null;
        if (request.getSeedUserIds() != null) {
            seedUserNames = new ArrayList<>(scheduleService.convertUserIdsToNames(request.getSeedUserIds()));
            if (request.getSeedGuestNames() != null) {
                seedUserNames.addAll(request.getSeedGuestNames());
            }
        }

        // AB 타입: 그룹별 회원 이름 + 그룹별 게스트 이름
        List<String> groupAUserNames = null;
        List<String> groupBUserNames = null;
        if (request.getGroupAUserIds() != null && request.getGroupBUserIds() != null) {
            groupAUserNames = new ArrayList<>(scheduleService.convertUserIdsToNames(request.getGroupAUserIds()));
            groupBUserNames = new ArrayList<>(scheduleService.convertUserIdsToNames(request.getGroupBUserIds()));
            if (request.getGroupAGuestNames() != null) {
                groupAUserNames.addAll(request.getGroupAGuestNames());
            }
            if (request.getGroupBGuestNames() != null) {
                groupBUserNames.addAll(request.getGroupBGuestNames());
            }
        }

        return new CreateDrawRequest(
                userNames,
                seedUserNames,
                request.getDrawType(),
                groupAUserNames,
                groupBUserNames,
                request.getNumberOfTotalPlayer()
        );
    }

    /**
     * 일정의 대진표 조회
     */
    @GetMapping("/{scheduleId}/draw")
    public ResponseEntity<DrawResponse> getDrawForSchedule(
            @PathVariable Long scheduleId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = resolveUserId(userDetails);
        DrawResponse response = scheduleService.getDrawForSchedule(scheduleId, userId);
        return ResponseEntity.ok(response);
    }

    /**
     * 일정의 대진표 삭제
     */
    @DeleteMapping("/{scheduleId}/draw")
    public ResponseEntity<Void> deleteDrawForSchedule(
            @PathVariable Long scheduleId,
            @AuthenticationPrincipal UserDetails userDetails) {
        // 권한 체크: 호스트 또는 운영진 이상
        Long userId = requireUserId(userDetails);
        scheduleService.validateDrawManagePermission(scheduleId, userId);

        scheduleService.deleteDrawForSchedule(scheduleId);
        return ResponseEntity.noContent().build();
    }

    // === 공개 일정 ===

    /**
     * 공개 일정 생성 (클럽 없이, 호스트가 직접 생성)
     * POST /api/schedules/public
     */
    @PostMapping("/public")
    public ResponseEntity<ScheduleResponse> createPublicSchedule(
            @Valid @RequestBody CreatePublicScheduleRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ScheduleResponse response = scheduleService.createPublicSchedule(request, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * 공개 일정 목록 조회 (지역/matchType 필터 지원)
     * GET /api/schedules/public?region=서울&matchType=MENS_DOUBLES&limit=20
     */
    @GetMapping("/public")
    public ResponseEntity<List<PublicScheduleResponse>> getPublicSchedules(
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String matchType,
            @RequestParam(required = false, defaultValue = "20") Integer limit) {
        MatchType mt = null;
        if (matchType != null && !matchType.isEmpty()) {
            try {
                mt = MatchType.valueOf(matchType.toUpperCase());
            } catch (IllegalArgumentException e) {
                // 잘못된 matchType은 무시
            }
        }
        List<PublicScheduleResponse> list = scheduleService.getPublicSchedules(region, mt, limit);
        return ResponseEntity.ok(list);
    }

    // === 게스트 참가자 관리 ===

    /**
     * 게스트(비회원) 참가자 추가 (운영진/호스트 전용)
     * POST /api/schedules/{scheduleId}/participants/guests
     */
    @PostMapping("/{scheduleId}/participants/guests")
    public ResponseEntity<ParticipantResponse> addGuestParticipant(
            @PathVariable Long scheduleId,
            @Valid @RequestBody AddGuestParticipantRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ParticipantResponse response = participantService.addGuestParticipant(
                scheduleId, request.getGuestName(), userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * 게스트 참가자 삭제 (운영진/호스트 전용)
     * DELETE /api/schedules/{scheduleId}/participants/guests/{participantId}
     */
    @DeleteMapping("/{scheduleId}/participants/guests/{participantId}")
    public ResponseEntity<Void> removeGuestParticipant(
            @PathVariable Long scheduleId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        participantService.removeGuestParticipant(scheduleId, participantId, userId);
        return ResponseEntity.noContent().build();
    }

    /**
     * 게스트 참가자 이름 변경 (운영진/호스트 전용)
     * PATCH /api/schedules/{scheduleId}/participants/guests/{participantId}/name
     */
    @PatchMapping("/{scheduleId}/participants/guests/{participantId}/name")
    public ResponseEntity<ParticipantResponse> updateGuestName(
            @PathVariable Long scheduleId,
            @PathVariable Long participantId,
            @Valid @RequestBody UpdateGuestNameRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ParticipantResponse response = participantService.updateGuestName(
                scheduleId, participantId, request.getGuestName(), userId);
        return ResponseEntity.ok(response);
    }

    // === 공개/클럽 일정 참가 신청/승인/거절 ===

    /**
     * 공개/클럽 일정 게스트 참가 신청 (로그인 사용자)
     * POST /api/schedules/{scheduleId}/participants/request
     */
    @PostMapping("/{scheduleId}/participants/request")
    public ResponseEntity<ParticipantResponse> requestJoinPublicSchedule(
            @PathVariable Long scheduleId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ParticipantResponse response = participantService.requestJoinPublicSchedule(scheduleId, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * 공개/클럽 일정 참가 승인 (호스트 또는 운영진 전용)
     * PATCH /api/schedules/{scheduleId}/participants/{participantId}/approve
     */
    @PatchMapping("/{scheduleId}/participants/{participantId}/approve")
    public ResponseEntity<ParticipantResponse> approveParticipant(
            @PathVariable Long scheduleId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        ParticipantResponse response = participantService.approveParticipant(
                scheduleId, participantId, userId);
        return ResponseEntity.ok(response);
    }

    /**
     * 공개 일정 참가 거절 (호스트 전용)
     * PATCH /api/schedules/{scheduleId}/participants/{participantId}/reject
     */
    @PatchMapping("/{scheduleId}/participants/{participantId}/reject")
    public ResponseEntity<Void> rejectParticipant(
            @PathVariable Long scheduleId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserDetails userDetails) {
        Long userId = requireUserId(userDetails);
        participantService.rejectParticipant(scheduleId, participantId, userId);
        return ResponseEntity.noContent().build();
    }

    // === Helper ===

    /**
     * 인증 필수: UserDetails에서 userId 추출 (null이면 예외)
     */
    private Long requireUserId(UserDetails userDetails) {
        if (userDetails == null) {
            throw new AuthenticationRequiredException("인증이 필요합니다.");
        }
        UserResponse currentUser = userService.getCurrentUser(userDetails.getUsername());
        return currentUser.getId();
    }

    /**
     * 인증 선택: UserDetails에서 userId 추출 (null이면 null 반환)
     * - 공개 접근이 허용되는 엔드포인트용 (getScheduleById 등)
     */
    private Long resolveUserId(UserDetails userDetails) {
        if (userDetails == null) {
            return null;
        }
        UserResponse currentUser = userService.getCurrentUser(userDetails.getUsername());
        return currentUser.getId();
    }
}
