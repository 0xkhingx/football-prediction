import { MODEL_HISTORY } from "@/lib/modelHistory";

type Key = "served" | "bookmaker" | "xgb";

const SERIES: { key: Key; label: string; color: string; dash?: string; width: number }[] = [
  { key: "bookmaker", label: "Bet365", color: "rgba(255,255,255,.85)", dash: "6 6", width: 2.5 },
  { key: "xgb", label: "XGBoost alone", color: "rgba(255,255,255,.35)", width: 2 },
  { key: "served", label: "Matchday Fate", color: "#C6F135", width: 3.5 },
];

/**
 * Log-loss per test season (walk-forward). Plain SVG, server-rendered, no
 * chart library. Lower log-loss is better, so the y-axis is inverted: the
 * better model sits higher, and the caption says so.
 */
export function PerformanceChart() {
  const W = 520;
  const H = 300;
  const pad = { l: 52, r: 18, t: 18, b: 40 };
  const vals: number[] = MODEL_HISTORY.flatMap((r) => [r.served, r.xgb, r.bookmaker]);
  const lo = Math.floor(Math.min(...vals) * 100) / 100 - 0.005;
  const hi = Math.ceil(Math.max(...vals) * 100) / 100 + 0.005;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (MODEL_HISTORY.length - 1);
  const y = (v: number) => pad.t + ((v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ticks = [lo, (lo + hi) / 2, hi].map((t) => Math.round(t * 1000) / 1000);

  return (
    <figure className="glass-light rounded-3xl p-5 sm:p-6">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-lg font-bold text-white">Performance over time</span>
        <span className="text-[11px] text-white/80 font-medium">log-loss, better sits higher ↑</span>
      </figcaption>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {SERIES.slice().reverse().map((s) => (
          <span key={s.key} className="flex items-center gap-2 text-xs text-white/85">
            <svg width="18" height="6" aria-hidden>
              <line x1="0" y1="3" x2="18" y2="3" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
            </svg>
            {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label="Log-loss by season for Matchday Fate, XGBoost alone and Bet365">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.14)" strokeDasharray="2 6" />
            <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" fontSize="12" fill="rgba(255,255,255,.7)" fontFamily="var(--font-mono)">
              {t.toFixed(3)}
            </text>
          </g>
        ))}
        {MODEL_HISTORY.map((r, i) => (
          <text key={r.season} x={x(i)} y={H - 12} textAnchor="middle" fontSize="12" fill="rgba(255,255,255,.75)" fontFamily="var(--font-mono)">
            {r.season}
          </text>
        ))}
        {SERIES.map((s) => {
          const pts = MODEL_HISTORY.map((r, i) => [x(i), y((r[s.key] as number | null) ?? r.served)] as const);
          return (
            <g key={s.key}>
              <polyline
                points={pts.map((p) => p.join(",")).join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {pts.map(([px, py], i) => (
                <circle key={i} cx={px} cy={py} r={s.key === "served" ? 5 : 3.5} fill={s.key === "served" ? "#C6F135" : "#1B3FE4"} stroke={s.color} strokeWidth="2">
                  <title>{`${MODEL_HISTORY[i].season}, ${s.label}: ${((MODEL_HISTORY[i][s.key] as number | null) ?? 0).toFixed(4)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-xs leading-relaxed text-white/80">
        Six seasons, each predicted only from earlier seasons. The blend beats XGBoost alone every season; Bet365 stays
        ahead by about 0.02.
      </p>
    </figure>
  );
}
