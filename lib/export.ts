import type { Child, Milestone, PointEntry, ReadingRecord } from "./types";

/** 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM 을 붙인 CSV */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    if (typeof v === "number") return String(v); // 숫자는 엑셀에서 숫자로 계산되게 그대로
    const s = v ?? "";
    // 엑셀이 수식으로 읽지 않도록 =,+,-,@ 로 시작하는 글은 앞에 ' 를 붙인다
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const STATUS: Record<ReadingRecord["status"], string> = { pending: "확인 중", approved: "인정", rejected: "인정 안 함" };

const ymd = (ms: number | null | undefined) => {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function booksCsv(records: ReadingRecord[], kids: Child[]): string {
  const name = (id: string) => kids.find((k) => k.id === id)?.nickname ?? "";
  const sorted = [...records].sort(
    (a, b) => name(a.childId).localeCompare(name(b.childId), "ko") || a.readDate.localeCompare(b.readDate) || a.createdAt - b.createdAt,
  );
  return toCsv(
    ["아이", "읽은 날", "제목", "지은이", "출판사", "출판일", "별점", "한 줄 감상", "줄거리", "상태", "권수 포함", "인정한 사람", "기록한 날"],
    sorted.map((r) => [
      name(r.childId),
      r.readDate,
      r.title,
      r.authors.join(", "),
      r.publisher,
      r.publishedDate,
      r.rating,
      r.review,
      r.summary,
      STATUS[r.status],
      r.status === "approved" ? (r.counted ? "O" : "다시 읽음") : "",
      r.decidedBy ?? "",
      ymd(r.createdAt),
    ]),
  );
}

export function pointsCsv(entries: PointEntry[], kids: Child[]): string {
  const name = (id: string) => kids.find((k) => k.id === id)?.nickname ?? "";
  const sorted = [...entries].sort((a, b) => name(a.childId).localeCompare(name(b.childId), "ko") || a.createdAt - b.createdAt);
  const running = new Map<string, number>();
  return toCsv(
    ["아이", "날짜", "내용", "포인트", "잔액", "처리한 사람"],
    sorted.map((e) => {
      const bal = (running.get(e.childId) ?? 0) + e.amount;
      running.set(e.childId, bal);
      return [name(e.childId), ymd(e.createdAt), e.reason, e.amount, bal, e.by ?? ""];
    }),
  );
}

export interface Backup {
  app: "sky-library";
  version: 1;
  exportedAt: string;
  familyId: string;
  settings: { rewardStep: number; rewardPoints: number } | null;
  children: Child[];
  records: ReadingRecord[];
  points: PointEntry[];
  milestones: Milestone[];
}

export function backupFileName(kind: "books" | "points" | "backup", date = new Date()) {
  const d = ymd(date.getTime());
  return kind === "books" ? `독서기록_${d}.csv` : kind === "points" ? `포인트내역_${d}.csv` : `SkyLibrary_전체백업_${d}.json`;
}
