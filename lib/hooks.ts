"use client";

import {
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentReference,
  type Query,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { paths } from "./repo";
import type { Child, Milestone, PointEntry, ReadingRecord } from "./types";

export const FAMILY_LOST = "sky:family-lost";

/** Firestore 문서/쿼리를 실시간으로 구독한다. 첫 응답 전에는 undefined */
function useLive<T>(make: () => Query | DocumentReference | null, key: string, map: (snap: unknown) => T): T | undefined {
  const [state, setState] = useState<{ key: string; value: T } | undefined>(undefined);
  useEffect(() => {
    const target = make();
    if (!target) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 문서·쿼리 공용 구독
    return onSnapshot(target as any, (snap: unknown) => setState({ key, value: map(snap) }), (err) => {
      // 가족에서 내보내지면 접근이 거부된다 → 처음 화면으로 돌아가게 알림
      if (err.code === "permission-denied") window.dispatchEvent(new Event(FAMILY_LOST));
      else console.error("실시간 구독 오류", err);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key 가 바뀔 때만 다시 구독
  }, [key]);
  return state?.key === key ? state.value : undefined;
}

type QuerySnap = { docs: { data(): unknown }[] };
const rows = <T,>(snap: unknown) => (snap as QuerySnap).docs.map((d) => d.data() as T);

export function useRecords(childId: string) {
  return useLive(() => query(paths.records(), where("childId", "==", childId)), `records:${childId}`, rows<ReadingRecord>);
}

export function useRecordsByStatus(childId: string, status: ReadingRecord["status"]) {
  return useLive(
    () => query(paths.records(), where("childId", "==", childId), where("status", "==", status)),
    `records:${childId}:${status}`,
    rows<ReadingRecord>,
  );
}

export function usePoints(childId: string) {
  return useLive(
    () => query(paths.points(), where("childId", "==", childId)),
    `points:${childId}`,
    (snap) => rows<PointEntry>(snap).sort((a, b) => b.createdAt - a.createdAt),
  );
}

export function useMilestones(childId: string) {
  return useLive(
    () => query(paths.milestones(), where("childId", "==", childId)),
    `milestones:${childId}`,
    (snap) => rows<Milestone>(snap).sort((a, b) => a.threshold - b.threshold),
  );
}

export function useChildren() {
  return useLive(() => query(paths.children(), orderBy("createdAt")), "children", rows<Child>);
}

type DocSnap = { exists(): boolean; data(): unknown };

/** 설정 문서. 없으면 null (처음 설정 전) */
export function useSettings() {
  return useLive(() => paths.settings(), "settings", (snap) => {
    const s = snap as DocSnap;
    return s.exists() ? (s.data() as import("./types").Settings) : null;
  });
}

export function useMembers() {
  return useLive(
    () => query(paths.members()),
    "members",
    (snap) => rows<import("./repo").Member>(snap).sort((a, b) => a.joinedAt - b.joinedAt),
  );
}

/** 모든 아이의 기록 중 한 상태 (부모 메뉴의 인정 대기 등) */
export function useAllRecordsByStatus(status: ReadingRecord["status"]) {
  return useLive(() => query(paths.records(), where("status", "==", status)), `records:all:${status}`, rows<ReadingRecord>);
}

/** 책장 주인 uid (주인 정보가 없는 예전 책장은 가족 ID) */
export function useOwnerUid(familyId: string) {
  return useLive(() => paths.familyMeta(), `owner:${familyId}`, (snap) => {
    const d = snap as DocSnap;
    return d.exists() ? ((d.data() as { ownerUid: string }).ownerUid) : familyId;
  });
}
