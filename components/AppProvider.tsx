"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase";
import { useChildren, useSettings } from "@/lib/hooks";
import type { Child, Settings } from "@/lib/types";
import { BottomNav } from "./BottomNav";
import { Celebration } from "./Celebration";
import { LoginScreen } from "./LoginScreen";
import { SetupScreen } from "./SetupScreen";

interface AppState {
  user: User;
  child: Child;
  settings: Settings;
  parentUnlocked: boolean;
  unlockParent: () => void;
  lockParent: () => void;
  toast: (message: string) => void;
}

const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

const PARENT_TIMEOUT_MS = 10 * 60 * 1000; // 부모 메뉴는 10분 뒤 자동으로 잠김

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center text-4xl" aria-label="불러오는 중">
      📚
    </div>
  );
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    if (!firebaseConfigured()) return;
    return onAuthStateChanged(getFirebaseAuth(), setUser);
  }, []);

  if (!firebaseConfigured()) {
    return (
      <main className="mx-auto max-w-md p-6 pt-20 text-center">
        <p className="text-5xl" aria-hidden>🔧</p>
        <h1 className="mt-4 text-xl font-extrabold">Firebase 설정이 필요해요</h1>
        <p className="mt-2 text-sky-ink/70">.env.local 에 NEXT_PUBLIC_FIREBASE_* 값을 넣어주세요. (README 참고)</p>
      </main>
    );
  }
  if (user === undefined) return <Splash />;
  if (user === null) return <LoginScreen />;
  // 계정이 바뀌면 구독을 새로 시작하도록 key 로 다시 그린다
  return (
    <FamilyApp key={user.uid} user={user}>
      {children}
    </FamilyApp>
  );
}

function FamilyApp({ user, children }: { user: User; children: React.ReactNode }) {
  const settings = useSettings();
  const kids = useChildren();

  // 부모 메뉴 잠금 해제 시각. 일정 시간이 지나면 자동으로 다시 잠근다
  const [unlockedAt, setUnlockedAt] = useState<number | null>(null);
  const parentUnlocked = unlockedAt !== null;
  const unlockParent = useCallback(() => setUnlockedAt(Date.now()), []);
  const lockParent = useCallback(() => setUnlockedAt(null), []);
  useEffect(() => {
    if (unlockedAt === null) return;
    const timer = setTimeout(() => setUnlockedAt(null), PARENT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [unlockedAt]);

  const [toastState, setToastState] = useState<{ message: string; key: number } | null>(null);
  const toast = useCallback((message: string) => setToastState({ message, key: Date.now() }), []);
  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => setToastState(null), 3000);
    return () => clearTimeout(timer);
  }, [toastState]);

  const child = kids?.[0];
  const value = useMemo(
    () => (settings && child ? { user, child, settings, parentUnlocked, unlockParent, lockParent, toast } : null),
    [user, settings, child, parentUnlocked, unlockParent, lockParent, toast],
  );

  if (settings === undefined || kids === undefined) return <Splash />;
  if (!value) return <SetupScreen />;

  return (
    <AppContext.Provider value={value}>
      <div className="pb-nav mx-auto min-h-dvh max-w-xl">{children}</div>
      <BottomNav />
      {!parentUnlocked && <Celebration childId={value.child.id} />}
      {toastState && (
        <div
          key={toastState.key}
          role="status"
          className="fixed inset-x-4 bottom-28 z-50 mx-auto max-w-md rounded-2xl bg-sky-ink px-4 py-3 text-center text-white shadow-lg"
        >
          {toastState.message}
        </div>
      )}
    </AppContext.Provider>
  );
}
