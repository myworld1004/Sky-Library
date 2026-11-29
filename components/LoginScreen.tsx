"use client";

import { FirebaseError } from "firebase/app";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase";
import { Button, Field, inputClass } from "./ui";

const messages: Record<string, string> = {
  "auth/invalid-credential": "이메일이나 비밀번호가 맞지 않아요.",
  "auth/wrong-password": "이메일이나 비밀번호가 맞지 않아요.",
  "auth/user-not-found": "이메일이나 비밀번호가 맞지 않아요.",
  "auth/email-already-in-use": "이미 가족 계정이 있는 이메일이에요. 로그인해주세요.",
  "auth/weak-password": "비밀번호는 6자 이상으로 해주세요.",
  "auth/invalid-email": "이메일 주소를 확인해주세요.",
  "auth/too-many-requests": "잠시 뒤에 다시 해주세요.",
  "auth/network-request-failed": "인터넷 연결을 확인해주세요.",
};

/** 가족 계정 하나로 아이 폰·엄마 폰 모두 로그인한다 */
export function LoginScreen() {
  const [invited] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("invite"));
  const [mode, setMode] = useState<"login" | "signup">(invited ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const auth = getFirebaseAuth();
      if (mode === "login") await signInWithEmailAndPassword(auth, email.trim(), password);
      else await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(err instanceof FirebaseError ? (messages[err.code] ?? "로그인하지 못했어요.") : "로그인하지 못했어요.");
      setBusy(false);
    }
  }

  async function resetPassword() {
    setError(null);
    if (!email.trim()) return setError("이메일을 먼저 적어주세요.");
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
      setInfo("비밀번호를 다시 정하는 메일을 보냈어요.");
    } catch (err) {
      setError(err instanceof FirebaseError ? (messages[err.code] ?? "메일을 보내지 못했어요.") : "메일을 보내지 못했어요.");
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <div className="text-6xl" aria-hidden>☁️📚</div>
        <h1 className="mt-3 text-3xl font-extrabold text-sky-deep">Sky Library</h1>
        <p className="mt-2 text-sky-ink/70">
          {invited
            ? "가족 책장에 초대받았어요! 내 이메일로 계정을 만들거나 로그인하면 바로 참여해요."
            : mode === "login"
              ? "내 계정으로 로그인해요. 가족이 같은 책장을 함께 봐요."
              : "내 이메일로 계정을 만들어요."}
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
        <Field label="이메일">
          <input className={inputClass} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="비밀번호" hint={mode === "signup" ? "6자 이상으로 정해요." : undefined}>
          <input
            className={inputClass}
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </Field>
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
        {info && <p className="text-sm font-semibold text-leaf">{info}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "잠시만요…" : mode === "login" ? "로그인" : "계정 만들기"}
        </Button>
        <div className="flex justify-between text-sm font-semibold text-sky-deep">
          <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(null); }}>
            {mode === "login" ? "처음이에요 (계정 만들기)" : "이미 계정이 있어요"}
          </button>
          {mode === "login" && (
            <button type="button" onClick={resetPassword} className="text-sky-ink/60">
              비밀번호를 잊었어요
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
