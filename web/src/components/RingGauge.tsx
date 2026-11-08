"use client";

import { useEffect, useState } from "react";

/**
 * Probability ring. Fills from empty once per new value (ease-out, 700ms —
 * it explains the number, and it is only seen once per prediction).
 * Reduced motion: drawn at its final value immediately.
 */
export function RingGauge({
  value,
  label,
  color,
  emphasis = false,
  size = 132,
  display,
}: {
  value: number;
  label: string;
  color: string;
  emphasis?: boolean;
  size?: number;
  /** text in the centre; defaults to the exact percentage */
  display?: string;
}) {
  const stroke = Math.round(size * 0.075);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(v);
      return;
    }
    setShown(0);
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setShown(v)));
    return () => cancelAnimationFrame(f);
  }, [v]);

  return (
    <figure className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown)}
            style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.23, 1, 0.32, 1)" }}
          />
        </svg>
        <span
          className={`absolute inset-0 grid place-items-center font-display leading-none ${emphasis ? "text-lime" : "text-white"}`}
          style={{ fontSize: size * (display && display.length > 6 ? 0.19 : 0.24) }}
        >
          {display ?? `${(v * 100).toFixed(1)}%`}
        </span>
      </div>
      <figcaption className="text-[11px] text-white/80 font-medium">{label}</figcaption>
    </figure>
  );
}
