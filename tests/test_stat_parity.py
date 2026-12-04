import pytest

from stat_engine.data_calc.operations import (
    concatenate_columns,
    extract_datetime_component,
    merge_worksheets,
    rank_column,
    stack_worksheets,
    transpose_columns,
)
from stat_engine.core.validation import ValidationError
from stat_engine.predictive_parity import run_predictive_model
from stat_engine.quality_parity import (
    compute_between_within_capability,
    compute_crow_amsaa,
    compute_emp_crossed,
    compute_johnson_transform,
    compute_p_u_diagnostic,
    compute_variables_sampling_plan,
)
from stat_engine.stat_parity import (
    compute_anom_normal,
    compute_best_arima,
    compute_best_subsets,
    compute_cluster_observations,
    compute_covariance_matrix,
    compute_cross_tabulation,
    compute_item_analysis,
    compute_multiple_correspondence,
    compute_pairwise_nonparam,
    compute_table_descriptive,
    compute_ts_boxcox,
    compute_ts_differences,
    compute_ts_lag,
)


def test_data_operations_parity():
    t = transpose_columns([["1", "2"], ["3", "4"]])
    assert t["columns"] == [["1", "3"], ["2", "4"]]

    r = rank_column(["30", "10", "20", "20"])
    assert r == ["4", "1", "2.5", "2.5"]

    c = concatenate_columns([["A", "B"], ["1", "2"]], separator="-")
    assert c == ["A-1", "B-2"]

    left = {"K": ["1", "2", "3"], "V1": ["x", "y", "z"]}
    right = {"K": ["2", "3"], "V2": ["200", "300"]}
    merged = merge_worksheets(left, right, mode="match", left_key="K", right_key="K")
    assert merged["V2"] == ["", "200", "300"]

    stacked = stack_worksheets([
        {"Val": ["10", "20"]},
        {"Val": ["30"]},
    ])
    assert stacked["Val"] == ["10", "20", "30"]

    yrs = extract_datetime_component(["2026-12-04", "2025-01-15"], "year")
    assert yrs == ["2026", "2025"]
    mos = extract_datetime_component(["2026-12-04", "2025-01-15"], "month")
    assert mos == ["12", "1"]


def test_stat_parity_functions():
    cov = compute_covariance_matrix([
        {"name": "X", "values": [1, 2, 3, 4, 5]},
        {"name": "Y", "values": [2, 4, 6, 8, 10]},
    ])
    assert cov["n"] == 5
    assert cov["matrix"][0][0] == pytest.approx(2.5, rel=1e-4)
    assert cov["matrix"][0][1] == pytest.approx(5.0, rel=1e-4)

    bs = compute_best_subsets(
        [2.1, 4.0, 6.2, 7.9, 10.1, 12.0],
        "Y",
        [
            {"name": "X1", "values": [1, 2, 3, 4, 5, 6]},
            {"name": "X2", "values": [5, 2, 7, 1, 9, 3]},
        ],
    )
    assert bs["n"] == 6
    assert len(bs["models"]) >= 2
    assert bs["models"][0]["r_sq_pct"] > 95.0

    anom = compute_anom_normal(
        [10, 11, 12, 20, 21, 22, 15, 16, 14],
        ["A", "A", "A", "B", "B", "B", "C", "C", "C"],
        alpha=0.05,
    )
    assert len(anom["levels"]) == 3
    assert any(lv["outside_limits"] for lv in anom["levels"])

    ia = compute_item_analysis([
        {"name": "Q1", "values": [1, 2, 3, 4, 5]},
        {"name": "Q2", "values": [1, 2, 3, 4, 5]},
        {"name": "Q3", "values": [2, 3, 4, 5, 6]},
    ])
    assert ia["cronbach_alpha"] > 0.9

    pw_avg = compute_pairwise_nonparam([1, 2, 3, 4], mode="averages")
    assert pw_avg["count"] == 10
    assert pw_avg["median"] == pytest.approx(2.5)

    pw_slope = compute_pairwise_nonparam([1, 2, 3, 4], [2, 4, 6, 8], mode="slopes")
    assert pw_slope["median_slope"] == pytest.approx(2.0)

    ct = compute_cross_tabulation(["M", "M", "F", "F", "M", "F"], ["Yes", "Yes", "No", "No", "Yes", "No"])
    assert ct["fisher_exact_p"] is not None
    assert ct["p_value"] < 0.05

    arima = compute_best_arima([10, 12, 13, 15, 17, 18, 20, 22, 24, 25, 27, 29, 31, 33], forecast_horizon=3)
    assert len(arima["best_order"]) == 3
    assert len(arima["forecasts"]) == 3


def test_quality_parity_functions():
    diag = compute_p_u_diagnostic([2, 3, 1, 4, 2, 5], [100, 100, 100, 100, 100, 100], mode="p")
    assert diag["mode"] == "P"
    assert diag["subgroups"] == 6

    j = compute_johnson_transform([1.2, 2.3, 4.1, 7.8, 12.5, 19.2, 25.0, 31.4, 42.1, 55.0])
    assert j["family"] in {"SL", "SB", "SU"}
    assert len(j["transformed_values"]) == 10

    bw = compute_between_within_capability(
        [[10.1, 10.2, 10.0], [10.4, 10.5, 10.3], [9.9, 10.0, 9.8]],
        lsl=9.0,
        usl=11.0,
    )
    assert bw["sigma_combined_bw"] > 0
    assert bw["cpk"] is not None

    emp = compute_emp_crossed(
        ["P1", "P1", "P2", "P2", "P3", "P3", "P1", "P1", "P2", "P2", "P3", "P3"],
        ["Op1", "Op1", "Op1", "Op1", "Op1", "Op1", "Op2", "Op2", "Op2", "Op2", "Op2", "Op2"],
        [10.0, 10.1, 20.0, 20.1, 30.0, 30.1, 10.2, 10.1, 20.2, 20.0, 30.1, 30.2],
    )
    assert emp["icc"] > 0.9
    assert emp["monitor_class"].startswith("First")

    vs = compute_variables_sampling_plan(aql=0.01, ltpd=0.05, alpha=0.05, beta=0.10)
    assert vs["sample_size_n"] > 0
    assert vs["k_critical"] > 1.0

    ca = compute_crow_amsaa([10.0, 25.0, 50.0, 90.0, 150.0])
    assert ca["n_failures"] == 5
    assert ca["beta_shape"] > 0


def test_predictive_parity_deterministic():
    xs = [
        {"name": "X1", "values": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]},
        {"name": "X2", "values": [2, 1, 4, 3, 6, 5, 8, 7, 10, 9]},
    ]
    y_reg = [3, 5, 7, 9, 11, 13, 15, 17, 19, 21]
    r1 = run_predictive_model("random_forest", y_reg, xs, task="regression", seed=42, n_estimators=20, max_depth=3)
    r2 = run_predictive_model("random_forest", y_reg, xs, task="regression", seed=42, n_estimators=20, max_depth=3)
    assert r1["cv_score"] == r2["cv_score"]
    assert r1["seed"] == 42

    auto = run_predictive_model("automl", y_reg, xs, task="regression", seed=42, n_estimators=20, max_depth=3)
    assert len(auto["leaderboard"]) == 4

    y_cls = ["Low", "Low", "Low", "Low", "Low", "High", "High", "High", "High", "High"]
    cls_res = run_predictive_model("cart", y_cls, xs, task="classification", seed=42)
    assert cls_res["metric_name"] == "CV Accuracy"
    assert 0.0 <= cls_res["cv_score"] <= 1.0

    with pytest.raises(ValidationError):
        run_predictive_model("unknown", y_reg, xs)


def test_remaining_15pct_parity_tools():
    cl = compute_cluster_observations(
        [
            {"name": "X1", "values": [1, 1.1, 10, 10.1, 20, 20.1]},
            {"name": "X2", "values": [1, 1.2, 10, 10.2, 20, 20.2]},
        ],
        linkage_method="ward",
        n_clusters=3,
    )
    assert cl["n"] == 6
    assert len(cl["clusters"]) == 3

    mca = compute_multiple_correspondence([
        {"name": "A", "values": ["x", "x", "y", "y", "x", "y"]},
        {"name": "B", "values": ["1", "2", "1", "2", "1", "2"]},
    ])
    assert mca["n"] == 6
    assert len(mca["axes"]) == 2

    diffs = compute_ts_differences([10, 13, 18, 25], lag=1)
    assert diffs["values"] == [3.0, 5.0, 7.0]

    lagged = compute_ts_lag([10, 20, 30, 40], lag=2)
    assert lagged["values"] == [None, None, 10.0, 20.0]

    bc = compute_ts_boxcox([1.0, 2.0, 4.0, 8.0, 16.0, 32.0])
    assert bc["n"] == 6

    td = compute_table_descriptive(["A", "A", "B", "B"], ["X", "Y", "X", "Y"], [10, 20, 30, 40], "Score")
    assert td["n"] == 4
    assert len(td["cells"]) == 4

    xs = [{"name": "X1", "values": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}]
    cart_ent = run_predictive_model("cart", ["L", "L", "L", "L", "L", "H", "H", "H", "H", "H"], xs, task="classification", criterion="entropy")
    assert cart_ent["cv_score"] >= 0.8
