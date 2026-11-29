"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { LEAGUES } from "@/lib/constants";
import { DockedLogo, LeaguePills, LogoRow, compByCode, swapText, type Code } from "./LeagueSwitch";

const CODES = LEAGUES.map((l) => l.code) as Code[];

function LeagueHeading({ code }: { code: Code }) {
  return (
    <h1 className="font-poster mt-6 pr-32 text-5xl uppercase leading-[0.86] sm:pr-52 sm:text-6xl lg:pr-72 lg:text-7xl">
      <span className="sr-only">{compByCode(code).name}: </span>This week
    </h1>
  );
}

export function FixturesPoster({
  league,
  onLeague,
  weekLabel,
  counts,
}: {
  league: Code | null;
  onLeague: (c: Code | null) => void;
  weekLabel: string | null;
  counts: Record<string, number>;
}) {
  const reduce = useReducedMotion();
  const backRef = useRef<HTMLButtonElement>(null);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  // Focus the back button when a league opens (not on every switch, so
  // keyboard users stay on the pills while browsing).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (league && !wasOpen.current) backRef.current?.focus({ preventScroll: true });
    wasOpen.current = !!league;
  }, [league]);

  useEffect(() => {
    if (!league) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onLeague(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [league, onLeague]);

  return (
    <section className="hero-blue relative left-1/2 w-screen -translate-x-1/2 overflow-hidden pb-14 pt-20 text-white sm:pt-24">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(70% 70% at 30% 30%, rgba(255,255,255,.10), transparent 70%)" }} />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-8">
        <LayoutGroup id="fixtures-leagues">
          <AnimatePresence mode="popLayout" initial={false}>
            {league === null ? (
              <motion.div key="all" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
                <h1 className="font-poster text-balance text-5xl uppercase leading-[0.86] sm:text-6xl lg:text-7xl">
                  This week&apos;s ties.
                </h1>
                <div className="mt-8">
                  <LogoRow codes={CODES} onOpen={onLeague} label="Filter fixtures by league" size="h-14 w-14 sm:h-16 sm:w-16 lg:h-24 lg:w-24" />
                </div>
              </motion.div>
            ) : (
              <motion.div key="league" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                <div className="relative">
                  <DockedLogo code={league} />
                  <div className="pr-32 sm:pr-52 lg:pr-72">
                    <button
                      ref={backRef}
                      type="button"
                      onClick={() => onLeague(null)}
                      className="pressable inline-flex h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-medium text-white hover:border-white hover:bg-white/10"
                    >
                      <span aria-hidden>←</span> All leagues
                    </button>
                  </div>
                  <AnimatePresence mode="wait" initial={!reduce}>
                    <motion.div key={league} variants={reduce ? undefined : swapText} initial="initial" animate="animate" exit="exit">
                      <LeagueHeading code={league} />
                    </motion.div>
                  </AnimatePresence>
                  <div className="mt-6">
                    <LeaguePills codes={CODES} active={league} onSwitch={onLeague} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-10 rounded-t-[2.5rem] bg-mist" />
    </section>
  );
}
