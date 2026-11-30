"""Verification tests for Attribute/Time-Weighted SPC, Nonnormal Capability, Nonparametrics, Data/Calc, and DOE."""

from __future__ import annotations

import math

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend.api import app
from stat_engine.capability.nonnormal import (
    compute_capability_nonnormal,
    identify_distributions,
)
from stat_engine.core.validation import ValidationError
from stat_engine.data_calc.operations import (
    evaluate_column_expression,
    generate_patterned_data,
    generate_random_data,
    sort_worksheet_columns,
    stack_columns,
    unstack_column,
)
from stat_engine.doe.designs import (
    analyze_doe_design,
    create_factorial_design,
    create_rsm_design,
)
from stat_engine.hypothesis.nonparametric import (
    chi_square_association,
    kruskal_wallis_test,
    mann_whitney_test,
    one_proportion_test,
    two_proportion_test,
    wilcoxon_signed_rank,
)
from stat_engine.spc.attribute_and_tw import (
    compute_attribute_chart,
    compute_cusum_chart,
    compute_ewma_chart,
)

client = TestClient(app)


def test_attribute_charts_and_validation():
    """Verify P, NP, C, U charts (constant and variable sample sizes)."""
    p_res = compute_attribute_chart([2, 3, 1, 4, 2, 12], "Defectives", "P", sample_size=100)
    assert math.isclose(p_res["cl"], 24.0 / 600.0, abs_tol=1e-12)
    assert p_res["violations"][-1]["point"] == 6

    u_var = compute_attribute_chart(
        [5, 8, 6, 12], "Defects", "U", sample_sizes_col=[10, 12, 8, 10]
    )
    assert math.isclose(u_var["cl"], 31.0 / 40.0, abs_tol=1e-12)
    assert u_var["equal_sizes"] is False

    c_res = compute_attribute_chart([4, 6, 5, 3, 7, 5], "Scratches", "C")
    assert math.isclose(c_res["cl"], 5.0, abs_tol=1e-12)

    with pytest.raises(ValidationError):
        compute_attribute_chart([10, 5], "Bad", "P", sample_size=8)  # 10 > 8


def test_ewma_and_cusum_detect_shift():
    """Verify EWMA and CUSUM flag a sustained mean shift."""
    baseline = [10.0, 10.1, 9.9, 10.0, 10.1, 9.9, 10.0, 10.1, 9.9, 10.0]
    shifted = baseline + [12.0, 12.1, 12.2, 12.0, 12.1]
    ewma = compute_ewma_chart(shifted, "Gap", weight=0.25, target=10.0, known_sigma=0.1)
    assert len(ewma["violations"]) >= 3

    cusum = compute_cusum_chart(shifted, "Gap", k_sigma=0.5, h_sigma=5.0, target=10.0, known_sigma=0.1)
    assert len(cusum["violations"]) >= 3
    assert cusum["c_plus"][-1] > cusum["ucl"]


def test_distribution_id_and_nonnormal_capability():
    """Verify Individual Distribution ID and Weibull / Box-Cox capability."""
    rng = np.random.default_rng(123)
    weib_data = (10.0 * rng.weibull(a=2.0, size=80)).tolist()

    id_res = identify_distributions(weib_data, "CycleTime")
    assert id_res["n"] == 80
    assert id_res["boxcox_optimal_lambda"] is not None
    assert id_res["best_distribution"] is not None

    cap_w = compute_capability_nonnormal(weib_data, "CycleTime", distribution="weibull", lsl=1.0, usl=25.0)
    assert cap_w["overall"]["ppk"] > 0.5
    assert cap_w["performance"]["expected_overall"]["ppm_total"] is not None

    cap_bc = compute_capability_nonnormal(weib_data, "CycleTime", distribution="boxcox", lsl=1.0, usl=25.0)
    assert "boxcox" in cap_bc["distribution"]
    assert cap_bc["overall"]["ppk"] > 0.5


def test_nonparametric_and_proportion_tests():
    """Verify Mann-Whitney, Kruskal-Wallis, Wilcoxon, Chi-Square, and Proportions."""
    mw = mann_whitney_test([10, 12, 14, 13, 15], [20, 22, 24, 23, 25])
    assert math.isclose(mw["hodges_lehmann_diff"], -10.0, abs_tol=1e-12)
    assert mw["p_value"] < 0.02

    kw = kruskal_wallis_test(
        [5, 6, 4, 15, 16, 14, 25, 26, 24],
        ["A", "A", "A", "B", "B", "B", "C", "C", "C"],
    )
    assert kw["df"] == 2
    assert kw["p_value"] < 0.05

    w_res = wilcoxon_signed_rank([12, 14, 15, 13, 16, 14], "Score", hypothesized_median=10.0)
    assert w_res["estimated_median"] > 10.0
    assert w_res["p_value"] < 0.05

    chi = chi_square_association(
        ["Shift1"] * 20 + ["Shift2"] * 20,
        ["Pass"] * 18 + ["Fail"] * 2 + ["Pass"] * 10 + ["Fail"] * 10,
    )
    assert chi["df"] == 1
    assert chi["pearson_p_value"] < 0.01

    p1 = one_proportion_test(18, 20, hypothesized_p=0.5)
    assert p1["p_value"] < 0.001
    p2 = two_proportion_test(18, 20, 10, 20)
    assert p2["p_value_fisher"] < 0.02


def test_data_manipulation_and_safe_calc():
    """Verify Stack, Unstack, Sort, Patterned, Random, and Safe AST Calculator."""
    stacked = stack_columns([[1, 2], [3, 4, 5]], ["A", "B"])
    assert stacked["values"] == ["1", "2", "3", "4", "5"]
    assert stacked["subscripts"] == ["A", "A", "B", "B", "B"]

    unstacked = unstack_column(stacked["values"], stacked["subscripts"])
    assert unstacked == {"A": ["1", "2"], "B": ["3", "4", "5"]}

    sorted_cols = sort_worksheet_columns([[3, 1, 2], ["c", "a", "b"]], by_col_index=0)
    assert sorted_cols[0] == ["1", "2", "3"]
    assert sorted_cols[1] == ["a", "b", "c"]

    pat = generate_patterned_data(1, 3, step=1, repeat_each=2, repeat_sequence=2)
    assert pat == [1, 1, 2, 2, 3, 3, 1, 1, 2, 2, 3, 3]

    rnd = generate_random_data(50, "normal", 10.0, 2.0, seed=7)
    assert len(rnd) == 50

    calc_out = evaluate_column_expression("C1 * 2 + MEAN(C1)", {"C1": ["10", "20", "*"]})
    assert calc_out == ["35.0", "55.0", "*"]

    with pytest.raises(ValidationError):
        evaluate_column_expression("__import__('os').system('echo bad')", {"C1": ["1", "2"]})


def test_doe_creation_analysis_and_optimizer():
    """Verify 2^3 Factorial, 2^(4-1) Fractional, CCD, ANOVA/Pareto, and Response Optimizer."""
    fac = create_factorial_design(["Temp", "Press", "Time"], [100, 10, 1], [200, 20, 5], replicates=2, center_points=2)
    assert fac["n_runs"] == 18

    frac = create_factorial_design(["A", "B", "C", "D"], [0, 0, 0, 0], [1, 1, 1, 1], fraction_p=1)
    assert frac["design_type"] == "2^(4-1)"
    assert frac["resolution"] == 4
    assert frac["generators"] == ["D = ABC"]
    assert frac["n_runs"] == 8

    ccd = create_rsm_design("CCD", ["X1", "X2"], [10, 20], [30, 40], alpha_mode="face-centered", center_points=3)
    assert ccd["n_runs"] == 4 + 4 + 3

    # Exact synthetic response y = 50 + 5*x1_coded - 3*x2_coded + 2*x1*x2 over replicated 2^2
    c_x1 = [-1, 1, -1, 1, -1, 1, -1, 1]
    c_x2 = [-1, -1, 1, 1, -1, -1, 1, 1]
    f1 = [100 + 50 * v for v in c_x1]
    f2 = [20 + 10 * v for v in c_x2]
    y = [50 + 5 * a - 3 * b + 2 * a * b + (0.1 if i < 4 else -0.1) for i, (a, b) in enumerate(zip(c_x1, c_x2))]

    res = analyze_doe_design(
        y,
        [f1, f2],
        response_name="Yield",
        factor_names=["Temp", "Press"],
        include_interactions=True,
        optimize_goal="maximize",
    )
    assert res["model_summary"]["r_sq"] > 99.0
    # Max of 50 + 5*x1 - 3*x2 + 2*x1*x2 on [-1,1]^2 is at x1=+1, x2=-1 -> 50 + 5 + 3 - 2 = 56
    assert math.isclose(res["optimizer"]["predicted_response"], 56.0, abs_tol=1e-6)
    assert math.isclose(res["optimizer"]["optimal_settings"]["Temp"], 150.0, abs_tol=1e-6)
    assert math.isclose(res["optimizer"]["optimal_settings"]["Press"], 10.0, abs_tol=1e-6)


def test_new_api_endpoints_smoke():
    """Verify new FastAPI endpoints return 200 on valid data and 422 on invalid input."""
    res_p = client.post(
        "/api/spc/attribute",
        json={"variable_name": "Def", "counts": [1, 2, 3, 2], "chart_kind": "P", "sample_size": 50},
    )
    assert res_p.status_code == 200

    res_bad = client.post(
        "/api/calc/evaluate",
        json={"expression": "open('x')", "columns": {"C1": [1, 2]}},
    )
    assert res_bad.status_code == 422
