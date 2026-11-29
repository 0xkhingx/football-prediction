import Link from "next/link";
import { formatDate } from "@/lib/weeks";
import { leagueByCode } from "@/lib/constants";
import type { Fixture } from "@/lib/types";
import type { Pick } from "@/lib/useData";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./TeamCrest";

/** The model's call: home (blue) / draw (grey) / away (coral) split, and the verdict. */
function Call({ pick }: { pick: Pick }) {
  const verdict = !pick.call ? "Too close to call" : pick.prediction === "H" ? `${pick.home} win` : pick.prediction === "A" ? `${pick.away} win` : "Draw";
  return (
    <span className="block">
      <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        <span className="bg-royal" style={{ width: `${pick.pH * 100}%` }} />
        <span className="bg-ink/15" style={{ width: `${pick.pD * 100}%` }} />
        <span className="bg-coral" style={{ width: `${pick.pA * 100}%` }} />
      </span>
      <span className="mt-1.5 flex items-baseline justify-between gap-2 text-xs font-semibold">
        <span className="truncate">{verdict}</span>
        {pick.call && <span className="text-ink/60">{Math.round(pick.confidence * 100)}%</span>}
      </span>
    </span>
  );
}

/** Fixture card: crest vs crest, names, kickoff, predict pill. */
export function MatchCard({ fixture, pick }: { fixture: Fixture; pick?: Pick }) {
  const href = `/predict?home=${encodeURIComponent(fixture.home)}&away=${encodeURIComponent(fixture.away)}&date=${encodeURIComponent(fixture.date)}`;
  // Runtime guards: a malformed backend row must degrade to labels, never crash.
  const home = typeof fixture.home === "string" ? fixture.home : "TBC";
  const away = typeof fixture.away === "string" ? fixture.away : "TBC";
  const lg = leagueByCode(fixture.league);
  const leagueLabel =
    lg?.name ??
    (typeof fixture.league_name === "string" && fixture.league_name.trim() !== "" ? fixture.league_name : "League TBC");
  const round = typeof fixture.round === "string" && fixture.round.trim() !== "" ? fixture.round : null;

  return (
    <>
    <Link
      href={href}
      aria-label={`Predict ${home} versus ${away}`}
      className="pressable flex items-center gap-3 rounded-3xl bg-white py-3.5 pl-4 pr-3.5 sm:hidden"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <time dateTime={typeof fixture.date === "string" ? fixture.date : undefined} className="text-[11px] font-medium text-ink/60">
          {formatDate(fixture.date)}
          {round ? `, ${round}` : ""}
        </time>
        {[home, away].map((t) => (
          <span key={t} className="flex items-center gap-2">
            <TeamCrest name={t} className="h-7 w-7 shrink-0 text-[8px]" />
            <span className="truncate font-display text-[22px] uppercase leading-none">{t}</span>
          </span>
        ))}
        {pick && <span className="mt-1 block"><Call pick={pick} /></span>}
      </span>
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-lime text-ink">→</span>
    </Link>
    <Link
      href={href}
      aria-label={`Predict ${home} versus ${away}`}
      className="pressable lift group hidden flex-col rounded-2xl sm:flex border border-ink/[0.07] bg-white p-5 transition-shadow duration-300 hover:shadow-[0_20px_40px_-20px_rgba(12,15,10,.35)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <LeagueMark code={fixture.league} className="h-6 w-10" />
          <span className="sr-only">{leagueLabel}</span>
          {round && <span className="truncate text-[11px] font-medium text-ink/60">{round}</span>}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-start gap-2 text-center">
        <div className="flex flex-col items-center gap-2">
          <TeamCrest name={home} className="h-14 w-14 text-base" />
          <p className="font-display text-xl uppercase leading-[0.95]">{home}</p>
        </div>
        <span className="mt-4 text-[11px] text-ink/60 font-medium">vs</span>
        <div className="flex flex-col items-center gap-2">
          <TeamCrest name={away} className="h-14 w-14 text-base" />
          <p className="font-display text-xl uppercase leading-[0.95]">{away}</p>
        </div>
      </div>
      {pick && <span className="mt-5 block"><Call pick={pick} /></span>}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-ink/[0.07] pt-4">
        <time dateTime={typeof fixture.date === "string" ? fixture.date : undefined} className="font-mono text-[11px] text-ink/60">
          {formatDate(fixture.date)}
        </time>
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-lime px-4 text-xs font-semibold text-ink transition-colors group-hover:bg-royal group-hover:text-white">
          Predict
        </span>
      </div>
    </Link>
    </>
  );
}
