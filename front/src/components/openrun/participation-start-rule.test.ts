import { describe, expect, it } from "vitest";
import {
  decodeRule,
  describeRule,
  resolveRule,
} from "./participation-start-rule";

/**
 * 즐겨찾기는 "계산된 참가신청 일시" 가 아니라 "규칙" 을 저장한다.
 * 일시는 일정 날짜에 따라 매번 달라지기 때문이다.
 */
describe("참가신청 규칙", () => {
  it("매월 규칙을 되읽는다", () => {
    expect(decodeRule("monthly:27:21")).toEqual({
      mode: "monthly",
      day: 27,
      weekday: 0,
      hour: 21,
    });
  });

  it("말일 규칙을 되읽는다", () => {
    expect(decodeRule("monthly:last:21")?.day).toBe("last");
  });

  it("매주 규칙을 되읽는다", () => {
    expect(decodeRule("weekly:4:19")).toEqual({
      mode: "weekly",
      day: 27,
      weekday: 4,
      hour: 19,
    });
  });

  it("망가진 규칙은 버린다", () => {
    expect(decodeRule("monthly:99:21")).toBeNull();
    expect(decodeRule("monthly:27:25")).toBeNull();
    expect(decodeRule("weekly:9:21")).toBeNull();
    expect(decodeRule("아무거나")).toBeNull();
    expect(decodeRule(null)).toBeNull();
  });

  /**
   * 핵심 사례: 1월 모임 일정을 12월에 미리 등록하고, 참가신청은 12월 27일
   * 21시에 연다. 규칙은 "일정이 있는 달의 전달 27일" 이다.
   */
  it("1월 일정이면 전달인 12월 27일 21시로 푼다", () => {
    expect(resolveRule("2027-01-15", "monthly:27:21")).toBe(
      "2026-12-27T21:00:00"
    );
  });

  it("3월 일정의 말일 규칙은 2월 28일이 된다 (평년)", () => {
    expect(resolveRule("2027-03-10", "monthly:last:21")).toBe(
      "2027-02-28T21:00:00"
    );
  });

  it("전달에 없는 날짜는 그 달 말일로 당긴다", () => {
    // 3월 31일 일정 + 매월 31일 → 2월에는 31일이 없다
    expect(resolveRule("2027-03-31", "monthly:31:21")).toBe(
      "2027-02-28T21:00:00"
    );
  });

  it("바로 열기는 일시가 없다", () => {
    expect(resolveRule("2027-01-15", "off")).toBeNull();
  });

  it("날짜가 없으면 계산하지 않는다", () => {
    expect(resolveRule("", "monthly:27:21")).toBeNull();
  });

  it("사람이 읽는 한 줄로 바꾼다", () => {
    expect(describeRule("monthly:27:21")).toBe("전달 27일 오후 9시");
    expect(describeRule("monthly:last:21")).toBe("전달 말일 오후 9시");
    expect(describeRule("off")).toBe("바로 열기");
    expect(describeRule(null)).toBeNull();
  });
});
