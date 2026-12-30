import React from "react";
import { useAwardWinners } from "../../contexts/AwardWinnersContext";
import type { AwardType } from "../../types/club";
import AwardBadgeIcon, { AWARD_LABEL, AwardBadgeStrut } from "./AwardBadgeIcon";

/**
 * 이름 + 어워드 뱃지.
 *
 * 레이아웃 규칙 (복식 경기기록 행에서 이름이 잘리던 문제의 재발 방지)
 * 1. 뱃지는 이름 "뒤"에 둔다. 넘칠 때 잘려야 하는 쪽은 이름이 아니라 뱃지다.
 * 2. 라벨 텍스트는 쓰지 않는다. 아이콘만.
 * 3. 바깥을 flex로 감싸지 않는다. vertical-align이 먹어야 글자 잉크에 맞는다.
 * 4. 기본은 대표 뱃지 하나만. 한 사람이 3종을 다 받아도 줄이 안 무너진다.
 *    전부 보여줄 자리가 확실한 화면에서만 showAllBadges를 켠다.
 */

interface UserNameWithBadgeProps {
  userId: number | null;
  userName: string;
  className?: string;
  showBadge?: boolean;
  /** 지정하면 이 타입들만 그린다(누적 조회를 건너뜀). */
  awardTypes?: AwardType[] | string[];
  /** 누적 수상 타입을 전부 노출. 좁은 줄에서는 켜지 말 것. */
  showAllBadges?: boolean;
}

const UserNameWithBadge: React.FC<UserNameWithBadgeProps> = ({
  userId,
  userName,
  className = "",
  showBadge = true,
  awardTypes,
  showAllBadges = false,
}) => {
  const { getCumulativeAwardTypes, getUserPrimaryBadge, getUserAwardCount } =
    useAwardWinners();

  // 게스트(userId=null)는 뱃지 없이 이름만
  if (userId == null || !showBadge) {
    return <span className={className}>{userName}</span>;
  }

  let types: AwardType[];
  if (awardTypes) {
    types = awardTypes as AwardType[];
  } else if (showAllBadges) {
    types = getCumulativeAwardTypes(userId);
  } else {
    const primary = getUserPrimaryBadge(userId);
    types = primary ? [primary.awardType] : [];
  }

  // 뱃지가 없어도 줄 높이는 같아야 목록 행이 들쭉날쭉해지지 않는다.
  if (types.length === 0) {
    return (
      <span className={className}>
        {userName}
        <AwardBadgeStrut />
      </span>
    );
  }

  return (
    <span className={className}>
      {userName}
      {types.map((type) => {
        const count = getUserAwardCount(userId, type);
        return (
          <AwardBadgeIcon
            key={type}
            type={type}
            className="ml-0.5"
            title={count > 1 ? `${AWARD_LABEL[type]} ${count}회` : AWARD_LABEL[type]}
          />
        );
      })}
    </span>
  );
};

export default UserNameWithBadge;
