"""Pull UEFA Champions League + Europa League results (openfootball, free).

Source: github.com/openfootball/champions-league — plain-text per season
(cl.txt from 2015-16, el.txt from 2020-21; 2025-26 has no el.txt and there is
no 2026-27 folder yet). Qualifiers (clq/elq) are skipped: mostly non-top-5
clubs, little signal for domestic ratings.

Output: data/european_matches.csv
  Date,Comp,Season,HomeTeam,AwayTeam,HomeCountry,AwayCountry,FTHG,FTAG,FTR,Top5Home,Top5Away
Top-5 clubs are mapped to the SAME names the domestic data uses (fail-loud on
any unresolved top-5 club). Other clubs keep a stable "EU:<name> (CC)" id.

Scores: regulation/extra-time score; penalty shootouts are ignored (a tie
after extra time is a draw for rating purposes).

Run: python -m src.pull_european
"""
from __future__ import annotations

import re
import sys
import time
from datetime import date
from pathlib import Path

import pandas as pd
import requests

from .config import CLEAN_FILE
from .inference import resolve_team
from .pull_openfootball import TEAM_MAP, UA, norm

BASE = "https://raw.githubusercontent.com/openfootball/champions-league/master"
OUT_FILE = Path("data/european_matches.csv")

FIRST_START_YEAR = 2015
COMPS = {"cl": "UCL", "el": "UEL"}

COUNTRY_LEAGUE = {"ENG": "E0", "ESP": "SP1", "ITA": "I1", "GER": "D1", "FRA": "F1"}

# Leftovers neither TEAM_MAP nor resolve_team can place (normalized -> ours).
EURO_MAP: dict[str, str] = {
    "manchester united": "Manchester United",
    "manchester city": "Manchester City",
    "tottenham hotspur": "Tottenham Hotspur",
    "newcastle united": "Newcastle United",
    "west ham united": "West Ham United",
    "leicester city fc": "Leicester",
    "leicester city": "Leicester",
    "club atletico de madrid": "Atletico Madrid",
    "atletico madrid": "Atletico Madrid",
    "sevilla fc": "Sevilla",
    "real sociedad de futbol": "Real Sociedad",
    "real betis balompie": "Betis",
    "villarreal cf": "Villarreal",
    "athletic club": "Athletic Bilbao",
    "fc bayern munchen": "Bayern Munich",
    "bayer 04 leverkusen": "Leverkusen",
    "borussia monchengladbach": "Borussia Monchengladbach",
    "vfl borussia monchengladbach": "Borussia Monchengladbach",
    "tsg 1899 hoffenheim": "Hoffenheim",
    "eintracht frankfurt": "Eintracht Frankfurt",
    "fc internazionale milano": "Inter",
    "ss lazio": "Lazio",
    "ssc napoli": "Napoli",
    "as roma": "Roma",
    "paris saint-germain fc": "Paris Saint-Germain",
    "paris saint-germain": "Paris Saint-Germain",
    "olympique lyonnais": "Lyon",
    "olympique de marseille": "Marseille",
    "as monaco fc": "Monaco",
    "as monaco": "Monaco",
    "lille osc": "Lille",
    "stade rennais fc 1901": "Rennes",
    "stade rennais fc": "Rennes",
    "racing club de lens": "Lens",
    "rc lens": "Lens",
    "ogc nice": "Nice",
    "stade brestois 29": "Brest",
    # Short forms used in older seasons' files.
    "1899 hoffenheim": "Hoffenheim",
    "bayer leverkusen": "Leverkusen",
    "brighton & hove albion": "Brighton",
    "lazio roma": "Lazio",
    "olympique marseille": "Marseille",
    "real betis": "Betis",
    "stade rennais": "Rennes",
}

DAY_RE = re.compile(r"^\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Z][a-z]{2})\s+(\d{1,2})(?:\s+(\d{4}))?\s*$")
MATCH_RE = re.compile(
    r"^\s*(?:\d{1,2}[:.]\d{2}\s+)?(?P<home>.+?)\s+\((?P<hc>[A-Z]{3})\)\s+v\s+"
    r"(?P<away>.+?)\s+\((?P<ac>[A-Z]{3})\)\s+(?P<rest>.+)$"
)
SCORE_RE = re.compile(r"(\d+)-(\d+)")
MONTHS = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}


def parse_score(rest: str) -> tuple[int, int] | None:
    """'2-1 (1-1)' -> (2,1); '1-4 pen. 0-1 a.e.t. (0-1, 0-1)' -> (0,1)."""
    rest = rest.strip()
    if "a.e.t." in rest:
        m = SCORE_RE.findall(rest.split("a.e.t.")[0])
        return (int(m[-1][0]), int(m[-1][1])) if m else None
    m = SCORE_RE.match(rest)
    return (int(m.group(1)), int(m.group(2))) if m else None


def parse_season_txt(text: str, start_year: int) -> list[dict]:
    rows, cur = [], None
    for line in text.splitlines():
        d = DAY_RE.match(line)
        if d:
            mon, day, yr = MONTHS[d.group(2)], int(d.group(3)), d.group(4)
            year = int(yr) if yr else (start_year if mon >= 7 else start_year + 1)
            cur = date(year, mon, day)
            continue
        m = MATCH_RE.match(line)
        if not m or cur is None:
            continue
        sc = parse_score(m.group("rest"))
        if sc is None:
            continue  # unplayed / postponed
        rows.append({"Date": cur, "home_raw": m.group("home").strip(), "HomeCountry": m.group("hc"),
                     "away_raw": m.group("away").strip(), "AwayCountry": m.group("ac"),
                     "FTHG": sc[0], "FTAG": sc[1]})
    return rows


def fetch(url: str) -> str | None:
    for attempt in range(3):
        r = requests.get(url, headers=UA, timeout=30)
        if r.status_code == 404:
            return None
        if r.ok:
            return r.content.decode("utf-8")
        time.sleep(2 * (attempt + 1))
    r.raise_for_status()
    return None


def build_resolver(clean: pd.DataFrame):
    by_ls: dict = {}
    for (lg, s), g in clean.groupby(["League", "Season"]):
        by_ls[(lg, int(s))] = set(g["HomeTeam"]) | set(g["AwayTeam"])

    def resolve(raw: str, country: str, season: int) -> str | None:
        lg = COUNTRY_LEAGUE[country]
        n = norm(raw)
        pool = by_ls.get((lg, season), set()) | by_ls.get((lg, _shift(season, -1)), set())
        for key in (n, re.sub(r"\s+\d{4}$", "", n)):
            for m in (TEAM_MAP, EURO_MAP):
                if key in m and (not pool or m[key] in pool):
                    return m[key]
        if pool:
            r = resolve_team(raw, pool)
            if r["team"]:
                return r["team"]
            r = resolve_team(n, pool)
            if r["team"]:
                return r["team"]
        return None

    return resolve


def _shift(season: int, k: int) -> int:
    a, b = divmod(season, 100)
    return (a + k) * 100 + (b + k)


def main() -> None:
    clean = pd.read_csv(CLEAN_FILE, low_memory=False)
    resolve = build_resolver(clean)
    last_start = int(str(clean["Season"].max())[:2]) + 2000  # e.g. 2627 -> 2026
    out, unresolved = [], set()
    for y in range(FIRST_START_YEAR, last_start + 1):
        label = f"{y}-{str(y + 1)[2:]}"
        season = int(f"{str(y)[2:]}{str(y + 1)[2:]}")
        for code, comp in COMPS.items():
            text = fetch(f"{BASE}/{label}/{code}.txt")
            if text is None:
                print(f"  {label} {comp}: not published")
                continue
            rows = parse_season_txt(text, y)
            for r in rows:
                for side, cc in (("home", "HomeCountry"), ("away", "AwayCountry")):
                    raw = r[f"{side}_raw"]
                    if r[cc] in COUNTRY_LEAGUE:
                        t = resolve(raw, r[cc], season)
                        if t is None:
                            unresolved.add(f"{raw} ({r[cc]}) {label}")
                        r[f"{side.capitalize()}Team"] = t
                        r[f"Top5{side.capitalize()}"] = 1
                    else:
                        r[f"{side.capitalize()}Team"] = f"EU:{norm(raw)} ({r[cc]})"
                        r[f"Top5{side.capitalize()}"] = 0
                r["Comp"], r["Season"] = comp, season
            out.extend(rows)
            print(f"  {label} {comp}: {len(rows)} played")
    if unresolved:
        print("UNRESOLVED top-5 clubs (add to EURO_MAP):")
        for u in sorted(unresolved):
            print("  ", u)
        sys.exit(1)
    df = pd.DataFrame(out)
    df["FTR"] = ["H" if h > a else "A" if a > h else "D" for h, a in zip(df.FTHG, df.FTAG)]
    cols = ["Date", "Comp", "Season", "HomeTeam", "AwayTeam", "HomeCountry", "AwayCountry",
            "FTHG", "FTAG", "FTR", "Top5Home", "Top5Away"]
    df = df[cols].sort_values(["Date", "Comp", "HomeTeam"]).reset_index(drop=True)
    df.to_csv(OUT_FILE, index=False)
    print(f"saved {len(df)} matches -> {OUT_FILE} "
          f"(top5-vs-top5 {int(((df.Top5Home == 1) & (df.Top5Away == 1)).sum())}, "
          f"involving top5 {int(((df.Top5Home == 1) | (df.Top5Away == 1)).sum())})")


if __name__ == "__main__":
    main()
