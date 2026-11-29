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
          <h2 className="font-poster mt-2 text-[15vw] uppercase leading-[0.86] sm:pr-52 sm:text-8xl lg:pr-72 lg:text-9xl">
        <span className="sr-only">{comp.name}: </span>This week
      </h2>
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
      className="hero-blue relative left-1/2 w-screen -translate-x-1/2 overflow-hidden pb-20 pt-20 text-white sm:pb-24 sm:pt-32"
      aria-labelledby="hero-heading"
    >
      {/* poster scenery, full bleed: dark wedge, ghost 23 (the signal count), cut-out player */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-royaldeep/80 [clip-path:polygon(52%_0,100%_0,100%_100%,78%_100%)] lg:[clip-path:polygon(54%_0,76%_0,90%_100%,68%_100%)]" />
      {open === null && (
        <>
          <p aria-hidden className="font-poster pointer-events-none absolute -left-4 top-10 select-none text-[30rem] leading-[0.8] text-white/[0.06] lg:left-[4vw] lg:text-[44rem]">
            23
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-player.webp"
            alt=""
            className="slide-in-right pointer-events-none absolute right-0 top-0 h-60 w-auto max-w-none drop-shadow-[0_30px_40px_rgba(4,10,60,.6)] lg:h-[40rem]"
          />
        </>
      )}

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
                {/* phones: headline sits under the player; desktop: beside it */}
                <div className="flex min-h-[26rem] flex-col justify-end lg:min-h-[30rem] lg:justify-center">
                  <div className="relative max-w-xl">
                    <h1 id="hero-heading" className="rise-in font-poster text-[22vw] uppercase leading-[0.86] sm:text-8xl lg:text-9xl">
                      Call every
                      <br />
                      fixture
                    </h1>
                    <p className="rise-in font-display mt-2 text-2xl uppercase text-white/60 sm:text-3xl" style={{ animationDelay: "90ms" }}>Every fixture has a fate</p>
                    <div className="rise-in mt-8 flex flex-wrap items-center gap-x-6 gap-y-3" style={{ animationDelay: "180ms" }}>
                      <Link href="/predict" className="pressable inline-flex h-11 items-center text-xs font-bold uppercase tracking-[0.18em] text-white underline decoration-lime decoration-2 underline-offset-8 hover:text-lime">
                        Predict a match
                      </Link>
                      <Link href="/fixtures" className="pressable inline-flex h-11 items-center text-xs font-bold uppercase tracking-[0.18em] text-white/80 hover:text-white">
                        Explore fixtures
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="relative mt-8 sm:mt-14">
                  <LogoRow codes={ALL_CODES} onOpen={openLeague} label="Open a league's fixtures" />
                </div>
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
