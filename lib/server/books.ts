import "server-only";
import { pickIsbn, toIsbn13 } from "../isbn";
import type { BookInfo } from "../types";

/**
 * 도서 정보 조회.
 * - KAKAO_REST_API_KEY 가 있으면 카카오 책 검색 API (국내 아동서에 가장 풍부)
 * - 없거나 결과가 없으면 Google Books API (GOOGLE_BOOKS_API_KEY 는 선택)
 */

const MAX_RESULTS = 5;

interface KakaoDoc {
  title: string;
  contents: string;
  isbn: string;
  datetime: string;
  authors: string[];
  publisher: string;
  thumbnail: string;
}

export function fromKakao(doc: KakaoDoc): BookInfo {
  return {
    isbn: pickIsbn(doc.isbn),
    title: doc.title.trim(),
    authors: doc.authors ?? [],
    publisher: doc.publisher ?? "",
    publishedDate: doc.datetime ? doc.datetime.slice(0, 10) : "",
    description: (doc.contents ?? "").trim(),
    coverUrl: doc.thumbnail || null,
  };
}

interface GoogleVolume {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
}

export function fromGoogle(item: GoogleVolume): BookInfo | null {
  const v = item.volumeInfo;
  if (!v?.title) return null;
  const ids = v.industryIdentifiers ?? [];
  const isbn =
    toIsbn13(ids.find((i) => i.type === "ISBN_13")?.identifier ?? "") ??
    toIsbn13(ids.find((i) => i.type === "ISBN_10")?.identifier ?? "");
  const thumb = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null;
  return {
    isbn,
    title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
    authors: v.authors ?? [],
    publisher: v.publisher ?? "",
    publishedDate: v.publishedDate ?? "",
    description: (v.description ?? "").trim(),
    coverUrl: thumb ? thumb.replace(/^http:/, "https:") : null,
  };
}

async function searchKakao(query: string, target: "isbn" | "title" | null): Promise<BookInfo[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) return [];
  const url = new URL("https://dapi.kakao.com/v3/search/book");
  url.searchParams.set("query", query);
  url.searchParams.set("size", String(MAX_RESULTS));
  if (target) url.searchParams.set("target", target);
  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${key}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`카카오 책 검색 오류 (${res.status})`);
  const data = (await res.json()) as { documents?: KakaoDoc[] };
  return (data.documents ?? []).map(fromKakao);
}

async function searchGoogle(q: string): Promise<BookInfo[]> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", q);
  url.searchParams.set("maxResults", String(MAX_RESULTS));
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (key) url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Google Books 오류 (${res.status})`);
  const data = (await res.json()) as { items?: GoogleVolume[] };
  return (data.items ?? []).map(fromGoogle).filter((b): b is BookInfo => !!b);
}

export function bookSourceName(): "kakao" | "google" {
  return process.env.KAKAO_REST_API_KEY ? "kakao" : "google";
}

/** 공급자 순서대로 시도해 처음으로 결과가 나온 것을 돌려준다. 모두 실패하면 마지막 오류를 던진다. */
async function firstNonEmpty(tries: (() => Promise<BookInfo[]>)[]): Promise<BookInfo[]> {
  let lastError: unknown = null;
  for (const attempt of tries) {
    try {
      const found = await attempt();
      if (found.length) return found;
    } catch (err) {
      lastError = err;
    }
  }
  if (lastError) throw lastError;
  return [];
}

export async function findByIsbn(raw: string): Promise<BookInfo[]> {
  const isbn = toIsbn13(raw);
  if (!isbn) return [];
  const books = await firstNonEmpty([
    () => searchKakao(isbn, "isbn"),
    () => searchGoogle(`isbn:${isbn}`),
  ]);
  return books.map((b) => ({ ...b, isbn: b.isbn ?? isbn }));
}

export async function searchBooks(query: string, author?: string): Promise<BookInfo[]> {
  const q = query.trim();
  if (!q) return [];
  const isbn = toIsbn13(q);
  if (isbn) return findByIsbn(isbn);
  const google = author ? `intitle:${q} inauthor:${author}` : q;
  return firstNonEmpty([
    () => searchKakao(author ? `${q} ${author}` : q, null),
    () => searchKakao(q, "title"),
    () => searchGoogle(google),
    () => (author ? searchGoogle(q) : Promise.resolve([])),
  ]);
}
