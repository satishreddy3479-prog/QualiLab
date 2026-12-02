"""Comprehensive deterministic tests & 422 validation checks for all expanded Stat Menu APIs."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def test_basic_statistics_extra_endpoints():
    # 1-Sample Z
    res_z = client.post(
        "/api/stats/one-sample-z",
        json={"variable_name": "Weight", "values": [101, 102, 100, 99, 103, "*"], "known_sigma": 2.0, "hypothesized_mean": 100.0},
    )
    assert res_z.status_code == 200
    dz = res_z.json()
    assert dz["n"] == 5 and dz["n_missing"] == 1
    assert math.isclose(dz["mean"], 101.0, abs_tol=1e-12)
    assert math.isclose(dz["z_value"], 1.0 / (2.0 / math.sqrt(5)), rel_tol=1e-9)

    assert client.post("/api/stats/one-sample-z", json={"variable_name": "W", "values": [1, 2], "known_sigma": -1.0}).status_code == 422

    # 1-Sample & 2-Sample Poisson Rate
    r_p1 = client.post("/api/stats/poisson-rate-1sample", json={"occurrences": 12, "length_of_observation": 4.0, "hypothesized_rate": 2.0})
    assert r_p1.status_code == 200 and math.isclose(r_p1.json()["sample_rate"], 3.0)

    r_p2 = client.post("/api/stats/poisson-rate-2sample", json={"occ1": 15, "len1": 5.0, "occ2": 8, "len2": 5.0})
    assert r_p2.status_code == 200 and math.isclose(r_p2.json()["difference"], 1.4, abs_tol=1e-9)

    # 1-Variance & 2-Variances
    r_v1 = client.post("/api/stats/variance-1sample", json={"variable_name": "X", "values": [10, 12, 11, 13, 9], "hypothesized_stdev": 1.0})
    assert r_v1.status_code == 200 and r_v1.json()["n"] == 5

    r_v2 = client.post("/api/stats/variance-2sample", json={"sample1": [10, 12, 11, 13], "sample2": [20, 21, 19, 22]})
    assert r_v2.status_code == 200 and "f_p_value" in r_v2.json() and "levene_p_value" in r_v2.json()

    # Correlation
    r_cor = client.post(
        "/api/stats/correlation",
        json={"columns": [[1, 2, 3, 4, 5], [2, 4, 6, 8, 10]], "labels": ["X", "Y"], "method": "pearson"},
    )
    assert r_cor.status_code == 200
    assert math.isclose(r_cor.json()["pairs"][0]["r"], 1.0, abs_tol=1e-9)

    # Grubbs' Outlier Test
    r_out = client.post("/api/stats/grubbs-outlier", json={"variable_name": "V", "values": [10, 10.1, 9.9, 10.2, 9.8, 25.0]})
    assert r_out.status_code == 200 and r_out.json()["is_outlier"] is True and math.isclose(r_out.json()["suspected_value"], 25.0)

    # Poisson GoF
    r_pgof = client.post(
        "/api/stats/poisson-gof",
        json={"variable_name": "Defects", "values": [0, 1, 2, 1, 0, 3, 2, 1, 2, 4, 1, 0, 2, 1, 3, 2, 1, 0, 2, 1]},
    )
    assert r_pgof.status_code == 200 and r_pgof.json()["df"] >= 1


def test_regression_and_anova_advanced():
    r_fit = client.post(
        "/api/regression/fitted-line",
        json={"x_name": "X", "y_name": "Y", "x_values": [1, 2, 3, 4, 5, 6], "y_values": [2, 4, 9, 16, 25, 36], "degree": 2},
    )
    assert r_fit.status_code == 200 and r_fit.json()["r_sq"] > 99.9

    r_log = client.post(
        "/api/regression/binary-logistic",
        json={
            "response_name": "Pass",
            "response": [0, 0, 0, 0, 1, 0, 1, 1, 1, 1],
            "predictor_names": ["Dose"],
            "predictors": [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
        },
    )
    assert r_log.status_code == 200 and r_log.json()["roc_auc"] > 0.8

    r_pois = client.post(
        "/api/regression/poisson",
        json={
            "response_name": "Incidents",
            "response": [1, 2, 2, 4, 5, 8, 9, 12],
            "predictor_names": ["Speed"],
            "predictors": [[10, 20, 30, 40, 50, 60, 70, 80]],
        },
    )
    assert r_pois.status_code == 200 and len(r_pois.json()["coefficients"]) == 2

    r_2way = client.post(
        "/api/anova/two-way",
        json={
            "response_name": "Yield",
            "a_name": "Temp",
            "b_name": "Pressure",
            "response": [80, 82, 85, 87, 90, 92, 88, 86],
            "factor_a": ["Low", "Low", "Low", "Low", "High", "High", "High", "High"],
            "factor_b": ["P1", "P1", "P2", "P2", "P1", "P1", "P2", "P2"],
        },
    )
    assert r_2way.status_code == 200 and len(r_2way.json()["anova_table"]) == 5

    r_eqv = client.post(
        "/api/anova/equal-variances",
        json={
            "response_name": "Strength",
            "factor_name": "Batch",
            "response": [10, 12, 11, 13, 20, 22, 21, 23],
            "factor": ["A", "A", "A", "A", "B", "B", "B", "B"],
        },
    )
    assert r_eqv.status_code == 200 and r_eqv.json()["bartlett_p"] > 0.9


def test_quality_spc_and_msa_advanced():
    r_run = client.post("/api/quality/run-chart", json={"variable_name": "Diameter", "values": [10.1, 10.3, 9.8, 10.2, 9.9, 10.4, 9.7, 10.0, 10.5, 9.6]})
    assert r_run.status_code == 200 and r_run.json()["n_points"] == 10

    r_tol = client.post("/api/quality/tolerance-interval", json={"variable_name": "Diameter", "values": [10.0, 10.1, 9.9, 10.2, 9.8, 10.0, 10.1, 9.9]})
    assert r_tol.status_code == 200 and r_tol.json()["normal_interval"][0] < r_tol.json()["normal_interval"][1]

    r_acc = client.post("/api/quality/acceptance-sampling", json={"lot_size": 1000, "sample_size": 50, "acceptance_number": 1})
    assert r_acc.status_code == 200 and r_acc.json()["aoql_pct"] > 0

    r_rare = client.post("/api/spc/rare-event", json={"variable_name": "DaysBetween", "values": [12, 18, 5, 22, 9, 14, 30, 8, 19], "chart_kind": "T"})
    assert r_rare.status_code == 200 and r_rare.json()["cl"] > 0

    r_laney = client.post("/api/spc/laney-attribute", json={"variable_name": "Defects", "counts": [12, 15, 9, 18, 11, 14, 10, 16], "chart_kind": "Laney-P", "sample_size": 500})
    assert r_laney.status_code == 200 and r_laney.json()["sigma_z"] > 0

    r_t1 = client.post("/api/msa/type1-gage", json={"variable_name": "Gage1", "measurements": [50.01, 50.02, 49.99, 50.00, 50.01, 49.98], "reference_value": 50.0, "tolerance": 0.4})
    assert r_t1.status_code == 200 and r_t1.json()["cg"] > 0

    r_lin = client.post(
        "/api/msa/linearity-bias",
        json={"references": [2, 2, 2, 4, 4, 4, 6, 6, 6], "measurements": [2.05, 2.02, 1.98, 4.1, 4.05, 4.08, 6.12, 6.1, 6.15], "tolerance": 1.0},
    )
    assert r_lin.status_code == 200 and "slope" in r_lin.json()

    r_att = client.post(
        "/api/msa/attribute-agreement",
        json={
            "assessments": ["Pass", "Pass", "Fail", "Fail", "Pass", "Pass", "Fail", "Fail"],
            "samples": ["S1", "S1", "S2", "S2", "S1", "S1", "S2", "S2"],
            "appraisers": ["Op1", "Op1", "Op1", "Op1", "Op2", "Op2", "Op2", "Op2"],
            "standards": ["Pass", "Pass", "Fail", "Fail", "Pass", "Pass", "Fail", "Fail"],
        },
    )
    assert r_att.status_code == 200 and math.isclose(r_att.json()["between_appraisers"]["pct"], 100.0)

    r_nest = client.post(
        "/api/msa/gage-rr-nested",
        json={
            "measurements": [10.1, 10.2, 11.0, 11.1, 9.8, 9.9, 10.5, 10.6],
            "parts": ["P1", "P1", "P2", "P2", "P3", "P3", "P4", "P4"],
            "operators": ["A", "A", "A", "A", "B", "B", "B", "B"],
            "tolerance": 2.0,
        },
    )
    assert r_nest.status_code == 200 and len(r_nest.json()["components"]) >= 3


def test_nonparametrics_tables_equivalence_endpoints():
    r_sign = client.post("/api/nonparam/sign-test", json={"variable_name": "Val", "values": [12, 14, 15, 16, 13, 18, 17], "hypothesized_median": 10.0})
    assert r_sign.status_code == 200 and r_sign.json()["n_above"] == 7

    r_mood = client.post("/api/nonparam/moods-median", json={"samples": [[1, 2, 3, 4], [10, 11, 12, 13]], "labels": ["A", "B"]})
    assert r_mood.status_code == 200 and r_mood.json()["p_value"] < 0.05

    r_fried = client.post("/api/nonparam/friedman", json={"columns": [[1, 2, 3, 4], [2, 3, 4, 5], [5, 6, 7, 8]], "treatment_labels": ["T1", "T2", "T3"]})
    assert r_fried.status_code == 200 and r_fried.json()["p_value"] < 0.05

    r_runs = client.post("/api/nonparam/runs-test", json={"variable_name": "Seq", "values": [1, 1, 1, 1, 10, 10, 10, 10]})
    assert r_runs.status_code == 200 and r_runs.json()["observed_runs"] == 2

    r_tally = client.post("/api/tables/tally", json={"variable_name": "Shift", "values": ["Day", "Night", "Day", "*", "Swing"]})
    assert r_tally.status_code == 200 and r_tally.json()["n"] == 4 and r_tally.json()["n_missing"] == 1

    r_gof = client.post("/api/tables/chi-square-gof", json={"variable_name": "Counts", "values": [30, 30, 40], "categories": ["A", "B", "C"]})
    assert r_gof.status_code == 200 and r_gof.json()["df"] == 2

    r_eq1 = client.post("/api/equivalence/one-sample", json={"variable_name": "Dose", "values": [10.0, 10.1, 9.9, 10.0, 10.05], "lower_bound": -0.5, "upper_bound": 0.5, "target": 10.0})
    assert r_eq1.status_code == 200 and r_eq1.json()["equivalent"] is True

    r_eq2 = client.post("/api/equivalence/two-sample", json={"sample1": [10.0, 10.1, 9.9, 10.0], "sample2": [10.02, 9.98, 10.05, 9.95], "lower_bound": -0.5, "upper_bound": 0.5})
    assert r_eq2.status_code == 200 and r_eq2.json()["equivalent"] is True

    r_eqp = client.post("/api/equivalence/paired", json={"sample1": [10.0, 11.0, 12.0, 13.0], "sample2": [10.01, 11.02, 11.98, 13.01], "lower_bound": -0.2, "upper_bound": 0.2})
    assert r_eqp.status_code == 200 and r_eqp.json()["equivalent"] is True


def test_timeseries_multivariate_reliability_taguchi_power():
    ts_vals = [10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32]
    assert client.post("/api/timeseries/trend", json={"variable_name": "Sales", "values": ts_vals, "model": "linear", "forecast_horizon": 2}).json()["forecasts"][0] > 33.9
    assert client.post("/api/timeseries/moving-average", json={"variable_name": "Sales", "values": ts_vals, "window": 3, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/single-exp", json={"variable_name": "Sales", "values": ts_vals, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/double-exp", json={"variable_name": "Sales", "values": ts_vals, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/acf-pacf", json={"variable_name": "Sales", "values": ts_vals, "max_lag": 4}).status_code == 200
    assert client.post("/api/timeseries/adf", json={"variable_name": "Sales", "values": [10, 13, 9, 14, 11, 12, 8, 15, 10, 13, 11, 12]}).status_code == 200

    # Reject missing values in Time Series
    assert client.post("/api/timeseries/moving-average", json={"variable_name": "Sales", "values": [10, "*", 12, 14, 16], "window": 2}).status_code == 422

    # Multivariate
    r_pca = client.post("/api/multivariate/pca", json={"columns": [[1, 2, 3, 4, 5, 6], [2, 4, 5, 8, 9, 12], [5, 3, 4, 2, 1, 0]], "labels": ["A", "B", "C"]})
    assert r_pca.status_code == 200 and math.isclose(sum(x["proportion"] for x in r_pca.json()["eigen_table"]), 1.0, abs_tol=1e-9)

    r_km = client.post("/api/multivariate/kmeans", json={"columns": [[1, 1.2, 0.9, 10, 10.3, 9.8], [1, 1.1, 0.8, 10, 9.9, 10.2]], "labels": ["X", "Y"], "n_clusters": 2})
    assert r_km.status_code == 200 and len(r_km.json()["clusters"]) == 2

    # Reliability (Weibull with censoring)
    r_rel = client.post("/api/reliability/weibull", json={"variable_name": "Hours", "times": [120, 240, 310, 400, 450, 520, 600, 680], "censor": [1, 1, 0, 1, 1, 0, 1, 1]})
    assert r_rel.status_code == 200 and r_rel.json()["n_failed"] == 6 and r_rel.json()["n_censored"] == 2

    # Taguchi
    r_tdes = client.post("/api/doe/taguchi-create", json={"array_name": "L9", "factor_names": ["Temp", "Time", "Speed", "Flow"]})
    assert r_tdes.status_code == 200 and r_tdes.json()["n_runs"] == 9
    cols = r_tdes.json()["columns"]
    r_tana = client.post(
        "/api/doe/taguchi-analyze",
        json={
            "factor_columns": [cols[k] for k in ["Temp", "Time", "Speed", "Flow"]],
            "factor_names": ["Temp", "Time", "Speed", "Flow"],
            "response_columns": [[55, 60, 62, 58, 65, 67, 63, 66, 70]],
            "goal": "larger_is_better",
        },
    )
    assert r_tana.status_code == 200 and len(r_tana.json()["response_table"]) == 4

    # Power & Sample Size
    r_est = client.post("/api/power/estimation", json={"parameter": "Mean", "margin_of_error": 1.0, "planning_stdev": 3.0})
    assert r_est.status_code == 200 and r_est.json()["required_sample_size"] > 30

    r_pwr = client.post("/api/power/calculate", json={"test_type": "2-Sample t", "effects": [1.5], "stdev": 2.0, "target_powers": [0.8]})
    assert r_pwr.status_code == 200 and r_pwr.json()["rows"][0]["sample_size"] > 20


def test_phase3_basic_stats_parity():
    # Descriptive Statistics with optional histogram/boxplot plots
    r_desc = client.post(
        "/api/stat/descriptive",
        json={
            "variable_name": "Diameter",
            "values": [10.1, 10.4, 9.9, 10.2, 10.0, 10.3, 10.1, 9.8, 10.5, 10.2],
            "include_plots": True,
        },
    )
    assert r_desc.status_code == 200
    d_body = r_desc.json()
    assert len(d_body["plots"]) == 1
    assert len(d_body["plots"][0]["histogram"]["counts"]) >= 1
    assert "median" in d_body["plots"][0]["boxplot"]

    # 2-Sample t stacked with numeric group codes (1 vs 2) matching separate samples
    s1 = [10.2, 10.5, 10.1, 10.4, 10.3, 10.6]
    s2 = [9.5, 9.7, 9.4, 9.6, 9.8, 9.5]
    r_t_sep = client.post("/api/stat/two-sample-t", json={"sample1": s1, "sample2": s2, "label1": "1", "label2": "2"})
    r_t_stk = client.post(
        "/api/stat/two-sample-t",
        json={
            "sample1": s1 + s2,
            "sample2": [1] * len(s1) + [2] * len(s2),
            "label1": "Value",
            "label2": "Group",
            "stacked": True,
        },
    )
    assert r_t_sep.status_code == 200 and r_t_stk.status_code == 200
    assert math.isclose(r_t_sep.json()["p_value"], r_t_stk.json()["p_value"], rel_tol=1e-9)

    # Poisson 1-sample and 2-sample exact vs normal & one-sided CIs
    r_pr1_n = client.post(
        "/api/stats/poisson-rate-1sample",
        json={"occurrences": 18, "length_of_observation": 10, "hypothesized_rate": 1.2, "alternative": "greater", "method": "normal"},
    )
    assert r_pr1_n.status_code == 200
    assert r_pr1_n.json()["method"] == "normal"
    assert r_pr1_n.json()["ci_low"] is not None and r_pr1_n.json()["ci_high"] is None

    r_pr2_n = client.post(
        "/api/stats/poisson-rate-2sample",
        json={"occ1": 24, "len1": 10, "occ2": 10, "len2": 10, "alternative": "less", "method": "normal"},
    )
    assert r_pr2_n.status_code == 200
    assert r_pr2_n.json()["method"] == "normal"
    assert r_pr2_n.json()["ci_low"] is None and r_pr2_n.json()["ci_high"] is not None

    # 1-Variance Bonett + Chi-Square + one-sided alternative
    r_v1 = client.post(
        "/api/stats/variance-1sample",
        json={"variable_name": "Width", "values": [10.1, 10.3, 9.8, 10.5, 10.0, 10.2, 9.9, 10.4], "hypothesized_stdev": 0.2, "alternative": "greater"},
    )
    assert r_v1.status_code == 200
    v1 = r_v1.json()
    assert v1["bonett_p_value"] is not None and v1["bonett_ci_low"] is not None and v1["bonett_ci_high"] is None
    assert v1["ci_stdev_low"] is not None and v1["ci_stdev_high"] is None

    # 2-Variances stacked with numeric group codes & Bonett/F/Levene
    r_v2_sep = client.post("/api/stats/variance-2sample", json={"sample1": s1, "sample2": s2, "alternative": "greater"})
    r_v2_stk = client.post(
        "/api/stats/variance-2sample",
        json={"response": s1 + s2, "factor": [1] * len(s1) + [2] * len(s2), "stacked": True, "alternative": "greater"},
    )
    assert r_v2_sep.status_code == 200 and r_v2_stk.status_code == 200
    assert math.isclose(r_v2_sep.json()["bonett_p_value"], r_v2_stk.json()["bonett_p_value"], rel_tol=1e-9)
    assert r_v2_stk.json()["bonett_ci_low"] is not None and r_v2_stk.json()["bonett_ci_high"] is None

    # Correlation: Pearson, Spearman, Covariance, pairwise vs listwise missing handling
    c1 = [1, 2, 3, 4, 5, 6]
    c2 = [2, 4, 6, 8, 10, 12]
    c3 = [5, "*", 7, 9, 11, 13]
    r_cov = client.post("/api/stats/correlation", json={"columns": [c1, c2], "labels": ["X", "Y"], "method": "covariance"})
    assert r_cov.status_code == 200 and r_cov.json()["method"] == "covariance"
    assert math.isclose(r_cov.json()["pairs"][0]["r"], 7.0, rel_tol=1e-9)

    r_pair = client.post("/api/stats/correlation", json={"columns": [c1, c2, c3], "labels": ["X", "Y", "Z"], "method": "pearson", "missing_mode": "pairwise"})
    r_list = client.post("/api/stats/correlation", json={"columns": [c1, c2, c3], "labels": ["X", "Y", "Z"], "method": "pearson", "missing_mode": "listwise"})
    assert r_pair.status_code == 200 and r_list.status_code == 200
    assert r_pair.json()["n_matrix"][0][1] == 6 and r_pair.json()["n_matrix"][0][2] == 5
    assert r_list.json()["n_matrix"][0][1] == 5

    # Grubbs one-sided min vs max
    vals_low_out = [1.0, 10.0, 10.2, 10.1, 9.9, 10.3, 10.0, 10.1]
    r_g_min = client.post("/api/stats/grubbs-outlier", json={"variable_name": "X", "values": vals_low_out, "alternative": "min"})
    r_g_max = client.post("/api/stats/grubbs-outlier", json={"variable_name": "X", "values": vals_low_out, "alternative": "max"})
    assert r_g_min.status_code == 200 and r_g_max.status_code == 200
    assert r_g_min.json()["is_outlier"] is True and r_g_min.json()["suspected_value"] == 1.0
    assert r_g_max.json()["is_outlier"] is False and r_g_max.json()["suspected_value"] == 10.3


def test_phase3_nonparametrics_parity():
    # Mann-Whitney stacked & one-sided Hodges-Lehmann CI
    a = [10.0, 11.0, 12.0, 12.0, 13.0]
    b = [7.0, 8.0, 8.0, 9.0, 10.0]
    r_mw_sep = client.post("/api/stat/mann-whitney", json={"sample1": a, "sample2": b, "alternative": "greater"})
    r_mw_stk = client.post(
        "/api/stat/mann-whitney",
        json={"sample1": a + b, "sample2": [1] * len(a) + [2] * len(b), "stacked": True, "alternative": "greater"},
    )
    assert r_mw_sep.status_code == 200 and r_mw_stk.status_code == 200
    assert math.isclose(r_mw_sep.json()["p_value"], r_mw_stk.json()["p_value"], rel_tol=1e-9)
    assert r_mw_stk.json()["n_ties"] >= 1
    assert r_mw_stk.json()["ci_low"] is not None and r_mw_stk.json()["ci_high"] is None

    # Kruskal-Wallis separate columns + Dunn pairwise comparisons
    g1 = [10, 11, 12, 13, 12]
    g2 = [15, 16, 17, 18, 17]
    g3 = [20, 21, 22, 23, 22]
    r_kw = client.post(
        "/api/stat/kruskal-wallis",
        json={"sample_columns": [g1, g2, g3], "sample_names": ["A", "B", "C"], "alpha": 0.05},
    )
    assert r_kw.status_code == 200
    kw = r_kw.json()
    assert len(kw["pairwise"]) == 3
    assert all(pw["p_adjusted"] >= pw["p_raw"] - 1e-12 for pw in kw["pairwise"])

    # Wilcoxon & Sign Test one-sided CIs
    r_wil = client.post("/api/stat/wilcoxon", json={"variable_name": "W", "values": [12, 14, 15, 16, 18, 20], "hypothesized_median": 10, "alternative": "greater"})
    assert r_wil.status_code == 200 and r_wil.json()["ci_low"] is not None and r_wil.json()["ci_high"] is None
    r_sgn = client.post("/api/nonparam/sign-test", json={"variable_name": "S", "values": [12, 14, 15, 16, 18, 20], "hypothesized_median": 17, "alternative": "less"})
    assert r_sgn.status_code == 200 and r_sgn.json()["ci_low"] is None and r_sgn.json()["ci_high"] is not None

    # Mood's Median stacked matching separate columns & per-group CIs
    r_mood_sep = client.post("/api/nonparam/moods-median", json={"samples": [g1, g2, g3], "labels": ["A", "B", "C"]})
    r_mood_stk = client.post(
        "/api/nonparam/moods-median",
        json={
            "response": g1 + g2 + g3,
            "factor": ["A"] * 5 + ["B"] * 5 + ["C"] * 5,
            "response_name": "Score",
            "factor_name": "Shift",
        },
    )
    assert r_mood_sep.status_code == 200 and r_mood_stk.status_code == 200
    assert math.isclose(r_mood_sep.json()["chi_square"], r_mood_stk.json()["chi_square"], rel_tol=1e-9)
    assert all("ci_low" in g and "ci_high" in g for g in r_mood_stk.json()["groups"])

    # Friedman wide vs stacked & validation of incomplete block
    t1 = [10, 12, 11, 14]
    t2 = [15, 16, 14, 18]
    t3 = [20, 22, 19, 25]
    r_fr_wide = client.post("/api/nonparam/friedman", json={"columns": [t1, t2, t3], "treatment_labels": ["T1", "T2", "T3"]})
    r_fr_stk = client.post(
        "/api/nonparam/friedman",
        json={
            "response": t1 + t2 + t3,
            "treatment": ["T1"] * 4 + ["T2"] * 4 + ["T3"] * 4,
            "block": [1, 2, 3, 4] * 3,
        },
    )
    assert r_fr_wide.status_code == 200 and r_fr_stk.status_code == 200
    assert math.isclose(r_fr_wide.json()["chi_square"], r_fr_stk.json()["chi_square"], rel_tol=1e-9)

    r_fr_bad = client.post(
        "/api/nonparam/friedman",
        json={
            "response": [10, 12, 15, 16, 20],
            "treatment": ["T1", "T1", "T2", "T2", "T3"],
            "block": [1, 2, 1, 2, 1],
        },
    )
    assert r_fr_bad.status_code == 422


def test_phase4_regression_anova_parity():
    # 1. OLS Regression with Categorical Predictors, Reference Levels, Interactions & Prediction
    x = [1.0, 2.0, 3.0, 4.0, 1.0, 2.0, 3.0, 4.0]
    cat = ["Day", "Day", "Day", "Day", "Night", "Night", "Night", "Night"]
    y = [10.0 + 2.0 * x[i] + (5.0 if cat[i] == "Night" else 0.0) for i in range(8)]
    # Add tiny noise so residual MS > 0
    y_noisy = [v + (0.05 if i % 2 == 0 else -0.05) for i, v in enumerate(y)]

    r_ols = client.post(
        "/api/stat/regression",
        json={
            "response_name": "Yield",
            "response": y_noisy,
            "predictor_names": ["Temp"],
            "predictors": [x],
            "categorical_names": ["Shift"],
            "categorical_predictors": [cat],
            "reference_levels": {"Shift": "Day"},
            "include_interactions": True,
        },
    )
    assert r_ols.status_code == 200
    ols_j = r_ols.json()
    assert any("Shift (Night)" in c["term"] for c in ols_j["coefficients"])
    assert any("Temp*Shift (Night)" in c["term"] for c in ols_j["coefficients"])
    assert "equation" in ols_j

    r_pred = client.post(
        "/api/regression/predict",
        json={
            "response_name": "Yield",
            "response": y_noisy,
            "predictor_names": ["Temp"],
            "predictors": [x],
            "categorical_names": ["Shift"],
            "categorical_predictors": [cat],
            "reference_levels": {"Shift": "Day"},
            "new_continuous": [[2.5, 2.5]],
            "new_categorical": [["Day", "Night"]],
        },
    )
    assert r_pred.status_code == 200
    preds = r_pred.json()["predictions"]
    assert len(preds) == 2
    assert math.isclose(preds[0]["fit"], 15.0, abs_tol=0.2)
    assert math.isclose(preds[1]["fit"], 20.0, abs_tol=0.2)
    assert preds[0]["pi_low"] < preds[0]["ci_low"] < preds[0]["fit"] < preds[0]["ci_high"] < preds[0]["pi_high"]

    # 2. Fitted Line Plot row-aligned diagnostics for storage & residual plots
    r_fl = client.post(
        "/api/regression/fitted-line",
        json={"x_values": [1, "*", 2, 3, 4, 5], "y_values": [2.1, 99.0, 4.0, 5.9, 8.1, 10.0], "degree": 1},
    )
    assert r_fl.status_code == 200
    fl = r_fl.json()
    assert len(fl["diagnostics"]["raw_fitted"]) == 6 and fl["diagnostics"]["raw_fitted"][1] is None
    assert len(fl["diagnostics"]["raw_std_residuals"]) == 6

    # 3. Binary Logistic with probit link, custom event_level, confidence=0.99 & storage arrays
    bx = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5]
    by = ["Pass", "Pass", "Pass", "Fail", "Pass", "Pass", "Fail", "Fail", "Fail", "Fail", "Fail", "Fail"]
    r_bin = client.post(
        "/api/regression/binary-logistic",
        json={"response": by, "predictor_names": ["Dose"], "predictors": [bx], "link": "probit", "event_level": "Fail", "confidence": 0.99},
    )
    assert r_bin.status_code == 200
    bj = r_bin.json()
    assert bj["link"] == "probit" and bj["event_level"] == "Fail"
    assert len(bj["raw_event_prob"]) == 12 and len(bj["raw_deviance_res"]) == 12
    assert "pearson_p" in bj and "accuracy_pct" in bj

    # 4. Poisson Regression confidence + diagnostics
    px = [1, 2, 3, 4, 5, 6, 7, 8]
    py = [2, 3, 5, 7, 10, 14, 18, 25]
    r_poi = client.post("/api/regression/poisson", json={"response": py, "predictor_names": ["X"], "predictors": [px], "confidence": 0.90})
    assert r_poi.status_code == 200
    pj = r_poi.json()
    assert len(pj["diagnostics"]["raw_fitted"]) == 8 and len(pj["diagnostics"]["raw_residuals"]) == 8

    # 5. Ordinal Logistic, Nominal Logistic, Orthogonal Regression, PLS Storage Parity (non-separated data)
    r_ord = client.post(
        "/api/regression/ordinal-logistic",
        json={"response": [1, 1, 2, 1, 2, 2, 3, 2, 3, 3, 3, 2], "predictor_names": ["X"], "predictors": [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]], "confidence": 0.90},
    )
    assert r_ord.status_code == 200 and len(r_ord.json()["raw_cum_prob"]) == 12

    r_nom = client.post(
        "/api/regression/nominal-logistic",
        json={
            "response": ["A", "A", "B", "A", "B", "C", "B", "C", "B", "C", "C", "A"],
            "predictor_names": ["X"],
            "predictors": [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
            "reference_level": "A",
            "confidence": 0.99,
        },
    )
    assert r_nom.status_code == 200 and len(r_nom.json()["raw_pred_class"]) == 12

    r_odr = client.post("/api/regression/orthogonal", json={"x_values": [1, 2, 3, 4, 5], "y_values": [2.1, 3.9, 6.2, 8.0, 9.8]})
    assert r_odr.status_code == 200 and len(r_odr.json()["diagnostics"]["raw_fitted"]) == 5

    r_pls = client.post(
        "/api/regression/pls",
        json={"response": [10, 12, 14, 16, 18, 20], "predictor_names": ["X1", "X2"], "predictors": [[1, 2, 3, 4, 5, 6], [2, 3, 5, 6, 8, 9]]},
    )
    assert r_pls.status_code == 200 and len(r_pls.json()["raw_x_scores"]) == 6 and len(r_pls.json()["diagnostics"]["raw_residuals"]) == 6

    # 6. Two-Way ANOVA additive model (single replicate per cell!) & diagnostics
    r_2w = client.post(
        "/api/anova/two-way",
        json={
            "response": [10, 14, 18, 20, 24, 29],
            "factor_a": ["A1", "A1", "A1", "A2", "A2", "A2"],
            "factor_b": ["B1", "B2", "B3", "B1", "B2", "B3"],
            "include_interaction": False,
        },
    )
    assert r_2w.status_code == 200
    assert r_2w.json()["include_interaction"] is False and len(r_2w.json()["diagnostics"]["raw_fitted"]) == 6

    # 7. Test for Equal Variances Bonferroni CIs (ci_low < stdev < ci_high)
    r_ev = client.post(
        "/api/anova/equal-variances",
        json={"sample_columns": [[10.1, 10.3, 9.9, 10.2, 10.0], [9.5, 10.8, 9.2, 11.1, 10.0]], "sample_names": ["G1", "G2"], "confidence": 0.95},
    )
    assert r_ev.status_code == 200
    for g in r_ev.json()["groups"]:
        assert g["ci_low"] < g["stdev"] < g["ci_high"]

    # 8. GLM, Nested ANOVA & MANOVA diagnostics
    r_glm = client.post(
        "/api/anova/glm",
        json={"response": [10, 11, 15, 16, 20, 21, 25, 26], "factor_names": ["A", "B"], "factor_columns": [["1", "1", "1", "1", "2", "2", "2", "2"], ["X", "X", "Y", "Y", "X", "X", "Y", "Y"]], "confidence": 0.90},
    )
    assert r_glm.status_code == 200 and len(r_glm.json()["diagnostics"]["raw_std_residuals"]) == 8

    r_nest = client.post(
        "/api/anova/nested",
        json={"response": [10, 11, 12, 13, 20, 21, 22, 23], "factor_names": ["Plant", "Line"], "factor_columns": [["P1", "P1", "P1", "P1", "P2", "P2", "P2", "P2"], ["L1", "L1", "L2", "L2", "L3", "L3", "L4", "L4"]]},
    )
    assert r_nest.status_code == 200 and len(r_nest.json()["diagnostics"]["raw_fitted"]) == 8

    r_man = client.post(
        "/api/anova/manova",
        json={"response_names": ["Y1", "Y2"], "response_columns": [[10, 11, 12, 20, 21, 22], [5, 6, 5, 15, 16, 15]], "factor_names": ["Group"], "factor_columns": [["A", "A", "A", "B", "B", "B"]]},
    )
    assert r_man.status_code == 200 and len(r_man.json()["diagnostics"]["raw_residuals"]) == 6


def test_phase5_quality_spc_msa_parity():
    # 1. Subgroup Xbar-S across-rows & NP / C / U attribute charts with custom Nelson K
    r_xbs = client.post(
        "/api/spc/subgroup",
        json={
            "variable_name": "XbarS",
            "values": [],
            "subgroup_rows": [[10.1, 10.2, 10.0, 10.1, 10.3], [10.0, 9.9, 10.1, 10.2, 10.1]],
            "chart_kind": "Xbar-S",
            "use_unbiasing": False,
        },
    )
    assert r_xbs.status_code == 200 and len(r_xbs.json()["xbar"]["values"]) == 5

    for kind in ("NP", "C", "U"):
        payload = {"variable_name": "D", "counts": [1, 2, 1, 3, 2, 4], "chart_kind": kind, "enabled_tests": [1, 2], "nelson_k": {2: 4}}
        if kind != "C":
            payload["sample_size"] = 50
        r_attr = client.post("/api/spc/attribute", json=payload)
        assert r_attr.status_code == 200

    # 2. Laney P' & U' with historical_param + Nelson rules 1-4
    r_laney = client.post(
        "/api/spc/laney-attribute",
        json={
            "variable_name": "Defectives",
            "counts": [12, 18, 10, 22, 15, 25, 14, 19],
            "chart_kind": "Laney-P",
            "sample_size": 200,
            "historical_param": 0.08,
            "enabled_tests": [1, 2, 3, 4],
            "nelson_k": {1: 2.5},
        },
    )
    assert r_laney.status_code == 200 and math.isclose(r_laney.json()["cl"], 0.08) and r_laney.json()["sigma_z"] > 0

    # 3. Rare Event G & T charts with historical_param
    r_g = client.post("/api/spc/rare-event", json={"variable_name": "G", "values": [5, 12, 8, 20, 3, 15], "chart_kind": "G", "historical_param": 10.0})
    assert r_g.status_code == 200 and r_g.json()["cl"] > 0

    # 4. Hotelling T2 custom alpha
    r_t2 = client.post(
        "/api/spc/hotelling-t2",
        json={"columns": [[10, 11, 10.5, 9.8, 10.2, 10.4, 10.1, 9.9], [20, 21, 19.5, 20.2, 19.8, 20.5, 20.1, 19.9]], "labels": ["X1", "X2"], "alpha": 0.01},
    )
    assert r_t2.status_code == 200 and r_t2.json()["alpha"] == 0.01

    # 5. Run Chart subgroup size = 2
    r_run = client.post("/api/quality/run-chart", json={"variable_name": "R", "values": [1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6], "subgroup_size": 2})
    assert r_run.status_code == 200 and r_run.json()["n_points"] == 6

    # 6. Tolerance Interval histogram & one-sided lower bound
    r_tol = client.post("/api/quality/tolerance-interval", json={"variable_name": "T", "values": [10.1, 10.4, 9.9, 10.2, 10.0, 10.3, 10.1, 9.8, 10.5, 10.2], "side": "lower"})
    assert r_tol.status_code == 200
    assert r_tol.json()["normal_interval"][0] is not None and r_tol.json()["normal_interval"][1] is None
    assert len(r_tol.json()["histogram"]["counts"]) >= 1

    # 7. Acceptance Sampling risks & AOQL
    r_acc = client.post("/api/quality/acceptance-sampling", json={"lot_size": 1000, "sample_size": 50, "acceptance_number": 1, "aql_pct": 1.0, "rql_pct": 8.0})
    assert r_acc.status_code == 200 and 0 < r_acc.json()["producers_risk_alpha"] < 1 and r_acc.json()["aoql_pct"] > 0

    # 8. Type 1 Gage custom k_percent & multiplier
    r_t1 = client.post("/api/msa/type1-gage", json={"measurements": [10.01, 10.02, 9.99, 10.00, 10.01, 9.98], "reference_value": 10.0, "tolerance": 0.5, "k_percent": 10.0, "study_var_multiplier": 5.15})
    assert r_t1.status_code == 200 and r_t1.json()["cg"] > 0 and r_t1.json()["cgk"] > 0

    # 9. Gage Linearity & Bias confidence CIs & plot curve
    r_lin = client.post(
        "/api/msa/linearity-bias",
        json={"references": [2, 2, 4, 4, 6, 6], "measurements": [2.1, 2.0, 4.2, 4.1, 6.3, 6.2], "tolerance": 2.0, "confidence": 0.90},
    )
    assert r_lin.status_code == 200
    assert r_lin.json()["slope_ci"][0] < r_lin.json()["slope"] < r_lin.json()["slope_ci"][1]
    assert len(r_lin.json()["curve"]["fit"]) == 50

    # 10. Attribute Agreement with Standards & Clopper-Pearson CIs
    r_att = client.post(
        "/api/msa/attribute-agreement",
        json={
            "assessments": ["P", "P", "F", "F", "P", "P", "F", "F", "P", "F", "F", "F"],
            "samples": ["1", "1", "2", "2", "3", "3", "1", "1", "2", "2", "3", "3"],
            "appraisers": ["A", "A", "A", "A", "A", "A", "B", "B", "B", "B", "B", "B"],
            "standards": ["P", "P", "F", "F", "P", "P", "P", "P", "F", "F", "P", "P"],
            "confidence": 0.90,
        },
    )
    assert r_att.status_code == 200
    assert r_att.json()["within_appraiser"][0]["within_ci_low"] <= r_att.json()["within_appraiser"][0]["within_pct"]
    assert r_att.json()["all_vs_standard"]["ci_high"] <= 100.0

    # 11. Nested Gage R&R gage_rr pct_study_var for storage
    r_gn = client.post(
        "/api/msa/gage-rr-nested",
        json={
            "parts": ["P1", "P1", "P2", "P2", "P3", "P3", "P4", "P4"],
            "operators": ["OpA", "OpA", "OpA", "OpA", "OpB", "OpB", "OpB", "OpB"],
            "measurements": [10.0, 10.2, 11.0, 11.1, 10.5, 10.4, 11.5, 11.6],
            "tolerance": 3.0,
        },
    )
    assert r_gn.status_code == 200 and r_gn.json()["gage_rr"]["pct_study_var"] > 0


def test_phase6_doe_parity():
    from collections import Counter

    # 1. Taguchi Orthogonal Arrays (L4, L8, L9, L12, L16, L18, L27, L32) exact pairwise orthogonality
    expected_specs = [
        ("L4", 4, 3, [2] * 3),
        ("L8", 8, 7, [2] * 7),
        ("L9", 9, 4, [3] * 4),
        ("L12", 12, 11, [2] * 11),
        ("L16", 16, 15, [2] * 15),
        ("L18", 18, 8, [2] + [3] * 7),
        ("L27", 27, 13, [3] * 13),
        ("L32", 32, 31, [2] * 31),
    ]
    for arr_name, exp_runs, exp_k, exp_lvls in expected_specs:
        r_tc = client.post("/api/doe/taguchi-create", json={"array_name": arr_name})
        assert r_tc.status_code == 200, f"{arr_name} failed: {r_tc.text}"
        d_tc = r_tc.json()
        assert d_tc["n_runs"] == exp_runs
        assert d_tc["n_factors"] == exp_k
        assert d_tc["factor_levels"] == exp_lvls
        cols = [d_tc["columns"][nm] for nm in d_tc["factor_names"]]
        for i in range(exp_k):
            assert len(set(Counter(cols[i]).values())) == 1
            for j in range(i + 1, exp_k):
                pair_counts = Counter(zip(cols[i], cols[j]))
                assert len(pair_counts) == exp_lvls[i] * exp_lvls[j]
                assert len(set(pair_counts.values())) == 1

    # 2. Taguchi S/N Analysis (Larger, Smaller, Nominal) + additive optimal_prediction
    l9 = client.post("/api/doe/taguchi-create", json={"array_name": "L9", "n_factors": 4}).json()
    f_names = l9["factor_names"]
    f_cols = [l9["columns"][nm] for nm in f_names]
    resp1 = [18.0, 22.0, 26.0, 24.0, 28.0, 31.0, 21.0, 25.0, 29.0]
    resp2 = [19.0, 21.5, 25.5, 23.5, 29.0, 30.5, 20.5, 26.0, 28.5]

    r_tl = client.post(
        "/api/doe/taguchi-analyze",
        json={"factor_columns": f_cols, "factor_names": f_names, "response_columns": [resp1, resp2], "goal": "larger_is_better"},
    )
    assert r_tl.status_code == 200
    d_tl = r_tl.json()
    assert len(d_tl["run_snr"]) == 9 and len(d_tl["run_means"]) == 9
    gm_snr = d_tl["grand_mean_snr"]
    expected_pred_snr = gm_snr + sum(
        next(lv["mean_snr"] for lv in ft["levels"] if lv["level"] == ft["optimal_level"]) - gm_snr
        for ft in d_tl["response_table"]
    )
    assert abs(d_tl["optimal_prediction"]["predicted_snr"] - expected_pred_snr) < 1e-9
    assert sorted(ft["rank_mean"] for ft in d_tl["response_table"]) == [1, 2, 3, 4]

    r_tn = client.post(
        "/api/doe/taguchi-analyze",
        json={"factor_columns": f_cols, "factor_names": f_names, "response_columns": [resp1, resp2], "goal": "nominal_is_best"},
    )
    assert r_tn.status_code == 200 and r_tn.json()["goal"] == "nominal_is_best"

    # 3. Mixture Design Analysis (Scheffe Quadratic + CIs + row-aligned Diagnostics with missing row)
    # Classic 3-component simplex-centroid + axial points + 1 missing '*' row
    c1 = [1.0, 0.0, 0.0, 0.5, 0.5, 0.0, 1/3, "*", 0.6, 0.2, 0.2]
    c2 = [0.0, 1.0, 0.0, 0.5, 0.0, 0.5, 1/3, 0.5, 0.2, 0.6, 0.2]
    c3 = [0.0, 0.0, 1.0, 0.0, 0.5, 0.5, 1/3, 0.5, 0.2, 0.2, 0.6]
    y_mix = [11.2, 14.5, 9.8, 17.6, 14.1, 15.8, 18.4, 99.0, 16.0, 17.5, 13.9]
    r_mix = client.post(
        "/api/doe/analyze-mixture",
        json={
            "response_name": "Tensile",
            "response": y_mix,
            "component_names": ["Resin", "Filler", "Additive"],
            "components": [c1, c2, c3],
            "model": "quadratic",
            "optimize_goal": "maximize",
            "confidence": 0.90,
        },
    )
    assert r_mix.status_code == 200, r_mix.text
    d_mix = r_mix.json()
    assert d_mix["n"] == 10 and d_mix["n_missing"] == 1
    assert abs(d_mix["confidence"] - 0.90) < 1e-9
    for c in d_mix["coefficients"]:
        assert c["ci_low"] < c["coef"] < c["ci_high"]
    diag = d_mix["diagnostics"]
    assert len(diag["fitted"]) == 10 and len(diag["raw_fitted"]) == 11
    assert diag["raw_fitted"][7] is None and diag["raw_residuals"][7] is None and diag["raw_std_residuals"][7] is None
    opt = d_mix["optimizer"]
    assert opt is not None and abs(sum(opt["optimal_blend"].values()) - d_mix["total_amount"]) < 1e-5


def test_phase7_complete_parity():
    # 1. Reliability & Survival (Weibull, Warranty with confidence=0.90 vs 0.95, Cox, Probit, Life Reg, ALT)
    times = [12, 18, 24, 30, 36, 42, 48, 55, 62, 70]
    censor = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1]
    r_wb = client.post("/api/reliability/weibull", json={"times": times, "censor": censor, "confidence": 0.90})
    assert r_wb.status_code == 200 and r_wb.json()["shape"] > 0 and len(r_wb.json()["km_curve"]) > 0

    r_war95 = client.post(
        "/api/reliability/warranty",
        json={"times": times, "censor": censor, "units_at_risk": 500, "warranty_periods": 6, "confidence": 0.95, "cost_per_failure": 120.0},
    )
    r_war90 = client.post(
        "/api/reliability/warranty",
        json={"times": times, "censor": censor, "units_at_risk": 500, "warranty_periods": 6, "confidence": 0.90, "cost_per_failure": 120.0},
    )
    assert r_war95.status_code == 200 and r_war90.status_code == 200
    w95 = r_war95.json()["predictions"][-1]
    w90 = r_war90.json()["predictions"][-1]
    assert (w95["ci_high"] - w95["ci_low"]) > (w90["ci_high"] - w90["ci_low"])
    assert abs(w95["expected_cumulative_cost"] - w95["expected_cumulative_failures"] * 120.0) < 1e-6

    r_cox = client.post(
        "/api/reliability/cox",
        json={"times": times, "censor": censor, "predictor_names": ["Temp"], "predictors": [[50, 55, 45, 60, 52, 48, 65, 58, 42, 68]], "ties": "efron", "confidence": 0.90},
    )
    assert r_cox.status_code == 200 and r_cox.json()["coefficients"][0]["hr_ci_low"] < r_cox.json()["coefficients"][0]["hazard_ratio"]

    r_prob = client.post(
        "/api/reliability/probit",
        json={"stress": [10, 20, 30, 40, 50], "events": [1, 3, 6, 8, 10], "trials": [10, 10, 10, 10, 10], "confidence": 0.95},
    )
    assert r_prob.status_code == 200 and len(r_prob.json()["dose_response"]) == 5

    r_lreg = client.post(
        "/api/reliability/life-regression",
        json={"times": times, "censor": censor, "predictor_names": ["Load"], "predictors": [[1.1, 1.2, 0.9, 1.4, 1.3, 1.0, 1.6, 1.5, 0.8, 1.7]], "distribution": "lognormal", "confidence": 0.90},
    )
    assert r_lreg.status_code == 200 and r_lreg.json()["coefficients"][0]["ci_low"] < r_lreg.json()["coefficients"][0]["ci_high"]

    r_alt = client.post(
        "/api/reliability/alt",
        json={"times": [120, 95, 70, 50, 35, 22], "stress": [340, 350, 360, 370, 380, 390], "use_stress": 300, "relationship": "arrhenius", "distribution": "weibull", "confidence": 0.95},
    )
    assert r_alt.status_code == 200 and len(r_alt.json()["use_stress_percentiles"]) > 0

    # 2. Multivariate (PCA, Factor PC/ML Varimax, KMeans, VarCluster, Discriminant LDA/QDA, Correspondence)
    x1 = [1.0, 2.1, 2.9, 4.2, 5.1, 6.0, 7.2, 8.1, 9.0, 10.2]
    x2 = [2.2, 4.0, 6.1, 8.3, 10.1, 11.9, 14.2, 16.0, 18.3, 20.1]
    x3 = [9.5, 8.4, 7.8, 6.2, 5.5, 4.7, 3.1, 2.6, 1.9, 0.8]
    assert client.post("/api/multivariate/pca", json={"columns": [x1, x2, x3], "labels": ["A", "B", "C"], "standardize": False}).status_code == 200
    assert client.post("/api/multivariate/factor", json={"columns": [x1, x2, x3], "labels": ["A", "B", "C"], "n_factors": 2, "method": "pc", "rotation": "varimax"}).status_code == 200
    assert client.post("/api/multivariate/kmeans", json={"columns": [x1, x2], "labels": ["A", "B"], "n_clusters": 2, "standardize": True}).status_code == 200
    assert client.post("/api/multivariate/variable-cluster", json={"columns": [x1, x2, x3], "labels": ["A", "B", "C"], "n_clusters": 2, "distance": "abs_corr", "linkage_method": "ward"}).status_code == 200
    assert client.post(
        "/api/multivariate/discriminant",
        json={"group_col": ["G1", "G1", "G1", "G1", "G2", "G2", "G2", "G2"], "predictor_names": ["X", "Y"], "predictor_columns": [[1, 2, 1.5, 2.2, 8, 9, 8.5, 9.2], [2, 1, 2.5, 1.8, 7, 8, 7.5, 8.8]], "method": "linear"},
    ).status_code == 200
    assert client.post(
        "/api/multivariate/correspondence",
        json={"rows_col": ["R1", "R1", "R2", "R2", "R3", "R3"], "cols_col": ["C1", "C2", "C1", "C2", "C1", "C2"], "counts_col": [10, 20, 15, 5, 25, 10]},
    ).status_code == 200

    # 3. Time Series (Trend, MA, SES, DES, Winters, Decomposition, ACF/PACF, CCF, ADF, ARIMA)
    ts = [12, 15, 19, 14, 16, 20, 25, 18, 21, 26, 31, 23, 27, 32, 37, 29]
    ts2 = [5, 7, 9, 6, 8, 10, 13, 9, 11, 13, 16, 12, 14, 17, 19, 15]
    assert client.post("/api/timeseries/trend", json={"variable_name": "Y", "values": ts, "model": "quadratic", "forecast_horizon": 3}).status_code == 200
    assert client.post("/api/timeseries/moving-average", json={"variable_name": "Y", "values": ts, "window": 3, "centered": True, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/single-exp", json={"variable_name": "Y", "values": ts, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/double-exp", json={"variable_name": "Y", "values": ts, "forecast_horizon": 2}).status_code == 200
    assert client.post("/api/timeseries/winters", json={"variable_name": "Y", "values": ts, "seasonal_period": 4, "seasonal_type": "add", "forecast_horizon": 4}).status_code == 200
    assert client.post("/api/timeseries/decomposition", json={"variable_name": "Y", "values": ts, "seasonal_period": 4, "model": "multiplicative"}).status_code == 200
    assert client.post("/api/timeseries/acf-pacf", json={"variable_name": "Y", "values": ts, "max_lag": 6}).status_code == 200
    assert client.post("/api/timeseries/ccf", json={"x_name": "X", "y_name": "Y", "x_values": ts2, "y_values": ts, "max_lag": 4}).status_code == 200
    assert client.post("/api/timeseries/adf", json={"variable_name": "Y", "values": ts, "regression": "ct", "alpha": 0.05}).status_code == 200
    assert client.post("/api/timeseries/arima", json={"variable_name": "Y", "values": ts, "p": 1, "d": 1, "q": 0, "forecast_horizon": 3, "confidence": 0.90}).status_code == 200

    # 4. Tables (Chi-Square GOF) + Equivalence (TOST 1/2/Paired/2x2 Crossover) + Power & Sample Size
    r_gof = client.post(
        "/api/tables/chi-square-gof",
        json={"values": [20, 30, 50], "categories": ["Low", "Med", "High"], "expected_proportions": [0.2, 0.3, 0.5], "is_raw": False, "alpha": 0.05},
    )
    assert r_gof.status_code == 200 and abs(r_gof.json()["chi_square"]) < 1e-9

    assert client.post("/api/equivalence/one-sample", json={"variable_name": "X", "values": [10.0, 10.1, 9.9, 10.2, 10.0], "lower_bound": -0.5, "upper_bound": 0.5, "target": 10.0, "alpha": 0.05}).json()["equivalent"] is True
    r_eq2 = client.post("/api/equivalence/two-sample", json={"sample1": [10.0, 10.1, 9.9, 10.2], "sample2": [10.1, 10.0, 10.2, 9.9], "lower_bound": -0.8, "upper_bound": 0.8, "alpha": 0.05, "equal_var": True})
    assert r_eq2.status_code == 200 and r_eq2.json()["equal_var"] is True
    assert client.post("/api/equivalence/paired", json={"sample1": [10.0, 11.0, 12.0, 13.0], "sample2": [10.05, 10.95, 12.02, 12.98], "lower_bound": -0.3, "upper_bound": 0.3, "alpha": 0.05}).status_code == 200
    assert client.post(
        "/api/equivalence/crossover-2x2",
        json={
            "response": [10.1, 10.2, 11.0, 10.9, 9.8, 9.9, 10.5, 10.6],
            "subject": ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4"],
            "period": [1, 2, 1, 2, 1, 2, 1, 2],
            "sequence": ["TR", "TR", "TR", "TR", "RT", "RT", "RT", "RT"],
            "treatment": ["T", "R", "T", "R", "R", "T", "R", "T"],
            "lower_bound": -1.5,
            "upper_bound": 1.5,
            "alpha": 0.05,
        },
    ).status_code == 200

    assert client.post("/api/power/estimation", json={"parameter": "Mean", "margin_of_error": 0.5, "confidence": 0.95, "planning_stdev": 2.0}).json()["required_sample_size"] > 20
    assert client.post("/api/power/calculate", json={"test_type": "One-Way ANOVA", "effects": [1.5, 2.0], "alpha": 0.05, "stdev": 1.2, "n_levels": 3, "target_powers": [0.8]}).json()["solving_for"] == "Sample Size"


def test_phase8_finish_and_graph_parity():
    import math

    # 1. GRAPH-10: 10-distribution Probability Plot Suite (including 3-P Weibull, Gamma, Logistic, Loglogistic, SEV, LEV)
    pos_sample = [12.4, 15.1, 16.8, 18.2, 20.5, 22.9, 24.0, 27.3, 30.1, 35.4, 41.2, 49.0]
    for dist_name in (
        "normal",
        "weibull",
        "weibull_3p",
        "lognormal",
        "exponential",
        "gamma",
        "logistic",
        "loglogistic",
        "smallest_extreme_value",
        "largest_extreme_value",
    ):
        r_pp = client.post(
            "/api/graph/probability-plot-suite",
            json={"values": pos_sample, "variable_name": "Life", "distribution": dist_name, "confidence": 0.90},
        )
        assert r_pp.status_code == 200, f"{dist_name} failed: {r_pp.text}"
        dp = r_pp.json()
        assert dp["anderson_darling"]["ad"] > 0
        assert len(dp["fit_line"]["x"]) == 120
        assert all(lo < hi for lo, hi in zip(dp["confidence_bands"]["x_low"], dp["confidence_bands"]["x_high"]))
        if dist_name == "weibull_3p":
            assert dp["params"]["threshold"] < min(pos_sample)

    # 2. STAT-02: Graphical Summary BY-group mode + single mode backwards compatibility
    r_gs_single = client.post(
        "/api/stat/graphical-summary",
        json={"variable_name": "Y", "values": [10, 12, 11, 13, 14, 15], "confidence": 0.90},
    )
    assert r_gs_single.status_code == 200 and "anderson_darling" in r_gs_single.json()

    r_gs_by = client.post(
        "/api/stat/graphical-summary",
        json={
            "variable_name": "Yield",
            "values": [10.1, 10.5, 11.2, 10.8, 11.0, 20.2, 21.1, 19.8, 20.5, 21.4],
            "group_values": ["A", "A", "A", "A", "A", "B", "B", "B", "B", "B"],
            "group_name": "Line",
            "confidence": 0.90,
        },
    )
    assert r_gs_by.status_code == 200
    d_by = r_gs_by.json()
    assert d_by["is_multi"] is True and d_by["by_name"] == "Line" and len(d_by["panels"]) == 2
    assert d_by["panels"][1]["descriptive"]["mean"] > d_by["panels"][0]["descriptive"]["mean"]

    # 3. STAT-39 / STAT-40 / STAT-41: Box-Cox Transformation on I-MR, Xbar-R, Xbar-S
    spc_vals = [10.2, 12.5, 15.1, 18.4, 22.0, 14.3, 17.8, 25.4, 19.2, 13.7, 16.5, 21.1]
    r_imr_bc = client.post(
        "/api/spc/imr",
        json={"variable_name": "Skewed", "values": spc_vals, "transform": "boxcox", "boxcox_mode": "lambda_0"},
    )
    assert r_imr_bc.status_code == 200
    d_imr = r_imr_bc.json()
    assert d_imr["boxcox_info"]["lambda"] == 0.0
    assert abs(d_imr["individuals"]["values"][0] - math.log(spc_vals[0])) < 1e-9

    r_xr_bc = client.post(
        "/api/spc/subgroup",
        json={"variable_name": "Skewed", "values": spc_vals, "chart_kind": "Xbar-R", "subgroup_size": 3, "transform": "boxcox", "boxcox_mode": "optimal"},
    )
    r_xs_bc = client.post(
        "/api/spc/subgroup",
        json={"variable_name": "Skewed", "values": spc_vals, "chart_kind": "Xbar-S", "subgroup_size": 3, "transform": "boxcox", "boxcox_mode": "custom", "boxcox_lambda": 0.5},
    )
    assert r_xr_bc.status_code == 200 and r_xr_bc.json()["boxcox_info"]["mode"] == "optimal"
    assert r_xs_bc.status_code == 200 and abs(r_xs_bc.json()["boxcox_info"]["lambda"] - 0.5) < 1e-9

    # Non-positive values must fail safely under Box-Cox
    r_bad_bc = client.post(
        "/api/spc/imr",
        json={"variable_name": "Bad", "values": [1.0, 0.0, 2.0, 3.0], "transform": "boxcox"},
    )
    assert r_bad_bc.status_code == 422


def test_p1_secondary_plots():
    """Phase 1 (P1): Optional secondary graph payloads for 9 hypothesis & ANOVA tools."""
    import numpy as np

    vals = [10.1, 10.4, 9.8, 10.6, 10.0, 10.3, 10.2, 9.9, 10.5, 16.5]

    # 1. Single-sample tools: default backward compat vs include_plots=True
    single_cases = [
        ("/api/stats/one-sample-z", {"variable_name": "ZVal", "values": vals, "known_sigma": 0.4, "hypothesized_mean": 10.0}, "z_value"),
        ("/api/stat/one-sample-t", {"variable_name": "TVal", "values": vals, "hypothesized_mean": 10.0}, "t_value"),
        ("/api/stats/variance-1sample", {"variable_name": "VarVal", "values": vals, "hypothesized_stdev": 0.5}, "chi2_stat"),
        ("/api/nonparam/sign-test", {"variable_name": "SignVal", "values": vals, "hypothesized_median": 10.0}, "p_value"),
        ("/api/stat/wilcoxon", {"variable_name": "WilVal", "values": vals, "hypothesized_median": 10.0}, "w_statistic"),
    ]
    exp_q1, exp_q3 = np.quantile(vals, [0.25, 0.75], method="weibull")
    for url, payload, stat_key in single_cases:
        r_off = client.post(url, json=payload)
        r_on = client.post(url, json={**payload, "include_plots": True})
        assert r_off.status_code == 200 and r_on.status_code == 200
        d_off, d_on = r_off.json(), r_on.json()
        assert "plot_data" not in d_off
        assert math.isclose(d_off[stat_key], d_on[stat_key], rel_tol=1e-12)
        pd = d_on["plot_data"]
        assert pd["values"] == vals
        assert sum(pd["histogram"]["counts"]) == len(vals)
        assert len(pd["histogram"]["bin_edges"]) == len(pd["histogram"]["counts"]) + 1
        assert math.isclose(pd["boxplot"]["q1"], float(exp_q1), rel_tol=1e-9)
        assert math.isclose(pd["boxplot"]["q3"], float(exp_q3), rel_tol=1e-9)
        assert 16.5 in pd["boxplot"]["outliers"]

    # 2. Paired t: plot_data must represent exact valid paired differences (excluding missing pairs)
    before = [12.0, 15.0, "*", 14.0, 18.0, 16.0]
    after = [10.0, 13.0, 11.0, 12.5, "*", 13.0]
    expected_diffs = [2.0, 2.0, 1.5, 3.0]
    r_pt_off = client.post("/api/stat/paired-t", json={"sample1": before, "sample2": after, "label1": "Pre", "label2": "Post"})
    r_pt_on = client.post("/api/stat/paired-t", json={"sample1": before, "sample2": after, "label1": "Pre", "label2": "Post", "include_plots": True})
    assert r_pt_off.status_code == 200 and r_pt_on.status_code == 200
    assert "plot_data" not in r_pt_off.json()
    pt_on = r_pt_on.json()
    assert math.isclose(r_pt_off.json()["t_value"], pt_on["t_value"], rel_tol=1e-12)
    assert pt_on["plot_data"]["values"] == expected_diffs
    assert math.isclose(pt_on["plot_data"]["mean"], pt_on["descriptive"]["mean"], rel_tol=1e-12)
    assert pt_on["plot_data"]["label"] == "Pre - Post"

    # 3. Summarized 1-Sample t and 2-Sample t must NOT fabricate raw plot_data
    r_1t_sum = client.post(
        "/api/stat/one-sample-t",
        json={"variable_name": "Sum1", "summarized": True, "summary_n": 15, "summary_mean": 10.2, "summary_stdev": 1.1, "include_plots": True},
    )
    r_2t_sum = client.post(
        "/api/stat/two-sample-t",
        json={"summarized": True, "summary_n1": 12, "summary_mean1": 10.0, "summary_stdev1": 1.2, "summary_n2": 14, "summary_mean2": 11.5, "summary_stdev2": 1.3, "include_plots": True},
    )
    assert r_1t_sum.status_code == 200 and r_2t_sum.status_code == 200
    assert "plot_data" not in r_1t_sum.json() and "plot_data" not in r_2t_sum.json()

    # 4. 2-Sample t & Mann-Whitney: raw unstacked vs stacked plot alignment
    g_a = [10.0, 11.0, 12.0, 11.5, 10.5]
    g_b = [14.0, 15.0, 16.0, 14.5, 15.5]
    for url in ("/api/stat/two-sample-t", "/api/stat/mann-whitney"):
        r_sep = client.post(url, json={"sample1": g_a, "sample2": g_b, "label1": "LineA", "label2": "LineB", "include_plots": True})
        r_stk = client.post(
            url,
            json={"sample1": g_a + g_b, "sample2": ["LineA"] * len(g_a) + ["LineB"] * len(g_b), "stacked": True, "include_plots": True},
        )
        r_off = client.post(url, json={"sample1": g_a, "sample2": g_b})
        assert r_sep.status_code == 200 and r_stk.status_code == 200 and r_off.status_code == 200
        assert "plot_data" not in r_off.json()
        for res in (r_sep.json(), r_stk.json()):
            grps = res["plot_data"]["groups"]
            assert [g["label"] for g in grps] == ["LineA", "LineB"]
            assert grps[0]["values"] == g_a and grps[1]["values"] == g_b
            assert math.isclose(grps[0]["boxplot"]["median"], 11.0, rel_tol=1e-9)
            assert math.isclose(grps[1]["boxplot"]["median"], 15.0, rel_tol=1e-9)

    # 5. One-Way ANOVA: stacked vs unstacked group plots
    g_c = [20.0, 21.0, 19.5, 20.5, 22.0]
    r_aov_off = client.post("/api/stat/one-way-anova", json={"sample_columns": [g_a, g_b, g_c], "sample_names": ["G1", "G2", "G3"]})
    r_aov_on = client.post("/api/stat/one-way-anova", json={"sample_columns": [g_a, g_b, g_c], "sample_names": ["G1", "G2", "G3"], "include_plots": True})
    assert r_aov_off.status_code == 200 and r_aov_on.status_code == 200
    assert "plot_data" not in r_aov_off.json()
    aov_on = r_aov_on.json()
    assert math.isclose(r_aov_off.json()["anova_table"][0]["f_value"], aov_on["anova_table"][0]["f_value"], rel_tol=1e-12)
    aov_grps = aov_on["plot_data"]["groups"]
    assert [g["label"] for g in aov_grps] == ["G1", "G2", "G3"]
    assert aov_grps[2]["values"] == g_c
    assert math.isclose(aov_grps[2]["mean"], float(np.mean(g_c)), rel_tol=1e-12)


def test_p3_probability_calc_rng_recode():
    """Phase 2 (P3): 3P/2P probability plots, Calc lag/date/text catalog, RNG stream, and interval recode."""
    import numpy as np

    # 1. 4 threshold distributions in Probability Plot Suite (shifted above threshold=100)
    rng = np.random.default_rng(12345)
    threshold_true = 100.0
    shifted_samples = {
        "lognormal_3p": (threshold_true + np.exp(0.5 + 0.4 * rng.standard_normal(40))).tolist(),
        "gamma_3p": (threshold_true + rng.gamma(shape=3.0, scale=4.0, size=40)).tolist(),
        "exponential_2p": (threshold_true + rng.exponential(scale=5.0, size=40)).tolist(),
        "loglogistic_3p": (threshold_true + 10.0 * (rng.uniform(0.02, 0.98, size=40) ** (-1.0 / 3.0) - 1.0) ** (-1.0) if False else (threshold_true + np.exp(1.2 + 0.35 * rng.logistic(size=40)))).tolist(),
    }
    for dist_name, sample_vals in shifted_samples.items():
        r = client.post(
            "/api/graph/probability-plot-suite",
            json={"variable_name": dist_name, "values": sample_vals, "distribution": dist_name, "confidence": 0.95},
        )
        assert r.status_code == 200, f"{dist_name} failed: {r.text}"
        d = r.json()
        assert d["distribution"] == dist_name
        assert d["n"] == len(sample_vals)
        assert math.isfinite(d["anderson_darling"]["ad"])
        assert d["params"]["threshold"] < min(sample_vals)
        assert len(d["fit_line"]["x"]) == 120
        assert len(d["confidence_bands"]["x_low"]) == len(sample_vals)
        assert all(math.isfinite(x) for x in d["fit_line"]["x"])

    # Constant or too-few observations must fail safely with 422
    assert client.post(
        "/api/graph/probability-plot-suite",
        json={"variable_name": "Const", "values": [5.0, 5.0, 5.0, 5.0, 5.0], "distribution": "lognormal_3p"},
    ).status_code == 422
    assert client.post(
        "/api/graph/probability-plot-suite",
        json={"variable_name": "Tiny", "values": [1.0, 2.0, 3.0], "distribution": "exponential_2p"},
    ).status_code == 422

    # 2. Calc Lag, Date, and Text Expression Catalog
    cols = {
        "C1": ["10", "15", "22", "*"],
        "D1": ["2025-01-10", "2025-03-05", "2025-12-25", "*"],
        "D2": ["2025-01-17", "2025-03-10", "2025-12-30", "2025-12-31"],
        "T1": ["  alpha ", "Beta-12", "gamma", "*"],
    }
    assert client.post("/api/calc/evaluate", json={"expression": "LAG(C1, 1)", "columns": cols}).json()["values"] == ["*", "10", "15", "22"]
    assert client.post("/api/calc/evaluate", json={"expression": "LEAD(C1, 1)", "columns": cols}).json()["values"] == ["15", "22", "*", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": "DIFF(C1, 1)", "columns": cols}).json()["values"] == ["*", "5.0", "7.0", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": "YEAR(D1)", "columns": cols}).json()["values"] == ["2025.0", "2025.0", "2025.0", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": "MONTH(D1)", "columns": cols}).json()["values"] == ["1.0", "3.0", "12.0", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": "DATEDIFF(D2, D1)", "columns": cols}).json()["values"] == ["7.0", "5.0", "5.0", "*"]
    r_dadd = client.post("/api/calc/evaluate", json={"expression": "DATEADD(D1, 5)", "columns": cols}).json()
    assert r_dadd["values"] == ["2025-01-15", "2025-03-10", "2025-12-30", "*"] and r_dadd["type"] == "text"
    assert client.post("/api/calc/evaluate", json={"expression": "UPPER(TRIM(T1))", "columns": cols}).json() == {"values": ["ALPHA", "BETA-12", "GAMMA", "*"], "type": "text"}
    assert client.post("/api/calc/evaluate", json={"expression": "LEN(TRIM(T1))", "columns": cols}).json() == {"values": ["5.0", "7.0", "5.0", "*"], "type": "numeric"}
    assert client.post("/api/calc/evaluate", json={"expression": "MID(TRIM(T1), 2, 3)", "columns": cols}).json()["values"] == ["lph", "eta", "amm", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": 'CONCAT(TRIM(T1), "-", C1)', "columns": cols}).json()["values"] == ["alpha-10", "Beta-12-15", "gamma-22", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": 'FIND("et", T1)', "columns": cols}).json()["values"] == ["0.0", "2.0", "0.0", "*"]
    assert client.post("/api/calc/evaluate", json={"expression": "YEAR(T1)", "columns": cols}).status_code == 422

    # 3. Server PCG64 RNG Stream Policy & Reproducibility (Set Base)
    r_sb = client.post("/api/calc/set-base", json={"seed": 42})
    assert r_sb.status_code == 200 and r_sb.json()["stream_active"] is True and r_sb.json()["base_seed"] == 42
    d1 = client.post("/api/calc/random-dist", json={"n": 6, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}).json()["columns"][0]
    d2 = client.post("/api/calc/random-dist", json={"n": 6, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}).json()["columns"][0]
    assert d1 != d2
    st_mid = client.get("/api/calc/rng-status").json()
    assert st_mid["draw_count"] == 2
    # Isolated explicit-seed call must not disturb stream draw_count
    iso_a = client.post("/api/calc/random-dist", json={"n": 5, "distribution": "uniform", "params": {"low": 0, "high": 1}, "seed": 777}).json()["columns"][0]
    iso_b = client.post("/api/calc/random-dist", json={"n": 5, "distribution": "uniform", "params": {"low": 0, "high": 1}, "seed": 777}).json()["columns"][0]
    assert iso_a == iso_b
    assert client.get("/api/calc/rng-status").json()["draw_count"] == 2
    # Resetting base=42 replays the exact two-step sequence [d1, d2]
    assert client.post("/api/calc/set-base", json={"seed": 42}).status_code == 200
    d1_rep = client.post("/api/calc/random-dist", json={"n": 6, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}).json()["columns"][0]
    d2_rep = client.post("/api/calc/random-dist", json={"n": 6, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}).json()["columns"][0]
    assert d1 == d1_rep and d2 == d2_rep
    assert client.post("/api/calc/set-base", json={"seed": None}).json()["stream_active"] is False

    # 4. Data Interval-Range Recode with boundaries and missing values
    rec = client.post(
        "/api/data/recode",
        json={
            "values": ["-5", "0", "49.9", "50", "100", "120", "*"],
            "mappings": [],
            "interval_rules": [
                {"lower": None, "upper": 0.0, "lower_inclusive": True, "upper_inclusive": False, "to_val": "Neg"},
                {"lower": 0.0, "upper": 50.0, "lower_inclusive": True, "upper_inclusive": False, "to_val": "Low"},
                {"lower": 50.0, "upper": 100.0, "lower_inclusive": True, "upper_inclusive": True, "to_val": "OK"},
            ],
            "missing_to": "Missing",
            "default_to": "Out",
        },
    )
    assert rec.status_code == 200
    assert rec.json() == {"values": ["Neg", "Low", "Low", "OK", "OK", "Out", "Missing"], "type": "text"}
    # Missing cells preserved when missing_to omitted
    rec_keep_miss = client.post(
        "/api/data/recode",
        json={
            "values": ["10", "*", ""],
            "interval_rules": [{"lower": 0, "upper": 20, "lower_inclusive": True, "upper_inclusive": True, "to_val": "1"}],
        },
    )
    assert rec_keep_miss.status_code == 200 and rec_keep_miss.json()["values"] == ["1", "*"]
    # Invalid interval bounds rejected cleanly
    assert client.post(
        "/api/data/recode",
        json={
            "values": ["10"],
            "interval_rules": [{"lower": 20, "upper": 10, "lower_inclusive": True, "upper_inclusive": True, "to_val": "Bad"}],
        },
    ).status_code == 422
    assert client.post(
        "/api/data/recode",
        json={
            "values": ["10"],
            "interval_rules": [{"lower": 10, "upper": 10, "lower_inclusive": True, "upper_inclusive": False, "to_val": "Empty"}],
        },
    ).status_code == 422


def test_p2_advanced_modeling():
    """Phase 3 (P2): Interactive Regression Predict API, GLM Random Factors/Tukey, and MANOVA Custom Contrasts."""
    # 1. Regression Predict with continuous + categorical predictors & invalid level guard
    x_temp = [100, 110, 120, 130, 100, 110, 120, 130]
    cat_line = ["L1", "L1", "L1", "L1", "L2", "L2", "L2", "L2"]
    y_yield = [50.2, 52.1, 54.0, 56.3, 55.1, 57.4, 59.8, 62.1]
    reg_payload = {
        "response_name": "Yield",
        "predictor_names": ["Temp"],
        "response": y_yield,
        "predictors": [x_temp],
        "categorical_names": ["Line"],
        "categorical_predictors": [cat_line],
        "include_interactions": True,
        "confidence": 0.95,
    }
    r_reg = client.post("/api/stat/regression", json=reg_payload)
    assert r_reg.status_code == 200
    assert r_reg.json()["categorical_factors"][0]["levels"] == ["L1", "L2"]

    r_pred = client.post(
        "/api/regression/predict",
        json={**reg_payload, "new_continuous": [[115.0, 125.0]], "new_categorical": [["L1", "L2"]]},
    )
    assert r_pred.status_code == 200
    preds = r_pred.json()["predictions"]
    assert len(preds) == 2
    for pr in preds:
        assert pr["ci_low"] < pr["fit"] < pr["ci_high"]
        assert pr["pi_low"] < pr["ci_low"] and pr["pi_high"] > pr["ci_high"]
        assert pr["se_fit"] > 0.0

    # Invalid unseen categorical factor level must fail safely
    assert client.post(
        "/api/regression/predict",
        json={**reg_payload, "new_continuous": [[115.0]], "new_categorical": [["L99"]]},
    ).status_code == 422

    # 2A. GLM Tukey Pairwise Equivalence vs One-Way ANOVA Tukey
    g_resp = [10.1, 10.5, 10.2, 10.8, 15.2, 15.6, 15.1, 15.9, 20.3, 20.7, 20.1, 20.5]
    g_fac = ["A"] * 4 + ["B"] * 4 + ["C"] * 4
    r_aov = client.post(
        "/api/stat/one-way-anova",
        json={"response_name": "Y", "factor_name": "Grp", "response": g_resp, "factor": g_fac, "comparisons": ["tukey"], "confidence": 0.95},
    ).json()
    r_glm_tuk = client.post(
        "/api/anova/glm",
        json={"response_name": "Y", "response": g_resp, "factor_names": ["Grp"], "factor_columns": [g_fac], "tukey_factors": ["Grp"], "confidence": 0.95},
    )
    assert r_glm_tuk.status_code == 200
    glm_pw = r_glm_tuk.json()["tukey_comparisons"][0]["pairwise"]
    aov_pw = r_aov["tukey_pairwise"]
    assert len(glm_pw) == len(aov_pw) == 3
    for gp, ap in zip(glm_pw, aov_pw):
        assert gp["comparison"] == ap["comparison"]
        assert math.isclose(gp["diff"], ap["diff"], abs_tol=1e-8)
        assert math.isclose(gp["se_diff"], ap["se_diff"] * math.sqrt(2.0), abs_tol=1e-8)
        assert math.isclose(gp["ci_low"], ap["ci_low"], abs_tol=1e-8)
        assert math.isclose(gp["ci_high"], ap["ci_high"], abs_tol=1e-8)
        assert math.isclose(gp["adjusted_p"], ap["adjusted_p"], abs_tol=1e-8)

    # 2B. Balanced Mixed 2-Way GLM (A Fixed, B Random, A*B Interaction -> F_A = MS_A / MS_AB)
    # 2 fixed levels (A1, A2) x 3 random batches (B1, B2, B3) x 2 reps = 12 balanced obs
    fac_a = ["A1"] * 6 + ["A2"] * 6
    fac_b = (["B1", "B1", "B2", "B2", "B3", "B3"]) * 2
    y_mix = [10.0, 10.4, 14.0, 14.6, 12.2, 12.6, 15.0, 15.4, 19.2, 19.8, 16.9, 17.3]
    r_mix = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Strength",
            "response": y_mix,
            "factor_names": ["Machine", "Batch"],
            "factor_columns": [fac_a, fac_b],
            "include_interactions": True,
            "random_factors": ["Batch"],
            "tukey_factors": ["Machine"],
            "confidence": 0.95,
        },
    )
    assert r_mix.status_code == 200, r_mix.text
    dmix = r_mix.json()
    assert dmix["balanced_design"] is True
    aov_map = {row["source"]: row for row in dmix["anova_table"]}
    assert aov_map["Machine"]["error_term"] == "Machine * Batch"
    assert math.isclose(
        aov_map["Machine"]["f_value"],
        aov_map["Machine"]["adj_ms"] / aov_map["Machine * Batch"]["adj_ms"],
        rel_tol=1e-9,
    )
    assert len(dmix["expected_mean_squares"]) == 4
    assert math.isclose(sum(v["pct_total"] for v in dmix["variance_components"][:-1]), 100.0, rel_tol=1e-6)
    assert dmix["tukey_comparisons"][0]["error_term"] == "Machine * Batch"
    assert client.post(
        "/api/anova/glm",
        json={"response": y_mix, "factor_names": ["Machine", "Batch"], "factor_columns": [fac_a, fac_b], "random_factors": ["Batch"], "tukey_factors": ["Batch"]},
    ).status_code == 422

    # 3. MANOVA Custom Linear Contrast Matrices (Dimensions, Rank, Estimability & Exact Criteria Match)
    mv_y1 = [10.1, 10.5, 9.9, 10.3, 14.2, 14.6, 14.0, 14.4, 18.1, 18.5, 17.9, 18.3]
    mv_y2 = [20.2, 20.6, 19.8, 20.4, 22.1, 22.5, 21.9, 22.3, 27.0, 27.4, 26.8, 27.2]
    mv_fac = ["A"] * 4 + ["B"] * 4 + ["C"] * 4
    r_mv = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [mv_y1, mv_y2],
            "factor_names": ["Method"],
            "factor_columns": [mv_fac],
            "contrasts": [
                {"name": "Full Basis Contrast", "factor": "Method", "matrix": [[1, -1, 0], [1, 1, -2]]},
                {"name": "A vs Mean(B,C)", "factor": "Method", "matrix": [[1, -0.5, -0.5]]},
            ],
        },
    )
    assert r_mv.status_code == 200, r_mv.text
    mv_json = r_mv.json()
    factor_crit = {c["criterion"]: c for c in mv_json["terms"][0]["criteria"]}
    full_c = mv_json["custom_contrasts"][0]
    assert full_c["rank"] == 2 and full_c["df_hypothesis"] == 2 and full_c["estimable"] is True
    full_crit = {c["criterion"]: c for c in full_c["criteria"]}
    # Spanning the full 2-df Method subspace MUST match overall Factor MANOVA criteria exactly
    for cname in ("Wilks' Lambda", "Pillai's Trace", "Lawley-Hotelling Trace", "Roy's Largest Root"):
        assert math.isclose(full_crit[cname]["value"], factor_crit[cname]["value"], rel_tol=1e-6)
        assert math.isclose(full_crit[cname]["f_value"], factor_crit[cname]["f_value"], rel_tol=1e-5)
        assert math.isclose(full_crit[cname]["p_value"], factor_crit[cname]["p_value"], abs_tol=1e-6)

    c1 = mv_json["custom_contrasts"][1]
    assert c1["df_hypothesis"] == 1 and c1["rank"] == 1
    assert c1["criteria"][0]["p_value"] < 0.001

    # Reject rank-deficient, wrong-dimension, and zero-rank contrast matrices safely
    for bad_mat in ([[1, -1]], [[0, 0, 0]], [[1, -1, 0], [2, -2, 0]]):
        r_bad = client.post(
            "/api/anova/manova",
            json={
                "response_names": ["Y1", "Y2"],
                "response_columns": [mv_y1, mv_y2],
                "factor_names": ["Method"],
                "factor_columns": [mv_fac],
                "contrasts": [{"name": "Bad", "factor": "Method", "matrix": bad_mat}],
            },
        )
        assert r_bad.status_code == 422









