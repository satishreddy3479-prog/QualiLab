"""Tests for ARIMA/SARIMA, Winters' Method, Seasonal Decomposition, and Cross-Correlation (CCF)."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def _seasonal_series(n: int = 36, period: int = 12) -> list[float]:
    return [
        round(50.0 + 0.8 * t + 8.0 * math.sin(2.0 * math.pi * t / period) + 1.5 * math.cos(t), 4)
        for t in range(1, n + 1)
    ]


def test_arima_sarima_and_validation():
    vals = _seasonal_series(36, 12)
    res = client.post(
        "/api/timeseries/arima",
        json={
            "variable_name": "Demand",
            "values": vals,
            "p": 1,
            "d": 1,
            "q": 0,
            "P": 1,
            "D": 0,
            "Q": 0,
            "s": 12,
            "include_constant": False,
            "forecast_horizon": 3,
            "confidence": 0.95,
        },
    )
    assert res.status_code == 200
    d = res.json()
    assert len(d["parameters"]) >= 2
    assert all("se_coef" in r and "t_value" in r and "p_value" in r for r in d["parameters"])
    assert len(d["ljung_box"]) >= 1
    assert d["ljung_box"][0]["df"] == d["ljung_box"][0]["lag"] - 2
    assert len(d["forecasts"]) == 3
    assert all(d["forecast_ci_low"][i] < d["forecasts"][i] < d["forecast_ci_high"][i] for i in range(3))

    # Reject missing * values and invalid seasonal period
    assert client.post("/api/timeseries/arima", json={"variable_name": "D", "values": [1, "*", 3, 4, 5, 6, 7, 8, 9, 10]}).status_code == 422
    assert client.post("/api/timeseries/arima", json={"variable_name": "D", "values": vals, "P": 1, "s": 0}).status_code == 422


def test_winters_additive_and_multiplicative():
    vals = _seasonal_series(24, 4)
    r_add = client.post(
        "/api/timeseries/winters",
        json={"variable_name": "Sales", "values": vals, "seasonal_period": 4, "seasonal_type": "add", "forecast_horizon": 4},
    )
    assert r_add.status_code == 200
    da = r_add.json()
    assert len(da["forecasts"]) == 4
    assert 0.0 <= da["level_weight"] <= 1.0
    assert da["accuracy"]["mad"] >= 0.0

    r_mul = client.post(
        "/api/timeseries/winters",
        json={"variable_name": "Sales", "values": vals, "seasonal_period": 4, "seasonal_type": "mul", "forecast_horizon": 2},
    )
    assert r_mul.status_code == 200 and len(r_mul.json()["forecasts"]) == 2

    # Multiplicative must reject <= 0 values with 422
    bad_mul = client.post(
        "/api/timeseries/winters",
        json={"variable_name": "Sales", "values": [0.0 if i == 3 else v for i, v in enumerate(vals)], "seasonal_period": 4, "seasonal_type": "mul"},
    )
    assert bad_mul.status_code == 422


def test_seasonal_decomposition():
    vals = _seasonal_series(24, 4)
    r_add = client.post(
        "/api/timeseries/decomposition",
        json={"variable_name": "Sales", "values": vals, "seasonal_period": 4, "model": "additive"},
    )
    assert r_add.status_code == 200
    da = r_add.json()
    assert len(da["seasonal_indices"]) == 4
    assert math.isclose(sum(s["index"] for s in da["seasonal_indices"]), 0.0, abs_tol=1e-6)
    assert len(da["seasonally_adjusted"]) == 24

    r_mul = client.post(
        "/api/timeseries/decomposition",
        json={"variable_name": "Sales", "values": vals, "seasonal_period": 4, "model": "multiplicative"},
    )
    assert r_mul.status_code == 200
    assert math.isclose(sum(s["index"] for s in r_mul.json()["seasonal_indices"]) / 4.0, 1.0, abs_tol=1e-2)


def test_cross_correlation_ccf():
    # X leads Y by 1 time step: Y[t] = X[t-1] -> strong positive peak at lag -1
    x = [1.0, 2.0, 5.0, 1.0, 0.5, 4.0, 6.0, 2.0, 1.0, 3.0, 7.0, 2.0, 1.0, 4.0]
    y = [0.5, 1.0, 2.0, 5.0, 1.0, 0.5, 4.0, 6.0, 2.0, 1.0, 3.0, 7.0, 2.0, 1.0]
    res = client.post(
        "/api/timeseries/ccf",
        json={"x_name": "Input", "y_name": "Output", "x_values": x, "y_values": y, "max_lag": 4},
    )
    assert res.status_code == 200
    d = res.json()
    row_map = {r["lag"]: r["ccf"] for r in d["rows"]}
    assert len(row_map) == 9  # -4..+4
    assert row_map[-1] > 0.75
    assert d["bound_95"] > 0.0

    assert client.post("/api/timeseries/ccf", json={"x_values": [1, 2, 3], "y_values": [1, 2]}).status_code == 422
