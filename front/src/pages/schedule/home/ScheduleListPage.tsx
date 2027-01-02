import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { CalendarDays, List, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import EmptyState from "@/components/openrun/empty-state";
import { scheduleService } from "../../../services/scheduleService";
import { participantService } from "../../../services/participantService";
import { getMySchedules, syncClubList } from "../../../services/api/userApi";
import { useAuth } from "../../../contexts/AuthContext";
import type {
  Schedule,
  Participant,
  MyScheduleResponse,
} from "../../../types/schedule";
import ScheduleJoinModal from "./ScheduleJoinModal";
import ScheduleCalendarView from "./ScheduleCalendarView";
import ScheduleListView, { type DisplayScheduleItem } from "./ScheduleListView";
import DrawViewModal from "../draw/DrawViewModal";
import Toast from "../../../components/common/Toast";
import { getOpenRunSession, hasJoinedClub } from "../../../utils/openrunSession";
import { canManageClub, normalizeClubRole } from "../../../utils/role";
import {
  getOpenRunUiSettings,
  setOpenRunUiSettings,
} from "../../../utils/openrunUiSettings";
type ViewMode = "calendar" | "list";
type ScheduleMode = "club" | "personal";
type CapacityFilter = "all" | "available" | "full" | "participated";

// 선택 컨트롤(정원 필터 · 보기 전환)의 공통 색 규칙.
//
// 꽉 찬 색은 "누르면 뭔가 일어나는 것"(빠른 신청 / 일정 등록)에만 쓴다.
// 선택 상태는 테두리 + 옅은 바탕 + 글씨 굵기로만 표현해서, 같은 줄에 있는
// 액션 버튼과 역할이 한눈에 구분되게 한다.
//
// 전에는 필터마다 고른 색이 달랐는데(전체=남색, 마감=빨강, 신청완료=초록)
// 화면이 알록달록해지는 데다 "일정 등록"과 "전체"가 같은 남색이라 성격이
// 다른 둘이 똑같아 보였다.
const selectIdle =
  "border-2 border-border bg-white text-muted-foreground hover:border-primary/50 hover:text-foreground";
const selectPicked =
  "border-2 border-primary bg-accent text-primary font-bold hover:bg-accent";

const capacityFilterLabels: Record<CapacityFilter, string> = {
  all: "전체",
  available: "신청 가능",
  full: "마감/초과",
  participated: "신청완료",
};

const ScheduleListPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user: firebaseUser, isAuthReady } = useAuth();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [personalSchedules, setPersonalSchedules] = useState<
    MyScheduleResponse[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showDrawViewModal, setShowDrawViewModal] = useState(false);
  const [selectedScheduleForDraw, setSelectedScheduleForDraw] =
    useState<Schedule | null>(null);
  const [drawParticipants, setDrawParticipants] = useState<Participant[]>([]);
  // 클럽 선택 상태는 ClubLayout에서 관리하므로 세션에서만 읽음
  const session = getOpenRunSession();
  const selectedClubId = session.currentClubId ? parseInt(session.currentClubId) : null;

  // clubList 로딩 완료 여부 (리렌더링 트리거용)
  const [clubListLoaded, setClubListLoaded] = useState(() => {
    return getOpenRunSession().clubList !== undefined;
  });

  // 클럽 가입 여부 (세션의 clubList 기반으로 판단)
  const hasClub = clubListLoaded ? hasJoinedClub() : undefined;

  // 일정 모드 (클럽일정 / 개인일정) - URL 경로에 따라 초기값 설정
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(() => {
    if (location.pathname === "/schedules/my") return "personal";
    return "club";
  });
  // UI 설정에서 뷰 모드 복원
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = getOpenRunUiSettings().scheduleViewMode;
    return (
      saved === "calendar" || saved === "list" ? saved : "calendar"
    ) as ViewMode;
  });
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [filterDate, setFilterDate] = useState<Date | null>(null);
  const [capacityFilter, setCapacityFilter] = useState<CapacityFilter>("all");
  const [myParticipations, setMyParticipations] = useState<Set<number>>(
    new Set()
  );
  const [toastMessage, setToastMessage] = useState("");
  // 캘린더에서 현재 보고 있는 월 상태 관리 (네비게이션 후 복귀 시 유지)
  const [calendarDate, setCalendarDate] = useState<Date>(() => {
    const saved = sessionStorage.getItem("openrun_calendar_date");
    if (saved) {
      const d = new Date(saved);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  });
  const todayScheduleRef = useRef<HTMLDivElement>(null);
  const isLoadingRef = useRef(false);

  // Infinite Scroll 커서 기반 상태
  const [pastCursor, setPastCursor] = useState<string | null>(null);
  const [futureCursor, setFutureCursor] = useState<string | null>(null);
  // 커서는 (scheduledAt, id) 복합이다. 같은 시각에 일정이 여러 건 등록되는 일이
  // 흔해서(정기모임 일괄 등록) 시각만으로는 페이지 경계가 정해지지 않는다.
  const [pastCursorId, setPastCursorId] = useState<number | null>(null);
  const [futureCursorId, setFutureCursorId] = useState<number | null>(null);
  const [hasMorePast, setHasMorePast] = useState(true);
  const [hasMoreFuture, setHasMoreFuture] = useState(true);
  const [loadingPast, setLoadingPast] = useState(false);
  const [loadingFuture, setLoadingFuture] = useState(false);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const INITIAL_PAGE_SIZE = 30;
  // 커서 경계가 겹쳐 같은 일정이 두 번 올 수 있다. 리스트 key가 schedule.id라
  // 중복이 들어가면 렌더가 깨진다. 먼저 들어온 것을 남기고 걸러낸다.
  const dedupeById = <T extends { id: number }>(items: T[]): T[] => {
    const seen = new Set<number>();
    return items.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
  };

  const openScheduleIdFromState = useMemo(() => {
    const state = location.state as { openScheduleId?: number | string } | null;
    const raw = state?.openScheduleId;
    if (raw === null || raw === undefined) return null;
    const n = typeof raw === "number" ? raw : Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [location.state]);

  // 기존 사용자 세션에 clubList가 없으면 동기화
  useEffect(() => {
    const session = getOpenRunSession();
    if (isAuthReady && firebaseUser && !session.clubList) {
      console.log("⚠️ 세션에 clubList 없음 → 동기화 시작");
      syncClubList().then(() => {
        setClubListLoaded(true);
      });
    }
  }, [isAuthReady, firebaseUser]);

  // 가입한 클럽이 없고 현재 클럽일정 모드이면 개인일정으로 전환
  useEffect(() => {
    if (hasClub === false && scheduleMode === "club") {
      setScheduleMode("personal");
      navigate("/schedules/my", { replace: true });
    }
  }, [hasClub, scheduleMode, navigate]);

  // URL search params에서 scheduleId 가져오기
  const scheduleIdFromParams = useMemo(() => {
    const raw = searchParams.get("scheduleId");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [searchParams]);

  const openDrawFromParams = useMemo(() => {
    return searchParams.get("openDraw") === "true";
  }, [searchParams]);

  // 클럽 일정 초기 조회 (커서 기반)
  const loadClubSchedules = useCallback(async (pivotDateOverride?: string) => {
    if (!isAuthReady) return;
    if (hasClub === undefined) return;
    if (hasClub === false) {
      setSchedules([]);
      setLoading(false);
      return;
    }
    if (isLoadingRef.current) return;
    if (!selectedClubId) {
      setSchedules([]);
      setLoading(false);
      return;
    }

    const session = getOpenRunSession();
    const userId = session.userId;
    if (!userId) {
      setError("로그인이 필요합니다.");
      setSchedules([]);
      setLoading(false);
      return;
    }

    isLoadingRef.current = true;
    try {
      setLoading(true);
      setError("");

      const pivotDate = pivotDateOverride || new Date().toISOString();
      const [pastResponse, futureResponse] = await Promise.all([
        scheduleService.getSchedulesByCursor(selectedClubId, pivotDate, "PAST", INITIAL_PAGE_SIZE),
        scheduleService.getSchedulesByCursor(selectedClubId, pivotDate, "FUTURE", INITIAL_PAGE_SIZE),
      ]);

      const combinedSchedules = [...pastResponse.content, ...futureResponse.content];
      setSchedules(combinedSchedules);
      setPastCursor(pastResponse.nextCursor);
      setFutureCursor(futureResponse.nextCursor);
      setPastCursorId(pastResponse.nextCursorId ?? null);
      setFutureCursorId(futureResponse.nextCursorId ?? null);
      setHasMorePast(pastResponse.hasMore);
      setHasMoreFuture(futureResponse.hasMore);

      if (firebaseUser) {
        try {
          const participationIds = await scheduleService.getMyParticipations();
          setMyParticipations(new Set(participationIds));
        } catch (err) {
          console.error("참여 일정 조회 실패:", err);
        }
      }
    } catch (err) {
      console.error("일정 조회 실패:", err);
      if (err && typeof err === "object" && "response" in err) {
        const axiosError = err as { response?: { status?: number } };
        if (axiosError.response?.status === 403) {
          setScheduleMode("personal");
          navigate("/schedules/my", { replace: true });
          setLoading(false);
          isLoadingRef.current = false;
          return;
        }
      }
      setError("일정을 불러오는데 실패했습니다.");
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }, [selectedClubId, firebaseUser, isAuthReady, hasClub, navigate]);

  // 과거 일정 추가 로드
  const loadMorePast = useCallback(async () => {
    if (!hasMorePast || loadingPast || !selectedClubId || !pastCursor) return;
    const session = getOpenRunSession();
    const userId = session.userId;
    if (!userId) return;

    setLoadingPast(true);
    try {
      const response = await scheduleService.getSchedulesByCursor(
        selectedClubId, pastCursor, "PAST", INITIAL_PAGE_SIZE, pastCursorId
      );
      // 앞에 끼워 넣기 직전의 문서 높이/스크롤을 적어 둔다.
      // DOM 반영 뒤 useLayoutEffect 가 늘어난 높이만큼 되돌려, 보던 위치가
      // 아래로 밀리지 않게 한다.
      prependAnchorRef.current = {
        height: document.documentElement.scrollHeight,
        top: window.scrollY,
      };
      setSchedules(prev => dedupeById([...response.content, ...prev]));
      setPastCursor(response.nextCursor);
      setPastCursorId(response.nextCursorId ?? null);
      setHasMorePast(response.hasMore);
    } catch (err) {
      console.error("과거 일정 로드 실패:", err);
    } finally {
      setLoadingPast(false);
    }
  }, [hasMorePast, loadingPast, selectedClubId, pastCursor, pastCursorId]);

  // 미래 일정 추가 로드
  const loadMoreFuture = useCallback(async () => {
    if (!hasMoreFuture || loadingFuture || !selectedClubId || !futureCursor) return;
    const session = getOpenRunSession();
    const userId = session.userId;
    if (!userId) return;

    setLoadingFuture(true);
    try {
      const response = await scheduleService.getSchedulesByCursor(
        selectedClubId, futureCursor, "FUTURE", INITIAL_PAGE_SIZE, futureCursorId
      );
      setSchedules(prev => dedupeById([...prev, ...response.content]));
      setFutureCursor(response.nextCursor);
      setFutureCursorId(response.nextCursorId ?? null);
      setHasMoreFuture(response.hasMore);
    } catch (err) {
      console.error("미래 일정 로드 실패:", err);
    } finally {
      setLoadingFuture(false);
    }
  }, [hasMoreFuture, loadingFuture, selectedClubId, futureCursor, futureCursorId]);

  // Intersection Observer
  useEffect(() => {
    if (viewMode !== "list" || scheduleMode !== "club") return;

    const topObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMorePast && !loadingPast) {
          loadMorePast();
        }
      },
      // 센티넬이 4px짜리라 끝에 정확히 닿아야만 걸린다. 화면 밖 200px을 미리
      // 감지 범위로 잡아 스크롤이 끝에 닿기 전에 다음 장을 불러온다.
      // 상단은 하단보다 보수적으로 잡는다. 과거 로딩은 prepend라 화면이
      // 밀리는 쪽이어서, 너무 일찍 당기면 연쇄로 불러온다.
      { threshold: 0, rootMargin: "80px 0px 0px 0px" }
    );

    const bottomObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMoreFuture && !loadingFuture) {
          loadMoreFuture();
        }
      },
      { threshold: 0, rootMargin: "0px 0px 200px 0px" }
    );

    if (topSentinelRef.current) topObserver.observe(topSentinelRef.current);
    if (bottomSentinelRef.current) bottomObserver.observe(bottomSentinelRef.current);

    return () => {
      topObserver.disconnect();
      bottomObserver.disconnect();
    };
    // loading / schedules.length 가 의존성에 있어야 한다. 최초 실행 시점에
    // loading 이면 리스트가 렌더되기 전이라 센티넬 ref 가 null 이고, 그러면
    // observe 가 한 번도 안 걸린 채로 끝난다. 목록이 그려진 뒤 다시 붙여야 한다.
  }, [viewMode, scheduleMode, hasMorePast, hasMoreFuture, loadingPast, loadingFuture, loadMorePast, loadMoreFuture, loading, schedules.length]);

  // 과거 일정 prepend 후 스크롤 보정.
  // 페인트 전에 돌려야 사용자가 밀리는 장면을 보지 않는다. (이 앱은 SSR이
  // 아닌 Vite SPA라 useLayoutEffect 가 첫 페인트를 앞설 수 있다.)
  useLayoutEffect(() => {
    const anchor = prependAnchorRef.current;
    if (!anchor) return;
    prependAnchorRef.current = null;
    const delta = document.documentElement.scrollHeight - anchor.height;
    if (delta !== 0) window.scrollTo(0, anchor.top + delta);
  }, [schedules]);

  // 캘린더뷰: 이전 달 이동 시 과거 일정 추가 로드
  useEffect(() => {
    if (viewMode !== "calendar" || scheduleMode !== "club") return;
    if (!hasMorePast || loadingPast || schedules.length === 0) return;

    const oldestScheduleDate = new Date(schedules[0].scheduledAt);
    const viewingMonthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
    const oldestMonthStart = new Date(oldestScheduleDate.getFullYear(), oldestScheduleDate.getMonth(), 1);

    if (viewingMonthStart <= oldestMonthStart) {
      loadMorePast();
    }
  }, [calendarDate, viewMode, scheduleMode, hasMorePast, loadingPast, schedules, loadMorePast]);

  // 캘린더뷰: 다음 달 이동 시 미래 일정 추가 로드
  //
  // 위 과거 방향의 짝이다. 이게 없어서 캘린더뷰는 초기 FUTURE 한 페이지(30건)
  // 밖의 미래 일정을 영원히 못 불러왔다. 리스트뷰는 하단 센티넬이 있지만
  // 캘린더뷰에는 스크롤 센티넬이 없어서 달 이동으로 직접 걸어 줘야 한다.
  useEffect(() => {
    if (viewMode !== "calendar" || scheduleMode !== "club") return;
    if (!hasMoreFuture || loadingFuture || schedules.length === 0) return;

    const newestScheduleDate = new Date(schedules[schedules.length - 1].scheduledAt);
    const viewingMonthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
    const newestMonthStart = new Date(newestScheduleDate.getFullYear(), newestScheduleDate.getMonth(), 1);

    if (viewingMonthStart >= newestMonthStart) {
      loadMoreFuture();
    }
  }, [calendarDate, viewMode, scheduleMode, hasMoreFuture, loadingFuture, schedules, loadMoreFuture]);

  // 개인 일정 조회
  const loadPersonalSchedules = useCallback(async () => {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    try {
      setLoading(true);
      setError("");
      if (!firebaseUser) {
        setError("로그인이 필요합니다.");
        setPersonalSchedules([]);
        return;
      }
      const data = await getMySchedules(false);
      const sortedData = data.sort(
        (a, b) =>
          new Date(a.schedule.scheduledAt).getTime() -
          new Date(b.schedule.scheduledAt).getTime()
      );
      setPersonalSchedules(sortedData);
    } catch (err) {
      console.error("개인 일정 조회 실패:", err);
      setError("개인 일정을 불러오는데 실패했습니다.");
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }, [firebaseUser]);

  // 일정 로드 (모드에 따라 분기)
  useEffect(() => {
    if (scheduleMode === "club") {
      loadClubSchedules();
    } else {
      loadPersonalSchedules();
    }
  }, [scheduleMode, loadClubSchedules, loadPersonalSchedules]);

  // URL/state에서 scheduleId → 상세 페이지로 navigate
  useEffect(() => {
    const targetScheduleId = openScheduleIdFromState || scheduleIdFromParams;
    if (!targetScheduleId) return;
    if (loading) return;

    // 대진표 직접 열기 (openDraw=true) → 기존 DrawViewModal로 처리
    if (openDrawFromParams) {
      const target = schedules.find((s) => s.id === targetScheduleId);
      if (target?.isDrawValid) {
        participantService.getParticipants(target.id).then((participants) => {
          setDrawParticipants(participants);
          setSelectedScheduleForDraw(target);
          setShowDrawViewModal(true);
        }).catch(() => {
          navigate(`/schedules/${targetScheduleId}`, { replace: true });
        });
      } else {
        navigate(`/schedules/${targetScheduleId}`, { replace: true });
      }
    } else {
      // 일반 상세 보기 → 상세 페이지로 navigate (replace로 URL 교체되므로 params 자동 정리)
      navigate(`/schedules/${targetScheduleId}`, {
        replace: true,
        state: { returnUrl: "/schedules/club" },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openScheduleIdFromState, scheduleIdFromParams, openDrawFromParams, loading, schedules.length]);

  // 뷰 모드 변경 시 UI 설정에 저장
  useEffect(() => {
    setOpenRunUiSettings({ scheduleViewMode: viewMode });
  }, [viewMode]);

  // 리스트뷰를 떠나거나 클럽이 바뀌면 "오늘로 1회 스크롤"을 다시 허용한다.
  useEffect(() => {
    if (viewMode !== "list") scrolledToTodayRef.current = false;
  }, [viewMode]);
  useEffect(() => {
    scrolledToTodayRef.current = false;
  }, [selectedClubId, scheduleMode]);

  // 캘린더 월 변경 시 sessionStorage에 저장 (뒤로가기 복귀 시 유지)
  useEffect(() => {
    sessionStorage.setItem("openrun_calendar_date", calendarDate.toISOString());
  }, [calendarDate]);

  // 일정상세에서 복귀 시 저장된 스크롤 위치 복원 (필터/뷰모드 무관)
  const scrollRestoredRef = useRef(false);

  // 오늘로 자동 스크롤은 "리스트뷰 진입당 1회"만 한다.
  // 예전에는 schedules.length 가 바뀔 때마다 다시 돌았는데, 무한스크롤로
  // 한 장 더 불러오면 바로 그 length 가 바뀐다. 그래서 아래로 스크롤 ->
  // 추가 로드 -> 오늘로 smooth 스크롤 복귀 -> 그 과정에서 상단 센티넬이
  // 시야에 들어와 과거까지 추가 로드 -> 또 복귀, 가 반복되며 화면이 튕겼다.
  const scrolledToTodayRef = useRef(false);

  // 과거 일정을 앞에 끼워 넣으면 보던 내용이 그만큼 아래로 밀린다.
  // prepend 직전의 높이/스크롤을 적어 두고, DOM 반영 직후 차이만큼 되돌린다.
  const prependAnchorRef = useRef<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (scrollRestoredRef.current) return;
    if (
      viewMode === "list" &&
      (schedules.length > 0 || personalSchedules.length > 0) &&
      location.pathname.startsWith("/schedules/")
    ) {
      const savedScrollY = sessionStorage.getItem("schedule_list_scroll_y");
      if (savedScrollY) {
        scrollRestoredRef.current = true;
        sessionStorage.removeItem("schedule_list_scroll_y");
        const targetY = parseInt(savedScrollY);
        let restoreAttempt = 0;
        const maxRestoreAttempts = 10;
        const restoreTimers: ReturnType<typeof setTimeout>[] = [];

        const tryRestore = () => {
          restoreAttempt++;
          if (document.documentElement.scrollHeight >= targetY + window.innerHeight * 0.5) {
            window.scrollTo(0, targetY);
            return;
          }
          if (restoreAttempt < maxRestoreAttempts) {
            restoreTimers.push(setTimeout(tryRestore, 100));
          } else {
            // 최대 시도 후에도 높이 부족 → 가능한 만큼 스크롤하고 ref 해제
            scrollRestoredRef.current = false;
            window.scrollTo(0, targetY);
          }
        };

        requestAnimationFrame(() => tryRestore());
        restoreTimers.push(setTimeout(tryRestore, 100));
        restoreTimers.push(setTimeout(tryRestore, 300));
        restoreTimers.push(setTimeout(tryRestore, 500));

        return () => restoreTimers.forEach(clearTimeout);
      }
    }
  }, [viewMode, schedules.length, personalSchedules.length, location.pathname]);

  // 리스트뷰 진입 시 오늘 날짜로 스크롤 (복원이 없을 때만)
  useEffect(() => {
    if (scrollRestoredRef.current) return;
    // 이미 한 번 맞춰 놨으면 목록이 늘어나도 건드리지 않는다. 사용자가
    // 스크롤해서 보고 있는 위치를 빼앗지 않기 위한 가드다.
    if (scrolledToTodayRef.current) return;
    if (
      viewMode === "list" &&
      (schedules.length > 0 || personalSchedules.length > 0) &&
      !filterDate &&
      location.pathname.startsWith("/schedules/")
    ) {
      let attemptCount = 0;
      const maxAttempts = 10;
      const timers: ReturnType<typeof setTimeout>[] = [];

      const scrollToToday = () => {
        if (todayScheduleRef.current) {
          todayScheduleRef.current.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          scrolledToTodayRef.current = true;
          return true;
        }
        return false;
      };

      const tryScroll = () => {
        attemptCount++;
        if (!scrollToToday() && attemptCount < maxAttempts) {
          timers.push(setTimeout(tryScroll, 100));
        }
      };

      requestAnimationFrame(() => tryScroll());
      timers.push(setTimeout(tryScroll, 100));
      timers.push(setTimeout(tryScroll, 300));
      timers.push(setTimeout(tryScroll, 500));
      timers.push(setTimeout(tryScroll, 800));

      return () => timers.forEach(clearTimeout);
    }
  }, [viewMode, schedules.length, personalSchedules.length, filterDate, location.pathname]);

  // --- 핸들러 ---

  const handleDateClick = (date: Date) => {
    setFilterDate(date);
    setViewMode("list");
  };

  const handleDateDoubleClick = (date: Date) => {
    // 더블클릭/롱프레스: 일정 생성 풀페이지로 이동
    setSelectedDate(date);
    const dateStr = format(date, "yyyy-MM-dd");
    navigate(`/schedules/new?clubId=${selectedClubId}&date=${dateStr}`);
  };

  const handleScheduleClick = (schedule: Schedule) => {
    sessionStorage.setItem("schedule_list_scroll_y", String(window.scrollY));
    navigate(`/schedules/${schedule.id}`, {
      state: { returnUrl: location.pathname + location.search },
    });
  };

  const handleDrawViewClick = async (e: React.MouseEvent, schedule: Schedule) => {
    e.stopPropagation();
    try {
      const participants = await participantService.getParticipants(schedule.id);
      setDrawParticipants(participants);
      setSelectedScheduleForDraw(schedule);
      setShowDrawViewModal(true);
    } catch (err) {
      console.error("참가자 조회 실패:", err);
    }
  };

  const handleDrawViewModalClose = () => {
    setShowDrawViewModal(false);
    setSelectedScheduleForDraw(null);
    setDrawParticipants([]);
  };

  const handleDrawViewModalSuccess = () => {
    if (scheduleMode === "club") {
      loadClubSchedules();
    } else {
      loadPersonalSchedules();
    }
  };

  const handleViewModeChange = (mode: string) => {
    const newMode = mode as ViewMode;
    setViewMode(newMode);
    setFilterDate(null);
    if (newMode === "calendar") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    // 리스트로 갈 때 다시 불러오지 않는다. 캘린더와 리스트가 같은 schedules 를
    // 보고 있어서 받아올 게 없는데도 setLoading(true) 를 거쳐 목록 전체가
    // 다시 그려졌다. 캘린더로 갈 때는 안 그래서 한쪽만 깜빡였다.
    // 캘린더에서 다른 달을 봤다면 그 달치가 이미 schedules 에 합쳐져 있다.
  };

  // 정원 상태 계산 헬퍼 함수
  const getCapacityInfo = (schedule: Schedule) => {
    const { currentParticipants, maxCapacity } = schedule;
    const isParticipated = myParticipations.has(schedule.id);
    const isFull = currentParticipants >= maxCapacity;
    return { isParticipated, isFull };
  };

  // 클럽일정 필터링
  const filteredClubSchedules = schedules.filter((schedule) => {
    if (filterDate) {
      const scheduleDate = format(new Date(schedule.scheduledAt), "yyyy-MM-dd");
      const filterDateStr = format(filterDate, "yyyy-MM-dd");
      if (scheduleDate !== filterDateStr) return false;
    }
    if (capacityFilter !== "all") {
      const { isParticipated, isFull } = getCapacityInfo(schedule);
      if (capacityFilter === "participated" && !isParticipated) return false;
      if (capacityFilter === "full" && !isFull) return false;
      if (capacityFilter === "available" && (isParticipated || isFull)) return false;
    }
    return true;
  });

  // 개인일정 필터링
  const filteredPersonalSchedules = personalSchedules.filter((item) => {
    const schedule = item.schedule;
    if (filterDate) {
      const scheduleDate = format(new Date(schedule.scheduledAt), "yyyy-MM-dd");
      const filterDateStr = format(filterDate, "yyyy-MM-dd");
      if (scheduleDate !== filterDateStr) return false;
    }
    if (item.myExternalRequest?.status === "REJECTED") return false;
    return true;
  });

  // 렌더링할 일정 목록
  const displaySchedules: DisplayScheduleItem[] =
    scheduleMode === "club"
      ? filteredClubSchedules.map((s) => ({
          schedule: s,
          myParticipation: null,
          myExternalRequest: null,
        }))
      : filteredPersonalSchedules;

  const calendarSchedules = displaySchedules.map((item) => item.schedule);

  // --- 렌더링 ---

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-4">
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4">
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <span className="mb-4 text-5xl">⚠️</span>
          <p className="mb-2 text-base text-destructive">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              if (scheduleMode === "club") loadClubSchedules();
              else loadPersonalSchedules();
            }}
          >
            다시 시도
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Sticky Header */}
      <div className="sticky top-[var(--app-header-h,49px)] z-[99] bg-background px-4 pb-3 pt-3 shadow-sm">
        {/* 클럽일정만 쓴다. 개인일정 탭은 화면에서 뺐다(코드 경로는 /schedules/my 로 남겨둠). */}

        {/* 액션 + 보기 전환.
            캘린더 뷰에서는 "일정 등록" 을 한 줄 전체로 빼서 가장 눈에 띄게
            한다 — 캘린더에 들어오는 주 목적이 새 일정 만들기이기 때문이다.
            나머지(빠른 신청 + 보기 전환) 는 3칸 그리드로 밑줄에 둔다.
            리스트 뷰에서는 기존대로 4칸 그리드 한 줄을 그대로 쓴다. 리스트를
            보고 있을 때는 구체 일정을 빠르게 훑는 게 더 잦아서, 일정 등록을
            유난히 크게 띄울 필요가 없다. 아래 정원 필터와 열 경계가
            위아래로 맞아 한 판처럼 읽힌다.
            보기 전환을 스티키 밖으로 빼면 리스트뷰에서 위로 스크롤할 때 과거
            일정이 앞에 붙으면서 토글이 밀려 올라가 영영 닿지 않는다. */}
        {viewMode === "calendar" && scheduleMode === "club" ? (
          <>
            <Button
              className="h-12 w-full bg-secondary hover:bg-secondary/90 text-white text-base font-bold shadow-sm"
              onClick={() => {
                const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
                const params = new URLSearchParams();
                if (selectedClubId) params.set("clubId", String(selectedClubId));
                if (dateStr) params.set("date", dateStr);
                navigate(`/schedules/new?${params.toString()}`);
              }}
            >
              + 일정 등록
            </Button>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <Button
                className="h-10 w-full min-w-0 px-1 bg-primary hover:bg-primary/90 text-white"
                onClick={() => setShowJoinModal(true)}
              >
                빠른 신청
              </Button>
              {([
                { mode: "calendar" as ViewMode, label: "캘린더", Icon: Calendar },
                { mode: "list" as ViewMode, label: "리스트", Icon: List },
              ]).map(({ mode, label, Icon }) => {
                const isActive = viewMode === mode;
                return (
                  <Button
                    key={mode}
                    variant="outline"
                    aria-pressed={isActive}
                    className={cn(
                      "h-10 w-full min-w-0 gap-1.5 px-1",
                      isActive ? selectPicked : selectIdle
                    )}
                    onClick={() => handleViewModeChange(mode)}
                  >
                    <Icon size={15} />
                    {label}
                  </Button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {scheduleMode === "club" && (
              <>
                <Button
                  className="h-10 w-full min-w-0 px-1 bg-primary hover:bg-primary/90 text-white"
                  onClick={() => setShowJoinModal(true)}
                >
                  빠른 신청
                </Button>
                <Button
                  className="h-10 w-full min-w-0 px-1 bg-secondary hover:bg-secondary/90 text-white"
                  onClick={() => {
                    const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : "";
                    const params = new URLSearchParams();
                    if (selectedClubId) params.set("clubId", String(selectedClubId));
                    if (dateStr) params.set("date", dateStr);
                    navigate(`/schedules/new?${params.toString()}`);
                  }}
                >
                  일정 등록
                </Button>
              </>
            )}
            {([
              { mode: "calendar" as ViewMode, label: "캘린더", Icon: Calendar },
              { mode: "list" as ViewMode, label: "리스트", Icon: List },
            ]).map(({ mode, label, Icon }) => {
              const isActive = viewMode === mode;
              return (
                <Button
                  key={mode}
                  variant="outline"
                  aria-pressed={isActive}
                  className={cn(
                    "h-10 w-full min-w-0 gap-1.5 px-1",
                    isActive ? selectPicked : selectIdle
                  )}
                  onClick={() => handleViewModeChange(mode)}
                >
                  <Icon size={15} />
                  {label}
                </Button>
              );
            })}
          </div>
        )}

        {/* 필터 영역 */}
        <div className="mt-2 flex flex-col gap-2">
          {/* 날짜 필터 배너 */}
          {filterDate && viewMode === "list" && (
            <div className="flex items-center justify-between rounded-lg bg-primary/10 px-3 py-2">
              <span className="text-sm font-medium text-primary">
                {format(filterDate, "yyyy년 M월 d일")} 일정
              </span>
              <Button
                variant="outline"
                size="sm"
                className="border-primary text-primary hover:bg-primary hover:text-white"
                onClick={() => setFilterDate(null)}
              >
                전체 보기
              </Button>
            </div>
          )}

          {/* 정원 필터 (클럽일정 모드만) */}
          {scheduleMode === "club" && (
            <div className="grid grid-cols-4 gap-1.5">
              {(["all", "available", "full", "participated"] as CapacityFilter[]).map((filter) => {
                const isActive = capacityFilter === filter;
                return (
                  <Button
                    key={filter}
                    variant="outline"
                    aria-pressed={isActive}
                    className={cn(
                      "h-10 w-full min-w-0 px-1",
                      isActive ? selectPicked : selectIdle
                    )}
                    onClick={() => setCapacityFilter(filter)}
                  >
                    {capacityFilterLabels[filter]}
                  </Button>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {/* 콘텐츠 영역 */}
      <div className="px-4 pt-3 pb-4">

        {viewMode === "calendar" ? (
          <ScheduleCalendarView
            schedules={calendarSchedules}
            onDateClick={handleDateClick}
            onDateDoubleClick={handleDateDoubleClick}
            onScheduleClick={handleScheduleClick}
            myParticipations={myParticipations}
            calendarDate={calendarDate}
            onCalendarDateChange={setCalendarDate}
          />
        ) : displaySchedules.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={scheduleMode === "club" ? "등록된 일정이 없습니다." : "참가한 일정이 없습니다."}
            description={scheduleMode === "club" ? "새로운 일정을 생성해보세요!" : "클럽 일정에 참가해보세요!"}
          />
        ) : (
          <ScheduleListView
            displaySchedules={displaySchedules}
            myParticipations={myParticipations}
            scheduleMode={scheduleMode}
            todayScheduleRef={todayScheduleRef}
            onScheduleClick={handleScheduleClick}
            onDrawViewClick={handleDrawViewClick}
            topSentinelRef={topSentinelRef}
            bottomSentinelRef={bottomSentinelRef}
            loadingPast={loadingPast}
            loadingFuture={loadingFuture}
            hasMorePast={hasMorePast}
            hasMoreFuture={hasMoreFuture}
          />
        )}
      </div>

      {/* 모달: 빠른 신청 (유지) */}
      {showJoinModal && (
        <ScheduleJoinModal
          onClose={() => setShowJoinModal(false)}
          onSuccess={() => loadClubSchedules()}
        />
      )}

      {/* 모달: 대진표 보기 (유지) */}
      {showDrawViewModal && selectedScheduleForDraw && (
        <DrawViewModal
          schedule={selectedScheduleForDraw}
          participants={drawParticipants}
          onClose={handleDrawViewModalClose}
          onSuccess={handleDrawViewModalSuccess}
          canManageDraw={canManageClub(normalizeClubRole(getOpenRunSession().currentClubRole))}
        />
      )}

      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage("")} />
      )}
    </div>
  );
};

export default ScheduleListPage;
