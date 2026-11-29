import type { ReadingRecord } from "@/lib/types";

export function StatusBadge({ record, compact = false }: { record: ReadingRecord; compact?: boolean }) {
  const map = {
    pending: { text: compact ? "확인 중" : "부모님 확인 중", cls: "bg-sun text-sky-ink" },
    approved: record.counted
      ? { text: "인정 완료", cls: "bg-leaf text-white" }
      : { text: "다시 읽음", cls: "bg-sky-main text-white" },
    rejected: { text: compact ? "인정 안 됨" : "인정되지 않았어요", cls: "bg-berry text-white" },
  } as const;
  const { text, cls } = map[record.status];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${cls}`}>{text}</span>;
}
