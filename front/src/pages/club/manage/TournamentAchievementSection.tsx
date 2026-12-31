import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Medal, Trash2 } from "lucide-react";
import { clubService } from "../../../services/clubService";
import type { UserResponse } from "../../../services/userService";
import {
  tournamentAchievementService,
  type TournamentAchievement,
} from "../../../services/tournamentAchievementService";
import { useToast } from "../../../contexts/ToastContext";
import { useAwardWinners } from "../../../contexts/AwardWinnersContext";

/**
 * 외부 대회 입상 기록 관리 (운영진 전용).
 *
 * 증빙(입상 사진 등)은 앱 밖에서 받고, 운영진이 확인한 뒤 여기에 한 줄 남긴다.
 * 부여한 만큼 뱃지 횟수가 올라간다. 본인 입력이 아닌 이유는 서버의
 * V96 마이그레이션 주석 참고.
 */
const TournamentAchievementSection: React.FC<{ clubId: number }> = ({ clubId }) => {
  const { showToast } = useToast();
  const { refetch: refetchAwards } = useAwardWinners();

  const [members, setMembers] = useState<UserResponse[]>([]);
  const [rows, setRows] = useState<TournamentAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [userId, setUserId] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [achievedOn, setAchievedOn] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, r] = await Promise.all([
        clubService.getClubMembers(clubId),
        tournamentAchievementService.list(clubId),
      ]);
      setMembers(m);
      setRows(r);
    } catch {
      showToast("입상 기록을 불러오지 못했습니다.", "error");
    } finally {
      setLoading(false);
    }
  }, [clubId, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  // 사람별로 묶어서 "N회" 가 한눈에 보이게 한다.
  const grouped = useMemo(() => {
    const map = new Map<number, { name: string; items: TournamentAchievement[] }>();
    for (const r of rows) {
      if (!map.has(r.userId)) map.set(r.userId, { name: r.userName, items: [] });
      map.get(r.userId)!.items.push(r);
    }
    return [...map.entries()].sort((a, b) => b[1].items.length - a[1].items.length);
  }, [rows]);

  const canSubmit = userId !== "" && note.trim().length > 0 && achievedOn && !saving;

  const handleGrant = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await tournamentAchievementService.grant(clubId, {
        userId: Number(userId),
        note: note.trim(),
        achievedOn,
      });
      setNote("");
      setUserId("");
      await load();
      await refetchAwards(); // 뱃지 횟수를 바로 반영한다
      showToast("입상 기록을 추가했습니다.", "success");
    } catch {
      showToast("추가하지 못했습니다. 운영진만 가능합니다.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (id: number, name: string) => {
    if (!window.confirm(`${name} 님의 이 입상 기록을 삭제할까요?`)) return;
    try {
      await tournamentAchievementService.revoke(clubId, id);
      await load();
      await refetchAwards();
      showToast("삭제했습니다.", "success");
    } catch {
      showToast("삭제하지 못했습니다.", "error");
    }
  };

  return (
    <>
      <div className="flex items-center justify-center gap-1 text-xs text-gray-400 mb-3">
        외부 대회 입상을 확인하고 기록으로 남깁니다. 횟수만큼 뱃지가 올라갑니다.
      </div>

      {/* 추가 폼 */}
      <div className="bg-white border border-border rounded-xl p-4 mb-3">
        <div className="flex items-center gap-1.5 mb-3">
          <Medal size={16} className="text-primary" />
          <span className="text-sm font-semibold text-gray-900">입상 기록 추가</span>
        </div>

        <div className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">클럽원</span>
            <select
              className="h-10 rounded-lg border border-border px-2 text-sm bg-white"
              value={userId}
              onChange={(e) => setUserId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">선택하세요</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">입상 내용</span>
            <input
              className="h-10 rounded-lg border border-border px-2 text-sm"
              placeholder="예: 2026 용인시장배 동배부 3위"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">입상일</span>
            <input
              type="date"
              className="h-10 rounded-lg border border-border px-2 text-sm"
              value={achievedOn}
              onChange={(e) => setAchievedOn(e.target.value)}
            />
          </label>

          <button
            className="h-10 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-40"
            disabled={!canSubmit}
            onClick={handleGrant}
          >
            {saving ? "추가 중…" : "추가"}
          </button>
        </div>
      </div>

      {/* 목록 */}
      {loading ? (
        <div className="text-center text-sm text-gray-400 py-8">불러오는 중…</div>
      ) : grouped.length === 0 ? (
        <div className="text-center text-sm text-gray-400 py-8">
          아직 등록된 입상 기록이 없습니다.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {grouped.map(([uid, { name, items }]) => (
            <div key={uid} className="bg-white border border-border rounded-xl p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <span className="text-sm font-semibold text-gray-900">{name}</span>
                <span className="text-xs font-semibold text-primary">입상 {items.length}회</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {items.map((it) => (
                  <li key={it.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm text-gray-800 break-words">{it.note}</div>
                      <div className="text-xs text-gray-400">
                        {it.achievedOn}
                        {it.createdByName ? ` · ${it.createdByName} 등록` : ""}
                      </div>
                    </div>
                    <button
                      className="shrink-0 p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                      onClick={() => handleRevoke(it.id, name)}
                      aria-label="삭제"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default TournamentAchievementSection;
