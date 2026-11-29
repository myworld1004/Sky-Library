"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB } from "@/lib/db";
import { markCelebrated } from "@/lib/repo";
import { Button } from "./ui";

const CONFETTI = ["🎉", "⭐", "📚", "🎈", "✨", "🌟"];

/** 아직 보여주지 않은 달성 구간이 있으면 축하 화면 */
export function Celebration({ childId }: { childId: string }) {
  const pending = useLiveQuery(
    () => getDB().milestones.where("childId").equals(childId).filter((m) => !m.celebrated).sortBy("threshold"),
    [childId],
  );
  if (!pending?.length) return null;

  const top = pending[pending.length - 1];
  const total = pending.reduce((s, m) => s + m.points, 0);

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-sky-ink/60 p-6" role="dialog" aria-modal="true" aria-label="축하해요">
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="animate-fall pointer-events-none absolute top-0 text-3xl"
          style={{ left: `${(i * 37) % 100}%`, animationDuration: `${3 + (i % 5)}s`, animationDelay: `${(i % 7) * 0.4}s` }}
        >
          {CONFETTI[i % CONFETTI.length]}
        </span>
      ))}
      <div className="animate-pop relative w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
        <div className="text-6xl" aria-hidden>🏆</div>
        <h2 className="mt-3 text-2xl font-extrabold text-sky-deep">{top.threshold}권 달성!</h2>
        <p className="mt-2 text-sky-ink/75">책을 {top.threshold}권이나 읽었어요. 정말 멋져요!</p>
        <p className="mt-4 rounded-2xl bg-sun-soft py-3 text-xl font-extrabold">+{total.toLocaleString()} 포인트</p>
        <Button className="mt-5 w-full" onClick={() => markCelebrated(pending.map((m) => m.id))}>
          고마워요!
        </Button>
      </div>
    </div>
  );
}
