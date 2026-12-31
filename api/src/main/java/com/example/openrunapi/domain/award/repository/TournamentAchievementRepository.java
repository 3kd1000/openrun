package com.example.openrunapi.domain.award.repository;

import com.example.openrunapi.domain.award.model.TournamentAchievement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TournamentAchievementRepository extends JpaRepository<TournamentAchievement, Long> {

    /** 클럽의 전체 입상 기록 (최근 입상일 순) */
    List<TournamentAchievement> findByClubIdOrderByAchievedOnDesc(Long clubId);

    /** 특정 클럽원의 입상 기록 (최근 입상일 순) */
    List<TournamentAchievement> findByClubIdAndUserIdOrderByAchievedOnDesc(Long clubId, Long userId);

    /**
     * 클럽원별 입상 횟수. 뱃지의 "입상 N회" 가 이 값이다.
     * 반환: [userId, count]
     */
    @Query("""
            SELECT t.userId, COUNT(t)
            FROM TournamentAchievement t
            WHERE t.clubId = :clubId
            GROUP BY t.userId
            """)
    List<Object[]> countByUserForClub(Long clubId);
}
