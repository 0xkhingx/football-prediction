"""Weekly Premier League availability snapshot from the Fantasy Premier League feed.

The feed has no history, so a feature built on it cannot be back-tested yet:
this script only starts the record. Each run appends one row per club to
data/availability_fpl.csv:

  SnapshotDate, Team, MinutesOutShare, InjShare, Out, Doubt
    MinutesOutShare  share of the squad's season minutes expected to miss the
                     next round (each player's minutes x (1 - chance of playing))
    InjShare         the same minutes over the minutes of the 11 most-used
                     players: the definition that tested as promising in
                     experiments/results_injuries_weighted.json
                     shortcut: season minutes stand in for the last-10-games
                     window; switch to per-fixture minutes once the season is
                     much longer than 10 games
    Out / Doubt      players with minutes this season at 0% / at 1-99%

Only these club-level numbers are stored. The feed's terms allow personal use
but not republishing its player database, and this repo is public.

Run: python -m src.pull_fpl
"""
from __future__ import annotations

from datetime import date
from pathlib import Path

import pandas as pd
import requests

from .config import CLEAN_FILE
from .inference import resolve_team

URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
OUTPUT = Path("data/availability_fpl.csv")
FEED_NAMES = {"Nott'm Forest": "Nottingham Forest", "Ipswich Town": "Ipswich"}  # names the resolver cannot guess


def chance(p: dict) -> float:
    """Probability the player is available next round, 0..1."""
    if p["status"] == "a":
        return 1.0
    c = p.get("chance_of_playing_next_round")
    if c is None:
        return 0.5 if p["status"] == "d" else 0.0
    return c / 100.0


def snapshot(feed: dict, clubs: list[str], today: str) -> pd.DataFrame:
    names = {}
    for t in feed["teams"]:
        r = resolve_team(FEED_NAMES.get(t["name"], t["name"]), clubs)
        assert r["team"], f"unmapped club in feed: {t['name']}"
        names[t["id"]] = r["team"]
    rows = []
    for tid, team in names.items():
        squad = [p for p in feed["elements"] if p["team"] == tid and p["status"] != "u" and p["minutes"] > 0]
        total = sum(p["minutes"] for p in squad)
        missing = sum(p["minutes"] * (1 - chance(p)) for p in squad)
        regular = sum(sorted((p["minutes"] for p in squad), reverse=True)[:11])
        rows.append({
            "SnapshotDate": today,
            "Team": team,
            "MinutesOutShare": round(missing / total, 4) if total else 0.0,
            "InjShare": round(missing / regular, 4) if regular else 0.0,
            "Out": sum(chance(p) == 0 for p in squad),
            "Doubt": sum(0 < chance(p) < 1 for p in squad),
        })
    return pd.DataFrame(rows)


def main() -> None:
    feed = requests.get(URL, timeout=60, headers={"User-Agent": "Mozilla/5.0 (football-prediction research)"}).json()
    clean = pd.read_csv(CLEAN_FILE, usecols=["Season", "League", "HomeTeam"])
    clubs = sorted(clean[(clean["Season"] == clean["Season"].max()) & (clean["League"] == "E0")]["HomeTeam"].unique())
    today = date.today().isoformat()
    snap = snapshot(feed, clubs, today)
    assert len(snap) == 20 and snap["Team"].is_unique, "expected 20 distinct clubs"
    assert snap["MinutesOutShare"].between(0, 1).all()
    if OUTPUT.exists():
        old = pd.read_csv(OUTPUT)
        snap = pd.concat([old[old["SnapshotDate"] != today], snap], ignore_index=True)  # re-runs replace today
    snap.to_csv(OUTPUT, index=False)
    print(snap[snap["SnapshotDate"] == today].sort_values("MinutesOutShare", ascending=False).head(6).to_string(index=False))
    print(f"wrote {OUTPUT} ({len(snap)} rows)")


if __name__ == "__main__":
    main()
