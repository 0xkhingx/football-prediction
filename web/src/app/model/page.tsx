import { API_BASE } from "@/lib/constants";
import { PageHeader, Panel } from "@/components/PageHeader";
import { PerformanceChart } from "@/components/PerformanceChart";

export const revalidate = 3600;

type EvalBody = {
  test_set_size?: number;
  odds_coverage?: string;
  naive?: { log_loss?: number };
  prod_tuned?: { xgboost_tuned?: { log_loss?: number } };
  served?: { log_loss?: number };
  bookmaker?: { log_loss?: number };
};

async function getEval(): Promise<EvalBody> {
  try {
    const r = await fetch(`${API_BASE}/evaluate`, { next: { revalidate: 3600 } });
    if (!r.ok) return {};
    return (await r.json()) as EvalBody;
  } catch {
    return {};
  }
}

const HIGHLIGHTS = [
  { big: "23", small: "pre-match signals", icon: "M4 20V12M10 20V7M16 20V4" },
  { big: "XGBoost + logistic", small: "blended, then calibrated", icon: "M4 17l5-5 4 3 7-8M14 7h6v6" },
  { big: "Strict time order", small: "never trained on the future", icon: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" },
  { big: "Beats naive", small: "trails Bet365 by ~0.02 log-loss", icon: "M5 12l4 4 10-10" },
];

const IN = ["Elo strength (plain + margin-adjusted)", "Form over last 5 and 10", "Goals, shots, shots on target, corners", "Rest days", "Head-to-head streak"];
const OUT = ["Betting odds of any kind", "Anything known only after kickoff", "Lineups and injuries (no free source yet)"];

export default async function ModelPage() {
  const data = await getEval();
  const rows = [
    { model: "Naive guess", note: "always the training average", ll: data.naive?.log_loss },
    { model: "XGBoost alone", note: "23 fair-play signals", ll: data.prod_tuned?.xgboost_tuned?.log_loss },
    { model: "Matchday Fate", note: "XGBoost + logistic blend, calibrated", ll: data.served?.log_loss, prod: true },
    { model: "Bookmaker", note: "Bet365, the benchmark", ll: data.bookmaker?.log_loss, book: true },
  ];
  const vals = rows.map((r) => r.ll).filter((x): x is number => typeof x === "number");
  const hi = Math.max(...vals, 1.1);
  const lo = Math.min(...vals, 0.9) - 0.02;

  return (
    <div className="space-y-3">
      <PageHeader
        title={<>Honest numbers.</>}
        sub={
          data.test_set_size
            ? `Scored on ${data.test_set_size} matches it never saw in training. Lower log-loss is better.`
            : "Live model numbers unavailable — start the API to populate this page."
        }
        aside={<PerformanceChart />}
      />

      <section aria-label="Model highlights" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {HIGHLIGHTS.map((h) => (
          <div key={h.big} className="rounded-panel bg-chalk p-6">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-royal text-lime">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={h.icon} />
              </svg>
            </span>
            <p className="mt-5 font-display text-3xl uppercase leading-[0.95]">{h.big}</p>
            <p className="mt-1 text-sm text-ink/60">{h.small}</p>
          </div>
        ))}
      </section>

      <Panel>
        <p className="text-[11px] text-ink/60 font-medium">Log-loss, lower is better</p>
        <div className="mt-6 space-y-5">
          {rows.map((r) => {
            const w = typeof r.ll === "number" ? ((hi - r.ll) / (hi - lo)) * 100 : 0;
            return (
              <div key={r.model} className="grid items-center gap-2 sm:grid-cols-[14rem_1fr_5rem] sm:gap-5">
                <div>
                  <p className={`font-display text-2xl uppercase leading-none ${r.prod ? "text-royal" : ""}`}>{r.model}</p>
                  <p className="mt-1 text-xs text-ink/60">{r.note}</p>
                </div>
                <div className="h-4 overflow-hidden rounded-full bg-ink/[0.06]">
                  <div
                    className={`h-full rounded-full ${r.prod ? "bg-lime" : r.book ? "bg-royal" : "bg-ink/20"}`}
                    style={{ width: `${Math.max(3, w)}%` }}
                  />
                </div>
                <p className="font-mono text-lg sm:text-right">{r.ll?.toFixed(4) ?? "—"}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-8 max-w-2xl text-sm leading-relaxed text-ink/65">
          On this small window the model edges the bookmaker, but that gap is inside the noise. Over full
          seasons the bookmaker is still ahead by about 0.02 — expected, since it prices in team news this
          model never sees. Every change to the model has to beat the old one in all six past seasons
          before it ships.
        </p>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        <Panel tone="ink">
          <p className="text-[11px] text-lime font-medium">What goes in</p>
          <ul className="mt-5 space-y-3">
            {IN.map((t) => (
              <li key={t} className="flex items-center gap-3 text-cream/85">
                <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime text-xs text-ink">✓</span>
                {t}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <p className="text-[11px] text-ink/60 font-medium">What stays out</p>
          <ul className="mt-5 space-y-3">
            {OUT.map((t) => (
              <li key={t} className="flex items-center gap-3 text-ink/80">
                <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coral text-xs text-ink">✕</span>
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs leading-relaxed text-ink/60">Research demo, not betting advice.</p>
        </Panel>
      </div>
    </div>
  );
}
