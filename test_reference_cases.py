"""Hand-calculated reference cases for the API (tolerance = 1e-3).

Sends HTTP requests to FastAPI endpoints backed by `stat_engine` and asserts
that every output matches independently hand-calculated textbook values within 1e-3.
(These values were not taken from Minitab output; NIST StRD accuracy is tested in tests/test_nist_strd.py.)
Can be run standalone (`python test_reference_cases.py`) or via `pytest`.
"""

from __future__ import annotations

import math
import sys
from typing import Any

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)
TOL = 1e-3


def _post(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    res = client.post(path, json=payload)
    assert res.status_code == 200, f"{path} failed with HTTP {res.status_code}: {res.text}"
    return res.json()


def collect_checks() -> list[tuple[str, str, float, float, float]]:
    """Run all reference checks and return (Section, Metric, Expected, Actual, Diff)."""
    results: list[tuple[str, str, float, float, float]] = []

    def rec(section: str, metric: str, expected: float, actual: float) -> None:
        results.append((section, metric, expected, actual, abs(actual - expected)))

    # 1. Descriptive Statistics & 1-Sample t-Test
    d_vals = [12.1, 12.5, 11.8, 12.4, 12.0, 12.2, 11.9, 12.3]
    desc = _post("/api/stat/descriptive", {"variable_name": "X", "values": d_vals})["rows"][0]
    rec("1. Descriptive", "mean", 12.1500, desc["mean"])
    rec("1. Descriptive", "stdev", 0.2449, desc["stdev"])
    rec("1. Descriptive", "q1 (Weibull)", 11.9250, desc["q1"])
    rec("1. Descriptive", "median", 12.1500, desc["median"])
    rec("1. Descriptive", "q3 (Weibull)", 12.3750, desc["q3"])

    t1 = _post("/api/stat/one-sample-t", {"variable_name": "X", "values": d_vals, "hypothesized_mean": 12.0})
    rec("1. 1-Sample t", "t_stat", 1.7321, t1["t_value"])
    rec("1. 1-Sample t", "p_value", 0.1269, t1["p_value"])

    # 2. 2-Sample t-Test (Welch)
    t2 = _post(
        "/api/stat/two-sample-t",
        {"sample1": [23, 25, 28, 22, 24], "sample2": [30, 32, 29, 35, 31], "assume_equal_var": False},
    )
    rec("2. 2-Sample t", "t_stat", -4.8076, t2["t_value"])
    rec("2. 2-Sample t", "df", 8.0, float(t2["df"]))
    rec("2. 2-Sample t", "p_value", 0.0013, t2["p_value"])

    # 3. One-Way ANOVA
    aov = _post(
        "/api/stat/one-way-anova",
        {
            "response": [10, 12, 11, 13, 15, 17, 16, 18, 11, 13, 12, 14],
            "factor": ["F1"] * 4 + ["F2"] * 4 + ["F3"] * 4,
        },
    )
    aov_rows = {r["source"]: r for r in aov["anova_table"]}
    fac_row = aov_rows["Factor"]
    err_row = aov_rows["Error"]
    rec("3. One-Way ANOVA", "f_stat", 16.8000, fac_row["f_value"])
    rec("3. One-Way ANOVA", "p_value", 0.0009, fac_row["p_value"])
    rec("3. One-Way ANOVA", "df_factor", 2.0, float(fac_row["df"]))
    rec("3. One-Way ANOVA", "df_error", 9.0, float(err_row["df"]))

    # 4. Simple Linear Regression
    reg = _post(
        "/api/stat/regression",
        {
            "response_name": "Y",
            "predictor_names": ["X"],
            "response": [2.1, 3.9, 6.2, 7.8, 10.1, 12.2],
            "predictors": [[1, 2, 3, 4, 5, 6]],
        },
    )
    coef_map = {c["term"]: c for c in reg["coefficients"]}
    rec("4. Regression", "intercept", -0.0200, coef_map["Constant"]["coef"])
    rec("4. Regression", "slope", 2.0200, coef_map["X"]["coef"])
    rec("4. Regression", "r_sq (frac)", 0.9982, reg["model_summary"]["r_sq"] / 100.0)
    rec("4. Regression", "p_value", 0.000001, coef_map["X"]["p_value"])

    # 5. I-MR Control Chart
    imr = _post(
        "/api/spc/imr",
        {"variable_name": "X", "values": [50.2, 50.5, 49.8, 50.1, 50.4, 49.9, 50.3, 50.0, 50.6, 49.7]},
    )
    rec("5. I-MR Chart", "center_i", 50.1500, imr["individuals"]["cl"])
    rec("5. I-MR Chart", "ucl_i", 51.4207, imr["individuals"]["ucl"])
    rec("5. I-MR Chart", "lcl_i", 48.8793, imr["individuals"]["lcl"])
    rec("5. I-MR Chart", "mr_bar", 0.4778, imr["moving_range"]["cl"])
    rec("5. I-MR Chart", "ucl_mr", 1.5609, imr["moving_range"]["ucl"])

    # 6. Capability Analysis (Normal)
    cap_vals = [10.1, 10.3, 9.8, 10.0, 10.2, 9.9, 10.1, 10.4, 9.7, 10.0]
    cap = _post(
        "/api/capability/normal",
        {"variable_name": "X", "values": cap_vals, "subgroup_size": 1, "lsl": 9.5, "usl": 10.5},
    )
    rec("6. Capability", "stdev_within", 0.2857, cap["sigma_within"])
    rec("6. Capability", "stdev_overall", 0.2173, cap["sigma_overall"])
    rec("6. Capability", "cp", 0.58, round(cap["potential_within"]["cp"], 2))
    rec("6. Capability", "cpk", 0.53, round(cap["potential_within"]["cpk"], 2))
    rec("6. Capability", "pp", 0.77, round(cap["overall"]["pp"], 2))
    rec("6. Capability", "ppk", 0.69, round(cap["overall"]["ppk"], 2))

    # 7. Anderson-Darling Normality & Correlation
    norm = _post("/api/graph/probability-plot", {"variable_name": "X", "values": cap_vals})
    ad_block = norm["anderson_darling"]
    rec("7. AD Normality", "AD", 0.131, ad_block["a2_raw"])
    rec("7. AD Normality", "p_value", 0.970, ad_block["p_value"])

    corr = _post(
        "/api/stats/correlation",
        {
            "columns": [[10, 20, 30, 40, 50, 60], [12, 25, 28, 42, 48, 61]],
            "labels": ["X", "Y"],
            "method": "pearson",
        },
    )
    rec("7. Correlation", "r", 0.991, corr["pairs"][0]["r"])
    rec("7. Correlation", "p_value", 0.0001, corr["pairs"][0]["p_value"])

    # 8. Chi-Square Association ([[30, 10], [15, 45]], no Yates correction)
    rows_col = ["R1"] * 40 + ["R2"] * 60
    cols_col = ["C1"] * 30 + ["C2"] * 10 + ["C1"] * 15 + ["C2"] * 45
    chi = _post("/api/stat/chi-square", {"rows_col": rows_col, "cols_col": cols_col})
    rec("8. Chi-Square", "pearson_chi2", 24.242, chi["pearson_chi2"])
    rec("8. Chi-Square", "likelihood_ratio_chi2", 25.161, chi["likelihood_ratio_g2"])
    rec("8. Chi-Square", "df", 1.0, float(chi["df"]))

    # 9. Gage R&R (Crossed ANOVA - unpooled model matching unpooled reference)
    grr = _post(
        "/api/msa/gage-rr",
        {
            "parts": [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3],
            "operators": ["A", "A", "B", "B"] * 3,
            "measurements": [10.0, 10.2, 10.1, 10.3, 12.0, 12.2, 12.1, 12.3, 14.0, 14.2, 14.1, 14.3],
            "alpha_remove_interaction": 0.0,
        },
    )
    vc_map = {r["source"].strip(): r for r in grr["components"]}
    rec("9. Gage R&R", "total_gage_rr_var", 0.0250, vc_map["Total Gage R&R"]["var_comp"])
    rec("9. Gage R&R", "part_to_part_var", 4.0000, vc_map["Part-To-Part"]["var_comp"])
    rec("9. Gage R&R", "total_var", 4.0250, vc_map["Total Variation"]["var_comp"])
    rec("9. Gage R&R", "pct_study_var", 7.88, round(vc_map["Total Gage R&R"]["pct_study_var"], 2))

    # 10. Mixture Design Analysis (POST /api/doe/analyze-mixture)
    mix_x = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [0.5, 0.5, 0],
        [0.5, 0, 0.5],
        [0, 0.5, 0.5],
        [1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0],
    ]
    mix_y = [1.84, 0.67, 1.51, 1.29, 1.83, 0.92, 1.45]
    mix = _post(
        "/api/doe/analyze-mixture",
        {
            "response_name": "Y",
            "response": mix_y,
            "component_names": ["X1", "X2", "X3"],
            "components": [[r[0] for r in mix_x], [r[1] for r in mix_x], [r[2] for r in mix_x]],
            "model": "quadratic",
            "optimize_goal": "none",
        },
    )
    m_coef = {c["term"]: c["coef"] for c in mix["coefficients"]}
    rec("10. Mixture", "X1", 1.8331, m_coef["X1"])
    rec("10. Mixture", "X2", 0.6631, m_coef["X2"])
    rec("10. Mixture", "X3", 1.5031, m_coef["X3"])
    rec("10. Mixture", "X1*X2", 0.2779, m_coef["X1*X2"])
    rec("10. Mixture", "X1*X3", 0.7579, m_coef["X1*X3"])
    rec("10. Mixture", "X2*X3", -0.5421, m_coef["X2*X3"])
    rec("10. Mixture", "r_sq (frac)", 0.9946, mix["model_summary"]["r_sq"] / 100.0)

    # 11. General Linear Model (Unbalanced Two-Way ANOVA, Type III SS)
    glm = _post(
        "/api/anova/glm",
        {
            "response_name": "Y",
            "response": [10, 12, 15, 17, 20, 25, 27],
            "factor_names": ["A", "B"],
            "factor_columns": [
                ["1", "1", "1", "1", "2", "2", "2"],
                ["X", "X", "Y", "Y", "X", "Y", "Y"],
            ],
            "include_interactions": True,
        },
    )
    glm_rows = {r["source"]: r for r in glm["anova_table"]}
    rec("11. GLM Type III", "SS_A", 144.4000, glm_rows["A"]["adj_ss"])
    rec("11. GLM Type III", "F_A", 72.2000, glm_rows["A"]["f_value"])
    rec("11. GLM Type III", "p_A", 0.0034, glm_rows["A"]["p_value"])
    rec("11. GLM Type III", "SS_B", 48.4000, glm_rows["B"]["adj_ss"])
    rec("11. GLM Type III", "F_B", 24.2000, glm_rows["B"]["f_value"])
    rec("11. GLM Type III", "p_B", 0.0161, glm_rows["B"]["p_value"])
    rec("11. GLM Type III", "SS_AB", 0.4000, glm_rows["A * B"]["adj_ss"])
    rec("11. GLM Type III", "F_AB", 0.2000, glm_rows["A * B"]["f_value"])
    rec("11. GLM Type III", "p_AB", 0.6850, glm_rows["A * B"]["p_value"])
    rec("11. GLM Type III", "SS_Error", 6.0000, glm_rows["Error"]["adj_ss"])
    rec("11. GLM Type III", "df_error", 3.0, float(glm_rows["Error"]["df"]))

    # 12. Ordinal Logistic Regression (Logit Link)
    ord_res = _post(
        "/api/regression/ordinal-logistic",
        {
            "response_name": "Y",
            "response": [1, 1, 2, 1, 2, 3, 2, 3, 3, 3],
            "predictor_names": ["X"],
            "predictors": [[1.0, 2.0, 2.5, 3.0, 4.0, 4.5, 5.0, 6.0, 7.0, 8.0]],
            "link": "logit",
        },
    )
    ord_x = next(c for c in ord_res["coefficients"] if c["term"] == "X")
    rec("12. Ordinal Logit", "|coef_X|", 2.0780, abs(ord_x["coef"]))
    rec("12. Ordinal Logit", "log_likelihood", -4.5530, ord_res["log_likelihood"])

    # 13. Time Series ARIMA / AR(1) (order=(1,0,0), with constant)
    arima = _post(
        "/api/timeseries/arima",
        {
            "variable_name": "Series",
            "values": [10.2, 11.5, 12.1, 11.8, 12.6, 13.4, 13.0, 13.9, 14.5, 14.2, 15.1, 15.8],
            "p": 1,
            "d": 0,
            "q": 0,
            "include_constant": True,
            "forecast_horizon": 1,
        },
    )
    ar1_param = next(p for p in arima["parameters"] if p["type"] == "ar.L1")
    rec("13. ARIMA(1,0,0)", "ar_L1", 0.9504, ar1_param["coef"])
    rec("13. ARIMA(1,0,0)", "forecast_step_1", 15.6633, arima["forecasts"][0])

    # 14. Hotelling's T^2 Multivariate Control Chart (Phase I Individuals, p=2, m=6)
    t2_data = [[10.0, 20.0], [10.2, 20.4], [9.8, 19.6], [10.1, 20.1], [9.9, 19.9], [10.0, 20.0]]
    t2 = _post(
        "/api/spc/hotelling-t2",
        {
            "labels": ["X1", "X2"],
            "columns": [[row[0] for row in t2_data], [row[1] for row in t2_data]],
            "alpha": 0.0027,
        },
    )
    for idx, exp_t2 in enumerate([0.0000, 2.5000, 2.5000, 2.5000, 2.5000, 0.0000], start=1):
        rec("14. Hotelling T2", f"T2_{idx}", exp_t2, t2["values"][idx - 1])
    rec("14. Hotelling T2", "UCL_phase1", 4.0859, t2["ucl"])

    # 15. Parametric Reliability / Life Data Analysis (Weibull Right-Censored MLE)
    rel = _post(
        "/api/reliability/weibull",
        {
            "variable_name": "Life",
            "times": [100, 150, 200, 250, 300, 300],
            "censor": [1, 1, 1, 1, 0, 0],
        },
    )
    rec("15. Weibull MLE", "shape", 2.2694, rel["shape"])
    rec("15. Weibull MLE", "scale", 277.4382, rel["scale"])
    rec("15. Weibull MLE", "B10_life", 102.9239, rel["b10_life"])
    rec("15. Weibull MLE", "B50_life", 236.0626, rel["median_life"])

    return results


def test_all_reference_cases_within_1e3():
    rows = collect_checks()
    failures = [
        f"{sec} :: {met}: expected={exp}, actual={act}, diff={diff:.6f}"
        for sec, met, exp, act, diff in rows
        if not math.isfinite(act) or diff > TOL
    ]
    assert not failures, "Reference case mismatches (> 1e-3):\n" + "\n".join(failures)


def main() -> int:
    rows = collect_checks()
    print(f"{'Section':<20} | {'Metric':<24} | {'Expected':>10} | {'Actual':>10} | {'Diff':>9} | Status")
    print("-" * 92)
    failed = 0
    for sec, met, exp, act, diff in rows:
        ok = math.isfinite(act) and diff <= TOL
        if not ok:
            failed += 1
        status = "PASS" if ok else "FAIL"
        print(f"{sec:<20} | {met:<24} | {exp:>10.4f} | {act:>10.4f} | {diff:>9.6f} | {status}")
    print("-" * 92)
    print(f"Total: {len(rows)} checks, {len(rows) - failed} PASSED, {failed} FAILED (tol={TOL})")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
