import React, { useState, useEffect } from "react";
import { NativeSelect } from "../../../components/openrun/native-select";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import {
  formatHourLabel,
  formatHourLabelShort,
} from "../../../utils/timeLabel";
import { X, ChevronDown } from "lucide-react";
import { clubService } from "../../../services/clubService";
import type { UserResponse } from "../../../services/userService";
import type { MatchType } from "../../../types/schedule";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "../../../lib/utils";
import CourtPicker, {
  type CourtStep,
} from "../../../components/openrun/court-picker";
import {
  Chip,
  ChipField,
  StepBlock,
  StepDoneButton,
  StepGroup,
} from "../../../components/openrun/step-block";
import ParticipationStartRule, {
  resolveRule,
} from "../../../components/openrun/participation-start-rule";
import SchedulePresets, {
  useSchedulePresets,
  type PresetPayload,
  type PresetSource,
} from "../../../components/openrun/schedule-presets";
import ScheduleReviewCard from "../../../components/openrun/schedule-review-card";

// native select에 Input(h-9)과 동일한 높이/스타일 적용

// 시간 옵션 생성 (정시만, 00시부터 23시까지)
/** "1,6" 처럼 이어붙인 코트 번호가 몇 개인지. 비어 있으면 코트 1면으로 본다. */
// 최대 정원 칩. 2명(단식 한 경기) ~ 16명(대진 생성기가 다루는 최대).
const CAPACITY_CHOICES = Array.from({ length: 15 }, (_, i) => i + 2);

const countCourts = (courtNo: string | null | undefined) => {
  const n = (courtNo ?? "").split(",").filter((x) => x.trim()).length;
  return n || 1;
};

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
}

export const ScheduleFormSection: React.FC<ScheduleFormSectionProps> = ({
  mode,
  isPublicSchedule = false,
  initialData,
  onSubmit,
  onCancel,
  loading,
  error,
  submitButtonText = mode === "create" ? "생성" : "저장",
}) => {
  // 초기 날짜 및 시간. 프리필이 있으면 쪼개서 쓰고, 없으면 비워 둔다.
  // 예전에는 "오늘 + 3시간" 을 자동으로 넣었는데, 그러면 화면을 열자마자
  // 끝난 단계로 잡혀 코트 단계가 열린다. 사람들이 1번 칸을 건너뛰고 엉뚱한
  // 날짜로 저장하는 일이 있어서, 프리필이 없으면 빈 칸으로 두고 1번부터
  // 고르게 한다.
  const defaultDate = initialData?.scheduledAt
    ? initialData.scheduledAt.split("T")[0]
    : "";
  const defaultTime = initialData?.scheduledAt
    ? initialData.scheduledAt.split("T")[1]?.substring(0, 5) || ""
    : "";

  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [selectedTime, setSelectedTime] = useState(defaultTime);
  const whenChosen = !!selectedDate && !!selectedTime;

  /** 지금 펼쳐진 단계. 한 번에 하나만 펼친다.
   *  날짜가 아직 안 들어 있으면 1번(언제) 부터 연다. 프리필이 있을 때만
   *  장소/번호로 건너뛴다. */
  const [activeStep, setActiveStep] = useState<"when" | CourtStep | null>(() => {
    if (!initialData?.scheduledAt) return "when";
    return initialData?.courtVenue ? "no" : "venue";
  });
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

  /**
   * 즐겨찾기를 폼에 푼다.
   *
   * 프리셋이 코트·정원·비용·시각·참가신청 규칙까지 다 채우므로, 불러온 뒤
   * 실제로 손댈 게 남는 건 날짜 하나다. 그래서 코트 단계가 아니라 1번(언제)
   * 단계를 연다. 예전에는 번호 단계가 열려서, 정작 바꿔야 할 날짜를 고치려면
   * 1번을 다시 눌러야 했다.
   */
  const applyPreset = (p: PresetPayload) => {
    setFormData((prev) => ({
      ...prev,
      courtVenue: p.courtVenue,
      courtNo: p.courtNo,
      title: p.title || prev.title,
      courtName: buildCourtName(p.courtVenue, p.courtNo, p.title || prev.title),
      maxCapacity: p.maxCapacity ?? prev.maxCapacity,
      cost: p.cost ?? prev.cost,
      matchType: (p.matchType as MatchType) ?? prev.matchType,
      numberOfCourts: p.numberOfCourts ?? prev.numberOfCourts,
    }));

    if (p.startTime) setSelectedTime(p.startTime);

    if (p.participationRule) {
      setSeededRule(p.participationRule);
      setParticipationRule(p.participationRule);
      // 규칙은 일정 날짜를 알아야 실제 일시가 된다. 날짜를 아직 안 바꿨다면
      // 지금 날짜 기준으로 계산해 두고, 날짜를 고치면 규칙이 다시 계산한다.
      setParticipationStartAt(resolveRule(selectedDate, p.participationRule));
      setRuleKey((k) => k + 1);
    }

    setActiveStep("when");
  };

  // 지역은 더 이상 화면에서 입력받지 않는다(공개일정 제거). 기존 값만 그대로 보존한다.
  const [regionDepth1] = useState(() => {
    const r = initialData?.region || "";
    return r.split(" ")[0] || "";
  });
  const [regionDepth2] = useState(() => {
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

  // 기간 칩에 없는 값(30·90·150·300분)을 쓰는 중이면 드롭다운을 펼친 채로 둔다.
  // 500 단위로 안 떨어지는 금액(4,750원 등)을 쓸 때만 입력칸을 연다.
  const [costManual, setCostManual] = useState(
    () => !!initialData?.cost && initialData.cost % 500 !== 0
  );

  const [durationManual, setDurationManual] = useState(
    () => ![120, 180, 240].includes(initialData?.durationMinutes ?? 120)
  );

  // 참가신청 시작 일시. 규칙 UI 가 계산해서 넣어주는 값 하나로 끝난다.
  // 예전에는 활성여부 / 편집중 / 날짜 / 시 / 분 다섯 개를 따로 들고 있었다.
  const [participationStartAt, setParticipationStartAt] = useState<string | null>(
    initialData?.participationStartAt ?? null
  );
  /** 지금 걸려 있는 참가신청 규칙. 즐겨찾기 저장이 이 값을 담는다. */
  const [participationRule, setParticipationRule] = useState<string | null>(null);
  /**
   * 즐겨찾기에서 규칙을 불러왔을 때 쓰는 씨앗.
   * ParticipationStartRule 은 mode/day/hour 를 useState 초기값으로만 정하므로
   * 바깥에서 값을 바꿔도 칩이 따라오지 않는다. key 를 바꿔 다시 태운다.
   */
  const [seededRule, setSeededRule] = useState<string | null>(null);
  const [ruleKey, setRuleKey] = useState(0);

  // 상단 칩줄과 하단 확인 카드가 같은 즐겨찾기 목록을 본다.
  const presetStore = useSchedulePresets();

  /** 즐겨찾기가 담는 값. 상단 칩줄과 하단 카드가 같은 것을 본다. */
  const presetSource: PresetSource = {
    courtVenue: formData.courtVenue,
    courtNo: formData.courtNo,
    title: formData.title ?? "",
    maxCapacity: formData.maxCapacity,
    cost: formData.cost,
    matchType: formData.matchType ?? null,
    numberOfCourts: formData.numberOfCourts,
    startTime: selectedTime,
    participationRule,
  };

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

    // 버튼을 막아 두지만, 엔터 키 등 다른 경로로도 들어올 수 있다.
    if (!whenChosen) {
      setActiveStep("when");
      return;
    }

    const scheduledAt = `${selectedDate}T${selectedTime}:00`;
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

  // 코트 수를 비워두면 대진 생성기가 쓰는 값. getGamesPerRound() 와 같은 식이다.
  // 칩에 없는 정원(18, 20, 30 …)이면 직접 입력으로 보여준다.
  // 코트 수에 따라 정원이 자동으로 바뀌다가 칩 범위를 벗어나는 경우
  // (코트 5개 → 20명)도 여기서 같이 걸린다. 그렇지 않으면 아무 칩도
  // 안 골라진 것처럼 보인다.
  const [capacityManualPicked, setCapacityManualPicked] = useState(false);
  const capacityManual =
    capacityManualPicked || !CAPACITY_CHOICES.includes(formData.maxCapacity);

  const autoCourts = Math.floor((formData.maxCapacity || 0) / 4) || 1;

  return (
    <form onSubmit={handleSubmit} className="pt-4">
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 즐겨찾기. 매번 코트·정원·비용을 다시 고르는 게 번거로워서, 자주 쓰는
          조합을 통째로 저장해 두고 한 번에 푼다. 수정 화면에서는 이미 값이
          채워져 있으므로 띄우지 않는다. */}
      {mode === "create" && (
        <SchedulePresets
          source={presetSource}
          onApply={applyPreset}
          store={presetStore}
        />
      )}

      {/* 1 → 3단계: 언제 / 어디서 / 몇 번.
          날짜가 먼저인 이유: 사람들이 말할 때 "12월 29일에 골드 3번" 순서로 말하고,
          캘린더에서 날짜 칸을 눌러 들어오면 날짜가 이미 채워진 채 시작한다.
          늘 값이 있는 단계라 접힌 상태로 시작해 바로 장소부터 고르게 된다. */}
      <StepGroup>
        <StepBlock
          index={1}
          label="언제 하나요?"
          active={activeStep === "when"}
          done={whenChosen}
          summary={
            selectedDate
              ? `${format(new Date(selectedDate + "T00:00:00"), "M월 d일 (E)", {
                  locale: ko,
                })} ${formatHourLabelShort(selectedTime)}`
              : undefined
          }
          onReopen={() => setActiveStep("when")}
        >
          <div className="mx-auto grid max-w-xs grid-cols-2 gap-2">
            <div className="min-w-0">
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
                    value={
                      selectedDate
                        ? format(new Date(selectedDate + "T00:00:00"), "M월 d일 (E)", {
                            locale: ko,
                          })
                        : ""
                    }
                    readOnly
                    tabIndex={-1}
                    className="pointer-events-none"
                    placeholder="날짜 선택"
                  />
                </div>
            </div>
            <div className="min-w-0">
                <NativeSelect
                  value={selectedTime}
                  onChange={(e) => setSelectedTime(e.target.value)}
                  required
                >
                  {/* 빈 값일 때는 브라우저가 첫 옵션(00시)을 보여주면서 실제 값은
                      "" 으로 두는 엇갈림이 생긴다. placeholder 옵션을 넣어
                      "아직 안 골랐음" 이 보이게 한다. */}
                  <option value="" disabled hidden>
                    시간 선택
                  </option>
                  {timeOptions.map((time) => (
                    <option key={time} value={time}>
                      {formatHourLabel(time)}
                    </option>
                  ))}
                </NativeSelect>
            </div>
          </div>

          <StepDoneButton
            onClick={() => setActiveStep(formData.courtVenue ? "no" : "venue")}
            disabled={!whenChosen}
            label="다음"
          />
        </StepBlock>

        {/* 코트: 장소 → 번호 2단계 선택.
            예전에는 코트명을 매번 타이핑해서 같은 코트가 여러 표기로 갈라졌다. */}
        <CourtPicker
          clubId={formData.clubId ?? null}
          startIndex={2}
          activeStep={activeStep === "when" ? null : activeStep}
          onActiveStepChange={setActiveStep}
          value={{ courtVenue: formData.courtVenue, courtNo: formData.courtNo }}
          onChange={(v) => {
            // 코트를 여러 개 고르면 정원도 그만큼 는다. 운영 데이터에서 코트 둘을
            // 따로 등록한 16묶음이 거의 전부 4+4 였다. 사용자가 손으로 바꾼 값은
            // 덮지 않는다 (= 지금 값이 코트 수에서 나온 값일 때만 다시 계산).
            const courts = countCourts(v.courtNo);
            const prevCourts = countCourts(formData.courtNo);
            const derived = formData.maxCapacity === prevCourts * 4;
            setFormData({
              ...formData,
              courtVenue: v.courtVenue,
              courtNo: v.courtNo,
              maxCapacity: derived ? courts * 4 : formData.maxCapacity,
              // courtName 은 서버가 다시 만들지만, 화면에서도 즉시 맞춰 보여준다.
              courtName: buildCourtName(v.courtVenue, v.courtNo, formData.title),
            });
          }}
        />
      </StepGroup>
      <div className="h-3" />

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

      {/* 최대 정원.
          2~16명을 칩으로 깔아둔다. 16은 대진 생성기가 다루는 최대 인원이고,
          2는 단식 한 경기다. 운영 데이터에서 4명 228건(72%) · 8명 63건(20%) 으로
          둘이 92%지만, 18·20·30 같은 값도 6건 있어서 직접 입력은 남겨둔다. */}
      <ChipField label="최대 정원 *" hint="대진 생성은 16명까지">
        {capacityManual ? (
          <div className="w-36">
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
              autoFocus
              required
            />
          </div>
        ) : (
          <>
            {CAPACITY_CHOICES.map((n) => (
              <Chip
                key={n}
                selected={formData.maxCapacity === n}
                onClick={() => setFormData({ ...formData, maxCapacity: n })}
              >
                {n}
              </Chip>
            ))}
            <Chip selected={false} onClick={() => setCapacityManualPicked(true)}>
              직접 입력
            </Chip>
          </>
        )}
      </ChipField>

      {/* ── 클럽 일정 설정 (클럽 전용) ── */}
      {!isPublicSchedule && (
        <>
          <div className="border-t border-border my-4" />
          <p className="text-xs font-semibold text-muted-foreground mb-3">클럽 일정 설정</p>

          {/* 참가신청 시작: 아웃룩 규칙처럼 주기 → 날짜 → 시각 */}
          <div className="mb-4">
            <ParticipationStartRule
              key={ruleKey}
              scheduledDate={selectedDate}
              value={participationStartAt}
              onChange={setParticipationStartAt}
              initialRule={seededRule}
              onRuleChange={setParticipationRule}
            />
          </div>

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
          {/* 기간: 운영 317건 중 120분이 302건(95.3%)이다. 나머지는 3·4시간.
              드롭다운 8칸을 뒤질 일이 아니라 칩 세 개면 끝난다. */}
          <ChipField label="기간">
            {[120, 180, 240].map((m) => (
              <Chip
                key={m}
                selected={selectedDuration === m && !durationManual}
                onClick={() => {
                  setSelectedDuration(m);
                  setDurationManual(false);
                }}
              >
                {m / 60}시간
              </Chip>
            ))}
            {durationManual ? (
              <div className="w-36">
                <NativeSelect
                  value={selectedDuration}
                  onChange={(e) => setSelectedDuration(parseInt(e.target.value))}
                >
                  {[30, 60, 90, 120, 150, 180, 240, 300].map((m) => (
                    <option key={m} value={m}>
                      {m < 60
                        ? `${m}분`
                        : m % 60 === 0
                          ? `${m / 60}시간`
                          : `${Math.floor(m / 60)}시간 ${m % 60}분`}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <Chip selected={false} onClick={() => setDurationManual(true)}>
                다른 시간
              </Chip>
            )}
          </ChipField>

          {/* 코트 수: 비워두면 서버와 대진 생성기 양쪽이 이미 인원÷4 로 계산한다.
              그 숫자를 보여줘야 "자동" 이 뭘 뜻하는지 알 수 있다. */}
          <ChipField label="코트 수">
            <Chip
              selected={!formData.numberOfCourts}
              onClick={() =>
                setFormData({ ...formData, numberOfCourts: undefined })
              }
            >
              자동 ({autoCourts}코트)
            </Chip>
            {[1, 2, 3, 4].map((n) => (
              <Chip
                key={n}
                selected={formData.numberOfCourts === n}
                onClick={() =>
                  setFormData({ ...formData, numberOfCourts: n })
                }
              >
                {n}
              </Chip>
            ))}
          </ChipField>

          {/* 모임 타입: 65% 가 미지정, 33% 가 남복이다. 전부 칩으로 꺼내도 다섯 개뿐. */}
          <ChipField label="모임 타입">
            {(
              [
                ["NONE", "안 정함"],
                ["MEN_DOUBLES", "남복"],
                ["WOMEN_DOUBLES", "여복"],
                ["MIXED_DOUBLES", "혼복"],
                ["SINGLES", "단식"],
              ] as const
            ).map(([v, label]) => (
              <Chip
                key={v}
                selected={(formData.matchType || "NONE") === v}
                onClick={() =>
                  setFormData({
                    ...formData,
                    matchType: (v === "NONE" ? null : v) as MatchType,
                  })
                }
              >
                {label}
              </Chip>
            ))}
          </ChipField>
        {/* 참가 비용: 은행앱 입금 화면처럼 누를 때마다 더해진다.
            금액은 숫자 키패드로 또박또박 치기 번거롭고 자릿수를 틀리기 쉽다.
            운영 91건 중 10,000원이 54건이고 나머지도 1,500 / 8,000 / 13,000 /
            15,000 처럼 500 단위라, 네 버튼 조합으로 거의 다 만들어진다.
            4,750원 같은 예외(7건)를 위해 직접 입력은 남겨둔다. */}
        <ChipField label="참가 비용">
          <div className="w-full">
            <div className="mb-2 flex items-baseline justify-center gap-1 rounded-2xl bg-accent/50 py-3">
              {formData.cost ? (
                <>
                  <span className="text-xl font-bold text-foreground">
                    {formData.cost.toLocaleString()}
                  </span>
                  <span className="text-sm font-bold text-accent-foreground">
                    원
                  </span>
                </>
              ) : (
                <span className="text-sm font-semibold text-muted-foreground">
                  참가비 없음
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {[500, 1000, 5000, 10000].map((amount) => (
                <Chip
                  key={amount}
                  selected={false}
                  onClick={() =>
                    setFormData({
                      ...formData,
                      cost: (formData.cost ?? 0) + amount,
                    })
                  }
                >
                  +{amount.toLocaleString()}
                </Chip>
              ))}
              <Chip
                selected={false}
                onClick={() => {
                  setFormData({ ...formData, cost: undefined });
                  setCostManual(false);
                }}
              >
                초기화
              </Chip>
              {!costManual && (
                <Chip selected={false} onClick={() => setCostManual(true)}>
                  직접 입력
                </Chip>
              )}
            </div>
            {costManual && (
              <Input
                autoFocus
                type="number"
                min="0"
                value={formData.cost ?? ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    cost: e.target.value ? parseInt(e.target.value) : undefined,
                  })
                }
                placeholder="예: 4750"
                className="mt-2 text-center"
              />
            )}
          </div>
        </ChipField>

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

      {/* 제출 직전 확인. 즐겨찾기 저장도 여기서 한다 — 참가신청 설정이 폼 맨
          아래라, 다 고른 뒤 다시 맨 위로 올라가 저장하는 게 어색했다. */}
      <ScheduleReviewCard
        source={presetSource}
        store={presetStore}
        scheduledDate={selectedDate}
        participationStartAt={participationStartAt}
        showParticipation={!isPublicSchedule}
      />

      {/* 하단 액션 버튼 */}
      {/* 날짜·시간이 비면 막는다. 1단계를 접으면 StepBlock 이 children 을
          렌더링하지 않아 input 자체가 DOM 에서 사라지고, required 가 붙어
          있어도 브라우저 검증이 돌지 않는다. 그대로 두면 scheduledAt 이
          "T:00" 으로 전송된다. */}
      {!whenChosen && (
        <p className="mt-4 text-center text-sm text-[var(--color-text-secondary)]">
          1번에서 날짜와 시간을 먼저 골라주세요.
        </p>
      )}
      <div className="flex gap-3 mt-4 pb-3">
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
          disabled={loading || !whenChosen}
        >
          {loading ? `${submitButtonText} 중...` : submitButtonText}
        </Button>
      </div>
    </form>
  );
};

export default ScheduleFormSection;
