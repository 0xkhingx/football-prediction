"use client";

import { useMemo } from "react";
import { pickKey, useFixtures, useSimulation, useWeekPicks, type SimRow } from "@/lib/useData";
import { groupWeeks, nearestWeekIndex } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { MatchCard } from "./MatchCard";

/* The week's three biggest ties, as plain fixture cards. */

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
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixtures.data, simsReady]);

  return { ties, loading: fixtures.loading || !simsReady };
}

export function TiesToWatch() {
  const { ties, loading } = useBigTies();
  const picks = useWeekPicks().data?.byFixture;

  return (
    <section className="rounded-panel bg-chalk px-5 py-12 sm:px-10" aria-labelledby="ties-heading">
      <h2 id="ties-heading" className="font-display text-4xl uppercase leading-[0.9] sm:text-6xl">
        Ties to watch
      </h2>
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {loading && [0, 1, 2].map((i) => <div key={i} className="skeleton h-56 rounded-2xl bg-ink/[0.06]" />)}
        {!loading && ties.map((f) => <MatchCard key={`${f.date}-${f.home}-${f.away}`} fixture={f} pick={picks?.get(pickKey(f))} />)}
        {!loading && ties.length === 0 && (
          <p className="rounded-2xl border border-dashed border-ink/20 p-10 text-center text-sm text-ink/60 sm:col-span-3">
            No fixtures this week.
          </p>
        )}
      </div>
    </section>
  );
}
