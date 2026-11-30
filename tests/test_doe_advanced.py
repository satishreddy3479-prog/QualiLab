"""Tests for Mixture Designs (Simplex Lattice / Centroid, Scheffe) and Constrained D-Optimal DOE."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def test_mixture_simplex_lattice_centroid_and_scheffe_analysis():
    # Simplex Centroid (3 components -> 2^3 - 1 = 7 base points) + 3 axial check blends = 10 runs
    r_sc = client.post(
        "/api/doe/create-mixture",
        json={
            "component_names": ["Resin", "Hardener", "Filler"],
            "design_kind": "simplex-centroid",
            "total_amount": 100.0,
            "augment_axial": True,
        },
    )
    assert r_sc.status_code == 200
    dsc = r_sc.json()
    assert dsc["n_runs"] == 10
    cols = {c["name"]: c["values"] for c in dsc["columns"]}
    # Verify every row sums to 100.0
    for i in range(10):
        assert math.isclose(cols["Resin"][i] + cols["Hardener"][i] + cols["Filler"][i], 100.0, abs_tol=1e-4)

    # Simplex Lattice (q=3, degree=2 -> C(3+2-1, 2) = 6 points)
    r_sl = client.post(
        "/api/doe/create-mixture",
        json={"component_names": ["A", "B", "C"], "design_kind": "simplex-lattice", "lattice_degree": 2},
    )
    assert r_sl.status_code == 200 and r_sl.json()["n_runs"] == 6

    # Generate true quadratic Scheffe response on proportions x1,x2,x3:
    # y = 10*x1 + 20*x2 + 15*x3 + 40*x1*x2 + 10*x1*x3 + 5*x2*x3 + small noise
    x1 = [v / 100.0 for v in cols["Resin"]]
    x2 = [v / 100.0 for v in cols["Hardener"]]
    x3 = [v / 100.0 for v in cols["Filler"]]
    noise = [0.1, -0.1, 0.05, -0.05, 0.08, -0.08, 0.04, -0.04, 0.02, -0.02]
    resp = [
        10 * a + 20 * b + 15 * c + 40 * a * b + 10 * a * c + 5 * b * c + e
        for a, b, c, e in zip(x1, x2, x3, noise)
    ]

    r_ana = client.post(
        "/api/doe/analyze-mixture",
        json={
            "response_name": "Strength",
            "response": resp,
            "component_names": ["Resin", "Hardener", "Filler"],
            "components": [cols["Resin"], cols["Hardener"], cols["Filler"]],
            "model": "quadratic",
            "optimize_goal": "maximize",
        },
    )
    assert r_ana.status_code == 200
    da = r_ana.json()
    assert da["model_summary"]["r_sq"] > 99.0
    coef_map = {c["term"]: c["coef"] for c in da["coefficients"]}
    assert math.isclose(coef_map["Resin*Hardener"], 40.0, abs_tol=1.0)
    opt = da["optimizer"]
    assert opt is not None and opt["predicted_response"] > 23.0

    # Reject rows that don't sum to constant total -> 422
    bad_mix = client.post(
        "/api/doe/analyze-mixture",
        json={
            "response_name": "Y",
            "response": [10, 12, 14, 16, 18],
            "component_names": ["A", "B"],
            "components": [[1, 0, 0.5, 0.2, 0.8], [0, 1, 0.5, 0.2, 0.2]],  # row 4 sums to 0.4 != 1.0
            "model": "linear",
        },
    )
    assert bad_mix.status_code == 422


def test_constrained_d_optimal_doe():
    # 3 factors with bounds [0, 100] and linear constraint x1 + x2 <= 120, x3 >= 10 -> x1 + x2 + x3 <= 180
    res = client.post(
        "/api/doe/create-optimal",
        json={
            "factor_names": ["Temp", "Press", "Time"],
            "lows": [100.0, 10.0, 5.0],
            "highs": [200.0, 50.0, 25.0],
            "n_runs": 10,
            "model": "interactions",
            "constraints": [
                {"coefs": [1.0, 2.0, 0.0], "sense": "<=", "rhs": 260.0},
                {"coefs": [0.0, 1.0, 1.0], "sense": ">=", "rhs": 25.0},
            ],
            "seed": 42,
        },
    )
    assert res.status_code == 200
    d = res.json()
    assert d["n_runs"] == 10 and d["n_parameters"] == 7
    assert d["g_efficiency_pct"] > 30.0
    cols = {c["name"]: c["values"] for c in d["columns"]}
    # Verify every selected run satisfies BOTH linear constraints!
    for i in range(10):
        t, p, tm = cols["Temp"][i], cols["Press"][i], cols["Time"][i]
        assert t + 2.0 * p <= 260.0 + 1e-4
        assert p + tm >= 25.0 - 1e-4

    # Infeasible constraint -> 422
    bad_inf = client.post(
        "/api/doe/create-optimal",
        json={
            "factor_names": ["X1", "X2"],
            "lows": [10.0, 10.0],
            "highs": [20.0, 20.0],
            "n_runs": 6,
            "model": "linear",
            "constraints": [{"coefs": [1.0, 1.0], "sense": "<=", "rhs": 5.0}],
        },
    )
    assert bad_inf.status_code == 422
