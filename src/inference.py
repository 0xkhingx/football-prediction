"""Shared inference — used by CLI, FastAPI, and (indirectly) Next.js.

Fair-play only: never touches B365 / ProbB365* columns.
Feature logic mirrors src/features.py so train == serve.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from .config import (
    AMBIGUOUS_STUBS,
    BANNED_ODDS_COLS,
    CLEAN_FILE,
    CLUB_SUFFIXES,
    ELO_INIT,
    ELO_K,
    FEATURE_COLS_NO_ODDS,
    FUZZY_CUTOFF,
    FUZZY_MARGIN,
    INV_TARGET_MAP,
    MIN_CONFIDENCE,
    MODEL_DIR,
    PROD_IMPUTER_NAME,
    PROD_MODEL_NAME,
    REGISTRY_FILE,
    TEAM_ALIASES,
)
from .features import elo_update, expected_score, margin_actual_score


def normalize_team(raw: str) -> str:
    return " ".join(str(raw).strip().casefold().split())


def strip_suffix(normed: str) -> str:
    parts = normed.split(" ")
    while len(parts) > 1 and parts[-1] in CLUB_SUFFIXES:
        parts = parts[:-1]
    return " ".join(parts)


def resolve_team(raw: str, teams) -> dict:
    """Forgiving team resolution: exact -> alias -> unambiguous suffix-strip
    -> strict fuzzy. Never guesses on ambiguous input.

    Returns {"team": canonical|None, "method": ...|None, "from": raw,
             "suggestion": best-guess|None}.
    """
    from difflib import SequenceMatcher

    teams = list(teams)
    by_norm = {normalize_team(t): t for t in teams}
    n = normalize_team(raw)
    if n in by_norm:
        return {"team": by_norm[n], "method": "exact", "from": raw, "suggestion": None}
    alias = TEAM_ALIASES.get(n)
    if alias is not None and alias in teams:
        return {"team": alias, "method": "alias", "from": raw, "suggestion": None}
    stripped = strip_suffix(n)
    if stripped != n:
        hits = [t for t in teams if normalize_team(t) == stripped]
        if len(hits) == 1:
            return {"team": hits[0], "method": "stripped", "from": raw, "suggestion": None}
        # Zero or 2+ hits (e.g. "paris" -> PSG + Paris FC): do NOT guess.
    if n in AMBIGUOUS_STUBS:
        return {"team": None, "method": None, "from": raw, "suggestion": None}
    # Full names plus individual tokens ("newcastel" still finds Newcastle
    # United via its "newcastle" token). Token hits only count when the
    # token belongs to exactly one team.
    token_owners: dict[str, set] = {}
    for t in teams:
        for tok in normalize_team(t).split(" "):
            token_owners.setdefault(tok, set()).add(t)
    cands: list[tuple[str, str]] = [(normalize_team(t), t) for t in teams]
    for tok, owners in token_owners.items():
        if len(owners) == 1 and tok not in AMBIGUOUS_STUBS:
            cands.append((tok, next(iter(owners))))
    scored = sorted(
        ((SequenceMatcher(None, n, key).ratio(), team) for key, team in cands),
        reverse=True,
    )
    # Best per team (a team may appear via full name + token).
    seen: dict[str, float] = {}
    for score, team in scored:
        if team not in seen:
            seen[team] = score
    ranked = sorted(seen.items(), key=lambda kv: kv[1], reverse=True)
    (best_team, best), second = ranked[0], ranked[1][1] if len(ranked) > 1 else 0.0
    suggestion = best_team if best >= 0.5 else None
    if best >= FUZZY_CUTOFF and (best - second) >= FUZZY_MARGIN:
        return {"team": best_team, "method": "fuzzy", "from": raw, "suggestion": best_team}
    return {"team": None, "method": None, "from": raw, "suggestion": suggestion}


def guard_no_odds(payload: dict) -> None:
    leaked = [c for c in BANNED_ODDS_COLS if c in payload]
    if leaked:
        raise ValueError(f"fair-play violation: odds cols in payload {leaked}")


def load_registry(path: Path = REGISTRY_FILE) -> dict | None:
    if not path.exists():
        return None
    with open(path) as f:
        return json.load(f)


def load_artifacts(model_dir: Path = MODEL_DIR):
    """Load prod imputer + XGB model.

    Registry present -> pinned files MUST exist (fail loud; never serve
    weaker weights under prod metrics). No registry (dev) -> conventional
    prod filenames, no silent downgrade to legacy artifacts.
    """
    reg = load_registry()
    if reg:
        model_file = model_dir / f"{reg['model_name']}.joblib"
        imputer_file = model_dir / f"{reg['imputer_name']}.joblib"
        missing = [p for p in (model_file, imputer_file) if not p.exists()]
        if missing:
            raise FileNotFoundError(
                f"registry-pinned artifacts missing: {missing}. "
                f"Run python -m src.train_tuned_prod to rebuild."
            )
    else:
        model_file = model_dir / f"{PROD_MODEL_NAME}.joblib"
        imputer_file = model_dir / f"{PROD_IMPUTER_NAME}.joblib"
        missing = [p for p in (model_file, imputer_file) if not p.exists()]
        if missing:
            raise FileNotFoundError(
                f"prod artifacts missing (no registry to fall back on): {missing}."
            )

    imputer = joblib.load(imputer_file)
    model = joblib.load(model_file)
    return imputer, model, str(model_file.name)


def load_serving_stack(model_dir: Path = MODEL_DIR):
    """Optional ensemble + calibrators pinned by the registry.

    Returns (lr, scaler, xgb_weight, calibrators) with Nones where absent so
    old deployments (XGB-only artifacts) keep serving raw probs. Never raises
    for missing optional files — retrain creates them.
    """
    reg = load_registry() or {}
    ens = reg.get("ensemble", {})
    lr = scaler = cal = None
    weight = float(ens.get("xgb_weight", 1.0))
    try:
        if ens.get("lr_model") and (model_dir / f"{ens['lr_model']}.joblib").exists():
            lr = joblib.load(model_dir / f"{ens['lr_model']}.joblib")
        if ens.get("scaler") and (model_dir / f"{ens['scaler']}.joblib").exists():
            scaler = joblib.load(model_dir / f"{ens['scaler']}.joblib")
        if ens.get("calibrators") and (model_dir / f"{ens['calibrators']}.joblib").exists():
            cal = joblib.load(model_dir / f"{ens['calibrators']}.joblib")
    except Exception:
        lr, scaler, cal = None, None, None
        weight = 1.0
    if lr is None or scaler is None:
        return None, None, 1.0, cal
    return lr, scaler, weight, cal


def apply_calibrators(probs, calibrators) -> np.ndarray:
    """Per-outcome isotonic map + renormalize. Identity when absent."""
    if not calibrators:
        return np.asarray(probs, dtype=float)
    p = np.asarray(probs, dtype=float)
    out = np.zeros_like(p)
    for k in range(p.shape[1] if p.ndim == 2 else 3):
        iso = calibrators[k] if isinstance(calibrators, dict) else calibrators[k]
        if p.ndim == 2:
            out[:, k] = iso.transform(p[:, k])
        else:
            out[k] = iso.transform([p[k]])[0]
    out = np.clip(out, 1e-15, 1 - 1e-15)
    if out.ndim == 2:
        out /= out.sum(axis=1, keepdims=True)
    else:
        out /= out.sum()
    return out


def _mean(xs: list) -> float:
    return float(np.mean(xs)) if xs else float("nan")


def build_state_from_historical(clean_file: Path = CLEAN_FILE, on_row=None, as_of=None):
    """Replay clean history -> (elo, margin_elo, team_history).

    With as_of, exclude every match on or after that date before replaying.

    Mirrors src/features.py main loop, including shots/corners history
    (predict_live.py dropped these — that was part of the skew).

    on_row(row, elo, margin_elo, team_history), if given, fires BEFORE each
    row is folded into state — lets callers (scoreboard backfill) predict
    point-in-time without a second replay implementation to drift.
    """
    df = pd.read_csv(clean_file, low_memory=False)
    df["Date"] = pd.to_datetime(df["Date"])
    if as_of is not None:
        df = df[df["Date"] < pd.Timestamp(as_of)]
    df = df.sort_values(["Date", "League", "HomeTeam"]).reset_index(drop=True)

    elo: dict[str, float] = {}
    margin_elo: dict[str, float] = {}
    team_history: dict[str, list[dict]] = {}
    result_map = {"H": 1, "D": 0, "A": -1}

    for _, row in df.iterrows():
        if on_row is not None:
            on_row(row, elo, margin_elo, team_history)
        home, away = row["HomeTeam"], row["AwayTeam"]
        ftr = row["FTR"]

        home_elo = elo.get(home, ELO_INIT)
        away_elo = elo.get(away, ELO_INIT)
        new_home_elo, new_away_elo = elo_update(home_elo, away_elo, ftr)
        elo[home], elo[away] = new_home_elo, new_away_elo

        m_home = margin_elo.get(home, ELO_INIT)
        m_away = margin_elo.get(away, ELO_INIT)
        margin_h, margin_a = margin_actual_score(row["FTHG"], row["FTAG"])
        exp_h = expected_score(m_home, m_away)
        margin_elo[home] = m_home + ELO_K * (margin_h - exp_h)
        margin_elo[away] = m_away + ELO_K * (margin_a - (1 - exp_h))

        m = result_map[ftr]
        team_history.setdefault(home, []).append(
            {
                "date": row["Date"],
                "result": m,
                "opponent": away,
                "gf": row["FTHG"],
                "ga": row["FTAG"],
                "hs": row.get("HS", np.nan),
                "as": row.get("AS", np.nan),
                "hst": row.get("HST", np.nan),
                "ast": row.get("AST", np.nan),
                "hc": row.get("HC", np.nan),
                "ac": row.get("AC", np.nan),
            }
        )
        team_history.setdefault(away, []).append(
            {
                "date": row["Date"],
                "result": -m,
                "opponent": home,
                "gf": row["FTAG"],
                "ga": row["FTHG"],
                "hs": row.get("AS", np.nan),
                "as": row.get("HS", np.nan),
                "hst": row.get("AST", np.nan),
                "ast": row.get("HST", np.nan),
                "hc": row.get("AC", np.nan),
                "ac": row.get("HC", np.nan),
            }
        )

    return elo, margin_elo, team_history


def featurize_fixture(home: str, away: str, date, elo, margin_elo, team_history) -> dict:
    """Compute the 23 fair-play features for one fixture."""
    date = pd.to_datetime(date)
    home_elo = elo.get(home, ELO_INIT)
    away_elo = elo.get(away, ELO_INIT)
    home_hist = team_history.get(home, [])
    away_hist = team_history.get(away, [])

    def form(hist, n):
        if not hist:
            return float("nan")
        recent = hist[-n:]
        return float(np.mean([r["result"] for r in recent]))

    def avg(hist, key, n=5):
        # Mirror src/features.py exactly: NaN propagates (imputer handles it).
        if not hist:
            return float("nan")
        recent = hist[-n:]
        return float(np.mean([r[key] for r in recent]))

    last_h2h = next((r for r in reversed(home_hist) if r["opponent"] == away), None)

    feats = {
        "EloHome": float(home_elo),
        "EloAway": float(away_elo),
        "EloDiff": float(home_elo - away_elo),
        "EloHomeMargin": float(margin_elo.get(home, ELO_INIT)),
        "EloAwayMargin": float(margin_elo.get(away, ELO_INIT)),
        "EloDiffMargin": float(margin_elo.get(home, ELO_INIT) - margin_elo.get(away, ELO_INIT)),
        "HomeForm5": form(home_hist, 5),
        "HomeForm10": form(home_hist, 10),
        "AwayForm5": form(away_hist, 5),
        "AwayForm10": form(away_hist, 10),
        "H2HStreak": int(last_h2h["result"]) if last_h2h is not None else 0,
        "HomeRest": float((date - home_hist[-1]["date"]).days) if home_hist else float("nan"),
        "AwayRest": float((date - away_hist[-1]["date"]).days) if away_hist else float("nan"),
        "HomeGoalsAvg5": avg(home_hist, "gf"),
        "AwayGoalsAvg5": avg(away_hist, "gf"),
        "HomeGoalsConcededAvg5": avg(home_hist, "ga"),
        "AwayGoalsConcededAvg5": avg(away_hist, "ga"),
        "HomeShotsAvg5": avg(home_hist, "hs"),
        "AwayShotsAvg5": avg(away_hist, "as"),
        "HomeShotsOnTargetAvg5": avg(home_hist, "hst"),
        "AwayShotsOnTargetAvg5": avg(away_hist, "ast"),
        "HomeCornersAvg5": avg(home_hist, "hc"),
        "AwayCornersAvg5": avg(away_hist, "ac"),
    }

    guard_no_odds(feats)
    if list(feats.keys()) != FEATURE_COLS_NO_ODDS:
        raise ValueError("feature order drift vs config")
    return feats


def vectorize(feats: dict) -> np.ndarray:
    guard_no_odds(feats)
    return np.array([[feats[c] for c in FEATURE_COLS_NO_ODDS]], dtype=np.float32)


def form_badges(team_history, team: str, n: int = 5) -> list[str]:
    """Last-n results from the team's own perspective (oldest first)."""
    hist = team_history.get(team, [])
    mapping = {1: "W", 0: "D", -1: "L"}
    return [mapping.get(r["result"], "?") for r in hist[-n:]]


def last_meeting(team_history, home: str, away: str) -> dict | None:
    """Most recent meeting between the two, oriented as home vs away."""
    best = None
    for team in (home, away):
        for r in team_history.get(team, []):
            if r["opponent"] == (away if team == home else home) and (
                best is None or r["date"] > best[0]
            ):
                best = (r["date"], team, r)
    if best is None:
        return None
    _, entry_team, r = best
    if entry_team == home:
        hg, ag = r["gf"], r["ga"]
    else:
        hg, ag = r["ga"], r["gf"]
    return {
        "date": str(r["date"].date() if hasattr(r["date"], "date") else r["date"]),
        "home_goals": int(hg),
        "away_goals": int(ag),
    }


def predict_one(home: str, away: str, date, elo, margin_elo, team_history, imputer, model,
                league: str | None = None, with_scoreline: bool = True,
                serving_stack=None) -> dict:
    feats = featurize_fixture(home, away, date, elo, margin_elo, team_history)
    x = vectorize(feats)
    probs = model.predict_proba(imputer.transform(x))[0]
    # Optional blend + calibration (served once retrained; identity otherwise).
    if serving_stack is None:
        try:
            lr, scaler, weight, cal = load_serving_stack()
        except Exception:
            lr, scaler, weight, cal = None, None, 1.0, None
    else:
        lr, scaler, weight, cal = serving_stack
    blended_by = "xgb"
    if lr is not None and scaler is not None and weight < 1.0:
        try:
            lr_probs = lr.predict_proba(scaler.transform(imputer.transform(x)))[0]
            probs = weight * probs + (1 - weight) * lr_probs
            blended_by = f"blend(w={weight:.2f})"
        except Exception:
            pass
    if cal is not None:
        try:
            probs = apply_calibrators(probs.reshape(1, -1), cal)[0]
            blended_by += "+cal"
        except Exception:
            pass
    # Provisional: shift by who is missing, where a live availability snapshot exists (EPL).
    from .injury_adjust import adjust

    probs, availability = adjust(probs, home, away, date)
    if availability:
        blended_by += "+inj"
    idx = int(np.argmax(probs))
    gate = apply_honesty_gate(probs)
    scoreline = score_for_fixture(home, away, date, league, INV_TARGET_MAP[idx], gate["call"]) if with_scoreline else None
    return {
        "home": home,
        "away": away,
        "probabilities": {"H": float(probs[0]), "D": float(probs[1]), "A": float(probs[2])},
        "prediction": INV_TARGET_MAP[idx],
        "confidence": float(np.max(probs)),
        "gate": gate,
        "form": {home: form_badges(team_history, home), away: form_badges(team_history, away)},
        "h2h": last_meeting(team_history, home, away),
        "scoreline": scoreline,
        "features": feats,
        "served_by": blended_by,
        "availability": availability,
    }


def score_for_fixture(home: str, away: str, date, league: str | None,
                      xgb_prediction: str, gate_call: bool) -> dict | None:
    """Dixon-Coles scoreline pick, conditional on the XGB call. None when the
    league can't be resolved (manual entry of unknown teams)."""
    from .goals import (
        cached_matches,
        predict_scorelines,
        select_scoreline,
        team_league_map,
    )

    lg = league or team_league_map().get(home) or team_league_map().get(away)
    if lg is None:
        return None
    try:
        sc = predict_scorelines(home, away, lg, date, cached_matches())
    except ValueError:
        return None
    return select_scoreline(sc, xgb_prediction, gate_call)


def apply_honesty_gate(probs) -> dict:
    """Step-3 honesty gate: stamp a call only at/above MIN_CONFIDENCE."""
    probs = np.asarray(probs, dtype=float)
    idx = int(np.argmax(probs))
    confidence = float(np.max(probs))
    call = confidence >= MIN_CONFIDENCE
    return {
        "call": bool(call),
        "label": f"MODEL CALLS {INV_TARGET_MAP[idx]}" if call else "TOO CLOSE TO CALL",
        "threshold": MIN_CONFIDENCE,
    }
