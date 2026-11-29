"use client";

import { useState } from "react";
import { createFamily } from "@/lib/repo";
import { AVATARS, AvatarPicker } from "./AvatarPicker";
import { Button, Field, inputClass } from "./ui";

/** 처음 한 번: 부모 비밀번호와 아이 프로필 만들기 */
export function SetupScreen({ onCreated, onBack }: { onCreated: (familyId: string) => void; onBack?: () => void }) {
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pin !== pin2) return setError("비밀번호 두 개가 서로 달라요.");
    setSaving(true);
    try {
      onCreated(await createFamily({ pin, nickname, avatar }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했어요.");
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <div className="text-6xl" aria-hidden>☁️📚</div>
        <h1 className="mt-3 text-3xl font-extrabold text-sky-deep">Sky Library</h1>
        <p className="mt-2 text-sky-ink/70">표지를 찍으면 기록 끝! 우리 아이 책장을 만들어요.</p>
      </header>

      <form onSubmit={submit} className="space-y-5 rounded-3xl bg-white p-5 shadow-sm">
        <Field label="아이 이름(별명)">
          <input className={inputClass} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} placeholder="예: 하늘" required />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm font-bold text-sky-ink/80" id="avatar-label">캐릭터</span>
          <AvatarPicker value={avatar} onChange={setAvatar} labelledBy="avatar-label" />
        </div>
        <Field label="부모 비밀번호 (숫자 4자리)" hint="읽음 인정과 포인트 사용은 이 비밀번호로만 할 수 있어요.">
          <input className={inputClass} type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" required />
        </Field>
        <Field label="비밀번호 한 번 더">
          <input className={inputClass} type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" required />
        </Field>
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "만드는 중…" : "책장 만들기"}
        </Button>
        {onBack && (
          <button type="button" onClick={onBack} className="w-full text-sm font-semibold text-sky-ink/60">
            뒤로
          </button>
        )}
      </form>
    </main>
  );
}
