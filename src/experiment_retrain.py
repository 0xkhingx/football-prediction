"""Should the training window roll forward mid-season? (same ship rule)

Prod fits on seasons <= S-2 and tunes (early stopping, blend weight,
temperature) on S-1, where S is the live season. Re-running training during
S therefore rebuilds the same model. Two ways to actually use newer data,
each judged on the REST of season S after the first EARLY_SHARE of its matches:

  current  fit <= S-2,                 tune on S-1            (what prod does)
  roll     fit <= S-1,                 tune on early S        (move both forward)
  add      fit <= S-2 plus early S,    tune on S-1            (only add this season)

Walk-forward over S = 2021..2526, served path (blend + temperature).

Writes experiments/results_retrain.json. Run: python -m src.experiment_retrain
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .experiment_elo import FOLDS, SEED, fit_fold, gate, heads
from .metrics import log_loss

RESULTS_FILE = Path("experiments/results_retrain.json")
EARLY_SHARE = 0.375  # where the live season stands today (657 of about 1,752 matches)


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].sort_values("Date").reset_index(drop=True)
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)
    cols = list(FEATURE_COLS_NO_ODDS)

    probs = {p: {} for p in ("current", "roll", "add")}
    ys = {}
    for s in FOLDS:
        prior = sorted(x for x in df["Season"].unique() if x < s)
        season = df[df.Season == s]
        cut = season["Date"].quantile(EARLY_SHARE)
        early, late = season[season.Date <= cut], season[season.Date > cut]
        older, last = df[df.Season.isin(prior[:-1])], df[df.Season == prior[-1]]
        assert early["Date"].max() < late["Date"].min(), "tuning data must precede the test window"
        plans = {"current": (older, last), "roll": (pd.concat([older, last]), early), "add": (pd.concat([older, early]), last)}
        ys[s] = late["target"].values
        for name, (fi, va) in plans.items():
            probs[name][s] = heads(fit_fold(fi, va, late, cols, params), va["target"].values)["blend_temp"][0]
        print(f"  {s} late n={len(late)}: " + "  ".join(f"{n}={log_loss(ys[s], probs[n][s]):.4f}" for n in probs), flush=True)

    verdicts = {name: gate(probs["current"], probs[name], ys, rng) for name in ("roll", "add")}
    for name, v in verdicts.items():
        print(f"{name:<5} gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({"rule": "SHIP iff served-path gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
                   "folds": FOLDS, "early_share": EARLY_SHARE, "judged_on": "matches after the early share of each season",
                   "verdicts": verdicts}, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
