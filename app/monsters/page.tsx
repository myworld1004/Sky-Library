"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Egg, Monster } from "@/components/Monster";
import { Sheet } from "@/components/ui";
import { EVOLVE_AT, HATCH_EVERY, MONSTERS, eggProgress, isEvolved, toward, type MonsterSpecies } from "@/lib/monsters";

export default function MonstersPage() {
  const { child } = useApp();
  const collection = child.monsters ?? {};
  const appBooks = child.countedBooks - (child.startingBooks ?? 0);
  const egg = eggProgress(appBooks);
  const met = MONSTERS.filter((m) => collection[m.id]).length;
  const [open, setOpen] = useState<MonsterSpecies | null>(null);

  return (
    <main className="space-y-5 p-4">
      <h1 className="text-2xl font-extrabold">
        {child.avatar} {child.nickname}의 책 몬스터 도감
      </h1>

      <section className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm">
        <Egg done={egg.done} total={HATCH_EVERY} size={96} />
        <div>
          <p className="text-lg font-extrabold">알이 자라고 있어요</p>
          <p className="mt-1 text-sky-ink/70">
            책을 <b className="text-sky-deep">{egg.left}권</b> 더 읽으면 알이 깨어나요!
          </p>
          <div className="mt-2 flex gap-1" aria-hidden>
            {Array.from({ length: HATCH_EVERY }, (_, i) => (
              <span key={i} className={`h-3 w-6 rounded-full ${i < egg.done ? "bg-sun" : "bg-sky-soft"}`} />
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-extrabold">만난 친구</h2>
          <span className="text-sm font-bold text-sky-deep">
            {met} / {MONSTERS.length}
          </span>
        </div>
        <ul className="grid grid-cols-3 gap-3">
          {MONSTERS.map((m) => {
            const count = collection[m.id] ?? 0;
            const evolved = isEvolved(count);
            return (
              <li key={m.id}>
                <button
                  disabled={!count}
                  onClick={() => setOpen(m)}
                  className={`w-full rounded-2xl p-2 text-center ${count ? "bg-white shadow-sm" : "bg-white/50"}`}
                >
                  <Monster id={m.id} evolved={evolved} silhouette={!count} size={80} className="mx-auto" />
                  <p className="text-sm font-extrabold">{count ? (evolved ? m.evolvedName : m.name) : "???"}</p>
                  <p className="text-xs text-sky-ink/55">{count ? `${count}번 만남` : "아직 못 만났어요"}</p>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-sky-ink/55">
          부모님이 인정한 책 {HATCH_EVERY}권마다 알이 깨어나요. 같은 친구를 {EVOLVE_AT}번 만나면 진화해요!
        </p>
      </section>

      {open && (
        <Sheet title={isEvolved(collection[open.id] ?? 0) ? open.evolvedName : open.name} onClose={() => setOpen(null)}>
          <div className="text-center">
            <Monster id={open.id} evolved={isEvolved(collection[open.id] ?? 0)} size={180} className="mx-auto" />
            <p className="mt-3 leading-relaxed">{open.about}</p>
            <p className="mt-3 text-sm font-bold text-sky-deep">{collection[open.id]}번 만났어요</p>
            {!isEvolved(collection[open.id] ?? 0) && (
              <p className="mt-1 text-xs text-sky-ink/60">
                {EVOLVE_AT - (collection[open.id] ?? 0)}번 더 만나면 {toward(open.evolvedName)} 진화해요!
              </p>
            )}
          </div>
        </Sheet>
      )}
    </main>
  );
}
