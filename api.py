"""FastAPI service — fair-play XGB-tuned, no odds.

Endpoints: GET /health, GET /fixtures, POST /predict, GET /evaluate.
Run: uvicorn api:app --reload  (from repo root)
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from functools import lru_cache

import pandas as pd
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.config import LEAGUE_NAMES, MODEL_DIR, TOP_LEAGUE_CODES
from src.inference import (
    build_state_from_historical,
    load_artifacts,
    load_serving_stack,
    predict_one,
    resolve_team,
)
from src.predict_live import fetch_fixtures
from src.ratelimit import check as rate_limit

app = FastAPI(
    title="Football Predictor (fair-play XGB)",
    version="1.0.0",
    # Interactive docs only when explicitly enabled (dev). Prod serves API only.
    docs_url="/docs" if os.getenv("ENABLE_DOCS") == "1" else None,
    redoc_url="/redoc" if os.getenv("ENABLE_DOCS") == "1" else None,
)

if os.getenv("SENTRY_DSN"):
    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration

    sentry_sdk.init(
        dsn=os.getenv("SENTRY_DSN"),
        integrations=[FastApiIntegration()],
        traces_sample_rate=0.1,
        send_default_pii=False,
    )

ALLOWED_ORIGINS = [o for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o]
if "ALLOWED_ORIGINS" not in os.environ:
    print("WARNING: ALLOWED_ORIGINS unset — CORS allows only http://localhost:3000. "
          "Set it to your web origin in production.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class PredictRequest(BaseModel):
    home: str = Field(min_length=2)
    away: str = Field(min_length=2)
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).date().isoformat(),
                      description="ISO date; predictions use history strictly before it")

class PredictResponse(BaseModel):
    home: str
    away: str
    prediction: str
    confidence: float
    pH: float
    pD: float
    pA: float
    model: str
    call: bool
    call_label: str
    form_home: list[str]
    form_away: list[str]
    h2h: dict | None
    scoreline: dict | None
    resolved: dict | None = None


@lru_cache(maxsize=1)
def _state():
    elo, melo, hist = build_state_from_historical()
    imp, model, name = load_artifacts()
    try:
        stack = load_serving_stack()
    except Exception:
        stack = (None, None, 1.0, None)
    return elo, melo, hist, imp, model, name, stack


@lru_cache(maxsize=2)
def _history_before(date: str):
    return build_state_from_historical(as_of=date)


@app.post("/reload")
def reload(authorization: str | None = Header(default=None)):
    """Drop all in-memory state (model, history, goals caches) so the next
    request rebuilds from disk. Call after make refresh / retrain instead of
    restarting the process.

    Gated: requires RELOAD_TOKEN env set server-side, presented as
    `Authorization: Bearer <token>`. No token configured -> 403 (fail closed).
    """
    import hmac

    expected = os.getenv("RELOAD_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=403, detail="reload disabled: RELOAD_TOKEN not configured")
    presented = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(presented, expected):
        raise HTTPException(status_code=403, detail="bad reload token")
    from src.goals import cached_matches, team_league_map

    _state.cache_clear()
    _history_before.cache_clear()
    cached_matches.cache_clear()
    team_league_map.cache_clear()
    return {"status": "reloaded"}


@app.get("/health")
def health():
    _, _, _, _, _, name, stack = _state()
    reg_path = MODEL_DIR / "model_registry.json"
    registry = {}
    if reg_path.exists():
        import json

        registry = json.loads(reg_path.read_text())
    _, _, weight, cal = stack if stack else (None, None, 1.0, None)
    return {
        "status": "ok",
        "model": name,
        "features": registry.get("n_features", len(registry.get("features", [])) or None),
        "fair_play": True,
        "metrics": registry.get("metrics", {}),
        "serving": {
            "ensemble_weight": registry.get("ensemble", {}).get("xgb_weight", weight),
            "calibrated": cal is not None,
        },
    }


@app.get("/fixtures")
def fixtures(request: Request):
    rate_limit(request, "fixtures")
    df = fetch_fixtures()
    source = df.attrs.get("source", "none")
    network_ok = df.attrs.get("network_ok", False)
    if df.empty:
        if not network_ok and source == "none":
            # Genuinely unknown: upstream unreachable AND no local cache.
            raise HTTPException(status_code=502, detail="fixtures source unreachable and no local cache")
        return {"fixtures": [], "source": source,
                "note": "offseason — use POST /predict with manual teams"}
    out = []
    for _, r in df.iterrows():
        code = r.get("Div", "?")
        row = {
            "date": str(r.get("Date", "")),
            "league": code,
            "league_name": LEAGUE_NAMES.get(code, code),
            "home": r.get("HomeTeam", ""),
            "away": r.get("AwayTeam", ""),
        }
        rnd = r.get("Round", "")
        if isinstance(rnd, str) and rnd.strip():
            row["round"] = rnd.strip()
        out.append(row)
    return {"fixtures": out, "source": source}


_TOP_CACHE: dict = {"key": None, "at": 0.0, "picks": None}
_TOP_TTL_S = 600


def _this_week(df: pd.DataFrame) -> pd.DataFrame:
    """Fixtures of the nearest upcoming week: dates clustered on gaps > 4 days
    (same rule as the web app), first cluster starting today or later."""
    if df.empty:
        return df
    d = df.copy()
    d["_date"] = pd.to_datetime(d["Date"], errors="coerce")
    d = d.dropna(subset=["_date"]).sort_values("_date")
    if d.empty:
        return d
    week_id = (d["_date"].diff().dt.days.fillna(0) > 4).cumsum()
    today = pd.Timestamp(datetime.now(timezone.utc).date())
    starts = d.groupby(week_id)["_date"].min()
    upcoming = starts[starts >= today]
    wid = upcoming.index[0] if len(upcoming) else starts.index[-1]
    return d[week_id == wid]


def _compute_top_picks() -> None:
    """One model pass over this week's fixtures; fills _TOP_CACHE."""
    import time

    week = _this_week(fetch_fixtures())
    if week.empty:
        _TOP_CACHE.update(key=(None, None), at=time.monotonic(), picks=[])
        return
    key = (str(week["_date"].min().date()), str(week["_date"].max().date()))
    elo, melo, hist, imp, model, name, stack = _state()
    picks = []
    for _, r in week.iterrows():
        rh, ra = resolve_team(r["HomeTeam"], hist), resolve_team(r["AwayTeam"], hist)
        if not rh["team"] or not ra["team"] or rh["team"] == ra["team"]:
            continue
        date = r["_date"].strftime("%Y-%m-%d")
        try:
            p = predict_one(rh["team"], ra["team"], date, elo, melo, hist, imp, model,
                            with_scoreline=False, serving_stack=stack)
        except Exception:  # noqa: BLE001 — one bad row must not sink the list
            continue
        code = r.get("Div", "?")
        picks.append({
            "date": date,
            "league": code,
            "league_name": LEAGUE_NAMES.get(code, code),
            "home": p["home"],
            "away": p["away"],
            "prediction": p["prediction"],
            "confidence": p["confidence"],
            "pH": p["probabilities"]["H"],
            "pD": p["probabilities"]["D"],
            "pA": p["probabilities"]["A"],
            "call": p["gate"]["call"],
        })
    picks.sort(key=lambda x: x["confidence"], reverse=True)
    _TOP_CACHE.update(key=key, at=time.monotonic(), picks=picks)


@app.on_event("startup")
def _warm_top_picks() -> None:
    """Build model state + this week's picks in the background at boot, so the
    first visitor doesn't wait for the cold model pass. (TestClient without a
    context manager doesn't run startup events, so tests stay deterministic.)"""
    import threading

    def run():
        try:
            _compute_top_picks()
        except Exception as e:  # noqa: BLE001 — warm-up is best effort
            print(f"top-picks warm-up skipped: {e}")

    threading.Thread(target=run, daemon=True).start()


@app.get("/top-picks")
def top_picks(request: Request, n: int = 10):
    """The model's most confident calls among this week's fixtures.

    'Most confident' is not 'certain': each pick carries its probabilities so
    the client can show how often calls at that confidence came true.
    Cached for 10 minutes; warmed at startup.
    """
    import time

    rate_limit(request, "top-picks")
    n = max(1, min(int(n), 100))
    if _TOP_CACHE["picks"] is None or time.monotonic() - _TOP_CACHE["at"] > _TOP_TTL_S:
        _compute_top_picks()
    start, end = _TOP_CACHE["key"]
    if start is None:
        return {"picks": [], "week": None, "note": "no fixtures this week"}
    picks = _TOP_CACHE["picks"]
    return {"picks": picks[:n], "considered": len(picks), "week": {"start": start, "end": end}}


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest, request: Request):
    rate_limit(request, "predict")
    if req.home.strip().lower() == req.away.strip().lower():
        raise HTTPException(status_code=422, detail="home and away must differ")
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", req.date):
            raise ValueError("expected ISO date")
        as_of = pd.Timestamp(datetime.strptime(req.date, "%Y-%m-%d"))
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="date must be ISO YYYY-MM-DD")
    today = pd.Timestamp(datetime.now(timezone.utc).date())
    if not (pd.Timestamp("2015-08-01") <= as_of <= today + pd.Timedelta(days=30)):
        raise HTTPException(
            status_code=422,
            detail="date out of supported range (2015-08-01 to 30 days ahead)",
        )
    elo, melo, hist, imp, model, name, stack = _state()
    rh = resolve_team(req.home, hist)
    ra = resolve_team(req.away, hist)
    for r_ in (rh, ra):
        if r_["team"] is None:
            detail = f"unknown team '{r_['from']}'"
            if r_["suggestion"]:
                detail += f" — did you mean '{r_['suggestion']}'?"
            raise HTTPException(status_code=404, detail=detail)
    if rh["team"] == ra["team"]:
        raise HTTPException(status_code=422, detail="both names resolve to the same team")
    # Elo must be replayed as well as form: truncating team histories alone
    # would leave future results embedded in the strength ratings.
    if any(rows and rows[-1]["date"] >= as_of for rows in hist.values()):
        elo, melo, hist = _history_before(req.date)
    try:
        r = predict_one(rh["team"], ra["team"], req.date, elo, melo, hist, imp, model,
                        serving_stack=stack)
    except Exception as e:  # noqa: BLE001 — any model failure becomes a 400, never a 500 trace
        raise HTTPException(status_code=400, detail=str(e))
    p = r["probabilities"]
    g = r["gate"]
    resolved = {}
    for key, rr in (("home", rh), ("away", ra)):
        if rr["method"] != "exact":
            resolved[key] = {"from": rr["from"], "to": rr["team"], "via": rr["method"]}
    return PredictResponse(
        home=r["home"],
        away=r["away"],
        prediction=r["prediction"],
        confidence=r["confidence"],
        pH=p["H"],
        pD=p["D"],
        pA=p["A"],
        model=name,
        call=g["call"],
        call_label=g["label"],
        form_home=r["form"][r["home"]],
        form_away=r["form"][r["away"]],
        h2h=r["h2h"],
        scoreline=r["scoreline"],
        resolved=resolved or None,
    )


@app.get("/season-record")
def season_record():
    import pandas as pd

    from src.score_live import RECORD_FILE, metrics

    if not RECORD_FILE.exists():
        raise HTTPException(status_code=404, detail="run python -m src.score_live first")
    df = pd.read_csv(RECORD_FILE)
    m = metrics(df)
    recent = df.tail(10)[["Date", "League", "Home", "Away", "Prediction", "Confidence",
                          "Actual", "Correct", "Source"]].to_dict(orient="records")
    sources = df["Source"].value_counts().to_dict() if "Source" in df.columns else {}
    return {
        "tally": {k: m[k] for k in ("n", "acc", "log_loss", "brier")},
        "sources": {"live": int(sources.get("live", 0)), "backfill": int(sources.get("backfill", 0))},
        "per_league": m["per_league"],
        "buckets": m["buckets"],
        "recent": recent,
        "disclaimer": "Backfill = point-in-time replay, labeled; live calls take over from ship date.",
    }


@app.get("/simulation")
def simulation(league: str = "E0"):
    import json

    from src.simulate import OUTPUT_FILE as SIM_FILE

    if league not in TOP_LEAGUE_CODES:
        raise HTTPException(status_code=422, detail="unknown league")
    if not SIM_FILE.exists():
        raise HTTPException(status_code=404, detail="run python -m src.simulate first")
    data = json.loads(SIM_FILE.read_text())
    return data["leagues"][league]


@app.get("/evaluate")
def evaluate():
    import json

    eval_path = MODEL_DIR / "evaluation.json"
    if not eval_path.exists():
        raise HTTPException(status_code=404, detail="run python -m src.evaluate first")
    data = json.loads(eval_path.read_text())
    return {
        "test_set_size": data.get("test_set_size"),
        "naive": data.get("naive"),
        "prod_tuned": data.get("prod_tuned"),
        "served": data.get("served"),
        "bookmaker": data.get("bookmaker"),
        "disclaimer": "Research demo, not betting advice.",
    }
