"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookForm, emptyBookForm, type BookFormValues } from "@/components/BookForm";
import { PhotoButton } from "@/components/PhotoButton";
import { Button, inputClass } from "@/components/ui";
import { getServerConfig, lookupIsbn, makeSummary, recognizeCover, searchBooks, type ServerConfig } from "@/lib/client/api";
import { findIsbnInImage } from "@/lib/client/barcode";
import { resizeImage } from "@/lib/client/image";
import { addRecord } from "@/lib/repo";
import type { BookInfo } from "@/lib/types";

type Step =
  | { kind: "start"; note?: string }
  | { kind: "working"; message: string }
  | { kind: "search"; query: string; results: BookInfo[] | null; note?: string }
  | { kind: "needCover"; form: BookFormValues }
  | { kind: "form"; form: BookFormValues }
  | { kind: "done"; title: string };

const errorText = (err: unknown) => (err instanceof Error ? err.message : "문제가 생겼어요.");

export default function AddPage() {
  const { child } = useApp();
  const [step, setStep] = useState<Step>({ kind: "start" });
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const photo = useRef<Blob | null>(null); // 아이가 찍은 앞표지
  const chosen = useRef<{ isbn: string | null; description: string }>({ isbn: null, description: "" });

  useEffect(() => {
    getServerConfig().then(setConfig);
  }, []);

  function reset(note?: string) {
    photo.current = null;
    chosen.current = { isbn: null, description: "" };
    setStep({ kind: "start", note });
  }

  /** 찾은 책을 고르면 줄거리를 정리하고 확인 폼으로 */
  async function choose(book: BookInfo) {
    chosen.current = { isbn: book.isbn, description: book.description };
    setStep({ kind: "working", message: "줄거리를 정리하고 있어요…" });
    const summary = await makeSummary(book);
    const form: BookFormValues = {
      ...emptyBookForm(),
      title: book.title,
      authors: book.authors,
      publisher: book.publisher,
      publishedDate: book.publishedDate,
      summary,
      coverBlob: photo.current,
      coverUrl: book.coverUrl,
    };
    setStep(photo.current ? { kind: "form", form } : { kind: "needCover", form });
  }

  async function showIsbnResults(isbn: string) {
    setStep({ kind: "working", message: "책 정보를 찾고 있어요…" });
    chosen.current = { isbn, description: "" };
    try {
      const books = await lookupIsbn(isbn);
      if (books.length === 1) return choose(books[0]);
      setStep({
        kind: "search",
        query: "",
        results: books,
        note: books.length ? "어떤 책인지 골라주세요." : "바코드는 읽었는데 책 정보를 찾지 못했어요. 제목으로 찾거나 직접 적어주세요.",
      });
    } catch (err) {
      setStep({ kind: "search", query: "", results: null, note: errorText(err) });
    }
  }

  async function onCoverPhoto(file: File) {
    setStep({ kind: "working", message: "표지를 살펴보고 있어요…" });
    let jpeg: Blob;
    try {
      jpeg = await resizeImage(file);
    } catch {
      return reset("사진을 불러오지 못했어요. 다시 찍어주세요.");
    }
    // 뒷표지를 찍었다면 바코드로 바로 찾는다 (이 사진은 책장 표지로 쓰지 않음)
    const isbn = await findIsbnInImage(jpeg);
    if (isbn) return showIsbnResults(isbn);

    photo.current = jpeg;
    if (!config?.ai) {
      return setStep({ kind: "search", query: "", results: null, note: "책 제목을 적어 찾아주세요. 뒷표지 바코드를 찍으면 더 정확해요." });
    }
    try {
      const { reading, books } = await recognizeCover(jpeg);
      if (!reading.is_book_cover || !reading.title) {
        return setStep({ kind: "search", query: "", results: null, note: "표지 글자가 잘 안 보여요. 제목으로 찾거나 다시 찍어주세요." });
      }
      setStep({
        kind: "search",
        query: reading.title,
        results: books,
        note: books.length
          ? `표지에서 ‘${reading.title}’을(를) 읽었어요. 이 책이 맞나요?`
          : `표지에서 ‘${reading.title}’을(를) 읽었는데 책 정보를 찾지 못했어요. 직접 적어도 돼요.`,
      });
    } catch (err) {
      setStep({ kind: "search", query: "", results: null, note: `${errorText(err)} 제목으로 찾아주세요.` });
    }
  }

  async function onBarcodePhoto(file: File) {
    setStep({ kind: "working", message: "바코드를 읽고 있어요…" });
    try {
      const isbn = await findIsbnInImage(await resizeImage(file, 1600, 0.92));
      if (!isbn) return setStep({ kind: "start", note: "바코드를 찾지 못했어요. 바코드가 크고 또렷하게 나오도록 다시 찍어주세요." });
      await showIsbnResults(isbn);
    } catch {
      reset("사진을 불러오지 못했어요. 다시 찍어주세요.");
    }
  }

  async function runSearch(query: string) {
    if (!query.trim()) return;
    setStep({ kind: "search", query, results: null, note: "찾고 있어요…" });
    try {
      const results = await searchBooks(query);
      setStep({ kind: "search", query, results, note: results.length ? undefined : "찾는 책이 없어요. 다른 말로 찾거나 직접 적어주세요." });
    } catch (err) {
      setStep({ kind: "search", query, results: [], note: errorText(err) });
    }
  }

  function manualEntry() {
    setStep({ kind: "form", form: { ...emptyBookForm(), coverBlob: photo.current } });
  }

  async function save(values: BookFormValues) {
    await addRecord({ ...values, childId: child.id, isbn: chosen.current.isbn, description: chosen.current.description });
    setStep({ kind: "done", title: values.title });
  }

  return (
    <main className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">책 추가</h1>
        {step.kind !== "start" && step.kind !== "done" && (
          <button onClick={() => reset()} className="text-sm font-semibold text-sky-ink/60">
            처음부터
          </button>
        )}
      </div>

      {step.kind === "start" && (
        <section className="space-y-3">
          {step.note && <p className="rounded-2xl bg-sun-soft px-4 py-3 font-semibold">{step.note}</p>}
          <PhotoButton onPhoto={onCoverPhoto} className="flex items-center gap-4 rounded-3xl bg-sky-main p-5 text-white shadow-md">
            <span className="text-5xl" aria-hidden>📷</span>
            <span>
              <span className="block text-xl font-extrabold">앞표지 찍기</span>
              <span className="text-sm opacity-90">{config?.ai === false ? "찍은 표지는 책장에 꽂혀요" : "표지를 찍으면 책 정보가 채워져요"}</span>
            </span>
          </PhotoButton>
          <PhotoButton onPhoto={onBarcodePhoto} className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm">
            <span className="text-4xl" aria-hidden>🔖</span>
            <span>
              <span className="block text-lg font-bold">뒷표지 바코드 찍기</span>
              <span className="text-sm text-sky-ink/65">가장 정확해요. 그다음 앞표지를 찍어요.</span>
            </span>
          </PhotoButton>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setStep({ kind: "search", query: "", results: null })}>
              🔍 제목으로 찾기
            </Button>
            <Button variant="secondary" onClick={manualEntry}>
              ✏️ 직접 적기
            </Button>
          </div>
        </section>
      )}

      {step.kind === "working" && (
        <section className="grid place-items-center gap-4 rounded-3xl bg-white py-16" aria-live="polite">
          <span className="animate-bounce text-5xl" aria-hidden>📚</span>
          <p className="font-bold">{step.message}</p>
        </section>
      )}

      {step.kind === "search" && (
        <section className="space-y-4">
          {step.note && <p className="rounded-2xl bg-sun-soft px-4 py-3 font-semibold" aria-live="polite">{step.note}</p>}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(new FormData(e.currentTarget).get("q") as string);
            }}
          >
            <input name="q" className={inputClass} defaultValue={step.query} placeholder="책 제목 또는 ISBN" autoFocus={!step.query} key={step.query} />
            <Button type="submit" className="shrink-0">찾기</Button>
          </form>
          {step.results && step.results.length > 0 && (
            <ul className="space-y-3">
              {step.results.map((book, i) => (
                <li key={`${book.isbn ?? book.title}-${i}`} className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm">
                  <div className="aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg bg-sky-soft">
                    {book.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- 외부 도서 API 표지
                      <img src={book.coverUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full place-items-center text-2xl" aria-hidden>📘</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-snug">{book.title}</p>
                    <p className="truncate text-sm text-sky-ink/70">{book.authors.join(", ")}</p>
                    <p className="text-xs text-sky-ink/55">
                      {[book.publisher, book.publishedDate.slice(0, 4)].filter(Boolean).join(" · ")}
                    </p>
                    <button onClick={() => choose(book)} className="mt-2 rounded-xl bg-sky-main px-3 py-1.5 text-sm font-bold text-white">
                      이 책이에요
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-3">
            <PhotoButton onPhoto={onBarcodePhoto} className="rounded-2xl bg-white px-4 py-3 text-center font-bold text-sky-deep ring-1 ring-sky-main/30">
              🔖 바코드 찍기
            </PhotoButton>
            <Button variant="secondary" onClick={manualEntry}>
              ✏️ 직접 적기
            </Button>
          </div>
        </section>
      )}

      {step.kind === "needCover" && (
        <section className="space-y-3 rounded-3xl bg-white p-5 text-center">
          <p className="text-lg font-bold">‘{step.form.title}’을(를) 찾았어요!</p>
          <p className="text-sky-ink/70">이제 앞표지를 찍어서 책장에 꽂아요.</p>
          <PhotoButton
            onPhoto={async (file) => {
              try {
                const jpeg = await resizeImage(file);
                photo.current = jpeg;
                setStep({ kind: "form", form: { ...step.form, coverBlob: jpeg } });
              } catch {
                setStep({ kind: "form", form: step.form });
              }
            }}
            className="block rounded-2xl bg-sky-main px-5 py-4 text-lg font-extrabold text-white"
          >
            📷 앞표지 찍기
          </PhotoButton>
          <button onClick={() => setStep({ kind: "form", form: step.form })} className="text-sm font-semibold text-sky-ink/60">
            건너뛰기 (공식 표지 쓰기)
          </button>
        </section>
      )}

      {step.kind === "form" && (
        <section className="rounded-3xl bg-white p-5">
          <p className="mb-4 text-sm text-sky-ink/65">내용이 맞는지 확인하고, 별점과 감상을 남겨요.</p>
          <BookForm initial={step.form} submitLabel="책장에 꽂기" onSubmit={save} />
        </section>
      )}

      {step.kind === "done" && (
        <section className="animate-pop space-y-4 rounded-3xl bg-white p-8 text-center">
          <p className="text-6xl" aria-hidden>🎉</p>
          <p className="text-xl font-extrabold">‘{step.title}’을(를) 책장에 꽂았어요!</p>
          <p className="text-sky-ink/70">부모님이 확인하면 읽은 권수가 올라가요.</p>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <Link href="/" className="rounded-2xl bg-white px-4 py-3 font-bold text-sky-deep ring-1 ring-sky-main/30">
              책장 보기
            </Link>
            <Button onClick={() => reset()}>한 권 더</Button>
          </div>
        </section>
      )}
    </main>
  );
}
