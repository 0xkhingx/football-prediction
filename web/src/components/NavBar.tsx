"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sash } from "./Sash";
import { Thumb } from "./Thumb";

const ITEMS = [
  { href: "/", label: "Home", icon: "M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" },
  { href: "/fixtures", label: "Fixtures", icon: "M6.5 5h11a3 3 0 0 1 3 3v9.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M3.5 10h17" },
  { href: "/predict", label: "Predict", icon: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" },
  { href: "/simulator", label: "Simulator", icon: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" },
  { href: "/model", label: "Model", icon: "M5 20v-9M12 20V4M19 20v-6" },
];

/** Sash symbol + MATCHDAY wordmark (brand/matchday-guidelines.pdf). */
export function BrandMark({ onBlue = false }: { onBlue?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-[26px] uppercase leading-none ${onBlue ? "text-white" : "text-royal"}`}>
      <Sash className="h-8 w-8" />
      <span className={onBlue ? "" : "text-ink"}>Matchday</span>
    </span>
  );
}

export function NavBar() {
  const pathname = usePathname();

  return (
    <>
      {/* top bar: every page opens on a royal-blue poster, so it sits on blue */}
      <nav aria-label="Primary" className="absolute inset-x-0 top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-5 sm:px-8">
          <Link href="/" aria-label="Matchday home" className="pressable rounded-full">
            <BrandMark onBlue />
          </Link>

          <div className="hidden items-center gap-2 md:flex">
            {ITEMS.slice(1).map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`pressable rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${
                    active ? "border-white bg-white text-[#1b3fe4]" : "border-white/45 text-white hover:border-white hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <Link
            href="/predict"
            className="pressable hidden h-10 items-center rounded-full border border-white px-5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-[#1b3fe4] md:inline-flex"
          >
            Predict a match
          </Link>
        </div>
      </nav>

      {/* phones: floating frosted pill; the active tab expands to show its label */}
      <nav
        aria-label="Primary, mobile"
        className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex h-16 max-w-md items-center justify-between rounded-full border border-white/80 bg-white/60 p-2 shadow-[0_18px_40px_-16px_rgba(6,18,90,.5),inset_0_1px_0_rgba(255,255,255,.9)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
      >
        {ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={active ? undefined : item.label}
              className={`pressable relative isolate inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold ${
                active ? "pl-3.5 pr-4 text-white" : "w-12 text-ink"
              }`}
            >
              {active && <Thumb id="nav-pill" className="bg-ink" />}
              <svg
                viewBox="0 0 24 24"
                className={`h-[22px] w-[22px] ${active ? "text-lime" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d={item.icon} />
              </svg>
              {active && item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
