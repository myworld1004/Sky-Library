"use client";

import { useState } from "react";
import { deleteRecord, updateRecord } from "@/lib/repo";
import type { ReadingRecord } from "@/lib/types";
import { useApp } from "./AppProvider";
import { BookForm, pickEditable } from "./BookForm";
import { CoverImage } from "./CoverImage";
import { StatusBadge } from "./StatusBadge";
import { Button, formatDate, Sheet, Stars } from "./ui";

export function BookDetail({ record, onClose }: { record: ReadingRecord; onClose: () => void }) {
  const { parentUnlocked, toast } = useApp();
  const [editing, setEditing] = useState(false);
  // 인정된 책을 지우면 권수가 줄어드니 부모만 지울 수 있게 한다
  const canDelete = record.status !== "approved" || parentUnlocked;

  async function remove() {
    if (!confirm(`'${record.title}' 기록을 지울까요?`)) return;
    await deleteRecord(record.id);
    toast("기록을 지웠어요.");
    onClose();
  }

  if (editing) {
    return (
      <Sheet title="책 정보 고치기" onClose={() => setEditing(false)}>
        <BookForm
          initial={pickEditable(record)}
          submitLabel="고친 내용 저장"
          onSubmit={async (values) => {
            await updateRecord(record.id, values);
            toast("고쳤어요.");
            setEditing(false);
          }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet title={record.title} onClose={onClose}>
      <div className="flex gap-4">
        <div className="aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-xl shadow-md">
          <CoverImage photo={record.coverPhoto} url={record.coverUrl} title={record.title} />
        </div>
        <dl className="min-w-0 space-y-1 text-sm">
          <StatusBadge record={record} />
          {record.authors.length > 0 && (
            <div>
              <dt className="sr-only">지은이</dt>
              <dd className="font-bold">{record.authors.join(", ")}</dd>
            </div>
          )}
          {record.publisher && (
            <div className="flex gap-1">
              <dt className="text-sky-ink/55">출판사</dt>
              <dd>{record.publisher}</dd>
            </div>
          )}
          {record.publishedDate && (
            <div className="flex gap-1">
              <dt className="text-sky-ink/55">출판일</dt>
              <dd>{formatDate(record.publishedDate)}</dd>
            </div>
          )}
          <div className="flex gap-1">
            <dt className="text-sky-ink/55">읽은 날</dt>
            <dd>{formatDate(record.readDate)}</dd>
          </div>
        </dl>
      </div>

      {record.decidedBy && record.status !== "pending" && (
        <p className="mt-3 text-xs text-sky-ink/55">
          {record.decidedBy} 님이 {record.status === "approved" ? "인정했어요" : "인정하지 않았어요"}
        </p>
      )}
      {record.status === "approved" && !record.counted && (
        <p className="mt-4 rounded-2xl bg-sky-soft px-4 py-3 text-sm">다시 읽은 책이라 기록만 남고 권수에는 들어가지 않아요.</p>
      )}

      <section className="mt-5 space-y-2">
        <Stars value={record.rating} size="text-2xl" />
        {record.review && <p className="rounded-2xl bg-sun-soft px-4 py-3 font-semibold">“{record.review}”</p>}
      </section>

      {record.summary && (
        <section className="mt-5">
          <h3 className="mb-1 text-sm font-bold text-sky-ink/60">줄거리</h3>
          <p className="leading-relaxed">{record.summary}</p>
        </section>
      )}
      {record.description && record.description !== record.summary && (
        <details className="mt-3 text-sm text-sky-ink/70">
          <summary className="cursor-pointer font-semibold">책 소개 더보기</summary>
          <p className="mt-2 leading-relaxed">{record.description}</p>
        </details>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={() => setEditing(true)}>
          고치기
        </Button>
        {canDelete ? (
          <Button variant="danger" onClick={remove}>
            지우기
          </Button>
        ) : (
          <p className="self-center text-xs text-sky-ink/55">인정된 책은 부모 메뉴 잠금을 풀어야 지울 수 있어요.</p>
        )}
      </div>
    </Sheet>
  );
}
