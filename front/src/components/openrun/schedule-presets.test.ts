import { describe, expect, it } from "vitest";
import { splitCourtName } from "./schedule-presets";

/**
 * 운영 DB 의 schedule_template.court_name 실제 값들로 검증한다.
 * 이 문자열들은 V91(장소/번호 분리) 이전에 저장된 것이라, 프리셋을 불러올 때
 * 새 폼의 장소/번호/제목 세 칸으로 풀어 줘야 한다.
 */
describe("splitCourtName", () => {
  it("손으로 집어 둔 조합은 장소와 제목으로 가른다", () => {
    expect(splitCourtName("펀펀 정기모임")).toEqual({
      courtVenue: "펀펀",
      courtNo: null,
      title: "정기모임",
    });
  });

  it("끝이 숫자면 코트 번호로 떼어낸다", () => {
    expect(splitCourtName("골드 3")).toEqual({
      courtVenue: "골드",
      courtNo: "3",
      title: "",
    });
  });

  it("끝이 알파벳이어도 코트 번호로 본다", () => {
    expect(splitCourtName("골드 c")).toEqual({
      courtVenue: "골드",
      courtNo: "C",
      title: "",
    });
  });

  it("뒤에 붙은 '테니스장' 은 떼어낸다", () => {
    expect(splitCourtName("신평레포츠공원 테니스장")).toEqual({
      courtVenue: "신평레포츠공원",
      courtNo: null,
      title: "",
    });
  });

  it("표기가 다른 같은 코트는 하나로 모은다", () => {
    expect(splitCourtName("골드CC").courtVenue).toBe("골드");
    expect(splitCourtName("공세동").courtVenue).toBe("공세");
  });

  it("가를 수 없는 이름은 통째로 장소에 둔다", () => {
    expect(splitCourtName("남4) 목요일 귀뚜라미")).toEqual({
      courtVenue: "남4) 목요일 귀뚜라미",
      courtNo: null,
      title: "",
    });
  });

  it("비어 있으면 빈 값을 돌려준다", () => {
    expect(splitCourtName(null)).toEqual({
      courtVenue: "",
      courtNo: null,
      title: "",
    });
  });
});
