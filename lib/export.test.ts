import { describe, expect, it } from "vitest";
import { booksCsv, pointsCsv, toCsv } from "./export";
import type { Child, PointEntry, ReadingRecord } from "./types";

const kids: Child[] = [
  { id: "a", nickname: "하늘", avatar: "🐻", createdAt: 0, countedBooks: 1, balance: 0, achieved: [] },
  { id: "b", nickname: "바다", avatar: "🐳", createdAt: 0, countedBooks: 0, balance: 0, achieved: [] },
];

const rec = (o: Partial<ReadingRecord>): ReadingRecord => ({
  id: "r", childId: "a", isbn: null, title: "구름빵", authors: ["백희나"], publisher: "한솔수북", publishedDate: "",
  summary: "", description: "", coverPhoto: "data:image/jpeg;base64,xxx", coverUrl: null, readDate: "2026-11-29",
  rating: 5, review: "", status: "approved", counted: true, createdAt: 0, decidedAt: 0, decidedBy: "mom@x.com", ...o,
});

describe("CSV", () => {
  it("엑셀용 BOM, 쉼표·따옴표·줄바꿈 감싸기", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'say "hi"'], ["줄\n바꿈", 3]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x,y","say ""hi"""');
    expect(csv).toContain('"줄\n바꿈",3');
  });

  it("수식으로 읽힐 글자는 막음", () => {
    const csv = toCsv(["a"], [["=1+1"], ["-글자"], [-3000]]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("'-글자");
    expect(csv).toContain("\r\n-3000\r\n");
  });

  it("독서 기록: 아이 이름·상태·다시 읽음 표시, 사진은 넣지 않음", () => {
    const csv = booksCsv(
      [rec({ id: "1" }), rec({ id: "2", childId: "b", status: "pending", counted: false, decidedBy: null }), rec({ id: "3", counted: false })],
      kids,
    );
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toContain("아이,읽은 날,제목");
    expect(lines[1].startsWith("바다,")).toBe(true);
    expect(csv).toContain("하늘,2026-11-29,구름빵,백희나,한솔수북,,5,,,인정,O,mom@x.com");
    expect(csv).toContain("다시 읽음");
    expect(csv).not.toContain("base64");
  });

  it("포인트: 아이별 잔액이 이어서 계산됨", () => {
    const e = (o: Partial<PointEntry>): PointEntry => ({ id: "p", childId: "a", amount: 5000, kind: "milestone", reason: "50권 달성 보상", createdAt: 1, ...o });
    const csv = pointsCsv([e({}), e({ amount: -3000, kind: "spend", reason: "새 책", createdAt: 2, by: "dad@x.com" }), e({ childId: "b", createdAt: 3 })], kids);
    expect(csv).toContain("하늘,");
    expect(csv).toMatch(/새 책,-3000,2000,dad@x\.com/);
    expect(csv).toMatch(/바다,.*,5000,5000,/);
  });
});
