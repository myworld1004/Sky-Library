/**
 * 책 몬스터 도감: Sky Library 만의 캐릭터 (직접 디자인, 외부 캐릭터 사용 없음).
 * 앱에서 인정받은 책 HATCH_EVERY 권마다 알이 하나 깨어나 친구를 만난다.
 */

export const HATCH_EVERY = 5;
/** 같은 친구를 이만큼 만나면 진화 */
export const EVOLVE_AT = 3;

export interface MonsterSpecies {
  id: string;
  name: string;
  evolvedName: string;
  color: string; // 몸 색
  accent: string; // 볼·무늬 색
  about: string;
}

export const MONSTERS: MonsterSpecies[] = [
  { id: "cloud", name: "뭉게", evolvedName: "뭉게구름", color: "#e8f4ff", accent: "#9fd3ff", about: "하늘 도서관에 사는 구름 친구. 책 냄새를 맡으면 몽글몽글 커져요." },
  { id: "page", name: "페이지", evolvedName: "페이지북", color: "#ff8a7a", accent: "#ffd6cf", about: "펼친 책에서 태어났어요. 책장을 넘기는 소리를 제일 좋아해요." },
  { id: "star", name: "별똥이", evolvedName: "별똥대장", color: "#ffd84d", accent: "#ffb703", about: "밤하늘에서 떨어진 별. 밤에 읽는 책을 비춰줘요." },
  { id: "drop", name: "방울", evolvedName: "방울방울", color: "#6cc6ff", accent: "#c8ecff", about: "비 오는 날 태어난 물방울. 슬픈 이야기를 읽으면 같이 울어요." },
  { id: "sprout", name: "새싹이", evolvedName: "나무꾼", color: "#8fd694", accent: "#4caf50", about: "책 한 권마다 잎이 하나씩 자라는 새싹 친구." },
  { id: "moon", name: "달토", evolvedName: "보름달토", color: "#b9a6ff", accent: "#fff3b0", about: "달빛 아래서 동화를 읽어주는 걸 좋아해요." },
  { id: "pencil", name: "연필콩", evolvedName: "만년필콩", color: "#ffc857", accent: "#ff8fa3", about: "독서 감상을 쓸 때 옆에서 응원해줘요." },
  { id: "sunset", name: "노을", evolvedName: "저녁노을", color: "#ff9f5a", accent: "#ffd166", about: "해 질 녘 마지막 장을 덮을 때 나타나요." },
  { id: "cotton", name: "솜솜", evolvedName: "솜사탕", color: "#ffc4dd", accent: "#ff8fb8", about: "포근한 솜뭉치. 침대에서 책 읽는 걸 좋아해요." },
  { id: "acorn", name: "도토리", evolvedName: "왕도토리", color: "#c08552", accent: "#7a4b2a", about: "숲속 도서관 지킴이. 책갈피를 모아요." },
  { id: "snow", name: "눈꽃", evolvedName: "눈꽃요정", color: "#e3fbff", accent: "#7fd8ea", about: "겨울 이야기를 읽으면 반짝반짝 빛나요." },
  { id: "rainbow", name: "무지개", evolvedName: "쌍무지개", color: "#ffffff", accent: "#ff7b7b", about: "아주 드물게 만나는 친구. 비가 그친 뒤 책장 위에 나타나요." },
];

export const monsterById = (id: string) => MONSTERS.find((m) => m.id === id);

/** 아직 못 만난 친구가 있으면 그중에서, 다 만났으면 아무나 */
export function pickSpecies(collection: Record<string, number>, rand: () => number = Math.random): string {
  const unmet = MONSTERS.filter((m) => !collection[m.id]);
  const pool = unmet.length ? unmet : MONSTERS;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))].id;
}

/** 앱에서 인정된 권수(시작 권수 제외)로 이번에 새로 깨어날 알 개수 */
export function hatchesDue(appBooks: number, hatched: number): number {
  return Math.max(0, Math.floor(Math.max(0, appBooks) / HATCH_EVERY) - hatched);
}

export function eggProgress(appBooks: number) {
  const done = Math.max(0, appBooks) % HATCH_EVERY;
  return { done, left: HATCH_EVERY - done };
}

export const isEvolved = (count: number) => count >= EVOLVE_AT;

/** 받침에 맞는 조사: josa("방울", "을", "를") → "방울을" */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.charCodeAt(word.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${word}${withoutFinal}`;
  return `${word}${(last - 0xac00) % 28 ? withFinal : withoutFinal}`;
}

/** "(으)로": 받침이 없거나 ㄹ 받침이면 "로" */
export function toward(word: string): string {
  const last = word.charCodeAt(word.length - 1);
  const fin = last >= 0xac00 && last <= 0xd7a3 ? (last - 0xac00) % 28 : 0;
  return `${word}${fin === 0 || fin === 8 ? "로" : "으로"}`;
}
