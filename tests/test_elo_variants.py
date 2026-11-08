"""Experimental Elo replay must reproduce prod Elo at prod settings, and stay past-only."""
import numpy as np
import pandas as pd

from src.config import FEATURIZED_FILE
from src.elo_variants import ELO_COLS, PROD, EloConfig, _prev_season, compute_elo


def _load():
    df = pd.read_csv(FEATURIZED_FILE, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    return df[df["FTR"].isin(["H", "D", "A"])]


def test_prod_config_reproduces_featurized_elo():
    df = _load()
    e = compute_elo(df, PROD)
    for c in ELO_COLS:
        assert np.allclose(e[c].to_numpy(), df[c].to_numpy(), atol=1e-6), c


def test_variant_is_past_only():
    """Changing a later result must not change any rating recorded before it."""
    df = _load()
    cfg = EloConfig(k=30, hfa=60, carry=0.3, promo=50)
    base = compute_elo(df, cfg)
    order = df.sort_values(["Date", "League", "HomeTeam"], kind="mergesort").index
    cut = order[len(order) // 2]
    flipped = df.copy()
    flipped.loc[cut, "FTR"] = "A" if df.loc[cut, "FTR"] != "A" else "H"
    after = compute_elo(flipped, cfg)
    before_idx = order[: len(order) // 2 + 1]  # includes the flipped row itself
    assert np.allclose(base.loc[before_idx].to_numpy(), after.loc[before_idx].to_numpy())


def test_prev_season():
    assert _prev_season(1920) == 1819
    assert _prev_season(2021) == 1920
    assert _prev_season(2627) == 2526


def test_european_events_only_affect_later_dates():
    """A European result on date D must not change any rating recorded on or before D."""
    df = _load()
    cfg = EloConfig(euro_k=1.5, foreign=1400)
    d = pd.Timestamp("2021-02-16")
    ev = pd.DataFrame([{"Date": d, "HomeTeam": "Barcelona", "AwayTeam": "Paris Saint-Germain",
                        "FTHG": 1, "FTAG": 4, "FTR": "A"},
                       {"Date": d, "HomeTeam": "EU:fc porto (POR)", "AwayTeam": "Juventus",
                        "FTHG": 2, "FTAG": 1, "FTR": "H"}])
    without = compute_elo(df, cfg)
    with_ev = compute_elo(df, cfg, ev)
    upto = df["Date"] <= d
    assert np.allclose(without[upto].to_numpy(), with_ev[upto].to_numpy())
    later = df["Date"] > d
    barca_later = later & ((df.HomeTeam == "Barcelona") | (df.AwayTeam == "Barcelona"))
    assert not np.allclose(without[barca_later].to_numpy(), with_ev[barca_later].to_numpy())
