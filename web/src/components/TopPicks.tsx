"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useJson } from "@/lib/useData";
import { formatDate } from "@/lib/weeks";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./TeamCrest";

type Pick = {
  date: string;
  league: string;
  league_name: string;
  home: string;
  away: string;
  prediction: "H" | "D" | "A";
  confidence: number;
  call: boolean;
};
type Bucket = { bucket: string; n: number; acc: number | null };

/** Same bands the season record uses. */
function bandOf(c: number) {
  if (c >= 0.7) return "70%+";
  if (c >= 0.6) return "60-70%";
  if (c >= 0.5) return "50-60%";
  if (c >= 0.45) return "45-50%";
  return "<45%";
}

function callText(p: Pick) {
  return p.prediction === "H" ? `${p.home} win` : p.prediction === "A" ? `${p.away} win` : "Draw";
}

/**
 * The model's most confident calls this week, ranked. Confident is not
 * certain, so each row says how often calls in that band actually came true
 * this season (from the season record).
 */
export function TopPicks() {
  const picks = useJson<{ picks: Pick[]; considered: number }>("/api/top-picks?n=10", (b) => {
    const body = b as { picks?: unknown; considered?: unknown };
    return Array.isArray(body?.picks) ? { picks: body.picks as Pick[], considered: Number(body.considered) || 0 } : null;
  });
  const record = useJson<Bucket[]>("/api/season-record", (b) => {
    const list = (b as { buckets?: unknown })?.buckets;
    return Array.isArray(list) ? (list as Bucket[]) : null;
  });
  const reduce = useReducedMotion();
  const [showAll, setShowAll] = useState(false);
  const hitRate = (c: number) => record.data?.find((x) => x.bucket === bandOf(c));

  return (
    <section className="rounded-panel bg-chalk px-5 py-12 sm:px-10" aria-labelledby="top-picks-heading">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id="top-picks-heading" className="max-w-xl font-display text-4xl uppercase leading-[0.9] sm:text-6xl">
          The model&apos;s strongest calls
        </h2>
      </div>

      {picks.loading && (
        <div className="mt-8 space-y-2" aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="skeleton h-20 rounded-2xl bg-ink/[0.06]" />
          ))}
        </div>
      )}
      {!picks.loading && (picks.error || !picks.data || picks.data.picks.length === 0) && (
        <p className="mt-8 rounded-2xl border border-dashed border-ink/20 p-8 text-center text-sm text-ink/70">
          {picks.error ? "The model can't be reached right now, so there are no picks to rank." : "No fixtures this week to rank."}
        </p>
      )}

      {picks.data && picks.data.picks.length > 0 && (
        <ol className="mt-8 divide-y divide-ink/[0.08] overflow-hidden rounded-2xl border border-ink/[0.08] bg-white">
          {picks.data.picks.slice(0, showAll ? undefined : 3).map((p, i) => {
            const hr = hitRate(p.confidence);
            const href = `/predict?home=${encodeURIComponent(p.home)}&away=${encodeURIComponent(p.away)}&date=${encodeURIComponent(p.date)}`;
            return (
              <li key={`${p.date}-${p.home}-${p.away}`}>
                <Link
                  href={href}
                  aria-label={`${i + 1}. ${p.home} versus ${p.away}: model calls ${callText(p)}, ${Math.round(p.confidence * 100)} percent. See the full call.`}
                  className="group grid grid-cols-[2.5rem_1fr] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-royal/[0.04] sm:px-6 md:grid-cols-[3rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)]"
                >
                  <span className="font-display text-4xl leading-none text-royal">{i + 1}</span>

                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex shrink-0 -space-x-2">
                      <TeamCrest name={p.home} className="h-10 w-10 text-xs" />
                      <TeamCrest name={p.away} className="h-10 w-10 text-xs" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold sm:truncate">
                        {p.home} v {p.away}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink/70">
                        <LeagueMark code={p.league} className="h-4 w-6" />
                        {formatDate(p.date)}
                      </span>
                    </span>
                  </span>

                  <span className="col-start-2 md:col-start-auto">
                    <span className="block text-sm font-semibold">{callText(p)}</span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="h-2 w-28 overflow-hidden rounded-full bg-ink/[0.07]" aria-hidden>
                        <motion.span
                          className="block h-full origin-left rounded-full bg-lime"
                          style={{ width: `${p.confidence * 100}%` }}
                          initial={reduce ? false : { scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1], delay: 0.15 + i * 0.04 }}
                        />
                      </span>
                      <span className="font-mono text-sm font-semibold">{Math.round(p.confidence * 100)}%</span>
                    </span>
                  </span>

                  <span className="hidden text-sm text-ink/70 md:block md:text-right">
                    {record.loading ? (
                      <span className="skeleton inline-block h-4 w-40 rounded bg-ink/[0.07] align-middle" aria-hidden />
                    ) : hr && hr.acc !== null ? (
                      <>
                        Calls this sure came true <span className="font-semibold text-ink">{Math.round(hr.acc * 100)}%</span> of the time
                        <span className="text-ink/60"> ({hr.n} games)</span>
                      </>
                    ) : (
                      "Hit rate not available yet"
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      {picks.data && picks.data.picks.length > 3 && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="pressable mt-4 inline-flex h-11 items-center rounded-full border border-ink/15 px-5 text-sm font-semibold hover:border-royal"
        >
          {showAll ? "Show fewer" : `Show all ${picks.data.picks.length}`}
        </button>
      )}
    </section>
  );
}
