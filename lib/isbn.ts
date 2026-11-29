/** ISBN 정리·검증 (클라이언트·서버 공통) */

function isbn13Checksum(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

export function isValidIsbn13(isbn: string): boolean {
  return /^97[89]\d{10}$/.test(isbn) && isbn13Checksum(isbn.slice(0, 12)) === Number(isbn[12]);
}

function isValidIsbn10(isbn: string): boolean {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (isbn[i] === "X" ? 10 : Number(isbn[i])) * (10 - i);
  return sum % 11 === 0;
}

/** 아무 형식의 ISBN 문자열 → 유효한 ISBN-13 (아니면 null) */
export function toIsbn13(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^0-9X]/g, "");
  if (s.length === 13) return isValidIsbn13(s) ? s : null;
  if (s.length === 10 && isValidIsbn10(s)) {
    const first12 = `978${s.slice(0, 9)}`;
    return `${first12}${isbn13Checksum(first12)}`;
  }
  return null;
}

/** "8949161091 9788949161095" 처럼 여러 ISBN이 섞인 문자열에서 ISBN-13 하나 고르기 */
export function pickIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidates = raw.split(/[\s,]+/).map(toIsbn13).filter((x): x is string => !!x);
  return candidates[0] ?? null;
}
