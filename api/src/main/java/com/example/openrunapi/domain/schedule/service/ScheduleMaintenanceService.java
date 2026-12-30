package com.example.openrunapi.domain.schedule.service;

import com.example.openrunapi.domain.batch.model.BatchJobHistory;
import com.example.openrunapi.domain.batch.service.BatchJobHistoryService;
import com.example.openrunapi.domain.club.model.Club;
import com.example.openrunapi.domain.club.repository.ClubMemberRepository;
import com.example.openrunapi.domain.club.repository.ClubRepository;
import com.example.openrunapi.domain.schedule.repository.ScheduleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 일정 유지보수 배치 서비스
 * - 클럽별 활동 요약(일정 수, 참가자 수)과 ACTIVE 멤버 수 갱신
 *
 * 원래는 "과거 일정의 pinned 자동 OFF" 가 주 작업이었다. 일정 고정 기능을
 * 걷어내면서 그 절반이 통째로 사라졌고, 남은 건 클럽 활동 요약 갱신뿐이다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ScheduleMaintenanceService {

    public static final String JOB_NAME = "SCHEDULE_MAINTENANCE";

    private final ScheduleRepository scheduleRepository;
    private final ClubRepository clubRepository;
    private final ClubMemberRepository clubMemberRepository;
    private final BatchJobHistoryService batchJobHistoryService;

    /**
     * 클럽별 활동 요약(일정 수, 참가자 수) 및 멤버 수를 계산하여 저장
     *
     * @return 처리한 클럽 수
     */
    private int updateClubActivitySummaries() {
        log.info("[배치 시작] 클럽 활동 요약 및 멤버 수 업데이트 작업 시작");

        // 모든 클럽의 일정 통계 조회
        List<Object[]> stats = scheduleRepository.getActivityStatsByClub();

        // clubId -> { scheduleCount, totalParticipants } 맵 생성
        Map<Long, long[]> statsMap = stats.stream()
                .collect(Collectors.toMap(
                        row -> (Long) row[0],
                        row -> new long[]{
                                ((Number) row[1]).longValue(),
                                row[2] != null ? ((Number) row[2]).longValue() : 0L
                        }
                ));

        // 클럽별 ACTIVE 멤버 수 조회
        List<Object[]> memberCounts = clubMemberRepository.countActiveMembersByClub();
        Map<Long, Integer> memberCountMap = memberCounts.stream()
                .collect(Collectors.toMap(
                        row -> (Long) row[0],
                        row -> ((Number) row[1]).intValue()
                ));

        // 모든 클럽 조회 및 업데이트
        List<Club> clubs = clubRepository.findAll();
        int updatedCount = 0;

        for (Club club : clubs) {
            // 활동 요약 업데이트
            long[] clubStats = statsMap.get(club.getId());
            String summary;

            if (clubStats != null && clubStats[0] > 0) {
                long scheduleCount = clubStats[0];
                long totalParticipants = clubStats[1];
                summary = String.format("총 %d개 일정, %d명 참가", scheduleCount, totalParticipants);
            } else {
                summary = null; // 일정이 없는 클럽은 null로 설정
            }

            club.updateActivitySummary(summary);

            // 멤버 수 업데이트
            Integer memberCount = memberCountMap.getOrDefault(club.getId(), 0);
            club.updateMemberCount(memberCount);

            updatedCount++;
        }

        clubRepository.saveAll(clubs);
        log.info("[배치 완료] 클럽 활동 요약 및 멤버 수 업데이트 완료 - {}개 클럽 처리", updatedCount);

        return updatedCount;
    }

    @Transactional
    public String executeBatch() {
        BatchJobHistory history = batchJobHistoryService.startJob(JOB_NAME);

        try {
            int clubCount = updateClubActivitySummaries();

            // 성공 기록
            String summary = String.format(
                    "{\"clubsUpdated\":%d}",
                    clubCount
            );
            batchJobHistoryService.markSuccess(history.getId(), summary);

            return "배치 작업이 실행되었습니다.";

        } catch (Exception e) {
            log.error("Schedule Maintenance 배치 실패", e);
            batchJobHistoryService.markFailed(history.getId(), e.getMessage());
            throw e;
        }
    }

    /**
     * 테스트용 수동 실행 메서드
     * Controller에서 호출 가능
     */
    @Transactional
    public String executeNow() {
        log.info("[수동 실행] 클럽 활동 요약 갱신 수동 실행");
        return executeBatch();
    }
}
