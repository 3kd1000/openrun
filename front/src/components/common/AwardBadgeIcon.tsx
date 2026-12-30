import React from "react";
import type { AwardType } from "../../types/club";

/**
 * 어워드 뱃지 아이콘.
 *
 * 경기기록 리스트처럼 좁은 줄에서는 글자 옆에 인라인으로 붙고(1.08em),
 * 프로필/어워드 탭에서는 큰 사이즈 + 수상 횟수 숫자로 쓴다.
 *
 * 설계 메모
 * - 리스트 한 줄에 이름 2개 + 뱃지 2개가 들어가야 하므로 라벨 텍스트는 쓰지 않는다.
 *   ("참여왕" 같은 라벨은 폭을 63px 먹어서 복식 상대 이름을 통째로 밀어냈었다.)
 * - 색 3종은 색각이상 검증을 통과한 조합이다.
 *   최악 쌍 ΔE 14.3(deutan) / 16.6(normal), 앱 초록(#0B976D)과도 ΔE 8.3 이상.
 * - 글리프는 24×24 viewBox 정중앙(12,12) 기준으로 그린다.
 *   중심이 어긋나면 종류별로 높이가 달라 보여서 한 줄에 섞였을 때 들쭉날쭉해진다.
 */

export const AWARD_COLOR: Record<AwardType, string> = {
  ATTENDANCE: "#C92A2A", // 참여왕 — 사람 여럿(다다익선)
  POINTS: "#E67700", // 승점왕 — 월계관 + 테니스공
  BOOKING: "#1971C2", // 예약왕 — 달력 + 시계
};

export const AWARD_LABEL: Record<AwardType, string> = {
  ATTENDANCE: "참여왕",
  POINTS: "승점왕",
  BOOKING: "예약왕",
};

/**
 * 인라인 뱃지 치수.
 *
 * 나눔스퀘어라운드에서 한글 잉크는 baseline 위 0.776em ~ 아래 0.139em
 * (R/B 두 굵기 모두 거의 동일, 폰트 파일에서 직접 측정).
 * 잉크 박스 중앙은 baseline 위 0.3185em이고, 뱃지를 그 중앙에 맞추면
 * 크기를 키워도 위아래 넘침이 같아서 균형이 유지된다.
 *
 * flex의 align-items:center를 쓰면 잉크가 아니라 "줄 박스" 기준이 되어
 * 위아래가 짝짝이로 보인다. 그래서 inline-block + vertical-align을 쓴다.
 */
/* NanumSquareRound 실측 한글 잉크 상·하단 (em, baseline 기준).
 * 실제 플레이어 이름 22자의 중앙값. R/B 두 굵기의 평균. */
const INK_TOP_EM = 0.776;
const INK_BOTTOM_EM = -0.139;
const INK_HEIGHT_EM = INK_TOP_EM - INK_BOTTOM_EM; // 0.915
const INK_CENTER_EM = (INK_TOP_EM + INK_BOTTOM_EM) / 2; // 0.3185

/* 색 사각형은 24 viewBox 안에서 19.2만 차지한다(사방 2.4 여백).
 * 따라서 "보이는 사각형"을 잉크 높이에 맞추려면 SVG 박스를 그만큼 키워야 한다.
 * 이 보정을 빼먹으면 뱃지가 글자보다 눈에 띄게 작아 보인다. */
const SQUARE_RATIO = 19.2 / 24; // 0.8

/* 잉크 높이에 딱 맞추면(1.0) 글자 옆에서 작아 보여서 조금 키운다.
 * 이 값만 바꾸면 세 뱃지와 모든 호출부가 같이 따라간다. */
const BADGE_SCALE = 1.2;
const INLINE_EM = (INK_HEIGHT_EM * BADGE_SCALE) / SQUARE_RATIO; // 1.3725em → 보이는 높이 1.098em

/* 사각형이 viewBox 정중앙이므로 SVG 박스 중앙 = 사각형 중앙. */
const INLINE_VERTICAL_ALIGN = INK_CENTER_EM - INLINE_EM / 2; // -0.368em

/**
 * 폭 0짜리 버팀목.
 *
 * 뱃지는 글자 잉크보다 커서 줄 박스를 밀어 올린다. 그래서 뱃지가 있는 줄만
 * 높아지고 없는 줄은 낮아져, 목록에서 행 높이가 들쭉날쭉해진다.
 * 뱃지가 없을 때도 이걸 끼워 같은 줄 높이를 깔아준다. 폭이 0이라 글자 폭에는
 * 영향이 없다.
 */
export const AwardBadgeStrut: React.FC = () => (
  <span
    aria-hidden="true"
    style={{
      display: "inline-block",
      width: 0,
      height: `${INLINE_EM}em`,
      verticalAlign: `${INLINE_VERTICAL_ALIGN}em`,
    }}
  />
);

type GlyphProps = { color: string };

/** 참여왕 — 앞 사람 하나 + 뒤 사람 둘. 많이 나왔다는 뜻. */
const AttendanceGlyph: React.FC<GlyphProps> = ({ color }) => (
  <>
    <circle cx="7.3" cy="9.5" r="2.1" fill="#fff" />
    <circle cx="16.7" cy="9.5" r="2.1" fill="#fff" />
    <path d="M3.3 16.4c0-2.3 1.8-3.8 4-3.8s4 1.5 4 3.8z" fill="#fff" />
    <path d="M12.7 16.4c0-2.3 1.8-3.8 4-3.8s4 1.5 4 3.8z" fill="#fff" />
    {/* 앞사람은 바탕색 외곽선으로 뒷사람과 떼어낸다 */}
    <circle cx="12" cy="8.6" r="2.9" fill="#fff" stroke={color} strokeWidth="1.4" />
    <path
      d="M6.6 18.7c0-3 2.4-5 5.4-5s5.4 2 5.4 5z"
      fill="#fff"
      stroke={color}
      strokeWidth="1.4"
    />
  </>
);

/**
 * 승점왕 — 월계관 + 비운 테니스공.
 * 잎은 가지 접선에서 바깥 60°로 눕히고 위로 갈수록 작아진다.
 * 솔기는 반지름의 0.50 지점까지만 부풀려 테두리와 떨어뜨렸다.
 */
const PointsGlyph: React.FC<GlyphProps> = () => (
  <>
    <g fill="#fff">
      <ellipse cx="10.23" cy="19.28" rx="1.60" ry="0.72" transform="rotate(164.0 10.23 19.28)" />
      <ellipse cx="13.77" cy="19.28" rx="1.60" ry="0.72" transform="rotate(16.0 13.77 19.28)" />
      <ellipse cx="7.39" cy="17.86" rx="1.50" ry="0.68" transform="rotate(189.2 7.39 17.86)" />
      <ellipse cx="16.61" cy="17.86" rx="1.50" ry="0.68" transform="rotate(-9.2 16.61 17.86)" />
      <ellipse cx="5.42" cy="15.35" rx="1.41" ry="0.63" transform="rotate(214.4 5.42 15.35)" />
      <ellipse cx="18.58" cy="15.35" rx="1.41" ry="0.63" transform="rotate(-34.4 18.58 15.35)" />
      <ellipse cx="4.70" cy="12.25" rx="1.31" ry="0.59" transform="rotate(239.6 4.70 12.25)" />
      <ellipse cx="19.30" cy="12.25" rx="1.31" ry="0.59" transform="rotate(-59.6 19.30 12.25)" />
      <ellipse cx="5.37" cy="9.14" rx="1.22" ry="0.55" transform="rotate(264.8 5.37 9.14)" />
      <ellipse cx="18.63" cy="9.14" rx="1.22" ry="0.55" transform="rotate(-84.8 18.63 9.14)" />
      <ellipse cx="7.31" cy="6.61" rx="1.12" ry="0.50" transform="rotate(290.0 7.31 6.61)" />
      <ellipse cx="16.69" cy="6.61" rx="1.12" ry="0.50" transform="rotate(-110.0 16.69 6.61)" />
    </g>
    <circle cx="12" cy="12.2" r="4.95" fill="none" stroke="#fff" strokeWidth="1.15" />
    <path
      d="M10.02 7.66Q9.03 12.2 10.02 16.74M13.98 7.66Q14.97 12.2 13.98 16.74"
      fill="none"
      stroke="#fff"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
  </>
);

/**
 * 예약왕 — 달력 + 시계.
 * 좌우대칭이라야 다른 두 개와 같이 놓았을 때 어색하지 않다.
 * 시계는 달력 본문 하단(y=18.6)에 0.22만 걸치게 올려두었다.
 */
const BookingGlyph: React.FC<GlyphProps> = ({ color }) => (
  <>
    <path
      d="M8.6 4.3v2.6M15.4 4.3v2.6"
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect x="4.8" y="6" width="14.4" height="12.6" rx="2.6" fill="#fff" />
    <rect x="4.8" y="6" width="14.4" height="3.1" fill={color} />
    <circle cx="12" cy="14.3" r="4" fill="#fff" stroke={color} strokeWidth="1.05" />
    <path
      d="M12 12v2.3l1.6.95"
      fill="none"
      stroke={color}
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </>
);

const GLYPH: Record<AwardType, React.FC<GlyphProps>> = {
  ATTENDANCE: AttendanceGlyph,
  POINTS: PointsGlyph,
  BOOKING: BookingGlyph,
};

interface AwardBadgeIconProps {
  type: AwardType;
  /** 픽셀 크기. 생략하면 글자 크기를 따라가는 인라인 모드(1.08em). */
  size?: number;
  /** 수상 횟수. 2 이상이고 size가 32 이상일 때만 숫자 뱃지를 붙인다. */
  count?: number;
  title?: string;
  className?: string;
}

const AwardBadgeIcon: React.FC<AwardBadgeIconProps> = ({
  type,
  size,
  count,
  title,
  className = "",
}) => {
  const color = AWARD_COLOR[type];
  const Glyph = GLYPH[type];
  const inline = size === undefined;

  // 작은 크기에서는 숫자가 글리프를 덮기만 하고 읽히지 않는다.
  const showCount = !inline && size >= 32 && (count ?? 0) >= 2;

  const svg = (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={title ?? AWARD_LABEL[type]}
      className={inline ? className : "block"}
      style={
        inline
          ? {
              display: "inline-block",
              width: `${INLINE_EM}em`,
              height: `${INLINE_EM}em`,
              verticalAlign: `${INLINE_VERTICAL_ALIGN}em`,
              borderRadius: "0.26em",
              flex: "none",
            }
          : {
              width: size,
              height: size,
              borderRadius: Math.round(size * 0.29),
            }
      }
    >
      {title ? <title>{title}</title> : null}
      <rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill={color} />
      <Glyph color={color} />
    </svg>
  );

  if (!showCount) return svg;

  return (
    <span className={`relative inline-block ${className}`}>
      {svg}
      <span
        className="absolute -right-1.5 -bottom-1.5 flex items-center justify-center rounded-full bg-white px-1 text-[12px] font-extrabold leading-none text-foreground"
        style={{ minWidth: 22, height: 22, border: `2px solid ${color}` }}
      >
        {count}
      </span>
    </span>
  );
};

export default AwardBadgeIcon;
