"""Tests for GLM (Type III SS), Nested ANOVA, MANOVA, Ordinal/Nominal Logistic, ODR, and PLS."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def test_glm_type3_ss_and_validation():
    # Unbalanced 2-factor GLM with covariate
    res = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Yield",
            "response": [10, 12, 15, 18, 22, 25, 20, 24, 28, "*"],
            "factor_names": ["Temp", "Catalyst"],
            "factor_columns": [
                ["Low", "Low", "Low", "Low", "High", "High", "High", "High", "High", "Low"],
                ["A", "A", "B", "B", "A", "A", "B", "B", "B", "A"],
            ],
            "covariate_names": ["Pressure"],
            "covariate_columns": [[1.0, 1.2, 1.5, 1.8, 2.0, 2.3, 1.9, 2.2, 2.5, 1.0]],
            "include_interactions": True,
        },
    )
    assert res.status_code == 200
    d = res.json()
    assert d["n"] == 9 and d["n_missing"] == 1
    sources = [r["source"] for r in d["anova_table"]]
    assert "Temp" in sources and "Catalyst" in sources and "Pressure" in sources
    assert "Temp * Catalyst" in sources
    assert d["model_summary"]["r_sq"] > 80.0

    # 422 when single factor level
    bad = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Y",
            "response": [1, 2, 3, 4],
            "factor_names": ["F"],
            "factor_columns": [["A", "A", "A", "A"]],
        },
    )
    assert bad.status_code == 422


def test_nested_anova_type3_and_variance_components():
    # Repeated child batch labels ("1", "2") nested inside Op1 and Op2
    res = client.post(
        "/api/anova/nested",
        json={
            "response_name": "Thickness",
            "response": [10, 11, 14, 15, 20, 21, 24, 25],
            "factor_names": ["Operator", "Batch"],
            "factor_columns": [
                ["Op1", "Op1", "Op1", "Op1", "Op2", "Op2", "Op2", "Op2"],
                ["1", "1", "2", "2", "1", "1", "2", "2"],
            ],
        },
    )
    assert res.status_code == 200
    d = res.json()
    aov = {r["source"]: r for r in d["anova_table"]}
    assert aov["Operator"]["df"] == 1 and math.isclose(aov["Operator"]["ss"], 200.0, abs_tol=1e-9)
    assert aov["Batch (Operator)"]["df"] == 2 and math.isclose(aov["Batch (Operator)"]["ss"], 32.0, abs_tol=1e-9)
    assert aov["Error"]["df"] == 4 and math.isclose(aov["Error"]["ss"], 2.0, abs_tol=1e-9)

    total_pct = sum(v["pct_total"] for v in d["variance_components"] if v["source"] != "Total")
    assert math.isclose(total_pct, 100.0, abs_tol=1e-6)

    # Distinct child labels B1..B4 should give identical exact nested SS
    res2 = client.post(
        "/api/anova/nested",
        json={
            "response_name": "Thickness",
            "response": [10, 11, 14, 15, 20, 21, 24, 25],
            "factor_names": ["Operator", "Batch"],
            "factor_columns": [
                ["Op1", "Op1", "Op1", "Op1", "Op2", "Op2", "Op2", "Op2"],
                ["B1", "B1", "B2", "B2", "B3", "B3", "B4", "B4"],
            ],
        },
    )
    assert res2.status_code == 200
    aov2 = {r["source"]: r for r in res2.json()["anova_table"]}
    assert aov2["Batch (Operator)"]["df"] == 2 and math.isclose(aov2["Batch (Operator)"]["ss"], 32.0, abs_tol=1e-9)


def test_manova_all_four_criteria():
    res = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [[1, 2, 3, 2, 8, 9, 10, 9], [2, 3, 1, 2, 7, 8, 9, 8]],
            "factor_names": ["Group"],
            "factor_columns": [["G1", "G1", "G1", "G1", "G2", "G2", "G2", "G2"]],
        },
    )
    assert res.status_code == 200
    d = res.json()
    criteria = {c["criterion"]: c for c in d["terms"][0]["criteria"]}
    for name in ("Wilks' Lambda", "Pillai's Trace", "Lawley-Hotelling Trace", "Roy's Largest Root"):
        assert name in criteria
        assert criteria[name]["p_value"] < 0.01

    # Collinear response should fail with 422
    bad = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [[1, 2, 3, 4, 5, 6], [2, 4, 6, 8, 10, 12]],
            "factor_names": ["G"],
            "factor_columns": [["A", "A", "A", "B", "B", "B"]],
        },
    )
    assert bad.status_code == 422


def test_ordinal_and_nominal_logistic_regression():
    resp_ord = ["Low", "Low", "Low", "Med", "Med", "Med", "High", "High", "High", "Low", "Med", "High", "Low", "Med", "High"]
    x1 = [1.0, 1.4, 1.8, 3.0, 3.4, 3.8, 5.1, 5.6, 6.2, 2.0, 3.6, 5.8, 1.5, 4.1, 6.0]
    x2 = [2.1, 1.9, 2.5, 3.2, 2.8, 3.6, 4.9, 5.2, 5.8, 2.4, 3.1, 5.0, 2.0, 3.5, 5.4]

    r_ord = client.post(
        "/api/regression/ordinal-logistic",
        json={"response_name": "Grade", "response": resp_ord, "predictor_names": ["X1", "X2"], "predictors": [x1, x2], "link": "logit"},
    )
    assert r_ord.status_code == 200
    do = r_ord.json()
    assert len(do["levels"]) == 3
    assert do["somers_d"] > 0.7

    # 2 levels should fail with 422
    bad_ord = client.post(
        "/api/regression/ordinal-logistic",
        json={"response_name": "Grade", "response": ["A", "A", "B", "B", "A", "B"], "predictor_names": ["X"], "predictors": [[1, 2, 3, 4, 5, 6]]},
    )
    assert bad_ord.status_code == 422

    # Nominal logistic (overlapping realistic class clusters so MLE converges without separation)
    resp_nom = [
        "Alpha", "Alpha", "Alpha", "Alpha", "Alpha", "Alpha",
        "Beta", "Beta", "Beta", "Beta", "Beta", "Beta",
        "Gamma", "Gamma", "Gamma", "Gamma", "Gamma", "Gamma",
    ]
    nx1 = [1.0, 2.9, 2.2, 1.8, 2.6, 1.2, 2.5, 4.3, 3.1, 4.5, 3.5, 4.1, 1.4, 2.0, 1.7, 2.8, 1.2, 2.3]
    nx2 = [1.0, 1.3, 3.8, 2.1, 1.4, 1.1, 1.2, 1.5, 3.9, 1.1, 2.4, 1.6, 4.2, 4.8, 1.5, 5.1, 4.5, 3.9]
    r_nom = client.post(
        "/api/regression/nominal-logistic",
        json={"response_name": "Class", "response": resp_nom, "predictor_names": ["X1", "X2"], "predictors": [nx1, nx2]},
    )
    assert r_nom.status_code == 200
    dn = r_nom.json()
    assert dn["reference_level"] == "Alpha"
    assert len(dn["logits"]) == 2
    assert dn["llr_p_value"] < 0.05


def test_orthogonal_and_pls_regression():
    x_vals = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
    y_vals = [2.1, 4.0, 5.9, 8.2, 9.8, 12.1, 14.0, 15.9]

    r_yx = client.post("/api/regression/orthogonal", json={"x_name": "X", "y_name": "Y", "x_values": x_vals, "y_values": y_vals, "error_variance_ratio": 1.0})
    r_xy = client.post("/api/regression/orthogonal", json={"x_name": "Y", "y_name": "X", "x_values": y_vals, "y_values": x_vals, "error_variance_ratio": 1.0})
    assert r_yx.status_code == 200 and r_xy.status_code == 200
    # True Orthogonal (Deming delta=1) slope symmetry: slope(Y~X) * slope(X~Y) == 1.0
    assert math.isclose(r_yx.json()["slope"] * r_xy.json()["slope"], 1.0, rel_tol=1e-5)
    assert r_yx.json()["se_slope"] > 0 and r_yx.json()["se_intercept"] > 0
    assert r_yx.json()["residual_variance"] > 0

    r_deming = client.post("/api/regression/orthogonal", json={"x_name": "X", "y_name": "Y", "x_values": x_vals, "y_values": y_vals, "error_variance_ratio": 2.5})
    assert r_deming.status_code == 200 and math.isfinite(r_deming.json()["slope"])

    assert client.post("/api/regression/orthogonal", json={"x_values": x_vals, "y_values": y_vals, "error_variance_ratio": 0.0}).status_code == 422

    # PLS with strongly collinear predictors
    px1 = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0]
    px2 = [2.01, 3.98, 6.02, 7.99, 10.03, 11.97, 14.01, 16.02, 17.98, 20.01]
    px3 = [5.0, 4.2, 6.1, 5.5, 7.0, 6.2, 8.0, 7.1, 9.2, 8.5]
    py = [3.1, 5.8, 9.2, 12.0, 15.1, 17.9, 21.0, 23.8, 27.2, 30.0]

    r_pls = client.post(
        "/api/regression/pls",
        json={"response_name": "Y", "response": py, "predictor_names": ["X1", "X2", "X3"], "predictors": [px1, px2, px3]},
    )
    assert r_pls.status_code == 200
    dp = r_pls.json()
    assert len(dp["selection_table"]) == 3
    assert dp["selection_table"][0]["r_sq_pred"] > 95.0
    # Verify unstandardized equation reproduces fitted[0] cleanly
    c_map = {c["term"]: c["coef"] for c in dp["coefficients"]}
    pred0 = c_map["Constant"] + c_map["X1"] * px1[0] + c_map["X2"] * px2[0] + c_map["X3"] * px3[0]
    assert math.isclose(pred0, dp["fitted"][0], abs_tol=1e-6)
