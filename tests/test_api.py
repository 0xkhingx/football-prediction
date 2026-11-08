"""API contract tests."""
from fastapi.testclient import TestClient

from api import app

client = TestClient(app)


def test_health_serves_registry_pin():
    import json

    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    reg = json.load(open("models/model_registry.json"))
    assert body["model"] == reg["model_file"]
    assert body["fair_play"] is True
    assert body["features"] == reg["n_features"]


def test_predict_roundtrip():
    r = client.post("/predict", json={"home": "Arsenal", "away": "Chelsea", "date": "2025-08-15"})
    assert r.status_code == 200
    body = r.json()
    assert body["prediction"] in ("H", "D", "A")
    assert abs(body["pH"] + body["pD"] + body["pA"] - 1.0) < 1e-6


def test_predict_rejects_same_team():
    r = client.post("/predict", json={"home": "Arsenal", "away": "Arsenal"})
    assert r.status_code == 422


def test_predict_rejects_non_iso_dates():
    for date in ("09/10/2026", "2026-10-09T00:00:00Z", "2026-02-30"):
        r = client.post("/predict", json={"home": "Arsenal", "away": "Chelsea", "date": date})
        assert r.status_code == 422


def test_predict_historical_response_has_no_future_meeting():
    r = client.post("/predict", json={"home": "Arsenal", "away": "Chelsea", "date": "2020-01-01"})
    assert r.status_code == 200
    assert r.json()["h2h"]["date"] < "2020-01-01"


def test_predict_rejects_unknown_team():
    r = client.post("/predict", json={"home": "Nope FC", "away": "Chelsea"})
    assert r.status_code == 404


def test_evaluate_disclaimer():
    body = client.get("/evaluate").json()
    assert "not betting advice" in body["disclaimer"]


def test_reload_clears_state(monkeypatch):
    monkeypatch.setenv("RELOAD_TOKEN", "s3cret")
    r = client.post("/reload", headers={"Authorization": "Bearer s3cret"})
    assert r.status_code == 200
    assert r.json() == {"status": "reloaded"}
    # Serving still works after reload (state rebuilds lazily).
    assert client.get("/health").status_code == 200


def test_reload_requires_token(monkeypatch):
    import api as api_module

    monkeypatch.setenv("RELOAD_TOKEN", "s3cret")
    assert client.post("/reload").status_code == 403  # no token presented
    assert client.post("/reload", headers={"Authorization": "Bearer wrong"}).status_code == 403
    ok = client.post("/reload", headers={"Authorization": "Bearer s3cret"})
    assert ok.status_code == 200
    assert api_module._state.cache_info().currsize == 0  # cache actually dropped
    assert api_module._history_before.cache_info().currsize == 0
    monkeypatch.delenv("RELOAD_TOKEN", raising=False)


def test_fixtures_contract():
    r = client.get("/fixtures")
    # 200 with fixtures, or 502 when upstream is down AND no local cache.
    assert r.status_code in (200, 502)
    if r.status_code == 200:
        body = r.json()
        assert isinstance(body["fixtures"], list)
        assert body.get("source") in ("live", "local", "none")


def test_simulation_bad_league():
    assert client.get("/simulation", params={"league": "XX"}).status_code == 422


def test_rate_limit_kicks_in():
    from fastapi import HTTPException

    from src import ratelimit
    from src.ratelimit import BURST, check

    class FakeClient:
        host = "rate-test-client"

    class FakeRequest:
        headers = {}
        client = FakeClient()

    ratelimit._windows.clear()
    for _ in range(BURST):
        check(FakeRequest(), "test-route")
    try:
        check(FakeRequest(), "test-route")
        raise AssertionError("expected 429")
    except HTTPException as e:
        assert e.status_code == 429
        assert "Retry-After" in (e.headers or {})
    finally:
        ratelimit._windows.clear()


def test_top_picks_ranked_by_confidence(monkeypatch):
    """Top picks come from this week's fixtures, best-first, capped at n,
    and a fresh cache answers without re-fetching fixtures."""
    import pandas as pd

    import api

    week = pd.DataFrame(
        [
            {"Date": "2099-01-03", "Div": "E0", "HomeTeam": "Arsenal", "AwayTeam": "Chelsea"},
            {"Date": "2099-01-03", "Div": "E0", "HomeTeam": "Liverpool", "AwayTeam": "Fulham"},
            {"Date": "2099-01-04", "Div": "D1", "HomeTeam": "Bayern Munich", "AwayTeam": "Augsburg"},
        ]
    )
    calls = {"n": 0}

    def fake_fetch():
        calls["n"] += 1
        return week

    monkeypatch.setattr(api, "fetch_fixtures", fake_fetch)
    monkeypatch.setattr(api, "_TOP_CACHE", {"key": None, "at": 0.0, "picks": None})
    r = client.get("/top-picks?n=2")
    assert r.status_code == 200
    body = r.json()
    assert body["considered"] == 3
    assert len(body["picks"]) == 2
    confs = [p["confidence"] for p in body["picks"]]
    assert confs == sorted(confs, reverse=True)
    for p in body["picks"]:
        assert abs(p["pH"] + p["pD"] + p["pA"] - 1.0) < 1e-6
    assert body["week"] == {"start": "2099-01-03", "end": "2099-01-04"}
    client.get("/top-picks?n=2")
    assert calls["n"] == 1  # second call served from cache
