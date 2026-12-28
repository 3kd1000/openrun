import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { AppHeader } from "../../../components/common/AppHeader";
import { scheduleService } from "../../../services/scheduleService";
import type { CreateScheduleRequest } from "../../../types/schedule";
import { validateScheduleCreation } from "../../../utils/scheduleValidation";
import ScheduleFormSection, {
  type ScheduleFormData,
} from "../edit/ScheduleFormSection";
import { getOpenRunSession } from "../../../utils/openrunSession";
import { getOpenRunUiSettings, setOpenRunUiSettings } from "../../../utils/openrunUiSettings";
import ScheduleTypeWizard, { type WizardData } from "./ScheduleTypeWizard";

export default function ScheduleCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const session = getOpenRunSession();
  const currentUserId = session.userId ?? null;

  // URL query params에서 초기값 추출
  const clubIdParam = searchParams.get("clubId");
  const dateParam = searchParams.get("date");

  const [showWizard, setShowWizard] = useState(() => {
    return !getOpenRunUiSettings().scheduleWizardSeen;
  });

  // 위저드에서 받은 데이터
  const [wizardData, setWizardData] = useState<WizardData | null>(null);

  const currentClubId = clubIdParam && clubIdParam !== "null"
    ? parseInt(clubIdParam)
    : session.currentClubId
    ? parseInt(session.currentClubId)
    : 0;

  // initialData 생성: 위저드 데이터가 있으면 반영
  const buildInitialData = () => {
    if (wizardData) {
      return {
        clubId: currentClubId,
        scheduledAt: `${wizardData.selectedDate}T${wizardData.selectedTime}:00`,
        durationMinutes: wizardData.durationMinutes,
        courtName: wizardData.courtName,
        maxCapacity: wizardData.maxCapacity,
        numberOfCourts: wizardData.numberOfCourts,
        cost: wizardData.cost,
        description: wizardData.description,
        matchType: wizardData.matchType,
        reservedByUserId: undefined,
        participationStartAt: null,
      };
    }

    // 위저드 없이 진입한 경우 기본 데이터
    return {
      clubId: currentClubId,
      ...(dateParam ? { scheduledAt: `${dateParam}T06:00:00` } : {}),
      courtName: "",
      maxCapacity: 4,
      cost: undefined,
      description: "",
      reservedByUserId: undefined,
      participationStartAt: null,
    };
  };

  const handleGoBack = () => {
    navigate(-1);
  };

  const handleSubmit = async (data: ScheduleFormData) => {
    const validation = validateScheduleCreation(data.scheduledAt);
    if (!validation.isValid) {
      setError(validation.errorMessage || "일정 생성에 실패했습니다.");
      throw new Error(validation.errorMessage || "일정 생성에 실패했습니다.");
    }

    if (data.participationStartAt) {
      const scheduledDate = new Date(data.scheduledAt);
      const participationStartDate = new Date(data.participationStartAt);
      if (participationStartDate >= scheduledDate) {
        setError("참가신청 시작시간은 일정 시간보다 이전이어야 합니다.");
        throw new Error("참가신청 시작시간은 일정 시간보다 이전이어야 합니다.");
      }
    }

    setLoading(true);
    setError("");

    try {
      const requestData: CreateScheduleRequest = {
        clubId: data.clubId!,
        scheduledAt: data.scheduledAt,
        durationMinutes: data.durationMinutes,
        courtName: data.courtName,
        courtVenue: data.courtVenue,
        courtNo: data.courtNo,
        title: data.title,
        maxCapacity: data.maxCapacity,
        numberOfCourts: data.numberOfCourts || undefined,
        cost: data.cost,
        description: data.description,
        reservedByUserId: data.reservedByUserId,
        participationStartAt: data.participationStartAt,
        matchType: data.matchType,
      };

      await scheduleService.createSchedule(requestData);
      navigate(-1);
    } catch (err) {
      console.error("일정 생성 실패:", err);
      setError("일정 생성에 실패했습니다.");
      throw err;
    } finally {
      setLoading(false);
    }
  };

  if (showWizard) {
    return (
      <ScheduleTypeWizard
        defaultDate={dateParam || undefined}
        onComplete={(data, dontShowAgain) => {
          setWizardData(data);
          if (dontShowAgain) {
            setOpenRunUiSettings({ scheduleWizardSeen: true });
          }
          setShowWizard(false);
        }}
        onSkip={(dontShowAgain) => {
          if (dontShowAgain) {
            setOpenRunUiSettings({ scheduleWizardSeen: true });
          }
          setShowWizard(false);
        }}
        onBack={handleGoBack}
      />
    );
  }

  const initialData = buildInitialData();

  return (
    <div className="page-container">
      <AppHeader
        title="일정 등록"
        onBack={handleGoBack}
        rightElement={
          <button
            type="button"
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors cursor-pointer"
            onClick={() => {
              setWizardData(null);
              setShowWizard(true);
            }}
          >
            <BookOpen size={14} />
            가이드 보기
          </button>
        }
      />

      <ScheduleFormSection
        key={`club-${wizardData ? "wizard" : "default"}`}
        mode="create"
        currentUserId={currentUserId}
        initialData={initialData}
        onSubmit={handleSubmit}
        onCancel={handleGoBack}
        loading={loading}
        error={error}
        submitButtonText="생성"
        highlightTemplateSave={!!wizardData}
      />
    </div>
  );
}
