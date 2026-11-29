"use client";

export const AVATARS = ["🐻", "🐰", "🦊", "🐼", "🐯", "🐧", "🦄", "🐳", "🐶", "🐱"];

export function AvatarPicker({ value, onChange, labelledBy }: { value: string; onChange: (v: string) => void; labelledBy?: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={labelledBy}>
      {AVATARS.map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={value === a}
          onClick={() => onChange(a)}
          className={`grid h-12 w-12 place-items-center rounded-2xl text-2xl ${
            value === a ? "bg-sky-main/15 ring-2 ring-sky-main" : "bg-sky-soft"
          }`}
        >
          {a}
        </button>
      ))}
    </div>
  );
}
