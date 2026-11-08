"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const ITEMS = [
  { href: "/fixtures", label: "Fixtures", hint: "This week" },
  { href: "/predict", label: "Predict", hint: "Name your tie" },
  { href: "/simulator", label: "Simulator", hint: "Title odds" },
  { href: "/model", label: "Model", hint: "Honest numbers" },
];

/** Two-pill wordmark: solid MATCHDAY + lime FATE with a speech-bubble tail. */
export function BrandMark({ onBlue = false }: { onBlue?: boolean }) {
  return (
    <span className="inline-flex items-center font-display text-[13px] font-black uppercase leading-none tracking-tight" style={{ fontStretch: "100%" }}>
      <span className={`rounded-full px-3 py-2 ${onBlue ? "bg-white text-[#1b3fe4]" : "bg-ink text-cream"}`}>Matchday</span>
      <span className="relative -ml-1 rounded-full border-2 border-lime bg-lime px-3 py-[6px] text-ink">
        Fate
        <svg viewBox="0 0 12 10" className="absolute -bottom-[7px] right-3 h-2.5 w-3" aria-hidden>
          <path d="M0 0h12L3 10z" fill="#C6F135" />
        </svg>
      </span>
    </span>
  );
}

export function NavBar() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  // Every page opens on a royal-blue poster, so the nav always sits on blue.
  const onBlue = true;

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pill = onBlue
    ? "border-white/45 text-white hover:border-white hover:bg-white/10"
    : "border-ink/20 text-ink hover:border-ink hover:bg-ink/5";
  const activePill = onBlue ? "border-white bg-white text-[#1b3fe4]" : "border-ink bg-ink text-cream";

  return (
    <>
      <nav aria-label="Primary" ref={rootRef} className="absolute inset-x-0 top-0 z-40">
        <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-5 sm:px-8">
          <Link href="/" aria-label="Matchday Fate home" className="pressable rounded-full">
            <BrandMark onBlue={onBlue} />
          </Link>

          <div className="hidden items-center gap-2 md:flex">
            {ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`pressable rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${active ? activePill : pill}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/predict"
              className={`pressable hidden h-10 items-center rounded-full border px-5 text-sm font-semibold transition-colors sm:inline-flex ${
                onBlue ? "border-white text-white hover:bg-white hover:text-[#1b3fe4]" : "border-ink text-ink hover:bg-ink hover:text-cream"
              }`}
            >
              Predict a match
            </Link>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="nav-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((v) => !v)}
              className={`pressable grid h-10 w-10 place-items-center rounded-full border md:hidden ${onBlue ? "border-white/60 text-white" : "border-ink/30 text-ink"}`}
            >
              <span aria-hidden className="relative block h-3 w-4">
                <span className={`absolute left-0 h-[2px] w-4 rounded bg-current transition-transform duration-200 ${open ? "top-[5px] rotate-45" : "top-0"}`} />
                <span className={`absolute left-0 h-[2px] w-4 rounded bg-current transition-transform duration-200 ${open ? "top-[5px] -rotate-45" : "top-[10px]"}`} />
              </span>
            </button>
          </div>

          <div
            id="nav-menu"
            aria-hidden={!open}
            ref={(el) => {
              if (el) (el as HTMLElement & { inert?: boolean }).inert = !open;
            }}
            className={`absolute left-4 right-4 top-full overflow-hidden rounded-3xl bg-white p-2 text-ink shadow-2xl transition-[opacity,transform] duration-150 ease-out sm:left-8 sm:right-8 md:hidden ${
              open ? "visible opacity-100" : "invisible -translate-y-1 opacity-0"
            }`}
          >
            {ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-2xl px-5 py-4 hover:bg-royal/[0.06]"
              >
                <span className="font-display text-2xl uppercase">{item.label}</span>
                <span className="text-[11px] text-ink/60 font-medium">{item.hint}</span>
              </Link>
            ))}
          </div>
        </div>
      </nav>
    </>
  );
}
