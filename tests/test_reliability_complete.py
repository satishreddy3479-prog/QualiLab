"""Tests for Cox PH, Probit (Fieller Fiducial CI), Life Regression, ALT, and Warranty."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def test_cox_ph_regression():
    # Non-monotone realistic right-censored survival data so MLE converges cleanly
    times = [12, 18, 25, 30, 35, 42, 48, 55, 62, 70, 80, 95, 110, 125]
    censor = [1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0]
    age = [65, 52, 62, 45, 58, 49, 42, 55, 48, 39, 44, 36, 41, 32]
    dose = [10, 25, 15, 30, 22, 18, 35, 28, 42, 38, 50, 48, 60, 55]

    res = client.post(
        "/api/reliability/cox",
        json={
            "time_name": "Days",
            "times": times,
            "censor": censor,
            "predictor_names": ["Age", "Dose"],
            "predictors": [age, dose],
            "ties": "breslow",
        },
    )
    assert res.status_code == 200
    d = res.json()
    assert d["n_events"] == 10 and d["n_censored"] == 4
    assert len(d["coefficients"]) == 2
    assert all(c["hazard_ratio"] > 0 and "z_score" in c and "p_value" in c for c in d["coefficients"])
    assert 0.5 <= d["c_index"] <= 1.0

    # Zero-time or invalid censor -> 422
    assert client.post(
        "/api/reliability/cox",
        json={"times": [0, 10, 20, 30, 40], "predictors": [[1, 2, 3, 4, 5]], "predictor_names": ["X"]},
    ).status_code == 422


def test_probit_analysis_with_fiducial_ci():
    stress = [10, 20, 30, 40, 50, 60]
    events = [2, 5, 12, 20, 26, 29]
    trials = [30, 30, 30, 30, 30, 30]

    res = client.post(
        "/api/reliability/probit",
        json={"stress_name": "Voltage", "stress": stress, "events": events, "trials": trials, "confidence": 0.95},
    )
    assert res.status_code == 200
    d = res.json()
    assert d["n_events"] == sum(events) and d["n_total_trials"] == 180
    assert 30.0 < d["mean_tolerance"] < 40.0  # LD50 near ~34
    p50 = [r for r in d["percentiles"] if r["percent"] == 50][0]
    assert p50["fiducial_ci_low"] < p50["stress_estimate"] < p50["fiducial_ci_high"]

    assert client.post("/api/reliability/probit", json={"stress": [1, 2, 3], "events": [5, 1, 1], "trials": [3, 3, 3]}).status_code == 422


def test_life_regression_and_accelerated_life_testing():
    # Temperature (°C) accelerated life test data
    temps = [85, 85, 85, 85, 105, 105, 105, 105, 125, 125, 125, 125]
    times = [2400, 3100, 3600, 4200, 820, 950, 1200, 1450, 240, 310, 380, 450]
    censor = [1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 1]

    for dist in ("weibull", "lognormal", "exponential"):
        r_lr = client.post(
            "/api/reliability/life-regression",
            json={
                "time_name": "Hours",
                "times": times,
                "censor": censor,
                "predictor_names": ["Temp"],
                "predictors": [temps],
                "distribution": dist,
            },
        )
        assert r_lr.status_code == 200
        dl = r_lr.json()
        assert dl["n_failed"] == 9 and dl["n_censored"] == 3
        assert dl["coefficients"][1]["coef"] < 0  # higher temperature reduces life

    r_alt = client.post(
        "/api/reliability/alt",
        json={
            "time_name": "Hours",
            "stress_name": "TempC",
            "times": times,
            "stress": temps,
            "use_stress": 55.0,
            "censor": censor,
            "relationship": "arrhenius",
            "distribution": "weibull",
        },
    )
    assert r_alt.status_code == 200
    da = r_alt.json()
    b50 = [r for r in da["use_stress_percentiles"] if r["percent"] == 50][0]["life_at_use_stress"]
    assert b50 > 5000.0  # Extrapolated life at 55°C much longer than at 85-125°C

    assert client.post(
        "/api/reliability/alt",
        json={"times": times, "stress": temps, "use_stress": -300.0, "relationship": "arrhenius"},
    ).status_code == 422


def test_warranty_analysis():
    times = [3, 5, 7, 8, 10, 11, 12, 12, 12, 12, 12, 12]
    censor = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]

    res = client.post(
        "/api/reliability/warranty",
        json={
            "time_name": "Months",
            "times": times,
            "censor": censor,
            "units_at_risk": 1000,
            "warranty_periods": 12,
            "distribution": "weibull",
            "cost_per_failure": 250.0,
        },
    )
    assert res.status_code == 200
    dw = res.json()
    assert len(dw["predictions"]) == 12
    assert dw["predictions"][-1]["expected_cumulative_failures"] > dw["predictions"][0]["expected_cumulative_failures"]
    assert math.isclose(
        dw["predictions"][-1]["expected_cumulative_cost"],
        dw["predictions"][-1]["expected_cumulative_failures"] * 250.0,
        rel_tol=1e-9,
    )
    assert client.post("/api/reliability/warranty", json={"times": times, "units_at_risk": 0, "warranty_periods": 6}).status_code == 422
