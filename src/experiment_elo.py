"""Elo-tuning + ensembling experiment (same gate as src/experiment_batch.py).

Stage 1 — TUNE Elo knobs on seasons BEFORE every evaluation fold (<= 1920):
  proxy = multinomial LR on [EloDiff, EloDiffMargin], fit 1617..(s-1), score s,
  averaged over s in {1819, 1920}. 1516 is warm-up only. No fold test season
  (2021..2526) is touched, so stage-2 verdicts are not selection-biased.

Stage 2 — GATE in the walk-forward harness (fixed tuned XGB, same folds, same
  SHIP rule: gain positive in ALL folds AND paired-bootstrap 95% CI > 0).
  Candidates replace the 6 Elo columns: tuned config + one-knob ablations.

Stage 3 — post-hoc heads on top of the stage-2 feature set (best of baseline /
  shipped Elo): LR blend (w on val), temperature scaling (T on val), both.
  Fit on each fold's val season only; scored on its test season.

Writes experiments/results_elo.json. Run: python -m src.experiment_elo
"""
from __future__ import annotations

import itertools
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb
from scipy.optimize import minimize_scalar
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .elo_variants import ELO_COLS, PROD, EloConfig, compute_elo
from .metrics import log_loss

RESULTS_FILE = Path("experiments/results_elo.json")
FOLDS = [2021, 2122, 2223, 2324, 2425, 2526]
TUNE_SCORE_SEASONS = [1819, 1920]
N_BOOT = 1000
SEED = 42

GRID = {
    "k": [15, 20, 25, 30, 40],
    "hfa": [0, 25, 50, 75, 100],
    "carry": [0, 0.2, 0.33, 0.5],
    "promo": [None, 0, 50, 100],
}


# ---------------------------------------------------------------- stage 1
def proxy_ll(df: pd.DataFrame, elo: pd.DataFrame) -> float:
    X = elo[["EloDiff", "EloDiffMargin"]].to_numpy()
    y = df["target"].to_numpy()
    s = df["Season"].to_numpy()
    lls = []
    for score in TUNE_SCORE_SEASONS:
        fit = (s >= 1617) & (s < score)
        te = s == score
        sc = StandardScaler().fit(X[fit])
        lr = LogisticRegression(max_iter=2000).fit(sc.transform(X[fit]), y[fit])
        lls.append(log_loss(y[te], lr.predict_proba(sc.transform(X[te]))))
    return float(np.mean(lls))


def tune(df: pd.DataFrame) -> tuple[EloConfig, list[dict]]:
    rows = []
    t = time.time()
    combos = list(itertools.product(*GRID.values()))
    for n, (k, hfa, carry, promo) in enumerate(combos, 1):
        cfg = EloConfig(k=k, hfa=hfa, carry=carry, promo=promo)
        rows.append({"cfg": cfg.label(), "k": k, "hfa": hfa, "carry": carry, "promo": promo,
                     "proxy_ll": proxy_ll(df, compute_elo(df, cfg))})
        if n % 50 == 0:
            print(f"  tuned {n}/{len(combos)} ({time.time() - t:.0f}s)", flush=True)
    rows.sort(key=lambda r: r["proxy_ll"])
    b = rows[0]
    return EloConfig(k=b["k"], hfa=b["hfa"], carry=b["carry"], promo=b["promo"]), rows


# ---------------------------------------------------------------- stage 2/3
def fit_fold(fi, va, te, cols, params):
    imp = SimpleImputer(strategy="median")
    Xf, Xv, Xt = (imp.fit_transform(fi[cols].values), imp.transform(va[cols].values),
                  imp.transform(te[cols].values))
    yf, yv = fi["target"].values, va["target"].values
    m = xgb.XGBClassifier(objective="multi:softprob", num_class=3, eval_metric="mlogloss",
                          random_state=42, early_stopping_rounds=50, verbosity=0, **params)
    m.fit(Xf, yf, eval_set=[(Xv, yv)], verbose=False)
    sc = StandardScaler().fit(Xf)
    lr = LogisticRegression(max_iter=5000, random_state=42).fit(sc.transform(Xf), yf)
    return {"xgb_val": m.predict_proba(Xv), "xgb_test": m.predict_proba(Xt),
            "lr_val": lr.predict_proba(sc.transform(Xv)), "lr_test": lr.predict_proba(sc.transform(Xt))}


def temp_scale(p, T):
    z = np.log(np.clip(p, 1e-15, 1)) / T
    z -= z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def heads(f, yv):
    """Return {head_name: (test_probs, fitted_params)} — params fit on val only."""
    out = {"xgb": (f["xgb_test"], {})}
    ws = np.round(np.arange(0, 1.0001, 0.05), 2)
    w = float(ws[np.argmin([log_loss(yv, w_ * f["xgb_val"] + (1 - w_) * f["lr_val"]) for w_ in ws])])
    bv = w * f["xgb_val"] + (1 - w) * f["lr_val"]
    bt = w * f["xgb_test"] + (1 - w) * f["lr_test"]
    out["blend"] = (bt, {"w": w})
    T = float(minimize_scalar(lambda T: log_loss(yv, temp_scale(f["xgb_val"], T)),
                              bounds=(0.5, 2.0), method="bounded").x)
    out["temp"] = (temp_scale(f["xgb_test"], T), {"T": T})
    Tb = float(minimize_scalar(lambda T: log_loss(yv, temp_scale(bv, T)),
                               bounds=(0.5, 2.0), method="bounded").x)
    out["blend_temp"] = (temp_scale(bt, Tb), {"w": w, "T": Tb})
    return out


def gate(base: dict, cand: dict, ys: dict, rng) -> dict:
    """SHIP iff candidate beats base in ALL folds AND pooled bootstrap CI > 0."""
    fold_b = {s: log_loss(ys[s], base[s]) for s in FOLDS}
    fold_c = {s: log_loss(ys[s], cand[s]) for s in FOLDS}
    y = np.concatenate([ys[s] for s in FOLDS])
    pb = np.concatenate([base[s] for s in FOLDS])
    pc = np.concatenate([cand[s] for s in FOLDS])
    idx = np.arange(len(y))
    deltas = np.log(np.clip(pc[idx, y], 1e-15, 1)) - np.log(np.clip(pb[idx, y], 1e-15, 1))
    boots = np.array([deltas[rng.integers(0, len(deltas), len(deltas))].mean() for _ in range(N_BOOT)])
    lo, hi = float(np.quantile(boots, 0.025)), float(np.quantile(boots, 0.975))
    pos = sum(fold_b[s] > fold_c[s] for s in FOLDS)
    return {
        "verdict": "SHIP" if pos == len(FOLDS) and lo > 0 else "REJECT",
        "mean_gain": float(deltas.mean()),
        "ci95": [lo, hi],
        "folds_positive": f"{pos}/{len(FOLDS)}",
        "fold_ll": {str(s): fold_c[s] for s in FOLDS},
        "base_fold_ll": {str(s): fold_b[s] for s in FOLDS},
    }


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].copy()
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)

    print("stage 1: tuning Elo on seasons <= 1920", flush=True)
    best, grid_rows = tune(df)
    prod_proxy = next(r["proxy_ll"] for r in grid_rows if r["cfg"] == PROD.label())
    print(f"  prod {PROD.label()} proxy={prod_proxy:.5f}  best {best.label()} proxy={grid_rows[0]['proxy_ll']:.5f}")

    configs = {"baseline": PROD, "elo_tuned": best}
    for knob in ("k", "hfa", "carry", "promo"):
        if getattr(best, knob) != getattr(PROD, knob):
            configs[f"only_{knob}"] = EloConfig(**{**PROD.__dict__, knob: getattr(best, knob)})

    elo_frames = {name: compute_elo(df, cfg) for name, cfg in configs.items()}
    cols = list(FEATURE_COLS_NO_ODDS)

    print("stage 2: walk-forward", flush=True)
    fits: dict = {name: {} for name in configs}
    ys: dict = {}
    for s in FOLDS:
        seasons = sorted(x for x in df["Season"].unique() if x < s)
        ys[s] = df.loc[df.Season == s, "target"].values
        for name in configs:
            d = df.copy()
            d[ELO_COLS] = elo_frames[name][ELO_COLS]
            fi = d[d.Season.isin(seasons[:-1])]
            va = d[d.Season == seasons[-1]]
            te = d[d.Season == s]
            fits[name][s] = (fit_fold(fi, va, te, cols, params), va["target"].values)
            print(f"  fold {s} {name:<12} xgb LL={log_loss(ys[s], fits[name][s][0]['xgb_test']):.4f}", flush=True)

    xgb_test = {name: {s: fits[name][s][0]["xgb_test"] for s in FOLDS} for name in configs}
    stage2 = {name: gate(xgb_test["baseline"], xgb_test[name], ys, rng)
              for name in configs if name != "baseline"}
    for name, v in stage2.items():
        print(f"{name:<12} gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    feat_set = "elo_tuned" if stage2["elo_tuned"]["verdict"] == "SHIP" else "baseline"
    print(f"stage 3: heads on '{feat_set}' features", flush=True)
    head_probs: dict = {}
    head_params: dict = {}
    for s in FOLDS:
        f, yv = fits[feat_set][s]
        for h, (p, prm) in heads(f, yv).items():
            head_probs.setdefault(h, {})[s] = p
            head_params.setdefault(h, {})[str(s)] = prm
    stage3 = {}
    for h in ("blend", "temp", "blend_temp"):
        stage3[h] = gate(head_probs["xgb"], head_probs[h], ys, rng)
        stage3[h]["fitted_per_fold"] = head_params[h]
        v = stage3[h]
        print(f"{h:<12} gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)
    # Cumulative view vs the CURRENT prod path (prod Elo, xgb only).
    best_head = min(stage3, key=lambda h: -stage3[h]["mean_gain"])
    cumulative = gate(xgb_test["baseline"], head_probs[best_head], ys, rng)
    print(f"cumulative ({feat_set}+{best_head} vs prod): gain={cumulative['mean_gain']:+.5f} "
          f"folds+={cumulative['folds_positive']} -> {cumulative['verdict']}")

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "rule": "SHIP iff gain positive in ALL folds AND pooled paired-bootstrap 95% CI excludes zero",
            "folds": FOLDS,
            "stage1": {"tuned_on": "seasons<=1920 (proxy LR on EloDiff+EloDiffMargin; score 1819,1920)",
                       "prod": PROD.label(), "prod_proxy_ll": prod_proxy,
                       "best": best.label(), "best_proxy_ll": grid_rows[0]["proxy_ll"],
                       "top10": [{k: v for k, v in r.items()} for r in grid_rows[:10]]},
            "stage2": stage2,
            "stage3_feature_set": feat_set,
            "stage3": stage3,
            "cumulative_vs_prod": {"candidate": f"{feat_set}+{best_head}", **cumulative},
        }, f, indent=2, default=str)
    print(f"saved {RESULTS_FILE}")


if __name__ == "__main__":
    main()
