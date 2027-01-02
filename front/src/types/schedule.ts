export type MatchType = 'NONE' | 'MEN_DOUBLES' | 'WOMEN_DOUBLES' | 'MIXED_DOUBLES' | 'SINGLES' | null;
export type ScheduleType = 'PUBLIC' | 'CLUB';

export interface Schedule {
  id: number;
  clubId: number | null;
  clubName?: string;
  scheduleType?: ScheduleType;
  /** 표시용 파생값. 서버가 장소 + (제목 ?? 번호) 로 만든다 */
  courtName: string;
  /** 코트 장소. 예: 골드 */
  courtVenue?: string;
  /** 코트 번호. A/B/C 같은 문자 번호도 있다 */
  courtNo?: string | null;
  /** 일정 제목. 비우면 표시명이 "장소 번호" 가 된다 */
  title?: string | null;
  courtAddress?: string;
  region?: string;
  scheduledAt: string; // ISO 8601 format
  durationMinutes?: number; // 소요시간(분), 기본값 120
  numberOfCourts?: number | null;
  maxCapacity: number;
  currentParticipants: number;
  cost?: number;
  description?: string;
  reservedByUserId?: number;
  reservedByUserName?: string;
  participationStartAt?: string | null; // ISO 8601 format
  drawType?: 'AA' | 'AB' | 'SEED' | 'MANUAL' | 'ARRIVAL' | null;
  matchType?: MatchType;
  isDrawValid?: boolean | null;
  drawCreatedAt?: string | null;
  /** 경기 결과가 하나라도 입력됐는지. 상세 조회에서만 채워진다 (목록은 undefined). */
  hasGameResults?: boolean | null;
  isScheduleAdmin?: boolean | null;   // 관리자 역할 (PIN, 모집설정)
  canManageSchedule?: boolean | null; // 편집/삭제/대진 권한 (생성자 OR 관리자)
  createdByUserId?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleRequest {
  clubId?: number | null;
  /** 구버전 호환용. 신규 등록은 courtVenue 를 보낸다 */
  courtName?: string;
  courtVenue?: string;
  courtNo?: string | null;
  title?: string | null;
  scheduledAt: string; // ISO 8601 format: "2025-12-25T14:00:00"
  durationMinutes?: number; // 소요시간(분), 기본값 120
  numberOfCourts?: number;
  maxCapacity: number;
  cost?: number;
  description?: string;
  reservedByUserId?: number;
  participationStartAt?: string | null; // ISO 8601 format: "2025-12-25T14:00:00"
  matchType?: MatchType;
  courtAddress?: string;
  region?: string;
}

export interface Participant {
  id: number;
  scheduleId: number;
  userId: number | null;
  userName: string; // 추가
  guestName?: string | null;
  isRegistered?: boolean;
  status: 'CONFIRMED' | 'WAITING' | 'CANCELLED' | 'PENDING' | 'REJECTED';
  position: number;
  joinedAt: string;
  asGuest: boolean;
  awardTypes?: string[];  // 수상 타입 목록 (ATTENDANCE, POINTS, BOOKING)
  /** 도착 순서(1~). 체크인 전이면 null. 신청 순서인 position 과 다른 값이다. */
  arrivalOrder?: number | null;
  /** 지각 여부. 참가 승점 1점이 여기 걸린다. */
  late?: boolean;
}

/**
 * 내 참가 정보 (ScheduleParticipant)
 */
export interface MyParticipationInfo {
  status: 'CONFIRMED' | 'WAITING' | 'PENDING' | 'REJECTED' | null;
  waitingNumber: number | null;  // WAITING일 때 대기 순번
  asGuest: boolean | null;       // 게스트로 참가했는지
}

/**
 * 내 외부 신청 정보 (ExternalRequest)
 */
export interface MyExternalRequestInfo {
  requestId: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  type: 'GUEST' | 'INTERCLUB';
  createdAt: string;
}

/**
 * 내 일정 응답 (개인일정 조회용)
 * - 일정 기본 정보 + 내 참가 정보 + 내 외부 신청 정보
 */
export interface MyScheduleResponse {
  schedule: Schedule;
  myParticipation: MyParticipationInfo | null;
  myExternalRequest: MyExternalRequestInfo | null;
}

export interface CreatePublicScheduleRequest {
  courtName: string;
  courtAddress?: string;
  region?: string;
  scheduledAt: string;
  maxCapacity: number;
  cost?: number;
  description?: string;
  matchType?: MatchType;
  durationMinutes?: number;
  numberOfCourts?: number;
}

export interface PublicScheduleResponse {
  id: number;
  courtName: string;
  courtAddress?: string;
  region?: string;
  scheduledAt: string;
  maxCapacity: number;
  currentParticipants: number;
  cost?: number;
  hostDisplayName: string;
  hostUserId: number;
  matchType?: MatchType;
  durationMinutes?: number;
}

/**
 * 일정 등록 화면의 장소/번호 칩 이력.
 * 서버가 최근 4개월 내 사용 빈도순으로 장소를 주고, 각 장소에서 실제로 쓴
 * 코트 번호를 함께 준다. courtNos 가 비면 번호 단계를 건너뛴다.
 */
export interface VenueSuggestion {
  venue: string;
  useCount: number;
  courtNos: string[];
}

export interface CourtSuggestionResponse {
  venues: VenueSuggestion[];
}
