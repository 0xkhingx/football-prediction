"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LoadingButton } from "@/components/interior/loading-button";
import { CopyButton } from "@/components/interior/copy-button";
import { ReelNumber } from "@/components/AnimatedDigits";
import { Tooltip } from "@/components/Tooltip";
import { confBucket, trackEvent } from "@/lib/analytics";
import { ProbBar } from "@/components/ProbBar";
import { FormBadges } from "@/components/FormBadges";
import { TeamPicker } from "@/components/TeamPicker";
import { PageHeader } from "@/components/PageHeader";
import { TeamCrest } from "@/components/TeamCrest";
import { PredictionSchema, type Prediction } from "@/lib/types";

export function callText(r: Pick<Prediction, "home" | "away" | "prediction" | "confidence">): string {
  return `${r.home} vs ${r.away} — MODEL CALLS ${r.prediction} ${Math.round(r.confidence * 100)}% (Matchday, fair-play XGB, no odds)`;
}

function ShareRow({ result, date }: { result: Prediction; date?: string }) {
  const text = callText(result);
  const og = `/predict/og?home=${encodeURIComponent(result.home)}&away=${encodeURIComponent(result.away)}${date ? `&date=${encodeURIComponent(date)}` : ""}`;
  const linkCls =
    "pressable inline-flex h-9 items-center rounded-full border border-white/30 px-4 text-sm font-medium text-white/90 hover:border-lime hover:text-lime";
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {canShare && (
        <button
          type="button"
          onClick={() => {
            trackEvent("share_copy", { channel: "native" });
            navigator.share({ text, url: window.location.href }).catch(() => {}); // dismissed sheet is not an error
          }}
          className="pressable inline-flex h-11 items-center rounded-full bg-lime px-6 text-sm font-semibold text-ink sm:hidden"
        >
          Share the call
        </button>
      )}
      <CopyButton
        className="!h-9 !border !border-white/30 !font-sans !text-sm !font-medium !tracking-normal !text-white/90 hover:!border-lime"
        value={text}
        label="Copy the call"
        copiedLabel="Copied"
        onCopy={() => trackEvent("share_copy", { channel: "clipboard" })}
      />
      <a className={`${linkCls} ${canShare ? "max-sm:hidden" : ""}`} href={og} target="_blank" rel="noreferrer">
        Share card
      </a>
      <a
        className={`${linkCls} ${canShare ? "max-sm:hidden" : ""}`}
        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noreferrer"
      >
        Post on X
      </a>
      <a
        className={`${linkCls} ${canShare ? "max-sm:hidden" : ""}`}
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noreferrer"
      >
        Send on WhatsApp
      </a>
    </div>
  );
}

function PredictInner() {
  const params = useSearchParams();
  const date = params.get("date") ?? undefined;
  const [home, setHome] = useState(params.get("home") ?? "Arsenal");
  const [away, setAway] = useState(params.get("away") ?? "Chelsea");
  const [result, setResult] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);
  const autoRan = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);

  // Reveal the result where the user is looking.
  useEffect(() => {
    if (!result || !resultRef.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [result]);

  function shake() {
    setShaking(false);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setShaking(true);
        setTimeout(() => setShaking(false), 350);
      }),
    );
  }

  async function doPredict(h: string, a: string): Promise<Prediction> {
    const homeTeam = h.trim();
    const awayTeam = a.trim();
    setHome(homeTeam);
    setAway(awayTeam);
    if (!homeTeam || !awayTeam) {
      throw new Error("Type both teams first — suggestions appear as you type.");
    }
    if (homeTeam.toLowerCase() === awayTeam.toLowerCase()) {
      throw new Error("Pick two different teams.");
    }
    const r = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ home: homeTeam, away: awayTeam, date }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof body.detail === "string" ? body.detail : "prediction failed");
      const parsed = PredictionSchema.safeParse(body);
      if (!parsed.success) throw new Error("bad response from model");
      trackEvent("prediction_made", {
        outcome: parsed.data.prediction,
        confidence: confBucket(parsed.data.confidence),
        called: parsed.data.call ? "yes" : "no",
      });
      return parsed.data;
  }

  async function run(h: string, a: string) {
    setBusy(true);
    setError(null);
    try {
      setResult(await doPredict(h, a));
    } catch (e) {
      setError(e instanceof Error ? e.message : "prediction failed");
      shake();
      throw e;
    } finally {
      setBusy(false);
    }
  }

  // Arriving via a fixture card (?home=&away=) predicts immediately, once.
  useEffect(() => {
    if (autoRan.current) return;
    const h = params.get("home");
    const a = params.get("away");
    if (h && a) {
      autoRan.current = true;
      run(h, a).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-3">
      <PageHeader
        title={<>Name your tie.</>}
        aside={
          <div className={`glass-light rounded-3xl p-5 sm:p-7 ${shaking ? "is-shaking" : ""}`}>
            <div className="relative grid gap-3">
              <TeamPicker label="Home team" value={home} onChange={setHome} disabled={busy} placeholder="Arsenal" />
              <div className="flex items-center gap-3 max-sm:absolute max-sm:right-4 max-sm:top-[calc(50%+12px)] max-sm:z-10 max-sm:-translate-y-1/2">
                <span className="h-px flex-1 bg-white/20 max-sm:hidden" />
                <button
                  type="button"
                  aria-label="Swap home and away"
                  title="Swap"
                  onClick={() => {
                    setHome(away);
                    setAway(home);
                  }}
                  className="pressable grid h-11 w-11 place-items-center rounded-full bg-lime text-ink ring-4 ring-[#4a68ee] hover:bg-[#d4ff4a] sm:h-10 sm:w-10 sm:ring-0"
                >
                  <span aria-hidden="true">⇅</span>
                </button>
                <span className="h-px flex-1 bg-white/20 max-sm:hidden" />
              </div>
              <TeamPicker label="Away team" value={away} onChange={setAway} disabled={busy} placeholder="Chelsea" dropUp />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <LoadingButton
                onAction={() => run(home, away)}
                pendingLabel="Reading form…"
                successLabel="Predicted"
                errorLabel="Retry"
                disabled={busy}
                variant="lime"
                className="!h-12 !w-full !border-lime !bg-lime !px-8 !font-sans !text-sm !font-semibold !normal-case !tracking-normal hover:!bg-[#d4ff4a]"
                onError={(e) => setError(e instanceof Error ? e.message : "prediction failed")}
              >
                Generate prediction
              </LoadingButton>
            </div>
            {!result && !error && (
              <p className="mt-3 text-center text-xs leading-relaxed text-white/80">
                The model stamps a call only when its confidence clears 45%.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-4 rounded-2xl border border-coral/50 bg-coral/15 px-4 py-3 text-sm font-medium text-white">
                {error}
              </p>
            )}
          </div>
        }
      />

      {result && (
        <section
          key={`${result.home}-${result.away}`}
          ref={resultRef}
          aria-label="Prediction"
          className="result-enter hero-blue relative scroll-mt-3 overflow-hidden rounded-panel px-5 py-7 text-white sm:px-10 sm:py-10"
        >
                    <div className="relative">
            {result.resolved && Object.entries(result.resolved).length > 0 && (
              <p className="mb-4 text-center text-[11px] text-white/80 font-medium">
                {Object.entries(result.resolved)
                  .map(([_, r]) => `Showing ${r.to} for “${r.from}”`)
                  .join(", ")}
              </p>
            )}
            <div className="sm:hidden">
              <p className="text-[11px] font-medium text-white/80">The call</p>
              <p className="mt-1 font-display text-5xl uppercase leading-[0.9] text-lime">
                {!result.call ? "Too close to call" : result.prediction === "H" ? `${result.home} win` : result.prediction === "A" ? `${result.away} win` : "Draw"}
              </p>
              <p className="mt-2 text-sm text-white/85">
                {result.call ? `${Math.round(result.confidence * 100)}% confident` : `Best guess at ${Math.round(result.confidence * 100)}%: ${result.prediction === "H" ? result.home : result.prediction === "A" ? result.away : "a draw"}`}
                {result.scoreline?.shown ? `, most likely score ${result.scoreline.h}–${result.scoreline.a}` : ""}
              </p>
              <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                <span className="bar-grow bg-lime" style={{ width: `${result.pH * 100}%` }} />
                <span className="bar-grow bg-white/70" style={{ width: `${result.pD * 100}%` }} />
                <span className="bar-grow bg-coral" style={{ width: `${result.pA * 100}%` }} />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: result.home, p: result.pH, cls: "text-left" },
                  { label: "Draw", p: result.pD, cls: "text-center" },
                  { label: result.away, p: result.pA, cls: "text-right" },
                ].map((o) => (
                  <div key={o.label} className={`min-w-0 ${o.cls}`}>
                    <dt className="truncate text-[11px] font-medium text-white/80">{o.label}</dt>
                    <dd className="font-display text-3xl leading-none">{Math.round(o.p * 100)}%</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 space-y-3 border-t border-white/15 pt-4">
                {[
                  { team: result.home, form: result.form_home },
                  { team: result.away, form: result.form_away },
                ].map((t) => (
                  <div key={t.team} className="flex items-center gap-3">
                    <TeamCrest name={t.team} className="h-9 w-9 shrink-0 text-[10px]" />
                    <p className="min-w-0 flex-1 truncate font-display text-2xl uppercase leading-none">{t.team}</p>
                    <FormBadges form={t.form} />
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden grid-cols-[1fr_auto_1fr] items-center gap-3 sm:grid sm:gap-6">
              <div className="flex min-w-0 flex-col items-start gap-3">
                <TeamCrest name={result.home} className="h-14 w-14 text-base sm:h-20 sm:w-20 sm:text-xl" />
                <p className="font-display text-3xl uppercase leading-[0.9] sm:text-6xl">{result.home}</p>
                <Tooltip tip="Last 5 results, oldest first. W win, D draw, L loss.">
                  <span>
                    <FormBadges form={result.form_home} label="Last 5" />
                  </span>
                </Tooltip>
              </div>
              <div className="text-center">
                {result.scoreline?.shown ? (
                  <>
                    <p className="font-display text-6xl leading-none text-lime sm:text-8xl">
                      {result.scoreline.h}–{result.scoreline.a}
                    </p>
                    <p className="mt-1 text-[11px] text-white/80 font-medium">
                      Most likely score, <ReelNumber value={`${(result.scoreline.p * 100).toFixed(1)}%`} />
                    </p>
                  </>
                ) : (
                  <p className="font-display text-5xl uppercase leading-none text-cream/30 sm:text-7xl">vs</p>
                )}
              </div>
              <div className="flex min-w-0 flex-col items-end gap-3 text-right">
                <TeamCrest name={result.away} className="h-14 w-14 text-base sm:h-20 sm:w-20 sm:text-xl" />
                <p className="font-display text-3xl uppercase leading-[0.9] sm:text-6xl">{result.away}</p>
                <FormBadges form={result.form_away} label="Last 5" align="end" />
              </div>
            </div>
            {!result.scoreline?.shown && (
              <p className="mt-4 hidden text-center text-[11px] font-medium text-white/80 sm:block">
                {result.scoreline?.reason ?? "No scoreline stamped"}
              </p>
            )}

            <div className="mx-auto mt-8 hidden max-w-3xl sm:block">
              <ProbBar prediction={result} />
            </div>

            <div className="mx-auto mt-6 flex max-w-3xl flex-col items-center gap-4 border-t border-white/10 pt-5 sm:mt-8 sm:pt-6">
              {result.h2h && (
                <p className="text-center text-[11px] text-white/80 font-medium">
                  Last meeting {result.h2h.date}: {result.home} {result.h2h.home_goals}–{result.h2h.away_goals} {result.away}
                </p>
              )}
              <ShareRow result={result} date={date} />
              <p className="hidden text-[11px] font-medium text-white/80 sm:block">Model: {result.model}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PredictClient() {
  return (
    <Suspense>
      <PredictInner />
    </Suspense>
  );
}
