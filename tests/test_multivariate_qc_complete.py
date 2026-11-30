"""Tests for Hotelling T2, 2x2 Crossover Equivalence, Factor, Discriminant, CA, and Variable Cluster."""

from __future__ import annotations

import math

from fastapi.testclient import TestClient
from scipy import stats

from backend.api import app

client = TestClient(app)


def test_hotelling_t2_individuals_and_subgroups():
    # Individuals with one multivariate outlier at point 12
    x1 = [10.1, 9.9, 10.2, 10.0, 9.8, 10.1, 10.3, 9.7, 10.0, 10.2, 9.9, 18.0]
    x2 = [20.2, 19.8, 20.1, 20.0, 19.7, 20.3, 20.1, 19.9, 20.0, 20.4, 19.8, 5.0]
    r_ind = client.post("/api/spc/hotelling-t2", json={"columns": [x1, x2], "labels": ["X1", "X2"], "alpha": 0.0027})
    assert r_ind.status_code == 200
    d = r_ind.json()
    m, p = 12, 2
    expected_ucl = ((m - 1) ** 2 / m) * float(stats.beta.ppf(1.0 - 0.0027, p / 2.0, (m - p - 1) / 2.0))
    assert math.isclose(d["ucl"], expected_ucl, rel_tol=1e-9)
    assert len(d["violations"]) >= 1

    # Subgrouped mode (4 subgroups x 3 obs)
    sg = ["S1", "S1", "S1", "S2", "S2", "S2", "S3", "S3", "S3", "S4", "S4", "S4"]
    r_sub = client.post("/api/spc/hotelling-t2", json={"columns": [x1, x2], "labels": ["X1", "X2"], "subgroup_col": sg})
    assert r_sub.status_code == 200 and r_sub.json()["n_points"] == 4

    # Collinear variables must raise 422
    assert client.post("/api/spc/hotelling-t2", json={"columns": [x1, [2 * v for v in x1]], "labels": ["X1", "X2"]}).status_code == 422


def test_2x2_crossover_equivalence():
    # 6 subjects in AB (T then R) and 6 in BA (R then T)
    resp = [
        10.1, 10.0, 9.9, 10.0, 10.2, 10.1, 10.0, 9.9, 9.8, 9.9, 10.1, 10.0,  # seq AB (P1, P2 pairs)
        9.9, 10.0, 10.1, 10.0, 9.8, 9.9, 10.2, 10.1, 10.0, 10.1, 9.9, 10.0,   # seq BA (P1, P2 pairs)
    ]
    subj = ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4", "S5", "S5", "S6", "S6",
            "S7", "S7", "S8", "S8", "S9", "S9", "S10", "S10", "S11", "S11", "S12", "S12"]
    per = ["1", "2"] * 12
    seq = ["TR"] * 12 + ["RT"] * 12
    trt = ["Test", "Ref"] * 6 + ["Ref", "Test"] * 6

    res = client.post(
        "/api/equivalence/crossover-2x2",
        json={
            "response_name": "AUC",
            "response": resp,
            "subject": subj,
            "period": per,
            "sequence": seq,
            "treatment": trt,
            "lower_bound": -0.5,
            "upper_bound": 0.5,
            "alpha": 0.05,
        },
    )
    assert res.status_code == 200
    d = res.json()
    assert d["equivalent"] is True
    assert "period_effect" in d and "sequence_effect" in d
    assert d["df"] == 10

    assert client.post(
        "/api/equivalence/crossover-2x2",
        json={
            "response": resp, "subject": subj, "period": per, "sequence": seq, "treatment": trt,
            "lower_bound": 0.5, "upper_bound": -0.5,
        },
    ).status_code == 422


def test_factor_analysis_pc_and_ml():
    c1 = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0]
    c2 = [1.2, 1.9, 3.1, 4.2, 4.9, 6.1, 6.8, 8.2, 9.1, 9.9]
    c3 = [9.5, 8.8, 8.0, 7.1, 6.2, 5.0, 4.1, 3.2, 2.1, 1.2]
    c4 = [2.0, 4.1, 1.8, 4.3, 2.1, 3.9, 2.3, 4.2, 1.9, 4.0]

    r_pc = client.post(
        "/api/multivariate/factor",
        json={"columns": [c1, c2, c3, c4], "labels": ["V1", "V2", "V3", "V4"], "n_factors": 2, "method": "pc", "rotation": "varimax"},
    )
    assert r_pc.status_code == 200
    d_pc = r_pc.json()
    assert len(d_pc["loadings"]) == 4 and len(d_pc["factor_summary"]) == 2
    assert d_pc["factor_summary"][-1]["cum_pct_var"] > 80.0

    r_ml = client.post(
        "/api/multivariate/factor",
        json={"columns": [c1, c2, c3, c4], "labels": ["V1", "V2", "V3", "V4"], "n_factors": 1, "method": "ml", "rotation": "quartimax"},
    )
    assert r_ml.status_code == 200 and len(r_ml.json()["factor_summary"]) == 1

    # ML with n_factors=2 on p=4 fails Ledermann df >= 0 -> 422
    assert client.post(
        "/api/multivariate/factor",
        json={"columns": [c1, c2, c3, c4], "labels": ["V1", "V2", "V3", "V4"], "n_factors": 2, "method": "ml"},
    ).status_code == 422


def test_discriminant_correspondence_and_var_clustering():
    # LDA & QDA
    grp = ["A", "A", "A", "A", "A", "B", "B", "B", "B", "B", "C", "C", "C", "C", "C"]
    x1 = [1.0, 1.3, 0.9, 1.4, 1.1, 5.0, 5.2, 4.8, 5.4, 5.1, 9.0, 9.3, 8.8, 9.1, 9.4]
    x2 = [2.0, 2.2, 1.8, 2.4, 1.9, 6.0, 6.3, 5.8, 6.1, 5.9, 2.1, 1.9, 2.3, 2.0, 2.2]
    r_lda = client.post(
        "/api/multivariate/discriminant",
        json={"group_name": "Species", "group_col": grp, "predictor_names": ["X1", "X2"], "predictor_columns": [x1, x2], "method": "linear"},
    )
    assert r_lda.status_code == 200 and r_lda.json()["cross_validation"]["accuracy_pct"] > 90.0
    assert len(r_lda.json()["linear_functions"]) == 3

    r_qda = client.post(
        "/api/multivariate/discriminant",
        json={"group_name": "Species", "group_col": grp, "predictor_names": ["X1", "X2"], "predictor_columns": [x1, x2], "method": "quadratic"},
    )
    assert r_qda.status_code == 200 and r_qda.json()["cross_validation"]["accuracy_pct"] > 90.0

    # Correspondence Analysis
    r_ca = client.post(
        "/api/multivariate/correspondence",
        json={
            "rows_name": "Dept",
            "cols_name": "Defect",
            "rows_col": ["D1", "D1", "D1", "D2", "D2", "D2", "D3", "D3", "D3"],
            "cols_col": ["Scratch", "Dent", "Crack"] * 3,
            "counts_col": [40, 10, 5, 12, 35, 8, 5, 10, 30],
        },
    )
    assert r_ca.status_code == 200
    dca = r_ca.json()
    assert dca["p_value"] < 0.001
    assert len(dca["row_profiles"]) == 3 and len(dca["col_profiles"]) == 3

    # Variable Clustering (1 - |r|)
    v1 = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
    v2 = [2.1, 4.0, 5.9, 8.1, 10.0, 12.1, 13.9, 16.0]
    v3 = [5.0, 1.0, 8.0, 2.0, 7.0, 1.5, 6.0, 2.5]
    v4 = [4.9, 1.2, 7.8, 2.1, 6.9, 1.4, 6.2, 2.4]
    r_vc = client.post(
        "/api/multivariate/variable-cluster",
        json={"columns": [v1, v2, v3, v4], "labels": ["V1", "V2", "V3", "V4"], "distance": "abs_corr", "linkage_method": "average", "n_clusters": 2},
    )
    assert r_vc.status_code == 200
    dvc = r_vc.json()
    cl_map = {v["variable"]: v["cluster"] for v in dvc["variables"]}
    assert cl_map["V1"] == cl_map["V2"]
    assert cl_map["V3"] == cl_map["V4"]
    assert cl_map["V1"] != cl_map["V3"]
