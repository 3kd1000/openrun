import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import axiosInstance from "../../../services/api/axiosInstance";
import type { Club } from "../../../types/club";
import { useAuth } from "../../../contexts/AuthContext";
import { getErrorMessage, logError } from "../../../utils/errorHandler";
import {
  MegaphoneIcon,
  UsersIcon,
  SettingsIcon,
  UserPlusIcon,
} from "../../../components/common/Icons";
import { MailOpen } from "lucide-react";
import {
  canManageClub,
  normalizeClubRole,
  type ClubRoleOrUnknown,
} from "../../../utils/role";
import {
  getOpenRunSession,
  setOpenRunSession,
} from "../../../utils/openrunSession";
import { useToast } from "../../../contexts/ToastContext";
import {
  getClubSettings,
  setClubSettings,
} from "../../../utils/openrunClubSettings";
import UpcomingSchedulesWidget from "./components/widgets/UpcomingSchedulesWidget";
import TopPlayersWidget from "./components/widgets/TopPlayersWidget";
import ExternalRequestsWidget from "./components/widgets/ExternalRequestsWidget";
import MyRecentMatchesWidget from "./components/widgets/MyRecentMatchesWidget";
import { cn } from "@/lib/utils";
import { clubService } from "../../../services/clubService";
import { syncClubList } from "../../../services/api/userApi";
import MemberInviteGuide from "../../../components/openrun/member-invite-guide";

// 신규 위젯 ID 타입 (board 제거, 신규 위젯 추가)
type ClubWidgetId =
  | "upcomingSchedules"
  | "topPlayers"
  | "myRecentMatches"
  | "externalRequests";

// 클럽 홈 상단 바로가기. 라벨이 11px이라 안 보인다는 지적이 있어 text-sm(15px)으로
// 올리고 터치 영역도 함께 키웠다.
const quickAction =
  "flex-1 flex flex-col items-center justify-center gap-1.5 py-2.5 min-h-16 bg-transparent border-none rounded-xl text-muted-foreground cursor-pointer transition-colors hover:bg-muted hover:text-primary active:scale-95 [&_svg]:w-6 [&_svg]:h-6";

const ClubMainPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { clubId: clubIdParam } = useParams<{ clubId: string }>();
  const { isAuthReady, user } = useAuth();

  // 클럽 정보
  const [club, setClub] = useState<Club | null>(null);
  const [isLoadingClub, setIsLoadingClub] = useState(true);
  const [contentUnreadCount, setContentUnreadCount] = useState<number>(0);

  // clubList 로딩 완료 여부 (기존 사용자 동기화 대기용)
  const [clubListLoaded, setClubListLoaded] = useState(() => {
    return getOpenRunSession().clubList !== undefined;
  });

  const session = getOpenRunSession();
  const clubId = clubIdParam ?? session.currentClubId;
  const userIdStr = session.userId ? String(session.userId) : null;

  // 클럽원 초대 가이드 dismiss 상태
  const [inviteGuideDismissed, setInviteGuideDismissed] = useState(() => {
    if (!clubId) return true;
    return getClubSettings(String(clubId)).onboarding?.inviteGuideDismissed ?? false;
  });

  const [myRole, setMyRole] = useState<ClubRoleOrUnknown>(() => {
    const session = getOpenRunSession();
    return normalizeClubRole(session.currentClubRole);
  });
  const canManage = canManageClub(myRole);

  // URL 기준 clubId를 session에 동기화 (클럽 내 라우팅 표준화)
  // 단, clubList에 있는 유효한 클럽만 세션에 저장
  useEffect(() => {
    if (!clubIdParam || !clubListLoaded) return;

    const currentSession = getOpenRunSession();
    const clubList = currentSession.clubList ?? [];
    const isValidClub = clubList.some(c => String(c.id) === clubIdParam);

    if (isValidClub) {
      try {
        setOpenRunSession({ currentClubId: clubIdParam });
      } catch {
        // ignore
      }
    }
    // 유효하지 않은 clubId는 loadClubData에서 처리
  }, [clubIdParam, clubListLoaded]);

  // 클럽 홈에 고정으로 올리는 위젯 순서.
  //
  // 예전에는 "위젯편집 / 순서편집(드래그) / 최대 3개"를 사용자가 직접 고르게 했다.
  // 클럽 33개 중 30개가 멤버 1명인 상황에서 이건 쓸 데 없는 선택지였고,
  // 들어오자마자 편집 버튼 두 개부터 보이는 화면이 됐다. 고정 배치로 바꾼다.
  // mySchedules(개인 일정)는 일정 탭과 겹쳐서 뺐다.
  const WIDGET_ORDER: ClubWidgetId[] = [
    "externalRequests",
    "upcomingSchedules",
    "myRecentMatches",
    "topPlayers",
  ];

  // 위젯 접힘 상태
  const [widgetExpandedMap, setWidgetExpandedMap] = useState<
    Record<string, boolean>
  >(() => {
    try {
      const session = getOpenRunSession();
      const resolvedClubId = clubIdParam ?? session.currentClubId;
      if (!resolvedClubId) return {};
      const settings = getClubSettings(String(resolvedClubId));
      return settings.widgets?.expanded ?? {};
    } catch {
      return {};
    }
  });

  // clubId 변경 시 접힘 상태만 복원한다 (선택/순서는 더 이상 저장하지 않는다)
  useEffect(() => {
    if (!clubId) {
      setWidgetExpandedMap({});
      return;
    }
    try {
      setWidgetExpandedMap(getClubSettings(String(clubId)).widgets?.expanded ?? {});
    } catch {
      setWidgetExpandedMap({});
    }
  }, [clubId]);

  const getWidgetExpanded = useCallback(
    (widgetId: ClubWidgetId, fallback: boolean) => {
      if (!clubId) return fallback;
      const v = widgetExpandedMap[widgetId];
      return typeof v === "boolean" ? v : fallback;
    },
    [clubId, widgetExpandedMap]
  );

  const setWidgetExpanded = useCallback(
    (widgetId: ClubWidgetId, expanded: boolean) => {
      if (!clubId) return;
      setWidgetExpandedMap((prev) => ({ ...prev, [widgetId]: expanded }));
      setClubSettings(String(clubId), {
        widgets: { expanded: { [widgetId]: expanded } },
      });
    },
    [clubId]
  );

  const loadClubData = useCallback(async () => {
    // Firebase 인증이 준비될 때까지 대기 (타이밍 이슈 방지)
    if (!isAuthReady) {
      console.log("⏳ Firebase 인증 준비 중... 클럽 데이터 로딩 대기");
      return;
    }

    // clubList 로딩 대기 (기존 사용자 동기화)
    if (!clubListLoaded) {
      console.log("⏳ clubList 로딩 대기 중...");
      return;
    }

    // 로그인되지 않았으면 로그인 페이지로
    if (!user) {
      console.log("❌ 로그인되지 않음 → 로그인 페이지로 이동");
      navigate("/login", { replace: true });
      return;
    }

    try {
      setIsLoadingClub(true);

      // 클럽 ID가 없으면 클럽 탐색 페이지로 리다이렉트
      if (!clubId) {
        console.log("✅ 가입한 클럽 없음 → 클럽 탐색 페이지(신규회원 모집 탭)로 이동");
        navigate("/explore", { replace: true, state: { defaultTab: "member" } });
        return;
      }

      // URL의 clubId가 세션의 clubList에 있는지 사전 검증
      const currentSession = getOpenRunSession();
      let clubList = currentSession.clubList ?? [];
      let isValidClub = clubList.some(c => String(c.id) === clubId);

      // clubList에 없으면 → 서버에서 최신 목록 동기화 후 재검증
      if (!isValidClub) {
        console.log(`⚠️ clubList에 ${clubId} 없음 → syncClubList 시도`);
        try {
          await syncClubList();
          const refreshed = getOpenRunSession();
          clubList = refreshed.clubList ?? [];
          isValidClub = clubList.some(c => String(c.id) === clubId);
        } catch {
          // 동기화 실패 시 기존 로직으로 진행
        }
      }

      if (!isValidClub) {
        console.log(`⚠️ 권한 없는 클럽 접근: ${clubId}`);

        if (clubList.length > 0) {
          // 가입한 클럽이 있으면 첫 번째 클럽으로 리다이렉트
          const firstClub = clubList[0];
          showToast("해당 클럽에 가입되어 있지 않습니다", "error");
          setOpenRunSession({ currentClubId: String(firstClub.id) });
          navigate(`/clubs/${firstClub.id}`, { replace: true });
        } else {
          // 가입한 클럽이 없으면 클럽 탐색 페이지로
          showToast("가입한 클럽이 없습니다", "error");
          navigate("/explore", { replace: true, state: { defaultTab: "member" } });
        }
        return;
      }

      // 현재 클럽 정보 조회
      const response = await axiosInstance.get(`/clubs/${clubId}`);
      setClub(response.data);

      // 현재 클럽에서의 내 역할(role) 조회 후 로컬 캐시
      if (clubId && userIdStr) {
        try {
          const membershipResponse = await axiosInstance.get(
            `/clubs/${clubId}/membership`,
            { params: { status: "ACTIVE" } }
          );
          const list = membershipResponse.data as Array<{
            userId: number;
            role: string;
          }>;
          const mine = list.find((m) => String(m.userId) === userIdStr);
          const role = normalizeClubRole(mine?.role ?? "REGULAR");
          setMyRole(role);
          setOpenRunSession({ currentClubRole: role });
        } catch {
          // 역할 조회 실패 시 기본 값 유지 (UNKNOWN이면 REGULAR로 간주)
          if (myRole === "UNKNOWN") setMyRole("REGULAR");
        }
      }
    } catch (error: unknown) {
      logError("클럽 정보 조회", error);
      if (axios.isAxiosError(error) && error.response?.status === 403) {
        // 클럽 멤버가 아님 → clubList 갱신 후 유효한 클럽으로 이동
        console.log("⚠️ 403 에러 → clubList 갱신 후 리다이렉트");
        try { await syncClubList(); } catch { /* ignore */ }
        const refreshed = getOpenRunSession();
        const freshList = refreshed.clubList ?? [];
        if (freshList.length > 0) {
          setOpenRunSession({ currentClubId: String(freshList[0].id) });
          showToast("해당 클럽에 가입되어 있지 않습니다", "error");
          navigate(`/clubs/${freshList[0].id}`, { replace: true });
        } else {
          setOpenRunSession({ currentClubId: undefined, currentClubRole: undefined });
          showToast("가입한 클럽이 없습니다", "error");
          navigate("/explore", { replace: true, state: { defaultTab: "member" } });
        }
        return;
      } else {
        showToast(getErrorMessage(error), "error");
      }
    } finally {
      setIsLoadingClub(false);
    }
  }, [clubId, myRole, userIdStr, navigate, isAuthReady, user, clubListLoaded]);

  // 기존 사용자 세션에 clubList가 없으면 동기화
  useEffect(() => {
    const session = getOpenRunSession();
    if (isAuthReady && user && !session.clubList) {
      console.log("⚠️ 세션에 clubList 없음 → 동기화 시작");
      syncClubList().then(() => {
        setClubListLoaded(true);
      });
    }
  }, [isAuthReady, user]);

  // 클럽 정보 로드
  useEffect(() => {
    loadClubData();
  }, [loadClubData]);

  // 공지/회칙 통합 unread count 로드 (dot 표시용)
  useEffect(() => {
    // clubId가 없으면 API 호출 안함
    if (!clubId) return;
    clubService
      .getClubContentUnreadCount(Number(clubId))
      .then((res) => setContentUnreadCount(res.totalUnreadCount))
      .catch(() => {});
  }, [clubId]);


  // 헤더 아이콘 핸들러
  const handleViewMembers = () => {
    navigate(`/clubs/${clubId}/members`);
  };

  const handleViewRules = () => {
    if (clubId) {
      // 공지/회칙 모두 읽음 처리
      Promise.all([
        clubService.markClubNoticesRead(Number(clubId)),
        clubService.markClubRulesRead(Number(clubId)),
      ])
        .then(() => setContentUnreadCount(0))
        .catch(() => {});
    }
    navigate(`/clubs/${clubId}/rules`);
  };

  const handleManageClub = () => {
    navigate(`/clubs/${clubId}/manage`);
  };

  // 위젯 렌더링 (운영진만 externalRequests 표시)
  const renderWidget = (widgetId: ClubWidgetId) => {
    // externalRequests 위젯은 운영진만 표시
    if (widgetId === "externalRequests" && !canManage) {
      return null;
    }

    switch (widgetId) {
      case "upcomingSchedules":
        return (
          <UpcomingSchedulesWidget
            clubId={Number(clubId)}
            maxItems={3}
            expanded={getWidgetExpanded("upcomingSchedules", true)}
            onExpandedChange={(v) => setWidgetExpanded("upcomingSchedules", v)}
          />
        );
      case "topPlayers":
        return (
          <TopPlayersWidget
            clubId={Number(clubId)}
            maxItems={3}
            expanded={getWidgetExpanded("topPlayers", true)}
            onExpandedChange={(v) => setWidgetExpanded("topPlayers", v)}
          />
        );
      case "myRecentMatches":
        return (
          <MyRecentMatchesWidget
            clubId={Number(clubId)}
            maxItems={5}
            expanded={getWidgetExpanded("myRecentMatches", true)}
            onExpandedChange={(v) => setWidgetExpanded("myRecentMatches", v)}
          />
        );
      case "externalRequests":
        return (
          <ExternalRequestsWidget
            clubId={Number(clubId)}
            maxItems={5}
            expanded={getWidgetExpanded("externalRequests", true)}
            onExpandedChange={(v) => setWidgetExpanded("externalRequests", v)}
          />
        );
      default:
        return null;
    }
  };

  // 로딩 중
  if (isLoadingClub) {
    return (
      <div className="page-container">
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-muted-foreground">
          로딩 중...
        </div>
      </div>
    );
  }

  // 소속 클럽 없음
  if (!club && !clubId) {
    return (
      <div className="page-container">
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-muted-foreground">
          <p className="text-2xl mb-4">👥</p>
          <p className="text-lg mb-6">
            소속된 클럽이 없습니다.
          </p>
          <button
            className="px-6 py-3 bg-primary text-white border-none rounded-lg text-base cursor-pointer transition-colors hover:bg-primary/90"
            onClick={() => navigate("/explore")}
          >
            클럽 찾아보기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* 클럽 헤더 액션 버튼 - 한 줄 배치 */}
      <div className="flex items-stretch justify-around p-1.5 bg-white rounded-xl mb-4 border border-border">
        <button
          className={cn("relative", quickAction)}
          onClick={handleViewRules}
          title="공지/회칙"
        >
          <MegaphoneIcon size={20} />
          <span className="text-sm font-semibold leading-none whitespace-nowrap">공지/회칙</span>
          {contentUnreadCount > 0 && (
            <span
              className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500"
              aria-label="읽지 않은 공지/회칙 있음"
            />
          )}
        </button>
        <button
          className={quickAction}
          onClick={() => navigate(`/clubs/${clubId}/recruiting`, { state: { fromClubMain: true } })}
          title="클럽 초대 페이지"
        >
          <MailOpen size={20} />
          <span className="text-sm font-semibold leading-none whitespace-nowrap">클럽초대</span>
        </button>
        {/* 가입관리는 운영진 전용. 예전에는 모두에게 보여주고 누르면 토스트만
            띄웠는데, 멤버 90명 중 88명에게는 죽은 버튼이었다. */}
        {canManage && (
          <button
            className={quickAction}
            onClick={() => navigate(`/clubs/${clubId}/manage/external-requests`)}
            title="가입 관리"
          >
            <UserPlusIcon size={20} />
            <span className="text-sm font-semibold leading-none whitespace-nowrap">가입관리</span>
          </button>
        )}
        <button
          className={quickAction}
          onClick={handleViewMembers}
          title="클럽원"
        >
          <UsersIcon size={20} />
          <span className="text-sm font-semibold leading-none whitespace-nowrap">클럽원</span>
        </button>
        <button
          className={quickAction}
          onClick={handleManageClub}
          title="클럽 관리"
        >
          <SettingsIcon size={20} />
          <span className="text-sm font-semibold leading-none whitespace-nowrap">클럽관리</span>
        </button>
      </div>

      {/* 클럽원 초대 가이드 (오너 혼자일 때) */}
      {club && club.memberCount === 1 && !inviteGuideDismissed && (
        <MemberInviteGuide
          clubId={String(clubId)}
          onDismiss={() => {
            setInviteGuideDismissed(true);
            setClubSettings(String(clubId), { onboarding: { inviteGuideDismissed: true } });
          }}
        />
      )}

      {/* 위젯 영역 (고정 배치) */}
      <div className="flex flex-col gap-4 mb-4">
        {clubId &&
          WIDGET_ORDER.map((widgetId) => {
            const widgetContent = renderWidget(widgetId);
            if (!widgetContent) return null;
            return <div key={widgetId}>{widgetContent}</div>;
          })}
      </div>

    </div>
  );
};

export default ClubMainPage;
