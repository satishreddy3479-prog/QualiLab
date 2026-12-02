"""Comprehensive unit and API tests for the complete Calc suite."""

from __future__ import annotations

import math

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend.api import app
from stat_engine.core.validation import ValidationError
from stat_engine.data_calc.calc_suite import (
    compute_column_statistics,
    compute_row_statistics,
    generate_patterned_arbitrary,
    generate_patterned_dates_arbitrary,
    generate_patterned_dates_simple,
    generate_patterned_text,
    make_indicator_variables,
    make_mesh_data,
    standardize_columns,
)
from stat_engine.data_calc.matrices import (
    matrix_arithmetic,
    matrix_define_constant,
    matrix_diagonal,
    matrix_eigen,
    matrix_invert,
    matrix_transpose,
    parse_text_grid_to_matrix,
)
from stat_engine.data_calc.operations import evaluate_column_expression
from stat_engine.data_calc.prob_calc import evaluate_probability_distribution
from stat_engine.data_calc.random_gen import generate_random_distribution, sample_from_columns
from stat_engine.data_calc.resampling import (
    bootstrap_1sample,
    bootstrap_2sample_means,
    randomization_test_1mean,
    randomization_test_1prop,
    randomization_test_2means,
)

client = TestClient(app)


# ---------------------------------------------------------------------------
# 1. Column Statistics & Row Statistics
# ---------------------------------------------------------------------------


def test_column_statistics_all_stats_and_missing():
    data = [2.0, 4.0, "*", 6.0, 8.0]
    # Independent analytical checks on [2, 4, 6, 8]:
    # sum=20, mean=5, variance=20/3, stdev=sqrt(20/3), median=5, min=2, max=8, range=6, ssq=120
    expected = {
        "sum": 20.0,
        "mean": 5.0,
        "variance": 20.0 / 3.0,
        "stdev": math.sqrt(20.0 / 3.0),
        "median": 5.0,
        "minimum": 2.0,
        "maximum": 8.0,
        "range": 6.0,
        "n": 4.0,
        "n_missing": 1.0,
        "ssq": 120.0,
    }
    for stat_name, ref_val in expected.items():
        res = compute_column_statistics(data, stat=stat_name, variable_name="X")
        assert res["n"] == 4
        assert res["n_missing"] == 1
        assert math.isclose(res["value"], ref_val, rel_tol=1e-9, abs_tol=1e-12), stat_name

    with pytest.raises(ValidationError):
        compute_column_statistics([5.0], stat="stdev", variable_name="Single")


def test_row_statistics_across_columns():
    cols = [
        [10, 20, "*"],
        [20, 40, "*"],
        [30, "*", 5],
    ]
    res_mean = compute_row_statistics(cols, stat="mean")
    assert res_mean["n_rows"] == 3
    assert res_mean["n_missing_rows"] == 0
    assert [float(x) for x in res_mean["values"]] == [20.0, 30.0, 5.0]

    res_sd = compute_row_statistics(cols, stat="stdev")
    assert res_sd["n_missing_rows"] == 1
    assert res_sd["values"][2] == "*"
    assert math.isclose(float(res_sd["values"][0]), 10.0, abs_tol=1e-9)
    assert math.isclose(float(res_sd["values"][1]), math.sqrt(200.0), abs_tol=1e-9)


# ---------------------------------------------------------------------------
# 2. Standardize (all 6 modes)
# ---------------------------------------------------------------------------


def test_standardize_all_modes_and_guards():
    col = [10, 20, "*", 30]
    z = standardize_columns([col], ["X"], method="zscore")
    assert z["columns"][0] == ["-1.0", "0.0", "*", "1.0"]

    sub_m = standardize_columns([col], ["X"], method="subtract_mean")
    assert sub_m["columns"][0] == ["-10.0", "0.0", "*", "10.0"]

    div_s = standardize_columns([col], ["X"], method="divide_sd")
    assert div_s["columns"][0] == ["1.0", "2.0", "*", "3.0"]

    spec = standardize_columns([col], ["X"], method="specify", subtract_val=10.0, divide_val=5.0)
    assert spec["columns"][0] == ["0.0", "2.0", "*", "4.0"]

    r01 = standardize_columns([col], ["X"], method="range_0_1")
    assert r01["columns"][0] == ["0.0", "0.5", "*", "1.0"]

    rpm1 = standardize_columns([col], ["X"], method="range_pm1")
    assert rpm1["columns"][0] == ["-1.0", "0.0", "*", "1.0"]

    with pytest.raises(ValidationError):
        standardize_columns([[5, 5, 5]], ["Const"], method="zscore")
    with pytest.raises(ValidationError):
        standardize_columns([[1, 2]], ["X"], method="specify", subtract_val=0.0, divide_val=0.0)


# ---------------------------------------------------------------------------
# 3. Patterned Data, Mesh Data, Indicator Variables & Calculator Functions
# ---------------------------------------------------------------------------


def test_patterned_data_modes():
    assert generate_patterned_arbitrary([1.5, 3.0], repeat_each=2, repeat_sequence=2) == [
        1.5, 1.5, 3.0, 3.0, 1.5, 1.5, 3.0, 3.0
    ]
    assert generate_patterned_text(["A", "B"], repeat_each=2, repeat_sequence=2) == [
        "A", "A", "B", "B", "A", "A", "B", "B"
    ]
    dates_d = generate_patterned_dates_simple("2026-01-01", "2026-01-03", step=1, unit="days")
    assert dates_d == ["2026-01-01", "2026-01-02", "2026-01-03"]

    dates_m = generate_patterned_dates_simple("2026-01-31", "2026-03-31", step=1, unit="months")
    assert dates_m == ["2026-01-31", "2026-02-28", "2026-03-31"]

    dates_arb = generate_patterned_dates_arbitrary(["2026-01-01", "2026-02-15"], repeat_each=2)
    assert dates_arb == ["2026-01-01", "2026-01-01", "2026-02-15", "2026-02-15"]


def test_mesh_and_indicators():
    mesh = make_mesh_data(0.0, 2.0, 3, 10.0, 20.0, 2)
    assert mesh["n_rows"] == 6
    assert mesh["x"] == [0.0, 0.0, 1.0, 1.0, 2.0, 2.0]
    assert mesh["y"] == [10.0, 20.0, 10.0, 20.0, 10.0, 20.0]

    ind = make_indicator_variables(["High", "Low", "*", "High"], "Level")
    assert ind["levels"] == ["High", "Low"]
    assert ind["indicators"][0]["values"] == ["1", "0", "*", "1"]
    assert ind["indicators"][1]["values"] == ["0", "1", "*", "0"]


def test_calculator_extended_functions():
    cols = {"C1": [1.2, 4.0, 9.8]}
    assert evaluate_column_expression("SQ(C1)", cols) == ["1.44", "16.0", "96.04"]
    assert evaluate_column_expression("CEIL(C1)", cols) == ["2.0", "4.0", "10.0"]
    assert evaluate_column_expression("FLOOR(C1)", cols) == ["1.0", "4.0", "9.0"]
    assert evaluate_column_expression("COUNT(C1)", cols) == ["3.0", "3.0", "3.0"]
    assert evaluate_column_expression("RANGE(C1)", cols) == ["8.6", "8.6", "8.6"]


# ---------------------------------------------------------------------------
# 4. Random Data (All 26 Distributions + Sample From Columns)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "dist,params",
    [
        ("chi2", {"df": 4}),
        ("normal", {"mean": 100, "stdev": 5}),
        ("f", {"dfn": 3, "dfd": 12}),
        ("t", {"df": 8}),
        ("uniform", {"low": -2, "high": 5}),
        ("bernoulli", {"p": 0.35}),
        ("binomial", {"trials": 10, "p": 0.4}),
        ("geometric", {"p": 0.25}),
        ("negbinomial", {"r": 4, "p": 0.5}),
        ("hypergeometric", {"pop_n": 40, "m_good": 15, "sample_n": 8}),
        ("discrete", {"values": [1, 5, 10], "probs": [0.2, 0.5, 0.3]}),
        ("integer", {"low": 1, "high": 6}),
        ("poisson", {"mean": 3.5}),
        ("beta", {"a": 2, "b": 5}),
        ("cauchy", {"loc": 0, "scale": 1}),
        ("exponential", {"scale": 2.5}),
        ("gamma", {"shape": 3, "scale": 2}),
        ("laplace", {"loc": 1, "scale": 2}),
        ("lev", {"loc": 10, "scale": 2}),
        ("logistic", {"loc": 0, "scale": 1}),
        ("loglogistic", {"shape": 3, "scale": 2}),
        ("lognormal", {"loc": 0, "scale": 0.5}),
        ("sev", {"loc": 10, "scale": 2}),
        ("triangular", {"low": 0, "mode": 2, "high": 10}),
        ("weibull", {"shape": 2, "scale": 5}),
    ],
)
def test_random_univariate_25_distributions(dist, params):
    r1 = generate_random_distribution(40, dist, params, seed=42)
    r2 = generate_random_distribution(40, dist, params, seed=42)
    assert len(r1["columns"]) == 1
    assert len(r1["columns"][0]) == 40
    assert r1["columns"][0] == r2["columns"][0]
    assert all(math.isfinite(x) for x in r1["columns"][0])


def test_random_multivariate_normal_and_sample_from_columns():
    mvn = generate_random_distribution(
        50,
        "mvn",
        {"means": [10.0, 20.0], "cov": [[4.0, 1.5], [1.5, 9.0]]},
        seed=123,
    )
    assert len(mvn["columns"]) == 2
    assert len(mvn["columns"][0]) == 50

    with pytest.raises(ValidationError):
        generate_random_distribution(
            10,
            "mvn",
            {"means": [0, 0], "cov": [[1, 5], [5, 1]]},  # indefinite covariance
        )

    samp = sample_from_columns([[1, 2, 3, 4], ["A", "B", "C", "D"]], n=3, replace=False, seed=7)
    assert samp["n"] == 3
    assert len(samp["columns"][0]) == 3

    with pytest.raises(ValidationError):
        sample_from_columns([[1, 2]], n=5, replace=False)


# ---------------------------------------------------------------------------
# 5. Resampling (Bootstrap & Randomization Tests)
# ---------------------------------------------------------------------------


def test_resampling_bootstrap_and_randomization():
    x = [10.0, 12.0, 14.0, 16.0, 18.0, 20.0]
    b1 = bootstrap_1sample(x, stat="mean", n_boot=400, confidence=0.95, seed=99)
    assert math.isclose(b1["observed"], 15.0, abs_tol=1e-12)
    assert b1["ci_low"] < b1["observed"] < b1["ci_high"]
    assert len(b1["distribution"]) == 400

    y = [2.0, 4.0, 6.0, 8.0]
    b2 = bootstrap_2sample_means(x, y, n_boot=400, confidence=0.95, seed=99)
    assert math.isclose(b2["observed"], 10.0, abs_tol=1e-12)
    assert b2["ci_low"] > 0.0

    r1m = randomization_test_1mean(x, null_mean=0.0, n_perm=500, alternative="two-sided", seed=99)
    assert r1m["p_value"] < 0.05

    r1p = randomization_test_1prop(events=18, trials=20, null_p=0.5, n_sim=500, alternative="greater", seed=99)
    assert math.isclose(r1p["observed"], 0.9, abs_tol=1e-12)
    assert r1p["p_value"] < 0.01

    r2m = randomization_test_2means(x, y, n_perm=500, alternative="two-sided", seed=99)
    assert r2m["p_value"] < 0.05


# ---------------------------------------------------------------------------
# 6. Probability Distributions Evaluator (Independent Exact Reference Checks)
# ---------------------------------------------------------------------------


def test_probability_distributions_exact_references():
    # Exact binomial cumulative probability from independent analytical sum:
    # Binomial(10, 0.5): P(X <= 2) = (1 + 10 + 45) / 1024 = 56 / 1024 = 0.0546875
    binom_cdf = evaluate_probability_distribution(
        "binomial", "cdf", {"trials": 10, "p": 0.5}, input_constant=2
    )
    assert math.isclose(binom_cdf["rows"][0]["result"], 56.0 / 1024.0, abs_tol=1e-12)

    # Exact Binomial(500, 0.01): P(X = 1) = 500 * 0.01 * (0.99**499) = 0.033184266...
    binom_pmf = evaluate_probability_distribution(
        "binomial", "pdf", {"trials": 500, "p": 0.01}, input_constant=1
    )
    ref_pmf = 500.0 * 0.01 * (0.99 ** 499)
    assert math.isclose(binom_pmf["rows"][0]["result"], ref_pmf, abs_tol=1e-12)

    # Normal(0, 1) inverse CDF at 0.975
    norm_inv = evaluate_probability_distribution(
        "normal", "invcdf", {"mean": 0.0, "stdev": 1.0}, input_constant=0.975
    )
    assert math.isclose(norm_inv["rows"][0]["result"], 1.959963984540054, abs_tol=1e-9)

    # Continuous PDF/CDF round-trip across distributions (including Threshold & Noncentrality)
    for d, params, p_probe in [
        ("exponential", {"scale": 2.0, "threshold": 10.0}, 0.6),
        ("weibull", {"shape": 2.5, "scale": 10.0, "threshold": 5.0}, 0.7),
        ("gamma", {"shape": 3.0, "scale": 1.5, "threshold": -2.0}, 0.4),
        ("chi2", {"df": 6.0, "nc": 2.5}, 0.8),
        ("t", {"df": 7.0, "nc": 1.5}, 0.9),
        ("f", {"dfn": 4.0, "dfd": 12.0, "nc": 3.0}, 0.85),
        ("beta", {"a": 2.0, "b": 5.0}, 0.3),
        ("lognormal", {"loc": 1.0, "scale": 0.4, "threshold": 3.0}, 0.5),
        ("loglogistic", {"loc": 0.0, "scale": 1.0, "threshold": 10.0}, 0.5),
        ("logistic", {"loc": 2.0, "scale": 1.5}, 0.75),
        ("laplace", {"loc": 0.0, "scale": 2.0}, 0.25),
        ("cauchy", {"loc": 0.0, "scale": 1.0}, 0.75),
        ("lev", {"loc": 10.0, "scale": 2.0}, 0.6),
        ("sev", {"loc": 10.0, "scale": 2.0}, 0.4),
        ("triangular", {"low": 0.0, "mode": 2.0, "high": 10.0}, 0.6),
        ("uniform", {"low": -1.0, "high": 3.0}, 0.5),
    ]:
        q = evaluate_probability_distribution(d, "invcdf", params, input_constant=p_probe)["rows"][0]["result"]
        back = evaluate_probability_distribution(d, "cdf", params, input_constant=q)["rows"][0]["result"]
        assert math.isclose(back, p_probe, abs_tol=1e-7), d

    # Exact Poisson(mean=3, x=1) PMF = 3 * e^-3 = 0.1493612051...
    pois_pmf = evaluate_probability_distribution("poisson", "pdf", {"mean": 3}, input_constant=1)
    assert pois_pmf["is_discrete"] is True
    assert math.isclose(pois_pmf["rows"][0]["result"], 3.0 * math.exp(-3.0), abs_tol=1e-9)

    # Loglogistic Minitab median at threshold + exp(loc) = 10 + 1 = 11 -> CDF = 0.5
    ll_med = evaluate_probability_distribution("loglogistic", "cdf", {"loc": 0.0, "scale": 0.5, "threshold": 10.0}, input_constant=11.0)
    assert math.isclose(ll_med["rows"][0]["result"], 0.5, abs_tol=1e-12)

    # Geometric & Negative Binomial: trials vs non-events exact shift identity
    geom_trials = evaluate_probability_distribution("geometric", "pdf", {"p": 0.3, "count_mode": "trials"}, input_constant=3)["rows"][0]["result"]
    geom_fail = evaluate_probability_distribution("geometric", "pdf", {"p": 0.3, "count_mode": "nonevents"}, input_constant=2)["rows"][0]["result"]
    assert math.isclose(geom_trials, geom_fail, abs_tol=1e-12)
    assert math.isclose(geom_trials, (0.7 ** 2) * 0.3, abs_tol=1e-12)

    nb_trials = evaluate_probability_distribution("negbinomial", "pdf", {"r": 3, "p": 0.4, "count_mode": "trials"}, input_constant=5)["rows"][0]["result"]
    nb_fail = evaluate_probability_distribution("negbinomial", "pdf", {"r": 3, "p": 0.4, "count_mode": "nonevents"}, input_constant=2)["rows"][0]["result"]
    assert math.isclose(nb_trials, nb_fail, abs_tol=1e-12)

    # Integer discrete uniform [1..6]
    int_pmf = evaluate_probability_distribution("integer", "pdf", {"low": 1, "high": 6}, input_constant=4)
    assert math.isclose(int_pmf["rows"][0]["result"], 1.0 / 6.0, abs_tol=1e-12)
    int_cdf = evaluate_probability_distribution("integer", "cdf", {"low": 1, "high": 6}, input_constant=4)
    assert math.isclose(int_cdf["rows"][0]["result"], 4.0 / 6.0, abs_tol=1e-12)

    # Custom Discrete arbitrary real values
    disc_res = evaluate_probability_distribution(
        "discrete",
        "cdf",
        {"values": [1.5, 2.5, 5.0], "probs": [0.2, 0.5, 0.3]},
        values=[1.5, 2.5, 5.0],
    )
    assert [round(r["result"], 6) for r in disc_res["rows"]] == [0.2, 0.7, 1.0]
    disc_inv = evaluate_probability_distribution(
        "discrete",
        "invcdf",
        {"values": [1.5, 2.5, 5.0], "probs": [0.2, 0.5, 0.3]},
        input_constant=0.6,
    )
    assert disc_inv["rows"][0]["result"] == 2.5


def test_graph_probability_distribution_all_23_and_sub_options():
    # All 23 Minitab Graph > Probability Distribution Plot distributions render cleanly
    dist_cases = [
        ("normal", {"mean": 0, "stdev": 1}),
        ("chi2", {"df": 5, "nc": 1.0}),
        ("t", {"df": 8, "nc": 0.5}),
        ("f", {"dfn": 3, "dfd": 15, "nc": 1.0}),
        ("uniform", {"low": 0, "high": 10}),
        ("binomial", {"trials": 20, "p": 0.3}),
        ("geometric", {"p": 0.4, "count_mode": "trials"}),
        ("geometric", {"p": 0.4, "count_mode": "nonevents"}),
        ("negbinomial", {"r": 4, "p": 0.5, "count_mode": "trials"}),
        ("hypergeometric", {"pop_n": 40, "m_good": 15, "sample_n": 8}),
        ("integer", {"low": 1, "high": 6}),
        ("poisson", {"mean": 42}),
        ("beta", {"a": 2, "b": 4}),
        ("cauchy", {"loc": 0, "scale": 1}),
        ("exponential", {"scale": 2, "threshold": 5}),
        ("gamma", {"shape": 2, "scale": 3, "threshold": 1}),
        ("laplace", {"loc": 0, "scale": 1}),
        ("lev", {"loc": 0, "scale": 1}),
        ("logistic", {"loc": 0, "scale": 1}),
        ("loglogistic", {"loc": 0, "scale": 0.5, "threshold": 2}),
        ("lognormal", {"loc": 0, "scale": 0.6, "threshold": 1}),
        ("sev", {"loc": 0, "scale": 1}),
        ("triangular", {"low": 0, "mode": 2, "high": 5}),
        ("weibull", {"shape": 2, "scale": 10, "threshold": 5}),
    ]
    for dname, dparams in dist_cases:
        resp = client.post(
            "/api/graph/probability-distribution",
            json={"distribution": dname, "params": dparams, "view_mode": "probability", "shade_mode": "probability", "tail": "right", "prob": 0.05},
        )
        assert resp.status_code == 200, (dname, resp.text)
        body = resp.json()
        assert len(body["xs"]) > 0
        assert 0.0 <= body["shaded_prob"] <= 1.0

    # Vary Parameters with 3 curves cleanly
    r_vary3 = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "normal",
            "params": {"mean": 0, "stdev": 1},
            "view_mode": "vary_params",
            "compare_params": [{"mean": 1.5, "stdev": 1}, {"mean": 3.0, "stdev": 1.5}],
        },
    )
    assert r_vary3.status_code == 200
    assert len(r_vary3.json()["extra_series"]) == 3


# ---------------------------------------------------------------------------
# 7. Matrices (All 7 Operations)
# ---------------------------------------------------------------------------


def test_matrices_all_operations():
    imp = parse_text_grid_to_matrix("2 1\n1 3")
    assert imp["shape"] == [2, 2]
    assert imp["matrix"] == [[2.0, 1.0], [1.0, 3.0]]

    cols_2x2 = imp["columns"]
    tr = matrix_transpose([[1, 2], [3, 4], [5, 6]])  # 2x3 matrix stored as 3 cols of length 2
    assert tr["shape"] == [3, 2]
    assert tr["matrix"] == [[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]]

    inv = matrix_invert(cols_2x2)
    # Inverse of [[2,1],[1,3]] = [[0.6,-0.2],[-0.2,0.4]], det=5
    assert math.isclose(inv["determinant"], 5.0, abs_tol=1e-10)
    assert np.allclose(np.array(imp["matrix"]) @ np.array(inv["matrix"]), np.eye(2), atol=1e-10)

    with pytest.raises(ValidationError):
        matrix_invert([[1, 2], [2, 4]])  # singular

    const_m = matrix_define_constant(2, 3, 7.0)
    assert const_m["shape"] == [2, 3]
    assert const_m["matrix"] == [[7.0, 7.0, 7.0], [7.0, 7.0, 7.0]]

    diag_build = matrix_diagonal([[4, 9]])
    assert diag_build["matrix"] == [[4.0, 0.0], [0.0, 9.0]]
    diag_extract = matrix_diagonal(cols_2x2)
    assert diag_extract["matrix"] == [[2.0], [3.0]]

    eig = matrix_eigen(cols_2x2)
    # Eigenvalues of [[2,1],[1,3]]: (5 +/- sqrt(5))/2
    l1 = (5.0 + math.sqrt(5.0)) / 2.0
    l2 = (5.0 - math.sqrt(5.0)) / 2.0
    assert math.isclose(eig["eigenvalues"][0], l1, abs_tol=1e-9)
    assert math.isclose(eig["eigenvalues"][1], l2, abs_tol=1e-9)

    mul = matrix_arithmetic(cols_2x2, "mul", inv["columns"])
    assert np.allclose(np.array(mul["matrix"]), np.eye(2), atol=1e-10)

    scaled = matrix_arithmetic(cols_2x2, "scalar_mul", scalar=3.0)
    assert scaled["matrix"] == [[6.0, 3.0], [3.0, 9.0]]


# ---------------------------------------------------------------------------
# 8. FastAPI End-to-End Smoke Tests for All New Calc Routes
# ---------------------------------------------------------------------------


def test_calc_api_endpoints_e2e():
    assert client.post("/api/calc/column-statistics", json={"values": [1, 2, 3], "stat": "sum"}).status_code == 200
    assert client.post("/api/calc/row-statistics", json={"columns": [[1, 2], [3, 4]], "stat": "mean"}).status_code == 200
    assert client.post("/api/calc/standardize", json={"columns": [[10, 20, 30]], "method": "zscore"}).status_code == 200
    assert client.post("/api/calc/patterned-arbitrary", json={"values": [1, 3], "repeat_each": 2}).status_code == 200
    assert client.post("/api/calc/patterned-text", json={"values": ["A", "B"]}).status_code == 200
    assert client.post("/api/calc/patterned-date-simple", json={"start_iso": "2026-01-01", "end_iso": "2026-01-03"}).status_code == 200
    assert client.post("/api/calc/patterned-date-arbitrary", json={"dates_iso": ["2026-01-01"]}).status_code == 200
    assert client.post("/api/calc/mesh", json={"x_low": 0, "x_high": 1, "nx": 3, "y_low": 0, "y_high": 1, "ny": 3}).status_code == 200
    assert client.post("/api/calc/indicator", json={"values": ["A", "B", "A"]}).status_code == 200
    assert client.post("/api/calc/sample-columns", json={"columns": [[1, 2, 3]], "n": 2, "seed": 1}).status_code == 200
    assert client.post("/api/calc/random-dist", json={"n": 10, "distribution": "normal", "seed": 1}).status_code == 200
    assert client.post("/api/calc/resample/boot-1sample", json={"values": [1, 2, 3, 4, 5], "n_boot": 100, "seed": 1}).status_code == 200
    assert client.post("/api/calc/resample/boot-2sample", json={"values1": [1, 2, 3], "values2": [4, 5, 6], "n_boot": 100, "seed": 1}).status_code == 200
    assert client.post("/api/calc/resample/rand-1mean", json={"values": [1, 2, 3, 4], "null_mean": 0, "n_perm": 200, "seed": 1}).status_code == 200
    assert client.post("/api/calc/resample/rand-1prop", json={"events": 8, "trials": 10, "null_p": 0.5, "n_sim": 200, "seed": 1}).status_code == 200
    assert client.post("/api/calc/resample/rand-2means", json={"values1": [1, 2], "values2": [5, 6], "n_perm": 200, "seed": 1}).status_code == 200
    r_prob = client.post("/api/calc/prob-dist", json={"distribution": "binomial", "func_mode": "cdf", "params": {"trials": 10, "p": 0.5}, "input_constant": 2})
    assert r_prob.status_code == 200
    assert math.isclose(r_prob.json()["rows"][0]["result"], 0.0546875, abs_tol=1e-12)
    assert client.post("/api/calc/matrix/import", json={"raw_text": "1 2\n3 4"}).status_code == 200
    assert client.post("/api/calc/matrix/transpose", json={"columns": [[1, 2], [3, 4]]}).status_code == 200
    assert client.post("/api/calc/matrix/invert", json={"columns": [[2, 1], [1, 3]]}).status_code == 200
    assert client.post("/api/calc/matrix/constant", json={"rows": 2, "cols": 2, "value": 5}).status_code == 200
    assert client.post("/api/calc/matrix/diagonal", json={"columns": [[1, 2]]}).status_code == 200
    assert client.post("/api/calc/matrix/eigen", json={"columns": [[2, 1], [1, 3]]}).status_code == 200
    assert client.post("/api/calc/matrix/arithmetic", json={"columns_a": [[1, 2], [3, 4]], "op": "scalar_mul", "scalar": 2}).status_code == 200


def test_prob_calc_discrete_invcdf_dual_bounds_and_precision() -> None:
    """Minitab discrete ICDF parity: report both P(X<=x_L)<=p and P(X<=x_U)>=p, and honor precision."""
    r = client.post(
        "/api/calc/prob-dist",
        json={
            "distribution": "binomial",
            "func_mode": "invcdf",
            "params": {"trials": 5, "p": 0.4},
            "input_constant": 0.5,
            "precision": 4,
        },
    )
    assert r.status_code == 200
    payload = r.json()
    assert payload["is_discrete"] is True
    assert payload["precision"] == 4
    row = payload["rows"][0]
    assert row["lower_x"] == 1.0
    assert math.isclose(row["lower_cdf"], 0.33696, abs_tol=1e-6)
    assert row["upper_x"] == 2.0
    assert row["result"] == 2.0
    assert math.isclose(row["actual_cdf"], 0.68256, abs_tol=1e-6)
    assert payload["values"] == ["2.0"]

    # Custom Discrete non-integer values: jump between 10 (0.3) and 25 (0.8) for p=0.5
    r_cust = client.post(
        "/api/calc/prob-dist",
        json={
            "distribution": "discrete",
            "func_mode": "invcdf",
            "params": {"values": [10, 25, 50], "probs": [0.3, 0.5, 0.2]},
            "input_constant": 0.5,
        },
    )
    assert r_cust.status_code == 200
    crow = r_cust.json()["rows"][0]
    assert crow["lower_x"] == 10.0 and math.isclose(crow["lower_cdf"], 0.3, abs_tol=1e-9)
    assert crow["upper_x"] == 25.0 and math.isclose(crow["upper_cdf"], 0.8, abs_tol=1e-9)


def test_prob_dist_plot_cdf_mode_and_manual_x_bounds() -> None:
    """Part 4A graph parity: CDF curve mode + manual x_min/x_max overrides + validation."""
    r_cdf = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "normal",
            "params": {"mean": 0.0, "stdev": 1.0},
            "view_mode": "single",
            "curve_mode": "cdf",
            "x_min": -3.0,
            "x_max": 3.0,
        },
    )
    assert r_cdf.status_code == 200
    d = r_cdf.json()
    assert d["curve_mode"] == "cdf"
    assert math.isclose(d["xs"][0], -3.0, abs_tol=1e-9)
    assert math.isclose(d["xs"][-1], 3.0, abs_tol=1e-9)
    assert math.isclose(d["ys"][0], 0.0013499, abs_tol=1e-5)
    assert math.isclose(d["ys"][-1], 0.9986501, abs_tol=1e-5)

    r_vary_cdf = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "poisson",
            "params": {"mean": 4},
            "view_mode": "vary_params",
            "compare_params": [{"mean": 8}],
            "curve_mode": "cdf",
            "x_min": 0,
            "x_max": 12,
        },
    )
    assert r_vary_cdf.status_code == 200
    vd = r_vary_cdf.json()
    assert vd["curve_mode"] == "cdf"
    assert vd["xs"][0] == 0 and vd["xs"][-1] == 12
    assert len(vd["extra_series"]) == 2
    assert vd["extra_series"][0]["ys"][-1] > 0.99

    r_bad = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "normal",
            "params": {"mean": 0.0, "stdev": 1.0},
            "view_mode": "single",
            "x_min": 5.0,
            "x_max": 1.0,
        },
    )
    assert r_bad.status_code == 422

