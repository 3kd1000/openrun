import React from "react";
import { Flame, Trophy, CalendarCheck, type LucideIcon } from "lucide-react";
import { useAwardWinners } from "../../contexts/AwardWinnersContext";
import { awardService, type TierName } from "../../services/awardService";
import type { AwardType } from "../../types/club";

// 어워드 타입별 설정: 아이콘 + 라벨
const AWARD_CONFIG: Record<AwardType, { label: string; Icon: LucideIcon }> = {
  ATTENDANCE: { label: "참여왕", Icon: Flame },
  POINTS: { label: "승점왕", Icon: Trophy },
  BOOKING: { label: "예약왕", Icon: CalendarCheck },
};

/**
 * 티어별 테두리 색.
 *
 * 배경을 티어색으로 칠해봤더니 골드·플래티넘이 보기 싫었다. 글씨가 읽히려면
 * 배경을 어둡게 눌러야 해서 금색도 하늘색도 탁해졌기 때문이다.
 * 그래서 배경은 전부 같은 짙은 남회색으로 두고(흰 글씨 10.35:1), 티어는
 * 테두리로만 구분한다. 테두리는 글씨를 얹지 않으니 대비 제약이 없어
 * 진짜 금속색을 그대로 쓸 수 있다.
 *
 * 색약까지 고려해 최악 쌍 ΔE 16.0(protan) / 18.4(정상) 가 되도록 골랐다.
 * 처음 고른 실버 #CBD5E1 은 플래티넘과 ΔE 14.0 으로 붙어서 바꿨다.
 *
 * 색을 전혀 구분 못 해도 "3회" 가 적혀 있어 등급을 읽을 수 있다.
 * 색은 보조 수단이다.
 */
const CHIP_BG = "#334155";
const TIER_RING: Record<TierName, string | null> = {
  bronze: "#CD7F32",
  silver: "#E7E5E4",
  gold: "#FFD700",
  platinum: "#38BDF8",
  rainbow: null, // 그라데이션이라 box-shadow 로 안 된다. .tier-rainbow-ring 참고
};

/**
 * 한글 잉크를 칩 한가운데에 맞추는 보정값.
 *
 * 이 폰트는 ascent 0.850 + descent 0.255 = 1.105em 인데 line-height:1 이
 * 그걸 눌러서, 잉크가 줄 박스 안에서 위로 치우친다.
 * 예전 .icon-label-align 은 근거 없는 1px 을 썼고 11px 글씨에서 0.85px 만큼
 * 아래로 넘어갔다. 아래 값은 10배로 렌더해 실측한 것으로, 어긋남이 0.05px 이다.
 */
const INK_NUDGE_EM = 0.0136;

/* 칩은 px 가 아니라 em 이다. 11px 로 고정해두면 주변 글자 크기가 바뀌어도
 * 칩만 그대로 남아 따로 논다. 글꼴·패딩·모서리·아이콘을 전부 em 으로 두면
 * 어느 맥락에 놓이든 이름과 같은 비율을 유지한다. */

const TIER_LABEL: Record<TierName, string> = {
  bronze: "브론즈",
  silver: "실버",
  gold: "골드",
  platinum: "플래티넘",
  rainbow: "레인보우",
};

interface UserNameWithBadgeProps {
  userId: number | null;
  userName: string;
  className?: string;
  showBadge?: boolean;
  awardTypes?: AwardType[] | string[];
  showTier?: boolean;
  showPrimaryOnly?: boolean;
}

const UserNameWithBadge: React.FC<UserNameWithBadgeProps> = ({
  userId,
  userName,
  className = "",
  showBadge = true,
  awardTypes,
  showTier = true,
  showPrimaryOnly = false,
}) => {
  const { achievements, getWinnerAwardTypes, getCumulativeAwardTypes, getUserPrimaryBadge } =
    useAwardWinners();

  const getCount = (uid: number, type: AwardType): number =>
    achievements.get(uid)?.awardCounts[type] ?? 0;

  /**
   * 뱃지는 역대 한 번이라도 수상했으면 계속 노출(누적)한다.
   * 횟수를 "3회" 로 직접 적으므로, 색을 구분 못 해도 등급을 읽을 수 있다.
   * 직전 시즌 수상 타입에는 코너 점(dot)을 얹는다.
   */
  const renderBadge = (type: AwardType, count: number, isCurrent: boolean) => {
    const config = AWARD_CONFIG[type];
    if (!config) return null;
    const { label, Icon } = config;

    // 티어는 수상 횟수 그대로다. 1회=브론즈 … 5회+=레인보우.
    const tierName: TierName = awardService.getTierName(awardService.calculateTier(count));
    const ring = showTier ? TIER_RING[tierName] : null;
    const isRainbow = showTier && tierName === "rainbow";
    const style: React.CSSProperties = {
      background: CHIP_BG,
      color: "#FFFFFF",
      ...(ring ? { boxShadow: `inset 0 0 0 2px ${ring}` } : {}),
    };

    const title = [label, count > 0 ? `${count}회` : null, showTier ? `(${TIER_LABEL[tierName]})` : null, isCurrent ? "· 직전 시즌 수상" : null]
      .filter(Boolean)
      .join(" ");

    return (
      <span
        key={type}
        className={`relative inline-flex items-center gap-[.18em] px-[.55em] py-[.18em] rounded-[.36em] text-[0.95em] leading-none font-semibold whitespace-nowrap${
          isRainbow ? " tier-rainbow-ring" : ""
        }`}
        style={style}
        title={title}
      >
        <Icon size="1.05em" className="shrink-0" />
        <span style={{ transform: `translateY(${INK_NUDGE_EM}em)` }}>
          {label}
          {count > 0 && ` ${count}회`}
        </span>
        {isCurrent && (
          <span className="absolute -top-0.5 -right-0.5 flex w-1.5 h-1.5" aria-hidden="true">
            <span className="animate-ping absolute inline-flex w-full h-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-primary ring-1 ring-white" />
          </span>
        )}
      </span>
    );
  };

  // 게스트(userId=null)이면 뱃지 없이 이름만 표시
  if (userId == null) {
    return <span className={className}>{userName}</span>;
  }

  const currentAwardTypes = showBadge ? getWinnerAwardTypes(userId) : [];

  // 대표 뱃지만 표시 모드
  if (showPrimaryOnly && showBadge) {
    const primary = getUserPrimaryBadge(userId);
    return (
      <span className={`inline-flex items-center gap-1 flex-wrap ${className}`}>
        {primary &&
          renderBadge(
            primary.awardType,
            getCount(userId, primary.awardType),
            currentAwardTypes.includes(primary.awardType)
          )}
        <span>{userName}</span>
      </span>
    );
  }

  // 역대 수상 타입 전부(누적)
  const effectiveAwardTypes: AwardType[] =
    (awardTypes as AwardType[]) ?? (showBadge ? getCumulativeAwardTypes(userId) : []);

  return (
    <span className={`inline-flex items-center gap-1 flex-wrap ${className}`}>
      {effectiveAwardTypes.map((type) =>
        renderBadge(type, getCount(userId, type), currentAwardTypes.includes(type))
      )}
      <span>{userName}</span>
    </span>
  );
};

export default UserNameWithBadge;
