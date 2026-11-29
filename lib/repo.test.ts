import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { SkyDB, setDB } from "./db";
import {
  addRecord,
  approveRecord,
  balance,
  countedBooks,
  deleteRecord,
  getChild,
  rejectRecord,
  setup,
  spendPoints,
  updateRewardRule,
  verifyPin,
  type NewRecordInput,
} from "./repo";

let childId: string;
let seq = 0;

function book(overrides: Partial<NewRecordInput> = {}): NewRecordInput {
  seq += 1;
  return {
    childId,
    isbn: `978000000${String(seq).padStart(4, "0")}`,
    title: `책 ${seq}`,
    authors: ["작가"],
    publisher: "출판사",
    publishedDate: "2020",
    summary: "",
    description: "",
    coverBlob: null,
    coverUrl: null,
    readDate: "2026-11-29",
    rating: 5,
    review: "",
    ...overrides,
  };
}

async function readAndApprove(n: number) {
  const milestones = [];
  for (let i = 0; i < n; i++) {
    milestones.push(...(await approveRecord(await addRecord(book()))));
  }
  return milestones;
}

beforeEach(async () => {
  setDB(new SkyDB(`test-${crypto.randomUUID()}`));
  await setup({ pin: "1234", nickname: "하늘", avatar: "🐻" });
  childId = (await getChild())!.id;
});

describe("초기 설정과 비밀번호", () => {
  it("맞는 비밀번호만 통과", async () => {
    expect(await verifyPin("1234")).toBe(true);
    expect(await verifyPin("0000")).toBe(false);
  });
  it("4자리 숫자가 아니면 거절", async () => {
    await expect(setup({ pin: "12", nickname: "a", avatar: "🐻" })).rejects.toThrow();
  });
});

describe("권수와 보상", () => {
  it("승인 전에는 권수에 들어가지 않음", async () => {
    await addRecord(book());
    expect(await countedBooks(childId)).toBe(0);
  });

  it("50권째 승인 시 5,000P 한 번 지급", async () => {
    const m49 = await readAndApprove(49);
    expect(m49).toEqual([]);
    expect(await balance(childId)).toBe(0);
    const m50 = await readAndApprove(1);
    expect(m50.map((m) => m.threshold)).toEqual([50]);
    expect(await balance(childId)).toBe(5000);
  });

  it("50권마다 반복 지급 (100권 = 10,000P)", async () => {
    await readAndApprove(100);
    expect(await balance(childId)).toBe(10000);
  });

  it("다시 읽은 책은 승인돼도 권수에 넣지 않음", async () => {
    const first = book({ isbn: "9781111111111" });
    await approveRecord(await addRecord(first));
    await approveRecord(await addRecord({ ...first }));
    expect(await countedBooks(childId)).toBe(1);
  });

  it("ISBN 없는 책은 제목+작가로 다시 읽음 판정", async () => {
    await approveRecord(await addRecord(book({ isbn: null, title: "구름빵", authors: ["백희나"] })));
    await approveRecord(await addRecord(book({ isbn: null, title: "구름 빵", authors: ["백희나"] })));
    expect(await countedBooks(childId)).toBe(1);
  });

  it("같은 기록을 두 번 승인해도 한 번만 처리", async () => {
    const id = await addRecord(book());
    await approveRecord(id);
    await approveRecord(id);
    expect(await countedBooks(childId)).toBe(1);
  });

  it("거절한 책은 권수에 없음", async () => {
    await rejectRecord(await addRecord(book()));
    expect(await countedBooks(childId)).toBe(0);
  });

  it("책을 지웠다 다시 채워도 같은 구간은 다시 지급하지 않음", async () => {
    await readAndApprove(50);
    const extra = await addRecord(book());
    await approveRecord(extra);
    // 51권 → 하나 지우고 → 다시 50권이 되어도 재지급 없음
    await deleteRecord(extra);
    const again = await addRecord(book());
    expect(await approveRecord(again)).toEqual([]);
    expect(await balance(childId)).toBe(5000);
  });

  it("부모가 바꾼 보상 규칙을 따름", async () => {
    await updateRewardRule(10, 1000);
    await readAndApprove(20);
    expect(await balance(childId)).toBe(2000);
  });
});

describe("포인트 사용", () => {
  it("잔액 안에서만 사용 가능", async () => {
    await readAndApprove(50);
    await spendPoints(childId, 3000, "새 책 한 권");
    expect(await balance(childId)).toBe(2000);
    await expect(spendPoints(childId, 3000, "또 새 책")).rejects.toThrow(/잔액/);
    expect(await balance(childId)).toBe(2000);
  });
  it("사유 없이 사용 불가", async () => {
    await readAndApprove(50);
    await expect(spendPoints(childId, 100, " ")).rejects.toThrow();
  });
});
