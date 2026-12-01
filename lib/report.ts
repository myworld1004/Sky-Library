import type { ReadingRecord } from "./types";

/** 달력·리포트에 쓰는 기록: 인정 안 된 책은 빼고, 확인 중인 책은 넣는다 */
export const readingLog = (records: ReadingRecord[]) => records.filter((r) => r.status !== "rejected");

const pad = (n: number) => String(n).padStart(2, "0");
export const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (year: number, month0: number) => `${year}-${pad(month0 + 1)}`;

/** 달력 칸: 일요일 시작, 앞뒤 빈칸은 null */
export function calendarCells(year: number, month0: number): (string | null)[] {
  const first = new Date(year, month0, 1).getDay();
  const days = new Date(year, month0 + 1, 0).getDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month0 + 1)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** 날짜별 권수 */
export function booksByDay(records: ReadingRecord[]): Map<string, ReadingRecord[]> {
  const map = new Map<string, ReadingRecord[]>();
  for (const r of readingLog(records)) map.set(r.readDate, [...(map.get(r.readDate) ?? []), r]);
  return map;
}

/** 오늘(또는 어제)까지 이어진 연속 독서 일수. 오늘 아직 안 읽었으면 어제까지 센다 */
export function currentStreak(days: Set<string>, today = new Date()): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(ymdOf(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(ymdOf(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** 한 달 안에서 가장 길게 이어 읽은 일수 */
export function longestStreakInMonth(days: Set<string>, year: number, month0: number): number {
  let best = 0;
  let run = 0;
  const last = new Date(year, month0 + 1, 0).getDate();
  for (let day = 1; day <= last; day++) {
    run = days.has(`${year}-${pad(month0 + 1)}-${pad(day)}`) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export interface MonthReport {
  books: number;
  prevBooks: number;
  readingDays: number;
  avgRating: number | null;
  favorites: ReadingRecord[]; // 별 5개 (최근 순, 최대 3권)
  topAuthors: { name: string; n: number }[]; // 2권 이상 읽은 작가
  withReview: number;
  rereads: number;
}

export function monthReport(records: ReadingRecord[], year: number, month0: number): MonthReport {
  const log = readingLog(records);
  const key = monthKey(year, month0);
  const prev = new Date(year, month0 - 1, 1);
  const prevKey = monthKey(prev.getFullYear(), prev.getMonth());
  const mine = log.filter((r) => r.readDate.startsWith(key)).sort((a, b) => b.readDate.localeCompare(a.readDate));
  const authors = new Map<string, number>();
  for (const r of mine) for (const a of r.authors) if (a.trim()) authors.set(a.trim(), (authors.get(a.trim()) ?? 0) + 1);
  const rated = mine.filter((r) => r.rating > 0);
  return {
    books: mine.length,
    prevBooks: log.filter((r) => r.readDate.startsWith(prevKey)).length,
    readingDays: new Set(mine.map((r) => r.readDate)).size,
    avgRating: rated.length ? Math.round((rated.reduce((s, r) => s + r.rating, 0) / rated.length) * 10) / 10 : null,
    favorites: mine.filter((r) => r.rating === 5).slice(0, 3),
    topAuthors: [...authors.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))
      .slice(0, 3)
      .map(([name, n]) => ({ name, n })),
    withReview: mine.filter((r) => r.review.trim()).length,
    rereads: mine.filter((r) => r.status === "approved" && !r.counted).length,
  };
}
