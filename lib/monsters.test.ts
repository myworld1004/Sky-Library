import { describe, expect, it } from "vitest";
import { eggProgress, hatchesDue, isEvolved, josa, MONSTERS, pickSpecies, toward } from "./monsters";

describe("책 몬스터", () => {
  it("5권마다 알 하나", () => {
    expect(hatchesDue(4, 0)).toBe(0);
    expect(hatchesDue(5, 0)).toBe(1);
    expect(hatchesDue(12, 1)).toBe(1);
    expect(hatchesDue(12, 2)).toBe(0);
    expect(hatchesDue(3, 2)).toBe(0); // 지워서 줄어도 음수 없음
  });
  it("알 진행", () => {
    expect(eggProgress(7)).toEqual({ done: 2, left: 3 });
  });
  it("못 만난 친구 우선, 다 만나면 아무나", () => {
    const met = Object.fromEntries(MONSTERS.slice(1).map((m) => [m.id, 1]));
    expect(pickSpecies(met, () => 0.99)).toBe(MONSTERS[0].id);
    const all = Object.fromEntries(MONSTERS.map((m) => [m.id, 2]));
    expect(MONSTERS.map((m) => m.id)).toContain(pickSpecies(all));
  });
  it("3번 만나면 진화", () => {
    expect(isEvolved(2)).toBe(false);
    expect(isEvolved(3)).toBe(true);
  });
});

it("조사", () => {
  expect(josa("방울", "을", "를")).toBe("방울을");
  expect(josa("뭉게", "을", "를")).toBe("뭉게를");
  expect(toward("방울방울")).toBe("방울방울로");
  expect(toward("보름달토")).toBe("보름달토로");
  expect(toward("왕도토리")).toBe("왕도토리로");
  expect(toward("솜사탕")).toBe("솜사탕으로");
});
