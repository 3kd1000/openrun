package com.example.openrunapi.domain.externalrequest.service;

import com.example.openrunapi.common.service.PermissionService;
import com.example.openrunapi.domain.club.model.Club;
import com.example.openrunapi.domain.club.model.ClubMember;
import com.example.openrunapi.domain.club.model.ClubMemberStatus;
import com.example.openrunapi.domain.club.model.ClubRole;
import com.example.openrunapi.domain.club.repository.ClubMemberRepository;
import com.example.openrunapi.domain.club.repository.ClubRepository;
import com.example.openrunapi.domain.externalrequest.model.ExternalRequest;
import com.example.openrunapi.domain.externalrequest.model.ExternalRequestStatus;
import com.example.openrunapi.domain.externalrequest.model.ExternalRequestType;
import com.example.openrunapi.domain.externalrequest.model.dto.CreateInquiryForExternalRequestRequest;
import com.example.openrunapi.domain.externalrequest.model.dto.ExternalRequestResponse;
import com.example.openrunapi.domain.externalrequest.repository.ExternalRequestRepository;
import com.example.openrunapi.domain.post.model.Post;
import com.example.openrunapi.domain.post.model.PostType;
import com.example.openrunapi.domain.post.model.dto.PostResponse;
import com.example.openrunapi.domain.post.repository.PostRepository;
import com.example.openrunapi.domain.schedule.model.Schedule;
import com.example.openrunapi.domain.schedule.repository.ScheduleRepository;
import com.example.openrunapi.domain.schedule.service.ScheduleParticipantService;
import com.example.openrunapi.domain.notification.model.NotificationType;
import com.example.openrunapi.domain.notification.service.NotificationService;
import com.example.openrunapi.domain.user.model.User;
import com.example.openrunapi.domain.user.model.UserProfile;
import com.example.openrunapi.domain.user.repository.UserProfileRepository;
import com.example.openrunapi.domain.user.repository.UserRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExternalRequestService {

    private final ExternalRequestRepository externalRequestRepository;
    private final ClubRepository clubRepository;
    private final ClubMemberRepository clubMemberRepository;
    private final ScheduleRepository scheduleRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository userProfileRepository;
    private final PostRepository postRepository;
    private final PermissionService permissionService;
    private final ScheduleParticipantService scheduleParticipantService;
    private final NotificationService notificationService;

    public List<ExternalRequestResponse> listForClub(Long clubId, ExternalRequestType type, ExternalRequestStatus status, Long postId, Long adminUserId) {
        permissionService.requireScheduleManagePermission(adminUserId, clubId);

        List<ExternalRequest> list;
        if (postId != null) {
            list = externalRequestRepository.findByClubIdAndPostIdOrderByCreatedAtDesc(clubId, postId);
            return toResponsesWithProfiles(list);
        }
        if (type != null && status != null) {
            list = externalRequestRepository.findByClubIdAndTypeAndStatusOrderByCreatedAtDesc(clubId, type, status);
        } else if (type != null) {
            list = externalRequestRepository.findByClubIdAndTypeOrderByCreatedAtDesc(clubId, type);
        } else if (status != null) {
            list = externalRequestRepository.findByClubIdAndStatusOrderByCreatedAtDesc(clubId, status);
        } else {
            list = externalRequestRepository.findByClubIdOrderByCreatedAtDesc(clubId);
        }
        return toResponsesWithProfiles(list);
    }

    private List<ExternalRequestResponse> toResponsesWithProfiles(List<ExternalRequest> list) {
        if (list == null || list.isEmpty()) return List.of();
        List<Long> requesterIds = list.stream()
                .map(r -> r.getRequester() != null ? r.getRequester().getId() : null)
                .filter(id -> id != null)
                .distinct()
                .collect(Collectors.toList());
        Map<Long, UserProfile> profileMap = userProfileRepository.findByUserIdIn(requesterIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        return list.stream()
                .map(r -> new ExternalRequestResponse(r, profileMap.get(r.getRequester().getId())))
                .collect(Collectors.toList());
    }

    private ExternalRequestResponse toResponseWithProfile(ExternalRequest r) {
        if (r == null) return null;
        Long requesterId = r.getRequester() != null ? r.getRequester().getId() : null;
        UserProfile profile = (requesterId != null) ? userProfileRepository.findById(requesterId).orElse(null) : null;
        return new ExternalRequestResponse(r, profile);
    }

    /**
     * 가입 문의글 생성 (클럽 단위, 1 사용자 1 스레드)
     * - external_request(type=JOIN, schedule=NULL)에 post를 연결해 운영진 인박스에서 처리 가능
     */
    @Transactional
    public PostResponse createJoinInquiry(Long clubId, CreateInquiryForExternalRequestRequest request, Long requesterUserId) {
        Club club = clubRepository.findById(clubId)
                .orElseThrow(() -> new EntityNotFoundException("해당 ID의 클럽을 찾을 수 없습니다: " + clubId));

        User requester = userRepository.findById(requesterUserId)
                .orElseThrow(() -> new EntityNotFoundException("해당 ID의 사용자를 찾을 수 없습니다: " + requesterUserId));

        ExternalRequest ext = externalRequestRepository
                .findByClubIdAndScheduleIsNullAndTypeAndRequesterId(clubId, ExternalRequestType.JOIN, requesterUserId)
                .orElseGet(() -> externalRequestRepository.save(new ExternalRequest(club, null, requester, ExternalRequestType.JOIN)));

        if (ext.getStatus() == ExternalRequestStatus.CANCELLED || ext.getStatus() == ExternalRequestStatus.REJECTED) {
            ext.reopen();
        }

        // 이미 스레드가 있다면 재사용
        if (ext.getPost() != null) {
            Post existingPost = postRepository.findById(ext.getPost().getId())
                    .orElse(ext.getPost());
            return PostResponse.from(existingPost, false, true, true);
        }

        String content = request.getContent().trim();
        if (content.length() > 500) {
            content = content.substring(0, 500);
        }

        Post post = new Post(club, requester, PostType.INQUIRY, content);
        Post savedPost = postRepository.save(post);
        ext.linkPost(savedPost);

        return PostResponse.from(savedPost, false, true, true);
    }

    public ExternalRequestResponse getMyJoinRequest(Long clubId, Long requesterUserId) {
        ExternalRequest req = externalRequestRepository
                .findByClubIdAndScheduleIsNullAndTypeAndRequesterId(clubId, ExternalRequestType.JOIN, requesterUserId)
                .orElse(null);
        return req != null ? new ExternalRequestResponse(req) : null;
    }

    @Transactional
    public ExternalRequestResponse cancelJoinRequest(Long clubId, Long requesterUserId) {
        ExternalRequest req = externalRequestRepository
                .findByClubIdAndScheduleIsNullAndTypeAndRequesterId(clubId, ExternalRequestType.JOIN, requesterUserId)
                .orElseThrow(() -> new EntityNotFoundException("가입 신청 내역을 찾을 수 없습니다."));

        if (req.getStatus() != ExternalRequestStatus.PENDING) {
            throw new IllegalStateException("대기 중인 신청만 취소할 수 있습니다.");
        }

        User requester = userRepository.findById(requesterUserId)
                .orElseThrow(() -> new EntityNotFoundException("해당 ID의 사용자를 찾을 수 없습니다: " + requesterUserId));

        req.cancel(requester);
        return new ExternalRequestResponse(req);
    }

    @Transactional
    public ExternalRequestResponse approve(Long clubId, Long requestId, Long adminUserId, String note) {
        permissionService.requireScheduleManagePermission(adminUserId, clubId);
        ExternalRequest req = externalRequestRepository.findById(requestId)
                .orElseThrow(() -> new EntityNotFoundException("요청을 찾을 수 없습니다."));
        if (!req.getClub().getId().equals(clubId)) {
            throw new IllegalArgumentException("클럽 정보가 일치하지 않습니다.");
        }
        User admin = userRepository.findById(adminUserId)
                .orElseThrow(() -> new EntityNotFoundException("해당 ID의 사용자를 찾을 수 없습니다: " + adminUserId));
        req.approve(admin, note);

        // JOIN 타입 승인: club_member 생성 및 멤버 수 증가 (수동 승인 플로우)
        if (req.getType() == ExternalRequestType.JOIN) {
            // 이미 club_member가 존재하는지 확인 (자동 승인이었을 경우)
            boolean memberExists = clubMemberRepository.findByClubIdAndUserId(clubId, req.getRequester().getId())
                    .isPresent();

            // 수동 승인 플로우: club_member 생성
            if (!memberExists) {
                ClubMember clubMember = ClubMember.builder()
                        .club(req.getClub())
                        .user(req.getRequester())
                        .role(ClubRole.REGULAR)
                        .status(ClubMemberStatus.ACTIVE)
                        .build();
                clubMemberRepository.save(clubMember);

                // 멤버 수 증가
                Club club = req.getClub();
                club.updateMemberCount((club.getMemberCount() != null ? club.getMemberCount() : 0) + 1);
            }
        }

        // 승인 알림 발송 (신청자에게)
        try {
            String title = req.getType() == ExternalRequestType.JOIN ? "가입 승인" : "참가 승인";
            String body = req.getClub().getName() + (req.getType() == ExternalRequestType.JOIN ? " 가입이 승인되었습니다" : " 게스트 참가가 승인되었습니다");
            notificationService.sendNotification(
                    clubId, req.getRequester().getId(),
                    title, body,
                    NotificationType.REQUEST_RESULT, clubId, "CLUB");
        } catch (Exception e) {
            // 알림 실패가 승인 처리를 막으면 안 됨
        }

        return toResponseWithProfile(req);
    }

    @Transactional
    public ExternalRequestResponse reject(Long clubId, Long requestId, Long adminUserId, String note) {
        permissionService.requireScheduleManagePermission(adminUserId, clubId);
        ExternalRequest req = externalRequestRepository.findById(requestId)
                .orElseThrow(() -> new EntityNotFoundException("요청을 찾을 수 없습니다."));
        if (!req.getClub().getId().equals(clubId)) {
            throw new IllegalArgumentException("클럽 정보가 일치하지 않습니다.");
        }
        User admin = userRepository.findById(adminUserId)
                .orElseThrow(() -> new EntityNotFoundException("해당 ID의 사용자를 찾을 수 없습니다: " + adminUserId));
        req.reject(admin, note);

        // JOIN 타입 거절: ClubMember 삭제
        if (req.getType() == ExternalRequestType.JOIN) {
            clubMemberRepository.findByClubIdAndUserId(clubId, req.getRequester().getId())
                    .ifPresent(clubMemberRepository::delete);
        }

        // 반려 알림 발송 (신청자에게)
        try {
            String title = req.getType() == ExternalRequestType.JOIN ? "가입 반려" : "참가 거절";
            String body = req.getClub().getName() + (req.getType() == ExternalRequestType.JOIN ? " 가입이 반려되었습니다" : " 게스트 참가가 거절되었습니다");
            notificationService.sendNotification(
                    clubId, req.getRequester().getId(),
                    title, body,
                    NotificationType.REQUEST_RESULT, clubId, "CLUB");
        } catch (Exception e) {
            // 알림 실패가 반려 처리를 막으면 안 됨
        }

        return toResponseWithProfile(req);
    }
}

