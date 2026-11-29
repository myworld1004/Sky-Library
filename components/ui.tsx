"use client";

import { useEffect } from "react";

export const inputClass =
  "w-full rounded-2xl border border-sky-main/25 bg-white px-4 py-3 text-base outline-none focus:border-sky-main focus:ring-2 focus:ring-sky-main/20";

type Variant = "primary" | "secondary" | "danger" | "sun";

const variants: Record<Variant, string> = {
  primary: "bg-sky-main text-white hover:bg-sky-deep",
  secondary: "bg-white text-sky-deep ring-1 ring-sky-main/30 hover:bg-sky-soft",
  danger: "bg-white text-berry ring-1 ring-berry/40 hover:bg-berry/5",
  sun: "bg-sun text-sky-ink hover:brightness-95",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-2xl px-5 py-3 text-base font-bold transition disabled:opacity-50 ${variants[variant]} ${className}`}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-sky-ink/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sky-ink/55">{hint}</span>}
    </label>
  );
}

export function Stars({ value, onChange, size = "text-3xl" }: { value: number; onChange?: (v: number) => void; size?: string }) {
  return (
    <div className="flex gap-1" role={onChange ? "radiogroup" : "img"} aria-label={onChange ? "별점" : `별 ${value}개`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`별 ${n}개`} onClick={() => onChange(n)} className={`${size} leading-none`}>
            {n <= value ? "⭐" : "☆"}
          </button>
        ) : (
          <span key={n} className={`${size} leading-none`} aria-hidden>
            {n <= value ? "⭐" : "☆"}
          </span>
        ),
      )}
    </div>
  );
}

/** 아래에서 올라오는 시트 (휴대폰) / 가운데 창 (큰 화면) */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-sky-ink/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="safe-bottom max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="grid h-10 w-10 place-items-center rounded-full bg-sky-soft text-xl">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="h-4 w-full overflow-hidden rounded-full bg-white/70" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full rounded-full bg-sun transition-all" style={{ width: `${Math.max(4, value * 100)}%` }} />
    </div>
  );
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일` : ymd;
}
