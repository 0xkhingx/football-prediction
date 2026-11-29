"use client";

import { useEffect, useState } from "react";
import { FixtureSchema, type Fixture } from "./types";

/** One in-flight request per URL per page load, shared across components. */
const cache = new Map<string, Promise<unknown>>();

function getJson(url: string): Promise<unknown> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(typeof body?.backendError === "string" ? body.backendError : `HTTP ${r.status}`);
      return body;
    });
    p.catch(() => cache.delete(url)); // allow a retry after failure
    cache.set(url, p);
  }
  return p;
}

type State<T> = { data: T | null; error: string | null; loading: boolean };

export function useJson<T>(url: string | null, pick: (body: unknown) => T | null): State<T> {
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: !!url });
  useEffect(() => {
    if (!url) return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    getJson(url)
      .then((b) => live && setState({ data: pick(b), error: null, loading: false }))
      .catch((e) => live && setState({ data: null, error: e instanceof Error ? e.message : "unavailable", loading: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return state;
}

export function useFixtures() {
  return useJson<Fixture[]>("/api/fixtures", (b) => {
    const list = (b as { fixtures?: unknown })?.fixtures;
    return Array.isArray(list) ? list.filter((f): f is Fixture => FixtureSchema.safeParse(f).success) : [];
  });
}

export type Pick = {
  date: string;
  league: string;
  home: string;
  away: string;
  prediction: "H" | "D" | "A";
  confidence: number;
  pH: number;
  pD: number;
  pA: number;
  call: boolean;
};

export const pickKey = (f: { date: string; home: string; away: string }) => `${f.date}|${f.home}|${f.away}`;

/** Every call for this week's fixtures, most confident first. */
export function useWeekPicks() {
  return useJson<{ picks: Pick[]; considered: number; byFixture: Map<string, Pick> }>("/api/top-picks?n=100", (b) => {
    const body = b as { picks?: unknown; considered?: unknown };
    if (!Array.isArray(body?.picks)) return null;
    const picks = body.picks as Pick[];
    return { picks, considered: Number(body.considered) || 0, byFixture: new Map(picks.map((x) => [pickKey(x), x])) };
  });
}

export type SimRow = { team: string; pts: number; title: string; top4: string; title_raw?: number; top4_raw?: number };

export function useSimulation(league: string | null) {
  return useJson<{ table: SimRow[]; note: string }>(league ? `/api/simulation?league=${league}` : null, (b) => {
    const body = b as { table?: unknown; note?: unknown };
    return Array.isArray(body?.table) ? { table: body.table as SimRow[], note: typeof body.note === "string" ? body.note : "" } : null;
  });
}

export type Tally = { n: number; acc: number; log_loss: number; brier: number };

export function useTally() {
  return useJson<Tally>("/api/season-record", (b) => {
    const t = (b as { tally?: Tally })?.tally;
    return t && Number.isFinite(t.acc) && typeof t.n === "number" ? t : null;
  });
}

/** Title favourite = highest simulated title share. */
export function favourite(rows: SimRow[] | undefined | null): SimRow | null {
  if (!rows || rows.length === 0) return null;
  return [...rows].sort((a, b) => (b.title_raw ?? 0) - (a.title_raw ?? 0))[0];
}
