import axiosInstance from './api/axiosInstance';
import type { Schedule, CreateScheduleRequest, CreatePublicScheduleRequest, PublicScheduleResponse, Participant, CourtSuggestionResponse } from '../types/schedule';

// 커서 기반 페이지네이션 응답 타입
export interface ScheduleCursorResponse {
  content: Schedule[];
  hasMore: boolean;
  nextCursor: string | null;  // ISO 8601 날짜 문자열
  // 같은 scheduledAt에 일정이 여러 건이면 시각만으로는 페이지 경계가 정해지지
  // 않는다(정기모임 일괄 등록 등). id를 2차 키로 함께 넘겨 경계를 확정한다.
  nextCursorId: number | null;
  size: number;
}

// 커서 조회 방향
export type CursorDirection = 'PAST' | 'FUTURE';

export const scheduleService = {
  /**
   * 일정 등록 화면의 장소/번호 칩 이력 조회.
   * 코트명을 매번 타이핑하지 않게 하려고 둔 것이다.
   */
  getCourtSuggestions: async (clubId: number): Promise<CourtSuggestionResponse> => {
    const response = await axiosInstance.get('/schedules/court-suggestions', {
      params: { clubId },
    });
    return response.data;
  },

  // 일정 생성
  createSchedule: async (data: CreateScheduleRequest): Promise<Schedule> => {
    const response = await axiosInstance.post('/schedules', data);
    return response.data;
  },

  // 모든 일정 조회 (clubId 없으면 전체 조회는 관리자만 가능)
  getAllSchedules: async (clubId?: number): Promise<Schedule[]> => {
    const response = await axiosInstance.get('/schedules', {
      params: { ...(clubId && { clubId }) }
    });
    return response.data;
  },

  // 특정 클럽의 일정 조회
  getSchedulesByClubId: async (clubId: number): Promise<Schedule[]> => {
    const response = await axiosInstance.get('/schedules', {
      params: { clubId }
    });
    return response.data;
  },

  // 특정 일정 조회
  getScheduleById: async (scheduleId: number): Promise<Schedule> => {
    const response = await axiosInstance.get(`/schedules/${scheduleId}`);
    return response.data;
  },

  // 향후 일정 조회
  getUpcomingSchedules: async (clubId: number): Promise<Schedule[]> => {
    const response = await axiosInstance.get('/schedules', {
      params: { clubId, upcoming: true }
    });
    return response.data;
  },

  // 날짜 범위로 조회
  getSchedulesByDateRange: async (
    clubId: number,
    start: string,
    end: string
  ): Promise<Schedule[]> => {
    const response = await axiosInstance.get('/schedules', {
      params: { clubId, start, end }
    });
    return response.data;
  },

  // 일정 수정
  updateSchedule: async (scheduleId: number, data: CreateScheduleRequest): Promise<Schedule> => {
    const response = await axiosInstance.put(`/schedules/${scheduleId}`, data);
    return response.data;
  },

  // 일정 삭제
  deleteSchedule: async (scheduleId: number): Promise<void> => {
    await axiosInstance.delete(`/schedules/${scheduleId}`);
  },

  // 내가 참여한 일정 ID 목록 조회
  getMyParticipations: async (): Promise<number[]> => {
    const response = await axiosInstance.get('/schedules/my-participations');
    return response.data;
  },

  // 대진표 삭제
  deleteDraw: async (scheduleId: number): Promise<void> => {
    await axiosInstance.delete(`/schedules/${scheduleId}/draw`);
  },

  // 일정 PIN 설정/해제 (운영진 이상)
  updateSchedulePinned: async (
    scheduleId: number,
    pinned: boolean
  ): Promise<Schedule> => {
    const response = await axiosInstance.patch(`/schedules/${scheduleId}/pinned`, { pinned });
    return response.data;
  },

  // 게스트 모집 설정 (운영진 이상)
  updateGuestRecruit: async (
    scheduleId: number,
    open: boolean,
    note?: string | null
  ): Promise<Schedule> => {
    const response = await axiosInstance.patch(`/schedules/${scheduleId}/guest-recruit`, { open, note: note ?? null });
    return response.data;
  },

  // 교류전 모집 설정 (운영진 이상)
  updateInterclubRecruit: async (
    scheduleId: number,
    open: boolean,
    note?: string | null
  ): Promise<Schedule> => {
    const response = await axiosInstance.patch(`/schedules/${scheduleId}/interclub-recruit`, { open, note: note ?? null });
    return response.data;
  },

  /**
   * 커서 기반 페이지네이션 일정 조회 (Infinite Scroll용)
   * @param clubId 클럽 ID
   * @param pivotDate 기준 날짜 (ISO 8601 형식)
   * @param direction PAST(과거 방향) | FUTURE(미래 방향)
   * @param size 조회할 개수 (기본 30, 최대 50)
   */
  getSchedulesByCursor: async (
    clubId: number,
    pivotDate: string,
    direction: CursorDirection = 'FUTURE',
    size: number = 30,
    /** 2페이지부터 넘기는 2차 커서. 첫 페이지는 생략하면 서버가 그 시각 전체를 포함한다. */
    cursorId?: number | null
  ): Promise<ScheduleCursorResponse> => {
    const response = await axiosInstance.get('/schedules/cursor', {
      params: { clubId, pivotDate, direction, size, ...(cursorId != null ? { cursorId } : {}) }
    });
    return response.data;
  },

  // 공개일정 생성
  createPublicSchedule: async (data: CreatePublicScheduleRequest): Promise<Schedule> => {
    const response = await axiosInstance.post('/schedules/public', data);
    return response.data;
  },

  // 공개일정 목록 조회
  getPublicSchedules: async (region?: string, matchType?: string, limit?: number): Promise<PublicScheduleResponse[]> => {
    const response = await axiosInstance.get('/schedules/public', {
      params: { region: region || undefined, matchType: matchType || undefined, limit: limit || undefined }
    });
    return response.data;
  },

  // 공개/클럽 일정 게스트 참가 신청 (PENDING 상태로 등록)
  requestJoinSchedule: async (scheduleId: number): Promise<Participant> => {
    const response = await axiosInstance.post(`/schedules/${scheduleId}/participants/request`, null);
    return response.data;
  },

  // PENDING 상태의 참가 신청 취소
  cancelParticipantRequest: async (scheduleId: number): Promise<void> => {
    await axiosInstance.delete(`/schedules/${scheduleId}/participants/request`);
  },

  // CONFIRMED/WAITING 상태의 참가 취소 (카운터 감소, 대기자 승격 포함)
  cancelParticipation: async (scheduleId: number): Promise<void> => {
    await axiosInstance.delete(`/schedules/${scheduleId}/participants`);
  },

  // 내 참가 신청 상태 조회 (없으면 null). 응답 형식: { "data": Participant | null }
  getMyParticipant: async (scheduleId: number): Promise<Participant | null> => {
    const response = await axiosInstance.get(`/schedules/${scheduleId}/participants/me`);
    return (response.data as { data: Participant | null })?.data ?? null;
  },
};
