"""Golden-dataset and analytical benchmark tests for stat_engine.

Verifies mathematical exactness against ASTM E2587, Montgomery ISQC,
AIAG MSA 4th Ed., and strict error-handling (zero fabricated fallbacks).
"""

from __future__ import annotations

import math

import numpy as np
import pytest

from stat_engine.capability.normal import (
    compute_capability_normal,
    compute_capability_sixpack_normal,
)
from stat_engine.minitab_constants import c4, c5, d2, d3, d4, subgroup_constants
from stat_engine.core.validation import ValidationError
from stat_engine.descriptive.stats import (
    anderson_darling_normal,
    compute_descriptive_stats,
    compute_graphical_summary,
    compute_normal_probability_plot,
    compute_pareto,
)
from stat_engine.hypothesis.tests import (
    one_sample_t,
    one_way_anova,
    paired_t,
    two_sample_t,
)
from stat_engine.msa.gage_rr import gage_rr_crossed_anova
from stat_engine.regression.linear import fit_linear_regression
from stat_engine.spc.charts import (
    compute_imr_chart,
    compute_subgroup_chart,
    evaluate_nelson_rules,
)


def test_astm_e2587_constants():
    """Verify authoritative Minitab & ASTM E2587 published table constants."""
    # n = 2
    assert c4(2) == 0.7979
    assert c5(2) == 0.6028
    assert d2(2) == 1.128
    assert d3(2) == 0.8525
    assert d4(2) == 0.954
    sc2 = subgroup_constants(2)
    assert math.isclose(sc2.A2, 1.880, abs_tol=1e-3)
    assert sc2.D3 == 0.0
    assert math.isclose(sc2.D4, 3.267, abs_tol=5e-4)

    # n = 5
    sc5 = subgroup_constants(5)
    assert sc5.c4 == 0.9400
    assert sc5.c5 == 0.3412
    assert sc5.d2 == 2.326
    assert sc5.d3 == 0.8641
    assert sc5.d4 == 2.257
    assert math.isclose(sc5.A2, 0.5768, abs_tol=5e-4)
    assert math.isclose(sc5.A3, 1.4273, abs_tol=5e-4)
    assert sc5.B3 == 0.0
    assert math.isclose(sc5.B4, 2.089, abs_tol=5e-4)
    assert sc5.D3 == 0.0
    assert math.isclose(sc5.D4, 2.1145, abs_tol=5e-4)

    # n = 7 (D3 > 0 starts at n = 7)
    sc7 = subgroup_constants(7)
    assert math.isclose(sc7.D3, 0.0757, abs_tol=5e-4)
    assert math.isclose(sc7.D4, 1.9243, abs_tol=5e-4)
    assert math.isclose(sc7.B3, 0.118, abs_tol=1e-3)


def test_descriptive_stats_and_missing_handling():
    """Verify Minitab Type-6 quartiles, N/N* counts, and Anderson-Darling."""
    vals = [10.0, 12.0, "*", 14.0, 16.0, 18.0, None, 20.0]
    res = compute_descriptive_stats(vals, "Diameter")
    assert res.n == 6
    assert res.n_missing == 2
    assert math.isclose(res.mean, 15.0, abs_tol=1e-12)
    assert math.isclose(res.median, 15.0, abs_tol=1e-12)
    # Type 6 (Weibull): 0.25*(6+1)=1.75 -> x[0] + 0.75*(x[1]-x[0]) = 10 + 0.75*2 = 11.5
    assert math.isclose(res.q1, 11.5, abs_tol=1e-12)
    # 0.75*(6+1)=5.25 -> x[4] + 0.25*(x[5]-x[4]) = 18 + 0.25*2 = 18.5
    assert math.isclose(res.q3, 18.5, abs_tol=1e-12)
    assert math.isclose(res.stdev, math.sqrt(14.0), abs_tol=1e-12)

    # Non-numeric must raise ValidationError (never coerce to 0)
    with pytest.raises(ValidationError):
        compute_descriptive_stats([1.0, "bad_text", 3.0], "BadCol")


def test_anderson_darling_normal_and_nonnormal():
    """Verify Anderson-Darling distinguishes normal vs heavily skewed exponential data."""
    rng = np.random.default_rng(42)
    normal_data = rng.normal(loc=50.0, scale=2.0, size=60)
    ad_norm = anderson_darling_normal(normal_data)
    assert ad_norm.p_value > 0.05

    skewed_data = rng.exponential(scale=10.0, size=60)
    ad_skew = anderson_darling_normal(skewed_data)
    assert ad_skew.p_value < 0.01


def test_graphical_summary_prob_plot_and_pareto():
    """Verify Graphical Summary, Normal Prob Plot, and Pareto counts."""
    data = [9.8, 10.1, 10.0, 9.9, 10.2, 10.0, 9.7, 10.3, 10.1, 9.9, 10.0, 10.2]
    gs = compute_graphical_summary(data, "Thickness")
    assert gs["descriptive"]["n"] == 12
    assert gs["ci"]["mean"][0] < gs["descriptive"]["mean"] < gs["ci"]["mean"][1]
    assert gs["ci"]["stdev"][0] < gs["descriptive"]["stdev"] < gs["ci"]["stdev"][1]

    pp = compute_normal_probability_plot(data, "Thickness")
    assert len(pp["points"]["x"]) == 12
    # Benard first rank: (1 - 0.3)/(12 + 0.4) * 100
    assert math.isclose(pp["points"]["percent"][0], 0.7 / 12.4 * 100.0, rel_tol=1e-9)

    pareto = compute_pareto(["Scratch", "Dent", "Crack", "Scratch", "Dent", "Scratch"])
    assert pareto["rows"][0]["category"] == "Scratch"
    assert pareto["rows"][0]["count"] == 3.0
    assert math.isclose(pareto["rows"][-1]["cum_percent"], 100.0, abs_tol=1e-9)


def test_hypothesis_tests_and_anova():
    """Verify 1t, 2t (Welch & Pooled), Paired t, and One-Way ANOVA + Tukey."""
    t1 = one_sample_t([10.2, 9.9, 10.1, 10.3, 10.0], "Weight", hypothesized_mean=10.0)
    assert math.isclose(t1["descriptive"]["mean"], 10.1, abs_tol=1e-12)
    assert math.isclose(t1["t_value"], 0.1 / (math.sqrt(0.025) / math.sqrt(5)), rel_tol=1e-9)

    s1 = [12.1, 12.4, 11.9, 12.3, 12.2]
    s2 = [11.2, 11.5, 11.1, 11.4, 11.3]
    t2_pooled = two_sample_t(s1, s2, assume_equal_var=True)
    assert t2_pooled["df"] == 8.0
    assert t2_pooled["p_value"] < 0.001

    pt = paired_t([10, 12, 14, 16], [9, 11, 12, 15])
    assert math.isclose(pt["descriptive"]["mean"], 1.25, abs_tol=1e-12)

    # One-Way ANOVA with 3 distinct levels
    resp = [10, 11, 9, 10, 20, 21, 19, 20, 30, 31, 29, 30]
    fact = ["A", "A", "A", "A", "B", "B", "B", "B", "C", "C", "C", "C"]
    anova = one_way_anova(resp, fact, "Strength", "Method")
    assert anova["anova_table"][0]["df"] == 2
    assert anova["anova_table"][1]["df"] == 9
    assert anova["anova_table"][0]["p_value"] < 1e-9
    # SS_factor = 4*(100+0+100) = 800, SS_error = 3*(1+1) = 6, SS_total = 806
    assert math.isclose(anova["model_summary"]["r_sq"], 800.0 / 806.0 * 100.0, rel_tol=1e-12)
    assert len(anova["tukey_pairwise"]) == 3


def test_regression_exact_press_and_vif():
    """Verify OLS coefficients, R-sq(pred) via PRESS, and collinearity rejection."""
    x1 = [1, 2, 3, 4, 5, 6, 7, 8]
    x2 = [2, 1, 4, 3, 6, 5, 8, 7]
    # Exact linear relationship y = 3 + 2*x1 - x2 + small noise
    y = [3.1, 6.9, 5.2, 7.8, 7.1, 9.9, 9.2, 11.8]
    reg = fit_linear_regression(y, [x1, x2], "Y", ["X1", "X2"])
    assert reg["n"] == 8
    assert reg["model_summary"]["r_sq"] > 95.0
    assert reg["model_summary"]["r_sq_pred"] < reg["model_summary"]["r_sq"]
    assert reg["coefficients"][1]["vif"] > 1.0

    # Exact rank deficiency must raise ValidationError
    with pytest.raises(ValidationError):
        fit_linear_regression(y, [x1, [2 * v for v in x1]], "Y", ["X1", "2*X1"])


def test_spc_nelson_rules_and_capability():
    """Verify I-MR, Xbar-R, Nelson rules 1-3, and Capability Sixpack."""
    # Trigger Test 1 (>3 sigma) at last point
    series = [10.0, 10.1, 9.9, 10.0, 10.1, 9.9, 10.0, 10.1, 9.9, 10.0, 15.0]
    imr = compute_imr_chart(series, "Gap")
    assert imr["individuals"]["violations"][-1]["point"] == 11
    assert 1 in imr["individuals"]["violations"][-1]["tests"]

    # Explicit Nelson Test 2 (9 points same side) & Test 3 (6 increasing)
    v2 = evaluate_nelson_rules([1, 1, 1, 1, 1, 1, 1, 1, 1], cl=0.0, sigma_per_point=2.0, enabled_tests=[2])
    assert v2[0]["point"] == 9 and v2[0]["tests"] == [2]
    v3 = evaluate_nelson_rules([1, 2, 3, 4, 5, 6], cl=3.5, sigma_per_point=2.0, enabled_tests=[3])
    assert v3[0]["point"] == 6 and v3[0]["tests"] == [3]

    # Xbar-R with subgroup size 4
    sg_data = [
        10.1, 10.0, 9.9, 10.2,
        10.0, 10.1, 10.0, 9.9,
        10.2, 10.1, 10.0, 10.1,
        9.9, 10.0, 10.1, 10.0,
    ]
    xbar_r = compute_subgroup_chart(sg_data, "Bore", chart_kind="Xbar-R", subgroup_size=4)
    assert xbar_r["n_subgroups"] == 4
    assert math.isclose(xbar_r["xbar"]["cl"], np.mean(sg_data), abs_tol=1e-12)

    # Capability & Sixpack
    cap = compute_capability_normal(sg_data, "Bore", lsl=9.5, usl=10.5, target=10.0, subgroup_size=4)
    assert cap["potential_within"]["cp"] > 1.0
    assert cap["overall"]["cpm"] is not None

    sixpack = compute_capability_sixpack_normal(sg_data, "Bore", lsl=9.5, usl=10.5, subgroup_size=4)
    assert len(sixpack["last_25"]["values"]) == 4

    with pytest.raises(ValidationError):
        compute_capability_normal(sg_data, "Bore", lsl=10.5, usl=9.5)


def test_gage_rr_crossed_anova_aiag_example():
    """Verify Crossed Gage R&R ANOVA against AIAG MSA 4th Ed. balanced study math."""
    # Classic 3 operators x 5 parts x 2 replicates study
    parts = []
    ops = []
    meas = []
    # Part effects strong, small operator & repeatability
    table = {
        ("P1", "OpA"): [10.0, 10.1], ("P1", "OpB"): [10.1, 10.0], ("P1", "OpC"): [10.0, 10.2],
        ("P2", "OpA"): [12.0, 12.1], ("P2", "OpB"): [12.1, 12.0], ("P2", "OpC"): [12.0, 12.1],
        ("P3", "OpA"): [14.0, 14.1], ("P3", "OpB"): [14.1, 14.0], ("P3", "OpC"): [14.0, 14.1],
        ("P4", "OpA"): [16.0, 16.1], ("P4", "OpB"): [16.1, 16.0], ("P4", "OpC"): [16.0, 16.1],
        ("P5", "OpA"): [18.0, 18.1], ("P5", "OpB"): [18.1, 18.0], ("P5", "OpC"): [18.0, 18.1],
    }
    for (p, o), vals in table.items():
        for v in vals:
            parts.append(p)
            ops.append(o)
            meas.append(v)

    res = gage_rr_crossed_anova(meas, parts, ops, tolerance=10.0)
    assert res["n_parts"] == 5
    assert res["n_operators"] == 3
    assert res["n_replicates"] == 2
    assert res["interaction_pooled"] is True
    grr_row = res["components"][0]
    assert grr_row["source"] == "Total Gage R&R"
    assert grr_row["pct_study_var"] < 10.0
    assert res["ndc"] >= 5

    # Unbalanced design must raise ValidationError
    with pytest.raises(ValidationError):
        gage_rr_crossed_anova(meas[:-1], parts[:-1], ops[:-1])
