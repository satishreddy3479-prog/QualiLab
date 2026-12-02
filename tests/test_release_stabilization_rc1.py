"""Release-candidate stabilization tests (SixSigma 1.0.0-rc1).

Covers:
1. GRAPH-10 Weibull 3P interior threshold identifiability & boundary-collapse validation.
2. GRAPH-10 Loglogistic 3P rejection of left-skewed samples vs acceptance of valid negative-valued right-skewed samples.
3. CALC-12 idle session TTL expiration, 4,096 LRU eviction preservation, and session-not-auth boundary.
4. STAT-29 private Statsmodels _multivariate_test compatibility guard & fallback equivalence.
"""

from __future__ import annotations

import math
import time
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient
from scipy import stats

from backend.api import app
from stat_engine.data_calc import rng_state

client = TestClient(app)


def test_rc1_weibull_3p_and_loglogistic_3p_identifiability_vs_valid_negative_data():
    """Weibull 3P and Loglogistic 3P reject boundary/left-skewed collapses while accepting valid negative data."""
    rng = np.random.default_rng(20261202)

    # 1. Valid negative-observation datasets with genuine right tails must succeed
    neg_datasets = {
        "weibull_3p": (-150.0 + 12.0 * rng.weibull(2.2, size=80)).tolist(),
        "loglogistic_3p": (-150.0 + stats.fisk.rvs(c=3.0, scale=8.0, size=80, random_state=rng)).tolist(),
        "lognormal_3p": (-150.0 + np.exp(0.5 + 0.4 * rng.standard_normal(80))).tolist(),
        "gamma_3p": (-150.0 + rng.gamma(shape=3.0, scale=4.0, size=80)).tolist(),
        "exponential_2p": (-150.0 + rng.exponential(5.0, size=80)).tolist(),
    }
    for dist_name, vals in neg_datasets.items():
        resp = client.post(
            "/api/graph/probability-plot-suite",
            json={"variable_name": f"neg_{dist_name}", "values": vals, "distribution": dist_name},
        )
        assert resp.status_code == 200, f"Valid negative {dist_name} failed: {resp.text}"
        th = resp.json()["params"]["threshold"]
        assert th < min(vals)
        assert -156.0 < th < -144.0

    # 2. Adversarial cases must reject cleanly (422) for both weibull_3p and loglogistic_3p
    adversarial = {
        "left_skewed": [-90.0, -25.0, -8.0, -2.5, -1.0, -0.5, -0.3, -0.2, -0.1],
        "tied_min": [10.0, 10.0, 10.0, 12.0, 15.0, 22.0, 30.0],
        "extreme_outlier": [1.0, 1.1, 1.2, 1.3, 1.4, 500.0],
        "near_boundary_shape_lt1": [10.0001, 10.002, 10.08, 10.6, 13.5, 28.0, 85.0, 250.0],
        "insufficient_n3": [10.0, 12.0, 15.0],
        "constant": [5.0, 5.0, 5.0, 5.0, 5.0, 5.0],
    }
    for cname, vals in adversarial.items():
        for dist_name in ("weibull_3p", "loglogistic_3p"):
            resp = client.post(
                "/api/graph/probability-plot-suite",
                json={"variable_name": cname, "values": vals, "distribution": dist_name},
            )
            assert resp.status_code == 422, f"{dist_name} unexpectedly accepted {cname}: {resp.json()}"


def test_rc1_rng_idle_ttl_and_lru_4096_cap():
    """CALC-12: Idle TTL prunes expired sessions while active cap remains 4,096 LRU and headers are never auth."""
    rng_state.reset_all_rng_sessions()
    try:
        # 1. Idle TTL eviction via explicit prune helper (deterministic monotonic clock test)
        rng_state.set_rng_base(111, session_id="stale_sess")
        rng_state.set_rng_base(222, session_id="fresh_sess")
        now_t = time.monotonic()
        with rng_state._SESSIONS_LOCK:
            rng_state._SESSIONS["stale_sess"].last_accessed = now_t - 120.0
            rng_state._SESSIONS["fresh_sess"].last_accessed = now_t - 5.0
        evicted = rng_state.prune_expired_rng_sessions(ttl_seconds=60.0, now=now_t)
        assert evicted == 1
        st_stale = rng_state.get_rng_status(session_id="stale_sess")
        st_fresh = rng_state.get_rng_status(session_id="fresh_sess")
        assert st_stale["base_seed"] is None  # expired and recreated clean
        assert st_fresh["base_seed"] == 222
        assert "authentication" in st_fresh["persistence_note"].lower()
        assert st_fresh["max_sessions"] == 4096
        assert st_fresh["session_ttl_seconds"] and st_fresh["session_ttl_seconds"] > 0

        # 2. Fill beyond 4,096 sessions and verify strict cap + LRU ordering (keep recent touched entry)
        rng_state.reset_all_rng_sessions()
        for idx in range(4096):
            rng_state.set_rng_base(idx, session_id=f"lru_{idx}")
        # Touch lru_0 so it moves to MRU end and survives next insertion
        assert rng_state.get_rng_status(session_id="lru_0")["base_seed"] == 0
        rng_state.set_rng_base(9999, session_id="lru_4096")
        with rng_state._SESSIONS_LOCK:
            assert len(rng_state._SESSIONS) == 4096
            assert "lru_0" in rng_state._SESSIONS
            assert "lru_1" not in rng_state._SESSIONS
            assert "lru_4096" in rng_state._SESSIONS
    finally:
        rng_state.reset_all_rng_sessions()


def test_rc1_manova_private_api_compatibility_fallback():
    """STAT-29: Rank-deficient & custom-contrast MANOVA produce identical results if _multivariate_test is absent."""
    rng = np.random.default_rng(10)
    fac_a, fac_b, y1, y2 = [], [], [], []
    for ai, a in enumerate(["A1", "A2"]):
        for bi, b in enumerate(["B1", "B2", "B3"]):
            if a == "A2" and b == "B3":
                continue
            for _ in range(4):
                fac_a.append(a)
                fac_b.append(b)
                y1.append(10.0 + 3.0 * ai + 2.0 * bi + float(rng.normal(0, 0.25)))
                y2.append(20.0 - 2.0 * ai + 4.0 * bi + float(rng.normal(0, 0.25)))

    payload = {
        "response_names": ["Y1", "Y2"],
        "response_columns": [y1, y2],
        "factor_names": ["A", "B"],
        "factor_columns": [fac_a, fac_b],
        "include_interactions": True,
        "contrasts": [{"name": "B1 vs B2", "factor": "B", "matrix": [[1, -1, 0]]}],
    }
    res_sm = client.post("/api/anova/manova", json=payload)
    assert res_sm.status_code == 200, res_sm.text
    d_sm = res_sm.json()

    # Force fallback path by hiding statsmodels.multivariate.multivariate_ols._multivariate_test
    import statsmodels.multivariate.multivariate_ols as mv_ols

    with patch.object(mv_ols, "_multivariate_test", side_effect=RuntimeError("Simulated API removal")):
        res_fb = client.post("/api/anova/manova", json=payload)
    assert res_fb.status_code == 200, res_fb.text
    d_fb = res_fb.json()

    assert len(d_sm["terms"]) == len(d_fb["terms"])
    for t1, t2 in zip(d_sm["terms"], d_fb["terms"]):
        assert t1["term"] == t2["term"]
        for c1, c2 in zip(t1["criteria"], t2["criteria"]):
            assert math.isclose(c1["value"], c2["value"], rel_tol=1e-12, abs_tol=1e-12)
            assert math.isclose(c1["f_value"], c2["f_value"], rel_tol=1e-11, abs_tol=1e-11)
            assert math.isclose(c1["p_value"], c2["p_value"], rel_tol=1e-11, abs_tol=1e-11)

    for c1, c2 in zip(d_sm["custom_contrasts"][0]["criteria"], d_fb["custom_contrasts"][0]["criteria"]):
        assert math.isclose(c1["value"], c2["value"], rel_tol=1e-12, abs_tol=1e-12)
        assert math.isclose(c1["f_value"], c2["f_value"], rel_tol=1e-11, abs_tol=1e-11)
        assert math.isclose(c1["p_value"], c2["p_value"], rel_tol=1e-11, abs_tol=1e-11)


def test_rc1_render_512mb_memory_protections():
    """Verify bounded caches, chunked resampling matrices, and upload limits for Render 512 MB tier."""
    from stat_engine.core.constants import cached_benard_beta_bounds
    from stat_engine.data_calc.resampling import bootstrap_1sample, bootstrap_2sample_means, randomization_test_1mean

    assert cached_benard_beta_bounds.cache_info().maxsize == 16

    # Trigger chunked batch path (> _MAX_BATCH_ELEMENTS = 1_000_000) without large allocation
    rng = np.random.default_rng(7)
    big_x = (10.0 + rng.normal(0.0, 1.0, size=2500)).tolist()
    b1 = bootstrap_1sample(big_x, stat="mean", n_boot=600, seed=11)
    b2 = bootstrap_2sample_means(big_x, big_x[:1200], n_boot=600, seed=12)
    r1 = randomization_test_1mean(big_x, null_mean=10.0, n_perm=600, seed=13)
    assert len(b1["distribution"]) == 600 and b1["ci_low"] < b1["observed"] < b1["ci_high"]
    assert len(b2["distribution"]) == 600 and math.isfinite(b2["se_boot"])
    assert len(r1["distribution"]) == 600 and 0.0 <= r1["p_value"] <= 1.0

    # Oversized upload (> 25 MB) must reject cleanly with HTTP 413 rather than loading unboundedly
    oversized = b"a" * (25 * 1024 * 1024 + 1024)
    resp = client.post("/api/io/inspect-file", files={"file": ("too_big.csv", oversized, "text/csv")})
    assert resp.status_code == 413

