"use client";

import { useEffect, useState } from "react";
import { PopDigits } from "./AnimatedDigits";

type Bucket = { bucket: string; n: number; acc: number | null };
type Tally = { n: number; acc: number; log_loss: number; brier: number };
type Sources = { live: number; backfill: number };
type Recent = {
  Date: string;
  League: string;
  Home: string;
  Away: string;
  Prediction: string;
  Confidence: number;
  Actual: string;
  Correct: boolean;
  Source: string;
};

const OUTCOME = { H: "Home", D: "Draw", A: "Away" } as const;
const OUTCOME_PHRASE = { H: "home win", D: "draw", A: "away win" } as const;

export function SeasonRecord() {
  const [tally, setTally] = useState<Tally | null>(null);
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [sources, setSources] = useState<Sources | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"simple" | "detailed">("simple");

  useEffect(() => {
    fetch("/api/season-record")
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error("record unavailable");
        if (!Number.isFinite(b.tally?.acc) || !Number.isFinite(b.tally?.log_loss) || typeof b.tally?.n !== "number") {
          throw new Error("record unavailable");
        }
        setTally(b.tally);
        if (Array.isArray(b.buckets)) setBuckets(b.buckets);
        if (Array.isArray(b.recent)) setRecent(b.recent.slice(-5).reverse());
        if (typeof b.sources?.live === "number" && typeof b.sources?.backfill === "number") {
          setSources({ live: b.sources.live, backfill: b.sources.backfill });
        }
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return null;
  if (!tally) return null;

  const pct = (tally.acc * 100).toFixed(1);
  const detailed = mode === "detailed";

  return (
    <section className="hero-blue relative overflow-hidden rounded-panel p-6 text-white sm:p-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex rounded-full bg-white/10 px-3 py-1 text-[11px] text-cream/80 font-medium">Season record</p>
          <h2 className="mt-3 font-display text-5xl uppercase leading-[0.9] sm:text-6xl">The receipts.</h2>
        </div>
        <div
          className="flex overflow-hidden rounded-full border border-white/25 text-xs font-medium"
          role="group"
          aria-label="Record display mode"
        >
          {(["simple", "detailed"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 capitalize transition-colors ${
                mode === m ? "bg-lime text-coal" : "text-white/80 hover:text-cream"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {!detailed && (
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-cream/85">
          I&rsquo;ve predicted {tally.n} matches this season and gotten {pct}% right
          {sources && (sources.live > 0 || sources.backfill > 0) && (
            <>
              {" "}— {sources.live} live {sources.live === 1 ? "call" : "calls"}
              {sources.backfill > 0 && (
                <> and {sources.backfill} preseason {sources.backfill === 1 ? "replay" : "replays"}</>
              )}
            </>
          )}
          . The more confident I say I am, the more often I&rsquo;m correct.
        </p>
      )}
      {!detailed && (
        <p className="mt-3 max-w-xl text-xs leading-relaxed text-white/80">
          A &ldquo;preseason replay&rdquo; means a past match re-run as if predicted live, before
          knowing the score. Live calls take over from the ship date.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-baseline gap-x-8 gap-y-2">
        <p className="font-display text-7xl leading-none text-lime sm:text-8xl">
          <PopDigits key={`tally-${tally.acc}`} value={`${pct}%`} />
        </p>
        {detailed ? (
          <p className="text-sm text-white/80">
            {tally.n} calls, log-loss {tally.log_loss.toFixed(3)}
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-white/80">
            {tally.n} calls
            <details className="relative inline-block">
              <summary
                className="grid h-5 w-5 cursor-pointer list-none place-items-center rounded-full border border-cream/25 text-[11px] text-white/80 marker:hidden hover:border-lime hover:text-lime [&::-webkit-details-marker]:hidden"
                aria-label="What is log-loss?"
                title="What is log-loss?"
              >
                ⓘ
              </summary>
              <span className="absolute left-1/2 top-7 z-10 w-56 -translate-x-1/2 rounded-xl border border-white/20 bg-royaldeep p-3 text-left font-sans text-xs normal-case leading-relaxed tracking-normal text-cream/80 shadow-xl">
                Log-loss {tally.log_loss.toFixed(3)} — a technical accuracy score where lower is
                better. Casual reader? Just look at the big percentage.
              </span>
            </details>
          </p>
        )}
      </div>
      {!detailed && (
        <p className="mt-6 text-sm text-white/80">
          How often my predictions came true, grouped by how confident I was
        </p>
      )}
      <div className={`grid grid-cols-3 gap-2 sm:grid-cols-5 ${detailed ? "mt-6" : "mt-4"}`}>
        {buckets.map((b) => (
          <div key={b.bucket} className="rounded-2xl border border-white/25 bg-white/10 p-3 backdrop-blur sm:p-4 transition-colors hover:border-lime">
            <p className="font-mono text-[11px] tracking-[0.15em] text-cream/75">{b.bucket}</p>
            <p className="mt-1 font-display text-4xl leading-none text-cream">
              {b.acc === null ? (
                "—"
              ) : (
                <PopDigits key={`${b.bucket}-${b.acc}`} value={`${(b.acc * 100).toFixed(0)}%`} />
              )}
            </p>
            <p className="font-mono text-[11px] text-white/80">
              {detailed ? `n=${b.n}` : `(${b.n} ${b.n === 1 ? "game" : "games"})`}
              {b.n < 15 && b.acc !== null && (
                <span className="ml-1 rounded-full border border-lime/40 px-1.5 py-px text-[9px] tracking-[0.1em] text-lime">
                  SMALL SAMPLE
                </span>
              )}
            </p>
          </div>
        ))}
      </div>
      <div className={`space-y-1.5 ${detailed ? "mt-6" : "mt-2"}`}>
        {recent.map((r) => (
          <p key={`${r.Date}-${r.Home}-${r.Away}`} className="text-sm">
            <span className={r.Correct ? "text-lime" : "text-coral"}>
              {r.Correct ? "✓" : "✗"}
            </span>{" "}
            <span className="text-cream">
                {r.Home} vs {r.Away}
              </span>{" "}
              <span className="text-white/80">
                called {OUTCOME_PHRASE[r.Prediction as keyof typeof OUTCOME_PHRASE] ?? r.Prediction}, finished{" "}
                {OUTCOME_PHRASE[r.Actual as keyof typeof OUTCOME_PHRASE] ?? r.Actual}
                {r.Source === "live" ? "" : " (replay)"}
              </span>
          </p>
        ))}
      </div>
    </section>
  );
}
