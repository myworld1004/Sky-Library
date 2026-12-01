"use client";

import { useMilestones } from "@/lib/hooks";
import { isEvolved, josa, monsterById, toward } from "@/lib/monsters";
import { markCelebrated, markHatchesSeen } from "@/lib/repo";
import { useApp } from "./AppProvider";
import { Monster } from "./Monster";
import { Button } from "./ui";

const CONFETTI = ["🎉", "⭐", "📚", "🎈", "✨", "🌟"];

/** 아직 보여주지 않은 달성 구간이 있으면 축하 화면 (아이 폰·엄마 폰 어디서든 한 번 닫으면 끝) */
export function Celebration({ childId }: { childId: string }) {
  const pending = useMilestones(childId)?.filter((m) => !m.celebrated);
  const { child } = useApp();
  if (pending === undefined) return null;
  if (!pending.length) return child.unseenHatches?.length ? <HatchCelebration /> : null;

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

/** 알이 깨어나 새 친구를 만났을 때 */
function HatchCelebration() {
  const { child } = useApp();
  const ids = child.unseenHatches ?? [];
  const id = ids[ids.length - 1];
  const m = monsterById(id);
  if (!m) return null;
  const count = child.monsters?.[id] ?? 1;
  const evolved = isEvolved(count);
  const justEvolved = count === 3;
  const title =
    count === 1
      ? `${josa(m.name, "을", "를")} 만났어요!`
      : justEvolved
        ? `${josa(m.name, "이", "가")} ${toward(m.evolvedName)} 진화했어요!`
        : `${josa(evolved ? m.evolvedName : m.name, "을", "를")} 또 만났어요!`;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-sky-ink/60 p-6" role="dialog" aria-modal="true" aria-label="알이 깨어났어요">
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="animate-fall pointer-events-none absolute top-0 text-2xl"
          style={{ left: `${(i * 41) % 100}%`, animationDuration: `${3 + (i % 4)}s`, animationDelay: `${(i % 6) * 0.35}s` }}
        >
          {["✨", "⭐", "📚", "🥚"][i % 4]}
        </span>
      ))}
      <div className="animate-pop relative w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
        <p className="text-sm font-bold text-sky-deep">🥚 알이 깨어났어요!</p>
        <Monster id={id} evolved={evolved} size={160} className="mx-auto mt-2" />
        <h2 className="mt-2 text-xl font-extrabold">{title}</h2>
        <p className="mt-2 text-sm text-sky-ink/70">{m.about}</p>
        {ids.length > 1 && <p className="mt-2 text-xs font-bold text-sky-deep">그리고 친구 {ids.length - 1}명을 더 만났어요! 도감에서 확인해요.</p>}
        <Button className="mt-5 w-full" onClick={() => markHatchesSeen(child.id)}>
          반가워!
        </Button>
      </div>
    </div>
  );
}
