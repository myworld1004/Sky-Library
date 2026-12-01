"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "내 책장", icon: "📚" },
  { href: "/add", label: "책 추가", icon: "📷", primary: true },
  { href: "/monsters", label: "도감", icon: "🥚" },
  { href: "/points", label: "포인트", icon: "⭐" },
  { href: "/parent", label: "부모 메뉴", icon: "🔒" },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-sky-main/15 bg-white/95 backdrop-blur">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map((tab) => {
          const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active ? "text-sky-deep" : "text-sky-ink/55"
                }`}
              >
                <span
                  className={`grid h-10 w-10 place-items-center rounded-2xl text-2xl ${
                    tab.primary ? "bg-sky-main text-white shadow-md" : active ? "bg-sky-soft" : ""
                  }`}
                  aria-hidden
                >
                  {tab.icon}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
