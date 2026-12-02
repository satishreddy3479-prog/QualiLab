"""Independent regression & hardening tests for SixSigma Production Remediation R1."""

from __future__ import annotations

import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from backend.api import app
from stat_engine.core.validation_hash import _engine_py_files
from stat_engine.data_calc.operations import evaluate_column_expression_with_type
from stat_engine.data_calc.rng_state import reset_all_rng_sessions

client = TestClient(app)


def test_r1_a_rng_isolation_concurrency_and_restart():
    """R1-A (CALC-12): Explicit seeds, session isolation, concurrency safety, DOE & restart behavior."""
    reset_all_rng_sessions()

    # 1. Explicit seed reproducibility & independence across seeds
    r_a1 = client.post("/api/calc/random-dist", json={"n": 10, "distribution": "normal", "params": {"mean": 0, "stdev": 1}, "seed": 101}).json()["columns"][0]
    r_a2 = client.post("/api/calc/random-dist", json={"n": 10, "distribution": "normal", "params": {"mean": 0, "stdev": 1}, "seed": 101}).json()["columns"][0]
    r_b = client.post("/api/calc/random-dist", json={"n": 10, "distribution": "normal", "params": {"mean": 0, "stdev": 1}, "seed": 202}).json()["columns"][0]
    assert r_a1 == r_a2
    assert r_a1 != r_b

    # 2. Separate sessions cannot overwrite each other's Set Base or draw count
    hdr_u1 = {"X-SixSigma-Session": "user_alpha"}
    hdr_u2 = {"X-SixSigma-Session": "user_beta"}
    st1 = client.post("/api/calc/set-base", json={"seed": 42}, headers=hdr_u1).json()
    st2 = client.post("/api/calc/set-base", json={"seed": 99}, headers=hdr_u2).json()
    assert st1["base_seed"] == 42 and st1["worker_shared"] is False and st1["scope"] == "session-in-memory"
    assert st2["base_seed"] == 99

    d_u1_a = client.post("/api/calc/random-dist", json={"n": 8, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}, headers=hdr_u1).json()["columns"][0]
    d_u2_a = client.post("/api/calc/random-dist", json={"n": 8, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}, headers=hdr_u2).json()["columns"][0]
    # Clearing user_beta must NOT disturb user_alpha
    client.post("/api/calc/set-base", json={"seed": None}, headers=hdr_u2)
    assert client.get("/api/calc/rng-status", headers=hdr_u1).json()["base_seed"] == 42
    assert client.get("/api/calc/rng-status", headers=hdr_u1).json()["draw_count"] == 1
    assert client.get("/api/calc/rng-status", headers=hdr_u2).json()["base_seed"] is None

    # Replay user_alpha from seed=42 reproduces identical first draw and differs from user_beta
    client.post("/api/calc/set-base", json={"seed": 42}, headers=hdr_u1)
    d_u1_rep = client.post("/api/calc/random-dist", json={"n": 8, "distribution": "normal", "params": {"mean": 0, "stdev": 1}}, headers=hdr_u1).json()["columns"][0]
    assert d_u1_rep == d_u1_a
    assert d_u1_a != d_u2_a

    # 3. Concurrent requests inside same active Set Base session spawn disjoint child PCG64 streams cleanly
    hdr_conc = {"X-SixSigma-Session": "concurrent_worker_session"}
    client.post("/api/calc/set-base", json={"seed": 555}, headers=hdr_conc)

    def _worker_draw(i: int) -> list[float]:
        resp = client.post(
            "/api/calc/random-dist",
            json={"n": 15, "distribution": "normal", "params": {"mean": 10, "stdev": 2}},
            headers=hdr_conc,
        )
        assert resp.status_code == 200
        return resp.json()["columns"][0]

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(_worker_draw, range(12)))
    assert len(results) == 12
    assert len({tuple(r) for r in results}) == 12  # every concurrent request got an independent child stream
    assert client.get("/api/calc/rng-status", headers=hdr_conc).json()["draw_count"] == 12

    # 4. DOE & resampling follow unified seed + Set Base policy
    hdr_doe = {"X-SixSigma-Session": "doe_session"}
    client.post("/api/calc/set-base", json={"seed": 77}, headers=hdr_doe)
    f1 = client.post(
        "/api/doe/create-factorial",
        json={"factor_names": ["A", "B", "C"], "lows": [0, 0, 0], "highs": [1, 1, 1], "fraction_p": 0, "replicates": 1, "center_points": 2, "randomize": True},
        headers=hdr_doe,
    ).json()["columns"][0]["values"]
    b1 = client.post(
        "/api/calc/resample/boot-1sample",
        json={"values": [10, 12, 14, 15, 18, 21], "n_boot": 100},
        headers=hdr_doe,
    ).json()["distribution"]
    # Rewind session Set Base=77 -> exact replay across DOE + Resampling
    client.post("/api/calc/set-base", json={"seed": 77}, headers=hdr_doe)
    f1_rep = client.post(
        "/api/doe/create-factorial",
        json={"factor_names": ["A", "B", "C"], "lows": [0, 0, 0], "highs": [1, 1, 1], "fraction_p": 0, "replicates": 1, "center_points": 2, "randomize": True},
        headers=hdr_doe,
    ).json()["columns"][0]["values"]
    b1_rep = client.post(
        "/api/calc/resample/boot-1sample",
        json={"values": [10, 12, 14, 15, 18, 21], "n_boot": 100},
        headers=hdr_doe,
    ).json()["distribution"]
    assert f1 == f1_rep and b1 == b1_rep

    # 5. Restart simulation clears in-memory session stream back to unseeded state
    reset_all_rng_sessions()
    st_after_restart = client.get("/api/calc/rng-status", headers=hdr_u1).json()
    assert st_after_restart["base_seed"] is None and st_after_restart["stream_active"] is False and st_after_restart["draw_count"] == 0


def test_r1_b_probability_identifiability_ddof_and_estimated_ad():
    """R1-B (GRAPH-10): Reject boundary-collapsed 3P fits, match lognormal ddof=0 MLE, avoid KS p-values."""
    rng = np.random.default_rng(12345)
    shifted_ln = (100.0 + np.exp(0.5 + 0.4 * rng.standard_normal(80))).tolist()
    r_ln = client.post(
        "/api/graph/probability-plot-suite",
        json={"variable_name": "LN3", "values": shifted_ln, "distribution": "lognormal_3p"},
    )
    assert r_ln.status_code == 200
    d_ln = r_ln.json()
    th = d_ln["params"]["threshold"]
    # Sigma must match exact ddof=0 profile likelihood MLE
    expected_sigma_ddof0 = float(np.std(np.log(np.asarray(shifted_ln) - th), ddof=0))
    assert math.isclose(d_ln["params"]["scale_sigma"], expected_sigma_ddof0, rel_tol=1e-9)
    assert d_ln["anderson_darling"]["p_value"] is None
    assert "omitted" in d_ln["anderson_darling"]["p_value_method"]

    # Non-normal 2P distributions use Stephens/Sukhatme estimated AD p-values (not raw KS)
    for dist_name, sample in [
        ("exponential", rng.exponential(5.0, size=50).tolist()),
        ("exponential_2p", (50.0 + rng.exponential(5.0, size=50)).tolist()),
        ("weibull", (5.0 * rng.weibull(2.2, size=50)).tolist()),
        ("loglogistic", np.exp(1.0 + 0.3 * rng.logistic(size=50)).tolist()),
    ]:
        r2 = client.post(
            "/api/graph/probability-plot-suite",
            json={"variable_name": dist_name, "values": sample, "distribution": dist_name},
        )
        assert r2.status_code == 200
        ad_obj = r2.json()["anderson_darling"]
        assert 0.0 <= ad_obj["p_value"] <= 1.0
        assert "stephens" in ad_obj["p_value_method"]

    # Boundary-unidentifiable symmetric, left-skewed, tied-minima, and outlier data must reject cleanly (422)
    adversarial = {
        "normal_sym": [-2.0, -1.0, 0.0, 1.0, 2.0, 0.5, -0.5, 1.5],
        "left_skewed": [-20.0, -10.0, -5.0, -2.0, -1.0, -0.5, -0.2, 0.0],
        "tied_min": [10.0, 10.0, 10.0, 12.0, 15.0, 22.0, 30.0],
        "extreme_outlier": [1.0, 1.1, 1.2, 1.3, 1.4, 500.0],
    }
    for cname, vals in adversarial.items():
        for dist3p in ("lognormal_3p", "gamma_3p", "loglogistic_3p"):
            resp = client.post(
                "/api/graph/probability-plot-suite",
                json={"variable_name": cname, "values": vals, "distribution": dist3p},
            )
            assert resp.status_code == 422, f"{dist3p} unexpectedly accepted {cname}: {resp.json()}"


def test_r1_c_glm_unbalanced_ems_neg_vc_and_scope():
    """R1-C (STAT-27): Exact unbalanced mixed EMS weights, raw negative VC reporting, and 3-way scope warnings."""
    # Unbalanced 2-way mixed model (Machine fixed, Batch random)
    fac_a = ["A1"] * 4 + ["A2"] * 2 + ["A1"] * 2 + ["A2"] * 4 + ["A1"] * 3 + ["A2"] * 2
    fac_b = ["B1"] * 6 + ["B2"] * 6 + ["B3"] * 5
    y_unbal = [10.1, 10.4, 15.2, 15.0, 11.9, 12.3, 14.1, 14.3, 18.8, 19.4, 16.5, 16.9, 12.4, 12.8, 17.5, 18.1, 13.0]
    res = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Strength",
            "response": y_unbal,
            "factor_names": ["Machine", "Batch"],
            "factor_columns": [fac_a, fac_b],
            "include_interactions": True,
            "random_factors": ["Batch"],
            "tukey_factors": ["Machine"],
        },
    )
    assert res.status_code == 200, res.text
    d = res.json()
    assert d["balanced_design"] is False
    aov = {r["source"]: r for r in d["anova_table"]}
    ems = {r["source"]: r for r in d["expected_mean_squares"]}
    # Unbalanced Type-III EMS assigns weighted combination (not unweighted 1.0*MS_AB)
    assert "Error" in aov["Machine"]["error_term"] and "Machine * Batch" in aov["Machine"]["error_term"]
    assert aov["Machine"]["f_value"] != aov["Machine"]["adj_ms"] / aov["Machine * Batch"]["adj_ms"]
    assert ems["Batch"]["ems"] and "5.149" in ems["Batch"]["ems"]
    assert d["tukey_comparisons"][0]["se_basis"] == "mixed_sandwich"

    # Negative VC case reports raw_var_comp < 0 + clamped=True + diagnostic
    y_neg_vc = [10.0, 11.0, 10.2, 10.8, 10.1, 10.9, 15.0, 16.0, 15.1, 15.9, 15.2, 15.8]
    r_neg = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Y",
            "response": y_neg_vc,
            "factor_names": ["M", "B"],
            "factor_columns": [["M1"] * 6 + ["M2"] * 6, ["B1", "B1", "B2", "B2", "B3", "B3"] * 2],
            "include_interactions": True,
            "random_factors": ["B"],
        },
    ).json()
    clamped_rows = [v for v in r_neg["variance_components"] if v["clamped"]]
    assert clamped_rows and any(v["raw_var_comp"] < 0 and v["var_comp"] == 0.0 and v["diagnostic"] for v in clamped_rows)

    # 3-way factor interaction scope warning must be surfaced explicitly
    r_3way = client.post(
        "/api/anova/glm",
        json={
            "response_name": "Y",
            "response": [10, 12, 14, 11, 15, 17, 16, 18, 20, 22, 19, 21, 23, 25, 24, 26],
            "factor_names": ["A", "B", "C"],
            "factor_columns": [
                ["1"] * 8 + ["2"] * 8,
                (["1", "1", "1", "1", "2", "2", "2", "2"]) * 2,
                (["1", "1", "2", "2"]) * 4,
            ],
            "include_interactions": True,
            "random_factors": ["B", "C"],
        },
    ).json()
    assert "Three-or-more-way" in r_3way.get("unsupported_features_warning", "")


def test_r1_d_regression_predict_compact_spec_and_boxcox_intervals():
    """R1-D (STAT-18): Compact fitted_spec eliminates raw array bloat & provides documented Box-Cox intervals."""
    x = [10.0, 12.0, 14.0, 16.0, 18.0, 20.0, 22.0, 24.0, 26.0, 28.0]
    cat = ["Day", "Day", "Night", "Night", "Day", "Day", "Night", "Night", "Day", "Night"]
    y = [math.exp(1.2 + 0.08 * xi + (0.25 if ci == "Night" else 0.0) + (0.04 if idx % 2 == 0 else -0.04)) for idx, (xi, ci) in enumerate(zip(x, cat))]

    fit_res = client.post(
        "/api/stat/regression",
        json={
            "response_name": "Strength",
            "response": y,
            "predictor_names": ["Temp"],
            "predictors": [x],
            "categorical_names": ["Shift"],
            "categorical_predictors": [cat],
            "reference_levels": {"Shift": "Day"},
            "boxcox_mode": "lambda_0",
        },
    )
    assert fit_res.status_code == 200
    fjson = fit_res.json()
    fspec = fjson["fitted_spec"]
    # Compact fitted_spec must not duplicate raw training columns
    assert "response" not in fspec and "observed_y" not in fspec
    assert fspec["categorical_meta"][0]["reference"] == "Day"

    pred_compact = client.post(
        "/api/regression/predict",
        json={"fitted_spec": fspec, "new_continuous": [[19.0]], "new_categorical": [["Night"]]},
    )
    assert pred_compact.status_code == 200
    pjson = pred_compact.json()
    row0 = pjson["predictions"][0]
    assert "original_scale_note" in pjson
    assert math.isclose(row0["original_scale_fit"], math.exp(row0["fit"]), rel_tol=1e-9)
    assert math.isclose(row0["original_scale_pi_low"], math.exp(row0["pi_low"]), rel_tol=1e-9)
    assert math.isclose(row0["original_scale_pi_high"], math.exp(row0["pi_high"]), rel_tol=1e-9)
    assert row0["original_scale_pi_low"] < row0["original_scale_median_ci_low"] < row0["original_scale_fit"]

    # Mismatched reference_levels on fitted_spec must fail cleanly (422)
    assert client.post(
        "/api/regression/predict",
        json={"fitted_spec": fspec, "reference_levels": {"Shift": "Night"}, "new_continuous": [[19.0]], "new_categorical": [["Night"]]},
    ).status_code == 422


def test_r1_e_manova_rank_deficient_estimability():
    """R1-E (STAT-29): Allow estimable contrasts on rank-deficient empty-cell designs; distinguish non-estimable vs rank-deficient."""
    rng = np.random.default_rng(10)
    fac_a, fac_b, y1, y2 = [], [], [], []
    for ai, a in enumerate(["A1", "A2"]):
        for bi, b in enumerate(["B1", "B2", "B3"]):
            if a == "A2" and b == "B3":
                continue  # Missing cell makes A*B rank-deficient
            for _ in range(4):
                fac_a.append(a)
                fac_b.append(b)
                y1.append(10.0 + 3.0 * ai + 2.0 * bi + float(rng.normal(0, 0.25)))
                y2.append(20.0 - 2.0 * ai + 4.0 * bi + float(rng.normal(0, 0.25)))

    # B1 vs B2 connects both A1 and A2 cleanly -> estimable!
    r_est = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [y1, y2],
            "factor_names": ["A", "B"],
            "factor_columns": [fac_a, fac_b],
            "include_interactions": True,
            "contrasts": [{"name": "B1 vs B2", "factor": "B", "matrix": [[1, -1, 0]]}],
        },
    )
    assert r_est.status_code == 200, r_est.text
    d_est = r_est.json()
    assert d_est["rank_deficient_design"] is True
    assert d_est["custom_contrasts"][0]["estimable"] is True
    assert d_est["custom_contrasts"][0]["criteria"][0]["p_value"] < 0.01

    # B1 vs B3 touches empty cell (A2, B3) -> non-estimable (422)
    r_nonest = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [y1, y2],
            "factor_names": ["A", "B"],
            "factor_columns": [fac_a, fac_b],
            "include_interactions": True,
            "contrasts": [{"name": "B1 vs B3", "factor": "B", "matrix": [[1, 0, -1]]}],
        },
    )
    assert r_nonest.status_code == 422
    assert "non-estimable" in r_nonest.json()["detail"]

    # Estimable rows that are linearly dependent -> rank-deficient contrast error (distinct from non-estimable)
    r_rankdef = client.post(
        "/api/anova/manova",
        json={
            "response_names": ["Y1", "Y2"],
            "response_columns": [y1, y2],
            "factor_names": ["A", "B"],
            "factor_columns": [fac_a, fac_b],
            "include_interactions": True,
            "contrasts": [{"name": "Dup", "factor": "B", "matrix": [[1, -1, 0], [2, -2, 0]]}],
        },
    )
    assert r_rankdef.status_code == 422
    assert "rank-deficient" in r_rankdef.json()["detail"]


def test_r1_f_recode_and_calc_edge_cases():
    """R1-F (DATA-06 & CALC-01): Missing tokens, mixed text preservation, overlaps, trailing empties, headers with spaces, scalars."""
    # DATA-06: Consistent '*' normalization across N/A, NA, *, mixed text preserved unless default_to provided, overlap warning
    rec_mix = client.post(
        "/api/data/recode",
        json={
            "values": ["10", "N/A", "Unknown", "35", "*"],
            "interval_rules": [
                {"lower": 0, "upper": 50, "lower_inclusive": True, "upper_inclusive": True, "to_val": "BandA"},
                {"lower": 25, "upper": 75, "lower_inclusive": True, "upper_inclusive": True, "to_val": "BandB"},
            ],
        },
    )
    assert rec_mix.status_code == 200
    j_mix = rec_mix.json()
    assert j_mix["values"] == ["BandA", "*", "Unknown", "BandA", "*"]
    assert j_mix.get("warnings") and "overlaps" in j_mix["warnings"][0]

    rec_def = client.post(
        "/api/data/recode",
        json={
            "values": ["10", "N/A", "Unknown"],
            "interval_rules": [{"lower": 0, "upper": 20, "lower_inclusive": True, "upper_inclusive": True, "to_val": "In"}],
            "missing_to": "MISS",
            "default_to": "TEXT_OR_OUT",
        },
    ).json()
    assert rec_def["values"] == ["In", "MISS", "TEXT_OR_OUT"]

    # CALC-01: Preserve trailing empties, support column headers with spaces, and pure scalar expressions
    vals_find, typ_find = evaluate_column_expression_with_type('FIND("a", C1)', {"C1": ["cat", "*", ""]})
    assert vals_find == ["2.0", "*", "*"] and typ_find == "numeric"

    vals_quoted, _ = evaluate_column_expression_with_type("'Cycle Time' * 2", {"C1": ["5", "10"], "Cycle Time": ["5", "10"]})
    assert vals_quoted == ["10.0", "20.0"]
    vals_alias, _ = evaluate_column_expression_with_type("Cycle_Time + 1", {"C1": ["5", "10"], "Cycle Time": ["5", "10"]})
    assert vals_alias == ["6.0", "11.0"]

    vals_scalar, typ_scalar = evaluate_column_expression_with_type('UPPER("hello")', {"C1": ["1"]})
    assert vals_scalar == ["HELLO"] and typ_scalar == "text"
    vals_math_sc, typ_math_sc = evaluate_column_expression_with_type("SQRT(16) + 2", {"C1": ["1"]})
    assert vals_math_sc == ["6.0"] and typ_math_sc == "numeric"


def test_r1_g_manifest_hash_scope_coverage():
    """R1-G: Integrity hash covers both stat_engine/ and backend/ runtime modules cleanly."""
    root = Path(__file__).resolve().parents[1]
    rels = {p.relative_to(root).as_posix() for p in _engine_py_files(root)}
    for required in (
        "stat_engine/data_calc/rng_state.py",
        "stat_engine/advanced_models/models.py",
        "stat_engine/regression/linear.py",
        "backend/graph_suite.py",
        "backend/importer.py",
        "backend/api.py",
    ):
        assert required in rels
