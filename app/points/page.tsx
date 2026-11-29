"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useApp } from "@/components/AppProvider";
import { ProgressBar } from "@/components/ui";
import { getDB } from "@/lib/db";
import { balanceOf, nextGoal } from "@/lib/rewards";

const dateText = (ms: number) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

export default function PointsPage() {
  const { child, settings } = useApp();
  const data = useLiveQuery(async () => {
    const db = getDB();
    const [entries, milestones, counted] = await Promise.all([
      db.points.where("childId").equals(child.id).toArray(),
      db.milestones.where("childId").equals(child.id).sortBy("threshold"),
      db.records.where("[childId+status]").equals([child.id, "approved"]).filter((r) => r.counted).count(),
    ]);
    entries.sort((a, b) => b.createdAt - a.createdAt);
    return { entries, milestones, counted };
  }, [child.id]);

  if (!data) return null;
  const goal = nextGoal(data.counted, settings.rewardStep);

  return (
    <main className="space-y-5 p-4">
      <h1 className="text-2xl font-extrabold">포인트</h1>

      <section className="rounded-3xl bg-sun-soft p-5 text-center shadow-sm">
        <p className="text-sm font-bold text-sky-ink/70">지금 가진 포인트</p>
        <p className="mt-1 text-5xl font-extrabold">⭐ {balanceOf(data.entries).toLocaleString()}</p>
        <div className="mt-5 space-y-1.5 text-left">
          <ProgressBar value={goal.progress} label={`${goal.next}권까지 진행`} />
          <p className="text-sm font-semibold">
            {goal.next}권까지 {goal.remaining}권 남았어요 → +{settings.rewardPoints.toLocaleString()}P
          </p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-extrabold">달성 배지</h2>
        {data.milestones.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sky-ink/65">{settings.rewardStep}권을 읽으면 첫 배지를 받아요!</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3">
            {data.milestones.map((m) => (
              <li key={m.id} className="rounded-2xl bg-white p-3 text-center shadow-sm">
                <span className="text-3xl" aria-hidden>🏅</span>
                <p className="font-extrabold">{m.threshold}권</p>
                <p className="text-xs text-sky-ink/55">{dateText(m.achievedAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-extrabold">포인트 내역</h2>
        {data.entries.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sky-ink/65">아직 내역이 없어요.</p>
        ) : (
          <ul className="divide-y divide-sky-main/10 rounded-2xl bg-white">
            {data.entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-semibold">{e.reason}</p>
                  <p className="text-xs text-sky-ink/55">{dateText(e.createdAt)}</p>
                </div>
                <span className={`font-extrabold ${e.amount > 0 ? "text-leaf" : "text-berry"}`}>
                  {e.amount > 0 ? "+" : ""}
                  {e.amount.toLocaleString()}P
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-sky-ink/55">포인트는 부모님과 약속한 보상으로 바꿀 수 있어요.</p>
      </section>
    </main>
  );
}
