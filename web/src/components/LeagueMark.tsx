import { LEAGUE_LOGO, LOGO_SRC, type CompCode } from "@/lib/constants";

/**
 * Official league logo (web/public/logos, see SOURCES.md).
 *
 * tone:
 *  - "light": original colours, for white/light surfaces.
 *  - "blue":  white silhouette for the royal-blue surfaces (Bundesliga uses
 *             its white-wordmark variant so the red box and player survive).
 *  - "hover": original colours that flip to the blue treatment when a parent
 *             `.group` is hovered (rows that turn blue on hover).
 */
const ON_BLUE_SRC: Partial<Record<CompCode, string>> = { D1: "/logos/bundesliga-on-dark.svg" };
const KEEPS_COLOUR: Partial<Record<CompCode, boolean>> = { D1: true };

export function LeagueMark({
  code,
  className = "h-10 w-10",
  title,
  tone = "light",
}: {
  code: string;
  className?: string;
  title?: string;
  tone?: "light" | "blue" | "hover";
}) {
  const c = (code in LEAGUE_LOGO ? code : null) as CompCode | null;
  if (!c) {
    return (
      <span className={`${className} grid place-items-center rounded-xl bg-ink/10 font-mono text-[11px]`} aria-hidden={!title}>
        {code.slice(0, 3)}
      </span>
    );
  }
  const base = LOGO_SRC[c] ?? LEAGUE_LOGO[c];
  const blueSrc = ON_BLUE_SRC[c] ?? base;
  const whiten = !KEEPS_COLOUR[c];
  const img = "h-full w-full object-contain";
  const alt = title ?? "";

  if (tone === "blue") {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={blueSrc} alt={alt} draggable={false} className={`${img} ${whiten ? "[filter:brightness(0)_invert(1)]" : ""}`} />
      </span>
    );
  }

  if (tone === "hover") {
    // Two stacked images cross-fade, so the swap (including Bundesliga's
    // wordmark variant) follows the row's hover state.
    return (
      <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={base} alt={alt} draggable={false} className={`${img} transition-opacity duration-300 group-hover:opacity-0`} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={blueSrc}
          alt=""
          aria-hidden
          draggable={false}
          className={`absolute inset-0 ${img} opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${whiten ? "[filter:brightness(0)_invert(1)]" : ""}`}
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={base} alt={alt} draggable={false} className={img} />
    </span>
  );
}
