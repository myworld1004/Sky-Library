import Dexie, { type EntityTable } from "dexie";
import type { Child, Milestone, PointEntry, ReadingRecord, Settings } from "./types";

/**
 * 브라우저 IndexedDB 저장소 (우리 집 전용 MVP).
 * 나중에 Firebase로 옮길 때는 lib/repo.ts 의 함수 시그니처를 유지한 채 구현만 바꾼다.
 */
export class SkyDB extends Dexie {
  records!: EntityTable<ReadingRecord, "id">;
  children!: EntityTable<Child, "id">;
  settings!: EntityTable<Settings, "id">;
  points!: EntityTable<PointEntry, "id">;
  milestones!: EntityTable<Milestone, "id">;

  constructor(name = "sky-library") {
    super(name);
    this.version(1).stores({
      records: "id, childId, status, createdAt, [childId+status]",
      children: "id, createdAt",
      settings: "id",
      points: "id, childId, createdAt",
      milestones: "id, childId, threshold",
    });
  }
}

let instance: SkyDB | null = null;

export function getDB(): SkyDB {
  if (!instance) instance = new SkyDB();
  return instance;
}

/** 테스트용: 다른 DB 인스턴스로 교체 */
export function setDB(db: SkyDB) {
  instance = db;
}
