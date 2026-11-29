"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MatchCard } from "@/components/MatchCard";
import { pickKey, useWeekPicks } from "@/lib/useData";
import { Thumb } from "@/components/Thumb";
import { FixtureTable } from "@/components/FixtureTable";
import { LeagueMark } from "@/components/LeagueMark";
import { Panel } from "@/components/PageHeader";
import { FixturesPoster } from "@/components/FixturesPoster";
import { LEAGUES, leagueByCode, type LeagueCode } from "@/lib/constants";
import { FixtureSchema, type Fixture } from "@/lib/types";
import { formatDate, groupByLeague, groupWeeks, nearestWeekIndex } from "@/lib/weeks";

function StateCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="hero-blue rounded-2xl p-8 text-center text-white" role="alert">
      <p className="font-display text-4xl uppercase leading-none">{title}</p>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/80">{body}</p>
      <Link
        href="/predict"
        className="pressable mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-lime pl-5 pr-1.5 text-sm font-semibold text-ink"
      >
        Manual predictor
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-royal text-white">→</span>
      </Link>
    </div>
  );
}

function FixturesInner() {
  const params = useSearchParams();
  const initialLeague = params.get("league");
  const picks = useWeekPicks().data?.byFixture;
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [rawCount, setRawCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [weekIdx, setWeekIdx] = useState<number | null>(null);
  const [day, setDay] = useState<string | null>(null); // ISO date, null = whole week
  const [view, setView] = useState<"cards" | "table">("cards");
  const [league, setLeague] = useState<string>(
    initialLeague && LEAGUES.some((l) => l.code === initialLeague) ? initialLeague : "ALL",
  );

  useEffect(() => {
    fetch("/api/fixtures")
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof body.backendError === "string" ? body.backendError : `backend ${r.status}`);
        const list = Array.isArray(body.fixtures) ? body.fixtures : [];
        setRawCount(list.length);
        const valid = list.filter((f: unknown) => FixtureSchema.safeParse(f).success);
        setFixtures(valid);
        if (valid.length > 0) {
          const weeks = groupWeeks(valid);
          setWeekIdx((prev) => prev ?? nearestWeekIndex(weeks));
        }
        setLoaded(true);
      })
      .catch((e) => {
        setBackendError(e instanceof Error ? e.message : "backend unreachable");
        setLoaded(true);
      });
  }, []);

  const weeks = useMemo(() => groupWeeks(fixtures), [fixtures]);
  const week = weekIdx === null ? null : (weeks[weekIdx] ?? null);
  const groups = useMemo(() => (week ? groupByLeague(week.fixtures) : []), [week]);
  const days = useMemo(() => Array.from(new Set((week?.fixtures ?? []).map((f) => f.date))).sort(), [week]);

  // Open on the next match day (today or later) the first time fixtures load,
  // so the page starts with one day's ties instead of the whole week. Picking
  // "All days" afterwards is respected.
  const autoDay = useRef(false);
  useEffect(() => {
    if (autoDay.current || days.length === 0) return;
    autoDay.current = true;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setDay(days.find((d) => d >= today) ?? days[0]);
  }, [days]);
  const visible = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, fixtures: day ? g.fixtures.filter((f) => f.date === day) : g.fixtures }))
        .filter((g) => g.fixtures.length > 0 && (league === "ALL" || g.code === league)),
    [groups, league, day],
  );
  const dayCount = (d: string) =>
    (week?.fixtures ?? []).filter((f) => f.date === d && (league === "ALL" || f.league === league)).length;
  // Backend returned rows but none survived validation: data is corrupt, and
  // saying "offseason" would be a lie. Surface it as a data problem instead.
  const corruptData = loaded && !backendError && rawCount > 0 && fixtures.length === 0;
  const total = week?.fixtures.length ?? 0;

  const pickLeague = useCallback((c: string | null) => {
    setLeague(c ?? "ALL");
    const url = new URL(window.location.href);
    if (c) url.searchParams.set("league", c);
    else url.searchParams.delete("league");
    window.history.replaceState(null, "", url);
  }, []);

  const counts = useMemo(() => Object.fromEntries(groups.map((g) => [g.code, g.fixtures.length])), [groups]);

  // Swipe the list sideways to step through match days (All days sits before the first).
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [swipeDir, setSwipeDir] = useState(0);
  function stepDay(step: 1 | -1) {
    const order: (string | null)[] = [null, ...days.filter((d) => dayCount(d) > 0)];
    const next = order[order.indexOf(day) + step];
    if (next === undefined) return;
    setSwipeDir(step);
    setDay(next);
  }

  function goWeek(next: number) {
    setWeekIdx(Math.max(0, Math.min(weeks.length - 1, next)));
    setDay(null);
  }

  return (
    <div className="space-y-3">
      <FixturesPoster
        league={league === "ALL" ? null : (league as LeagueCode)}
        onLeague={pickLeague}
        weekLabel={week?.label ?? null}
        counts={counts}
      />

      <Panel>
        {week && (
          <div className="mb-6 flex flex-wrap items-center gap-3 max-md:sticky max-md:top-2 max-md:z-30 max-md:-mx-2 max-md:rounded-3xl max-md:bg-chalk/75 max-md:p-2 max-md:backdrop-blur-xl">
            <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Fixture day">
              <button
                type="button"
                disabled={weekIdx === 0}
                onClick={() => goWeek((weekIdx ?? 0) - 1)}
                aria-label="Previous week"
                className="pressable grid h-14 w-11 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-white text-ink hover:border-royal disabled:opacity-30"
              >
                ←
              </button>
              <button
                type="button"
                aria-pressed={day === null}
                onClick={() => setDay(null)}
                className={`pressable relative isolate flex h-14 shrink-0 flex-col items-center justify-center rounded-2xl border px-4 transition-colors ${
                  day === null ? "border-transparent text-ink" : "border-ink/10 bg-white text-ink hover:border-royal"
                }`}
              >
                {day === null && <Thumb id="fixture-day" />}
                <span className="text-[11px] opacity-70 font-medium">Week</span>
                <span className="text-sm font-bold">All days</span>
              </button>
              {days.map((d) => {
                const [dow, dd] = formatDate(d).split(" ");
                const on = day === d;
                const n = dayCount(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${formatDate(d)}, ${n} ${n === 1 ? "tie" : "ties"}`}
                    onClick={() => setDay(d)}
                    disabled={n === 0}
                    className={`pressable relative isolate flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border transition-colors disabled:opacity-35 ${
                      on ? "border-transparent text-ink" : "border-ink/10 bg-white text-ink hover:border-royal"
                    }`}
                  >
                    {on && <Thumb id="fixture-day" />}
                    <span className="text-[11px] opacity-60 font-medium">{dow}</span>
                    <span className="text-lg font-bold leading-none">{dd}</span>
                  </button>
                );
              })}
              <button
                type="button"
                disabled={weekIdx === weeks.length - 1}
                onClick={() => goWeek((weekIdx ?? 0) + 1)}
                aria-label="Next week"
                className="pressable grid h-14 w-11 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-white text-ink hover:border-royal disabled:opacity-30"
              >
                →
              </button>
            </div>
            <div className="hidden shrink-0 rounded-full border border-ink/10 bg-white p-1 md:flex" role="group" aria-label="View">
              {(["cards", "table"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`h-9 rounded-full px-4 text-sm font-medium capitalize transition-colors ${view === v ? "bg-royal text-white" : "text-ink/70 hover:text-ink"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}

        {!loaded && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton h-56 rounded-2xl bg-ink/[0.07]" />
            ))}
          </div>
        )}
        {loaded && backendError && (
          <StateCard title="Can't reach the model" body={`${backendError}. Start the API, or call any tie by hand in the manual predictor.`} />
        )}
        {loaded && !backendError && corruptData && (
          <StateCard
            title="Fixture data looked wrong"
            body={`The model returned ${rawCount} ${rawCount === 1 ? "row" : "rows"} but none had a usable date and teams, so nothing is shown rather than guessing.`}
          />
        )}
        {loaded && !backendError && !corruptData && !week && (
          <StateCard title="Offseason — no ties right now" body="Pick any matchup manually and the model will still call it from history." />
        )}

        {week && visible.length === 0 && (
          <div className="rounded-2xl border border-dashed border-ink/20 p-10 text-center">
            <p className="font-display text-3xl uppercase">No {leagueByCode(league)?.name} ties this week</p>
            <button type="button" onClick={() => pickLeague(null)} className="pressable mt-4 inline-flex h-10 items-center rounded-full bg-royal px-5 text-sm font-medium text-white">
              Show all leagues
            </button>
          </div>
        )}

        <div
          className="touch-pan-y"
          onTouchStart={(e) => {
            swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            const from = swipeStart.current;
            swipeStart.current = null;
            if (!from) return;
            const dx = e.changedTouches[0].clientX - from.x;
            const dy = e.changedTouches[0].clientY - from.y;
            // a deliberate sideways flick, not a slightly crooked scroll
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) stepDay(dx < 0 ? 1 : -1);
          }}
        >
        <div
          key={`${league}-${day}`}
          className="swap-enter space-y-10"
          style={swipeDir ? ({ "--swap-x": `${swipeDir * 28}px`, "--swap-y": "0px" } as React.CSSProperties) : undefined}
          onAnimationEnd={() => setSwipeDir(0)}
        >
          {visible.map((g) => (
            <section key={g.code} aria-labelledby={`lg-${g.code}`}>
              {league === "ALL" && (
                <div className="mb-4 flex items-center gap-3">
                  <LeagueMark code={g.code} className="h-12 w-16" />
                  <h2 id={`lg-${g.code}`} className="sr-only">
                    {g.name}
                  </h2>
                  <span className="rounded-full bg-royal/[0.08] px-2.5 py-1 font-mono text-[11px] text-royal">{g.fixtures.length}</span>
                </div>
              )}
              <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${view === "table" ? "md:hidden" : ""}`}>
                {g.fixtures.map((f) => (
                  <MatchCard key={`${f.date}-${f.home}-${f.away}`} fixture={f} pick={picks?.get(pickKey(f))} />
                ))}
              </div>
              {view === "table" && (
                <div className="hidden md:block">
                  <FixtureTable fixtures={g.fixtures} showLeague={false} />
                </div>
              )}
            </section>
          ))}
        </div>
        </div>
      </Panel>

    </div>
  );
}

export default function FixturesPage() {
  return (
    <Suspense>
      <FixturesInner />
    </Suspense>
  );
}
