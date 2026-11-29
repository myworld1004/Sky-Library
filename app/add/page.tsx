"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookForm, emptyBookForm, type BookFormValues } from "@/components/BookForm";
import { PhotoButton } from "@/components/PhotoButton";
import { Button } from "@/components/ui";
import { photoToDataUrl } from "@/lib/client/image";
import { addRecord } from "@/lib/repo";

/**
 * 책 추가: 표지 사진 찍기 → 제목·지은이 등 직접 적기 → 별점·감상.
 * (표지 AI 인식·바코드 자동 입력은 지금은 꺼 둠. 서버 쪽 코드는 app/api, lib/server 에 남아 있음)
 */
type Step = { kind: "start"; note?: string } | { kind: "form"; form: BookFormValues } | { kind: "done"; title: string };

export default function AddPage() {
  const { child, kids } = useApp();
  const [step, setStep] = useState<Step>({ kind: "start" });

  async function onPhoto(file: File) {
    try {
      setStep({ kind: "form", form: { ...emptyBookForm(), coverPhoto: await photoToDataUrl(file) } });
    } catch {
      setStep({ kind: "start", note: "사진을 불러오지 못했어요. 다시 찍어주세요." });
    }
  }

  async function save(values: BookFormValues) {
    await addRecord({ ...values, childId: child.id, isbn: null, description: "" });
    setStep({ kind: "done", title: values.title });
  }

  return (
    <main className="space-y-5 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{kids.length > 1 ? `${child.avatar} ${child.nickname}의 책 추가` : "책 추가"}</h1>
        {step.kind === "form" && (
          <button onClick={() => setStep({ kind: "start" })} className="text-sm font-semibold text-sky-ink/60">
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
          <Button variant="secondary" className="w-full" onClick={() => setStep({ kind: "form", form: emptyBookForm() })}>
            ✏️ 사진 없이 적기
          </Button>
        </section>
      )}

      {step.kind === "form" && (
        <section className="rounded-3xl bg-white p-5">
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
            <Button onClick={() => setStep({ kind: "start" })}>한 권 더</Button>
          </div>
        </section>
      )}
    </main>
  );
}
