"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDB } from "@/lib/db";
import type { Child, Settings } from "@/lib/types";
import { BottomNav } from "./BottomNav";
import { Celebration } from "./Celebration";
import { SetupScreen } from "./SetupScreen";

interface AppState {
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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const boot = useLiveQuery(async () => {
    const db = getDB();
    const [settings, child] = await Promise.all([
      db.settings.get("main"),
      db.children.orderBy("createdAt").first(),
    ]);
    return { settings, child };
  });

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

  const value = useMemo(
    () =>
      boot?.settings && boot.child
        ? { child: boot.child, settings: boot.settings, parentUnlocked, unlockParent, lockParent, toast }
        : null,
    [boot, parentUnlocked, unlockParent, lockParent, toast],
  );

  if (boot === undefined) {
    return <div className="grid min-h-dvh place-items-center text-4xl" aria-label="불러오는 중">📚</div>;
  }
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
