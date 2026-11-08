import { RingGauge } from "./RingGauge";
import { Tooltip } from "./Tooltip";
import type { Prediction } from "@/lib/types";

const RING_COLOR: Record<string, string> = { H: "#C6F135", D: "rgba(255,255,255,.75)", A: "#FF6A3D" };

/** Three-way split on a blue surface: one ring per outcome + the call stamp. */
export function ProbBar({ prediction }: { prediction: Prediction }) {
  const rows = [
    { key: "H", label: "Home win", value: prediction.pH },
    { key: "D", label: "Draw", value: prediction.pD },
    { key: "A", label: "Away win", value: prediction.pA },
  ];

  return (
    <div>
      <div className="flex items-start justify-center gap-3 max-sm:[zoom:0.8] sm:gap-12">
        {rows.map((r) => (
          <div key={`${prediction.home}-${prediction.away}-${r.key}`} className={prediction.prediction === r.key ? "" : "opacity-80"}>
            <RingGauge value={r.value} label={r.label} color={RING_COLOR[r.key]} emphasis={prediction.prediction === r.key} size={124} />
            {prediction.prediction === r.key && <span className="sr-only"> (model pick)</span>}
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Tooltip
          tip={
            prediction.call
              ? "Confidence cleared 45%, so the model stamps this call."
              : "Confidence under 45%: probabilities shown, but the model makes no call."
          }
        >
          <span
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
              prediction.call ? "bg-lime text-ink" : "border border-white/30 text-white/80"
            }`}
          >
            {prediction.call && <span aria-hidden>●</span>}
            {prediction.call
              ? `Call: ${prediction.prediction === "H" ? `${prediction.home} win` : prediction.prediction === "A" ? `${prediction.away} win` : "draw"}`
              : "Too close to call"}
          </span>
        </Tooltip>
      </div>
    </div>
  );
}
