"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { COMPETITIONS } from "@/lib/constants";
import { favourite, useFixtures, useSimulation } from "@/lib/useData";
import { formatDate, groupWeeks, nearestWeekIndex } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";
import { DockedLogo, EASE, LeaguePills, LogoRow, swapText, type Code } from "./LeagueSwitch";

/* ———————————————————— hand-drawn bits ———————————————————— */

const LIME = "#C6F135";

/** Brushy hash, like a marker tag on a poster. */
function ScribbleHash({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden fill="none" stroke={LIME} strokeWidth="17" strokeLinecap="round">
      <path pathLength={1} className="draw-in" d="M44 12 C 40 45, 36 78, 30 110" />
      <path pathLength={1} className="draw-in" style={{ animationDelay: "120ms" }} d="M86 10 C 82 44, 78 78, 72 108" />
      <path pathLength={1} className="draw-in" style={{ animationDelay: "240ms" }} d="M12 42 C 45 38, 80 36, 112 34" />
      <path pathLength={1} className="draw-in" style={{ animationDelay: "360ms" }} d="M8 80 C 42 76, 76 74, 108 72" />
    </svg>
  );
}

/** Looping arrow that curls down from the headline. */
function CurlArrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 260" className={className} aria-hidden fill="none" stroke={LIME} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
      <path pathLength={1} className="draw-in" style={{ animationDelay: "500ms" }} d="M30 30 C 120 0, 210 40, 180 110 C 160 160, 90 150, 100 110 C 110 70, 170 90, 160 170 C 152 215, 110 238, 70 236" />
      <path pathLength={1} className="draw-in" style={{ animationDelay: "1300ms" }} d="M96 212 L 66 236 L 100 252" />
    </svg>
  );
}

/** Squiggle arrow pointing up-right at the cards. */
function SquiggleArrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden fill="none" stroke={LIME} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
      <path pathLength={1} className="draw-in" style={{ animationDelay: "700ms" }} d="M10 120 C 30 70, 60 130, 80 85 C 98 45, 120 100, 150 50 L 182 22" />
      <path pathLength={1} className="draw-in" style={{ animationDelay: "1500ms" }} d="M146 20 L 184 20 L 180 58" />
    </svg>
  );
}

/** Rotating lime sticker, links to the predictor. */
function Sticker({ className = "" }: { className?: string }) {
  const text = "PREDICT A MATCH • FREE • NO ODDS • ";
  return (
    <Link href="/predict" aria-label="Predict a match — free, no odds" className={`pressable group block rounded-full ${className}`}>
      <span className="relative block h-full w-full rounded-full bg-lime shadow-[0_18px_40px_-12px_rgba(0,0,0,.45)] transition-transform duration-300 group-hover:scale-105">
        <svg viewBox="0 0 200 200" className="spin-slow absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <path id="sticker-ring" d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" />
          </defs>
          <text fontFamily="var(--font-display), sans-serif" fontWeight={900} fontSize="19" letterSpacing="2.4" fill="#0C0F0A" style={{ fontStretch: "100%" }}>
            <textPath href="#sticker-ring">{text + text}</textPath>
          </text>
        </svg>
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" aria-hidden fill="none" stroke="#0C0F0A" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M72 128 C 82 96, 102 128, 112 98 C 118 80, 126 76, 134 70" />
          <path d="M112 66 L 136 68 L 132 92" />
        </svg>
      </span>
    </Link>
  );
}

/* ———————————————————— league logos: see LeagueSwitch.tsx ———————————————————— */

const ALL_CODES = COMPETITIONS.map((c) => c.code);

/* ———————————————————— open league view ———————————————————— */

function HeroFixture({ f }: { f: Fixture }) {
  return (
    <Link
      href={`/predict?home=${encodeURIComponent(f.home)}&away=${encodeURIComponent(f.away)}&date=${encodeURIComponent(f.date)}`}
      aria-label={`Predict ${f.home} versus ${f.away}`}
      className="glass-light group flex flex-col rounded-2xl p-4 transition-transform duration-300 hover:-translate-y-1"
    >
      <p className="text-[11px] text-white/80 font-medium">
        {formatDate(f.date)}
        {f.round ? `, ${f.round}` : ""}
      </p>
      <div className="mt-3 space-y-2">
        <p className="flex items-center gap-2.5">
          <TeamCrest name={f.home} className="h-8 w-8 text-[10px]" />
          <span className="truncate font-display text-[1.35rem] uppercase leading-none">{f.home}</span>
        </p>
        <p className="flex items-center gap-2.5">
          <TeamCrest name={f.away} className="h-8 w-8 text-[10px]" />
          <span className="truncate font-display text-[1.35rem] uppercase leading-none">{f.away}</span>
        </p>
      </div>
      <span className="mt-4 inline-flex h-9 w-fit items-center gap-1.5 rounded-full bg-lime px-4 text-xs font-semibold text-ink transition-colors group-hover:bg-white group-hover:text-[#1b3fe4]">
        Predict
      </span>
    </Link>
  );
}

const grid = {
  initial: {},
  animate: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } },
  exit: { opacity: 0, transition: { duration: 0.16 } },
};

const card = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.4, ease: EASE } },
};

function LeagueOpen({
  code,
  weekFixtures,
  weekLabel,
  onSwitch,
  onClose,
}: {
  code: Code;
  weekFixtures: Fixture[];
  weekLabel: string | null;
  onSwitch: (c: Code) => void;
  onClose: () => void;
}) {
  const comp = COMPETITIONS.find((c) => c.code === code)!;
  const isUcl = code === "UCL";
  const sim = useSimulation(isUcl ? null : code);
  const fav = favourite(sim.data?.table);
  const list = weekFixtures.filter((f) => f.league === code);
  const backRef = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  // Move focus into the view once, when it opens (not on every switch, so
  // keyboard users stay on the pills while browsing leagues).
  useEffect(() => backRef.current?.focus({ preventScroll: true }), []);

  return (
    <div className="relative">
      {/* docked logo, top right */}
      <DockedLogo code={code} />

      <div className="pr-32 sm:pr-52 lg:pr-72">
        <button
          ref={backRef}
          type="button"
          onClick={onClose}
          className="pressable inline-flex h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-medium text-white hover:border-white hover:bg-white/10"
        >
          <span aria-hidden>←</span> All leagues
        </button>
      </div>

      <AnimatePresence mode="wait" initial={!reduce}>
        <motion.div key={code} variants={reduce ? undefined : swapText} initial="initial" animate="animate" exit="exit">
          <p className="mt-6 pr-32 text-[11px] text-white/80 sm:pr-52 lg:pr-72 font-medium">
            {comp.country}, {weekLabel ?? "this week"}
          </p>
          <h2 className="font-poster mt-2 text-[11.5vw] uppercase leading-[0.86] sm:pr-52 sm:text-7xl lg:pr-72 lg:text-8xl">{comp.name}</h2>
          <p className="mt-4 min-h-[1.5rem] text-sm text-white/80 sm:text-base">
            {isUcl
              ? "Not predicted yet — European nights are next on the build list."
              : `${list.length} ${list.length === 1 ? "tie" : "ties"} this week${fav ? `, title favourite ${fav.team} (${fav.title})` : ""}`}
          </p>
        </motion.div>
      </AnimatePresence>

      <div className="mt-6">
        <LeaguePills codes={ALL_CODES} active={code} onSwitch={onSwitch} />
      </div>

      <div className="mt-8">
        <AnimatePresence mode="wait" initial={!reduce}>
          <motion.div key={code} variants={reduce ? undefined : grid} initial="initial" animate="animate" exit="exit">
            {isUcl ? (
              <motion.div variants={card} className="glass-light rounded-2xl p-6 text-white/90">
                The model only predicts domestic leagues for now, so no Champions League calls until it&apos;s
                earned them.
              </motion.div>
            ) : list.length === 0 ? (
              <motion.div variants={card} className="glass-light rounded-2xl p-6 text-white/90">
                No {comp.name} fixtures this week.
              </motion.div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {list.map((f) => (
                  <motion.div key={`${f.date}-${f.home}-${f.away}`} variants={card}>
                    <HeroFixture f={f} />
                  </motion.div>
                ))}
              </div>
            )}
            {!isUcl && (
              <motion.div variants={card} className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/fixtures?league=${code}`}
                  className="pressable inline-flex h-12 items-center gap-3 rounded-full bg-white pl-6 pr-1.5 font-semibold text-[#1b3fe4] hover:bg-white/90"
                >
                  All {comp.name} fixtures
                  <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-lime text-ink">→</span>
                </Link>
                <Link
                  href={`/simulator?league=${code}`}
                  className="pressable inline-flex h-12 items-center rounded-full border border-white/50 px-6 font-medium text-white hover:border-white hover:bg-white/10"
                >
                  Title race
                </Link>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ———————————————————— hero ———————————————————— */

export function Hero() {
  const fixtures = useFixtures();
  const [open, setOpen] = useState<Code | null>(null);
  const sectionRef = useRef<HTMLElement>(null);

  const week = useMemo(() => {
    const list = fixtures.data ?? [];
    if (list.length === 0) return null;
    const weeks = groupWeeks(list);
    return weeks[nearestWeekIndex(weeks)] ?? null;
  }, [fixtures.data]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function openLeague(c: Code) {
    setOpen(c);
    // keep the hero top in view as the layout swaps
    const top = sectionRef.current?.getBoundingClientRect().top ?? 0;
    if (top < -40) sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section
      ref={sectionRef}
      className="hero-blue relative left-1/2 w-screen -translate-x-1/2 overflow-hidden pb-24 pt-28 text-white sm:pt-32"
      aria-labelledby="hero-heading"
    >
      {/* soft light so the grid fades toward the edges */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(70% 60% at 50% 35%, rgba(255,255,255,.10), transparent 70%)" }} />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8">
        <LayoutGroup>
          <AnimatePresence mode="popLayout" initial={false}>
            {open === null ? (
              <motion.div
                key="poster"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
              >
                <h1 id="hero-heading" className="font-poster relative text-center uppercase leading-[0.8]">
                  <span className="sr-only">Call every fixture — every fixture has a fate.</span>
                  <span aria-hidden className="relative block text-[17vw] lg:text-[10.5rem]">
                    <ScribbleHash className="absolute -left-[0.02em] top-[-0.18em] h-[1.05em] w-[1.05em] -rotate-6 sm:left-[4%] lg:left-[10%]" />
                    <span className="relative">CALL</span>
                  </span>
                  <span aria-hidden className="block text-[17vw] lg:text-[10.5rem]">EVERY</span>
                  <span aria-hidden className="block text-[17vw] lg:text-[10.5rem]">FIXTURE</span>
                </h1>

                <CurlArrow className="pointer-events-none absolute right-[4%] top-[-1.5rem] hidden h-56 w-48 rotate-6 lg:block" />
                <SquiggleArrow className="pointer-events-none absolute left-[2%] top-[22rem] hidden h-20 w-32 -rotate-6 lg:block" />

                <div className="mt-10 sm:mt-14">
                  <LogoRow codes={ALL_CODES} onOpen={openLeague} label="Open a league's fixtures" />
                </div>

                <div className="mt-12 flex flex-col items-center gap-5 text-center">
                  <p className="max-w-md text-base leading-relaxed text-white/85">
                    Every fixture has a fate. Win, draw or loss — called from 23 pre-match signals across
                    Europe&apos;s top five leagues. No odds in, no tips out.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/fixtures"
                      className="pressable inline-flex h-12 items-center gap-3 rounded-full bg-white pl-6 pr-1.5 font-semibold text-[#1b3fe4] hover:bg-white/90"
                    >
                      Explore fixtures
                      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-lime text-ink">→</span>
                    </Link>
                    <Link
                      href="/model"
                      className="pressable inline-flex h-12 items-center rounded-full border border-white/50 px-6 font-medium text-white hover:border-white hover:bg-white/10"
                    >
                      How it works
                    </Link>
                  </div>
                </div>

                <Sticker className="absolute bottom-[-4rem] right-[3%] hidden h-36 w-36 lg:block" />
              </motion.div>
            ) : (
              <motion.div
                key="league"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                aria-live="polite"
              >
                <h1 id="hero-heading" className="sr-only">
                  Call every fixture
                </h1>
                <LeagueOpen
                  code={open}
                  weekFixtures={week?.fixtures ?? []}
                  weekLabel={week?.label ?? null}
                  onSwitch={setOpen}
                  onClose={() => setOpen(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </div>

      {/* the page rises over the poster, like the reference */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-10 rounded-t-[2.5rem] bg-mist" />
    </section>
  );
}
