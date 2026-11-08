"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import { LEAGUES, leagueByCode } from "@/lib/constants";
import { favourite, useFixtures, useSimulation } from "@/lib/useData";
import { formatDate, groupWeeks, nearestWeekIndex } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./TeamCrest";


/* ———————————————————— marquee ———————————————————— */

export function Marquee() {
  const items = ["Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1", "No odds", "Fair play", "23 signals"];
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden rounded-full bg-lime py-3" aria-hidden>
      <div className="ticker flex w-max items-center gap-6 whitespace-nowrap">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-6 font-display text-2xl uppercase leading-none text-ink">
            {t}
            <svg viewBox="0 0 20 20" className="h-4 w-4"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill="#0C0F0A" /></svg>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ———————————————————— match intelligence ———————————————————— */

const SIGNALS = [
  { title: "Team strength", body: "Elo ratings, margin-adjusted, updated after every result. The single biggest signal.", icon: "M4 20V12M10 20V7M16 20V4" },
  { title: "Current form", body: "Points and goals over the last 5 and 10 games, home and away.", icon: "M3 17l5-5 4 3 8-9" },
  { title: "Chance quality", body: "Shots, shots on target and corners — chances created beat raw scorelines.", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" },
  { title: "Rest & history", body: "Days since the last match and the head-to-head streak, all strictly pre-kickoff.", icon: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" },
];

/** Real ball artwork: web/public/ball.svg (Wikimedia Commons
    "Football (soccer ball).svg", CC0), baked floor shadow removed. */
function Ball() {
  return (
    <div className="relative mx-auto aspect-square w-full">
      <div className="float-y h-full w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/ball.svg"
          alt=""
          draggable={false}
          className="h-full w-full object-contain drop-shadow-[0_24px_30px_rgba(12,15,10,0.28)] transition-transform duration-700 hover:rotate-[18deg] hover:scale-[1.04]"
          style={{ transitionTimingFunction: "var(--ease-out)" }}
        />
      </div>
      {/* ground shadow: shrinks as the ball floats up */}
      <div aria-hidden className="ball-shadow pointer-events-none absolute -bottom-6 left-1/2 h-6 w-3/5 -translate-x-1/2 rounded-[50%] bg-ink/25 blur-md" />
    </div>
  );
}

function SignalCard({ s }: { s: (typeof SIGNALS)[number] }) {
  return (
    <div className="lift rounded-2xl bg-chalk/80 p-5 backdrop-blur transition-transform duration-300">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-royal text-lime">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={s.icon} />
        </svg>
      </span>
      <p className="mt-4 font-display text-2xl uppercase leading-none">{s.title}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink/65">{s.body}</p>
    </div>
  );
}

export function Intelligence() {
  return (
    <section className="relative overflow-hidden rounded-panel bg-mist px-5 py-12 sm:px-10" aria-labelledby="intel-heading">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(198,241,53,.55), rgba(198,241,53,0) 65%)" }}
      />
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-40" preserveAspectRatio="none" viewBox="0 0 400 240">
        <g fill="none" stroke="#0C0F0A" strokeOpacity=".12" strokeWidth=".6">
          <circle cx="200" cy="120" r="46" />
          <line x1="200" y1="0" x2="200" y2="240" />
          <rect x="0" y="70" width="40" height="100" />
          <rect x="360" y="70" width="40" height="100" />
        </g>
      </svg>
      <div className="relative">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="intel-heading" className="max-w-lg font-display text-5xl uppercase leading-[0.9] sm:text-6xl">
              Match intelligence for every tie.
            </h2>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-ink/65">
            Everything the model reads is known before kickoff. Nothing leaks from the future, and
            nothing comes from the betting market.
          </p>
        </div>
        <div className="mt-10 grid items-center gap-4 lg:grid-cols-[1fr_minmax(0,18rem)_1fr]">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <SignalCard s={SIGNALS[0]} />
            <SignalCard s={SIGNALS[1]} />
          </div>
          <div className="mx-auto my-6 w-full max-w-[11rem] sm:max-w-[13rem] lg:my-0 lg:max-w-[18rem]">
            <Ball />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <SignalCard s={SIGNALS[2]} />
            <SignalCard s={SIGNALS[3]} />
          </div>
        </div>
        <div className="mt-8 text-center">
          <Link href="/model" className="pressable inline-flex h-11 items-center gap-2 rounded-full bg-royal pl-5 pr-1.5 text-sm font-semibold text-white hover:bg-royaldeep">
            See the honest numbers
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ———————————————————— league index ———————————————————— */

function LeagueRow({ code, index }: { code: (typeof LEAGUES)[number]["code"]; index: number }) {
  const lg = LEAGUES.find((l) => l.code === code)!;
  const sim = useSimulation(code);
  const fav = favourite(sim.data?.table);
  return (
    <li>
      <Link
        href={`/simulator?league=${code}`}
        className="group relative flex items-center gap-4 overflow-hidden border-b border-ink/10 px-2 py-5 transition-colors duration-300 hover:bg-royal sm:gap-6 sm:px-4"
        style={{ ["--hue" as string]: lg.hue }}
      >
        <LeagueMark code={code} tone="hover" className="h-10 w-10 transition-transform duration-200 ease-out group-hover:rotate-[-8deg] group-hover:scale-110 sm:h-14 sm:w-14" />
        <span className="font-display text-4xl uppercase leading-none transition-colors group-hover:text-lime sm:text-6xl lg:text-7xl">
          {lg.name}
        </span>
        <span className="ml-auto hidden text-right md:block">
          <span className="block text-[11px] text-ink/60 group-hover:text-white/80 font-medium">Title favourite</span>
          <span className="block font-display text-xl uppercase group-hover:text-cream">{fav ? `${fav.team}, ${fav.title}` : "—"}</span>
        </span>
        <span className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink/15 transition-[transform,background-color,border-color,color] duration-200 ease-out group-hover:-rotate-45 group-hover:border-lime group-hover:bg-lime group-hover:text-ink md:ml-4">
          →
        </span>
      </Link>
    </li>
  );
}

export function LeagueIndex() {
  return (
    <section className="rounded-panel bg-chalk px-5 py-10 sm:px-10" aria-labelledby="leagues-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="leagues-heading" className="font-display text-5xl uppercase leading-[0.9] sm:text-6xl">
            Who lifts it?
          </h2>
        </div>
        <p className="max-w-xs text-sm leading-relaxed text-ink/65">
          2,000 simulated seasons per league, from today&apos;s table and every remaining fixture.
        </p>
      </div>
      <ul className="mt-6 border-t border-ink/10">
        {LEAGUES.map((l, i) => (
          <LeagueRow key={l.code} code={l.code} index={i} />
        ))}
      </ul>
    </section>
  );
}
