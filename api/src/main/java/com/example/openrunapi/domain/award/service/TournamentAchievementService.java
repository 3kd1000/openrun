package com.example.openrunapi.domain.award.service;

import com.example.openrunapi.domain.award.model.TournamentAchievement;
import com.example.openrunapi.domain.award.model.dto.TournamentAchievementDtos.GrantRequest;
import com.example.openrunapi.domain.award.model.dto.TournamentAchievementDtos.Response;
import com.example.openrunapi.domain.award.repository.TournamentAchievementRepository;
import com.example.openrunapi.domain.club.model.ClubMember;
import com.example.openrunapi.domain.club.repository.ClubMemberRepository;
import com.example.openrunapi.domain.user.repository.UserRepository;
import com.example.openrunapi.common.exception.PermissionDeniedException;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 외부 대회 입상 기록.
 *
 * 운영진이 증빙(입상 사진 등)을 보고 부여한다. 본인 입력이 아닌 이유는
 * V96 마이그레이션 주석 참고 — 클럽에 묶어두면 자기 클럽을 만들어
 * 셀프 부여하는 구멍이 그 클럽 안에 갇힌다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TournamentAchievementService {

    private final TournamentAchievementRepository repository;
    private final ClubMemberRepository clubMemberRepository;
    private final UserRepository userRepository;

    private ClubMember requireMember(Long clubId, Long userId) {
        return clubMemberRepository.findByClubIdAndUserId(clubId, userId)
                .orElseThrow(() -> new PermissionDeniedException("클럽 멤버만 접근할 수 있습니다."));
    }

    private void requireManager(Long clubId, Long actorId, String action) {
        if (!requireMember(clubId, actorId).getRole().canManageSchedule()) {
            throw new PermissionDeniedException(action + " 권한이 없습니다. 운영진 이상만 가능합니다.");
        }
    }

    /** 클럽 전체 입상 기록 — 클럽원이면 누구나 본다. */
    public List<Response> list(Long clubId, Long actorId) {
        requireMember(clubId, actorId);
        return toResponses(repository.findByClubIdOrderByAchievedOnDesc(clubId));
    }

    /** 특정 클럽원의 입상 기록. */
    public List<Response> listForUser(Long clubId, Long targetUserId, Long actorId) {
        requireMember(clubId, actorId);
        return toResponses(repository.findByClubIdAndUserIdOrderByAchievedOnDesc(clubId, targetUserId));
    }

    @Transactional
    public Response grant(Long clubId, GrantRequest request, Long actorId) {
        requireManager(clubId, actorId, "입상 기록 부여");

        // 대상이 이 클럽 사람인지 확인한다. 아니면 남의 클럽원에게 뱃지를 달 수 있다.
        clubMemberRepository.findByClubIdAndUserId(clubId, request.getUserId())
                .orElseThrow(() -> new EntityNotFoundException("해당 클럽의 클럽원이 아닙니다."));

        TournamentAchievement saved = repository.save(TournamentAchievement.builder()
                .clubId(clubId)
                .userId(request.getUserId())
                .note(request.getNote().trim())
                .achievedOn(request.getAchievedOn())
                .createdBy(actorId)
                .build());

        log.info("입상 기록 부여 clubId={} userId={} by={}", clubId, request.getUserId(), actorId);
        return toResponses(List.of(saved)).get(0);
    }

    @Transactional
    public void revoke(Long clubId, Long achievementId, Long actorId) {
        requireManager(clubId, actorId, "입상 기록 삭제");

        TournamentAchievement found = repository.findById(achievementId)
                .orElseThrow(() -> new EntityNotFoundException("입상 기록을 찾을 수 없습니다."));
        // 다른 클럽의 기록을 지우지 못하게 한다.
        if (!found.getClubId().equals(clubId)) {
            throw new PermissionDeniedException("이 클럽의 입상 기록이 아닙니다.");
        }

        repository.delete(found);
        log.info("입상 기록 삭제 clubId={} id={} by={}", clubId, achievementId, actorId);
    }

    /** 뱃지용 클럽원별 입상 횟수. */
    public Map<Long, Integer> countsByUser(Long clubId) {
        return repository.countByUserForClub(clubId).stream()
                .collect(Collectors.toMap(
                        row -> (Long) row[0],
                        row -> ((Long) row[1]).intValue()
                ));
    }

    private List<Response> toResponses(List<TournamentAchievement> rows) {
        if (rows.isEmpty()) return Collections.emptyList();

        List<Long> ids = rows.stream()
                .flatMap(r -> java.util.stream.Stream.of(r.getUserId(), r.getCreatedBy()))
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, String> names = userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(u -> u.getId(), u -> u.getName()));

        return rows.stream()
                .map(r -> Response.builder()
                        .id(r.getId())
                        .userId(r.getUserId())
                        .userName(names.getOrDefault(r.getUserId(), "알 수 없음"))
                        .note(r.getNote())
                        .achievedOn(r.getAchievedOn())
                        .createdBy(r.getCreatedBy())
                        .createdByName(r.getCreatedBy() == null ? null
                                : names.getOrDefault(r.getCreatedBy(), "알 수 없음"))
                        .build())
                .toList();
    }
}
