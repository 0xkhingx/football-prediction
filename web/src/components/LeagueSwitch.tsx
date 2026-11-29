"use client";

/**
 * Shared league-selection mechanism (home hero + fixtures header):
 * a flat row of white logos; picking one morphs that logo into a dock
 * (top right) via a shared layoutId, and fixed-order pills let you switch,
 * with the outgoing logo flying back into its pill.
 *
 * Wrap each usage in <LayoutGroup id="..."> so ids never cross pages.
 */
import { motion, useReducedMotion } from "motion/react";
import { COMPETITIONS, LEAGUE_LOGO, type CompCode } from "@/lib/constants";

export type Comp = (typeof COMPETITIONS)[number];
export type Code = CompCode;

export const EASE = [0.23, 1, 0.32, 1] as const;
const MORPH = { type: "spring", stiffness: 150, damping: 24, mass: 1 } as const;

/** Blur-swap for text that changes with the selected league. */
export const swapText = {
  initial: { opacity: 0, y: 18, filter: "blur(6px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.42, ease: EASE } },
  exit: { opacity: 0, y: -10, filter: "blur(4px)", transition: { duration: 0.18, ease: EASE } },
};

/** Logos on the blue: white silhouettes, except Bundesliga whose red box
    carries the mark (white-wordmark variant). */
const ON_BLUE: Record<Code, { src: string; whiten: boolean }> = {
  E0: { src: LEAGUE_LOGO.E0, whiten: true },
  SP1: { src: LEAGUE_LOGO.SP1, whiten: true },
  I1: { src: LEAGUE_LOGO.I1, whiten: true },
  D1: { src: "/logos/bundesliga-on-dark.svg", whiten: false },
  F1: { src: LEAGUE_LOGO.F1, whiten: true },
  UCL: { src: LEAGUE_LOGO.UCL, whiten: true },
};

export function compByCode(code: Code): Comp {
  return COMPETITIONS.find((c) => c.code === code)!;
}

/** The logo itself. Same layoutId in row, pills and dock, so it morphs. */
export function MorphLogo({ code, className = "" }: { code: Code; className?: string }) {
  const reduce = useReducedMotion();
  const logo = ON_BLUE[code];
  return (
    <motion.span
      layoutId={`logo-${code}`}
      transition={reduce ? { duration: 0 } : MORPH}
      className={`flex items-center justify-center ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo.src}
        alt=""
        draggable={false}
        className="h-full w-full object-contain"
        style={{ filter: `${logo.whiten ? "brightness(0) invert(1) " : ""}drop-shadow(0 10px 18px rgba(6,18,90,.45))` }}
      />
    </motion.span>
  );
}

/** Docked logo, top right of the poster. Keyed so each league remounts and
    morphs in from wherever it was. */
export function DockedLogo({ code, className = "h-28 w-28 sm:h-44 sm:w-44 lg:h-60 lg:w-60" }: { code: Code; className?: string }) {
  return (
    <div className="absolute right-0 top-0">
      <MorphLogo key={code} code={code} className={className} />
    </div>
  );
}

/** Flat row of logos. */
export function LogoRow({
  codes,
  onOpen,
  label,
  size = "h-14 w-14 sm:h-20 sm:w-20 lg:h-28 lg:w-28",
}: {
  codes: readonly Code[];
  onOpen: (c: Code) => void;
  label: string;
  size?: string;
}) {
  const cols = codes.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-6";
  return (
    <div role="group" aria-label={label} className={`grid grid-cols-3 gap-x-4 gap-y-5 sm:gap-6 ${cols}`}>
      {codes.map((code) => {
        const c = compByCode(code);
        return (
          <button
            key={code}
            type="button"
            onClick={() => onOpen(code)}
            aria-label={`Open ${c.name} fixtures this week`}
            className="group flex flex-col items-center gap-3 rounded-2xl outline-offset-4"
          >
            <span className="transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:scale-[1.08]">
              <MorphLogo code={code} className={size} />
            </span>
            <span className="hidden text-[11px] font-medium text-white/80 transition-colors group-hover:text-white sm:inline">
              {c.tag}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Fixed-order pills; the active one turns lime and holds an empty slot
    where its logo flew out to the dock. */
export function LeaguePills({ codes, active, onSwitch }: { codes: readonly Code[]; active: Code; onSwitch: (c: Code) => void }) {
  return (
    <div role="group" aria-label="Switch league" className="flex flex-wrap items-center gap-1.5 sm:gap-2">
      {codes.map((code) => {
        const c = compByCode(code);
        const on = code === active;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={on}
            onClick={() => !on && onSwitch(code)}
            className={`pressable inline-flex h-10 items-center gap-1.5 rounded-full pl-1 pr-3 text-xs font-semibold transition-colors duration-300 sm:h-12 sm:gap-2 sm:pl-1.5 sm:pr-4 sm:text-sm ${
              on ? "bg-lime text-ink" : "border border-white/25 bg-white/[0.07] text-white/85 hover:border-white/60 hover:bg-white/15"
            }`}
          >
            <span className="grid h-8 w-8 place-items-center sm:h-9 sm:w-9">
              {on ? (
                <motion.span
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className="h-2.5 w-2.5 rounded-full bg-ink"
                  aria-hidden
                />
              ) : (
                <MorphLogo code={code} className="h-7 w-7 sm:h-8 sm:w-8" />
              )}
            </span>
            {c.tag}
          </button>
        );
      })}
    </div>
  );
}
