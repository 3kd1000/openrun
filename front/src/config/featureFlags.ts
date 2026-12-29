/**
 * Feature Flags 설정
 *
 * 아직 공개하지 않을 기능이나, A/B 테스트, 점진적 롤아웃 등에 사용
 * 나중에 기능을 활성화하려면 해당 플래그를 true로 변경
 */

export const FEATURE_FLAGS = {
  /**
   * 공개일정 기능
   * - 일정 등록의 공개/클럽 선택
   * - 모임 탐색 탭의 공개일정 목록
   *
   * 운영 일정 318건 중 공개일정이 3건(0.9%)이다. 불특정 다수가 모이는 그림을
   * 기대했지만 실제로는 클럽 내부 관리 용도로만 쓰였다.
   * 클럽 단위 사용이 자리잡은 뒤 순차적으로 다시 연다.
   */
  PUBLIC_SCHEDULE_ENABLED: false,
} as const;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

/**
 * Feature Flag 확인 헬퍼 함수
 */
export const isFeatureEnabled = (flag: FeatureFlag): boolean => {
  return FEATURE_FLAGS[flag];
};
