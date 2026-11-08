const DOT: Record<string, string> = {
  W: "bg-home text-ink",
  D: "bg-draw text-ink",
  L: "bg-away text-ink",
};

export function FormBadges({ form, label, align = "start" }: { form: string[]; label?: string; align?: "start" | "end" }) {
  return (
    <div className={`flex flex-col gap-1.5 ${align === "end" ? "items-end" : "items-start"}`}>
      {label && <span className="text-[11px] text-white/80 font-medium">{label}</span>}
      <span className="flex gap-1">
        {form.length === 0 && <span className="font-mono text-[11px] text-white/80">no recent games</span>}
        {form.map((r, i) => (
          <span
            key={i}
            title={r === "W" ? "Win" : r === "D" ? "Draw" : "Loss"}
            className={`grid h-6 w-6 place-items-center rounded-md font-mono text-[11px] font-semibold ${DOT[r] ?? "bg-white/15 text-cream"}`}
          >
            {r}
          </span>
        ))}
      </span>
    </div>
  );
}
