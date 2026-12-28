/**
 * Feature Flags 설정
 *
 * 아직 공개하지 않을 기능이나, A/B 테스트, 점진적 롤아웃 등에 사용
 * 나중에 기능을 활성화하려면 해당 플래그를 true로 변경
 */

export const FEATURE_FLAGS = {
  /**
   * 교류전 기능
   * - 클럽탐색 페이지의 교류전 탭
   * - 외부요청 페이지의 INTERCLUB 필터/요청
   * - 일정 상세 모달의 교류전 모집 ON/OFF
   * - 운영정책 페이지의 교류전 모집 상태 설정
   *
   * 현재 클럽이 1개뿐이라 비활성화 상태
   * 클럽 수가 늘어나면 true로 변경
   */
  INTERCLUB_ENABLED: false,

  /**
   * 게스트 모집 기능
   * - 일정 상세의 게스트 모집 ON/OFF 버튼
   * - 모임 탐색 탭의 게스트 모집 목록
   *
   * 운영 일정 318건 중 게스트 모집을 켠 건이 0건이라 비활성화한다.
   * 클럽 내부 관리가 자리잡은 뒤 다시 연다.
   */
  GUEST_RECRUIT_ENABLED: false,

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
