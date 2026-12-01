import { describe, expect, it, vi } from "vitest";
import { notifyNewBook, type NotifyDeps } from "./server/push";

function deps(over: Partial<NotifyDeps> = {}): NotifyDeps & { sent: string[][]; removed: string[] } {
  const d = {
    sent: [] as string[][],
    removed: [] as string[],
    verifyUid: vi.fn(async () => "mom"),
    isMember: vi.fn(async () => true),
    tokens: vi.fn(async () => [{ id: "a", token: "T-mom" }, { id: "b", token: "T-dad" }, { id: "c", token: "T-old" }]),
    send: vi.fn(async (tokens: string[]) => {
      d.sent.push(tokens);
      return tokens.map((t) => t !== "T-old");
    }),
    removeToken: vi.fn(async (_f: string, id: string) => {
      d.removed.push(id);
    }),
    ...over,
  };
  return d;
}

describe("새 책 알림", () => {
  it("보낸 폰은 빼고 가족 폰에 보내고, 만료된 토큰은 정리", async () => {
    const d = deps();
    const r = await notifyNewBook(d, { idToken: "x", familyId: "fam1234567", childName: "하늘", title: "구름빵", exceptToken: "T-mom" });
    expect(d.sent).toEqual([["T-dad", "T-old"]]);
    expect(d.removed).toEqual(["c"]);
    expect(r).toEqual({ sent: 1 });
    expect((d.send as ReturnType<typeof vi.fn>).mock.calls[0][2]).toContain("하늘: ‘구름빵’");
  });
  it("가족이 아니면 보내지 않음", async () => {
    const d = deps({ isMember: vi.fn(async () => false) });
    await expect(notifyNewBook(d, { idToken: "x", familyId: "fam1234567", childName: "하늘", title: "구름빵" })).rejects.toThrow("not-member");
    expect(d.sent).toEqual([]);
  });
  it("받을 폰이 없으면 0", async () => {
    const d = deps({ tokens: vi.fn(async () => []) });
    expect(await notifyNewBook(d, { idToken: "x", familyId: "fam1234567", childName: "하늘", title: "구름빵" })).toEqual({ sent: 0 });
  });
});
