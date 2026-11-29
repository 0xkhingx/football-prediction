"""Do European midweek games matter for the weekend? (same ship rule)

Prod rest days count league matches only, so a club that played in Europe on
Wednesday looks as rested as one that did not. Candidate ADDS four columns from
data/european_matches.csv (UCL every season; UEL 2021..2425 only):
  EuRestHome/Away     days since the last match in ANY competition
  EuMidweekHome/Away  1 if the club played in Europe in the previous 4 days

Walk-forward gate over 2021..2526 on BOTH xgb-only and the served path.
SHIP needs the served-path verdict.

Writes experiments/results_eurorest.json. Run: python -m src.experiment_eurorest
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .experiment_elo import FOLDS, SEED, fit_fold, gate, heads
from .metrics import log_loss

EURO_FILE = Path("data/european_matches.csv")
RESULTS_FILE = Path("experiments/results_eurorest.json")
EURO_COLS = ["EuRestHome", "EuRestAway", "EuMidweekHome", "EuMidweekAway"]
MIDWEEK_DAYS = 4


def days_since_europe(dates: pd.Series, teams: pd.Series, euro: pd.DataFrame) -> np.ndarray:
    """Days from each league match back to that team's previous European match (NaN if none)."""
    played = pd.concat([euro[["Date", "HomeTeam"]].rename(columns={"HomeTeam": "T"}),
                        euro[["Date", "AwayTeam"]].rename(columns={"AwayTeam": "T"})])
    by_team = {t: np.sort(g["Date"].to_numpy()) for t, g in played.groupby("T")}
    out = np.full(len(dates), np.nan)
    for i, (d, t) in enumerate(zip(dates.to_numpy(), teams.to_numpy())):
        arr = by_team.get(t)
        if arr is None:
            continue
        j = np.searchsorted(arr, d, side="left") - 1  # strictly before kick-off day
        if j >= 0:
            out[i] = (d - arr[j]) / np.timedelta64(1, "D")
    return out


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].copy()
    df["target"] = df["FTR"].map(TARGET_MAP)
    eu = pd.read_csv(EURO_FILE)
    eu["Date"] = pd.to_datetime(eu["Date"])
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)

    for side in ("Home", "Away"):
        since = days_since_europe(df["Date"], df[f"{side}Team"], eu)
        df[f"EuRest{side}"] = np.fmin(df[f"{side}Rest"].to_numpy(dtype=float), since)
        df[f"EuMidweek{side}"] = (since <= MIDWEEK_DAYS).astype(float)
    # self-check: adding European games can only shorten rest, and the flag implies short rest
    assert (df["EuRestHome"].dropna() <= df.loc[df["EuRestHome"].notna(), "HomeRest"].fillna(np.inf)).all()
    assert (df.loc[df["EuMidweekHome"] == 1, "EuRestHome"] <= MIDWEEK_DAYS).all()
    print(f"midweek-Europe share of league matches: home {df['EuMidweekHome'].mean():.3f} "
          f"away {df['EuMidweekAway'].mean():.3f}", flush=True)

    sets = {"baseline": list(FEATURE_COLS_NO_ODDS), "eurorest": list(FEATURE_COLS_NO_ODDS) + EURO_COLS}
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

    verdicts = {path: gate(probs["baseline"][path], probs["eurorest"][path], ys, rng) for path in ("xgb", "served")}
    for path, v in verdicts.items():
        print(f"eurorest [{path:<6}] gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "rule": "SHIP iff served-path gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
            "folds": FOLDS,
            "columns": EURO_COLS,
            "midweek_days": MIDWEEK_DAYS,
            "euro_coverage_note": "UCL all seasons; UEL 2021..2425 only",
            "stage2": verdicts,
            "verdict": verdicts["served"]["verdict"],
        }, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
