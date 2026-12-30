export type TemplateType = 'SCHEDULE' | 'PARTICIPATION_START';

export interface ScheduleTemplate {
  id: number;
  userId: number;
  templateType: TemplateType;
  templateName: string;
  courtName?: string;
  maxCapacity?: number;
  cost?: number;
  courtAddress?: string;
  region?: string;
  matchType?: string | null;
  numberOfCourts?: number;
  participationStartPattern?: string | null;
  /** 모임 시작 시각 "21:00" */
  startTime?: string | null;
  /** 참가신청 규칙 "off" | "monthly:27:21" | "weekly:3:19" */
  participationRule?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleTemplateRequest {
  templateType: TemplateType;
  templateName: string;
  courtName?: string;
  maxCapacity?: number;
  cost?: number;
  courtAddress?: string;
  region?: string;
  matchType?: string | null;
  numberOfCourts?: number;
  participationStartPattern?: string | null;
  startTime?: string | null;
  participationRule?: string | null;
}

export interface UpdateScheduleTemplateRequest {
  templateName: string;
  courtName?: string;
  maxCapacity?: number;
  cost?: number;
  courtAddress?: string;
  region?: string;
  matchType?: string | null;
  numberOfCourts?: number;
  participationStartPattern?: string | null;
  startTime?: string | null;
  participationRule?: string | null;
}
