import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "../../../services/api/axiosInstance";
import type { Club } from "../../../types/club";
import { useAuth } from "../../../contexts/AuthContext";
import RegionSelector from "../../../components/common/RegionSelector";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import ClubCard from "@/components/openrun/club-card";
import EmptyState from "@/components/openrun/empty-state";
import { Search, Users, Plus, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import BackButton from "../../../components/common/BackButton";
import { AppHeader } from "../../../components/common/AppHeader";
import { ClubSelector } from "../../../components/ClubSelector";
import { useClubSelectorState } from "../../../hooks/useClubSelectorState";




interface ClubListResponse {
  content: Club[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}


// 스켈레톤 컴포넌트
const CardSkeleton: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-3">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-lg border p-4 space-y-2">
        <div className="flex justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-12 rounded-full" />
        </div>
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-1.5 w-full mt-3" />
      </div>
    ))}
  </div>
);

const ClubExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: firebaseUser } = useAuth();
  const {
    clubs: selectorClubs,
    selectedClubId,
    isLoading: clubSelectorLoading,
    handleClubChange,
    isLoggedIn,
  } = useClubSelectorState();

  // 클럽 탐색 상태 - URL에서 초기값 읽기
  const [clubs, setClubs] = useState<Club[]>([]);
  const [clubsLoading, setClubsLoading] = useState(false);
  const [clubsLoaded, setClubsLoaded] = useState(false);
  const [clubKeyword, setClubKeyword] = useState(() => searchParams.get("clubKeyword") || "");
  const [clubRegionDepth1, setClubRegionDepth1] = useState(() => searchParams.get("clubRegion1") || "");
  const [clubRegionDepth2, setClubRegionDepth2] = useState(() => searchParams.get("clubRegion2") || "");
  const [clubError, setClubError] = useState<string | null>(null);
  // 필터는 URL에 값이 있을 때만 펼친 채로 시작한다
  const [filtersOpen, setFiltersOpen] = useState(
    () => Boolean(searchParams.get("clubKeyword") || searchParams.get("clubRegion1"))
  );

  // 초기 마운트 시 fromClubId를 저장
  const [savedFromClubId] = useState(() => {
    const state = location.state as { fromClubId?: string | number } | null;
    const raw = state?.fromClubId;
    if (raw === null || raw === undefined) return null;
    const n = typeof raw === "number" ? raw : Number(raw);
    return Number.isFinite(n) ? String(n) : null;
  });

  const shouldShowBack = Boolean(firebaseUser && savedFromClubId);

  // URL 파라미터 업데이트 헬퍼
  const updateSearchParams = useCallback((updates: Record<string, string | undefined>) => {
    const newParams = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === "") {
        newParams.delete(key);
      } else {
        newParams.set(key, value);
      }
    });
    setSearchParams(newParams, { replace: true });
  }, [searchParams, setSearchParams]);

  // 클럽 탐색 데이터 로드
  const loadRecruitClubs = async () => {
    try {
      setClubsLoading(true);
      setClubError(null);
      const params: Record<string, string> = {
        memberRecruitmentStatus: "OPEN",
        sort: "updatedAt,desc",
        size: "100",
      };
      const response = await axiosInstance.get<ClubListResponse>("/clubs", { params });
      setClubs(response.data.content ?? []);
      setClubsLoaded(true);
    } catch (e) {
      console.error(e);
      setClubError("클럽 목록을 불러오지 못했습니다.");
    } finally {
      setClubsLoading(false);
    }
  };

  // 클럽 목록 최초 1회 로드
  useEffect(() => {
    if (!clubsLoaded && !clubsLoading) {
      void loadRecruitClubs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubsLoaded]);

  // 클럽 탐색 클라이언트 필터링
  const filteredClubs = useMemo(() => {
    let result = clubs;

    if (clubRegionDepth1) {
      result = result.filter((club) => {
        const depth1 = club.regionDepth1 ?? "";
        const region = club.region ?? "";
        const matchDepth1 = depth1 ? depth1 === clubRegionDepth1 : region.includes(clubRegionDepth1);
        if (!matchDepth1) return false;

        if (clubRegionDepth2) {
          const depth2 = club.regionDepth2 ?? "";
          return depth2 ? depth2 === clubRegionDepth2 : region.includes(clubRegionDepth2);
        }
        return true;
      });
    }

    const k = clubKeyword.trim().toLowerCase();
    if (k) {
      result = result.filter((club) => {
        return (
          club.name.toLowerCase().includes(k) ||
          (club.region ?? "").toLowerCase().includes(k) ||
          (club.description ?? "").toLowerCase().includes(k)
        );
      });
    }

    return result;
  }, [clubs, clubKeyword, clubRegionDepth1, clubRegionDepth2]);

  const handleBack = () => {
    if (savedFromClubId) {
      navigate(`/clubs/${savedFromClubId}`);
      return;
    }
    navigate(-1);
  };

  const activeFilterCount =
    (clubKeyword.trim() ? 1 : 0) + (clubRegionDepth1 ? 1 : 0);

  const handleClubSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void loadRecruitClubs();
  };


  return (
    <>
      {/* 통일 헤더 */}
      <div className="shrink-0 sticky top-0 z-[100]">
        <AppHeader>
          {isLoggedIn && (
            <ClubSelector
              selectedClubId={selectedClubId}
              onClubChange={handleClubChange}
              clubs={selectorClubs}
              isLoading={clubSelectorLoading}
            />
          )}
        </AppHeader>
      </div>

    <div className="page-container">
      {/* 뒤로가기 */}
      {shouldShowBack && (
        <div className="mb-3">
          <BackButton onClick={handleBack} />
        </div>
      )}

      {/* 새 클럽 만들기 — 앱에 처음 들어온 운영진에게는 이게 유일한 입구다.
          필터보다 위에 둔다. */}
      {firebaseUser && (
        <Card
          className="cursor-pointer gap-0 py-0 mb-4 border-primary/40 border-dashed transition-all hover:shadow-md hover:border-primary active:scale-[0.99]"
          onClick={() => navigate("/clubs/new")}
        >
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex items-center justify-center w-11 h-11 rounded-full bg-primary/10 shrink-0">
              <Plus className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0">
              <span className="text-base font-bold text-primary">새 클럽 만들기</span>
              <p className="text-sm text-muted-foreground mt-0.5 mb-0">우리 클럽을 만들고 클럽원을 초대하세요</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 검색·지역 필터 — 클럽이 몇 개 안 되므로 기본은 접어둔다 */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-primary cursor-pointer bg-transparent border-none p-0"
        >
          <Search className="h-4 w-4" />
          클럽 찾기
          <ChevronDown className={cn("h-4 w-4 transition-transform", filtersOpen && "rotate-180")} />
          {!filtersOpen && activeFilterCount > 0 && (
            <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>

        {filtersOpen && (
          <div className="flex flex-col gap-4 mb-4">
            <div className="flex gap-3">
              <div className="flex flex-col gap-1 flex-1 min-w-0">
                <label className="text-xs font-medium text-muted-foreground">클럽명 검색</label>
                <form onSubmit={handleClubSearch} className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="검색"
                    value={clubKeyword}
                    onChange={(e) => {
                      const value = e.target.value;
                      setClubKeyword(value);
                      updateSearchParams({ clubKeyword: value || undefined });
                    }}
                    className="pl-9"
                  />
                </form>
              </div>

              <div className="flex flex-col gap-1 flex-[2] min-w-0">
                <label className="text-xs font-medium text-muted-foreground">지역선택</label>
                <RegionSelector
                  depth1={clubRegionDepth1}
                  depth2={clubRegionDepth2}
                  onChangeDepth1={(value) => {
                    setClubRegionDepth1(value);
                    setClubRegionDepth2("");
                    updateSearchParams({ clubRegion1: value || undefined, clubRegion2: undefined });
                  }}
                  onChangeDepth2={(value) => {
                    setClubRegionDepth2(value);
                    if (value) {
                      updateSearchParams({ clubRegion2: value });
                    }
                  }}
                  showAllOption
                />
              </div>
            </div>
          </div>
        )}
      </div>

          {/* 클럽 탐색 리스트 */}
          <div className="mt-4">
            {clubsLoading || !clubsLoaded ? (
              <CardSkeleton />
            ) : clubError ? (
              <EmptyState
                icon={Users}
                title="오류가 발생했습니다"
                description={clubError}
              />
            ) : filteredClubs.length === 0 && !firebaseUser ? (
              <EmptyState
                icon={Users}
                title="모집 중인 클럽이 없습니다"
                description="다른 검색 조건을 시도해 보세요"
              />
            ) : (
              <div className="space-y-3">
                {filteredClubs.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    onClick={() => {
                      const returnUrl = `/explore?${searchParams.toString()}`;
                      navigate(`/clubs/${club.id}/recruiting`, { state: { returnUrl } });
                    }}
                  />
                ))}
              </div>
            )}
          </div>
    </div>
    </>
  );
};

export default ClubExplorePage;
