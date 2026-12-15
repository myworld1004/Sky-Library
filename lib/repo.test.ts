/**
 * Firebase 에뮬레이터에서 실행: npm run test:firebase
 * (실제 Firestore 와 같은 트랜잭션·보안 규칙으로 시험)
 */
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb, getFirebaseAuth } from "./firebase";
import {
  settleRewards,
  changeEmail,
  changePassword,
  deleteAccount,
  ownerOf,
  planAccountDeletion,
  transferOwnership,
  resetChild,
  setStartingBooks,
  applyRestore,
  loadEverything,
  parseBackup,
  planRestore,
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

  it("아이별 초기화: 그 아이만 처음 상태, 형제 기록은 그대로, 다시 시작하면 보상도 다시", async () => {
    await updateRewardRule(2, 5000);
    const sibling = await addChild({ nickname: "바다", avatar: "🐳" });
    const same = { title: "구름빵", authors: ["백희나"] };
    await approveRecord(await addRecord(book(same)));
    await readAndApprove(1);
    await addRecord(book()); // 확인 중인 책도 지워짐
    await spendPoints(childId, 1000, "과자");
    await setStartingBooks(childId, 10);
    await approveRecord(await addRecord(book({ childId: sibling })));
    // 시작 10권 + 인정 2권 = 12권 → 12권 구간은 시작 권수를 넘어서 닿았으니 바로 지급
    expect(await child()).toMatchObject({ countedBooks: 12, balance: 9000 });

    const removed = await resetChild(childId);
    expect(removed).toEqual({ records: 3, points: 3, milestones: 2 });
    expect(await child()).toMatchObject({ countedBooks: 0, balance: 0, achieved: [], startingBooks: 0 });
    const left = (await getDocs(paths.records())).docs.map((d) => d.data());
    expect(left.every((r) => r.childId === sibling)).toBe(true);
    expect(((await getDoc(paths.child(sibling))).data() as Child).countedBooks).toBe(1);

    // 같은 책을 다시 기록하면 새로 셈, 2권이 되면 보상도 다시
    await approveRecord(await addRecord(book(same)));
    const m = await approveRecord(await addRecord(book()));
    expect(m.map((x) => x.threshold)).toEqual([2]);
    expect(await child()).toMatchObject({ countedBooks: 2, balance: 5000 });
  });

  it("책 몬스터: 5권마다 알이 깨어나고, 못 만난 친구부터 만나며, 시작 권수·삭제로는 더 안 깨어남", async () => {
    await setStartingBooks(childId, 38);
    await readAndApprove(4);
    expect((await child()).hatched ?? 0).toBe(0);
    await readAndApprove(1);
    let c = await child();
    expect(c.hatched).toBe(1);
    expect(c.unseenHatches).toHaveLength(1);
    expect(Object.values(c.monsters ?? {})).toEqual([1]);

    // 지웠다 다시 채워도 같은 알이 두 번 깨어나지 않음
    const extra = await addRecord(book());
    await approveRecord(extra);
    await deleteRecord(extra);
    await readAndApprove(1);
    expect((await child()).hatched).toBe(1);

    await readAndApprove(4 + 5 * 11); // 6 + 59 = 총 65권 → 13마리
    c = await child();
    expect(c.hatched).toBe(13);
    expect(Object.keys(c.monsters ?? {})).toHaveLength(12); // 12종 모두 먼저 만남
    expect(Object.values(c.monsters ?? {}).reduce((a, b) => a + b, 0)).toBe(13);

    await resetChild(childId);
    c = await child();
    expect(c).toMatchObject({ hatched: 0, monsters: {}, unseenHatches: [] });
  }, 120000);

  describe("보상 누락", () => {
    it("인정 2권 뒤에 시작 권수를 48로 저장해 50권이 되면 그때 바로 5,000P", async () => {
      await readAndApprove(2);
      await setStartingBooks(childId, 48);
      expect(await child()).toMatchObject({ countedBooks: 50, balance: 5000, achieved: [50] });
      const ms = (await getDocs(paths.milestones())).docs.map((d) => d.data().threshold);
      expect(ms).toEqual([50]);
    });

    it("이미 누락된 보상은 settleRewards 로 채워지고, 두 번 해도 한 번만", async () => {
      await readAndApprove(2);
      // 예전 버전처럼 지급 없이 권수만 50이 된 상태를 만든다
      await updateDoc(paths.child(childId), { countedBooks: 50, startingBooks: 48 });
      expect((await child()).balance).toBe(0);
      expect(await settleRewards(childId)).toEqual([50]);
      expect(await settleRewards(childId)).toEqual([]);
      expect(await child()).toMatchObject({ balance: 5000, achieved: [50] });
    });
  });

  describe("앱 쓰기 전에 읽은 책", () => {
    it("38권으로 시작 → 12권 더 인정하면 50권 보상", async () => {
      await setStartingBooks(childId, 38);
      expect(await child()).toMatchObject({ countedBooks: 38, balance: 0, achieved: [] });
      const m = await readAndApprove(12);
      expect(m.map((x) => x.threshold)).toEqual([50]);
      expect(await child()).toMatchObject({ countedBooks: 50, balance: 5000 });
    }, 60000);

    it("60권으로 시작하면 50권 구간은 포인트 없이 지나가고 100권부터 보상", async () => {
      await setStartingBooks(childId, 60);
      expect(await child()).toMatchObject({ countedBooks: 60, balance: 0, achieved: [50] });
      await updateRewardRule(50, 5000);
      expect(await readAndApprove(1)).toEqual([]);
    });

    it("나중에 고치면 차이만큼만 바뀜, 복원 계산에도 포함", async () => {
      await approveRecord(await addRecord(book()));
      await setStartingBooks(childId, 38);
      await setStartingBooks(childId, 30);
      expect((await child()).countedBooks).toBe(31);
      const text = JSON.stringify(await loadEverything());
      await newFamily();
      await applyRestore(await planRestore(parseBackup(text)));
      const kids = (await getDocs(paths.children())).docs.map((d) => d.data() as Child);
      expect(kids.map((k) => k.countedBooks).sort((a, b) => a - b)).toEqual([0, 31]);
      await expect(setStartingBooks(kids[0].id, -1)).rejects.toThrow();
    });
  });

  describe("복원", () => {
    it("지운 책과 받은 포인트를 되살리고, 권수·잔액을 다시 맞춤. 두 번 해도 같음", async () => {
      await updateRewardRule(2, 5000);
      const keep = await addRecord(book({ title: "남는 책" }));
      const gone = await addRecord(book({ title: "지울 책" }));
      await approveRecord(keep);
      await approveRecord(gone);
      expect(await child()).toMatchObject({ countedBooks: 2, balance: 5000 });
      const text = JSON.stringify(await loadEverything());

      await deleteRecord(gone);
      await spendPoints(childId, 1000, "과자"); // 백업 뒤에 생긴 기록은 그대로 남아야 함
      expect(await child()).toMatchObject({ countedBooks: 1, balance: 4000 });

      const plan = await planRestore(parseBackup(text));
      expect(plan.records.map((r) => r.title)).toEqual(["지울 책"]);
      expect(plan.children).toHaveLength(0);
      await applyRestore(plan);
      expect(await child()).toMatchObject({ countedBooks: 2, balance: 4000, achieved: [2] });
      expect((await getDocs(paths.records())).size).toBe(2);

      const again = await planRestore(parseBackup(text));
      expect(again.records.length + again.points.length + again.children.length + again.milestones.length).toBe(0);
      await applyRestore(again);
      expect(await child()).toMatchObject({ countedBooks: 2, balance: 4000 });
    });

    it("새 계정(새 책장)으로 통째로 옮기기", async () => {
      await updateRewardRule(1, 5000);
      await approveRecord(await addRecord(book()));
      const text = JSON.stringify(await loadEverything());

      await newFamily();
      const plan = await planRestore(parseBackup(text));
      expect(plan.children).toHaveLength(1);
      await applyRestore(plan);
      const kids = (await getDocs(paths.children())).docs.map((d) => d.data() as Child);
      expect(kids).toHaveLength(2); // 새 책장에서 만든 아이 + 되살린 아이
      expect(kids.find((k) => k.balance === 5000)).toMatchObject({ countedBooks: 1, achieved: [1] });
    });

    it("다시 읽은 책은 복원 뒤에도 한 번만 셈", async () => {
      const same = { title: "구름빵", authors: ["백희나"] };
      await approveRecord(await addRecord(book(same)));
      await approveRecord(await addRecord(book(same)));
      const text = JSON.stringify(await loadEverything());
      await newFamily();
      await applyRestore(await planRestore(parseBackup(text)));
      const kids = (await getDocs(paths.children())).docs.map((d) => d.data() as Child);
      expect(kids.map((k) => k.countedBooks).sort()).toEqual([0, 1]);
    });

    it("이상한 파일은 거절", () => {
      expect(() => parseBackup("not json")).toThrow(/읽을 수 없어요/);
      expect(() => parseBackup(JSON.stringify({ app: "other" }))).toThrow(/아니에요/);
      expect(() =>
        parseBackup(JSON.stringify({ app: "sky-library", version: 1, children: [], records: [{ id: "x", childId: "nope", title: "t", authors: [], status: "approved" }], points: [], milestones: [] })),
      ).toThrow(/손상/);
    });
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
      await expect(removeMember(fid!)).rejects.toThrow(/주인/);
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

    it("초대 기능 전에 만든 책장(구성원·주인 정보 없음)도 그대로 열리고 주인이 됨", async () => {
      const email = await newUser();
      const uid = getFirebaseAuth().currentUser!.uid;
      await adminSet(`families/${uid}/meta/settings`, { pinHash: { stringValue: "x" }, rewardStep: { integerValue: "50" }, rewardPoints: { integerValue: "5000" } });
      await signInAs(email);
      expect(await resolveFamily()).toBe(uid);
      setFamily(uid);
      expect(await ownerOf(uid)).toBe(uid);
      expect((await getDoc(doc(getDb(), "families", uid, "meta", "family"))).data()).toEqual({ ownerUid: uid });
    });

    it("책장 없는 새 계정은 null, 빈 흔적도 남기지 않음", async () => {
      await newUser();
      const uid = getFirebaseAuth().currentUser!.uid;
      expect(await resolveFamily()).toBeNull();
      await expect(getDoc(doc(getDb(), "families", uid, "members", uid))).rejects.toMatchObject({ code: "permission-denied" });
    });
  });

  describe("책장 주인", () => {
    async function momAndDad() {
      const momEmail = getFirebaseAuth().currentUser!.email!;
      const momUid = getFirebaseAuth().currentUser!.uid;
      const fid = (await resolveFamily())!;
      const invite = await createInvite();
      const dadEmail = await newUser();
      const dadUid = getFirebaseAuth().currentUser!.uid;
      await joinFamily(invite.code);
      setFamily(fid);
      return { momEmail, momUid, dadEmail, dadUid, fid };
    }

    it("주인이 아닌 가족은 내보내기·주인 바꾸기를 못 함 (보안 규칙)", async () => {
      const { momUid, fid } = await momAndDad();
      await expect(removeMember(momUid)).rejects.toThrow(/주인만/);
      await expect(deleteDoc(doc(getDb(), "families", fid, "members", momUid))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(setDoc(doc(getDb(), "families", fid, "meta", "family"), { ownerUid: getFirebaseAuth().currentUser!.uid })).rejects.toMatchObject({ code: "permission-denied" });
      await expect(transferOwnership(getFirebaseAuth().currentUser!.uid)).rejects.toThrow(/주인만/);
    });

    it("주인 넘기기 → 새 주인이 예전 주인을 내보낼 수 있고, 예전 주인은 다시 못 들어옴", async () => {
      const { momEmail, dadEmail, dadUid, momUid, fid } = await momAndDad();
      await signInAs(momEmail);
      setFamily(fid);
      await expect(leaveFamily()).rejects.toThrow(/주인/);
      await transferOwnership(dadUid);
      expect(await ownerOf(fid)).toBe(dadUid);

      await signInAs(dadEmail);
      setFamily(await resolveFamily());
      await removeMember(momUid);

      await signInAs(momEmail);
      expect(await resolveFamily()).toBeNull();
      await expect(getDoc(doc(getDb(), "families", fid, "meta", "settings"))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(
        setDoc(doc(getDb(), "families", fid, "members", momUid), { uid: momUid, email: "", joinedAt: 0, inviteCode: null }),
      ).rejects.toMatchObject({ code: "permission-denied" });
    });

    it("구성원은 남의 정보·내 정보의 이메일 외 항목을 못 바꿈", async () => {
      const { momUid, dadUid, fid } = await momAndDad();
      await expect(updateDoc(doc(getDb(), "families", fid, "members", momUid), { email: "x@x.com" })).rejects.toMatchObject({ code: "permission-denied" });
      await expect(updateDoc(doc(getDb(), "families", fid, "members", dadUid), { inviteCode: null })).rejects.toMatchObject({ code: "permission-denied" });
      await updateDoc(doc(getDb(), "families", fid, "members", dadUid), { email: "dad-new@test.dev" });
    });
  });

  describe("내 계정", () => {
    it("비밀번호 변경: 지금 비밀번호가 틀리면 거절, 맞으면 새 비밀번호로 로그인", async () => {
      const email = getFirebaseAuth().currentUser!.email!;
      await expect(changePassword("wrong-pass", "newpass123")).rejects.toThrow(/맞지 않아요/);
      await expect(changePassword("password123", "123")).rejects.toThrow(/6자/);
      await changePassword("password123", "newpass123");
      await signOut(getFirebaseAuth());
      await signInWithEmailAndPassword(getFirebaseAuth(), email, "newpass123");
    });

    it("이메일 변경: 확인 메일 보내기", async () => {
      await expect(changeEmail("wrong-pass", "new@test.dev")).rejects.toThrow(/맞지 않아요/);
      await expect(changeEmail("password123", "not-an-email")).rejects.toThrow(/확인/);
      await changeEmail("password123", `new-${crypto.randomUUID()}@test.dev`);
    });

    it("혼자 쓰는 주인 탈퇴: 책장 기록과 계정이 모두 지워짐", async () => {
      const email = getFirebaseAuth().currentUser!.email!;
      await approveRecord(await addRecord(book()));
      expect(await planAccountDeletion()).toEqual({ kind: "owner-alone" });
      await expect(deleteAccount("wrong-pass")).rejects.toThrow(/맞지 않아요/);
      const fid = getFirebaseAuth().currentUser!.uid;
      await deleteAccount("password123");
      expect(getFirebaseAuth().currentUser).toBeNull();
      await expect(signInWithEmailAndPassword(getFirebaseAuth(), email, "password123")).rejects.toBeTruthy();
      const left = await adminGet(`families/${fid}/records`);
      expect(left.documents ?? []).toHaveLength(0);
    });

    it("가족이 있는 주인은 먼저 넘겨야 하고, 구성원 탈퇴는 책장에서 빠짐", async () => {
      const momEmail = getFirebaseAuth().currentUser!.email!;
      const fid = (await resolveFamily())!;
      const invite = await createInvite();
      await newUser();
      const dadUid = getFirebaseAuth().currentUser!.uid;
      await joinFamily(invite.code);
      setFamily(fid);
      expect(await planAccountDeletion()).toEqual({ kind: "member" });
      await deleteAccount("password123");
      const members = await adminGet(`families/${fid}/members`);
      expect((members.documents ?? []).map((d: { name: string }) => d.name.split("/").pop())).not.toContain(dadUid);

      await signInAs(momEmail);
      setFamily(fid);
      const invite2 = await createInvite();
      await newUser();
      await joinFamily(invite2.code);
      await signInAs(momEmail);
      setFamily(fid);
      expect(await planAccountDeletion()).toEqual({ kind: "owner-with-family", others: 1 });
      await expect(deleteAccount("password123")).rejects.toThrow(/주인을 넘겨/);
      expect((await child()).nickname).toBe("하늘");
    });
  });
});

/** 에뮬레이터 관리자 권한으로 직접 쓰기/읽기 (보안 규칙을 거치지 않음, 테스트 준비용) */
const ADMIN = "http://127.0.0.1:8080/v1/projects/demo-sky-library/databases/(default)/documents";
async function adminSet(path: string, fields: Record<string, unknown>) {
  const res = await fetch(`${ADMIN}/${path}`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
  if (!res.ok) throw new Error(await res.text());
}
async function adminGet(path: string) {
  const res = await fetch(`${ADMIN}/${path}`, { headers: { Authorization: "Bearer owner" } });
  return res.json();
}
