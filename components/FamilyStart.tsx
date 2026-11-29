"use client";

import { signOut } from "firebase/auth";
import { useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase";
import { joinFamily } from "@/lib/repo";
import { SetupScreen } from "./SetupScreen";
import { Button, Field, inputClass } from "./ui";

function inviteFromUrl(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("invite") ?? "";
}

/** 로그인했지만 아직 가족 책장이 없을 때: 새로 만들기 또는 초대 코드로 참여 */
export function FamilyStart({ onReady }: { onReady: (familyId: string) => void }) {
  const [initialCode] = useState(inviteFromUrl);
  const [mode, setMode] = useState<"choose" | "create" | "join">(initialCode ? "join" : "choose");
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = getFirebaseAuth().currentUser?.email;

  if (mode === "create") return <SetupScreen onCreated={onReady} onBack={() => setMode("choose")} />;

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const fid = await joinFamily(code);
      window.history.replaceState(null, "", "/");
      onReady(fid);
    } catch (err) {
      setError(err instanceof Error ? err.message : "참여하지 못했어요.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <div className="text-6xl" aria-hidden>☁️📚</div>
        <h1 className="mt-3 text-2xl font-extrabold text-sky-deep">어떤 책장을 쓸까요?</h1>
        <p className="mt-2 text-sm text-sky-ink/65">{email} 으로 로그인했어요.</p>
      </header>

      {mode === "choose" && (
        <div className="space-y-3">
          <button onClick={() => setMode("join")} className="w-full rounded-3xl bg-sky-main p-5 text-left text-white shadow-md">
            <span className="block text-lg font-extrabold">💌 초대 코드로 참여하기</span>
            <span className="text-sm opacity-90">가족이 보낸 코드로 이미 있는 책장에 들어가요</span>
          </button>
          <button onClick={() => setMode("create")} className="w-full rounded-3xl bg-white p-5 text-left shadow-sm">
            <span className="block text-lg font-bold">✨ 새 책장 만들기</span>
            <span className="text-sm text-sky-ink/65">우리 가족 첫 책장을 만들어요</span>
          </button>
        </div>
      )}

      {mode === "join" && (
        <form onSubmit={join} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
          <Field label="초대 코드" hint="부모 메뉴 → 가족 구성원 → 초대 코드 만들기 에서 받은 8자리예요.">
            <input
              className={`${inputClass} text-center text-2xl font-bold tracking-[0.3em] uppercase`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ABCD2345"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={12}
              required
            />
          </Field>
          {error && <p className="text-sm font-semibold text-berry">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "들어가는 중…" : "책장에 참여하기"}
          </Button>
          <button type="button" onClick={() => setMode("choose")} className="w-full text-sm font-semibold text-sky-ink/60">
            뒤로
          </button>
        </form>
      )}

      <button onClick={() => signOut(getFirebaseAuth())} className="text-sm font-semibold text-sky-ink/50">
        다른 이메일로 로그인
      </button>
    </main>
  );
}
