"""Does a rating-momentum signal fix slow reaction to a bad run? (same ship rule)

Motivation: prod Elo (k=20) kept rating a club on last season's finish through
a poor start. Raising k was already rejected (experiments/results_elo.json:
grid k=15..40, best stayed k=20), so this does not retune k. Instead the
candidate ADDS three columns: a fast Elo (k=40, fixed up front, not tuned, so
there is no selection bias) minus the prod Elo, for home, away and the diff.
Positive = a club playing above its long-run rating; negative = below.

Walk-forward gate over 2021..2526 on BOTH xgb-only and the served path
(blend + temperature fit per fold on val). SHIP needs the served-path verdict.

Writes experiments/results_momentum.json. Run: python -m src.experiment_momentum
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .elo_variants import PROD, EloConfig, compute_elo
from .experiment_elo import FOLDS, SEED, fit_fold, gate, heads
from .metrics import log_loss

RESULTS_FILE = Path("experiments/results_momentum.json")
FAST_K = 40.0
MOMENTUM_COLS = ["EloMomentumHome", "EloMomentumAway", "EloMomentumDiff"]


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].copy()
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)

    slow, fast = compute_elo(df, PROD), compute_elo(df, EloConfig(k=FAST_K))
    df["EloMomentumHome"] = (fast["EloHome"] - slow["EloHome"]).to_numpy()
    df["EloMomentumAway"] = (fast["EloAway"] - slow["EloAway"]).to_numpy()
    df["EloMomentumDiff"] = df["EloMomentumHome"] - df["EloMomentumAway"]

    sets = {"baseline": list(FEATURE_COLS_NO_ODDS), "momentum": list(FEATURE_COLS_NO_ODDS) + MOMENTUM_COLS}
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

    verdicts = {path: gate(probs["baseline"][path], probs["momentum"][path], ys, rng) for path in ("xgb", "served")}
    for path, v in verdicts.items():
        print(f"momentum [{path:<6}] gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "rule": "SHIP iff served-path gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
            "folds": FOLDS,
            "fast_k": FAST_K,
            "columns": MOMENTUM_COLS,
            "stage2": verdicts,
            "verdict": verdicts["served"]["verdict"],
        }, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
