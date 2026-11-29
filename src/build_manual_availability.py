"""Turn a hand-researched injury list into club-level numbers (La Liga, Serie A, Bundesliga, Ligue 1).

There is no free feed for these leagues, so the list is researched by hand each
week and saved as JSON:
  {"as_of": "YYYY-MM-DD", "leagues": {"SP1": {"<Club>": {"players": [{"name": ..., "status": "out"|"doubt"}]}}}}

Each listed player is weighted by his LAST season's league minutes at the club
(frozen transfermarkt-datasets snapshot), over the minutes of the club's 11
most-used players. That is a degraded version of the tested feature (which used
the last 10 games): summer signings and promoted clubs have no minutes here.
Record only for now; nothing in the served model reads this file.

Appends to data/availability_manual.csv:
  SnapshotDate, League, Team, InjShare, Out, Doubt, Listed, Matched
  (InjShare empty when the club was not in the top division last season)

Run: python -m src.build_manual_availability <path-to-json>
"""
from __future__ import annotations

import json
import sys
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

from .config import CLEAN_FILE
from .experiment_injuries_weighted import key
from .experiment_lineups import COMPS, TM_DIR

OUTPUT = Path("data/availability_manual.csv")
LAST_SEASON_TM, LAST_SEASON = 2025, 2526
DOUBT_WEIGHT = 0.5


def last_season_minutes() -> dict:
    """our club name -> {player_id: (minutes, name key)} for last season's league games."""
    games = pd.read_csv(TM_DIR / "games.csv.gz", usecols=["game_id", "competition_id", "season", "date",
                                                           "home_club_id", "home_club_name"])
    games = games[games.competition_id.isin(COMPS) & (games.season == LAST_SEASON_TM)]
    games["date"] = pd.to_datetime(games["date"])
    ap = pd.read_csv(TM_DIR / "appearances.csv.gz", usecols=["game_id", "player_id", "player_club_id", "player_name", "minutes_played"])
    ap = ap[ap.game_id.isin(set(games.game_id))]
    clean = pd.read_csv(CLEAN_FILE, usecols=["Season", "League", "Date", "HomeTeam"])
    clean = clean[clean.Season == LAST_SEASON]
    clean["Date"] = pd.to_datetime(clean["Date"])
    day = np.timedelta64(1, "D")
    out = {}
    for comp, lg in COMPS.items():
        g = games[games.competition_id == comp]
        ours = {t: set(x["Date"].to_numpy()) for t, x in clean[clean.League == lg].groupby("HomeTeam")}
        theirs = {(cid, n): x["date"].to_numpy() for (cid, n), x in g.groupby(["home_club_id", "home_club_name"])}
        A, T = list(theirs), list(ours)
        overlap = np.array([[np.mean([(d in ours[t]) or (d - day in ours[t]) or (d + day in ours[t]) for d in theirs[a]])
                             for t in T] for a in A])
        name = np.array([[SequenceMatcher(None, a[1].casefold(), t.casefold()).ratio() for t in T] for a in A])
        for i, j in zip(*linear_sum_assignment(-(overlap + name))):
            if overlap[i, j] >= 0.8:
                club = ap[ap.player_club_id == A[i][0]].groupby("player_id").agg(m=("minutes_played", "sum"), n=("player_name", "first"))
                out[T[j]] = {pid: (int(r.m), key(r.n)) for pid, r in club.iterrows() if r.m > 0}
    return out


def match(name: str, squad: dict):
    """Player id for a researched name: same surname, initial agreeing when both have one; unique or nothing."""
    k = key(name)
    cands = [p for p, (_, pk) in squad.items() if pk[1] == k[1] and (not k[0] or not pk[0] or pk[0] == k[0])]
    if not cands:  # sources often give only a surname, or a longer name than the dataset's
        cands = [p for p, (_, pk) in squad.items() if pk[1].split()[-1:] == k[1].split()[-1:]]
    return cands[0] if len(cands) == 1 else None


def main(path: str) -> None:
    research = json.load(open(path, encoding="utf-8"))
    squads = last_season_minutes()
    rows = []
    for lg, clubs in research["leagues"].items():
        for club, info in clubs.items():
            players = info.get("players", [])
            squad = squads.get(club)
            share, matched = np.nan, 0
            if squad:
                regular = sum(sorted((m for m, _ in squad.values()), reverse=True)[:11])
                missing = 0.0
                for p in players:
                    pid = match(p["name"], squad)
                    if pid is not None:
                        matched += 1
                        missing += squad[pid][0] * (1.0 if p["status"] == "out" else DOUBT_WEIGHT)
                share = round(min(missing / regular, 1.0), 4)
            rows.append({"SnapshotDate": research["as_of"], "League": lg, "Team": club, "InjShare": share,
                         "Out": sum(p["status"] == "out" for p in players), "Doubt": sum(p["status"] == "doubt" for p in players),
                         "Listed": len(players), "Matched": matched})
    snap = pd.DataFrame(rows)
    assert snap["InjShare"].dropna().between(0, 1).all()
    print(f"clubs {len(snap)}, with last-season minutes {snap['InjShare'].notna().sum()}, "
          f"players listed {snap['Listed'].sum()}, matched to minutes {snap['Matched'].sum()}")
    print(snap.sort_values("InjShare", ascending=False).head(8).to_string(index=False))
    if OUTPUT.exists():
        old = pd.read_csv(OUTPUT)
        snap = pd.concat([old[old["SnapshotDate"] != research["as_of"]], snap], ignore_index=True)
    snap.to_csv(OUTPUT, index=False)
    print(f"wrote {OUTPUT} ({len(snap)} rows)")


if __name__ == "__main__":
    main(sys.argv[1])
