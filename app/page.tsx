"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookDetail } from "@/components/BookDetail";
import { CoverImage } from "@/components/CoverImage";
import { StatusBadge } from "@/components/StatusBadge";
import { inputClass, ProgressBar, Sheet } from "@/components/ui";
import { useRecords } from "@/lib/hooks";
import { nextGoal } from "@/lib/rewards";
import { booksByDay, currentStreak } from "@/lib/report";
import type { ReadingRecord } from "@/lib/types";

type Filter = "all" | "pending" | "approved";
type Sort = "recent" | "title" | "rating";

const sorters: Record<Sort, (a: ReadingRecord, b: ReadingRecord) => number> = {
  recent: (a, b) => b.readDate.localeCompare(a.readDate) || b.createdAt - a.createdAt,
  title: (a, b) => a.title.localeCompare(b.title, "ko"),
  rating: (a, b) => b.rating - a.rating || b.createdAt - a.createdAt,
};

/** "2026-11-29" → 올해면 "11.29", 다른 해면 "25.11.29" */
function shortDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const md = `${Number(m[2])}.${Number(m[3])}`;
  return Number(m[1]) === new Date().getFullYear() ? md : `${m[1].slice(2)}.${md}`;
}

/** "2026-11" → 올해면 "11월", 다른 해면 "2025년 12월" */
function monthLabel(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return "날짜 없음";
  return Number(m[1]) === new Date().getFullYear() ? `${Number(m[2])}월` : `${m[1]}년 ${Number(m[2])}월`;
}

function MonthChip({ active, onClick, label, n }: { active: boolean; onClick: () => void; label: string; n: number }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`shrink-0 rounded-2xl px-3 py-1.5 text-sm font-bold ${active ? "bg-sky-deep text-white" : "bg-white text-sky-ink/70"}`}
    >
      {label} <span className={active ? "text-sun" : "text-sky-deep"}>{n}권</span>
    </button>
  );
}

export default function ShelfPage() {
  const { child, kids, selectChild, settings } = useApp();
  const [switching, setSwitching] = useState(false);
  const records = useRecords(child.id);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [month, setMonth] = useState<string | null>(null); // "2026-11"
  const [openId, setOpenId] = useState<string | null>(null);

  const counted = child.countedBooks;
  const streak = useMemo(() => currentStreak(new Set(booksByDay(records ?? []).keys())), [records]);
  const pendingCount = records?.filter((r) => r.status === "pending").length ?? 0;
  const goal = nextGoal(counted, settings.rewardStep);

  // 상태·검색으로 거른 책 (월 버튼의 권수는 이 기준)
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (records ?? [])
      .filter((r) => filter === "all" || r.status === filter)
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.authors.some((a) => a.toLowerCase().includes(q)));
  }, [records, filter, query]);

  // 월별 버튼: 최근 달부터 "12월 · 3권"
  const months = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of matched) {
      const key = r.readDate.slice(0, 7);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, n]) => ({ key, label: monthLabel(key), n }));
  }, [matched]);
  const activeMonth = month && months.some((m) => m.key === month) ? month : null;

  const shown = useMemo(
    () => matched.filter((r) => !activeMonth || r.readDate.startsWith(activeMonth)).sort(sorters[sort]),
    [matched, activeMonth, sort],
  );

  const open = records?.find((r) => r.id === openId) ?? null;

  return (
    <main className="space-y-5 p-4">
      <header className="rounded-3xl bg-gradient-to-br from-sky-main to-sky-deep p-5 text-white shadow-md">
        <div className="flex items-center gap-3">
          {kids.length > 1 ? (
            <button
              onClick={() => setSwitching(true)}
              aria-label={`${child.nickname} — 다른 아이 책장 보기`}
              className="relative grid h-14 w-14 place-items-center rounded-2xl bg-white/20 text-4xl"
            >
              {child.avatar}
              <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-sun text-xs text-sky-ink" aria-hidden>
                ⇄
              </span>
            </button>
          ) : (
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20 text-4xl" aria-hidden>
              {child.avatar}
            </span>
          )}
          <div>
            <p className="text-sm opacity-85">{child.nickname}의 책장</p>
            <p className="text-3xl font-extrabold">
              {counted}
              <span className="ml-1 text-lg font-bold">권 읽었어요</span>
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-1.5">
          <ProgressBar value={goal.progress} label={`${goal.next}권까지 진행`} />
          <p className="text-sm font-semibold">
            {goal.next}권까지 <b className="text-sun">{goal.remaining}권</b> 남았어요 · 달성하면 ⭐{settings.rewardPoints.toLocaleString()}P
          </p>
          {(child.startingBooks ?? 0) > 0 && <p className="text-xs opacity-85">앱 쓰기 전에 읽은 {child.startingBooks}권 포함</p>}
          {pendingCount > 0 && <p className="text-xs opacity-85">부모님 확인을 기다리는 책 {pendingCount}권</p>}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/20 pt-3">
          <span className="text-sm font-bold">{streak > 0 ? `🔥 ${streak}일 연속 읽는 중` : "🌱 연속 기록에 도전!"}</span>
          <Link href="/report" className="shrink-0 rounded-full bg-white/20 px-3 py-1.5 text-sm font-bold hover:bg-white/30">
            📒 달력·리포트 ›
          </Link>
        </div>
      </header>

      {records && records.length === 0 ? (
        <section className="rounded-3xl bg-white p-8 text-center">
          <p className="text-5xl" aria-hidden>📖</p>
          <p className="mt-3 text-lg font-bold">아직 책장이 비어 있어요</p>
          <p className="mt-1 text-sky-ink/65">다 읽은 책의 표지를 찍어 첫 책을 꽂아볼까요?</p>
          <Link href="/add" className="mt-5 inline-block rounded-2xl bg-sky-main px-6 py-3 font-bold text-white">
            📷 첫 책 추가하기
          </Link>
        </section>
      ) : (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5" role="tablist">
                {([
                  ["all", "전체"],
                  ["pending", "확인 중"],
                  ["approved", "인정 완료"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={filter === key}
                    onClick={() => setFilter(key)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${filter === key ? "bg-sky-main text-white" : "bg-white text-sky-ink/70"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => {
                    if (searching) setQuery("");
                    setSearching(!searching);
                  }}
                  aria-label={searching ? "검색 닫기" : "제목이나 지은이로 찾기"}
                  aria-expanded={searching}
                  className={`grid h-8 w-8 place-items-center rounded-full text-sm ${searching || query ? "bg-sky-main text-white" : "bg-white"}`}
                >
                  {searching ? "✕" : "🔍"}
                </button>
                <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-full bg-white px-2.5 py-1.5 text-sm font-semibold">
                  <option value="recent">최근 순</option>
                  <option value="title">제목순</option>
                  <option value="rating">별점순</option>
                </select>
              </div>
            </div>
            {searching && (
              <input className={inputClass} type="search" placeholder="제목이나 지은이로 찾기" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
            )}
          </div>

          {months.length > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="읽은 달">
              <MonthChip active={!activeMonth} onClick={() => setMonth(null)} label="모든 달" n={matched.length} />
              {months.map((m) => (
                <MonthChip key={m.key} active={activeMonth === m.key} onClick={() => setMonth(m.key)} label={m.label} n={m.n} />
              ))}
            </div>
          )}

          <ul className="grid grid-cols-3 gap-x-3 gap-y-5">
            {shown.map((r) => (
              <li key={r.id}>
                <button onClick={() => setOpenId(r.id)} className="block w-full text-left">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white shadow-md">
                    <CoverImage photo={r.coverPhoto} url={r.coverUrl} title={r.title} />
                    {r.status !== "approved" || !r.counted ? (
                      <span className="absolute left-1 top-1">
                        <StatusBadge record={r} compact />
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 truncate text-sm font-bold">{r.title}</p>
                  <p className="flex items-center justify-between gap-1 text-[11px] leading-tight">
                    <span className="text-sky-ink/60">{shortDate(r.readDate)}</span>
                    <span className="text-[#f5a300]" aria-label={`별 ${r.rating}개`}>
                      {"★".repeat(r.rating)}
                      <span className="text-sky-ink/20">{"★".repeat(Math.max(0, 5 - r.rating))}</span>
                    </span>
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {records && shown.length === 0 && <p className="py-8 text-center text-sky-ink/60">조건에 맞는 책이 없어요.</p>}
        </>
      )}

      {open && <BookDetail record={open} onClose={() => setOpenId(null)} />}
      {switching && (
        <Sheet title="누구 책장을 볼까요?" onClose={() => setSwitching(false)}>
          <ul className="grid grid-cols-2 gap-3">
            {kids.map((k) => (
              <li key={k.id}>
                <button
                  onClick={() => {
                    selectChild(k.id);
                    setSwitching(false);
                  }}
                  aria-current={k.id === child.id}
                  className={`w-full rounded-2xl p-4 text-center ${k.id === child.id ? "bg-sky-main/15 ring-2 ring-sky-main" : "bg-sky-soft"}`}
                >
                  <span className="block text-4xl" aria-hidden>{k.avatar}</span>
                  <span className="mt-1 block font-extrabold">{k.nickname}</span>
                  <span className="text-xs text-sky-ink/60">{k.countedBooks}권 · ⭐{k.balance.toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </main>
  );
}
