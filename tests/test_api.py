"""End-to-end API contract and validation tests for FastAPI backend."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_descriptive_and_validation_error():
    ok = client.post(
        "/api/stat/descriptive",
        json={"variable_name": "C1", "values": [10, 12, "*", 14, 16]},
    )
    assert ok.status_code == 200
    row = ok.json()["rows"][0]
    assert row["n"] == 4
    assert row["n_missing"] == 1
    assert math.isclose(row["mean"], 13.0, abs_tol=1e-12)

    bad = client.post(
        "/api/stat/descriptive",
        json={"variable_name": "C1", "values": [10, "invalid_str", 14]},
    )
    assert bad.status_code == 422
    assert "non-numeric" in bad.json()["detail"].lower()


def test_capability_sixpack_and_gage_rr_endpoints():
    vals = [
        10.1, 10.0, 9.9, 10.2,
        10.0, 10.1, 10.0, 9.9,
        10.2, 10.1, 10.0, 10.1,
        9.9, 10.0, 10.1, 10.0,
    ]
    res = client.post(
        "/api/capability/sixpack",
        json={"variable_name": "Bore", "values": vals, "lsl": 9.5, "usl": 10.5, "subgroup_size": 4},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["capability"]["potential_within"]["cp"] > 1.0

    # Invalid USL <= LSL must fail with 422
    bad_cap = client.post(
        "/api/capability/normal",
        json={"variable_name": "Bore", "values": vals, "lsl": 10.5, "usl": 9.5},
    )
    assert bad_cap.status_code == 422
