import { getDB } from "./db";
import { balanceOf, bookKey, newThresholds } from "./rewards";
import {
  DEFAULT_REWARD_POINTS,
  DEFAULT_REWARD_STEP,
  type Child,
  type Milestone,
  type PointEntry,
  type ReadingRecord,
  type Settings,
} from "./types";

const newId = () => crypto.randomUUID();

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`sky-library:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isValidPin(pin: string) {
  return /^\d{4}$/.test(pin);
}

// ───────── 초기 설정 ─────────

export async function getSettings(): Promise<Settings | undefined> {
  return getDB().settings.get("main");
}

export async function getChild(): Promise<Child | undefined> {
  return getDB().children.orderBy("createdAt").first();
}

export async function setup(input: { pin: string; nickname: string; avatar: string }) {
  if (!isValidPin(input.pin)) throw new Error("비밀번호는 숫자 4자리예요.");
  const nickname = input.nickname.trim();
  if (!nickname) throw new Error("아이 이름(별명)을 적어주세요.");
  const db = getDB();
  const pinHash = await hashPin(input.pin);
  await db.transaction("rw", db.settings, db.children, async () => {
    await db.settings.put({
      id: "main",
      pinHash,
      rewardStep: DEFAULT_REWARD_STEP,
      rewardPoints: DEFAULT_REWARD_POINTS,
    });
    if ((await db.children.count()) === 0) {
      await db.children.add({ id: newId(), nickname, avatar: input.avatar, createdAt: Date.now() });
    }
  });
}

export async function verifyPin(pin: string): Promise<boolean> {
  const settings = await getSettings();
  return !!settings && settings.pinHash === (await hashPin(pin));
}

export async function changePin(pin: string) {
  if (!isValidPin(pin)) throw new Error("비밀번호는 숫자 4자리예요.");
  await getDB().settings.update("main", { pinHash: await hashPin(pin) });
}

export async function updateRewardRule(rewardStep: number, rewardPoints: number) {
  if (!Number.isInteger(rewardStep) || rewardStep < 1) throw new Error("권수는 1 이상이어야 해요.");
  if (!Number.isInteger(rewardPoints) || rewardPoints < 0) throw new Error("포인트는 0 이상이어야 해요.");
  await getDB().settings.update("main", { rewardStep, rewardPoints });
}

export async function updateChild(id: string, patch: Pick<Child, "nickname" | "avatar">) {
  await getDB().children.update(id, patch);
}

// ───────── 독서 기록 ─────────

export type NewRecordInput = Omit<
  ReadingRecord,
  "id" | "status" | "counted" | "createdAt" | "decidedAt"
>;

export async function addRecord(input: NewRecordInput): Promise<string> {
  const id = newId();
  await getDB().records.add({
    ...input,
    id,
    status: "pending",
    counted: false,
    createdAt: Date.now(),
    decidedAt: null,
  });
  return id;
}

export type EditableFields = Pick<
  ReadingRecord,
  | "title"
  | "authors"
  | "publisher"
  | "publishedDate"
  | "summary"
  | "readDate"
  | "rating"
  | "review"
  | "coverBlob"
  | "coverUrl"
>;

export async function updateRecord(id: string, patch: Partial<EditableFields>) {
  await getDB().records.update(id, patch);
}

/** 기록 삭제. 이미 받은 포인트·구간은 그대로 둔다(다시 등록해도 같은 구간은 재지급 안 됨). */
export async function deleteRecord(id: string) {
  await getDB().records.delete(id);
}

export async function countedBooks(childId: string): Promise<number> {
  return getDB()
    .records.where("[childId+status]")
    .equals([childId, "approved"])
    .filter((r) => r.counted)
    .count();
}

/**
 * 부모 '읽음 인정'. 다시 읽은 책이면 기록만 남기고 권수에 넣지 않는다.
 * 권수가 보상 구간(50·100·150…)에 닿으면 포인트를 지급하고 새 구간을 돌려준다.
 */
export async function approveRecord(id: string): Promise<Milestone[]> {
  const db = getDB();
  return db.transaction("rw", [db.records, db.settings, db.points, db.milestones], async () => {
    const record = await db.records.get(id);
    if (!record) throw new Error("기록을 찾을 수 없어요.");
    if (record.status === "approved") return [];

    const settings = await db.settings.get("main");
    const step = settings?.rewardStep ?? DEFAULT_REWARD_STEP;
    const points = settings?.rewardPoints ?? DEFAULT_REWARD_POINTS;

    const key = bookKey(record);
    const alreadyRead = await db.records
      .where("[childId+status]")
      .equals([record.childId, "approved"])
      .filter((r) => r.counted && bookKey(r) === key)
      .count();

    const now = Date.now();
    await db.records.update(id, { status: "approved", counted: alreadyRead === 0, decidedAt: now });

    const count = await db.records
      .where("[childId+status]")
      .equals([record.childId, "approved"])
      .filter((r) => r.counted)
      .count();
    const achieved = (await db.milestones.where("childId").equals(record.childId).toArray()).map(
      (m) => m.threshold,
    );

    const created: Milestone[] = [];
    for (const threshold of newThresholds(count, step, achieved)) {
      const milestone: Milestone = {
        id: `${record.childId}:${threshold}`,
        childId: record.childId,
        threshold,
        points,
        achievedAt: now,
        celebrated: false,
      };
      await db.milestones.add(milestone);
      await db.points.add({
        id: newId(),
        childId: record.childId,
        amount: points,
        kind: "milestone",
        reason: `${threshold}권 달성 보상`,
        createdAt: now,
      });
      created.push(milestone);
    }
    return created;
  });
}

export async function rejectRecord(id: string) {
  await getDB().records.update(id, { status: "rejected", counted: false, decidedAt: Date.now() });
}

// ───────── 포인트 ─────────

export async function pointEntries(childId: string): Promise<PointEntry[]> {
  return getDB().points.where("childId").equals(childId).reverse().sortBy("createdAt");
}

export async function balance(childId: string): Promise<number> {
  return balanceOf(await getDB().points.where("childId").equals(childId).toArray());
}

/** 가족 내 보상 교환으로 포인트 사용 (부모만). 잔액보다 많이 쓸 수 없다. */
export async function spendPoints(childId: string, amount: number, reason: string) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("사용할 포인트를 숫자로 적어주세요.");
  const memo = reason.trim();
  if (!memo) throw new Error("무엇으로 바꿨는지 적어주세요.");
  const db = getDB();
  await db.transaction("rw", db.points, async () => {
    const current = balanceOf(await db.points.where("childId").equals(childId).toArray());
    if (amount > current) throw new Error(`잔액(${current.toLocaleString()}P)보다 많이 쓸 수 없어요.`);
    await db.points.add({
      id: newId(),
      childId,
      amount: -amount,
      kind: "spend",
      reason: memo,
      createdAt: Date.now(),
    });
  });
}

export async function markCelebrated(ids: string[]) {
  const db = getDB();
  await db.transaction("rw", db.milestones, async () => {
    for (const id of ids) await db.milestones.update(id, { celebrated: true });
  });
}
