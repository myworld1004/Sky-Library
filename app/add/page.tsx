"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookForm, emptyBookForm, type BookFormValues } from "@/components/BookForm";
import { PhotoButton } from "@/components/PhotoButton";
import { Button } from "@/components/ui";
import { getServerConfig, lookupIsbn, trimDescription } from "@/lib/client/api";
import { findIsbnInImage } from "@/lib/client/barcode";
import { photoToDataUrl, resizeImage } from "@/lib/client/image";
import { notifyNewBook } from "@/lib/client/push";
import { addRecord } from "@/lib/repo";

/**
 * 책 추가: 표지 사진 찍기 → 제목·지은이 등 직접 적기 → 별점·감상.
 * 서버에 도서 API 키(국립중앙도서관 등)가 있으면 "뒷표지 바코드로 채우기"가 보인다.
 */
type Step =
  | { kind: "start"; note?: string }
  | { kind: "working"; message: string }
  | { kind: "form"; form: BookFormValues; note?: string }
  | { kind: "done"; title: string };

export default function AddPage() {
  const { child, kids, familyId } = useApp();
  const [step, setStep] = useState<Step>({ kind: "start" });
  const [isbnLookup, setIsbnLookup] = useState(false);
  const found = useRef<{ isbn: string | null; description: string }>({ isbn: null, description: "" });
  useEffect(() => {
    getServerConfig().then((c) => setIsbnLookup(c.isbnLookup));
  }, []);

  function restart(note?: string) {
    found.current = { isbn: null, description: "" };
    setStep({ kind: "start", note });
  }

  async function onBarcode(file: File) {
    setStep({ kind: "working", message: "바코드를 읽고 있어요…" });
    let isbn: string | null = null;
    try {
      isbn = await findIsbnInImage(await resizeImage(file, 1600, 0.92));
    } catch {
      // 아래 안내로
    }
    if (!isbn) return restart("바코드를 찾지 못했어요. 바코드가 크고 또렷하게 나오도록 다시 찍어주세요.");
    setStep({ kind: "working", message: "책 정보를 찾고 있어요…" });
    found.current = { isbn, description: "" };
    try {
      const [book] = await lookupIsbn(isbn);
      if (!book) {
        return setStep({ kind: "form", form: emptyBookForm(), note: "바코드는 읽었는데 책 정보가 없어요. 직접 적어주세요." });
      }
      found.current = { isbn: book.isbn ?? isbn, description: book.description };
      setStep({
        kind: "form",
        note: "책 정보를 채웠어요! 맞는지 확인하고, 표지를 찍어주세요.",
        form: {
          ...emptyBookForm(),
          title: book.title,
          authors: book.authors,
          publisher: book.publisher,
          publishedDate: book.publishedDate,
          summary: trimDescription(book.description),
          coverUrl: book.coverUrl,
        },
      });
    } catch {
      setStep({ kind: "form", form: emptyBookForm(), note: "책 정보를 불러오지 못했어요. 직접 적어주세요." });
    }
  }

  async function onPhoto(file: File) {
    try {
      found.current = { isbn: null, description: "" };
      setStep({ kind: "form", form: { ...emptyBookForm(), coverPhoto: await photoToDataUrl(file) } });
    } catch {
      setStep({ kind: "start", note: "사진을 불러오지 못했어요. 다시 찍어주세요." });
    }
  }

  async function save(values: BookFormValues) {
    await addRecord({ ...values, childId: child.id, isbn: found.current.isbn, description: found.current.description });
    void notifyNewBook(familyId, child.nickname, values.title);
    setStep({ kind: "done", title: values.title });
  }

  return (
    <main className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{kids.length > 1 ? `${child.avatar} ${child.nickname}의 책 추가` : "책 추가"}</h1>
        {step.kind === "form" && (
          <button onClick={() => restart()} className="text-sm font-semibold text-sky-ink/60">
            처음부터
          </button>
        )}
      </div>

      {step.kind === "start" && (
        <section className="space-y-3">
          {step.note && <p className="rounded-2xl bg-sun-soft px-4 py-3 font-semibold">{step.note}</p>}
          <PhotoButton onPhoto={onPhoto} className="flex items-center gap-4 rounded-3xl bg-sky-main p-5 text-white shadow-md">
            <span className="text-5xl" aria-hidden>📷</span>
            <span>
              <span className="block text-xl font-extrabold">앞표지 찍기</span>
              <span className="text-sm opacity-90">찍은 표지가 책장에 꽂혀요</span>
            </span>
          </PhotoButton>
          {isbnLookup && (
            <PhotoButton onPhoto={onBarcode} className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm">
              <span className="text-4xl" aria-hidden>🔖</span>
              <span>
                <span className="block text-lg font-bold">뒷표지 바코드로 채우기</span>
                <span className="text-sm text-sky-ink/65">제목·지은이·출판사가 자동으로 채워져요</span>
              </span>
            </PhotoButton>
          )}
          <Button variant="secondary" className="w-full" onClick={() => setStep({ kind: "form", form: emptyBookForm() })}>
            ✏️ 사진 없이 적기
          </Button>
        </section>
      )}

      {step.kind === "working" && (
        <section className="grid place-items-center gap-4 rounded-3xl bg-white py-16" aria-live="polite">
          <span className="animate-bounce text-5xl" aria-hidden>📚</span>
          <p className="font-bold">{step.message}</p>
        </section>
      )}

      {step.kind === "form" && (
        <section className="rounded-3xl bg-white p-5">
          {step.note && <p className="mb-4 rounded-2xl bg-sun-soft px-4 py-3 font-semibold">{step.note}</p>}
          <p className="mb-4 text-sm text-sky-ink/65">책 정보를 적고, 별점과 감상을 남겨요.</p>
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
            <Button onClick={() => restart()}>한 권 더</Button>
          </div>
        </section>
      )}
    </main>
  );
}
