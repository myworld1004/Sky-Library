"use client";

import { useState } from "react";
import { photoToDataUrl } from "@/lib/client/image";
import type { EditableFields } from "@/lib/repo";
import { CoverImage } from "./CoverImage";
import { PhotoButton } from "./PhotoButton";
import { Button, Field, inputClass, Stars, today } from "./ui";

export type BookFormValues = EditableFields;

export function emptyBookForm(): BookFormValues {
  return {
    title: "",
    authors: [],
    publisher: "",
    publishedDate: "",
    summary: "",
    readDate: today(),
    rating: 0,
    review: "",
    coverPhoto: null,
    coverUrl: null,
  };
}

export function pickEditable(r: BookFormValues): BookFormValues {
  const { title, authors, publisher, publishedDate, summary, readDate, rating, review, coverPhoto, coverUrl } = r;
  return { title, authors, publisher, publishedDate, summary, readDate, rating, review, coverPhoto, coverUrl };
}

/** 책 정보 확인·수정 폼 (자동 입력된 값도 모두 고칠 수 있음) */
export function BookForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: BookFormValues;
  submitLabel: string;
  onSubmit: (values: BookFormValues) => Promise<void>;
}) {
  const [v, setV] = useState(initial);
  const [authorsText, setAuthorsText] = useState(initial.authors.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof BookFormValues>(key: K, value: BookFormValues[K]) => setV((prev) => ({ ...prev, [key]: value }));

  async function retake(file: File) {
    try {
      set("coverPhoto", await photoToDataUrl(file));
    } catch {
      setError("사진을 불러오지 못했어요.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!v.title.trim()) return setError("책 제목을 적어주세요.");
    if (v.rating < 1) return setError("별점을 골라주세요.");
    setSaving(true);
    try {
      await onSubmit({
        ...pickEditable(v),
        title: v.title.trim(),
        authors: authorsText.split(",").map((a) => a.trim()).filter(Boolean),
        publisher: v.publisher.trim(),
        review: v.review.trim(),
        summary: v.summary.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했어요.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-4">
        <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-xl bg-sky-soft shadow">
          <CoverImage photo={v.coverPhoto} url={v.coverUrl} title={v.title || "표지"} />
        </div>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <PhotoButton onPhoto={retake} className="rounded-xl bg-sky-soft px-3 py-2 font-bold text-sky-deep">
            📷 표지 {v.coverPhoto ? "다시 찍기" : "찍기"}
          </PhotoButton>
          {v.coverPhoto && v.coverUrl && (
            <button type="button" onClick={() => set("coverPhoto", null)} className="rounded-xl px-3 py-2 text-left font-semibold text-sky-ink/70 ring-1 ring-sky-main/20">
              공식 표지로 바꾸기
            </button>
          )}
        </div>
      </div>

      <Field label="제목">
        <input className={inputClass} value={v.title} onChange={(e) => set("title", e.target.value)} required />
      </Field>
      <Field label="지은이" hint="여러 명이면 쉼표(,)로 나눠 적어요.">
        <input className={inputClass} value={authorsText} onChange={(e) => setAuthorsText(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="출판사">
          <input className={inputClass} value={v.publisher} onChange={(e) => set("publisher", e.target.value)} />
        </Field>
        <Field label="출판일">
          <input className={inputClass} value={v.publishedDate} onChange={(e) => set("publishedDate", e.target.value)} placeholder="2020-05-01" />
        </Field>
      </div>
      <Field label="줄거리">
        <textarea className={`${inputClass} min-h-24`} value={v.summary} onChange={(e) => set("summary", e.target.value)} />
      </Field>

      <hr className="border-sky-main/15" />

      <Field label="다 읽은 날">
        <input className={inputClass} type="date" value={v.readDate} max={today()} onChange={(e) => set("readDate", e.target.value)} required />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-bold text-sky-ink/80">얼마나 재미있었나요?</span>
        <Stars value={v.rating} onChange={(n) => set("rating", n)} size="text-4xl" />
      </div>
      <Field label="한 줄 감상">
        <input className={inputClass} value={v.review} onChange={(e) => set("review", e.target.value)} maxLength={100} placeholder="가장 기억에 남는 장면은?" />
      </Field>

      {error && <p className="text-sm font-semibold text-berry">{error}</p>}
      <Button type="submit" disabled={saving} className="w-full">
        {saving ? "저장하는 중…" : submitLabel}
      </Button>
    </form>
  );
}
