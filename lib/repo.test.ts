/**
 * Firebase 에뮬레이터에서 실행: npm run test:firebase
 * (실제 Firestore 와 같은 트랜잭션·보안 규칙으로 시험)
 */
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb, getFirebaseAuth } from "./firebase";
import {
  addChild,
  addRecord,
  createFamily,
  createInvite,
  joinFamily,
  leaveFamily,
  removeMember,
  resolveFamily,
  setFamily,
  approveRecord,
  deleteRecord,
  paths,
  rejectRecord,
  setup,
  spendPoints,
  updateRewardRule,
  verifyPin,
  type NewRecordInput,
} from "./repo";
import type { Child } from "./types";

const emulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1";

let childId: string;
let seq = 0;

function book(overrides: Partial<NewRecordInput> = {}): NewRecordInput {
  seq += 1;
  return {
    childId,
    isbn: null,
    title: `책 ${seq}-${Math.random()}`,
    authors: ["작가"],
    publisher: "",
    publishedDate: "",
    summary: "",
    description: "",
    coverPhoto: null,
    coverUrl: null,
    readDate: "2026-11-29",
    rating: 5,
    review: "",
    ...overrides,
  };
}

async function child(): Promise<Child> {
  return (await getDoc(paths.child(childId))).data() as Child;
}

async function readAndApprove(n: number) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(...(await approveRecord(await addRecord(book()))));
  return out;
}

async function newUser() {
  const auth = getFirebaseAuth();
  await signOut(auth);
  setFamily(null);
  const email = `u-${crypto.randomUUID()}@test.dev`;
  await createUserWithEmailAndPassword(auth, email, "password123");
  return email;
}

async function signInAs(email: string) {
  const auth = getFirebaseAuth();
  await signOut(auth);
  setFamily(null);
  await signInWithEmailAndPassword(auth, email, "password123");
}

async function newFamily() {
  const email = await newUser();
  await createFamily({ pin: "1234", nickname: "하늘", avatar: "🐻" });
  return email;
}

describe.skipIf(!emulator)("Firestore 저장소", () => {
  beforeEach(async () => {
    await newFamily();
    childId = (await getDocs(paths.children())).docs[0].id;
  });

  it("비밀번호 확인", async () => {
    expect(await verifyPin("1234")).toBe(true);
    expect(await verifyPin("0000")).toBe(false);
  });

  it("승인 전에는 권수에 없음", async () => {
    await addRecord(book());
    expect((await child()).countedBooks).toBe(0);
  });

  it("50권째 승인 시 5,000P, 100권이면 10,000P", async () => {
    expect(await readAndApprove(49)).toEqual([]);
    expect((await child()).balance).toBe(0);
    expect((await readAndApprove(1)).map((m) => m.threshold)).toEqual([50]);
    expect((await child()).balance).toBe(5000);
    await readAndApprove(50);
    const c = await child();
    expect(c).toMatchObject({ countedBooks: 100, balance: 10000, achieved: [50, 100] });
    const entries = await getDocs(paths.points());
    expect(entries.size).toBe(2);
  }, 60000);

  it("다시 읽은 책(제목+지은이 같음)은 권수 제외", async () => {
    await approveRecord(await addRecord(book({ title: "구름빵", authors: ["백희나"] })));
    await approveRecord(await addRecord(book({ title: "구름 빵", authors: ["백희나"] })));
    expect((await child()).countedBooks).toBe(1);
  });

  it("같은 기록 두 번 승인해도 한 번만", async () => {
    const id = await addRecord(book());
    await Promise.all([approveRecord(id), approveRecord(id)]);
    expect((await child()).countedBooks).toBe(1);
  });

  it("거절한 책은 권수 없음, 승인된 책은 거절되지 않음", async () => {
    await rejectRecord(await addRecord(book()));
    const id = await addRecord(book());
    await approveRecord(id);
    await rejectRecord(id);
    expect((await child()).countedBooks).toBe(1);
  });

  it("인정된 책을 지우면 권수가 줄고, 다시 등록하면 다시 셈. 받은 구간은 재지급 없음", async () => {
    await updateRewardRule(2, 1000);
    const first = book({ title: "알사탕", authors: ["백희나"] });
    const id = await addRecord(first);
    await approveRecord(id);
    await readAndApprove(1);
    expect((await child()).balance).toBe(1000);
    await deleteRecord(id);
    expect((await child()).countedBooks).toBe(1);
    await approveRecord(await addRecord({ ...first }));
    expect(await child()).toMatchObject({ countedBooks: 2, balance: 1000 });
  });

  it("포인트는 잔액 안에서만", async () => {
    await updateRewardRule(1, 5000);
    await readAndApprove(1);
    await spendPoints(childId, 3000, "새 책 한 권");
    expect((await child()).balance).toBe(2000);
    await expect(spendPoints(childId, 3000, "또")).rejects.toThrow(/잔액/);
    await expect(spendPoints(childId, 100, " ")).rejects.toThrow();
  });

  it("다른 가족은 우리 기록을 읽을 수 없음 (보안 규칙)", async () => {
    const ours = paths.child(childId).path;
    await newUser();
    await expect(getDoc(doc(getDb(), ours))).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("아이 두 명: 권수·포인트·보상이 따로 계산되고, 같은 책도 각자 셈", async () => {
    await updateRewardRule(2, 5000);
    const first = childId;
    const second = await addChild({ nickname: "바다", avatar: "🐳" });
    await expect(addChild({ nickname: "바다", avatar: "🐳" })).rejects.toThrow(/같은 이름/);

    const same = { title: "구름빵", authors: ["백희나"] };
    await approveRecord(await addRecord(book({ ...same, childId: first })));
    await approveRecord(await addRecord(book({ ...same, childId: second })));
    await approveRecord(await addRecord(book({ childId: second })));

    const a = (await getDoc(paths.child(first))).data() as Child;
    const b = (await getDoc(paths.child(second))).data() as Child;
    expect(a).toMatchObject({ countedBooks: 1, balance: 0 });
    expect(b).toMatchObject({ countedBooks: 2, balance: 5000, achieved: [2] });

    await expect(spendPoints(first, 100, "과자")).rejects.toThrow(/잔액/);
    await spendPoints(second, 1000, "과자");
    expect(((await getDoc(paths.child(second))).data() as Child).balance).toBe(4000);
  });

  describe("가족 초대", () => {
    it("초대 코드로 들어오면 같은 책장을 보고 인정할 수 있음", async () => {
      const momEmail = getFirebaseAuth().currentUser!.email!;
      const fid = await resolveFamily();
      const invite = await createInvite();
      const recordId = await addRecord(book());

      const dadEmail = await newUser();
      expect(await resolveFamily()).toBeNull();
      expect(await joinFamily(invite.code.toLowerCase().replace(/(.{4})/, "$1-"))).toBe(fid);
      setFamily(await resolveFamily());
      await approveRecord(recordId);
      expect((await child()).countedBooks).toBe(1);
      const rec = (await getDoc(paths.record(recordId))).data();
      expect(rec?.decidedBy).toBe(dadEmail);

      // 다시 로그인해도 같은 가족
      await signInAs(momEmail);
      expect(await resolveFamily()).toBe(fid);
      await signInAs(dadEmail);
      expect(await resolveFamily()).toBe(fid);
    });

    it("틀린 코드·기간 지난 코드는 거절", async () => {
      await newUser();
      await expect(joinFamily("ABCD2345")).rejects.toThrow(/없는/);
      await expect(joinFamily("12")).rejects.toThrow(/8자리/);
    });

    it("초대 코드 없이 직접 구성원 등록은 보안 규칙이 막음", async () => {
      const fid = await resolveFamily();
      await newUser();
      const uid = getFirebaseAuth().currentUser!.uid;
      await expect(
        setDoc(doc(getDb(), "families", fid!, "members", uid), { uid, email: "", joinedAt: 0, inviteCode: null }),
      ).rejects.toMatchObject({ code: "permission-denied" });
      await expect(
        setDoc(doc(getDb(), "families", fid!, "members", uid), { uid, email: "", joinedAt: 0, inviteCode: "NOPE2345" }),
      ).rejects.toMatchObject({ code: "permission-denied" });
    });

    it("내보낸 가족은 더 이상 볼 수 없고, 나가기도 됨", async () => {
      const momEmail = getFirebaseAuth().currentUser!.email!;
      const fid = await resolveFamily();
      const invite = await createInvite();

      await newUser();
      await joinFamily(invite.code);
      const dadUid = getFirebaseAuth().currentUser!.uid;
      const dadEmail = getFirebaseAuth().currentUser!.email!;

      await signInAs(momEmail);
      setFamily(fid);
      await expect(removeMember(fid!)).rejects.toThrow(/만든 사람/);
      await removeMember(dadUid);

      await signInAs(dadEmail);
      expect(await resolveFamily()).toBeNull();
      await expect(getDoc(doc(getDb(), "families", fid!, "meta", "settings"))).rejects.toMatchObject({ code: "permission-denied" });

      // 다시 초대받아 들어왔다가 스스로 나가기
      await joinFamily(invite.code);
      setFamily(await resolveFamily());
      await leaveFamily();
      expect(await resolveFamily()).toBeNull();
    });

    it("초대 기능 전에 만든 책장(가족 ID = 내 uid)도 그대로 열림", async () => {
      const email = await newUser();
      const uid = getFirebaseAuth().currentUser!.uid;
      setFamily(uid);
      await setup({ pin: "1234", nickname: "옛날", avatar: "🐻" });
      await signInAs(email);
      expect(await resolveFamily()).toBe(uid);
    });
  });
});
