"""Real-world robustness, edge-case, file-import, and performance stress tests."""

from __future__ import annotations

import io
import json
import math
import time
from typing import Any

import numpy as np
import openpyxl
from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app, raise_server_exceptions=False)


def _post_raw(path: str, payload: dict[str, Any]):
    """Send JSON allowing bare NaN tokens alongside null, '', and '*' strings."""
    body = json.dumps(payload, allow_nan=True)
    return client.post(path, content=body, headers={"Content-Type": "application/json"})


def test_missing_value_handling():
    """Verify None, NaN, '', and Minitab '*' markers yield clean results or HTTP 422 (never 500)."""
    # 1a. Descriptive stats with None, float NaN, string NaN, '', and '*'
    r_desc = _post_raw(
        "/api/stat/descriptive",
        {
            "variable_name": "X",
            "values": [10.0, None, "*", "", float("nan"), "NaN", 20.0, 30.0],
        },
    )
    assert r_desc.status_code == 200, r_desc.text
    row = r_desc.json()["rows"][0]
    assert row["n"] == 3
    assert row["n_missing"] == 5
    assert math.isclose(row["mean"], 20.0, abs_tol=1e-9)

    r_desc_empty = _post_raw(
        "/api/stat/descriptive",
        {"variable_name": "X", "values": [None, "", "*", float("nan")]},
    )
    assert r_desc_empty.status_code == 422
    assert r_desc_empty.json().get("detail")

    # 1b. 2-Sample t-Test
    r_2t = _post_raw(
        "/api/stat/two-sample-t",
        {
            "sample1": [10.0, None, "", 12.0, "*", 14.0],
            "sample2": [20.0, float("nan"), 22.0, "NaN", "", 24.0],
        },
    )
    assert r_2t.status_code == 200, r_2t.text
    d_2t = r_2t.json()
    assert d_2t["samples"][0]["n"] == 3 and d_2t["samples"][0]["n_missing"] == 3
    assert d_2t["samples"][1]["n"] == 3 and d_2t["samples"][1]["n_missing"] == 3

    r_2t_bad = _post_raw(
        "/api/stat/two-sample-t",
        {"sample1": [10.0, "*", "", None], "sample2": [20.0, 22.0, 24.0]},
    )
    assert r_2t_bad.status_code == 422

    # 1c. One-Way ANOVA
    r_aov = _post_raw(
        "/api/stat/one-way-anova",
        {
            "response": [10.0, None, 12.0, "*", "", 20.0, 22.0, float("nan"), 24.0],
            "factor": ["A", "A", "A", "*", "A", "B", "B", "B", "B"],
        },
    )
    assert r_aov.status_code == 200, r_aov.text
    d_aov = r_aov.json()
    assert d_aov["n_missing"] == 4
    assert d_aov["anova_table"][0]["df"] == 1
    assert d_aov["anova_table"][1]["df"] == 3

    r_aov_bad = _post_raw(
        "/api/stat/one-way-anova",
        {"response": [10.0, 12.0, "*", ""], "factor": ["A", "A", "B", "B"]},
    )
    assert r_aov_bad.status_code == 422

    # 1d. Regression (listwise deletion across None, NaN, '', '*')
    r_reg = _post_raw(
        "/api/stat/regression",
        {
            "response_name": "Y",
            "response": [2.0, None, 6.0, 8.0, "", float("nan"), 12.0],
            "predictor_names": ["X"],
            "predictors": [[1.0, 2.0, 3.0, "*", 4.5, 5.0, 6.0]],
        },
    )
    assert r_reg.status_code == 200, r_reg.text
    d_reg = r_reg.json()
    assert d_reg["n"] == 3
    assert d_reg["n_missing"] == 4
    assert math.isclose(d_reg["coefficients"][1]["coef"], 2.0, abs_tol=1e-9)

    r_reg_bad = _post_raw(
        "/api/stat/regression",
        {
            "response": [2.0, None, ""],
            "predictor_names": ["X"],
            "predictors": [[1.0, 2.0, "*"]],
        },
    )
    assert r_reg_bad.status_code == 422

    # 1e. Control Charts (I-MR & Xbar-R) with None, NaN, '', '*'
    r_imr = _post_raw(
        "/api/spc/imr",
        {
            "variable_name": "Gap",
            "values": [10.1, None, 10.3, "", "*", float("nan"), 10.0, 10.2, 10.4],
        },
    )
    assert r_imr.status_code == 200, r_imr.text
    assert r_imr.json()["n"] == 5 and r_imr.json()["n_missing"] == 4

    r_imr_bad = _post_raw(
        "/api/spc/imr",
        {"variable_name": "Gap", "values": [10.1, "*", "", None]},
    )
    assert r_imr_bad.status_code == 422

    r_sg = _post_raw(
        "/api/spc/subgroup",
        {
            "variable_name": "Bore",
            "values": [10.1, 10.2, "*", "", 10.3, 10.0, None, 10.4, 10.2],
            "chart_kind": "Xbar-R",
            "subgroup_size": 2,
        },
    )
    assert r_sg.status_code == 200, r_sg.text
    assert r_sg.json()["n_missing"] == 3


def test_zero_variance_and_small_sample_guards():
    """Verify constant columns ([5.0]*4) and single-row inputs return clean HTTP 422 errors (no 500/NaN/Inf)."""
    identical = [5.0, 5.0, 5.0, 5.0]
    const_grr = {
        "parts": ["P1", "P1", "P1", "P1", "P2", "P2", "P2", "P2"],
        "operators": ["A", "A", "B", "B", "A", "A", "B", "B"],
        "measurements": [5.0] * 8,
    }
    single_grr = {
        "parts": ["P1"],
        "operators": ["A"],
        "measurements": [5.0],
    }

    cases = [
        # Constant zero-variance inputs
        ("/api/stat/one-sample-t", {"variable_name": "Z", "values": identical, "hypothesized_mean": 5.0}),
        ("/api/capability/normal", {"variable_name": "Z", "values": identical, "lsl": 4.0, "usl": 6.0, "subgroup_size": 1}),
        ("/api/capability/normal", {"variable_name": "Z", "values": identical, "lsl": 4.0, "usl": 6.0, "subgroup_size": 2}),
        ("/api/spc/imr", {"variable_name": "Z", "values": identical}),
        ("/api/spc/subgroup", {"variable_name": "Z", "values": identical, "chart_kind": "Xbar-R", "subgroup_size": 2}),
        ("/api/spc/subgroup", {"variable_name": "Z", "values": identical, "chart_kind": "Xbar-S", "subgroup_size": 2}),
        ("/api/msa/gage-rr", const_grr),
        # Single-row / tiny-sample degenerate inputs
        ("/api/stat/one-sample-t", {"variable_name": "S", "values": [5.0], "hypothesized_mean": 5.0}),
        ("/api/capability/normal", {"variable_name": "S", "values": [5.0], "lsl": 4.0, "usl": 6.0}),
        ("/api/spc/imr", {"variable_name": "S", "values": [5.0]}),
        ("/api/spc/subgroup", {"variable_name": "S", "values": [5.0], "chart_kind": "Xbar-R", "subgroup_size": 2}),
        ("/api/msa/gage-rr", single_grr),
    ]

    for path, payload in cases:
        res = client.post(path, json=payload)
        assert res.status_code == 422, f"{path} expected 422, got {res.status_code}: {res.text}"
        detail = res.json().get("detail", "")
        assert isinstance(detail, str) and len(detail) > 0
        assert "NaN" not in detail and "Infinity" not in detail


def test_large_50k_dataset_speed():
    """Verify Descriptive Stats, Multiple Regression, and Capability Analysis on 50,000 rows each finish < 3.0s."""
    rng = np.random.default_rng(12345)
    n_rows = 50_000
    x1 = rng.normal(loc=100.0, scale=2.0, size=n_rows)
    x2 = rng.normal(loc=50.0, scale=5.0, size=n_rows)
    x3 = rng.uniform(low=0.0, high=10.0, size=n_rows)
    noise = rng.normal(loc=0.0, scale=0.5, size=n_rows)
    y = (3.0 + 1.5 * x1 - 0.8 * x2 + 2.2 * x3 + noise).tolist()

    x1_l = x1.tolist()
    x2_l = x2.tolist()
    x3_l = x3.tolist()

    t0 = time.perf_counter()
    r_desc = client.post("/api/stat/descriptive", json={"variable_name": "X50K", "values": x1_l})
    dt_desc = time.perf_counter() - t0
    assert r_desc.status_code == 200, r_desc.text
    assert r_desc.json()["rows"][0]["n"] == n_rows
    assert dt_desc < 3.0, f"Descriptive 50k took {dt_desc:.3f}s (>= 3.0s)"

    t1 = time.perf_counter()
    r_reg = client.post(
        "/api/stat/regression",
        json={
            "response_name": "Y50K",
            "response": y,
            "predictor_names": ["X1", "X2", "X3"],
            "predictors": [x1_l, x2_l, x3_l],
        },
    )
    dt_reg = time.perf_counter() - t1
    assert r_reg.status_code == 200, r_reg.text
    assert r_reg.json()["n"] == n_rows
    assert len(r_reg.json()["coefficients"]) == 4
    assert dt_reg < 3.0, f"Multiple Regression 50k took {dt_reg:.3f}s (>= 3.0s)"

    t2 = time.perf_counter()
    r_cap = client.post(
        "/api/capability/normal",
        json={"variable_name": "X50K", "values": x1_l, "lsl": 90.0, "usl": 110.0, "subgroup_size": 1},
    )
    dt_cap = time.perf_counter() - t2
    assert r_cap.status_code == 200, r_cap.text
    assert r_cap.json()["n"] == n_rows
    assert dt_cap < 3.0, f"Capability 50k took {dt_cap:.3f}s (>= 3.0s)"

    print(
        f"\n[50,000-row timings] Descriptive: {dt_desc:.3f}s | "
        f"Multiple Regression (3 predictors): {dt_reg:.3f}s | Capability: {dt_cap:.3f}s"
    )


def test_import_csv_and_xlsx_mixed_text_numeric_and_missing():
    """Verify .csv and .xlsx file imports handle mixed text/numeric columns and missing cells cleanly."""
    # CSV with mixed text/numeric column, numeric column with '*' / empty, and pure text column
    csv_bytes = (
        "Measurement,MixedCol,Operator\n"
        "10.1,100,Alice\n"
        "*,PASS,Bob\n"
        ",200,\n"
        "10.4,NA,Alice\n"
        "10.2,300.5,Bob\n"
    ).encode("utf-8")
    r_csv = client.post(
        "/api/io/import-file",
        files={"file": ("sample_mixed.csv", csv_bytes, "text/csv")},
    )
    assert r_csv.status_code == 200, r_csv.text
    csv_cols = {c["name"]: c for c in r_csv.json()["columns"]}
    assert csv_cols["Measurement"]["type"] == "numeric"
    assert csv_cols["Measurement"]["values"][1] == "" and csv_cols["Measurement"]["values"][2] == ""
    assert csv_cols["MixedCol"]["type"] == "text"
    assert csv_cols["Operator"]["type"] == "text"

    # XLSX with numeric + missing (None, '*') and mixed numeric/string column
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Measurement", "MixedCol", "Batch"])
    ws.append([10.1, 100, "B1"])
    ws.append(["*", "FAIL", "B2"])
    ws.append([None, 250.5, None])
    ws.append([10.5, "", "B1"])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    xlsx_buf.seek(0)

    r_xlsx = client.post(
        "/api/io/import-file",
        files={
            "file": (
                "sample_mixed.xlsx",
                xlsx_buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert r_xlsx.status_code == 200, r_xlsx.text
    xlsx_cols = {c["name"]: c for c in r_xlsx.json()["columns"]}
    assert xlsx_cols["Measurement"]["type"] == "numeric"
    assert xlsx_cols["Measurement"]["values"][1] == "" and xlsx_cols["Measurement"]["values"][2] == ""
    assert xlsx_cols["MixedCol"]["type"] == "text"
    assert xlsx_cols["Batch"]["type"] == "text"
    assert xlsx_cols["Batch"]["values"][2] == ""
