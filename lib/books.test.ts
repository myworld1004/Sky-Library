import { afterEach, describe, expect, it, vi } from "vitest";
import { pickIsbn, toIsbn13 } from "./isbn";
import { findByIsbn, fromGoogle, fromKakao, fromNlk, nlkAuthors } from "./server/books";

describe("ISBN", () => {
  it("ISBN-13 검증", () => {
    expect(toIsbn13("978-0-306-40615-7")).toBe("9780306406157");
    expect(toIsbn13("9780306406158")).toBeNull();
  });
  it("ISBN-10 → 13 변환", () => {
    expect(toIsbn13("0306406152")).toBe("9780306406157");
  });
  it("여러 ISBN 중 유효한 것", () => {
    expect(pickIsbn("0306406152 9780306406157")).toBe("9780306406157");
    expect(pickIsbn("")).toBeNull();
  });
});

describe("공급자 응답 정리", () => {
  it("카카오", () => {
    expect(
      fromKakao({
        title: "구름빵 ",
        contents: "비 오는 날 아침…",
        isbn: "0306406152 9780306406157",
        datetime: "2004-09-01T00:00:00.000+09:00",
        authors: ["백희나"],
        publisher: "한솔수북",
        thumbnail: "https://example.com/c.jpg",
      }),
    ).toEqual({
      isbn: "9780306406157",
      title: "구름빵",
      authors: ["백희나"],
      publisher: "한솔수북",
      publishedDate: "2004-09-01",
      description: "비 오는 날 아침…",
      coverUrl: "https://example.com/c.jpg",
    });
  });
  it("Google Books (http 표지 → https)", () => {
    const book = fromGoogle({
      volumeInfo: {
        title: "구름빵",
        authors: ["백희나"],
        publishedDate: "2004",
        industryIdentifiers: [{ type: "ISBN_10", identifier: "0306406152" }],
        imageLinks: { thumbnail: "http://books.google.com/x" },
      },
    });
    expect(book).toMatchObject({ isbn: "9780306406157", coverUrl: "https://books.google.com/x" });
  });
  it("제목 없는 항목은 버림", () => {
    expect(fromGoogle({ volumeInfo: {} })).toBeNull();
  });
});

describe("findByIsbn 공급자 순서", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("카카오 키가 있으면 카카오, 결과 없으면 Google로", async () => {
    vi.stubEnv("KAKAO_REST_API_KEY", "test");
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL) => {
        calls.push(url.hostname);
        if (url.hostname === "dapi.kakao.com") return Response.json({ documents: [] });
        return Response.json({ items: [{ volumeInfo: { title: "구름빵" } }] });
      }),
    );
    const books = await findByIsbn("9780306406157");
    expect(calls).toEqual(["dapi.kakao.com", "www.googleapis.com"]);
    expect(books[0]).toMatchObject({ title: "구름빵", isbn: "9780306406157" });
  });

  it("잘못된 ISBN은 조회하지 않음", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await findByIsbn("123")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("국립중앙도서관", () => {
  it("지은이 정리", () => {
    expect(nlkAuthors("지은이: 백희나")).toEqual(["백희나"]);
    expect(nlkAuthors("백희나 글·그림")).toEqual(["백희나"]);
    expect(nlkAuthors("앤서니 브라운 지음 ; 장미란 옮김")).toEqual(["앤서니 브라운", "장미란"]);
  });
  it("응답 정리 (날짜 YYYYMMDD → YYYY-MM-DD, http 표지 → https)", () => {
    expect(
      fromNlk({ TITLE: "구름빵", AUTHOR: "백희나 글·그림", PUBLISHER: "한솔수북", PUBLISH_PREDATE: "20040901", EA_ISBN: "9780306406157", TITLE_URL: "http://cover.nl.go.kr/x.jpg" }),
    ).toEqual({ isbn: "9780306406157", title: "구름빵", authors: ["백희나"], publisher: "한솔수북", publishedDate: "2004-09-01", description: "", coverUrl: "https://cover.nl.go.kr/x.jpg" });
  });
  it("제목 없으면 버림", () => expect(fromNlk({ AUTHOR: "x" })).toBeNull());
  it("키가 있으면 국립중앙도서관 먼저", async () => {
    vi.stubEnv("NLK_API_KEY", "k");
    const hosts: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => { hosts.push(url.hostname); return Response.json({ TOTAL_COUNT: "1", docs: [{ TITLE: "구름빵" }] }); }));
    const books = await findByIsbn("9780306406157");
    expect(hosts).toEqual(["www.nl.go.kr"]);
    expect(books[0]).toMatchObject({ title: "구름빵", isbn: "9780306406157" });
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
