"""Parameterised Elo replay for experiments (prod Elo untouched).

Four knobs on top of the prod rating (K=20, init 1500, no home edge, no
season carry-over adjustment):

  k     : update speed.
  hfa   : home-field advantage in Elo points, added to the home rating when
          computing the EXPECTED score only (stored features stay raw ratings).
  carry : fraction of a team's distance from its league mean that is REMOVED
          at its first match of a new season (0 = prod behaviour).
  promo : None = prod behaviour (new teams start at ELO_INIT, returning teams
          keep their stale rating). A number P = any team that did not play in
          this league last season enters at (league mean - P).

European results (optional `extra` frame, see src/pull_european.py) are
interleaved by date as rating-only events — they update ratings but never
produce feature rows. Two more knobs then apply:

  euro_k  : K multiplier for European matches (1.0 = same as domestic).
  foreign : entry rating for non-top-5 clubs (they only ever play in Europe).

On a shared date, domestic rows are recorded first, then European results
applied (a club never plays twice in a day, so nothing same-day leaks).

Past-only by construction: each row records ratings BEFORE that match, then
updates. With (k=20, hfa=0, carry=0, promo=None) this reproduces the prod
Elo columns exactly (asserted in tests/test_elo_variants.py).
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from .features import ELO_INIT, margin_actual_score

ELO_COLS = ["EloHome", "EloAway", "EloDiff", "EloHomeMargin", "EloAwayMargin", "EloDiffMargin"]
SORT_KEYS = ["Date", "League", "HomeTeam"]


@dataclass(frozen=True)
class EloConfig:
    k: float = 20.0
    hfa: float = 0.0
    carry: float = 0.0
    promo: float | None = None
    euro_k: float = 1.0
    foreign: float = ELO_INIT

    def label(self) -> str:
        p = "none" if self.promo is None else f"{self.promo:g}"
        base = f"k{self.k:g}_h{self.hfa:g}_c{self.carry:g}_p{p}"
        if self.euro_k != 1.0 or self.foreign != ELO_INIT:
            base += f"_ek{self.euro_k:g}_f{self.foreign:g}"
        return base


PROD = EloConfig()


def _exp(a: float, b: float) -> float:
    return 1.0 / (1.0 + 10.0 ** ((b - a) / 400.0))


def compute_elo(df: pd.DataFrame, cfg: EloConfig, extra: pd.DataFrame | None = None) -> pd.DataFrame:
    """Return the 6 Elo feature columns for df (aligned to df.index).

    extra: optional European results (Date, HomeTeam, AwayTeam, FTHG, FTAG, FTR)
    applied as rating-only updates after each date's domestic rows.
    """
    order = df.sort_values(SORT_KEYS, kind="mergesort").index
    d = df.loc[order]
    homes = d["HomeTeam"].to_numpy()
    aways = d["AwayTeam"].to_numpy()
    seasons = d["Season"].to_numpy()
    leagues = d["League"].to_numpy()
    ftr = d["FTR"].to_numpy()
    fthg = d["FTHG"].to_numpy()
    ftag = d["FTAG"].to_numpy()

    n = len(d)
    out = np.empty((n, 4), dtype=np.float64)
    elo: dict = {}
    melo: dict = {}
    last_season: dict = {}            # team -> last season seen
    played: dict = {}                 # (league, season) -> set of teams
    score_map = {"H": (1.0, 0.0), "A": (0.0, 1.0), "D": (0.5, 0.5)}

    # European events grouped by date, applied once all domestic rows of an
    # earlier-or-equal date are recorded.
    ev = []
    if extra is not None and len(extra):
        e = extra.sort_values(["Date", "HomeTeam"], kind="mergesort")
        ev = list(zip(pd.to_datetime(e["Date"]).to_numpy(), e["HomeTeam"], e["AwayTeam"],
                      e["FTHG"], e["FTAG"], e["FTR"]))
    dates = d["Date"].to_numpy()
    ei = 0
    ek = cfg.k * cfg.euro_k

    def apply_euro(upto):
        nonlocal ei
        while ei < len(ev) and ev[ei][0] < upto:
            _, h, a, gh, ga, r = ev[ei]
            for ratings, (sh, sa) in ((elo, score_map[r]), (melo, margin_actual_score(gh, ga))):
                rh = ratings.get(h, cfg.foreign if h.startswith("EU:") else ELO_INIT)
                ra = ratings.get(a, cfg.foreign if a.startswith("EU:") else ELO_INIT)
                x = _exp(rh + cfg.hfa, ra)
                ratings[h] = rh + ek * (sh - x)
                ratings[a] = ra + ek * (sa - (1 - x))
            ei += 1

    def league_mean(ratings: dict, league, season) -> float:
        # Mean over teams that played this league last season (a stable,
        # past-only reference set); fall back to ELO_INIT before any history.
        prev = played.get((league, _prev_season(season)))
        if not prev:
            return ELO_INIT
        return float(np.mean([ratings.get(t, ELO_INIT) for t in prev]))

    for i in range(n):
        if ev:
            apply_euro(dates[i])  # strictly earlier dates only
        h, a, s, lg = homes[i], aways[i], seasons[i], leagues[i]
        for t in (h, a):
            if last_season.get(t) != s:
                new_to_league = t not in played.get((lg, _prev_season(s)), ())
                for ratings in (elo, melo):
                    mu = league_mean(ratings, lg, s)
                    if cfg.promo is not None and new_to_league and played.get((lg, _prev_season(s))):
                        ratings[t] = mu - cfg.promo
                    elif t in ratings and cfg.carry:
                        ratings[t] = ratings[t] - cfg.carry * (ratings[t] - mu)
                last_season[t] = s
        played.setdefault((lg, s), set()).update((h, a))

        eh, ea = elo.get(h, ELO_INIT), elo.get(a, ELO_INIT)
        mh, ma = melo.get(h, ELO_INIT), melo.get(a, ELO_INIT)
        out[i] = (eh, ea, mh, ma)

        sh, sa = score_map[ftr[i]]
        x = _exp(eh + cfg.hfa, ea)
        elo[h] = eh + cfg.k * (sh - x)
        elo[a] = ea + cfg.k * (sa - (1 - x))

        msh, msa = margin_actual_score(fthg[i], ftag[i])
        xm = _exp(mh + cfg.hfa, ma)
        melo[h] = mh + cfg.k * (msh - xm)
        melo[a] = ma + cfg.k * (msa - (1 - xm))

    res = pd.DataFrame(
        {
            "EloHome": out[:, 0],
            "EloAway": out[:, 1],
            "EloDiff": out[:, 0] - out[:, 1],
            "EloHomeMargin": out[:, 2],
            "EloAwayMargin": out[:, 3],
            "EloDiffMargin": out[:, 2] - out[:, 3],
        },
        index=order,
    )
    return res.loc[df.index]


def _prev_season(season) -> int:
    """1920 -> 1819, 2021 -> 1920 (football-data season codes)."""
    s = int(season)
    a, b = divmod(s, 100)
    return (a - 1) * 100 + (b - 1)
