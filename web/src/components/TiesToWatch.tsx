"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { leagueByCode } from "@/lib/constants";
import { useFixtures, useSimulation, type SimRow } from "@/lib/useData";
import { formatDate, groupWeeks, nearestWeekIndex } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";

/* The reference's "Pick your perfect seat" tiers, for the week's three
   biggest ties (no predictions here). The middle card starts highlighted;
   picking another slides the highlight across. */

const EASE = [0.23, 1, 0.32, 1] as const;

/** How big a tie is: both sides' simulated title + top-4 chances. */
function weight(row: SimRow | undefined) {
  return row ? (row.title_raw ?? 0) * 2 + (row.top4_raw ?? 0) : 0;
}

function useBigTies(): { ties: Fixture[]; loading: boolean } {
  const fixtures = useFixtures();
  const sims = {
    E0: useSimulation("E0"),
    SP1: useSimulation("SP1"),
    I1: useSimulation("I1"),
    D1: useSimulation("D1"),
    F1: useSimulation("F1"),
  } as Record<string, ReturnType<typeof useSimulation>>;
  const simsReady = Object.values(sims).every((s) => !s.loading);

  const ties = useMemo(() => {
    const list = fixtures.data ?? [];
    if (list.length === 0) return [];
    const weeks = groupWeeks(list);
    const week = weeks[nearestWeekIndex(weeks)]?.fixtures ?? [];
    const scored = week
      .map((f) => {
        const table = sims[f.league]?.data?.table ?? [];
        const h = table.find((r) => r.team === f.home);
        const a = table.find((r) => r.team === f.away);
        return { f, score: weight(h) + weight(a) + Math.min(weight(h), weight(a)) };
      })
      .sort((x, y) => y.score - x.score);
    // Prefer three different leagues, then fill.
    const out: Fixture[] = [];
    for (const s of scored) if (out.length < 3 && !out.some((o) => o.league === s.f.league)) out.push(s.f);
    for (const s of scored) if (out.length < 3 && !out.includes(s.f)) out.push(s.f);
    // Biggest tie goes in the middle, like the featured tier.
    return out.length === 3 ? [out[1], out[0], out[2]] : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixtures.data, simsReady]);

  return { ties, loading: fixtures.loading || !simsReady };
}

/** "Mon 9 Nov" -> { big: "Mon 9", small: "Nov" } for the price slot. */
function dateParts(iso: string) {
  const label = formatDate(iso); // e.g. "SUN 8 NOV"
  const parts = label.split(" ");
  if (parts.length !== 3) return { big: label, small: "" };
  const cap = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();
  return { big: `${cap(parts[0])} ${parts[1]}`, small: cap(parts[2]) };
}

function TieCard({ f, selected, featured, onSelect }: { f: Fixture; selected: boolean; featured: boolean; onSelect: () => void }) {
  const reduce = useReducedMotion();
  const lg = leagueByCode(f.league);
  const d = dateParts(f.date);
  const href = `/predict?home=${encodeURIComponent(f.home)}&away=${encodeURIComponent(f.away)}&date=${encodeURIComponent(f.date)}`;
  const spring = reduce ? { duration: 0 } : ({ type: "spring", stiffness: 300, damping: 32 } as const);

  return (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}
      className="group relative flex h-full cursor-pointer flex-col rounded-2xl border border-ink/10 bg-white p-6 text-left outline-offset-4 transition-colors duration-300 hover:border-ink/25"
    >
      {/* the highlight slides between cards (shared layoutId) */}
      {selected && (
        <motion.span
          layoutId="tie-ring"
          transition={spring}
          aria-hidden
          className="pointer-events-none absolute -inset-px rounded-2xl border-2 border-lime"
        />
      )}
      {selected && (
        <motion.span
          layoutId="tie-tag"
          transition={spring}
          className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-lime bg-white px-3 py-0.5 text-[11px] font-semibold text-ink"
        >
          {featured ? "Big match" : "Your pick"}
        </motion.span>
      )}

      <p className="text-lg font-bold leading-tight">{lg?.name ?? f.league_name}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/60">
        {f.home} vs {f.away}
        {f.round ? `, ${f.round}` : ""}
      </p>

      <div className="mt-5 flex items-center justify-center gap-4" aria-hidden>
        <TeamCrest name={f.home} className="h-14 w-14 text-sm" />
        <span className="text-[11px] text-ink/60 font-medium">vs</span>
        <TeamCrest name={f.away} className="h-14 w-14 text-sm" />
      </div>

      <p className="mt-5 flex items-baseline gap-1.5">
        <span className="text-4xl font-bold tracking-tight">{d.big}</span>
        {d.small && <span className="text-sm text-ink/60">/ {d.small}</span>}
      </p>

      {selected ? (
        <Link
          href={href}
          onClick={(e) => e.stopPropagation()}
          className="pressable mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-lime text-sm font-semibold text-ink hover:bg-[#d4ff4a]"
        >
          Select
        </Link>
      ) : (
        <span
          aria-hidden
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-ink/[0.05] text-sm font-semibold text-ink transition-colors group-hover:bg-ink/10"
        >
          Select
        </span>
      )}
    </div>
  );
}

export function TiesToWatch() {
  const { ties, loading } = useBigTies();
  const [sel, setSel] = useState(1);

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step || ties.length === 0) return;
    e.preventDefault();
    const next = (sel + step + ties.length) % ties.length;
    setSel(next);
    (e.currentTarget.querySelectorAll('[role="radio"]')[next] as HTMLElement | undefined)?.focus();
  }

  return (
    <section className="rounded-panel bg-chalk px-5 py-12 sm:px-10" aria-labelledby="ties-heading">
      <p className="text-[11px] font-semibold text-limeink">Ties to watch</p>
      <h2 id="ties-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        Pick Your Match of the Week
      </h2>

      <LayoutGroup id="ties">
        <div role="radiogroup" aria-label="Ties to watch" onKeyDown={onKeyDown} className="mt-10 grid gap-5 sm:grid-cols-3">
          {loading && [0, 1, 2].map((i) => <div key={i} className="skeleton h-60 rounded-2xl bg-ink/[0.06]" />)}
          {!loading &&
            ties.map((f, i) => (
              <div key={`${f.date}-${f.home}-${f.away}`}>
                <TieCard f={f} selected={sel === i} featured={i === 1} onSelect={() => setSel(i)} />
              </div>
            ))}
          {!loading && ties.length === 0 && (
            <p className="rounded-2xl border border-dashed border-ink/20 p-10 text-center text-sm text-ink/60 sm:col-span-3">
              No fixtures this week.
            </p>
          )}
        </div>
      </LayoutGroup>
    </section>
  );
}
