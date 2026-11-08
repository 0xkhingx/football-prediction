"""Do UCL/UEL results improve domestic predictions? (same ship rule)

Candidate = prod Elo + European results as rating-only updates
(src/elo_variants.py `extra`, data/european_matches.csv from
src/pull_european.py). Feature columns are unchanged (still 23).

Stage 1 — tune euro_k (K multiplier) and foreign (entry rating of non-top-5
  clubs) on seasons <= 1920 only, same Elo-only proxy as experiment_elo.
Stage 2 — walk-forward gate over 2021..2526, judged on BOTH the xgb-only
  probabilities and the served path (blend + temperature, fit per fold on
  val). SHIP needs the served-path verdict, since that is what prod serves.

Writes experiments/results_europe.json. Run: python -m src.experiment_europe
"""
from __future__ import annotations

import itertools
import json
from pathlib import Path

import numpy as np
import pandas as pd

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .elo_variants import ELO_COLS, PROD, EloConfig, compute_elo
from .experiment_elo import FOLDS, SEED, fit_fold, gate, heads, proxy_ll
from .metrics import log_loss

EURO_FILE = Path("data/european_matches.csv")
RESULTS_FILE = Path("experiments/results_europe.json")
GRID = {"euro_k": [0.5, 1.0, 1.5, 2.0], "foreign": [1350, 1400, 1450, 1500]}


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

    print("stage 1: tuning European knobs on seasons <= 1920", flush=True)
    prod_proxy = proxy_ll(df, compute_elo(df, PROD))
    rows = []
    for ek, fo in itertools.product(*GRID.values()):
        cfg = EloConfig(euro_k=ek, foreign=fo)
        rows.append({"cfg": cfg.label(), "euro_k": ek, "foreign": fo,
                     "proxy_ll": proxy_ll(df, compute_elo(df, cfg, eu))})
    rows.sort(key=lambda r: r["proxy_ll"])
    best = EloConfig(euro_k=rows[0]["euro_k"], foreign=rows[0]["foreign"])
    print(f"  prod proxy={prod_proxy:.5f}  best {best.label()} proxy={rows[0]['proxy_ll']:.5f}", flush=True)

    frames = {"baseline": compute_elo(df, PROD), "europe": compute_elo(df, best, eu)}
    cols = list(FEATURE_COLS_NO_ODDS)

    print("stage 2: walk-forward", flush=True)
    probs = {name: {"xgb": {}, "served": {}} for name in frames}
    served_params = {name: {} for name in frames}
    ys = {}
    for s in FOLDS:
        seasons = sorted(x for x in df["Season"].unique() if x < s)
        ys[s] = df.loc[df.Season == s, "target"].values
        for name, elo in frames.items():
            d = df.copy()
            d[ELO_COLS] = elo[ELO_COLS]
            fi, va, te = d[d.Season.isin(seasons[:-1])], d[d.Season == seasons[-1]], d[d.Season == s]
            f = fit_fold(fi, va, te, cols, params)
            h = heads(f, va["target"].values)
            probs[name]["xgb"][s] = h["xgb"][0]
            probs[name]["served"][s] = h["blend_temp"][0]
            served_params[name][str(s)] = h["blend_temp"][1]
            print(f"  fold {s} {name:<9} xgb={log_loss(ys[s], h['xgb'][0]):.4f} "
                  f"served={log_loss(ys[s], h['blend_temp'][0]):.4f}", flush=True)

    verdicts = {path: gate(probs["baseline"][path], probs["europe"][path], ys, rng)
                for path in ("xgb", "served")}
    for path, v in verdicts.items():
        print(f"europe [{path:<6}] gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "rule": "SHIP iff served-path gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
            "folds": FOLDS,
            "euro_matches": int(len(eu)),
            "euro_coverage": eu.groupby(["Season", "Comp"]).size().unstack().fillna(0).astype(int).to_dict(),
            "stage1": {"tuned_on": "seasons<=1920", "prod_proxy_ll": prod_proxy,
                       "best": best.label(), "best_proxy_ll": rows[0]["proxy_ll"], "grid": rows},
            "stage2": verdicts,
            "served_params": served_params,
            "verdict": verdicts["served"]["verdict"],
        }, f, indent=2, default=str)
    print(f"saved {RESULTS_FILE}")


if __name__ == "__main__":
    main()
