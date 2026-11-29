/**
 * 보상 규칙 (순수 함수). 권수 → 새로 달성한 구간 계산.
 * 규칙: 인정된 권수가 step의 배수에 도달할 때마다 points 지급. 같은 구간은 한 번만.
 */

/** 지금 권수로 도달한 구간 중 아직 지급되지 않은 구간들 (오름차순) */
export function newThresholds(
  countedBooks: number,
  step: number,
  achieved: Iterable<number>,
): number[] {
  if (!Number.isInteger(step) || step <= 0) return [];
  const done = new Set(achieved);
  const result: number[] = [];
  for (let t = step; t <= countedBooks; t += step) {
    if (!done.has(t)) result.push(t);
  }
  return result;
}

/** 다음 보상 구간과 남은 권수 */
export function nextGoal(countedBooks: number, step: number) {
  const safeStep = step > 0 ? step : 1;
  const next = (Math.floor(countedBooks / safeStep) + 1) * safeStep;
  return { next, remaining: next - countedBooks, progress: (countedBooks % safeStep) / safeStep };
}

/** 같은 책인지 판정용 키. ISBN이 있으면 ISBN, 없으면 제목+첫 작가 */
export function bookKey(book: { isbn: string | null; title: string; authors: string[] }): string {
  if (book.isbn) return `isbn:${book.isbn}`;
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  return `title:${norm(book.title)}|${norm(book.authors[0] ?? "")}`;
}

export function balanceOf(entries: { amount: number }[]): number {
  return entries.reduce((sum, e) => sum + e.amount, 0);
}
