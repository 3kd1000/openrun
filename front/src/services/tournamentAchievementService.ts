import axiosInstance from "./api/axiosInstance";

/**
 * 외부 대회 입상 기록.
 *
 * 어워드(참여왕·승점왕·예약왕)와 별개다 — 그쪽은 시즌마다 클럽원끼리 경쟁해
 * 한 명이 1위를 먹는 구조고, 입상은 외부 대회에서 일어난 1회성 사건이라
 * 서버 테이블부터 다르다. 부여·삭제는 운영진만 할 수 있다.
 */
export interface TournamentAchievement {
  id: number;
  userId: number;
  userName: string;
  note: string;
  achievedOn: string; // YYYY-MM-DD
  createdBy: number | null;
  createdByName: string | null;
}

export interface GrantTournamentAchievementRequest {
  userId: number;
  note: string;
  achievedOn: string;
}

const base = (clubId: number) => `/clubs/${clubId}/tournament-achievements`;

export const tournamentAchievementService = {
  list: async (clubId: number): Promise<TournamentAchievement[]> => {
    const { data } = await axiosInstance.get(base(clubId));
    return data;
  },

  listForUser: async (clubId: number, userId: number): Promise<TournamentAchievement[]> => {
    const { data } = await axiosInstance.get(`${base(clubId)}/users/${userId}`);
    return data;
  },

  grant: async (
    clubId: number,
    body: GrantTournamentAchievementRequest
  ): Promise<TournamentAchievement> => {
    const { data } = await axiosInstance.post(base(clubId), body);
    return data;
  },

  revoke: async (clubId: number, achievementId: number): Promise<void> => {
    await axiosInstance.delete(`${base(clubId)}/${achievementId}`);
  },
};
