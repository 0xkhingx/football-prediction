"""How much of the lineup signal do injury lists capture? Exploratory, 2022/23..2024/25.

experiment_lineups showed confirmed starting XIs pass the gate. A confirmed XI
arrives an hour before kick-off; an injury list is known days earlier. This
weights each listed player (API-Football "Missing Fixture") by how much he has
been playing, using the same recent-minutes window as the lineup feature:
  InjHome / InjAway  minutes of listed players over the club's previous 10
                     league games / minutes of its 11 most-used players
  InjDiff            InjHome - InjAway

Same narrow design as experiment_injuries (only three seasons have lists):
leave-one-season-out LR stack on log(served probs), with vs without the
columns. The confirmed-XI columns go through the identical stack as a yardstick.

Caveat: list publication time is unknown (possible post-kick-off entries).

Writes experiments/results_injuries_weighted.json.
Run: python -m src.experiment_injuries_weighted
"""
from __future__ import annotations

import json
import unicodedata
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from .config import FEATURE_COLS_NO_ODDS, FEATURIZED_FILE, TARGET_MAP, TUNED_PARAMS_FILE
from .experiment_elo import N_BOOT, SEED, fit_fold, heads
from .experiment_injuries import LEAGUES, RAW_DIR, SEASONS, map_teams
from .experiment_lineups import TM_DIR, WINDOWS, attach, xi_strength
from .metrics import log_loss

RESULTS_FILE = Path("experiments/results_injuries_weighted.json")
INJ_COLS = ["InjHome", "InjAway", "InjDiff"]
XI_COLS = ["XIHome", "XIAway", "XIDiff"]
DAY = np.timedelta64(1, "D")


def key(name: str) -> tuple[str, str]:
    """('k', 'de bruyne') from 'K. De Bruyne' or 'Kevin De Bruyne': first initial + rest."""
    n = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().casefold().replace(".", " ").split()
    return (n[0][0], " ".join(n[1:])) if len(n) > 1 else ("", n[0] if n else "")


def load_lists() -> pd.DataFrame:
    rows = []
    for lid, code in LEAGUES.items():
        for year, season in SEASONS.items():
            with open(RAW_DIR / f"inj-{lid}-{year}.json", encoding="utf-8") as f:
                for r in json.load(f)["response"]:
                    if r["player"]["type"] == "Missing Fixture":
                        rows.append({"League": code, "Season": season, "ApiTeam": r["team"]["name"],
                                     "Date": pd.Timestamp(r["fixture"]["date"][:10]), "Name": r["player"]["name"]})
    return pd.DataFrame(rows)


def dataset():
    """(df with Inj*/XI* columns, seasons, served out-of-sample probs, targets, listed, matched)."""
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    df = df[df["FTR"].isin(TARGET_MAP)].reset_index(drop=True)
    df["target"] = df["FTR"].map(TARGET_MAP)
    with open(TUNED_PARAMS_FILE) as f:
        params = json.load(f)

    df = attach(df, xi_strength())  # also fills WINDOWS and the tm_* ids
    names = pd.read_csv(TM_DIR / "appearances.csv.gz", usecols=["player_id", "player_name"]).drop_duplicates("player_id")
    name_key = {pid: key(n) for pid, n in zip(names.player_id, names.player_name)}

    lists = load_lists()
    mapping = map_teams(lists.assign(Player=0, Type=""), df)
    index = {}
    for i, (d, h, a) in enumerate(zip(df["Date"].to_numpy(), df["HomeTeam"], df["AwayTeam"])):
        for off in (0, -1, 1):
            index.setdefault((h, d + off * DAY), (i, "Home"))
            index.setdefault((a, d + off * DAY), (i, "Away"))

    missing = {"Home": np.zeros(len(df)), "Away": np.zeros(len(df))}
    listed = matched = 0
    for lg, se, api, d, nm in lists[["League", "Season", "ApiTeam", "Date", "Name"]].itertuples(index=False):
        hit = index.get((mapping.get((lg, se, api)), np.datetime64(d)))
        if hit is None:
            continue
        i, side = hit
        window = WINDOWS.get((df.at[i, "tm_game"], df.at[i, f"tm_{side.lower()}"]))
        if not window:
            continue
        listed += 1
        k = key(nm)
        # same surname, and the initial agrees when both sides have one
        cands = [p for p in window if name_key.get(p, ("", ""))[1] == k[1] and (not k[0] or not name_key[p][0] or name_key[p][0] == k[0])]
        if len(cands) == 1:
            matched += 1
            missing[side][i] += window[cands[0]]
    regular = {side: np.array([sum(v for _, v in WINDOWS[(g, c)].most_common(11)) if (g, c) in WINDOWS else np.nan
                               for g, c in zip(df["tm_game"], df[f"tm_{side.lower()}"])]) for side in ("Home", "Away")}
    df["InjHome"] = missing["Home"] / regular["Home"]
    df["InjAway"] = missing["Away"] / regular["Away"]
    df["InjDiff"] = df["InjHome"] - df["InjAway"]
    seasons = list(SEASONS.values())
    win = df[df.Season.isin(seasons)]
    print(f"listed players with a minutes window: {listed}; matched to a recent player: {matched} ({matched / listed:.0%})", flush=True)
    print(f"mean injured-minutes share {win['InjHome'].mean():.3f}; correlation with (1 - XI strength) "
          f"{np.corrcoef(win['InjHome'].fillna(0), (1 - win['XIHome']).fillna(0))[0, 1]:.2f}", flush=True)

    served, ys = {}, {}
    cols = list(FEATURE_COLS_NO_ODDS)
    for s in seasons:
        prior = sorted(x for x in df["Season"].unique() if x < s)
        fi, va, te = df[df.Season.isin(prior[:-1])], df[df.Season == prior[-1]], df[df.Season == s]
        served[s] = heads(fit_fold(fi, va, te, cols, params), va["target"].values)["blend_temp"][0]
        ys[s] = te["target"].values
    return df, seasons, served, ys, listed, matched


def main():
    df, seasons, served, ys, listed, matched = dataset()
    rng = np.random.default_rng(SEED)

    def stack(extra_cols: list[str]) -> dict:
        X = {s: np.hstack([np.log(np.clip(served[s], 1e-15, 1)), df.loc[df.Season == s, extra_cols].fillna(0).to_numpy()])
             for s in seasons}
        out = {}
        for s in seasons:
            tr = [t for t in seasons if t != s]
            lr = LogisticRegression(max_iter=5000).fit(np.vstack([X[t] for t in tr]), np.concatenate([ys[t] for t in tr]))
            out[s] = lr.predict_proba(X[s])
        return out

    def judge(base: dict, cand: dict) -> dict:
        fb = {s: log_loss(ys[s], base[s]) for s in seasons}
        fc = {s: log_loss(ys[s], cand[s]) for s in seasons}
        y = np.concatenate([ys[s] for s in seasons])
        pb, pc = np.concatenate([base[s] for s in seasons]), np.concatenate([cand[s] for s in seasons])
        idx = np.arange(len(y))
        deltas = np.log(np.clip(pc[idx, y], 1e-15, 1)) - np.log(np.clip(pb[idx, y], 1e-15, 1))
        boots = np.array([deltas[rng.integers(0, len(deltas), len(deltas))].mean() for _ in range(N_BOOT)])
        lo, hi = float(np.quantile(boots, 0.025)), float(np.quantile(boots, 0.975))
        pos = sum(fb[s] > fc[s] for s in seasons)
        return {"mean_gain": float(deltas.mean()), "ci95": [lo, hi], "folds_positive": f"{pos}/{len(seasons)}",
                "verdict": "PROMISING" if pos == len(seasons) and lo > 0 else "NO SIGNAL",
                "fold_ll": {str(s): fc[s] for s in seasons}, "base_fold_ll": {str(s): fb[s] for s in seasons}}

    base = stack([])
    results = {"injury_lists_weighted": judge(base, stack(INJ_COLS)), "confirmed_xi_yardstick": judge(base, stack(XI_COLS))}
    for name, v in results.items():
        print(f"{name:<24} gain={v['mean_gain']:+.5f} CI=[{v['ci95'][0]:+.5f},{v['ci95'][1]:+.5f}] "
              f"folds+={v['folds_positive']} -> {v['verdict']}", flush=True)

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(RESULTS_FILE, "w") as f:
        json.dump({
            "question": "do injury lists, weighted by recent minutes, capture the confirmed-lineup signal?",
            "design": "leave-one-season-out LR stack on log(served probs) with vs without the columns",
            "caveat": "exploratory: 3 seasons; list publication time unknown",
            "seasons": seasons,
            "listed_players": listed,
            "matched_players": matched,
            "results": results,
        }, f, indent=2)
    print(f"wrote {RESULTS_FILE}")


if __name__ == "__main__":
    main()
