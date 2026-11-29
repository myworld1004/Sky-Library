import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { getDb, getFirebaseAuth } from "./firebase";
import { bookKey, newThresholds } from "./rewards";
import {
  DEFAULT_REWARD_POINTS,
  DEFAULT_REWARD_STEP,
  type Child,
  type Milestone,
  type PointEntry,
  type ReadingRecord,
  type Settings,
} from "./types";

/**
 * 저장소: Firestore 의 families/{가족 계정 uid}/… 아래에 모든 기록을 둔다.
 * 아이 폰과 엄마 폰이 같은 가족 계정으로 로그인하면 같은 책장을 실시간으로 본다.
 *
 *   families/{uid}/meta/settings        PIN·보상 규칙
 *   families/{uid}/children/{childId}   프로필 + 권수·잔액·지급한 구간
 *   families/{uid}/records/{id}         독서 기록 (표지 사진 포함)
 *   families/{uid}/points/{id}          포인트 장부 (추가만)
 *   families/{uid}/milestones/{childId_threshold}
 *   families/{uid}/readKeys/{childId_hash}  다시 읽은 책 판정용
 */

export function familyId(): string {
  const uid = getFirebaseAuth().currentUser?.uid;
  if (!uid) throw new Error("로그인이 필요해요.");
  return uid;
}

export const paths = {
  settings: () => doc(getDb(), "families", familyId(), "meta", "settings") as DocumentReference<Settings>,
  children: () => collection(getDb(), "families", familyId(), "children"),
  child: (id: string) => doc(getDb(), "families", familyId(), "children", id),
  records: () => collection(getDb(), "families", familyId(), "records"),
  record: (id: string) => doc(getDb(), "families", familyId(), "records", id),
  points: () => collection(getDb(), "families", familyId(), "points"),
  milestones: () => collection(getDb(), "families", familyId(), "milestones"),
  readKey: (id: string) => doc(getDb(), "families", familyId(), "readKeys", id),
};

const newId = () => crypto.randomUUID();

/** 서버 저장을 잠깐만 기다린다. 오프라인이면 폰에 먼저 저장되고 연결되면 자동으로 올라간다 */
function settle(write: Promise<void>, waitMs = 2000): Promise<void> {
  return Promise.race([write, new Promise<void>((r) => setTimeout(r, waitMs))]);
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPin(pin: string): Promise<string> {
  return sha256(`sky-library:${pin}`);
}

async function readKeyId(record: Pick<ReadingRecord, "childId" | "isbn" | "title" | "authors">) {
  return `${record.childId}_${(await sha256(bookKey(record))).slice(0, 40)}`;
}

export function isValidPin(pin: string) {
  return /^\d{4}$/.test(pin);
}

// ───────── 초기 설정 ─────────

export async function setup(input: { pin: string; nickname: string; avatar: string }) {
  if (!isValidPin(input.pin)) throw new Error("비밀번호는 숫자 4자리예요.");
  const nickname = input.nickname.trim();
  if (!nickname) throw new Error("아이 이름(별명)을 적어주세요.");
  const pinHash = await hashPin(input.pin);
  const existing = await getDocs(paths.children());
  const batch = writeBatch(getDb());
  batch.set(paths.settings(), { pinHash, rewardStep: DEFAULT_REWARD_STEP, rewardPoints: DEFAULT_REWARD_POINTS });
  if (existing.empty) {
    const id = newId();
    const child: Child = { id, nickname, avatar: input.avatar, createdAt: Date.now(), countedBooks: 0, balance: 0, achieved: [] };
    batch.set(paths.child(id), child);
  }
  await batch.commit();
}

export async function verifyPin(pin: string): Promise<boolean> {
  const snap = await getDoc(paths.settings());
  return snap.exists() && snap.data().pinHash === (await hashPin(pin));
}

export async function changePin(pin: string) {
  if (!isValidPin(pin)) throw new Error("비밀번호는 숫자 4자리예요.");
  await updateDoc(paths.settings(), { pinHash: await hashPin(pin) });
}

export async function updateRewardRule(rewardStep: number, rewardPoints: number) {
  if (!Number.isInteger(rewardStep) || rewardStep < 1) throw new Error("권수는 1 이상이어야 해요.");
  if (!Number.isInteger(rewardPoints) || rewardPoints < 0) throw new Error("포인트는 0 이상이어야 해요.");
  await updateDoc(paths.settings(), { rewardStep, rewardPoints });
}

export async function updateChild(id: string, patch: Pick<Child, "nickname" | "avatar">) {
  await updateDoc(paths.child(id), patch);
}

// ───────── 독서 기록 ─────────

export type NewRecordInput = Omit<ReadingRecord, "id" | "status" | "counted" | "createdAt" | "decidedAt">;

export async function addRecord(input: NewRecordInput): Promise<string> {
  const id = newId();
  const record: ReadingRecord = { ...input, id, status: "pending", counted: false, createdAt: Date.now(), decidedAt: null };
  await settle(setDoc(paths.record(id), record));
  return id;
}

export type EditableFields = Pick<
  ReadingRecord,
  "title" | "authors" | "publisher" | "publishedDate" | "summary" | "readDate" | "rating" | "review" | "coverPhoto" | "coverUrl"
>;

export async function updateRecord(id: string, patch: Partial<EditableFields>) {
  await settle(updateDoc(paths.record(id), patch));
}

/** 기록 삭제. 인정된 책이면 권수를 줄인다. 이미 받은 포인트·구간은 그대로. */
export async function deleteRecord(id: string) {
  const db = getDb();
  const recordRef = paths.record(id);
  const pre = await getDoc(recordRef);
  if (!pre.exists()) return;
  const keyRef = paths.readKey(await readKeyId(pre.data() as ReadingRecord));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(recordRef);
    if (!snap.exists()) return;
    const record = snap.data() as ReadingRecord;
    if (record.status === "approved" && record.counted) {
      const childRef = paths.child(record.childId);
      const [child, key] = await Promise.all([tx.get(childRef), tx.get(keyRef)]);
      if (child.exists()) tx.update(childRef, { countedBooks: Math.max(0, (child.data() as Child).countedBooks - 1) });
      if (key.exists() && key.data().recordId === id) tx.delete(keyRef);
    }
    tx.delete(recordRef);
  });
}

/**
 * 부모 '읽음 인정'. 다시 읽은 책이면 기록만 남기고 권수에 넣지 않는다.
 * 권수가 보상 구간(50·100·150…)에 닿으면 포인트를 지급하고 새 구간을 돌려준다.
 * 두 폰에서 동시에 눌러도 트랜잭션이라 한 번만 처리된다.
 */
export async function approveRecord(id: string): Promise<Milestone[]> {
  const db = getDb();
  const recordRef = paths.record(id);
  const pre = await getDoc(recordRef);
  if (!pre.exists()) throw new Error("기록을 찾을 수 없어요.");
  const keyRef = paths.readKey(await readKeyId(pre.data() as ReadingRecord));
  const settingsRef = paths.settings();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(recordRef);
    if (!snap.exists()) throw new Error("기록을 찾을 수 없어요.");
    const record = snap.data() as ReadingRecord;
    if (record.status === "approved") return [];

    const childRef = paths.child(record.childId);
    const [childSnap, settingsSnap, keySnap] = await Promise.all([tx.get(childRef), tx.get(settingsRef), tx.get(keyRef)]);
    if (!childSnap.exists()) throw new Error("아이 프로필을 찾을 수 없어요.");
    const child = childSnap.data() as Child;
    const settings = settingsSnap.data();
    const step = settings?.rewardStep ?? DEFAULT_REWARD_STEP;
    const points = settings?.rewardPoints ?? DEFAULT_REWARD_POINTS;

    const counted = !keySnap.exists();
    const now = Date.now();
    tx.update(recordRef, { status: "approved", counted, decidedAt: now });
    if (!counted) return [];

    tx.set(keyRef, { recordId: id });
    const countedBooks = child.countedBooks + 1;
    const created: Milestone[] = newThresholds(countedBooks, step, child.achieved).map((threshold) => ({
      id: `${record.childId}_${threshold}`,
      childId: record.childId,
      threshold,
      points,
      achievedAt: now,
      celebrated: false,
    }));
    for (const m of created) {
      tx.set(doc(paths.milestones(), m.id), m);
      const entry: PointEntry = { id: newId(), childId: record.childId, amount: points, kind: "milestone", reason: `${m.threshold}권 달성 보상`, createdAt: now };
      tx.set(doc(paths.points(), entry.id), entry);
    }
    tx.update(childRef, {
      countedBooks,
      balance: child.balance + points * created.length,
      achieved: [...child.achieved, ...created.map((m) => m.threshold)],
    });
    return created;
  });
}

export async function rejectRecord(id: string) {
  const db = getDb();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(paths.record(id));
    if (!snap.exists() || (snap.data() as ReadingRecord).status === "approved") return;
    tx.update(paths.record(id), { status: "rejected", counted: false, decidedAt: Date.now() });
  });
}

// ───────── 포인트 ─────────

/** 가족 내 보상 교환으로 포인트 사용 (부모만). 잔액보다 많이 쓸 수 없다. */
export async function spendPoints(childId: string, amount: number, reason: string) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("사용할 포인트를 숫자로 적어주세요.");
  const memo = reason.trim();
  if (!memo) throw new Error("무엇으로 바꿨는지 적어주세요.");
  const childRef = paths.child(childId);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(childRef);
    const current = snap.exists() ? (snap.data() as Child).balance : 0;
    if (amount > current) throw new Error(`잔액(${current.toLocaleString()}P)보다 많이 쓸 수 없어요.`);
    const entry: PointEntry = { id: newId(), childId, amount: -amount, kind: "spend", reason: memo, createdAt: Date.now() };
    tx.set(doc(paths.points(), entry.id), entry);
    tx.update(childRef, { balance: current - amount });
  });
}

export async function markCelebrated(ids: string[]) {
  const batch = writeBatch(getDb());
  for (const id of ids) batch.update(doc(paths.milestones(), id), { celebrated: true });
  await batch.commit();
}
