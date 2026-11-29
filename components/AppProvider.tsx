"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase";
import { FAMILY_LOST, useChildren, useSettings } from "@/lib/hooks";
import { resolveFamily, setFamily } from "@/lib/repo";
import type { Child, Settings } from "@/lib/types";
import { BottomNav } from "./BottomNav";
import { ChildPicker } from "./ChildPicker";
import { Celebration } from "./Celebration";
import { FamilyStart } from "./FamilyStart";
import { LoginScreen } from "./LoginScreen";
import { SetupScreen } from "./SetupScreen";

interface AppState {
  user: User;
  familyId: string;
  /** 가족에서 나가거나 내보내졌을 때 처음 화면으로 */
  resetFamily: () => void;
  /** 지금 이 폰에서 보고 있는 아이 */
  child: Child;
  kids: Child[];
  selectChild: (id: string) => void;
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

function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장이 막힌 브라우저에서는 이번 실행 동안만 기억
  }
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
  // 계정이 바뀌면 처음부터 다시 그린다
  return (
    <FamilyGate key={user.uid} user={user}>
      {children}
    </FamilyGate>
  );
}

/** 로그인한 사람이 어느 가족 책장을 쓰는지 찾는다 */
function FamilyGate({ user, children }: { user: User; children: React.ReactNode }) {
  const [fid, setFid] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    resolveFamily().then(
      (id) => {
        if (!alive) return;
        setFamily(id);
        setFid(id);
      },
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const choose = useCallback((id: string | null) => {
    setFamily(id);
    setFid(id);
  }, []);
  const reset = useCallback(() => choose(null), [choose]);

  if (error) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6 pt-24 text-center">
        <p className="text-5xl" aria-hidden>📶</p>
        <p className="font-bold">책장을 불러오지 못했어요. 인터넷 연결을 확인해주세요.</p>
        <button className="rounded-2xl bg-sky-main px-5 py-3 font-bold text-white" onClick={() => { setError(false); setAttempt((n) => n + 1); }}>
          다시 시도
        </button>
      </main>
    );
  }
  if (fid === undefined) return <Splash />;
  if (fid === null) return <FamilyStart onReady={choose} />;
  return (
    <FamilyApp key={fid} user={user} familyId={fid} resetFamily={reset}>
      {children}
    </FamilyApp>
  );
}

function FamilyApp({
  user,
  familyId,
  resetFamily,
  children,
}: {
  user: User;
  familyId: string;
  resetFamily: () => void;
  children: React.ReactNode;
}) {
  const settings = useSettings();
  const kids = useChildren();

  useEffect(() => {
    window.addEventListener(FAMILY_LOST, resetFamily);
    return () => window.removeEventListener(FAMILY_LOST, resetFamily);
  }, [resetFamily]);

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

  // 이 폰에서 볼 아이 (폰마다 기억). 아이가 한 명이면 자동 선택
  const storageKey = `sky:child:${familyId}`;
  const [chosenId, setChosenId] = useState<string | null>(() => readLocal(storageKey));
  const selectChild = useCallback(
    (id: string) => {
      writeLocal(storageKey, id);
      setChosenId(id);
    },
    [storageKey],
  );
  // 아이가 한 명일 때 보던 아이를 기억해 두면, 둘째를 추가해도 이 폰은 계속 그 아이를 보여준다
  const onlyKid = kids?.length === 1 ? kids[0].id : null;
  useEffect(() => {
    if (onlyKid) writeLocal(storageKey, onlyKid);
  }, [onlyKid, storageKey]);
  const rememberedId = chosenId ?? onlyKid ?? readLocal(storageKey);
  const child = kids?.find((k) => k.id === rememberedId) ?? (kids?.length === 1 ? kids[0] : undefined);

  const value = useMemo(
    () =>
      settings && child && kids
        ? { user, familyId, resetFamily, child, kids, selectChild, settings, parentUnlocked, unlockParent, lockParent, toast }
        : null,
    [user, familyId, resetFamily, settings, child, kids, selectChild, parentUnlocked, unlockParent, lockParent, toast],
  );

  if (settings === undefined || kids === undefined) return <Splash />;
  if (settings && kids.length > 1 && !child) return <ChildPicker kids={kids} onPick={selectChild} />;
  // 책장을 만드는 도중 끊겼다면 설정을 마저 한다 (저장되면 실시간으로 화면이 바뀜)
  if (!value) return <SetupScreen onCreated={() => {}} />;

  return (
    <AppContext.Provider value={value}>
      <div className="pb-nav mx-auto min-h-dvh max-w-xl">{children}</div>
      <BottomNav />
      {!parentUnlocked && <Celebration childId={value.child.id} />}
      {toastState && (
        <div
          key={toastState.key}
          role="status"
          className="fixed inset-x-4 bottom-28 z-[45] mx-auto max-w-md rounded-2xl bg-sky-ink px-4 py-3 text-center text-white shadow-lg"
        >
          {toastState.message}
        </div>
      )}
    </AppContext.Provider>
  );
}
