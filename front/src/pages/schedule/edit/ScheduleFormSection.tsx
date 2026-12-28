import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import { X, ChevronDown } from "lucide-react";
import { clubService } from "../../../services/clubService";
import type { UserResponse } from "../../../services/userService";
import type { ScheduleTemplate } from "../../../types/scheduleTemplate";
import type { MatchType } from "../../../types/schedule";
import TemplateSection from "./TemplateSection";
import {
  parseParticipationPattern,
  createParticipationPattern,
} from "../../../utils/participationPatternUtils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "../../../lib/utils";
import CourtPicker from "../../../components/openrun/court-picker";

// native select에 Input(h-9)과 동일한 높이/스타일 적용
const selectClassName =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

// 시간 옵션 생성 (정시만, 00시부터 23시까지)
const generateTimeOptions = () => {
  const options = [];
  for (let hour = 0; hour < 24; hour++) {
    const time = `${String(hour).padStart(2, "0")}:00`;
    options.push(time);
  }
  return options;
};


/**
 * 표시명 규칙. 서버의 Schedule.syncCourtName() 과 같은 규칙이어야 한다.
 * 장소 + 번호 + 제목 순으로 있는 것만 이어붙인다.
 */
const buildCourtName = (
  venue: string,
  no: string | null,
  title: string | null
) => [venue, no, title].filter(Boolean).join(" ");

export interface ScheduleFormData {
  clubId?: number;
  scheduledAt: string;
  durationMinutes: number;
  /** 서버가 파생해 주지만, 구버전 경로 호환을 위해 함께 보낸다 */
  courtName: string;
  courtVenue: string;
  courtNo: string | null;
  title: string | null;
  maxCapacity: number;
  numberOfCourts?: number;
  cost?: number;
  description: string;
  reservedByUserId?: number;
  participationStartAt: string | null;
  matchType?: MatchType;
  courtAddress?: string;
  region?: string;
}

interface ScheduleFormSectionProps {
  mode: "create" | "update";
  currentUserId: number | null;
  isPublicSchedule?: boolean;
  initialData?: {
    clubId?: number;
    scheduledAt?: string;
    durationMinutes?: number;
    courtName?: string;
    courtVenue?: string;
    courtNo?: string | null;
    title?: string | null;
    maxCapacity?: number;
    numberOfCourts?: number;
    cost?: number;
    description?: string;
    reservedByUserId?: number;
    participationStartAt?: string | null;
    matchType?: MatchType;
    courtAddress?: string;
    region?: string;
  };
  onSubmit: (data: ScheduleFormData) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
  error: string;
  submitButtonText?: string;
  /** 위저드에서 넘어온 경우 즐겨찾기 저장 유도 */
  highlightTemplateSave?: boolean;
}

export const ScheduleFormSection: React.FC<ScheduleFormSectionProps> = ({
  mode,
  currentUserId,
  isPublicSchedule = false,
  initialData,
  onSubmit,
  onCancel,
  loading,
  error,
  submitButtonText = mode === "create" ? "생성" : "저장",
  highlightTemplateSave = false,
}) => {
  // 초기 날짜 및 시간 분리 (기본값: +3시간 뒤 정시, 자정 넘어가면 내일)
  const now = new Date();
  const defaultHour = now.getHours() + 3;
  const defaultDateFallback = defaultHour >= 24
    ? format(new Date(now.getTime() + 24 * 60 * 60 * 1000), "yyyy-MM-dd")
    : format(now, "yyyy-MM-dd");
  const defaultTimeFallback = `${String(defaultHour >= 24 ? defaultHour - 24 : defaultHour).padStart(2, "0")}:00`;
  const defaultDate = initialData?.scheduledAt
    ? initialData.scheduledAt.split("T")[0]
    : defaultDateFallback;
  const defaultTime = initialData?.scheduledAt
    ? initialData.scheduledAt.split("T")[1]?.substring(0, 5) || defaultTimeFallback
    : defaultTimeFallback;

  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [selectedTime, setSelectedTime] = useState(defaultTime);
  const [selectedDuration, setSelectedDuration] = useState(
    initialData?.durationMinutes || 120
  );
  const [formData, setFormData] = useState<ScheduleFormData>({
    clubId: initialData?.clubId || (isPublicSchedule ? undefined : 1),
    scheduledAt: initialData?.scheduledAt || "",
    durationMinutes: initialData?.durationMinutes || 120,
    courtName: initialData?.courtName || "",
    // 구버전 데이터에는 courtVenue 가 없다. 그때는 표시명을 통째로 장소로 본다.
    courtVenue: initialData?.courtVenue || initialData?.courtName || "",
    courtNo: initialData?.courtNo ?? null,
    title: initialData?.title ?? null,
    maxCapacity: initialData?.maxCapacity || 4,
    numberOfCourts: initialData?.numberOfCourts || undefined,
    cost: initialData?.cost,
    description: initialData?.description || "",
    reservedByUserId: initialData?.reservedByUserId,
    participationStartAt: initialData?.participationStartAt || null,
    matchType: initialData?.matchType,
    courtAddress: initialData?.courtAddress || "",
    region: initialData?.region || "",
  });

  // 지역 드롭다운 state (공개일정용: "서울특별시 강남구" → depth1/depth2 분리)
  const [regionDepth1, setRegionDepth1] = useState(() => {
    const r = initialData?.region || "";
    return r.split(" ")[0] || "";
  });
  const [regionDepth2, setRegionDepth2] = useState(() => {
    const r = initialData?.region || "";
    const parts = r.split(" ");
    return parts.length > 1 ? parts.slice(1).join(" ") : "";
  });

  // 클럽 회원 관련 state
  const [clubMembers, setClubMembers] = useState<UserResponse[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReservedBy, setSelectedReservedBy] =
    useState<UserResponse | null>(null);

  // 참가신청 시작시간 관련 state
  // 세부 설정 접힘 상태. 기존 일정에 값이 들어 있으면 펼친 채로 시작한다.
  const [showDetails, setShowDetails] = useState(
    () =>
      !!initialData?.cost ||
      !!initialData?.description ||
      !!initialData?.numberOfCourts ||
      !!initialData?.matchType ||
      (!!initialData?.durationMinutes && initialData.durationMinutes !== 120)
  );

  const [participationStartEnabled, setParticipationStartEnabled] = useState(
    !!initialData?.participationStartAt
  );
  const [isEditingParticipationStart, setIsEditingParticipationStart] =
    useState(false);
  const [participationStartDate, setParticipationStartDate] = useState("");
  const [participationStartHour, setParticipationStartHour] = useState(0); // 0~23시
  const [participationStartMinute, setParticipationStartMinute] = useState<
    0 | 30
  >(0);

  // 초기 데이터로 participationStartAt 설정
  useEffect(() => {
    if (initialData?.participationStartAt) {
      const participationDate = initialData.participationStartAt.split("T")[0];
      const participationTime = initialData.participationStartAt.split("T")[1];
      setParticipationStartDate(participationDate);

      if (participationTime) {
        const [hourStr, minuteStr] = participationTime.split(":");
        const hour24 = parseInt(hourStr);
        const minute = parseInt(minuteStr);

        setParticipationStartHour(hour24);
        setParticipationStartMinute(minute as 0 | 30);
      }
    } else {
      setParticipationStartDate(defaultDate);
    }
  }, [initialData?.participationStartAt, defaultDate]);

  // 클럽 회원 목록 조회 (공개일정에서는 스킵)
  useEffect(() => {
    if (isPublicSchedule) return;
    const fetchClubMembers = async () => {
      try {
        const currentClubId = initialData?.clubId;
        if (!currentClubId) return;
        const members = await clubService.getClubMembers(currentClubId);
        setClubMembers(members);

        // 예약자가 설정되어 있으면 찾아서 선택
        if (initialData?.reservedByUserId) {
          const reservedMember = members.find(
            (m) => m.id === initialData.reservedByUserId
          );
          if (reservedMember) {
            setSelectedReservedBy(reservedMember);
          }
        }
      } catch (err) {
        console.error("클럽 회원 목록 조회 실패:", err);
      }
    };
    fetchClubMembers();
  }, [initialData?.clubId, initialData?.reservedByUserId, isPublicSchedule]);

  // 참가신청 시작시간을 HH:mm 형식으로 변환 (24시간제)
  const getParticipationStartTime = (): string => {
    return `${String(participationStartHour).padStart(2, "0")}:${String(
      participationStartMinute
    ).padStart(2, "0")}`;
  };

  // 참가신청 시작시간을 포맷팅된 문자열로 변환 (yyyy.mm.dd HH:mm)
  const getFormattedParticipationStart = (): string => {
    if (!participationStartDate) return "";
    const date = new Date(participationStartDate);
    const formattedDate = format(date, "yyyy.MM.dd");
    const formattedTime = getParticipationStartTime();
    return `${formattedDate} ${formattedTime}`;
  };

  // 템플릿 콜백 함수들
  const handleScheduleTemplateSelect = (template: ScheduleTemplate) => {
    setFormData({
      ...formData,
      courtName: template.courtName || "",
      maxCapacity: template.maxCapacity || 4,
      cost: template.cost || undefined,
      courtAddress: template.courtAddress || "",
      matchType: (template.matchType as MatchType) || undefined,
      numberOfCourts: template.numberOfCourts || undefined,
    });
    // 지역 드롭다운 업데이트
    if (template.region) {
      const parts = template.region.split(" ");
      setRegionDepth1(parts[0] || "");
      setRegionDepth2(parts.length > 1 ? parts.slice(1).join(" ") : "");
    }
  };

  const handleScheduleTemplateDeselect = () => {
    setFormData({
      ...formData,
      courtName: "",
      maxCapacity: 4,
      cost: undefined,
      courtAddress: "",
      matchType: undefined,
      numberOfCourts: undefined,
    });
    setRegionDepth1("");
    setRegionDepth2("");
  };

  const handleParticipationTemplateSelect = (template: ScheduleTemplate) => {
    if (template.participationStartPattern) {
      setParticipationStartEnabled(true);
      const parsed = parseParticipationPattern(
        template.participationStartPattern
      );
      if (parsed) {
        const { day, hour, minute } = parsed;

        // 오늘 날짜를 기준으로 참가신청 시작 날짜 계산 (등록 시점의 월 사용)
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth();

        // 해당 월의 마지막 날 계산
        const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
        const actualDay = Math.min(day, lastDay);

        const participationDate = new Date(
          currentYear,
          currentMonth,
          actualDay
        );
        setParticipationStartDate(format(participationDate, "yyyy-MM-dd"));

        // 시간 설정 (24시간제)
        setParticipationStartHour(hour);
        setParticipationStartMinute(minute as 0 | 30);
      }
    }
  };

  const handleParticipationTemplateDeselect = () => {
    setParticipationStartEnabled(false);
    setParticipationStartDate(defaultDate);
    setParticipationStartHour(0);
    setParticipationStartMinute(0);
  };

  // 예약자 선택
  const handleSelectReservedBy = (member: UserResponse) => {
    setSelectedReservedBy(member);
    setFormData({ ...formData, reservedByUserId: member.id });
    setSearchQuery("");
  };

  // 예약자 선택 해제
  const handleClearReservedBy = () => {
    setSelectedReservedBy(null);
    setFormData({ ...formData, reservedByUserId: undefined });
  };

  // LIKE 검색 (이름에 검색어가 포함된 회원 필터링)
  const filteredMembers = searchQuery.trim()
    ? clubMembers.filter((member) =>
        member.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const scheduledAt = `${selectedDate}T${selectedTime}:00`;
    const participationStartAt = participationStartEnabled
      ? `${participationStartDate}T${getParticipationStartTime()}:00`
      : null;

    const submitData: ScheduleFormData = {
      clubId: formData.clubId,
      scheduledAt,
      durationMinutes: selectedDuration,
      courtName: formData.courtName,
      courtVenue: formData.courtVenue,
      courtNo: formData.courtNo,
      title: formData.title,
      maxCapacity: formData.maxCapacity,
      numberOfCourts: formData.numberOfCourts,
      cost: formData.cost,
      description: formData.description,
      reservedByUserId: formData.reservedByUserId,
      participationStartAt,
      matchType: formData.matchType,
      courtAddress: formData.courtAddress,
      region: [regionDepth1, regionDepth2].filter(Boolean).join(" ") || undefined,
    };

    await onSubmit(submitData);
  };

  const timeOptions = generateTimeOptions();

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 즐겨찾기 */}
      {currentUserId && (
        <TemplateSection
          templateType="SCHEDULE"
          currentUserId={currentUserId}
          title="즐겨찾기"
          onTemplateSelect={handleScheduleTemplateSelect}
          onTemplateDeselect={handleScheduleTemplateDeselect}
          saveFormData={{
            courtName: formData.courtName,
            maxCapacity: formData.maxCapacity,
            cost: formData.cost,
            courtAddress: formData.courtAddress,
            region: [regionDepth1, regionDepth2].filter(Boolean).join(" ") || undefined,
            matchType: formData.matchType || undefined,
            numberOfCourts: formData.numberOfCourts,
          }}
          highlightSave={highlightTemplateSave}
        />
      )}

      {/* 날짜 / 시간 */}
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs text-muted-foreground">날짜 *</Label>
          <div className="relative min-w-0">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              required
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
            />
            <Input
              type="text"
              value={selectedDate ? format(new Date(selectedDate + "T00:00:00"), "yy.MM.dd") : ""}
              readOnly
              tabIndex={-1}
              className="pointer-events-none"
              placeholder="날짜 선택"
            />
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs text-muted-foreground">시간 *</Label>
          <select
            className={selectClassName}
            value={selectedTime}
            onChange={(e) => setSelectedTime(e.target.value)}
            required
          >
            {timeOptions.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 코트: 장소 → 번호 2단계 선택.
          예전에는 코트명을 매번 타이핑해서 같은 코트가 여러 표기로 갈라졌다. */}
      <div className="mb-3">
        <CourtPicker
          clubId={formData.clubId ?? null}
          value={{ courtVenue: formData.courtVenue, courtNo: formData.courtNo }}
          onChange={(v) =>
            setFormData({
              ...formData,
              courtVenue: v.courtVenue,
              courtNo: v.courtNo,
              // courtName 은 서버가 다시 만들지만, 화면에서도 즉시 맞춰 보여준다.
              courtName: buildCourtName(v.courtVenue, v.courtNo, formData.title),
            })
          }
        />
      </div>

      {/* 일정 제목. 캘린더에 보이는 게 코트명이라, '가을 운동회' 같은 건
          설명으로 밀면 안 된다. 비우면 "장소 번호" 가 그대로 표시된다. */}
      <div className="mb-3 space-y-1.5">
        <Label className="text-xs text-muted-foreground">
          일정 제목 (선택) — 캘린더에 "
          {buildCourtName(
            formData.courtVenue || "장소",
            formData.courtNo,
            formData.title
          )}
          " 로 표시됩니다
        </Label>
        <Input
          type="text"
          maxLength={100}
          value={formData.title ?? ""}
          onChange={(e) => {
            const title = e.target.value || null;
            setFormData({
              ...formData,
              title,
              courtName: buildCourtName(formData.courtVenue, formData.courtNo, title),
            });
          }}
          placeholder="예: 가을 운동회, 교류전"
        />
      </div>

      {/* 최대 정원 */}
      <div className="flex gap-2 mb-2">
        <div className="flex-1 min-w-0 space-y-1.5">
          <Label className="text-xs text-muted-foreground">최대 정원 *</Label>
          <Input
            type="number"
            value={formData.maxCapacity}
            onChange={(e) =>
              setFormData({
                ...formData,
                maxCapacity: parseInt(e.target.value),
              })
            }
            min="1"
            required
          />
        </div>
      </div>

      {/* ── 클럽 일정 설정 (클럽 전용) ── */}
      {!isPublicSchedule && (
        <>
          <div className="border-t border-border my-4" />
          <p className="text-xs font-semibold text-muted-foreground mb-3">클럽 일정 설정</p>

          {/* 참가신청 시작 시간 체크박스 */}
          <div className="mb-3 flex items-center gap-2">
            <Checkbox
              id="participation-start"
              checked={participationStartEnabled}
              onCheckedChange={(checked) => {
                const enabled = !!checked;
                setParticipationStartEnabled(enabled);
                if (!enabled) {
                  setIsEditingParticipationStart(false);
                } else if (enabled && !participationStartDate) {
                  setIsEditingParticipationStart(true);
                }
              }}
            />
            <Label
              htmlFor="participation-start"
              className="text-sm cursor-pointer"
            >
              참가신청 시작 시간 설정
            </Label>
          </div>

          {/* 참가신청 시작시간 에디터 */}
          {!isEditingParticipationStart ? (
            <div className="mb-3">
              <div
                className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-sm ${
                  participationStartEnabled
                    ? "bg-muted/50"
                    : "bg-muted/30 opacity-60"
                }`}
              >
                <span className="flex-1">
                  {participationStartDate
                    ? getFormattedParticipationStart()
                    : "날짜와 시간을 설정해주세요"}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditingParticipationStart(true)}
                  disabled={!participationStartEnabled}
                >
                  수정
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex gap-2 mb-2">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">시작 날짜 *</Label>
                  <Input
                    type="date"
                    value={participationStartDate}
                    onChange={(e) => setParticipationStartDate(e.target.value)}
                    disabled={!participationStartEnabled}
                    required
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">시간 *</Label>
                  <select
                    className={selectClassName}
                    value={participationStartHour}
                    onChange={(e) =>
                      setParticipationStartHour(parseInt(e.target.value))
                    }
                    disabled={!participationStartEnabled}
                    required
                  >
                    {Array.from({ length: 24 }, (_, i) => i).map((hour) => (
                      <option key={hour} value={hour}>
                        {String(hour).padStart(2, "0")}시
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">분 *</Label>
                  <select
                    className={selectClassName}
                    value={participationStartMinute}
                    onChange={(e) =>
                      setParticipationStartMinute(
                        parseInt(e.target.value) as 0 | 30
                      )
                    }
                    disabled={!participationStartEnabled}
                    required
                  >
                    <option value={0}>00분</option>
                    <option value={30}>30분</option>
                  </select>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="mb-3"
                onClick={() => {
                  if (participationStartDate) {
                    setIsEditingParticipationStart(false);
                  }
                }}
              >
                완료
              </Button>
            </>
          )}

          {/* 참가신청 즐겨찾기 */}
          {currentUserId && (
            <TemplateSection
              templateType="PARTICIPATION_START"
              currentUserId={currentUserId}
              title="참가신청 즐겨찾기"
              onTemplateSelect={handleParticipationTemplateSelect}
              onTemplateDeselect={handleParticipationTemplateDeselect}
              saveFormData={{
                participationStartPattern: participationStartEnabled
                  ? createParticipationPattern(
                      new Date(participationStartDate).getDate(),
                      participationStartHour,
                      participationStartMinute
                    )
                  : null,
              }}
            />
          )}

          {/* 예약자 */}
          <div className="mb-3 space-y-1.5">
            <Label className="text-xs text-muted-foreground">예약자</Label>
            {selectedReservedBy ? (
              <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/50 px-3">
                <span className="flex-1 text-sm">{selectedReservedBy.name}</span>
                <button
                  type="button"
                  onClick={handleClearReservedBy}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Input
                  placeholder="클럽원 이름 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                    }
                  }}
                />
                {filteredMembers.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full rounded-md border bg-background shadow-md max-h-[150px] overflow-y-auto">
                    {filteredMembers.map((member) => (
                      <div
                        key={member.id}
                        onClick={() => handleSelectReservedBy(member)}
                        className="cursor-pointer px-3 py-2 text-sm hover:bg-muted"
                      >
                        {member.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── 세부 설정 (기본값으로 두는 경우가 많아 접어둔다) ── */}
      <div className="border-t border-border my-4" />
      <button
        type="button"
        onClick={() => setShowDetails((v) => !v)}
        className="mb-3 flex w-full items-center justify-between py-1 text-xs font-semibold text-muted-foreground"
      >
        <span>세부 설정</span>
        <ChevronDown
          size={14}
          className={cn("transition-transform", showDetails && "rotate-180")}
        />
      </button>
      {showDetails && (
        <>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">기간</Label>
              <select
                className={selectClassName}
                value={selectedDuration}
                onChange={(e) => setSelectedDuration(parseInt(e.target.value))}
              >
                <option value={30}>30분</option>
                <option value={60}>1시간</option>
                <option value={90}>1시간 30분</option>
                <option value={120}>2시간</option>
                <option value={150}>2시간 30분</option>
                <option value={180}>3시간</option>
                <option value={240}>4시간</option>
                <option value={300}>5시간</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 mb-2">
            <div className="flex-1 min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">코트 수</Label>
              <Input
                type="number"
                value={formData.numberOfCourts || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    numberOfCourts: e.target.value
                      ? parseInt(e.target.value)
                      : undefined,
                  })
                }
                min="1"
                placeholder="자동"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">모임 타입</Label>
              <select
                className={selectClassName}
                value={formData.matchType || "NONE"}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData({
                    ...formData,
                    matchType: (value === "NONE" ? null : value) as MatchType,
                  });
                }}
              >
                <option value="NONE">선택안함</option>
                <option value="MEN_DOUBLES">남복</option>
                <option value="WOMEN_DOUBLES">여복</option>
                <option value="MIXED_DOUBLES">혼복</option>
                <option value="SINGLES">단식</option>
              </select>
            </div>
          </div>
        {/* 참가 비용 */}
        <div className="mb-3 space-y-1.5">
          <Label className="text-xs text-muted-foreground">참가 비용</Label>
          <Input
            type="number"
            value={formData.cost || ""}
            onChange={(e) =>
              setFormData({
                ...formData,
                cost: e.target.value ? parseInt(e.target.value) : undefined,
              })
            }
            placeholder="25000"
          />
        </div>

        {/* 설명 */}
        <div className="mb-3 space-y-1.5">
          <Label className="text-xs text-muted-foreground">설명</Label>
          <Textarea
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            placeholder="일정 설명"
            rows={3}
          />
        </div>
        </>
      )}

      {/* 하단 액션 버튼 */}
      <div className="flex gap-3 mt-6 pb-3">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={onCancel}
          disabled={loading}
        >
          취소
        </Button>
        <Button
          type="submit"
          className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white"
          disabled={loading}
        >
          {loading ? `${submitButtonText} 중...` : submitButtonText}
        </Button>
      </div>
    </form>
  );
};

export default ScheduleFormSection;
