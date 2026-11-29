"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { LEAGUES, leagueByCode } from "@/lib/constants";
import { LeagueMark } from "@/components/LeagueMark";
import { TeamCrest } from "@/components/TeamCrest";
import { RingGauge } from "@/components/RingGauge";
import { PageHeader, Panel } from "@/components/PageHeader";

type Row = { team: string; pts: number; title: string; top4: string; title_raw?: number; top4_raw?: number };
type SortKey = "pts" | "title" | "top4";

const SORT_VALUE: Record<SortKey, (r: Row) => number> = {
  pts: (r) => Number(r.pts) || 0,
  title: (r) => r.title_raw ?? 0,
  top4: (r) => r.top4_raw ?? 0,
};
const SORT_LABEL: Record<SortKey, string> = { pts: "Points", title: "Title chance", top4: "Top-4 chance" };

function titleRank(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (b.title_raw ?? 0) - (a.title_raw ?? 0));
}

function SimulatorInner() {
  const params = useSearchParams();
  const q = params.get("league");
  const [league, setLeague] = useState<string>(q && LEAGUES.some((l) => l.code === q) ? q : "E0");
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("pts");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const lg = leagueByCode(league)!;

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === -1 ? 1 : -1));
    else {
      setSortKey(key);
      setSortDir(-1);
    }
  }

  const sortedRows = useMemo(() => {
    const get = SORT_VALUE[sortKey];
    return [...rows].sort((a, b) => (get(a) - get(b)) * sortDir || String(a.team).localeCompare(String(b.team)));
  }, [rows, sortKey, sortDir]);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    fetch(`/api/simulation?league=${league}`)
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(b.table)) throw new Error("simulation unavailable");
        setRows(b.table);
        setNote(typeof b.note === "string" ? b.note : "");
        setLoaded(true);
        trackEvent("simulation_viewed", { league });
      })
      .catch(() => {
        setFailed(true);
        setLoaded(true);
      });
  }, [league]);

  function onTabKey(e: React.KeyboardEvent) {
    const i = LEAGUES.findIndex((l) => l.code === league);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + LEAGUES.length) % LEAGUES.length;
    setLeague(LEAGUES[next].code);
    tabs.current[next]?.focus();
  }

  const podium = rows.length >= 3 ? titleRank(rows).slice(0, 3) : [];
  const maxTitle = Math.max(...podium.map((r) => r.title_raw ?? 0), 0.0001);

  return (
    <div className="space-y-3">
      <PageHeader
        title={<>Who lifts it?</>}
        sub="Today's table plus every remaining fixture, played out 2,000 times. Chances are rounded bands — ranges, not precision."
        aside={
          podium[0] ? (
            <div key={league} className="glass-light result-enter rounded-3xl p-6 sm:p-7">
              <p className="text-[11px] text-white/75 font-medium">{lg.name}, title favourite</p>
              <div className="mt-5 flex items-center gap-6">
                <RingGauge value={podium[0].title_raw ?? 0} display={String(podium[0].title)} label="Title chance" color="#C6F135" emphasis size={128} />
                <div className="min-w-0">
                  <TeamCrest name={podium[0].team} className="h-14 w-14 text-sm" />
                  <p className="mt-3 font-display text-4xl uppercase leading-[0.9]">{podium[0].team}</p>
                  <p className="mt-2 text-sm text-white/80">
                    {podium[0].pts} points so far. Top four: {podium[0].top4}
                  </p>
                </div>
              </div>
              <p className="mt-5 border-t border-white/20 pt-4 text-xs text-white/80">
                Next best: {podium[1]?.team} ({podium[1]?.title}), {podium[2]?.team} ({podium[2]?.title})
              </p>
            </div>
          ) : undefined
        }
        below={
        <div role="tablist" aria-label="League" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0 lg:flex-wrap lg:overflow-visible">
          {LEAGUES.map((l, i) => {
            const on = l.code === league;
            return (
              <button
                key={l.code}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                role="tab"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => setLeague(l.code)}
                className={`pressable inline-flex h-12 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-4 text-sm font-medium transition-colors ${
                  on ? "bg-lime text-ink" : "glass text-cream/85 hover:bg-white/15"
                }`}
              >
                <LeagueMark code={l.code} className="h-8 w-12" tone={on ? "light" : "blue"} />
                <span className="sm:hidden">{l.name}</span>
                <span className="hidden sm:inline" aria-hidden>{l.tag}</span>
                <span className="sr-only hidden sm:inline">{l.name}</span>
              </button>
            );
          })}
        </div>
        }
      />

      {!loaded && <Panel><div className="skeleton h-72 rounded-2xl bg-ink/[0.07]" /></Panel>}

      {loaded && failed && (
        <Panel tone="ink">
          <p role="alert" className="text-center font-display text-4xl uppercase">Simulation unavailable</p>
          <p className="mt-2 text-center text-sm text-white/80">Start the API and re-run make simulate.</p>
        </Panel>
      )}

      {loaded && !failed && podium.length === 3 && (
        <Panel tone="ink">
          <p className="text-[11px] text-lime font-medium">Title race</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {podium.map((r, i) => (
              <div
                key={r.team}
                className={`relative overflow-hidden rounded-2xl border p-5 ${i === 0 ? "border-lime bg-white/15" : "border-white/25 bg-white/10"}`}
              >
                <p aria-hidden className="pointer-events-none absolute -right-2 -top-6 font-display text-[7rem] leading-none text-white/[0.05]">
                  {i + 1}
                </p>
                <div className="relative flex items-center gap-3">
                  <TeamCrest name={r.team} className="h-12 w-12 text-sm" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/80 font-medium">{["Favourite", "Chaser", "Outsider"][i]}</p>
                    <p className="truncate font-display text-3xl uppercase leading-none">{r.team}</p>
                  </div>
                </div>
                <p className={`relative mt-5 font-display text-5xl leading-none ${i === 0 ? "text-lime" : "text-cream"}`}>{r.title}</p>
                <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="bar-grow h-full rounded-full bg-lime" style={{ width: `${((r.title_raw ?? 0) / maxTitle) * 100}%` }} />
                </div>
                <p className="relative mt-3 text-xs text-white/80">{r.pts} points so far. Top four: {r.top4}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {loaded && !failed && (
        <Panel>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              <LeagueMark code={league} className="h-12 w-12" />
              <h2 className="font-display text-4xl uppercase leading-none">{lg.name}</h2>
            </div>
            <p className="font-mono text-[11px] text-ink/60">{note || "Title chances as rounded bands"}</p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-ink/[0.08] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="bg-royal text-left text-white">
                    <th scope="col" className="hidden whitespace-nowrap px-4 py-3 text-[11px] font-medium sm:table-cell">#</th>
                    <th scope="col" className="whitespace-nowrap px-1.5 sm:px-4 py-3 text-[11px] font-medium">Team</th>
                    {(
                      [
                        { key: "pts", label: "Pts" },
                        { key: "title", label: "Title" },
                        { key: "top4", label: "Top 4" },
                      ] as const
                    ).map((c) => (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={sortKey === c.key ? (sortDir === -1 ? "descending" : "ascending") : "none"}
                        className="whitespace-nowrap px-1.5 py-3 text-right sm:px-4"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          aria-label={`Sort by ${SORT_LABEL[c.key]}`}
                          className="pressable ml-auto flex min-h-[32px] items-center gap-1 rounded px-1 text-[11px] hover:text-lime font-medium"
                        >
                          {c.label}
                          <span aria-hidden className={sortKey === c.key ? "text-lime" : "text-white/80"}>
                            {sortKey === c.key ? (sortDir === -1 ? "↓" : "↑") : "↕"}
                          </span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((r, i) => (
                    <tr key={r.team} className="border-t border-ink/[0.06] transition-colors hover:bg-royal/[0.05]">
                      <td className="hidden whitespace-nowrap px-4 py-2.5 font-mono text-xs text-ink/60 sm:table-cell">{i + 1}</td>
                      <th scope="row" className="whitespace-nowrap px-1.5 sm:px-4 py-2.5 text-left font-semibold">
                        <span className="flex items-center gap-2.5">
                          <TeamCrest name={String(r.team)} className="h-7 w-7 text-[9px]" />
                          <span className="max-w-[5.5rem] truncate sm:max-w-44" title={String(r.team)}>{String(r.team)}</span>
                        </span>
                      </th>
                      <td className="whitespace-nowrap px-1.5 sm:px-4 py-2.5 text-right font-mono">{Number(r.pts)}</td>
                      <td className="whitespace-nowrap px-1.5 sm:px-4 py-2.5">
                        <span className="flex items-center justify-end gap-3">
                          <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-ink/[0.07] sm:block" aria-hidden>
                            <span className="block h-full rounded-full bg-royal" style={{ width: `${Math.max(2, (r.title_raw ?? 0) * 100)}%` }} />
                          </span>
                          <span className="font-mono font-semibold text-royal">{String(r.title)}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-1.5 sm:px-4 py-2.5 text-right font-mono">{String(r.top4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-4 max-w-xl text-xs leading-relaxed text-ink/60">
            Bands round the simulated frequency, so 45–50% means roughly that share of the 2,000 seasons —
            not a bookmaker price. Full method on the{" "}
            <Link href="/model" className="font-medium text-royal underline decoration-2 underline-offset-2">
              model page
            </Link>
            .
          </p>
        </Panel>
      )}
    </div>
  );
}

export default function SimulatorPage() {
  return (
    <Suspense>
      <SimulatorInner />
    </Suspense>
  );
}
