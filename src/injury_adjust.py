"""Provisional injury adjustment on top of the served probabilities.

Evidence is three seasons of injury lists (experiments/results_injuries_weighted.json),
not the six-season ship rule, so this is deliberately small and conservative:

  one number c, no intercept:
      z_H += c * (inj_away - inj_home)
      z_A += c * (inj_home - inj_away)        (draw is the reference)
  With nobody injured, or both sides equally hit, the probabilities are untouched.

A four-weight version (separate home/away effects) was fitted first and made one
held-out season worse; this symmetric one-number form beat the served
probabilities in all three, with c stable across folds (about 0.6).

inj = minutes of the players expected to miss the match / minutes of the club's
11 most-used players (the InjShare column of data/availability_fpl.csv).

Applied only where a live snapshot exists (Premier League, both clubs, snapshot
at most MAX_AGE_DAYS before the match). Everything else is served unchanged.

Fit + leave-one-season-out check: python -m src.injury_adjust
"""
from __future__ import annotations

import json
from datetime import date as _date
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar

from .config import MODEL_DIR

WEIGHTS_FILE = MODEL_DIR / "injury_adjust.json"
SNAPSHOT_FILE = Path("data/availability_fpl.csv")
MAX_AGE_DAYS = 7


def shift(probs: np.ndarray, inj: np.ndarray, c: float) -> np.ndarray:
    """probs (n,3) in H,D,A order; inj (n,2) = home, away share of regular minutes missing."""
    z = np.log(np.clip(probs, 1e-15, 1)).copy()
    d = c * (inj[:, 1] - inj[:, 0])
    z[:, 0] += d
    z[:, 2] -= d
    z -= z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def _nll(c, probs, inj, y):
    return -np.log(np.clip(shift(probs, inj, c)[np.arange(len(y)), y], 1e-15, 1)).mean()


def fit_c(probs, inj, y) -> float:
    return float(minimize_scalar(_nll, bounds=(-3, 3), args=(probs, inj, y), method="bounded").x)


def fit() -> dict:
    from .experiment_injuries_weighted import dataset

    df, seasons, served, ys, _, _ = dataset()
    inj = {s: df.loc[df.Season == s, ["InjHome", "InjAway"]].fillna(0).to_numpy() for s in seasons}
    assert np.allclose(shift(served[seasons[0]], np.zeros_like(inj[seasons[0]]), 1.0), served[seasons[0]]),         "no injuries must leave probabilities unchanged"

    loso = {}
    for s in seasons:
        tr = [t for t in seasons if t != s]
        c = fit_c(np.vstack([served[t] for t in tr]), np.vstack([inj[t] for t in tr]), np.concatenate([ys[t] for t in tr]))
        loso[str(s)] = {"c": c, "served_ll": float(_nll(0.0, served[s], inj[s], ys[s])),
                        "adjusted_ll": float(_nll(c, served[s], inj[s], ys[s]))}
        print(f"  held-out {s}: served={loso[str(s)]['served_ll']:.4f} adjusted={loso[str(s)]['adjusted_ll']:.4f} c={c:.3f}", flush=True)
    better = sum(v["adjusted_ll"] < v["served_ll"] for v in loso.values())

    c = fit_c(np.vstack([served[s] for s in seasons]), np.vstack([inj[s] for s in seasons]),
              np.concatenate([ys[s] for s in seasons]))
    out = {"c": c, "trained_on": seasons, "matches": int(sum(len(ys[s]) for s in seasons)),
           "leave_one_season_out": loso, "seasons_better": f"{better}/{len(seasons)}",
           "status": "provisional: three seasons of evidence, below the six-season ship rule"}
    print(f"c={c:.3f}  held-out seasons better: {out['seasons_better']}", flush=True)
    if better == len(seasons):
        with open(WEIGHTS_FILE, "w") as f:
            json.dump(out, f, indent=2)
        print(f"wrote {WEIGHTS_FILE}")
    else:
        print("NOT written: the adjustment does not beat the served probabilities in every held-out season")
    return out


@lru_cache(maxsize=1)
def _weights():
    return float(json.load(open(WEIGHTS_FILE))["c"]) if WEIGHTS_FILE.exists() else None


@lru_cache(maxsize=4)
def _snapshot(mtime: float):
    snap = pd.read_csv(SNAPSHOT_FILE)
    latest = snap["SnapshotDate"].max()
    snap = snap[snap["SnapshotDate"] == latest]
    return pd.Timestamp(latest), dict(zip(snap["Team"], snap["InjShare"].clip(0, 1)))


def adjust(probs, home: str, away: str, date=None):
    """Return (probs, info). info is None when no adjustment applies."""
    w = _weights()
    if w is None or not SNAPSHOT_FILE.exists():
        return probs, None
    taken, share = _snapshot(SNAPSHOT_FILE.stat().st_mtime)
    when = pd.Timestamp(date) if date is not None else pd.Timestamp(_date.today())
    age = (when.normalize() - taken).days
    if home not in share or away not in share or not (0 <= age <= MAX_AGE_DAYS):
        return probs, None
    inj = np.array([[share[home], share[away]]])
    out = shift(np.asarray(probs, dtype=float).reshape(1, -1), inj, w)[0]
    return out, {"home_share": float(inj[0, 0]), "away_share": float(inj[0, 1]), "snapshot": str(taken.date())}


if __name__ == "__main__":
    fit()
