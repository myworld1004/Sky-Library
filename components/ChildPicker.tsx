"use client";

import type { Child } from "@/lib/types";

/** 아이가 여러 명일 때: 이 폰에서 누구 책장을 볼지 고르기 */
export function ChildPicker({ kids, onPick }: { kids: Child[]; onPick: (id: string) => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <div className="text-6xl" aria-hidden>📚</div>
        <h1 className="mt-3 text-2xl font-extrabold text-sky-deep">누구 책장을 볼까요?</h1>
        <p className="mt-2 text-sm text-sky-ink/65">아이 폰이라면 그 아이를 골라주세요. 나중에 책장 위의 캐릭터를 눌러 바꿀 수 있어요.</p>
      </header>
      <ul className="grid grid-cols-2 gap-3">
        {kids.map((k) => (
          <li key={k.id}>
            <button onClick={() => onPick(k.id)} className="w-full rounded-3xl bg-white p-5 text-center shadow-sm ring-sky-main hover:ring-2">
              <span className="block text-5xl" aria-hidden>{k.avatar}</span>
              <span className="mt-2 block text-lg font-extrabold">{k.nickname}</span>
              <span className="text-xs text-sky-ink/60">{k.countedBooks}권 읽음</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
