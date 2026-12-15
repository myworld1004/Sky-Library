import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import {
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import { getDb, getFirebaseAuth } from "./firebase";
import { hatchesDue, pickSpecies } from "./monsters";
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
 * 저장소: Firestore 의 families/{가족 ID}/… 아래에 모든 기록을 둔다.
 * 가족 ID = 책장을 처음 만든 사람의 uid. 다른 가족은 초대 코드로 들어와 members 에 등록된다.
 *
 *   users/{uid}                         내가 속한 가족 ID
 *   invites/{code}                      초대 코드 (7일 유효)
 *   families/{fid}/members/{uid}        가족 구성원 (이메일·참여일)
 *   families/{uid}/meta/settings        PIN·보상 규칙
 *   families/{uid}/children/{childId}   프로필 + 권수·잔액·지급한 구간
 *   families/{uid}/records/{id}         독서 기록 (표지 사진 포함)
 *   families/{uid}/points/{id}          포인트 장부 (추가만)
 *   families/{uid}/milestones/{childId_threshold}
 *   families/{uid}/readKeys/{childId_hash}  다시 읽은 책 판정용
 */

let currentFamily: string | null = null;

/** 로그인 후 어느 가족 책장을 볼지 정한다 (AppProvider 가 호출) */
export function setFamily(id: string | null) {
  currentFamily = id;
}

export function familyId(): string {
  if (!currentFamily) throw new Error("가족 책장이 정해지지 않았어요.");
  return currentFamily;
}

function me() {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error("로그인이 필요해요.");
  return user;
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
  members: () => collection(getDb(), "families", familyId(), "members"),
  readKeys: () => collection(getDb(), "families", familyId(), "readKeys"),
  familyMeta: () => doc(getDb(), "families", familyId(), "meta", "family"),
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

export type NewRecordInput = Omit<ReadingRecord, "id" | "status" | "counted" | "createdAt" | "decidedAt" | "decidedBy">;

export async function addRecord(input: NewRecordInput): Promise<string> {
  const id = newId();
  const record: ReadingRecord = { ...input, id, status: "pending", counted: false, createdAt: Date.now(), decidedAt: null, decidedBy: null };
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
    tx.update(recordRef, { status: "approved", counted, decidedAt: now, decidedBy: me().email ?? "" });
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
    // 책 몬스터: 앱에서 인정된 책 5권마다 알이 깨어난다 (시작 권수는 제외)
    const monsters = { ...(child.monsters ?? {}) };
    const hatchedBefore = child.hatched ?? 0;
    const newFriends: string[] = [];
    for (let i = hatchesDue(countedBooks - (child.startingBooks ?? 0), hatchedBefore); i > 0; i--) {
      const id = pickSpecies(monsters);
      monsters[id] = (monsters[id] ?? 0) + 1;
      newFriends.push(id);
    }
    tx.update(childRef, {
      countedBooks,
      balance: child.balance + points * created.length,
      achieved: [...child.achieved, ...created.map((m) => m.threshold)],
      ...(newFriends.length
        ? { monsters, hatched: hatchedBefore + newFriends.length, unseenHatches: [...(child.unseenHatches ?? []), ...newFriends] }
        : {}),
    });
    return created;
  });
}

export async function rejectRecord(id: string) {
  const db = getDb();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(paths.record(id));
    if (!snap.exists() || (snap.data() as ReadingRecord).status === "approved") return;
    tx.update(paths.record(id), { status: "rejected", counted: false, decidedAt: Date.now(), decidedBy: me().email ?? "" });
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
    const entry: PointEntry = { id: newId(), childId, amount: -amount, kind: "spend", reason: memo, createdAt: Date.now(), by: me().email ?? "" };
    tx.set(doc(paths.points(), entry.id), entry);
    tx.update(childRef, { balance: current - amount });
  });
}

export async function markCelebrated(ids: string[]) {
  const batch = writeBatch(getDb());
  for (const id of ids) batch.update(doc(paths.milestones(), id), { celebrated: true });
  await batch.commit();
}

// ───────── 가족 구성원·초대 ─────────

export interface Member {
  uid: string;
  email: string;
  joinedAt: number;
  inviteCode: string | null;
}

export interface Invite {
  code: string;
  familyId: string;
  createdBy: string;
  expiresAt: number;
}

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0·O·1·I 제외

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function registerMember(fid: string, inviteCode: string | null) {
  const user = me();
  const member: Member = { uid: user.uid, email: user.email ?? "", joinedAt: Date.now(), inviteCode };
  await setDoc(doc(getDb(), "families", fid, "members", user.uid), member);
  await setDoc(doc(getDb(), "users", user.uid), { familyId: fid });
}

function familyMetaRef(fid: string) {
  return doc(getDb(), "families", fid, "meta", "family");
}

/** 책장 주인 uid. 주인 정보가 없는 예전 책장은 처음 만든 사람(가족 ID)이 주인 */
export async function ownerOf(fid: string): Promise<string> {
  const meta = await getDoc(familyMetaRef(fid));
  return meta.exists() ? (meta.data().ownerUid as string) : fid;
}

/**
 * 로그인한 사람의 가족 ID 찾기. 없으면 null (새로 만들거나 초대 코드로 참여해야 함).
 * 초대 기능 전에 만든 책장(가족 ID = 내 uid)도 그대로 이어서 쓴다.
 */
export async function resolveFamily(): Promise<string | null> {
  const user = me();
  const db = getDb();
  const mine = await getDoc(doc(db, "users", user.uid));
  if (mine.exists()) {
    const fid = mine.data().familyId as string;
    try {
      const member = await getDoc(doc(db, "families", fid, "members", user.uid));
      if (!member.exists()) return null;
      await syncMyMember(fid, member.data() as Member);
      return fid;
    } catch {
      return null; // 가족에서 빠졌으면 읽기가 거부된다
    }
  }
  // 초대 기능 전에 만든 책장: 내 uid 로 된 책장이 있으면 구성원으로 등록하고 이어서 쓴다
  const settingsRef = doc(db, "families", user.uid, "meta", "settings");
  const legacy = await getDoc(settingsRef).catch(() => null);
  if (legacy?.exists()) {
    await registerMember(user.uid, null);
    await syncMyMember(user.uid, { uid: user.uid, email: user.email ?? "", joinedAt: 0, inviteCode: null });
    return user.uid;
  }
  if (legacy === null) {
    try {
      await setDoc(doc(db, "families", user.uid, "members", user.uid), {
        uid: user.uid, email: user.email ?? "", joinedAt: Date.now(), inviteCode: null,
      } satisfies Member);
      if ((await getDoc(settingsRef)).exists()) {
        await setDoc(doc(db, "users", user.uid), { familyId: user.uid });
        await syncMyMember(user.uid, { uid: user.uid, email: user.email ?? "", joinedAt: 0, inviteCode: null });
        return user.uid;
      }
      await deleteDoc(doc(db, "families", user.uid, "members", user.uid));
    } catch {
      // 주인을 넘기고 나간 책장 등: 들어갈 수 없음
    }
  }
  return null;
}

/** 내 구성원 정보(이메일)를 최신으로, 주인 정보가 없는 예전 책장은 주인 기록 */
async function syncMyMember(fid: string, member: Member) {
  const user = me();
  if (user.email && member.email !== user.email) {
    await updateDoc(doc(getDb(), "families", fid, "members", user.uid), { email: user.email });
  }
  if (fid === user.uid && !(await getDoc(familyMetaRef(fid))).exists()) {
    await setDoc(familyMetaRef(fid), { ownerUid: user.uid }).catch(() => {});
  }
}

/** 새 가족 책장 만들기: 가족 ID = 내 uid, 주인 = 나 */
export async function createFamily(input: { pin: string; nickname: string; avatar: string }): Promise<string> {
  const uid = me().uid;
  setFamily(uid);
  await registerMember(uid, null);
  await setDoc(familyMetaRef(uid), { ownerUid: uid });
  await setup(input);
  return uid;
}

/** 초대 코드로 가족 책장에 들어가기 */
export async function joinFamily(rawCode: string): Promise<string> {
  const code = normalizeCode(rawCode);
  if (code.length !== 8) throw new Error("초대 코드 8자리를 확인해주세요.");
  const snap = await getDoc(doc(getDb(), "invites", code)).catch(() => null);
  if (!snap?.exists()) throw new Error("없는 초대 코드예요. 다시 확인해주세요.");
  const invite = snap.data() as Invite;
  if (invite.expiresAt < Date.now()) throw new Error("기간이 지난 초대 코드예요. 새 코드를 받아주세요.");
  await registerMember(invite.familyId, code);
  return invite.familyId;
}

/** 초대 코드 만들기 (7일 유효, 여러 명이 같은 코드로 들어올 수 있음) */
export async function createInvite(): Promise<Invite> {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  const invite: Invite = { code, familyId: familyId(), createdBy: me().email ?? "", expiresAt: Date.now() + INVITE_TTL_MS };
  await setDoc(doc(getDb(), "invites", code), invite);
  return invite;
}

/** 가족에서 내보내기 (주인만, 주인 자신은 내보낼 수 없음) */
export async function removeMember(uid: string) {
  const owner = await ownerOf(familyId());
  if (me().uid !== owner) throw new Error("책장 주인만 내보낼 수 있어요.");
  if (uid === owner) throw new Error("책장 주인은 내보낼 수 없어요.");
  await deleteDoc(doc(paths.members(), uid));
}

/** 내가 이 가족 책장에서 나가기 (주인은 먼저 주인을 넘겨야 함) */
export async function leaveFamily() {
  const user = me();
  const fid = familyId();
  if ((await ownerOf(fid)) === user.uid) throw new Error("책장 주인은 나갈 수 없어요. 먼저 다른 가족에게 주인을 넘겨주세요.");
  await deleteDoc(doc(getDb(), "families", fid, "members", user.uid));
  await deleteDoc(doc(getDb(), "users", user.uid));
}

/** 책장 주인 넘기기 (주인만) */
export async function transferOwnership(toUid: string) {
  const fid = familyId();
  if ((await ownerOf(fid)) !== me().uid) throw new Error("책장 주인만 넘길 수 있어요.");
  if (!(await getDoc(doc(paths.members(), toUid))).exists()) throw new Error("가족 구성원에게만 넘길 수 있어요.");
  await setDoc(familyMetaRef(fid), { ownerUid: toUid });
}

// ───────── 내 계정 ─────────

async function reauth(password: string) {
  const user = me();
  if (!user.email) throw new Error("이메일 계정이 아니에요.");
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "auth/too-many-requests") throw new Error("잠시 뒤에 다시 해주세요.");
    throw new Error("지금 비밀번호가 맞지 않아요.");
  }
}

export async function changePassword(current: string, next: string) {
  if (next.length < 6) throw new Error("새 비밀번호는 6자 이상으로 해주세요.");
  if (next === current) throw new Error("지금과 다른 비밀번호로 정해주세요.");
  await reauth(current);
  await updatePassword(me(), next);
}

/** 새 이메일로 확인 메일을 보낸다. 메일의 링크를 누르면 그때 바뀐다 */
export async function changeEmail(current: string, newEmail: string) {
  const email = newEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("이메일 주소를 확인해주세요.");
  if (email === me().email) throw new Error("지금과 같은 이메일이에요.");
  await reauth(current);
  try {
    await verifyBeforeUpdateEmail(me(), email);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "auth/email-already-in-use") throw new Error("이미 다른 계정이 쓰는 이메일이에요.");
    if (code === "auth/invalid-email") throw new Error("이메일 주소를 확인해주세요.");
    throw new Error("확인 메일을 보내지 못했어요. 잠시 뒤에 다시 해주세요.");
  }
}

export type DeletePlan = { kind: "member" } | { kind: "owner-alone" } | { kind: "owner-with-family"; others: number };

/** 탈퇴하면 어떻게 되는지 */
export async function planAccountDeletion(): Promise<DeletePlan> {
  const fid = familyId();
  const uid = me().uid;
  if ((await ownerOf(fid)) !== uid) return { kind: "member" };
  const members = await getDocs(paths.members());
  const others = members.docs.filter((d) => d.id !== uid).length;
  return others ? { kind: "owner-with-family", others } : { kind: "owner-alone" };
}

/**
 * 계정 탈퇴. 구성원이면 책장에서 나가고, 혼자 쓰는 주인이면 책장 기록을 모두 지운 뒤 계정을 지운다.
 * 다른 가족이 있는 주인은 먼저 주인을 넘겨야 한다.
 */
export async function deleteAccount(password: string) {
  await reauth(password);
  const plan = await planAccountDeletion();
  const db = getDb();
  const user = me();
  const fid = familyId();
  if (plan.kind === "owner-with-family") throw new Error("다른 가족이 있어요. 먼저 주인을 넘겨주세요.");
  if (plan.kind === "member") {
    await deleteDoc(doc(db, "families", fid, "members", user.uid));
  } else {
    const cols = ["records", "points", "milestones", "readKeys", "children"];
    const snaps = await Promise.all(cols.map((c) => getDocs(collection(db, "families", fid, c))));
    const refs = [...snaps.flatMap((s) => s.docs.map((d) => d.ref)), paths.settings()];
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(familyMetaRef(fid));
    await deleteDoc(doc(db, "families", fid, "members", user.uid));
  }
  await deleteDoc(doc(db, "users", user.uid));
  setFamily(null);
  await deleteUser(user);
}

// ───────── 아이 여러 명 ─────────

export async function addChild(input: { nickname: string; avatar: string }): Promise<string> {
  const nickname = input.nickname.trim();
  if (!nickname) throw new Error("아이 이름(별명)을 적어주세요.");
  const existing = await getDocs(paths.children());
  if (existing.docs.some((d) => (d.data() as Child).nickname === nickname)) {
    throw new Error("같은 이름의 아이가 이미 있어요.");
  }
  const id = newId();
  const child: Child = { id, nickname, avatar: input.avatar, createdAt: Date.now(), countedBooks: 0, balance: 0, achieved: [] };
  await setDoc(paths.child(id), child);
  return id;
}

// ───────── 내보내기 ─────────

/** 가족 책장의 모든 기록 (내보내기·백업용). PIN 은 넣지 않는다 */
export async function loadEverything(): Promise<import("./export").Backup> {
  const [settings, children, records, points, milestones] = await Promise.all([
    getDoc(paths.settings()),
    getDocs(paths.children()),
    getDocs(paths.records()),
    getDocs(paths.points()),
    getDocs(paths.milestones()),
  ]);
  const s = settings.data();
  return {
    app: "sky-library",
    version: 1,
    exportedAt: new Date().toISOString(),
    familyId: familyId(),
    settings: s ? { rewardStep: s.rewardStep, rewardPoints: s.rewardPoints } : null,
    children: children.docs.map((d) => d.data() as Child),
    records: records.docs.map((d) => d.data() as ReadingRecord),
    points: points.docs.map((d) => d.data() as PointEntry),
    milestones: milestones.docs.map((d) => d.data() as Milestone),
  };
}

// ───────── 복원 ─────────

export interface RestorePlan {
  exportedAt: string;
  children: Child[];
  records: ReadingRecord[];
  points: PointEntry[];
  milestones: Milestone[];
  /** 지금 책장에 이미 있어서 건너뛰는 수 */
  skipped: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

/** 백업 파일 내용 확인. 이상하면 무엇이 문제인지 알려주는 오류 */
export function parseBackup(text: string): import("./export").Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("백업 파일을 읽을 수 없어요. ‘SkyLibrary_전체백업’ 파일을 골라주세요.");
  }
  if (!isObj(data) || data.app !== "sky-library") throw new Error("Sky Library 백업 파일이 아니에요.");
  if (data.version !== 1) throw new Error("이 앱에서 열 수 없는 백업 버전이에요.");
  const { children, records, points, milestones } = data;
  if (![children, records, points, milestones].every(Array.isArray)) throw new Error("백업 파일이 손상됐어요.");
  const okChild = (c: unknown) => isObj(c) && str(c.id) && str(c.nickname) && num(c.createdAt);
  const okRecord = (r: unknown) => isObj(r) && str(r.id) && str(r.childId) && str(r.title) && Array.isArray(r.authors) && str(r.status);
  const okPoint = (p: unknown) => isObj(p) && str(p.id) && str(p.childId) && num(p.amount) && str(p.reason) && num(p.createdAt);
  const okMilestone = (m: unknown) => isObj(m) && str(m.id) && str(m.childId) && num(m.threshold) && num(m.points);
  if (
    !(children as unknown[]).every(okChild) ||
    !(records as unknown[]).every(okRecord) ||
    !(points as unknown[]).every(okPoint) ||
    !(milestones as unknown[]).every(okMilestone)
  ) {
    throw new Error("백업 파일이 손상됐어요.");
  }
  const ids = new Set((children as Child[]).map((c) => c.id));
  const orphan = [...(records as ReadingRecord[]), ...(points as PointEntry[]), ...(milestones as Milestone[])].some((x) => !ids.has(x.childId));
  if (orphan) throw new Error("백업 파일이 손상됐어요. (아이 정보가 빠져 있어요)");
  return data as unknown as import("./export").Backup;
}

/** 백업에 있는데 지금 책장에 없는 것만 고른다 (지금 기록은 건드리지 않음) */
export async function planRestore(backup: import("./export").Backup): Promise<RestorePlan> {
  const [children, records, points, milestones] = await Promise.all([
    getDocs(paths.children()),
    getDocs(paths.records()),
    getDocs(paths.points()),
    getDocs(paths.milestones()),
  ]);
  const has = (snap: typeof children) => new Set(snap.docs.map((d) => d.id));
  const [c, r, p, m] = [has(children), has(records), has(points), has(milestones)];
  const plan: RestorePlan = {
    exportedAt: backup.exportedAt,
    children: backup.children.filter((x) => !c.has(x.id)),
    records: backup.records.filter((x) => !r.has(x.id)),
    points: backup.points.filter((x) => !p.has(x.id)),
    milestones: backup.milestones.filter((x) => !m.has(x.id)),
    skipped: 0,
  };
  const total = backup.children.length + backup.records.length + backup.points.length + backup.milestones.length;
  plan.skipped = total - plan.children.length - plan.records.length - plan.points.length - plan.milestones.length;
  return plan;
}

/**
 * 빠진 기록을 되살리고, 아이별 권수·잔액·지급 구간을 전체 기록으로 다시 계산한다.
 * 같은 백업으로 여러 번 해도 결과는 같다.
 */
export async function applyRestore(plan: RestorePlan): Promise<void> {
  const db = getDb();
  const writes: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  for (const x of plan.children) writes.push((b) => b.set(paths.child(x.id), { ...x, countedBooks: 0, balance: 0, achieved: [] }));
  for (const x of plan.records) writes.push((b) => b.set(paths.record(x.id), x));
  for (const x of plan.points) writes.push((b) => b.set(doc(paths.points(), x.id), x));
  for (const x of plan.milestones) writes.push((b) => b.set(doc(paths.milestones(), x.id), x));
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    writes.slice(i, i + 400).forEach((w) => w(batch));
    await batch.commit();
  }
  await recomputeAll();
  for (const c of (await getDocs(paths.children())).docs) await settleRewards(c.id);
}

/** 기록 전체로 아이별 권수·잔액·지급 구간·다시 읽음 표시를 다시 맞춘다 */
async function recomputeAll() {
  const db = getDb();
  const [children, records, points, milestones] = await Promise.all([
    getDocs(paths.children()),
    getDocs(paths.records()),
    getDocs(paths.points()),
    getDocs(paths.milestones()),
  ]);
  const recs = records.docs.map((d) => d.data() as ReadingRecord);
  const writes: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  for (const childDoc of children.docs) {
    const id = childDoc.id;
    // 같은 책이 여러 번 인정돼 있으면 가장 먼저 읽은 것만 권수에 넣는다
    const seen = new Set<string>();
    const approved = recs
      .filter((r) => r.childId === id && r.status === "approved")
      .sort((a, b) => (a.decidedAt ?? a.createdAt) - (b.decidedAt ?? b.createdAt));
    let counted = (childDoc.data() as Child).startingBooks ?? 0;
    for (const r of approved) {
      const key = await readKeyId(r);
      const first = !seen.has(key);
      seen.add(key);
      if (first) {
        counted += 1;
        writes.push((b) => b.set(paths.readKey(key), { recordId: r.id }));
      }
      if (r.counted !== first) writes.push((b) => b.update(paths.record(r.id), { counted: first }));
    }
    const balance = points.docs.map((d) => d.data() as PointEntry).filter((p) => p.childId === id).reduce((s, p) => s + p.amount, 0);
    const paid = milestones.docs.map((d) => d.data() as Milestone).filter((m) => m.childId === id).map((m) => m.threshold);
    // 앱 쓰기 전에 지난 구간(포인트 없이 넘긴 구간)도 유지
    const prior = (childDoc.data() as Child).achieved ?? [];
    const start = (childDoc.data() as Child).startingBooks ?? 0;
    const achieved = [...new Set([...paid, ...prior.filter((t) => t <= start)])].sort((a, b) => a - b);
    writes.push((b) => b.update(paths.child(id), { countedBooks: counted, balance, achieved }));
  }
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    writes.slice(i, i + 400).forEach((w) => w(batch));
    await batch.commit();
  }
}

// ───────── 앱 쓰기 전에 읽은 책 ─────────

/**
 * 앱을 쓰기 전에 읽은 권수를 정한다. 권수에 바로 더해지고, 그 안에 든 보상 구간은
 * 앱 전에 지난 것으로 보고 포인트 없이 넘긴다 (예: 60권 → 50권 구간은 건너뛰고 100권부터 보상).
 */
export async function setStartingBooks(childId: string, books: number) {
  if (!Number.isInteger(books) || books < 0 || books > 10000) throw new Error("0부터 10000 사이 숫자로 적어주세요.");
  const childRef = paths.child(childId);
  const settingsRef = paths.settings();
  await runTransaction(getDb(), async (tx) => {
    const [snap, settingsSnap] = await Promise.all([tx.get(childRef), tx.get(settingsRef)]);
    if (!snap.exists()) throw new Error("아이 프로필을 찾을 수 없어요.");
    const child = snap.data() as Child;
    const step = settingsSnap.data()?.rewardStep ?? DEFAULT_REWARD_STEP;
    const points = settingsSnap.data()?.rewardPoints ?? DEFAULT_REWARD_POINTS;
    const before = child.startingBooks ?? 0;
    const countedBooks = Math.max(0, child.countedBooks + books - before);
    // 시작 권수 안에 든 구간은 포인트 없이 지나가고, 시작 권수 + 인정된 책으로 새로 닿은 구간은 바로 지급
    const skipped = newThresholds(books, step, child.achieved);
    const achieved = [...child.achieved, ...skipped];
    const earned = grantMilestones(tx, childId, newThresholds(countedBooks, step, achieved), points);
    tx.update(childRef, {
      startingBooks: books,
      countedBooks,
      balance: child.balance + points * earned.length,
      achieved: [...achieved, ...earned.map((m) => m.threshold)].sort((a, b) => a - b),
    });
  });
}

/** 구간 달성 기록과 포인트 내역을 트랜잭션에 쓴다 (잔액·achieved 갱신은 호출한 쪽에서) */
function grantMilestones(
  tx: Parameters<Parameters<typeof runTransaction>[1]>[0],
  childId: string,
  thresholds: number[],
  points: number,
): Milestone[] {
  const now = Date.now();
  return thresholds.map((threshold) => {
    const m: Milestone = { id: `${childId}_${threshold}`, childId, threshold, points, achievedAt: now, celebrated: false };
    tx.set(doc(paths.milestones(), m.id), m);
    const entry: PointEntry = { id: newId(), childId, amount: points, kind: "milestone", reason: `${threshold}권 달성 보상`, createdAt: now };
    tx.set(doc(paths.points(), entry.id), entry);
    return m;
  });
}

/**
 * 지금 권수로 닿았는데 아직 지급되지 않은 보상을 채운다 (예전 버전에서 누락된 경우 등).
 * 두 번 불러도 같은 구간은 한 번만 지급한다. 새로 지급한 구간을 돌려준다.
 */
export async function settleRewards(childId: string): Promise<number[]> {
  const childRef = paths.child(childId);
  const settingsRef = paths.settings();
  return runTransaction(getDb(), async (tx) => {
    const [snap, settingsSnap] = await Promise.all([tx.get(childRef), tx.get(settingsRef)]);
    if (!snap.exists()) return [];
    const child = snap.data() as Child;
    const step = settingsSnap.data()?.rewardStep ?? DEFAULT_REWARD_STEP;
    const points = settingsSnap.data()?.rewardPoints ?? DEFAULT_REWARD_POINTS;
    const due = newThresholds(child.countedBooks, step, child.achieved);
    if (!due.length) return [];
    grantMilestones(tx, childId, due, points);
    tx.update(childRef, {
      balance: child.balance + points * due.length,
      achieved: [...child.achieved, ...due].sort((a, b) => a - b),
    });
    return due;
  });
}

// ───────── 아이별 초기화 ─────────

/**
 * 한 아이의 기록을 처음 상태로: 책 기록·포인트 내역·배지·다시 읽음 표시를 지우고
 * 권수·잔액·시작 권수를 0으로. 아이 프로필과 다른 아이 기록은 그대로.
 */
export async function resetChild(childId: string): Promise<{ records: number; points: number; milestones: number }> {
  const db = getDb();
  const childRef = paths.child(childId);
  if (!(await getDoc(childRef)).exists()) throw new Error("아이 프로필을 찾을 수 없어요.");
  const mine = (col: ReturnType<typeof collection>) => getDocs(query(col, where("childId", "==", childId)));
  const [records, points, milestones, readKeys] = await Promise.all([
    mine(paths.records()),
    mine(paths.points()),
    mine(paths.milestones()),
    getDocs(paths.readKeys()),
  ]);
  const refs = [
    ...records.docs,
    ...points.docs,
    ...milestones.docs,
    ...readKeys.docs.filter((d) => d.id.startsWith(`${childId}_`)),
  ].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  await updateDoc(childRef, { countedBooks: 0, balance: 0, achieved: [], startingBooks: 0, monsters: {}, hatched: 0, unseenHatches: [] });
  return { records: records.size, points: points.size, milestones: milestones.size };
}

/** 새 친구 만남 화면을 봤다고 표시 */
export async function markHatchesSeen(childId: string) {
  await updateDoc(paths.child(childId), { unseenHatches: [] });
}
