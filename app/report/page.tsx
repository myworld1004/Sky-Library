"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookDetail } from "@/components/BookDetail";
import { CoverImage } from "@/components/CoverImage";
import { useRecords } from "@/lib/hooks";
import { booksByDay, calendarCells, currentStreak, longestStreakInMonth, monthReport, ymdOf } from "@/lib/report";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export default function ReportPage() {
  const { child } = useApp();
  const records = useRecords(child.id);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const byDay = useMemo(() => booksByDay(records ?? []), [records]);
  const days = useMemo(() => new Set(byDay.keys()), [byDay]);
  const cells = calendarCells(ym.y, ym.m);
  const report = useMemo(() => monthReport(records ?? [], ym.y, ym.m), [records, ym]);
  const streak = currentStreak(days);
  const best = longestStreakInMonth(days, ym.y, ym.m);
  const today = ymdOf(now);
  const isThisMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const move = (d: number) => {
    const t = new Date(ym.y, ym.m + d, 1);
    setYm({ y: t.getFullYear(), m: t.getMonth() });
    setDay(null);
  };
  const diff = report.books - report.prevBooks;
  const dayBooks = day ? byDay.get(day) ?? [] : [];
  const open = records?.find((r) => r.id === openId) ?? null;

  if (!records) return null;
  return (
    <main className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">📒 독서 달력</h1>
        <Link href="/" className="text-sm font-semibold text-sky-ink/60">책장으로</Link>
      </div>

      <section className="flex items-center gap-3 rounded-3xl bg-gradient-to-br from-sun-soft to-white p-4 shadow-sm">
        <span className="text-4xl" aria-hidden>{streak > 0 ? "🔥" : "🌱"}</span>
        <div>
          <p className="text-lg font-extrabold">{streak > 0 ? `${streak}일 연속 읽는 중!` : "오늘 책을 읽고 도장을 찍어요"}</p>
          <p className="text-sm text-sky-ink/65">{streak > 0 ? "내일도 읽으면 기록이 이어져요" : "하루에 한 권이면 연속 기록이 시작돼요"}</p>
        </div>
      </section>

      <section className="rounded-3xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => move(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-sky-soft text-lg" aria-label="지난달">‹</button>
          <h2 className="text-lg font-extrabold">{ym.y}년 {ym.m + 1}월</h2>
          <button onClick={() => move(1)} disabled={isThisMonth} className="grid h-10 w-10 place-items-center rounded-full bg-sky-soft text-lg disabled:opacity-30" aria-label="다음 달">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`${ym.y}년 ${ym.m + 1}월 독서 달력`}>
          {WEEK.map((w, i) => (
            <div key={w} className={`pb-1 text-xs font-bold ${i === 0 ? "text-berry" : i === 6 ? "text-sky-deep" : "text-sky-ink/50"}`}>{w}</div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />;
            const n = byDay.get(d)?.length ?? 0;
            const future = d > today;
            return (
              <button
                key={d}
                onClick={() => n && setDay(day === d ? null : d)}
                disabled={!n}
                aria-label={`${Number(d.slice(8))}일${n ? `, ${n}권` : ""}`}
                aria-pressed={day === d}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm ${
                  n ? "bg-sun-soft font-extrabold" : future ? "text-sky-ink/25" : "text-sky-ink/60"
                } ${d === today ? "ring-2 ring-sky-main" : ""} ${day === d ? "bg-sun" : ""}`}
              >
                <span className="leading-none">{Number(d.slice(8))}</span>
                {n > 0 && <span className="text-base leading-none" aria-hidden>{n > 1 ? `📚` : "📖"}</span>}
                {n > 1 && <span className="absolute right-0.5 top-0.5 rounded-full bg-sky-deep px-1 text-[9px] font-bold text-white">{n}</span>}
              </button>
            );
          })}
        </div>
        {day && (
          <ul className="mt-3 space-y-2 border-t border-sky-main/10 pt-3">
            {dayBooks.map((r) => (
              <li key={r.id}>
                <button onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-3 text-left">
                  <span className="aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-md shadow"><CoverImage photo={r.coverPhoto} url={r.coverUrl} title={r.title} /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.title}</span>
                  <span className="text-xs text-[#f5a300]">{"★".repeat(r.rating)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-extrabold">{ym.m + 1}월 독서 리포트</h2>
        {report.books === 0 ? (
          <p className="text-sky-ink/65">이번 달에는 아직 기록이 없어요.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="읽은 책" value={`${report.books}권`} sub={diff === 0 ? "지난달과 같아요" : diff > 0 ? `지난달보다 ${diff}권 ↑` : `지난달보다 ${-diff}권 ↓`} />
              <Stat label="읽은 날" value={`${report.readingDays}일`} sub={best > 1 ? `최고 ${best}일 연속` : " "} />
              <Stat label="평균 별점" value={report.avgRating ? `★ ${report.avgRating}` : "-"} sub={`감상 ${report.withReview}개`} />
            </div>
            {report.favorites.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-bold text-sky-ink/70">❤️ 이달의 최고 책 (별 5개)</h3>
                <ul className="flex gap-3">
                  {report.favorites.map((r) => (
                    <li key={r.id} className="w-20">
                      <button onClick={() => setOpenId(r.id)} className="block w-full text-left">
                        <span className="block aspect-[2/3] overflow-hidden rounded-lg shadow"><CoverImage photo={r.coverPhoto} url={r.coverUrl} title={r.title} /></span>
                        <span className="mt-1 block truncate text-xs font-bold">{r.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report.topAuthors.length > 0 && (
              <p className="text-sm">
                ✍️ 많이 읽은 작가: {report.topAuthors.map((a) => `${a.name} (${a.n}권)`).join(", ")}
              </p>
            )}
            {report.rereads > 0 && <p className="text-sm">🔁 좋아서 다시 읽은 책 {report.rereads}권</p>}
          </>
        )}
      </section>

      {open && <BookDetail record={open} onClose={() => setOpenId(null)} />}
    </main>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-sky-soft p-3">
      <p className="text-xs font-bold text-sky-ink/60">{label}</p>
      <p className="mt-0.5 text-xl font-extrabold">{value}</p>
      <p className="mt-0.5 text-[11px] text-sky-ink/60">{sub}</p>
    </div>
  );
}
