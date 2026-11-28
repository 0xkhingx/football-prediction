"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import { LEAGUES, leagueByCode } from "@/lib/constants";
import { favourite, useFixtures, useSimulation } from "@/lib/useData";
import { formatDate, groupWeeks, nearestWeekIndex } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./TeamCrest";


/* ———————————————————— match intelligence ———————————————————— */

const SIGNALS = [
  { title: "Team strength", body: "Elo ratings, margin-adjusted, updated after every result. The single biggest signal." },
  { title: "Current form", body: "Points and goals over the last 5 and 10 games, home and away." },
  { title: "Chance quality", body: "Shots, shots on target and corners — chances created beat raw scorelines." },
  { title: "Rest & history", body: "Days since the last match and the head-to-head streak, all strictly pre-kickoff." },
];

export function Intelligence() {
  return (
    <section className="rounded-panel bg-chalk px-5 py-12 sm:px-10" aria-labelledby="intel-heading">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id="intel-heading" className="font-display text-5xl uppercase leading-[0.9] sm:text-6xl">
          What the model reads
        </h2>
        <p className="max-w-xs text-sm leading-relaxed text-ink/65">
          Everything the model reads is known before kickoff. Nothing leaks from the future, and
          nothing comes from the betting market.
        </p>
      </div>
      <ol className="mt-8 grid gap-x-8 gap-y-8 border-t border-ink/10 pt-8 sm:grid-cols-2 lg:grid-cols-4">
        {SIGNALS.map((s, i) => (
          <li key={s.title}>
            <p className="font-display text-2xl leading-none text-royal">0{i + 1}</p>
            <p className="mt-3 font-display text-2xl uppercase leading-none">{s.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">{s.body}</p>
          </li>
        ))}
      </ol>
      <Link href="/model" className="pressable mt-8 inline-flex h-11 items-center gap-2 rounded-full bg-royal pl-5 pr-1.5 text-sm font-semibold text-white hover:bg-royaldeep">
        See the honest numbers
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink">→</span>
      </Link>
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
