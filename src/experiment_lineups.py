"""Is knowing the starting XI worth anything? (same ship rule, all six folds)

Data: the public-domain transfermarkt-datasets snapshot (games, game_lineups,
appearances), downloaded by hand to data/raw/transfermarkt/. Frozen at July
2026, so this is a back-test only.

Candidate ADDS three columns:
  XIHome / XIAway  share of the club's "regular" minutes that is in today's
                   starting XI = minutes the eleven starters played over the
                   club's previous 10 league games / minutes of the 11
                   most-used players over those games. 1.0 = usual side,
                   lower = regulars missing (injury, suspension, rotation).
  XIDiff           XIHome - XIAway

Honest scope: a starting XI is announced about an hour before kick-off, so
this measures the value of CONFIRMED lineups (an upper bound on what injury
lists or predicted lineups could give). Minutes use previous games only.

Writes experiments/results_lineups.json. Run: python -m src.experiment_lineups
"""
from __future__ import annotations

import json
from collections import Counter, deque
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .experiment_elo import FOLDS, SEED, fit_fold, gate, heads
from .metrics import log_loss

TM_DIR = Path("data/raw/transfermarkt")
RESULTS_FILE = Path("experiments/results_lineups.json")
COMPS = {"GB1": "E0", "ES1": "SP1", "IT1": "I1", "L1": "D1", "FR1": "F1"}
XI_COLS = ["XIHome", "XIAway", "XIDiff"]
WINDOW, MIN_GAMES = 10, 3
DAY = np.timedelta64(1, "D")
# (game_id, club_id) -> minutes per player over the club's previous games; filled by xi_strength()
WINDOWS: dict = {}


def xi_strength() -> pd.DataFrame:
    """One row per (game, club): share of the club's regular minutes in the starting XI."""
    games = pd.read_csv(TM_DIR / "games.csv.gz", usecols=["game_id", "competition_id", "season", "date",
                                                           "home_club_id", "away_club_id", "home_club_name"])
    games = games[games.competition_id.isin(COMPS)].copy()
    games["date"] = pd.to_datetime(games["date"])
    ids = set(games.game_id)
    lu = pd.read_csv(TM_DIR / "game_lineups.csv.gz", usecols=["game_id", "player_id", "club_id", "type"])
    lu = lu[(lu.type == "starting_lineup") & lu.game_id.isin(ids)]
    starters = lu.groupby(["game_id", "club_id"])["player_id"].agg(list).to_dict()
    ap = pd.read_csv(TM_DIR / "appearances.csv.gz", usecols=["game_id", "player_id", "player_club_id", "minutes_played"])
    ap = ap[ap.game_id.isin(ids)]
    minutes = {k: dict(zip(g.player_id, g.minutes_played)) for k, g in ap.groupby(["game_id", "player_club_id"])}

    long = pd.concat([games[["game_id", "date", "home_club_id"]].rename(columns={"home_club_id": "club_id"}),
                      games[["game_id", "date", "away_club_id"]].rename(columns={"away_club_id": "club_id"})])
    rows = []
    for club, g in long.sort_values("date").groupby("club_id"):
        recent: deque = deque(maxlen=WINDOW)
        for game_id in g["game_id"]:
            xi = starters.get((game_id, club))
            strength = np.nan
            if xi and len(xi) == 11 and len(recent) >= MIN_GAMES:
                total = Counter()
                for m in recent:
                    total.update(m)
                regular = sum(v for _, v in total.most_common(11))
                WINDOWS[(game_id, club)] = total
                if regular:
                    strength = sum(total.get(p, 0) for p in xi) / regular
            rows.append((game_id, club, strength))
            played = minutes.get((game_id, club))
            if played:  # only games we have minutes for extend the history
                recent.append(played)
    out = pd.DataFrame(rows, columns=["game_id", "club_id", "strength"])
    return games.merge(out.rename(columns={"club_id": "home_club_id", "strength": "XIHome"}), on=["game_id", "home_club_id"]) \
                .merge(out.rename(columns={"club_id": "away_club_id", "strength": "XIAway"}), on=["game_id", "away_club_id"])


def attach(df: pd.DataFrame, tm: pd.DataFrame) -> pd.DataFrame:
    """Join on (home club, date). Club names differ, so map them one-to-one per league-season
    on home-date overlap plus name similarity."""
    tm = tm.assign(League=tm.competition_id.map(COMPS),
                   Season=((tm.season % 100) * 100 + (tm.season + 1) % 100).astype(int))
    df["XIHome"], df["XIAway"] = np.nan, np.nan
    df["tm_game"], df["tm_home"], df["tm_away"] = -1, -1, -1
    for (lg, se), g in tm.groupby(["League", "Season"]):
        m = df[(df.League == lg) & (df.Season == se)]
        if m.empty:
            continue
        ours = {t: set(x["Date"].to_numpy()) for t, x in m.groupby("HomeTeam")}
        theirs = {n: x["date"].to_numpy() for n, x in g.groupby("home_club_name")}
        A, T = list(theirs), list(ours)
        overlap = np.array([[np.mean([(d in ours[t]) or (d - DAY in ours[t]) or (d + DAY in ours[t]) for d in theirs[a]])
                             for t in T] for a in A])
        name = np.array([[SequenceMatcher(None, a.casefold(), t.casefold()).ratio() for t in T] for a in A])
        r, c = linear_sum_assignment(-(overlap + name))
        club = {A[i]: T[j] for i, j in zip(r, c) if overlap[i, j] >= 0.8}
        index = {}
        for i, d, h in zip(m.index, m["Date"].to_numpy(), m["HomeTeam"]):
            for off in (0, -1, 1):
                index.setdefault((h, d + off * DAY), i)
        for d, n, xh, xa, gid, hc, ac in zip(g["date"].to_numpy(), g["home_club_name"], g["XIHome"], g["XIAway"],
                                             g["game_id"], g["home_club_id"], g["away_club_id"]):
            i = index.get((club.get(n), d))
            if i is not None:
                df.at[i, "XIHome"], df.at[i, "XIAway"] = xh, xa
                df.at[i, "tm_game"], df.at[i, "tm_home"], df.at[i, "tm_away"] = gid, hc, ac
    df["XIDiff"] = df["XIHome"] - df["XIAway"]
    return df


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].reset_index(drop=True)
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)

    df = attach(df, xi_strength())
    cov = df[df.Season <= FOLDS[-1]].groupby("Season")["XIDiff"].apply(lambda s: s.notna().mean()).round(3)
    print("coverage by season:", cov.to_dict(), flush=True)
    assert df["XIHome"].dropna().between(0, 1.0001).all(), "strength must be a share"
    print(f"mean XI strength {df['XIHome'].mean():.3f}, 10th pct {df['XIHome'].quantile(0.1):.3f}", flush=True)

    sets = {"baseline": list(FEATURE_COLS_NO_ODDS), "lineups": list(FEATURE_COLS_NO_ODDS) + XI_COLS}
    probs = {name: {"xgb": {}, "served": {}} for name in sets}
    ys = {}
    for s in FOLDS:
        seasons = sorted(x for x in df["Season"].unique() if x < s)
        fi, va, te = df[df.Season.isin(seasons[:-1])], df[df.Season == seasons[-1]], df[df.Season == s]
        ys[s] = te["target"].values
        for name, cols in sets.items():
            h = heads(fit_fold(fi, va, te, cols, params), va["target"].values)
            probs[name]["xgb"][s] = h["xgb"][0]
            probs[name]["served"][s] = h["blend_temp"][0]
            print(f"  fold {s} {name:<9} xgb={log_loss(ys[s], h['xgb'][0]):.4f} "
                  f"served={log_loss(ys[s], h['blend_temp'][0]):.4f}", flush=True)

    verdicts = {path: gate(probs["baseline"][path], probs["lineups"][path], ys, rng) for path in ("xgb", "served")}
    for path, v in verdicts.items():
        print(f"lineups [{path:<6}] gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "rule": "SHIP iff served-path gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
            "scope": "confirmed starting XIs (known ~1h before kick-off); upper bound for injury lists / predicted lineups",
            "folds": FOLDS,
            "columns": XI_COLS,
            "window_games": WINDOW,
            "coverage_by_season": {str(k): float(v) for k, v in cov.items()},
            "stage2": verdicts,
            "verdict": verdicts["served"]["verdict"],
        }, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
