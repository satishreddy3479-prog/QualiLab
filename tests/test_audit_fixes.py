"""Regression tests for the issues found in the 2026-11-29 audit (docs: AUDIT_FIXES.md)."""

from __future__ import annotations

import math

import numpy as np
import pytest

from stat_engine.capability.normal import compute_capability_normal
from stat_engine.core.constants import c4, d2
from stat_engine.msa.gage_rr import gage_rr_crossed_anova
from stat_engine.quality.advanced_quality import run_chart
from stat_engine.regression.linear import fit_linear_regression
from stat_engine.spc.attribute_and_tw import compute_ewma_chart
from stat_engine.spc.charts import compute_imr_chart, compute_subgroup_chart


def _data(k: int = 25, n: int = 5, seed: int = 7) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return (10 + rng.normal(0, 0.02, (k, 1)) + rng.normal(0, 0.05, (k, n))).ravel()


# ---- C1: a blank cell must not shift later observations into other subgroups ----
def test_subgroups_are_by_row_position_with_missing_value() -> None:
    d = list(_data(5, 5))
    d[2] = None
    r = compute_subgroup_chart(d, "X", subgroup_size=5)
    expected = [np.mean([v for v in d[i * 5:(i + 1) * 5] if v is not None]) for i in range(5)]
    assert r["n_subgroups"] == 5
    assert r["subgroup_sizes"] == [4, 5, 5, 5, 5]
    assert np.allclose(r["xbar"]["values"], expected, rtol=0, atol=1e-12)


def test_partial_last_block_is_a_smaller_subgroup() -> None:
    d = list(_data(5, 5))[:23]
    r = compute_subgroup_chart(d, "X", subgroup_size=5)
    assert r["subgroup_sizes"] == [5, 5, 5, 5, 3]


def test_subgroup_with_one_value_is_skipped_and_reported() -> None:
    d = list(_data(5, 5))
    for i in (5, 6, 7, 8):
        d[i] = None  # subgroup 2 keeps one value
    r = compute_subgroup_chart(d, "X", subgroup_size=5)
    assert r["labels"] == ["1", "3", "4", "5"]
    assert r["skipped_subgroups"] == ["2"]


def test_subgroup_column_starts_new_subgroup_when_id_changes() -> None:
    vals = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
    ids = ["A", "A", "B", "B", "A", "A", "C", "C"]
    r = compute_subgroup_chart(vals, "X", subgroup_col=ids)
    assert r["labels"] == ["A", "B", "A", "C"]
    assert r["xbar"]["values"] == [1.5, 3.5, 5.5, 7.5]


def test_violation_points_are_subgroup_numbers() -> None:
    d = list(_data(25, 5))
    for i in range(5):
        d[i] = None  # subgroup 1 empty
    for i in range(50, 55):
        d[i] = 11.0  # subgroup 11 far out
    r = compute_subgroup_chart(d, "X", subgroup_size=5, enabled_tests=[1])
    pts = [v["point"] for v in r["xbar"]["violations"]]
    assert 11 in pts


# ---- C2: moving ranges never bridge a blank or omitted row ----
def test_imr_moving_range_skips_missing_row() -> None:
    x = [10, 11, 10, 12, None, 30, 31, 30, 29, 31]
    r = compute_imr_chart(x, "X")
    assert math.isclose(r["moving_range"]["cl"], 9 / 7)
    assert r["individuals"]["points"] == [1, 2, 3, 4, 6, 7, 8, 9, 10]
    assert r["moving_range"]["values"][4] is None


def test_imr_omitted_point_excluded_from_moving_ranges() -> None:
    r = compute_imr_chart([1, 2, 3, 4, 50, 5, 6, 7, 8, 9], "X", omit_points=[5])
    assert math.isclose(r["moving_range"]["cl"], 1.0)
    assert math.isclose(r["individuals"]["cl"], np.mean([1, 2, 3, 4, 5, 6, 7, 8, 9]))


def test_imr_violation_point_is_worksheet_row() -> None:
    x = [10.0, 10.2, None, 9.9, 10.1, 25.0, 10.0, 10.1, 9.8, 10.2, 10.0]
    r = compute_imr_chart(x, "X", enabled_tests=[1])
    assert 6 in [v["point"] for v in r["individuals"]["violations"]]


def test_ewma_sigma_skips_missing_row() -> None:
    x = [10, 11, 10, 12, None, 30, 31, 30, 29, 31]
    r = compute_ewma_chart(x, "X")
    sig = r.get("sigma", r.get("sigma_within"))
    assert math.isclose(sig, (9 / 7) / d2(2), rel_tol=1e-12)


def test_run_chart_subgroups_by_row_position() -> None:
    x = [float(i) for i in range(1, 41)]
    x[1] = None
    r = run_chart(x, "X", subgroup_size=5)
    assert math.isclose(r["values"][0], float(np.median([1, 3, 4, 5])))


# ---- H1: capability with subgroups uses pooled SD / c4 by default ----
def test_capability_default_within_sigma_is_pooled() -> None:
    d = _data()
    r = compute_capability_normal(list(d), "X", lsl=9.8, usl=10.2, subgroup_size=5)
    sub = d.reshape(25, 5)
    pooled = math.sqrt(np.mean(sub.var(axis=1, ddof=1))) / c4(25 * 4 + 1)
    assert math.isclose(r["sigma_within"], pooled, rel_tol=1e-12)
    rb = compute_capability_normal(list(d), "X", lsl=9.8, usl=10.2, subgroup_size=5, estimate_method="rbar")
    assert math.isclose(rb["sigma_within"], np.mean(np.ptp(sub, axis=1)) / d2(5), rel_tol=1e-12)


def test_capability_overall_sigma_is_plain_sd() -> None:
    d = _data()
    r = compute_capability_normal(list(d), "X", lsl=9.8, usl=10.2, subgroup_size=5)
    assert math.isclose(r["sigma_overall"], float(np.std(d, ddof=1)), rel_tol=1e-12)


# ---- H2: Gage R&R interaction removed at alpha 0.05 by default ----
def test_gage_rr_default_alpha_is_005() -> None:
    import inspect

    assert inspect.signature(gage_rr_crossed_anova).parameters["alpha_remove_interaction"].default == 0.05


# ---- M1: R-squared for a model without a constant uses the uncorrected total SS ----
def test_r_squared_without_constant_is_uncentered() -> None:
    x = [1, 2, 3, 4, 5]
    y = [2.1, 3.9, 6.2, 7.8, 10.1]
    r = fit_linear_regression(y, [x], predictor_names=["x"], fit_intercept=False)
    b = sum(a * c for a, c in zip(x, y)) / sum(a * a for a in x)
    sse = sum((c - b * a) ** 2 for a, c in zip(x, y))
    assert math.isclose(r["model_summary"]["r_sq"], 100 * (1 - sse / sum(c * c for c in y)), rel_tol=1e-12)


# ---- M4: API guard ----
def test_api_rejects_requests_without_launch_token(monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi.testclient import TestClient

    import backend.api as api

    monkeypatch.setattr(api, "_API_TOKEN", "secret-token")
    client = TestClient(api.app, base_url="http://127.0.0.1:5000")
    body = {"variable_name": "X", "values": [1, 2, 3, 4]}
    assert client.post("/api/stat/descriptive", json=body).status_code == 403
    assert client.post("/api/stat/descriptive", json=body, headers={"X-SixSigma-Token": "wrong"}).status_code == 403
    assert client.post("/api/stat/descriptive", json=body, headers={"X-SixSigma-Token": "secret-token"}).status_code == 200
    other = TestClient(api.app, base_url="http://evil.example:5000")
    assert other.post("/api/stat/descriptive", json=body, headers={"X-SixSigma-Token": "secret-token"}).status_code == 403
    assert client.get("/api/health").status_code == 200
    assert "access-control-allow-origin" not in {k.lower() for k in client.get("/api/health", headers={"Origin": "http://evil.example"}).headers}


def test_minitab_constants_and_overall_unbiasing() -> None:
    from stat_engine.minitab_constants import c4 as mc4, c5 as mc5, d2 as md2, d3 as md3, d4 as md4
    from stat_engine.nonparametrics_equiv_tables.extra import moods_median_test

    assert (md2(2), md3(2), md4(2), mc4(2), mc5(2)) == (1.128, 0.8525, 0.954, 0.7979, 0.6028)
    d = _data(10, 5)
    r_unbiased = compute_capability_normal(list(d), "X", lsl=9.8, usl=10.2, subgroup_size=5, unbias_overall=True)
    expected_unbiased = float(np.std(d, ddof=1)) / mc4(int(d.size))
    assert math.isclose(r_unbiased["sigma_overall"], expected_unbiased, rel_tol=1e-12)

    m = moods_median_test([[10, 12, 14, 16, 18, 20], [11, 13, 15, 17, 19, 21]])
    assert math.isclose(m["groups"][0]["iqr"], 18.5 - 11.5, abs_tol=1e-12)


def test_logistic_uncentered_high_mean_predictors_and_true_separation() -> None:
    from stat_engine.advanced_models.models import nominal_logistic_regression, ordinal_logistic_regression
    from stat_engine.core.validation import ValidationError
    from stat_engine.regression.advanced import binary_logistic_regression

    rng = np.random.default_rng(42)
    n = 60
    x1 = 50.0 + rng.normal(0.0, 0.04, n)
    x2 = 220.0 + rng.normal(0.0, 6.0, n)
    y_bin = ["M1" if ((i % 2 == 0) ^ (rng.random() < 0.3)) else "M2" for i in range(n)]
    y_ord = [1 if ((i % 3 == 0) ^ (rng.random() < 0.25)) else (2 if i % 3 == 1 else 3) for i in range(n)]
    y_nom = ["A" if ((i % 3 == 0) ^ (rng.random() < 0.25)) else ("B" if i % 3 == 1 else "C") for i in range(n)]

    res_bin = binary_logistic_regression(y_bin, [x1, x2], predictor_names=["Diameter_mm", "Temp_C"])
    assert math.isfinite(res_bin["aic"])
    assert len(res_bin["coefficients"]) == 3

    res_ord = ordinal_logistic_regression(y_ord, [x1, x2], predictor_names=["Diameter_mm", "Temp_C"])
    assert math.isfinite(res_ord["aic"])

    res_nom = nominal_logistic_regression(y_nom, [x1, x2], predictor_names=["Diameter_mm", "Temp_C"])
    assert math.isfinite(res_nom["aic"])

    # True complete separation must still be rejected cleanly
    x_sep = [float(i) for i in range(20)]
    y_sep = [0] * 10 + [1] * 10
    with pytest.raises(ValidationError):
        binary_logistic_regression(y_sep, [x_sep], predictor_names=["X"])


def test_qda_multiscale_predictors_succeeds() -> None:
    from stat_engine.multivariate_qc.modules import discriminant_analysis

    rng = np.random.default_rng(11)
    grp = ["M1"] * 20 + ["M2"] * 20 + ["M3"] * 20
    x_diam = np.concatenate([50.0 + rng.normal(0, 0.03, 20), 50.04 + rng.normal(0, 0.03, 20), 49.97 + rng.normal(0, 0.03, 20)])
    x_temp = np.concatenate([200.0 + rng.normal(0, 8.0, 20), 215.0 + rng.normal(0, 8.0, 20), 230.0 + rng.normal(0, 8.0, 20)])
    res = discriminant_analysis(grp, [x_diam.tolist(), x_temp.tolist()], predictor_names=["Diameter_mm", "Temp_C"], method="quadratic")
    assert res["method"] == "quadratic"
    assert res["n"] == 60


def test_two_sample_stacked_group_column_support() -> None:
    from stat_engine.basic_extra.tests import variance_test_2sample
    from stat_engine.core.validation import ValidationError
    from stat_engine.hypothesis.nonparametric import mann_whitney_test
    from stat_engine.hypothesis.tests import two_sample_t
    from stat_engine.nonparametrics_equiv_tables.extra import equivalence_tost_2sample

    vals = [10.1, 10.4, 9.9, 10.2, 11.2, 11.5, 11.0, 11.3]
    grps = ["Day", "Day", "Day", "Day", "Night", "Night", "Night", "Night"]

    t_res = two_sample_t(vals, grps)
    assert t_res["samples"][0]["label"] == "Day" and t_res["samples"][1]["label"] == "Night"
    assert t_res["samples"][0]["n"] == 4 and t_res["samples"][1]["n"] == 4

    v_res = variance_test_2sample(vals, grps)
    assert v_res["samples"][0]["label"] == "Day" and v_res["samples"][1]["label"] == "Night"

    mw_res = mann_whitney_test(vals, grps)
    assert mw_res["samples"][0]["label"] == "Day" and mw_res["samples"][1]["label"] == "Night"

    eq_res = equivalence_tost_2sample(vals, grps, lower_bound=-2.0, upper_bound=2.0)
    assert eq_res["label1"] == "Day" and eq_res["label2"] == "Night"

    # Mixed numeric + invalid text must still fail with ValidationError
    with pytest.raises(ValidationError):
        two_sample_t(vals[:3], [1.0, "bad_text", 3.0])


def test_chi_square_gof_auto_raw_and_calc_named_columns() -> None:
    from fastapi.testclient import TestClient

    import backend.api as api
    from stat_engine.core.validation import ValidationError
    from stat_engine.nonparametrics_equiv_tables.extra import chi_square_gof

    res = chi_square_gof(["Op_A", "Op_B", "Op_A", "Op_C", "Op_B", "Op_A"], variable_name="Operator", is_raw=False)
    assert res["n"] == 6
    assert res["df"] == 2

    with pytest.raises(ValidationError):
        chi_square_gof([10, "bad", 20], "Counts", is_raw=False)

    client = TestClient(api.app, base_url="http://127.0.0.1:5000")
    headers = {"X-SixSigma-Token": api._API_TOKEN} if getattr(api, "_API_TOKEN", "") else {}
    calc_res = client.post(
        "/api/calc/evaluate",
        json={
            "expression": "Cycle_Time_Sec * 2",
            "columns": {"C1": ["10", "12"], "Cycle_Time_Sec": ["10", "12"]},
        },
        headers=headers,
    )
    assert calc_res.status_code == 200
    assert [float(v) for v in calc_res.json()["values"]] == [20.0, 24.0]


def test_minitab_file_importers_mtp_mwx_mpx_and_ole2_guard() -> None:
    import io
    import json
    import zipfile

    from backend.importer import import_uploaded_file, inspect_uploaded_file
    from stat_engine.core.validation import ValidationError

    # 1. Classic Minitab Portable Worksheet (.mtp) with '%' descriptors & missing sentinel
    mtp_text = (
        "Minitab Portable Worksheet P1.1 2007 523 Rel 15.0 .\n"
        "% 3 1 4 0 Diameter .\n"
        " 50.01 50.02 1.23775E+30 49.98\n"
        "% 3 2 4 1 Flaws .\n"
        "'Peel' 'Scratch' 'Other' 'Smudge'\n"
    ).encode("utf-8")
    res_mtp = import_uploaded_file(mtp_text, "PaintFlaws.mtp")
    assert len(res_mtp["columns"]) == 2
    assert res_mtp["columns"][0]["name"] == "Diameter"
    assert res_mtp["columns"][0]["values"] == [50.01, 50.02, "", 49.98]
    assert res_mtp["columns"][1]["name"] == "Flaws"
    assert res_mtp["columns"][1]["values"] == ["Peel", "Scratch", "Other", "Smudge"]

    # 2. Modern Minitab .mpx ZIP project containing multiple worksheets (.xml + .json)
    xml_ws = (
        "<Worksheet><Column name='Shift'>"
        "<Cell>Day</Cell><Cell>Night</Cell>"
        "</Column><Column name='Count'>"
        "<Cell>15</Cell><Cell>13</Cell>"
        "</Column></Worksheet>"
    )
    json_ws = json.dumps({"columns": [{"name": "Batch", "values": ["B1", "B2"]}, {"name": "Val", "values": [1.5, 2.5]}]})
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("SheetOne.xml", xml_ws)
        zf.writestr("SheetTwo.json", json_ws)
    mpx_bytes = buf.getvalue()

    insp = inspect_uploaded_file(mpx_bytes, "project.mpx")
    assert len(insp["sheets"]) == 2
    imp_all = import_uploaded_file(mpx_bytes, "project.mpx", import_all_sheets=True)
    assert len(imp_all["worksheets"]) == 2
    assert imp_all["worksheets"][0]["columns"][0]["name"] == "Shift"
    assert imp_all["worksheets"][1]["columns"][1]["values"] == [1.5, 2.5]

    # 3. Legacy OLE2 binary .mtw without Minitab COM installed rejects clearly with ValidationError
    ole2_stub = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 512
    with pytest.raises(ValidationError):
        import_uploaded_file(ole2_stub, "legacy_binary.mtw")


def test_multi_pareto_and_minitab_stat_tool_variations() -> None:
    """Verify Multi-Pareto (BY variable across all 3 layouts + 95% combine) and stat tool column/summarized modes."""
    import math

    from fastapi.testclient import TestClient

    import backend.api as api
    from stat_engine.descriptive.stats import compute_pareto

    defects = ["Peel", "Scratch", "Other", "Smudge", "Chip", "Nick", "Peel", "Scratch", "Smudge"]
    counts = [15, 13, 6, 6, 1, 1, 10, 8, 2]
    shifts = ["Day", "Day", "Day", "Day", "Day", "Day", "Night", "Night", "Night"]

    # 1. Multi-Pareto: combined_same_order + 95% combine vs do not combine
    mp_comb = compute_pareto(
        defects,
        counts=counts,
        combine_after_pct=95.0,
        variable_name="Flaws",
        by_values=shifts,
        by_name="Shift",
        by_layout="combined_same_order",
    )
    assert mp_comb["is_multi"] is True
    assert mp_comb["by_layout"] == "combined_same_order"
    assert len(mp_comb["panels"]) == 2
    assert mp_comb["panels"][0]["group"] == "Day"
    assert mp_comb["panels"][1]["group"] == "Night"
    # Night rows preserve zero-count canonical categories from global ordering
    night_cats = [r["category"] for r in mp_comb["panels"][1]["rows"]]
    assert night_cats == mp_comb["shared_categories"]
    assert "Other" in night_cats

    # Independent order sorts Night independently (only Night's non-zero defects)
    mp_indep = compute_pareto(
        defects,
        counts=counts,
        combine_after_pct=None,
        variable_name="Flaws",
        by_values=shifts,
        by_name="Shift",
        by_layout="separate_independent_order",
    )
    assert [r["category"] for r in mp_indep["panels"][1]["rows"]] == ["Peel", "Scratch", "Smudge"]

    client = TestClient(api.app, base_url="http://127.0.0.1:5000")
    headers = {"X-SixSigma-Token": api._API_TOKEN} if getattr(api, "_API_TOKEN", "") else {}

    # 2. Multi-Variable Descriptive Statistics
    res_desc = client.post(
        "/api/stat/descriptive",
        json={
            "variable_name": "V1",
            "values": [10, 12, 14, 16, 18],
            "columns": [[10, 12, 14, 16, 18], [100, 102, 104, 106, 108]],
            "labels": ["V1", "V2"],
        },
        headers=headers,
    )
    assert res_desc.status_code == 200
    d_rows = res_desc.json()["rows"]
    assert len(d_rows) == 2
    assert [r["variable"] for r in d_rows] == ["V1", "V2"]
    assert abs(d_rows[0]["mean"] - 14.0) < 1e-9
    assert abs(d_rows[1]["mean"] - 104.0) < 1e-9

    # 3. 1-Sample t & 2-Sample t Summarized match Raw Data exactly
    raw1 = [10.0, 12.0, 14.0, 16.0, 18.0]
    raw2 = [20.0, 22.0, 24.0, 26.0, 28.0]
    sd1 = math.sqrt(10.0)
    t1_raw = client.post(
        "/api/stat/one-sample-t",
        json={"variable_name": "X", "values": raw1, "hypothesized_mean": 10.0},
        headers=headers,
    ).json()
    t1_sum = client.post(
        "/api/stat/one-sample-t",
        json={
            "variable_name": "X",
            "summarized": True,
            "summary_n": 5,
            "summary_mean": 14.0,
            "summary_stdev": sd1,
            "hypothesized_mean": 10.0,
        },
        headers=headers,
    ).json()
    assert abs(t1_raw["t_value"] - t1_sum["t_value"]) < 1e-9
    assert abs(t1_raw["p_value"] - t1_sum["p_value"]) < 1e-9

    t2_raw = client.post(
        "/api/stat/two-sample-t",
        json={"sample1": raw1, "sample2": raw2, "assume_equal_var": True},
        headers=headers,
    ).json()
    t2_sum = client.post(
        "/api/stat/two-sample-t",
        json={
            "summarized": True,
            "summary_n1": 5,
            "summary_mean1": 14.0,
            "summary_stdev1": sd1,
            "summary_n2": 5,
            "summary_mean2": 24.0,
            "summary_stdev2": sd1,
            "assume_equal_var": True,
        },
        headers=headers,
    ).json()
    assert abs(t2_raw["t_value"] - t2_sum["t_value"]) < 1e-9
    assert abs(t2_raw["p_value"] - t2_sum["p_value"]) < 1e-9

    # 4. Separate-columns One-Way ANOVA & Equal Variances match stacked format
    g_cols = [[10, 11, 12, 13], [15, 16, 17, 18], [20, 22, 21, 23]]
    aov_sep = client.post(
        "/api/stat/one-way-anova",
        json={"sample_columns": g_cols, "sample_names": ["A", "B", "C"]},
        headers=headers,
    ).json()
    aov_stk = client.post(
        "/api/stat/one-way-anova",
        json={"response": [v for g in g_cols for v in g], "factor": ["A"] * 4 + ["B"] * 4 + ["C"] * 4},
        headers=headers,
    ).json()
    assert abs(aov_sep["anova_table"][0]["f_value"] - aov_stk["anova_table"][0]["f_value"]) < 1e-9

    ev_sep = client.post(
        "/api/anova/equal-variances",
        json={"sample_columns": g_cols, "sample_names": ["A", "B", "C"]},
        headers=headers,
    ).json()
    assert len(ev_sep["groups"]) == 3
    assert ev_sep["bartlett_p"] > 0.0

    # 5. Subgroups across rows in SPC Xbar-R matches stacked single column
    s_rows = [[10.1, 10.2, 9.9, 10.0], [10.0, 9.8, 10.1, 10.2], [9.9, 10.0, 10.3, 10.1]]
    spc_rows = client.post(
        "/api/spc/subgroup",
        json={"variable_name": "Width", "subgroup_rows": s_rows, "chart_kind": "Xbar-R"},
        headers=headers,
    ).json()
    stacked_vals = [s_rows[c][r] for r in range(4) for c in range(3)]
    spc_stk = client.post(
        "/api/spc/subgroup",
        json={"variable_name": "Width", "values": stacked_vals, "subgroup_size": 3, "chart_kind": "Xbar-R"},
        headers=headers,
    ).json()
    assert abs(spc_rows["xbar"]["cl"] - spc_stk["xbar"]["cl"]) < 1e-9
    assert abs(spc_rows["sigma_within"] - spc_stk["sigma_within"]) < 1e-9

    # 6. Chi-Square Summarized Table matches Raw Categorical Columns
    raw_rows = ["M1"] * 12 + ["M2"] * 14
    raw_cols = ["Pass"] * 10 + ["Fail"] * 2 + ["Pass"] * 8 + ["Fail"] * 6
    chi_raw = client.post(
        "/api/stat/chi-square",
        json={"rows_col": raw_rows, "cols_col": raw_cols},
        headers=headers,
    ).json()
    chi_tbl = client.post(
        "/api/stat/chi-square",
        json={
            "summary_columns": [[10, 8], [2, 6]],
            "summary_col_names": ["Pass", "Fail"],
            "row_label_col": ["M1", "M2"],
        },
        headers=headers,
    ).json()
    assert abs(chi_raw["pearson_chi2"] - chi_tbl["pearson_chi2"]) < 1e-9
    assert abs(chi_raw["pearson_p_value"] - chi_tbl["pearson_p_value"]) < 1e-9


def test_lazy_imports_and_web_packaging_intact() -> None:
    """Verify every module/symbol in backend.api._LAZY_IMPORTS is importable and web assets exist without EXE specs."""
    import importlib
    from pathlib import Path
    import backend.api as api

    root = Path(__file__).resolve().parents[1]
    assert (root / "Dockerfile").is_file()
    assert (root / "render.yaml").is_file()
    assert (root / "web_dist" / "index.html").is_file()
    assert not (root / "SixSigmaDesktop.spec").exists()

    missing = []
    for name, (mod, attr) in api._LAZY_IMPORTS.items():
        try:
            loaded = importlib.import_module(mod)
            if not hasattr(loaded, attr):
                missing.append(f"{name}: {mod}.{attr}")
        except Exception as exc:
            missing.append(f"{name}: {mod} ({exc})")
    assert missing == [], f"Broken lazy imports: {missing}"


def test_normality_multi_test_subtle_departures_and_ci_band_parity() -> None:
    """Verify full [0.1%, 99.9%] fit span, CI array parity, Dip bimodality, rounding ties & multi-test battery."""
    from pathlib import Path
    from fastapi.testclient import TestClient
    from scipy import stats as sp_stats
    import backend.api as api
    from stat_engine.descriptive.stats import compute_normal_probability_plot

    rng = np.random.default_rng(7)

    # 1. Symmetric bimodal mixture (near-zero skewness can trick moment tests; Hartigan Dip + Multi-test must catch)
    bimodal = np.concatenate([rng.normal(-1.4, 0.7, 150), rng.normal(1.4, 0.7, 150)])
    r_bi = compute_normal_probability_plot(bimodal.tolist(), "Bimodal_Mix")
    assert len(r_bi["confidence_bands"]["x_low"]) == len(r_bi["confidence_bands"]["z"]) == 300
    assert len(r_bi["confidence_bands"]["x_high"]) == 300
    assert r_bi["fit_line"]["z"][0] <= -3.09 and r_bi["fit_line"]["z"][-1] >= 3.09
    assert r_bi["unimodality"]["is_multimodal_at_05"] is True
    assert r_bi["unimodality"]["bimodality_coeff"] > (5.0 / 9.0)
    assert r_bi["subtle_diagnostics"]["shape_classification"] == "Bimodal / Mixed Process"

    # Independent SciPy Shapiro-Wilk & Normaltest parity check
    expected_w, expected_sw_p = sp_stats.shapiro(bimodal)
    expected_k2, expected_k2_p = sp_stats.normaltest(bimodal)
    assert math.isclose(r_bi["shapiro_wilk"]["w"], float(expected_w), rel_tol=1e-9)
    assert math.isclose(r_bi["shapiro_wilk"]["p_value"], float(expected_sw_p), rel_tol=1e-9)
    assert math.isclose(r_bi["dagostino_pearson"]["k2"], float(expected_k2), rel_tol=1e-9)
    assert math.isclose(r_bi["dagostino_pearson"]["p_value"], float(expected_k2_p), rel_tol=1e-9)

    # 2. Quantized / low-resolution measurement steps must classify as Granularity, not Bimodal
    rounded = np.round(rng.normal(50.0, 0.4, 100) * 2.0) / 2.0
    r_rnd = compute_normal_probability_plot(rounded.tolist(), "LowRes_Gage")
    assert r_rnd["subtle_diagnostics"]["granularity_warning"] is True
    assert r_rnd["subtle_diagnostics"]["shape_classification"] == "Rounding / Measurement Granularity"

    # 3. API round trip supporting new subtle-departure test selectors ("sw", "dagostino", "lilliefors")
    client = TestClient(api.app, base_url="http://127.0.0.1:5000")
    headers = {"X-SixSigma-Token": api._API_TOKEN} if getattr(api, "_API_TOKEN", "") else {}
    norm_vals = rng.normal(100.0, 5.0, 45).tolist()
    for method in ("ad", "sw", "rj", "dagostino", "lilliefors", "comprehensive"):
        resp = client.post(
            "/api/graph/probability-plot",
            json={"variable_name": "Part_Dia", "values": norm_vals, "normality_test": method},
            headers=headers,
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["detrended"] and len(body["detrended"]["delta_z"]) == 45

    # 4. Frontend guard: SvgCharts NormalProbPlotSvg must pair bandLowX with bandZ (never fitZ.length!)
    root = Path(__file__).resolve().parents[1]
    svg_txt = (root / "frontend" / "src" / "components" / "SvgCharts.tsx").read_text(encoding="utf-8")
    assert "bandLowX.length === fitZ.length" not in svg_txt
    assert "buildNormalProbPercentAxisConfig" in svg_txt


def test_active_sheet_outputs_non_closing_dialogs_and_desktop_multiwindow(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify Chart Area filters by active worksheet, tool dialogs stay open on outside click, and DesktopApi manages child windows."""
    from pathlib import Path
    import types
    import desktop_app

    root = Path(__file__).resolve().parents[1]
    app_txt = (root / "frontend" / "src" / "App.tsx").read_text(encoding="utf-8")
    assert "activeOutputs" in app_txt
    assert "activeOutputs.map((item)" in app_txt
    assert "outputs.map((item)" not in app_txt

    # All 6 tool/data/export dialogs must NEVER dismiss when clicking outside on the backdrop
    for comp in (
        "AnalysisDialog.tsx",
        "WorksheetToolDialog.tsx",
        "GraphBuilderDialog.tsx",
        "ExportDialog.tsx",
        "ImportPreviewDialog.tsx",
        "SubDialogModal.tsx",
    ):
        src = (root / "frontend" / "src" / "components" / comp).read_text(encoding="utf-8")
        assert 'modal-backdrop" onClick={onClose}' not in src
        assert 'modal-backdrop subdialog-backdrop" onClick={onClose}' not in src

    # Test DesktopApi native child window registry, reuse, always-on-top, cascade & cleanup
    created: list[types.SimpleNamespace] = []

    class DummyEvents:
        def __init__(self) -> None:
            self.handlers: list = []

        def __iadd__(self, fn):
            self.handlers.append(fn)
            return self

    def fake_create_window(**kwargs):
        win = types.SimpleNamespace(
            **kwargs,
            destroyed=False,
            restored=False,
            shown_called=False,
            moved=None,
            events=types.SimpleNamespace(shown=DummyEvents(), closed=DummyEvents(), closing=DummyEvents()),
        )
        win.set_title = lambda t: setattr(win, "title", t)
        win.restore = lambda: setattr(win, "restored", True)
        win.show = lambda: setattr(win, "shown_called", True)
        win.move = lambda mx, my: setattr(win, "moved", (mx, my))
        win.destroy = lambda: setattr(win, "destroyed", True)
        win.evaluate_js = lambda s: None
        created.append(win)
        return win

    monkeypatch.setattr(desktop_app.webview, "create_window", fake_create_window)

    api_mgr = desktop_app.DesktopApi(base_url="http://127.0.0.1:51234", icon_path=None)
    main_win = types.SimpleNamespace(x=100, y=80, on_top=False, restore=lambda: None, show=lambda: None, destroy=lambda: None, evaluate_js=lambda s: None)
    api_mgr.set_window(main_win)

    api_mgr.update_workspace_snapshot('{"activeWsId":"ws-2"}')
    assert api_mgr.get_workspace_snapshot() == '{"activeWsId":"ws-2"}'

    r1 = api_mgr.open_tool_window("analysis:regression", "popout=analysis&tool=regression", "Regression", 760, 610)
    assert r1["opened"] is True and r1["reused"] is False
    assert created[0].url == "http://127.0.0.1:51234/?popout=analysis&tool=regression"

    r_reuse = api_mgr.open_tool_window("analysis:regression", "popout=analysis&tool=regression", "Regression", 760, 610)
    assert r_reuse["opened"] is True and r_reuse["reused"] is True
    assert len(created) == 1
    assert created[0].restored is True and created[0].shown_called is True

    assert api_mgr.set_window_on_top("analysis:regression", True) is True
    assert created[0].on_top is True
    assert api_mgr.cascade_windows() == 1
    assert created[0].moved == (156, 124)

    api_mgr.destroy_all_children()
    assert created[0].destroyed is True
    assert api_mgr.list_open_windows() == []


def test_capability_and_summary_curves_render_full_tails() -> None:
    """Bounded in-spec data must still plot full ±4σ bell tails down to near-zero density."""
    from stat_engine.capability.nonnormal import compute_capability_nonnormal
    from stat_engine.descriptive.stats import compute_graphical_summary

    rng = np.random.default_rng(7)
    bounded = rng.uniform(146.5, 148.5, size=100).tolist()
    cap = compute_capability_normal(bounded, "Mounting Height", lsl=146.5, usl=148.5)
    h = cap["histogram"]
    x_grid = h["x_grid"]
    ov_y = h["overall_curve_y"]
    wi_y = h["within_curve_y"]
    tail_sigma = max(cap["sigma_overall"], cap["sigma_within"])

    assert x_grid[0] <= cap["mean"] - 3.99 * tail_sigma
    assert x_grid[-1] >= cap["mean"] + 3.99 * tail_sigma
    assert ov_y[0] < 0.01 * max(ov_y)
    assert ov_y[-1] < 0.01 * max(ov_y)
    assert wi_y[0] < 0.01 * max(wi_y)
    assert wi_y[-1] < 0.01 * max(wi_y)

    gs = compute_graphical_summary(bounded, "Mounting Height")
    g_curve = gs["histogram"]["normal_curve_y"]
    assert gs["histogram"]["normal_curve_x"][0] <= gs["descriptive"]["mean"] - 3.99 * gs["descriptive"]["stdev"]
    assert gs["histogram"]["normal_curve_x"][-1] >= gs["descriptive"]["mean"] + 3.99 * gs["descriptive"]["stdev"]
    assert g_curve[0] < 0.01 * max(g_curve)
    assert g_curve[-1] < 0.01 * max(g_curve)

    pos_vals = rng.weibull(2.2, size=80) * 10.0 + 5.0
    cap_bc = compute_capability_nonnormal(pos_vals.tolist(), "Strength", lsl=4.0, usl=30.0, distribution="boxcox")
    bc_y = cap_bc["histogram"]["curve_y"]
    assert bc_y[0] < 0.01 * max(bc_y)
    assert bc_y[-1] < 0.01 * max(bc_y)

    cap_w = compute_capability_nonnormal(pos_vals.tolist(), "Strength", lsl=4.0, usl=30.0, distribution="weibull")
    w_y = cap_w["histogram"]["curve_y"]
    assert w_y[0] < 0.02 * max(w_y)
    assert w_y[-1] < 0.02 * max(w_y)





