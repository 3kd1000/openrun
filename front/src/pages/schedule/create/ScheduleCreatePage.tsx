import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppHeader } from "../../../components/common/AppHeader";
import { scheduleService } from "../../../services/scheduleService";
import type { CreateScheduleRequest } from "../../../types/schedule";
import { validateScheduleCreation } from "../../../utils/scheduleValidation";
import ScheduleFormSection, {
  type ScheduleFormData,
} from "../edit/ScheduleFormSection";
import { getOpenRunSession } from "../../../utils/openrunSession";

export default function ScheduleCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const session = getOpenRunSession();

  // URL query params에서 초기값 추출
  const clubIdParam = searchParams.get("clubId");
  const dateParam = searchParams.get("date");

  const currentClubId = clubIdParam && clubIdParam !== "null"
    ? parseInt(clubIdParam)
    : session.currentClubId
    ? parseInt(session.currentClubId)
    : 0;

  const buildInitialData = () => {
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

  const initialData = buildInitialData();

  return (
    <div className="page-container">
      <AppHeader
        title="일정 등록"
        onBack={handleGoBack}
      />

      <ScheduleFormSection
        mode="create"
        initialData={initialData}
        onSubmit={handleSubmit}
        onCancel={handleGoBack}
        loading={loading}
        error={error}
        submitButtonText="생성"
      />
    </div>
  );
}
