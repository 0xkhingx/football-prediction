export type LeagueCode = "E0" | "SP1" | "I1" | "D1" | "F1";
export type CompCode = LeagueCode | "UCL";

/** Domestic leagues the model predicts. `hue` drives each league's glow. */
export const LEAGUES = [
  { code: "E0", name: "Premier League", tag: "EPL", country: "England", hue: "#7B2CF5" },
  { code: "SP1", name: "La Liga", tag: "LALIGA", country: "Spain", hue: "#FF4B2B" },
  { code: "I1", name: "Serie A", tag: "SERIE A", country: "Italy", hue: "#1D6BFF" },
  { code: "D1", name: "Bundesliga", tag: "BUNDESLIGA", country: "Germany", hue: "#E3122C" },
  { code: "F1", name: "Ligue 1", tag: "LIGUE 1", country: "France", hue: "#DAE138" },
] as const;

/** Champions League: shown in the hero, not yet predicted by the model. */
export const UCL = {
  code: "UCL",
  name: "Champions League",
  tag: "UCL",
  country: "Europe",
  hue: "#8FB3FF",
} as const;

export const COMPETITIONS = [...LEAGUES, UCL] as const;

export function leagueByCode(code: string) {
  return COMPETITIONS.find((l) => l.code === code);
}

/**
 * Optional official artwork. The marks drawn in <LeagueMark> are original
 * emblems. To use licensed logos instead, drop files in web/public/logos/
 * and map them here, e.g. E0: "/logos/premier-league.svg".
 */
export const LOGO_SRC: Partial<Record<CompCode, string>> = {};

/** Official league logos (web/public/logos, see SOURCES.md). Used on light
    tiles only — several are black/purple and vanish on dark surfaces. */
export const LEAGUE_LOGO: Record<CompCode, string> = {
  E0: "/logos/premier-league.svg",
  SP1: "/logos/laliga.svg",
  I1: "/logos/serie-a.svg",
  D1: "/logos/bundesliga.svg",
  F1: "/logos/ligue-1.svg",
  UCL: "/logos/champions-league.svg",
};

export const API_BASE = process.env.API_URL ?? "http://127.0.0.1:8000";
