"""Would injury lists help? Exploratory test on 2022/23..2024/25.

Data: API-Football /injuries (free plan covers seasons 2022-2024 only), saved
by hand to data/raw/api-football/inj-<league>-<season>.json. Each record is a
player listed as "Missing Fixture" or "Questionable" for one fixture.

Only three seasons have data, so the usual six-fold walk-forward cannot run
(the booster would never see the columns in training). Instead this asks the
narrower question that matters first: do the counts add signal ON TOP of the
served model's own out-of-sample probabilities?
  base  = multinomial LR on log(served probs)                 (a recalibration)
  cand  = same + HomeOut, AwayOut, OutDiff, HomeQ, AwayQ
Leave-one-season-out over 2223, 2324, 2425; PROMISING iff cand beats base in
all three and the pooled paired-bootstrap 95% CI excludes zero.

Caveat: the feed does not say when each list was published, so some entries
may have been added after kick-off. A positive result is an upper bound.

Writes experiments/results_injuries.json. Run: python -m src.experiment_injuries
"""
from __future__ import annotations

import json
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment
from sklearn.linear_model import LogisticRegression

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .experiment_elo import N_BOOT, SEED, fit_fold, heads
from .metrics import log_loss

RAW_DIR = Path("data/raw/api-football")
RESULTS_FILE = Path("experiments/results_injuries.json")
LEAGUES = {39: "E0", 140: "SP1", 135: "I1", 78: "D1", 61: "F1"}
SEASONS = {2022: 2223, 2023: 2324, 2024: 2425}
INJ_COLS = ["HomeOut", "AwayOut", "OutDiff", "HomeQ", "AwayQ"]
DAY = np.timedelta64(1, "D")


def load_injuries() -> pd.DataFrame:
    rows = []
    for lid, code in LEAGUES.items():
        for year, season in SEASONS.items():
            with open(RAW_DIR / f"inj-{lid}-{year}.json", encoding="utf-8") as f:
                for r in json.load(f)["response"]:
                    rows.append({"League": code, "Season": season, "ApiTeam": r["team"]["name"],
                                 "Date": pd.Timestamp(r["fixture"]["date"][:10]),
                                 "Player": r["player"]["id"], "Type": r["player"]["type"]})
    return pd.DataFrame(rows)


def map_teams(inj: pd.DataFrame, df: pd.DataFrame) -> dict:
    """API club name -> our club name. One-to-one per league-season, scored on fixture-date
    overlap plus name similarity (clubs in one league often share match days; names alone differ too much)."""
    mapping = {}
    for (lg, se), g in inj.groupby(["League", "Season"]):
        m = df[(df.League == lg) & (df.Season == se)]
        ours = {t: set(pd.concat([m.loc[m.HomeTeam == t, "Date"], m.loc[m.AwayTeam == t, "Date"]]).to_numpy())
                for t in pd.unique(m[["HomeTeam", "AwayTeam"]].to_numpy().ravel())}
        apis = {api: gg["Date"].unique() for api, gg in g.groupby("ApiTeam")}
        A, T = list(apis), list(ours)
        overlap = np.array([[np.mean([(d in ours[t]) or (d - DAY in ours[t]) or (d + DAY in ours[t]) for d in apis[a]])
                             for t in T] for a in A])
        name = np.array([[SequenceMatcher(None, a.casefold(), t.casefold()).ratio() for t in T] for a in A])
        rows, cols = linear_sum_assignment(-(overlap + name))
        for r, c in zip(rows, cols):
            assert overlap[r, c] >= 0.8, f"weak match {lg} {se} {A[r]} -> {T[c]} ({overlap[r, c]:.2f})"
            mapping[(lg, se, A[r])] = T[c]
    return mapping


def attach(df: pd.DataFrame, inj: pd.DataFrame, mapping: dict) -> pd.DataFrame:
    index = {}
    for i, (d, h, a) in enumerate(zip(df["Date"].to_numpy(), df["HomeTeam"], df["AwayTeam"])):
        for off in (0, -1, 1):  # API dates are UTC; ours are local
            index.setdefault((h, d + off * DAY), (i, "Home"))
            index.setdefault((a, d + off * DAY), (i, "Away"))
    counts = {c: np.zeros(len(df)) for c in ("HomeOut", "AwayOut", "HomeQ", "AwayQ")}
    seen, unmatched = set(), 0
    for lg, se, api, d, player, typ in inj[["League", "Season", "ApiTeam", "Date", "Player", "Type"]].itertuples(index=False):
        # clubs with no mapping are play-off opponents from another division
        hit = index.get((mapping.get((lg, se, api)), np.datetime64(d)))
        if hit is None:
            unmatched += 1
            continue
        key = (hit, player)
        if key in seen:
            continue
        seen.add(key)
        counts[f"{hit[1]}{'Out' if typ == 'Missing Fixture' else 'Q'}"][hit[0]] += 1
    for c, v in counts.items():
        df[c] = v
    df["OutDiff"] = df["HomeOut"] - df["AwayOut"]
    print(f"injury records: {len(inj)}, unmatched to a league match: {unmatched}", flush=True)
    return df


def main():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].reset_index(drop=True)
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)
    rng = np.random.default_rng(SEED)

    inj = load_injuries()
    df = attach(df, inj, map_teams(inj, df))
    seasons = list(SEASONS.values())
    win = df[df.Season.isin(seasons)]
    print(f"matches {len(win)}, with any player out {((win.HomeOut + win.AwayOut) > 0).mean():.2%}, "
          f"mean out per side {win[['HomeOut', 'AwayOut']].to_numpy().mean():.2f}", flush=True)

    # the served model's own out-of-sample probabilities for the three seasons
    served, ys, extra = {}, {}, {}
    cols = list(FEATURE_COLS_NO_ODDS)
    for s in seasons:
        prior = sorted(x for x in df["Season"].unique() if x < s)
        fi, va, te = df[df.Season.isin(prior[:-1])], df[df.Season == prior[-1]], df[df.Season == s]
        served[s] = heads(fit_fold(fi, va, te, cols, params), va["target"].values)["blend_temp"][0]
        ys[s] = te["target"].values
        extra[s] = te[INJ_COLS].to_numpy()
        print(f"  {s} served LL={log_loss(ys[s], served[s]):.4f}", flush=True)

    def stack(with_inj: bool) -> dict:
        X = {s: np.hstack([np.log(np.clip(served[s], 1e-15, 1))] + ([extra[s]] if with_inj else [])) for s in seasons}
        out = {}
        for s in seasons:
            tr = [t for t in seasons if t != s]
            lr = LogisticRegression(max_iter=5000).fit(np.vstack([X[t] for t in tr]), np.concatenate([ys[t] for t in tr]))
            out[s] = lr.predict_proba(X[s])
        return out

    base, cand = stack(False), stack(True)
    fold_b = {s: log_loss(ys[s], base[s]) for s in seasons}
    fold_c = {s: log_loss(ys[s], cand[s]) for s in seasons}
    y = np.concatenate([ys[s] for s in seasons])
    pb, pc = np.concatenate([base[s] for s in seasons]), np.concatenate([cand[s] for s in seasons])
    idx = np.arange(len(y))
    deltas = np.log(np.clip(pc[idx, y], 1e-15, 1)) - np.log(np.clip(pb[idx, y], 1e-15, 1))
    boots = np.array([deltas[rng.integers(0, len(deltas), len(deltas))].mean() for _ in range(N_BOOT)])
    lo, hi = float(np.quantile(boots, 0.025)), float(np.quantile(boots, 0.975))
    pos = sum(fold_b[s] > fold_c[s] for s in seasons)
    verdict = "PROMISING" if pos == len(seasons) and lo > 0 else "NO SIGNAL"
    for s in seasons:
        print(f"  {s} base={fold_b[s]:.4f} +injuries={fold_c[s]:.4f}", flush=True)
    print(f"injuries gain={deltas.mean():+.5f} CI=[{lo:+.5f},{hi:+.5f}] folds+={pos}/{len(seasons)} -> {verdict}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "question": "do injury counts add signal on top of the served probabilities?",
            "design": "leave-one-season-out LR stack on log(served probs) with vs without injury counts",
            "caveat": "exploratory: 3 seasons only; publication time of each list unknown (possible post-kick-off entries)",
            "seasons": seasons,
            "columns": INJ_COLS,
            "records": int(len(inj)),
            "matches": int(len(win)),
            "mean_gain": float(deltas.mean()),
            "ci95": [lo, hi],
            "folds_positive": f"{pos}/{len(seasons)}",
            "fold_ll": {str(s): fold_c[s] for s in seasons},
            "base_fold_ll": {str(s): fold_b[s] for s in seasons},
            "verdict": verdict,
        }, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
