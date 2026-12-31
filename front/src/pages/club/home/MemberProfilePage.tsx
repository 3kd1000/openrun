import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { MemberProfile } from "../../../services/api/userApi";
import { getClubMemberProfile } from "../../../services/api/userApi";
import { getRoleLabel, normalizeClubRole } from "../../../utils/role";
import { formatPhoneNumber } from "../../../utils/contactUtils";
import { awardService, type AwardWinnerResponse } from "../../../services/awardService";
import type { AwardType } from "../../../types/club";
import { cn } from "../../../lib/utils";
import BackButton from "../../../components/common/BackButton";
import { AwardChip } from "../../../components/common/UserNameWithBadge";
import {
  tournamentAchievementService,
  type TournamentAchievement,
} from "../../../services/tournamentAchievementService";

// 어워드 타입 한글명
const getAwardTypeLabel = (type: AwardType): string => {
  switch (type) {
    case "ATTENDANCE": return "참여왕";
    case "POINTS": return "승점왕";
    case "BOOKING": return "예약왕";
    default: return type;
  }
};

// 기간을 "2025년 상반기" 형식으로 변환
const formatPeriodLabel = (periodStart: string, periodEnd: string): string => {
  const startDate = new Date(periodStart);
  const endDate = new Date(periodEnd);
  const year = startDate.getFullYear();
  const startMonth = startDate.getMonth() + 1;
  const endMonth = endDate.getMonth() + 1;

  if (startMonth === 1 && endMonth === 6) {
    return `${year}년 상반기`;
  } else if (startMonth === 7 && endMonth === 12) {
    return `${year}년 하반기`;
  } else if (startMonth === 1 && endMonth === 12) {
    return `${year}년`;
  }
  return `${year}년 ${startMonth}~${endMonth}월`;
};

// 수상 이력을 어워드 타입별로 그룹화
interface GroupedAward {
  type: AwardType;
  count: number;
  periods: string[];
}

const groupAwardsByType = (awards: AwardWinnerResponse[]): GroupedAward[] => {
  const grouped = new Map<AwardType, { periods: string[]; count: number }>();

  for (const award of awards) {
    const type = award.awardType;
    const periodLabel = formatPeriodLabel(award.periodStart, award.periodEnd);

    if (!grouped.has(type)) {
      grouped.set(type, { periods: [], count: 0 });
    }
    const entry = grouped.get(type)!;
    entry.periods.push(periodLabel);
    entry.count++;
  }

  return Array.from(grouped.entries()).map(([type, data]) => ({
    type,
    count: data.count,
    periods: data.periods,
  }));
};

const getGenderLabel = (gender: string | null | undefined): string => {
  if (!gender || gender === "PRIVATE") return "비공개";
  switch (gender) {
    case "MALE": return "남자";
    case "FEMALE": return "여자";
    default: return "비공개";
  }
};

const formatDate = (dateString: string | null): string => {
  if (!dateString) return "-";
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return dateString;
  }
};

const formatMonthOnly = (dateString: string | null): string => {
  if (!dateString) return "-";
  try {
    const [year, month] = dateString.split("-");
    return `${year}년 ${month}월`;
  } catch {
    return dateString;
  }
};

const formatBirthDate = (birthDate: string | null): string => {
  if (!birthDate) return "비공개";
  if (birthDate.length === 6) {
    const yy = birthDate.slice(0, 2);
    const mm = birthDate.slice(2, 4);
    const dd = birthDate.slice(4, 6);
    const year = parseInt(yy) >= 50 ? `19${yy}` : `20${yy}`;
    return `${year}년 ${parseInt(mm)}월 ${parseInt(dd)}일`;
  }
  return birthDate;
};

const MemberProfilePage: React.FC = () => {
  const { clubId, userId } = useParams<{ clubId: string; userId: string }>();
  // 운영진이 부여한 외부 대회 입상 기록. 아래 "입상 경력"(본인이 쓰는 자유
  // 입력란)과는 별개다 — 이쪽이 뱃지 횟수의 근거가 되는 정본이다.
  const [tournaments, setTournaments] = useState<TournamentAchievement[]>([]);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [awardHistory, setAwardHistory] = useState<GroupedAward[]>([]);

  useEffect(() => {
    if (!clubId || !userId) return;

    let mounted = true;

    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        const [profileData, awardsData] = await Promise.all([
          getClubMemberProfile(Number(clubId), Number(userId)),
          awardService.getUserAchievements(Number(clubId), Number(userId)).catch(() => []),
        ]);

        if (!mounted) return;
        setProfile(profileData);
        setAwardHistory(groupAwardsByType(awardsData));
      } catch (err: unknown) {
        if (!mounted) return;
        console.error("멤버 프로필 조회 실패:", err);
        setError("프로필을 불러오는데 실패했습니다.");
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      mounted = false;
    };
  }, [clubId, userId]);

  useEffect(() => {
    if (!clubId || !userId) return;
    tournamentAchievementService
      .listForUser(Number(clubId), Number(userId))
      .then(setTournaments)
      .catch(() => setTournaments([]));
  }, [clubId, userId]);

  // 공유 스타일 (ProfileEditPage 디자인 언어 참조)
  const sectionTitle = "flex items-center gap-2 text-base font-bold text-secondary mb-4";
  const fieldLabel = "text-xs font-semibold text-secondary mb-1";
  const fieldValue = "text-sm text-foreground border-b border-border pb-2";

  return (
    <div className="page-container">
      {/* 헤더 - ProfileEditPage 스타일 */}
      <div className="bg-secondary text-white px-4 py-3 flex items-center justify-between -mx-3 -mt-0 mb-4 rounded-b-2xl">
        <BackButton className="text-white" />
        <span className="text-sm font-bold">멤버 프로필</span>
        <div className="w-9" />
      </div>

      {loading && (
        <div className="text-center py-10 text-muted-foreground text-sm">
          프로필을 불러오는 중...
        </div>
      )}

      {error && (
        <div className="p-3 mb-4 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-xs">
          {error}
        </div>
      )}

      {!loading && !error && profile && (
        <div className="px-1">
          {/* ━━ 섹션 1: 기본 정보 ━━ */}
          <div className={sectionTitle}>
            <div className="w-1 h-5 bg-primary rounded-full" />
            기본 정보
          </div>

          <div className="mb-5">
            {/* 이름 + 성별 (한 줄) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>이름</div>
                <div className={fieldValue}>{profile.name}</div>
              </div>
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>성별</div>
                <div className={fieldValue}>{getGenderLabel(profile.gender)}</div>
              </div>
            </div>

            {/* 전화번호 + 생년월일 (한 줄) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>전화번호</div>
                <div className={fieldValue}>
                  {profile.phoneNumber ? formatPhoneNumber(profile.phoneNumber) : "비공개"}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>생년월일</div>
                <div className={fieldValue}>{formatBirthDate(profile.birthDate)}</div>
              </div>
            </div>

            {/* 이메일 */}
            <div className="mb-3">
              <div className={fieldLabel}>이메일</div>
              <div className={fieldValue}>{profile.email || "비공개"}</div>
            </div>

            {/* 지역 */}
            <div>
              <div className={fieldLabel}>지역</div>
              <div className={cn(fieldValue, "border-b-0 pb-0")}>
                {profile.regionDepth1 && profile.regionDepth2
                  ? `${profile.regionDepth1} ${profile.regionDepth2}`
                  : profile.regionDepth1 || "-"}
              </div>
            </div>
          </div>

          {/* 구분선 */}
          <div className="border-t border-border my-5" />

          {/* ━━ 섹션 2: 클럽 정보 ━━ */}
          <div className={sectionTitle}>
            <div className="w-1 h-5 bg-primary rounded-full" />
            클럽 정보
          </div>

          <div className="mb-5">
            {/* 역할 + 가입일 (한 줄) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>역할</div>
                <div className={fieldValue}>
                  {getRoleLabel(normalizeClubRole(profile.role))}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>가입일</div>
                <div className={fieldValue}>{formatDate(profile.joinedAt)}</div>
              </div>
            </div>

            {/* 클럽 업적.
                예전에는 왼쪽 테두리만 티어색인 자체 태그를 그려서, 참가자 목록·
                클럽원 목록의 뱃지와 전혀 다르게 보였다. 같은 AwardChip 을 쓴다.
                여기는 상세 화면이니 대표 하나만 고르지 않고 가진 뱃지를 전부
                보여주고, 바로 아래에 근거(시즌 / 대회명)를 적는다.
                입상도 테니스 프로필 맨 아래가 아니라 이 블록으로 합쳤다. */}
            {(awardHistory.length > 0 || tournaments.length > 0) && (
              <div>
                <div className={fieldLabel}>클럽 업적</div>
                <div className="flex flex-wrap items-center gap-1 mt-1.5 text-sm">
                  {tournaments.length > 0 && (
                    <AwardChip kind="TOURNAMENT" count={tournaments.length} />
                  )}
                  {awardHistory.map(({ type, count }) => (
                    <AwardChip key={type} kind={type} count={count} />
                  ))}
                </div>
                <ul className="mt-2 flex flex-col gap-1">
                  {tournaments.map((t) => (
                    <li key={`t-${t.id}`} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">입상</span>
                      {" · "}
                      <span className="break-words">{t.note}</span>
                      {" ("}
                      {t.achievedOn}
                      {")"}
                    </li>
                  ))}
                  {awardHistory.map(({ type, periods }) => (
                    <li key={`a-${type}`} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {getAwardTypeLabel(type)}
                      </span>
                      {" · "}
                      {periods.join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* 구분선 */}
          <div className="border-t border-border my-5" />

          {/* ━━ 섹션 3: 테니스 프로필 ━━ */}
          <div className={sectionTitle}>
            <div className="w-1 h-5 bg-primary rounded-full" />
            테니스 프로필
          </div>

          <div className="mb-5">
            {/* 시작시기 + NTRP (한 줄) */}
            <div className="flex items-start gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>테니스 시작시기</div>
                <div className={fieldValue}>{formatMonthOnly(profile.tennisStartedAt)}</div>
              </div>
              <div className="flex-1 min-w-0">
                <div className={fieldLabel}>NTRP</div>
                <div className={fieldValue}>{profile.ntrp || "-"}</div>
              </div>
            </div>

            {/* 선출여부 */}
            <div className="mb-3">
              <div className={fieldLabel}>선출여부</div>
              <div className={fieldValue}>{profile.formerPlayer ? "선수출신" : "일반인(동호인)"}</div>
            </div>
          </div>

          <div className="h-4" />
        </div>
      )}
    </div>
  );
};

export default MemberProfilePage;
