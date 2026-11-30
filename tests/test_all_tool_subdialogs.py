"""Comprehensive verification tests for all tool-specific Minitab Sub-Dialogs & Storage vectors."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def _post(path: str, payload: dict) -> dict:
    res = client.post(path, json=payload)
    assert res.status_code == 200, f"{path} failed ({res.status_code}): {res.text}"
    return res.json()


def test_capability_subdialogs_transform_estimate_options():
    vals = [10.1, 10.4, 10.9, 11.2, 11.8, 12.6, 13.5, 14.9, 16.2, 18.0, 10.5, 11.1, 12.0, 13.0, 15.1]

    # Box-Cox optimal transform + Med MR estimate
    bc = _post("/api/capability/normal", {
        "variable_name": "CycleTime",
        "values": vals,
        "lsl": 8.0,
        "usl": 25.0,
        "target": 12.0,
        "subgroup_size": 1,
        "transform": "boxcox",
        "boxcox_mode": "optimal",
        "estimate_method": "med_mr",
        "ci_type": "lower",
        "confidence": 0.90,
        "benchmark_display": "z_bench",
    })
    assert bc["transform_info"]["method"] == "Box-Cox"
    assert len(bc["transformed_values"]) == len(vals)
    assert bc["capability_ci"]["cpk"][1] is None  # lower bound only
    assert bc["capability_ci"]["cpk"][0] is not None
    assert bc["z_bench"]["within"] is not None

    # Johnson transformation handling negative & zero values cleanly
    neg_vals = [-2.5, -1.2, -0.4, 0.0, 0.3, 0.8, 1.5, 2.7, 4.1, 6.3, 8.9, 12.0]
    jh = _post("/api/capability/normal", {
        "variable_name": "Shift",
        "values": neg_vals,
        "lsl": -4.0,
        "usl": 15.0,
        "subgroup_size": 1,
        "transform": "johnson",
    })
    assert jh["transform_info"]["method"] == "Johnson"
    assert len(jh["transformed_values"]) == len(neg_vals)

    # Subgroup estimate methods: Rbar vs Sbar vs Pooled + Historical StDev
    sg_vals = [10.1, 10.3, 10.2, 10.4, 10.0, 10.5, 10.2, 10.1, 10.6, 10.4, 10.2, 10.3]
    r_sbar = _post("/api/capability/normal", {
        "variable_name": "Dia",
        "values": sg_vals,
        "lsl": 9.0,
        "usl": 11.0,
        "subgroup_size": 3,
        "estimate_method": "sbar",
    })
    r_pool = _post("/api/capability/normal", {
        "variable_name": "Dia",
        "values": sg_vals,
        "lsl": 9.0,
        "usl": 11.0,
        "subgroup_size": 3,
        "estimate_method": "pooled",
    })
    assert r_sbar["sigma_within"] > 0
    assert r_pool["sigma_within"] > 0
    assert abs(r_sbar["sigma_within"] - r_pool["sigma_within"]) > 1e-6

    # Sixpack passes transform + enabled_tests
    sp = _post("/api/capability/sixpack", {
        "variable_name": "CycleTime",
        "values": vals,
        "lsl": 8.0,
        "usl": 25.0,
        "subgroup_size": 1,
        "transform": "boxcox",
        "enabled_tests": [1, 2],
    })
    assert sp["capability"]["transform_info"]["method"] == "Box-Cox"


def test_spc_control_chart_subdialog_tabs():
    vals = [50.0, 50.2, 49.9, 50.1, 50.3, 55.0, 55.2, 54.8, 55.1, 55.3, 54.9, 55.0]
    stages = ["Before"] * 5 + ["After"] * 7

    # Staged I-MR + custom Nelson K + MSSD
    imr = _post("/api/spc/imr", {
        "variable_name": "Temp",
        "values": vals,
        "estimate_method": "mssd",
        "enabled_tests": [1, 2],
        "nelson_k": {1: 2.0, 2: 5},
        "stage_col": stages,
    })
    assert len(imr["stages"]) == 2
    assert imr["stages"][0]["stage"] == "Before"
    assert imr["stages"][1]["stage"] == "After"
    assert len(imr["individuals"]["cl_series"]) == len(vals)
    assert imr["individuals"]["cl_series"][0] < imr["individuals"]["cl_series"][6]

    # Omit points & historical parameters in Xbar-R
    sg_vals = [10.0, 10.2, 10.1, 10.3, 99.0, 101.0, 10.0, 10.1, 10.2, 10.0, 10.1, 10.2]
    xb = _post("/api/spc/subgroup", {
        "variable_name": "Flow",
        "values": sg_vals,
        "chart_kind": "Xbar-R",
        "subgroup_size": 2,
        "estimate_method": "sbar",
        "omit_points": [3],
        "historical_mean": 10.1,
    })
    assert xb["xbar"]["cl"] == 10.1
    assert any(v["index"] == 2 for v in xb["xbar"]["violations"])  # Subgroup 3 flagged vs 10.1

    # Attribute P chart with historical parameter + EWMA med_mr + CUSUM 1-sided
    p_res = _post("/api/spc/attribute", {
        "variable_name": "Defects",
        "counts": [2, 3, 1, 4, 2, 5],
        "chart_kind": "P",
        "sample_size": 50,
        "historical_param": 0.05,
        "enabled_tests": [1, 2],
    })
    assert abs(p_res["cl"] - 0.05) < 1e-9

    ewma_res = _post("/api/spc/ewma", {
        "variable_name": "X",
        "values": vals,
        "weight": 0.25,
        "estimate_method": "med_mr",
    })
    assert ewma_res["sigma"] > 0

    cusum_res = _post("/api/spc/cusum", {
        "variable_name": "X",
        "values": vals,
        "two_sided": False,
        "estimate_method": "stdev",
    })
    assert all(v == 0.0 for v in cusum_res["c_minus_neg"])


def test_anova_welch_comparisons_and_diagnostics():
    resp = [10.1, 10.4, 9.9, 10.2, 14.5, 15.8, 12.2, 16.9, 18.0, 18.2, 18.1, 17.9]
    fact = ["Ctrl", "Ctrl", "Ctrl", "Ctrl", "TrtA", "TrtA", "TrtA", "TrtA", "TrtB", "TrtB", "TrtB", "TrtB"]
    res = _post("/api/stat/one-way-anova", {
        "response_name": "Yield",
        "factor_name": "Method",
        "response": resp,
        "factor": fact,
        "assume_equal_var": False,
        "comparisons": ["tukey", "fisher", "dunnett", "games_howell", "hsu"],
        "control_level": "Ctrl",
        "ci_type": "two-sided",
    })
    assert res["welch_anova"] is not None
    assert res["welch_anova"]["p_value"] < 0.05
    for key in ("tukey", "fisher", "dunnett", "games_howell", "hsu"):
        assert key in res["comparisons"]
        assert len(res["comparisons"][key]) >= 2
    assert len(res["diagnostics"]["fitted"]) == len(resp)
    assert len(res["diagnostics"]["residuals"]) == len(resp)
    assert len(res["diagnostics"]["std_residuals"]) == len(resp)


def test_regression_terms_stepwise_wls_boxcox_storage():
    x1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    x2 = [2, 5, 1, 7, 3, 9, 4, 8, 2, 6, 5, 10, 3, 7]
    noise_x3 = [0.2, -0.3, 0.5, -0.1, 0.4, -0.4, 0.1, -0.2, 0.3, -0.5, 0.2, -0.1, 0.0, 0.1]
    y = [3.0 + 2.5 * a + 0.4 * (a ** 2) + 0.1 * b for a, b in zip(x1, x2)]
    # Missing row 5 should be preserved as None in raw storage vectors
    y_with_miss = [None if i == 4 else v for i, v in enumerate(y)]
    weights = [1.0 + 0.1 * i for i in range(len(y))]

    reg = _post("/api/stat/regression", {
        "response_name": "Y",
        "predictor_names": ["X1", "X2", "Noise"],
        "response": y_with_miss,
        "predictors": [x1, x2, noise_x3],
        "include_interactions": True,
        "include_squares": True,
        "enforce_hierarchy": True,
        "stepwise_method": "stepwise",
        "alpha_enter": 0.10,
        "alpha_remove": 0.10,
        "stepwise_criterion": "pvalue",
        "weights": weights,
        "confidence": 0.99,
        "boxcox_mode": "optimal",
    })
    assert reg["boxcox_info"] is not None
    assert reg["weighted"] is True
    assert len(reg["stepwise_history"]) >= 1
    assert reg["diagnostics"]["raw_fitted"][4] is None
    assert len(reg["diagnostics"]["raw_cook_distance"]) == len(y_with_miss)
    assert all(
        v is not None for i, v in enumerate(reg["diagnostics"]["raw_cook_distance"]) if i != 4
    )


def test_doe_subdialogs_hypothesis_timeseries_multivariate_reliability():
    # DOE 3-way + Stepwise + Diagnostics
    f1 = [-1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1]
    f2 = [-1, -1, 1, 1, -1, -1, 1, 1, -1, -1, 1, 1, -1, -1, 1, 1]
    f3 = [-1, -1, -1, -1, 1, 1, 1, 1, -1, -1, -1, -1, 1, 1, 1, 1]
    y = [10 + 4 * a + 2 * b + 1.5 * a * b + 0.1 * c for a, b, c in zip(f1, f2, f3)]
    doe = _post("/api/doe/analyze", {
        "response_name": "Strength",
        "factor_names": ["A", "B", "C"],
        "response": y,
        "factors": [f1, f2, f3],
        "include_interactions": True,
        "include_3way": True,
        "stepwise_method": "backward",
        "alpha_remove": 0.15,
    })
    assert len(doe["diagnostics"]["fitted"]) == 16
    assert len(doe["diagnostics"]["cook_distance"]) == 16

    # Proportions Exact vs Normal + Pooled vs Unpooled
    p1 = _post("/api/stat/one-proportion", {
        "events": 18, "trials": 30, "hypothesized_p": 0.5, "method": "normal"
    })
    assert p1["method"] == "normal"
    assert "z_value" in p1

    p2 = _post("/api/stat/two-proportion", {
        "events1": 20, "trials1": 50, "events2": 10, "trials2": 50, "use_pooled": False
    })
    assert p2["use_pooled"] is False

    # Normality Ryan-Joiner + Descriptive sum
    pp = _post("/api/graph/probability-plot", {
        "variable_name": "X", "values": [10.1, 10.2, 10.4, 9.9, 10.0, 10.3, 10.5], "normality_test": "rj"
    })
    assert pp["normality_test"] == "rj"
    assert pp["ryan_joiner"]["r"] > 0.8

    desc = _post("/api/stat/descriptive", {"variable_name": "X", "values": [1, 2, 3, 4]})
    assert desc["rows"][0]["total_sum"] == 10.0

    # Gage R&R custom StudyVar multiplier 5.15
    grr = _post("/api/msa/gage-rr", {
        "measurements": [10.0, 10.2, 10.1, 10.3, 12.0, 12.1, 12.0, 12.2, 14.0, 14.1, 13.9, 14.2],
        "parts": [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3],
        "operators": ["A", "A", "B", "B", "A", "A", "B", "B", "A", "A", "B", "B"],
        "study_var_multiplier": 5.15,
    })
    assert grr["study_var_multiplier"] == 5.15

    # Multivariate / Time Series / Reliability Storage-ready vectors
    pca = _post("/api/multivariate/pca", {
        "columns": [[1, 2, 3, 4, 5, 6], [2, 4, 5, 8, 10, 11], [5, 4, 6, 3, 7, 2]],
        "labels": ["V1", "V2", "V3"],
    })
    assert len(pca["scores_pc1"]) == 6

    ts = _post("/api/timeseries/trend", {
        "variable_name": "Sales", "values": [10, 12, 15, 17, 20, 22], "model": "linear", "forecast_horizon": 3
    })
    assert len(ts["forecasts"]) == 3

    rel = _post("/api/reliability/weibull", {
        "variable_name": "Hours", "times": [100, 150, 220, 260, 310, 400]
    })
    assert len(rel["km_curve"]) > 0


def test_frontend_every_tool_has_subdialog_definition():
    root = Path(__file__).resolve().parent.parent
    minitab_ts = (root / "frontend" / "src" / "types" / "minitab.ts").read_text(encoding="utf-8")
    subdialogs_ts = (root / "frontend" / "src" / "utils" / "toolSubdialogs.ts").read_text(encoding="utf-8")

    # Extract all AnalysisToolId union literals from minitab.ts
    m = re.search(r"export type AnalysisToolId =([\s\S]*?);", minitab_ts)
    assert m is not None
    tool_ids = re.findall(r'"([a-z0-9-]+)"', m.group(1))
    assert len(tool_ids) >= 90

    for tid in tool_ids:
        assert (f'"{tid}":' in subdialogs_ts) or (f"{tid}:" in subdialogs_ts), (
            f"Tool '{tid}' is missing from TOOL_SUBDIALOG_MAP in toolSubdialogs.ts"
        )
