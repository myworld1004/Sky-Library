import { describe, expect, it } from "vitest";
import { booksByDay, calendarCells, currentStreak, longestStreakInMonth, monthReport } from "./report";
import type { ReadingRecord } from "./types";

let n = 0;
const r = (readDate: string, o: Partial<ReadingRecord> = {}): ReadingRecord => ({
  id: String(++n), childId: "a", isbn: null, title: `책${n}`, authors: ["백희나"], publisher: "", publishedDate: "",
  summary: "", description: "", coverPhoto: null, coverUrl: null, readDate, rating: 4, review: "",
  status: "approved", counted: true, createdAt: n, decidedAt: n, ...o,
});

describe("달력", () => {
  it("2026년 12월: 화요일 시작, 7의 배수 칸", () => {
    const cells = calendarCells(2026, 11);
    expect(cells.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });
  it("인정 안 된 책은 달력에서 뺌", () => {
    const map = booksByDay([r("2026-12-01"), r("2026-12-01", { status: "pending" }), r("2026-12-02", { status: "rejected" })]);
    expect(map.get("2026-12-01")).toHaveLength(2);
    expect(map.has("2026-12-02")).toBe(false);
  });
});

describe("연속 독서", () => {
  const days = new Set(["2026-11-29", "2026-11-30", "2026-12-01"]);
  it("오늘까지 3일 연속", () => expect(currentStreak(days, new Date(2026, 11, 1))).toBe(3));
  it("오늘 아직 안 읽었으면 어제까지", () => expect(currentStreak(days, new Date(2026, 11, 2))).toBe(3));
  it("이틀 전에 끊겼으면 0", () => expect(currentStreak(days, new Date(2026, 11, 3))).toBe(0));
  it("달 안에서 가장 긴 연속", () => {
    expect(longestStreakInMonth(new Set(["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-10"]), 2026, 10)).toBe(3);
  });
});

describe("월간 리포트", () => {
  it("권수·지난달·평균·별5·작가·감상·다시 읽음", () => {
    const rep = monthReport(
      [
        r("2026-12-01", { rating: 5, title: "구름빵", review: "재밌다" }),
        r("2026-12-01", { rating: 3, authors: ["앤서니 브라운"] }),
        r("2026-12-05", { rating: 5, title: "알사탕", counted: false }),
        r("2026-12-07", { rating: 4, status: "rejected" }),
        r("2026-11-20"),
      ],
      2026,
      11,
    );
    expect(rep).toMatchObject({ books: 3, prevBooks: 1, readingDays: 2, avgRating: 4.3, withReview: 1, rereads: 1 });
    expect(rep.favorites.map((b) => b.title)).toEqual(["알사탕", "구름빵"]);
    expect(rep.topAuthors).toEqual([{ name: "백희나", n: 2 }]);
  });
  it("1월의 지난달은 작년 12월", () => {
    expect(monthReport([r("2025-12-31"), r("2026-01-02")], 2026, 0)).toMatchObject({ books: 1, prevBooks: 1 });
  });
});
