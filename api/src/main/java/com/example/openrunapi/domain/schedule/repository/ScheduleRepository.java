package com.example.openrunapi.domain.schedule.repository;

import com.example.openrunapi.domain.schedule.model.Schedule;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface ScheduleRepository extends JpaRepository<Schedule, Long>, JpaSpecificationExecutor<Schedule> {

    /**
     * 특정 클럽의 모든 일정 조회
     */
    List<Schedule> findByClubId(Long clubId);

    /**
     * 특정 클럽의 일정을 날짜 범위로 조회
     */
    List<Schedule> findByClubIdAndScheduledAtBetween(Long clubId, LocalDateTime start, LocalDateTime end);

    /**
     * 특정 날짜 이후의 일정 조회 (오름차순)
     */
    List<Schedule> findByClubIdAndScheduledAtAfterOrderByScheduledAtAsc(Long clubId, LocalDateTime after);

    /**
     * 공개 게스트 모집 중인 향후 일정 조회 (오름차순)
     */
    List<Schedule> findByGuestRecruitOpenTrueAndScheduledAtAfterOrderByScheduledAtAsc(LocalDateTime after);

    /**
     * 공개 교류전 모집 중인 향후 일정 조회 (오름차순)
     */
    List<Schedule> findByInterclubRecruitOpenTrueAndScheduledAtAfterOrderByScheduledAtAsc(LocalDateTime after);

    /**
     * 과거 일정 중 pinned/guestRecruitOpen/interclubRecruitOpen이 하나라도 true인 일정 조회
     * (배치 작업용)
     */
    @Query("SELECT s FROM Schedule s WHERE s.scheduledAt < :currentTime " +
           "AND (s.pinned = true OR s.guestRecruitOpen = true OR s.interclubRecruitOpen = true)")
    List<Schedule> findExpiredSchedulesWithActiveFlags(@Param("currentTime") LocalDateTime currentTime);

    /**
     * 클럽별 일정 수와 참가자 수 집계 (활동 요약용)
     * @return Object[] { clubId (Long), scheduleCount (Long), totalParticipants (Long) }
     */
    @Query("SELECT s.clubId, COUNT(s), SUM(s.currentParticipants) " +
           "FROM Schedule s GROUP BY s.clubId")
    List<Object[]> getActivityStatsByClub();

    /**
     * 특정 클럽의 최근 일정 50개 조회 (Admin용)
     */
    List<Schedule> findTop50ByClubIdOrderByScheduledAtDesc(Long clubId);

    /**
     * 특정 클럽의 일정 페이징 조회 (Admin용)
     */
    Page<Schedule> findByClubIdOrderByScheduledAtDesc(Long clubId, Pageable pageable);

    /**
     * 커서 기반 페이지네이션: 과거 방향 (커서 이전, 내림차순)
     * Infinite Scroll 리스트뷰 / 캘린더뷰용
     *
     * 커서가 (scheduledAt, id) 복합인 이유:
     * 같은 시각에 일정이 여러 건 등록되는 일이 흔하다(정기모임을 한 번에 16건
     * 올리는 식). scheduledAt 하나만 커서로 쓰면 경계가 타이 그룹 한가운데를
     * 가르고, 다음 페이지에서
     *   - 부등호가 < 면 같은 시각의 나머지가 통째로 누락되고
     *   - 부등호가 <= 면 이미 보낸 것이 다시 와서 중복된다.
     * id를 2차 키로 묶고 ORDER BY에도 같은 순서를 주면 경계가 한 행으로
     * 확정되어 누락도 중복도 없다.
     *
     * 첫 페이지는 cursorId에 Long.MAX_VALUE를 넘겨 "그 시각 전체"를 포함시킨다.
     */
    @Query("""
        SELECT s FROM Schedule s
        WHERE s.clubId = :clubId
          AND (s.scheduledAt < :cursorAt
               OR (s.scheduledAt = :cursorAt AND s.id < :cursorId))
        ORDER BY s.scheduledAt DESC, s.id DESC
    """)
    List<Schedule> findByClubIdPast(
            @Param("clubId") Long clubId,
            @Param("cursorAt") LocalDateTime cursorAt,
            @Param("cursorId") Long cursorId,
            Pageable pageable
    );

    /**
     * 커서 기반 페이지네이션: 미래 방향 (커서 이후, 오름차순)
     * 복합 커서를 쓰는 이유는 findByClubIdPast 주석 참고.
     *
     * 첫 페이지는 cursorId에 0을 넘겨 "그 시각 전체"를 포함시킨다.
     */
    @Query("""
        SELECT s FROM Schedule s
        WHERE s.clubId = :clubId
          AND (s.scheduledAt > :cursorAt
               OR (s.scheduledAt = :cursorAt AND s.id > :cursorId))
        ORDER BY s.scheduledAt ASC, s.id ASC
    """)
    List<Schedule> findByClubIdFuture(
            @Param("clubId") Long clubId,
            @Param("cursorAt") LocalDateTime cursorAt,
            @Param("cursorId") Long cursorId,
            Pageable pageable
    );

    /**
     * 특정 클럽의 전체 일정 수 조회
     */
    long countByClubId(Long clubId);

    /**
     * 특정 클럽에서 pivotDate 이전의 일정 수 조회
     */
    long countByClubIdAndScheduledAtBefore(Long clubId, LocalDateTime pivotDate);

    /**
     * 특정 클럽에서 pivotDate 이후의 일정 수 조회
     */
    long countByClubIdAndScheduledAtGreaterThanEqual(Long clubId, LocalDateTime pivotDate);

    /**
     * 공개 일정 목록 조회 (미래 일정, 오름차순)
     */
    @Query("SELECT s FROM Schedule s WHERE s.scheduleType = 'PUBLIC' AND s.scheduledAt > :now ORDER BY s.scheduledAt ASC")
    List<Schedule> findPublicSchedules(@Param("now") LocalDateTime now, Pageable pageable);

    /**
     * 지역별 공개 일정 목록 조회
     */
    @Query("SELECT s FROM Schedule s WHERE s.scheduleType = 'PUBLIC' AND s.scheduledAt > :now AND s.region = :region ORDER BY s.scheduledAt ASC")
    List<Schedule> findPublicSchedulesByRegion(@Param("now") LocalDateTime now, @Param("region") String region, Pageable pageable);

    /**
     * 특정 사용자가 생성한 공개 일정 목록 조회
     */
    @Query("SELECT s FROM Schedule s WHERE s.scheduleType = 'PUBLIC' AND s.createdByUserId = :userId ORDER BY s.scheduledAt DESC")
    List<Schedule> findPublicSchedulesByCreator(@Param("userId") Long userId);

    /**
     * 내일 일정 조회 (리마인드 알림용)
     */
    @Query("SELECT s FROM Schedule s WHERE s.scheduledAt >= :start AND s.scheduledAt < :end")
    List<Schedule> findSchedulesBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    /**
     * 특정 사용자가 생성한 공개 일정 수 조회
     */
    @Query("SELECT COUNT(s) FROM Schedule s WHERE s.scheduleType = 'PUBLIC' AND s.createdByUserId = :userId")
    long countPublicSchedulesByCreator(@Param("userId") Long userId);

    /**
     * 일정 등록 화면의 장소 칩용 이력.
     *
     * 최근 N개월 안에 쓴 장소를 빈도순으로 준다. 최근순이 아니라 빈도순인 이유는
     * '골드1~6' 처럼 번갈아 쓰는 코트가 많아 최근 몇 칸이 금방 밀리기 때문이다.
     * 운영 데이터 기준 최근순 5개는 36%, 빈도순 5개는 61%, 최근 4개월 내
     * 빈도순은 68% 를 덮었다.
     *
     * 반환: [0] 장소(String), [1] 사용 횟수(Long)
     */
    @Query("""
        SELECT s.courtVenue, COUNT(s)
          FROM Schedule s
         WHERE s.clubId = :clubId
           AND s.scheduledAt >= :since
         GROUP BY s.courtVenue
         ORDER BY COUNT(s) DESC, MAX(s.scheduledAt) DESC
    """)
    List<Object[]> findVenueUsage(@Param("clubId") Long clubId,
                                  @Param("since") LocalDateTime since);

    /**
     * 각 장소에서 실제로 쓴 코트 번호. 고정 다이얼 대신 이 목록을 칩으로 띄운다.
     * 기간 제한을 두지 않는 이유: 번호는 코트의 물리적 구성이라 잘 바뀌지 않고,
     * 가끔 쓰는 번호가 빠지면 사용자가 직접 입력으로 떨어지기 때문이다.
     *
     * 반환: [0] 장소(String), [1] 번호(String)
     */
    @Query("""
        SELECT DISTINCT s.courtVenue, s.courtNo
          FROM Schedule s
         WHERE s.clubId = :clubId
           AND s.courtNo IS NOT NULL
    """)
    List<Object[]> findCourtNosByClub(@Param("clubId") Long clubId);
}
