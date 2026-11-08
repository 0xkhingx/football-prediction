/** Full-bleed blue poster header shared by the inner pages — the same
    language as the home hero (grid, wide poster type, lime marker). */
export function PageHeader({
  eyebrow,
  title,
  sub,
  ghost,
  children,
  aside,
  below,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  ghost?: string;
  /** kept for call-site compatibility; the poster is always royal blue */
  glow?: string;
  children?: React.ReactNode;
  /** Live preview shown beside the headline on large screens (below on phones). */
  aside?: React.ReactNode;
  /** Full-width row under the headline and preview (e.g. tabs). */
  below?: React.ReactNode;
}) {
  return (
    <section className="hero-blue relative left-1/2 w-screen -translate-x-1/2 overflow-hidden pb-16 pt-24 text-white sm:pt-28">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(70% 70% at 30% 30%, rgba(255,255,255,.10), transparent 70%)" }}
      />
      {ghost && !aside && (
        <p
          aria-hidden
          className="font-poster pointer-events-none absolute -right-6 top-[46%] -translate-y-1/2 select-none whitespace-nowrap text-[9rem] uppercase leading-none text-white/[0.07] sm:text-[15rem]"
        >
          {ghost}
        </p>
      )}
      <div className={`relative mx-auto max-w-7xl px-4 sm:px-8 ${aside ? "grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]" : ""}`}>
        <div>
        {eyebrow && (
          <p className="text-sm font-medium text-white/80">{eyebrow}</p>
        )}
        <h1 className={`font-poster relative mt-4 text-balance text-[8.5vw] uppercase leading-[0.9] sm:text-6xl ${aside ? "lg:text-[4.25rem]" : "lg:text-[5.5rem]"}`}>
          {title}
        </h1>
        <svg aria-hidden viewBox="0 0 300 24" className="mt-2 h-3.5 w-40 sm:h-4 sm:w-52" fill="none" stroke="#C6F135" strokeWidth="9" strokeLinecap="round">
          <path pathLength={1} className="draw-in" d="M6 15 C 60 4, 110 22, 160 12 S 260 8, 294 14" />
        </svg>
        {sub && <p className="mt-3 max-w-xl text-base leading-relaxed text-white/85">{sub}</p>}
        {children && <div className="mt-6">{children}</div>}
        </div>
        {aside && <div className="relative">{aside}</div>}
      </div>
      {below && <div className="relative mx-auto mt-8 max-w-7xl px-4 sm:px-8">{below}</div>}
      {/* the page rises over the poster, like the home hero */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-10 rounded-t-[2.5rem] bg-mist" />
    </section>
  );
}

/** Rounded content surface. tone="blue" is the poster panel; "ink" is kept
    as an alias for older call sites. */
export function Panel({
  children,
  className = "",
  tone = "chalk",
}: {
  children: React.ReactNode;
  className?: string;
  tone?: "chalk" | "blue" | "ink";
}) {
  const blue = tone === "blue" || tone === "ink";
  return (
    <section
      className={`rounded-panel px-5 py-8 sm:px-10 sm:py-10 ${blue ? "hero-blue relative overflow-hidden text-white" : "bg-chalk"} ${className}`}
    >
      {children}
    </section>
  );
}
