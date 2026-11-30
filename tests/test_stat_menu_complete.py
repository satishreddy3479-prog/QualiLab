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
