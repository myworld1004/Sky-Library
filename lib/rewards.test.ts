import { describe, expect, it } from "vitest";
import { balanceOf, bookKey, newThresholds, nextGoal } from "./rewards";

describe("newThresholds", () => {
  it("49권이면 아직 없음", () => {
    expect(newThresholds(49, 50, [])).toEqual([]);
  });
  it("50권이면 50 구간", () => {
    expect(newThresholds(50, 50, [])).toEqual([50]);
  });
  it("이미 받은 구간은 다시 주지 않음", () => {
    expect(newThresholds(60, 50, [50])).toEqual([]);
  });
  it("50권마다 반복", () => {
    expect(newThresholds(100, 50, [50])).toEqual([100]);
  });
  it("한 번에 여러 구간을 넘으면 모두", () => {
    expect(newThresholds(151, 50, [])).toEqual([50, 100, 150]);
  });
  it("권수가 줄어도 받은 구간은 유지되고 새 구간 없음", () => {
    expect(newThresholds(48, 50, [50])).toEqual([]);
  });
  it("잘못된 step은 무시", () => {
    expect(newThresholds(100, 0, [])).toEqual([]);
  });
});

describe("nextGoal", () => {
  it("23권 → 다음 50, 27권 남음", () => {
    expect(nextGoal(23, 50)).toMatchObject({ next: 50, remaining: 27 });
  });
  it("50권 → 다음 100", () => {
    expect(nextGoal(50, 50)).toMatchObject({ next: 100, remaining: 50, progress: 0 });
  });
});

describe("bookKey", () => {
  it("ISBN 우선", () => {
    expect(bookKey({ isbn: "9788949161095", title: "a", authors: [] })).toBe("isbn:9788949161095");
  });
  it("ISBN 없으면 제목+작가 (공백·대소문자 무시)", () => {
    expect(bookKey({ isbn: null, title: "구름 빵", authors: ["백희나"] })).toBe(
      bookKey({ isbn: null, title: "구름빵", authors: ["백희나 "] }),
    );
  });
});

it("balanceOf", () => {
  expect(balanceOf([{ amount: 5000 }, { amount: -3000 }])).toBe(2000);
});
