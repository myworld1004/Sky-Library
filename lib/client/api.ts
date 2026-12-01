import type { BookInfo } from "../types";
import { blobToBase64 } from "./image";

export interface ServerConfig {
  ai: boolean;
  bookSource: "kakao" | "google";
  isbnLookup: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiError("인터넷 연결을 확인해주세요.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "문제가 생겼어요. 다시 해주세요.", res.status);
  return data as T;
}

let configPromise: Promise<ServerConfig> | null = null;
export function getServerConfig(): Promise<ServerConfig> {
  configPromise ??= call<ServerConfig>("/api/config").catch(() => ({ ai: false, bookSource: "google" as const, isbnLookup: false }));
  return configPromise;
}

export async function lookupIsbn(isbn: string): Promise<BookInfo[]> {
  return (await call<{ books: BookInfo[] }>(`/api/books?isbn=${encodeURIComponent(isbn)}`)).books;
}

export async function searchBooks(q: string): Promise<BookInfo[]> {
  return (await call<{ books: BookInfo[] }>(`/api/books?q=${encodeURIComponent(q)}`)).books;
}

export interface CoverResult {
  reading: { is_book_cover: boolean; title: string; authors: string[]; publisher: string };
  books: BookInfo[];
}

export async function recognizeCover(jpeg: Blob): Promise<CoverResult> {
  return call<CoverResult>("/api/recognize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: await blobToBase64(jpeg), mediaType: "image/jpeg" }),
  });
}

/** 아이 눈높이 줄거리. AI가 없거나 실패하면 원문 소개를 짧게 잘라 쓴다 */
export async function makeSummary(book: BookInfo): Promise<string> {
  const fallback = trimDescription(book.description);
  if (book.description.length < 20 || !(await getServerConfig()).ai) return fallback;
  try {
    const { summary } = await call<{ summary: string }>("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: book.title, authors: book.authors, description: book.description }),
    });
    return summary;
  } catch {
    return fallback;
  }
}

export function trimDescription(text: string, max = 200): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = cut.lastIndexOf(". ");
  return `${lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : cut}…`;
}
