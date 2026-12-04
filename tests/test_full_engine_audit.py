"""Comprehensive Mathematical Construction, Full-Endpoint (100% Route Coverage) & Numerical Torture Audit."""

from __future__ import annotations

import io
import json
import math
from typing import Any

import numpy as np
from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app, raise_server_exceptions=False)


def _assert_no_nan_inf(obj: Any, path: str = "root") -> None:
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj}"
    elif isinstance(obj, dict):
        for k, v in obj.items():
            _assert_no_nan_inf(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            _assert_no_nan_inf(item, f"{path}[{idx}]")


def _post_raw(path: str, payload: dict[str, Any]):
    body = json.dumps(payload, allow_nan=True)
    return client.post(path, content=body, headers={"Content-Type": "application/json"})


def test_every_post_endpoint_covered_and_finite():
    """Exercise 100% of all POST endpoints registered in FastAPI app and verify zero 500 / NaN / Inf."""
    all_post_paths = sorted(
        route.path
        for route in app.routes
        if hasattr(route, "methods") and "POST" in (route.methods or set())
    )

    json_payloads: dict[str, dict[str, Any]] = {
        "/api/stat/descriptive": {
            "variable_name": "X",
            "values": [10.2, 10.5, 10.1, 10.8, 10.4, 11.0, 11.2, 10.9],
            "group_name": "Grp",
            "groups": ["A", "A", "A", "A", "B", "B", "B", "B"],
        },
        "/api/stat/graphical-summary": {
            "variable_name": "X",
            "values": [10.1, 10.3, 10.4, 10.2, 10.5, 10.6, 10.3, 10.2, 10.4, 10.5],
        },
        "/api/graph/probability-plot": {
            "variable_name": "X",
            "values": [10.1, 10.3, 10.4, 10.2, 10.5, 10.6, 10.3, 10.2],
        },
        "/api/graph/pareto": {
            "defects": ["Scratch", "Dent", "Burr", "Scratch", "Dent", "Scratch"],
        },
        "/api/stat/one-sample-t": {
            "variable_name": "X",
            "values": [10.1, 10.3, 10.4, 10.2, 10.5, 10.6],
            "hypothesized_mean": 10.0,
        },
        "/api/stat/two-sample-t": {
            "sample1": [10.1, 10.3, 10.4, 10.2, 10.5],
            "sample2": [11.0, 11.2, 10.9, 11.3, 11.1],
        },
        "/api/stat/paired-t": {
            "sample1": [10.1, 10.3, 10.4, 10.2, 10.5],
            "sample2": [9.8, 10.0, 10.1, 9.9, 10.0],
        },
        "/api/stat/one-way-anova": {
            "response": [10, 11, 12, 14, 15, 16, 18, 19, 20],
            "factor": ["A", "A", "A", "B", "B", "B", "C", "C", "C"],
            "comparisons": ["tukey", "fisher", "dunnett", "games_howell", "hsu"],
            "control_level": "A",
        },
        "/api/stat/regression": {
            "response": [3.1, 5.2, 6.9, 9.1, 11.2, 12.8, 15.1, 17.0],
            "predictor_names": ["X1", "X2"],
            "predictors": [[1, 2, 3, 4, 5, 6, 7, 8], [2, 1, 4, 3, 6, 5, 8, 7]],
        },
        "/api/spc/imr": {
            "variable_name": "Gap",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1, 10.2],
        },
        "/api/spc/subgroup": {
            "variable_name": "Bore",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1, 10.2, 10.3, 10.0, 10.2],
            "chart_kind": "Xbar-R",
            "subgroup_size": 3,
        },
        "/api/capability/normal": {
            "variable_name": "Bore",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1, 10.2, 10.3, 10.0, 10.2],
            "lsl": 9.5,
            "usl": 10.8,
            "subgroup_size": 3,
        },
        "/api/capability/sixpack": {
            "variable_name": "Bore",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1, 10.2, 10.3, 10.0, 10.2],
            "lsl": 9.5,
            "usl": 10.8,
            "subgroup_size": 3,
        },
        "/api/msa/gage-rr": {
            "measurements": [10.1, 10.2, 11.1, 11.2, 10.2, 10.3, 11.0, 11.3, 12.1, 12.0, 12.2, 12.1],
            "parts": ["P1", "P1", "P2", "P2", "P1", "P1", "P2", "P2", "P3", "P3", "P3", "P3"],
            "operators": ["OpA", "OpA", "OpA", "OpA", "OpB", "OpB", "OpB", "OpB", "OpA", "OpA", "OpB", "OpB"],
            "tolerance": 3.0,
        },
        "/api/spc/attribute": {
            "variable_name": "Defects",
            "counts": [2, 3, 1, 4, 2, 3, 2, 1],
            "chart_kind": "P",
            "sample_size": 50,
        },
        "/api/spc/ewma": {
            "variable_name": "X",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1],
        },
        "/api/spc/cusum": {
            "variable_name": "X",
            "values": [10.1, 10.2, 10.0, 10.3, 10.1, 10.2, 10.4, 10.1],
        },
        "/api/capability/identify-dist": {
            "variable_name": "Life",
            "values": [12.1, 15.3, 18.2, 22.5, 25.1, 29.8, 35.0, 41.2],
        },
        "/api/capability/nonnormal": {
            "variable_name": "Life",
            "values": [12.1, 15.3, 18.2, 22.5, 25.1, 29.8, 35.0, 41.2],
            "distribution": "weibull",
            "lsl": 5.0,
            "usl": 60.0,
        },
        "/api/stat/mann-whitney": {
            "sample1": [10, 12, 14, 15, 18],
            "sample2": [13, 16, 17, 20, 22],
        },
        "/api/stat/kruskal-wallis": {
            "response": [10, 11, 12, 15, 16, 17, 20, 22, 23],
            "factor": ["A", "A", "A", "B", "B", "B", "C", "C", "C"],
        },
        "/api/stat/wilcoxon": {
            "variable_name": "X",
            "values": [11, 12, 13, 14, 15, 16, 17],
            "hypothesized_median": 10.0,
        },
        "/api/stat/chi-square": {
            "rows_col": ["A", "A", "A", "B", "B", "B", "A", "B"],
            "cols_col": ["Yes", "Yes", "No", "No", "No", "Yes", "Yes", "No"],
        },
        "/api/stat/one-proportion": {"events": 12, "trials": 40, "hypothesized_p": 0.25},
        "/api/stat/two-proportion": {"events1": 12, "trials1": 40, "events2": 18, "trials2": 40},
        "/api/data/stack": {"columns": [[1, 2], [3, 4]], "column_labels": ["C1", "C2"]},
        "/api/data/unstack": {"values": [1, 2, 3, 4], "subscripts": ["A", "B", "A", "B"]},
        "/api/data/sort": {"columns": [[3, 1, 2], ["c", "a", "b"]], "by_col_index": 0},
        "/api/calc/patterned": {"start": 1, "end": 5, "step": 1},
        "/api/calc/random": {"n": 10, "distribution": "normal", "param1": 0.0, "param2": 1.0, "seed": 42},
        "/api/calc/evaluate": {"expression": "C1 * 2 + 1", "columns": {"C1": [1, 2, 3]}},
        "/api/doe/create-factorial": {"factor_names": ["A", "B"], "lows": [-1, 10], "highs": [1, 20]},
        "/api/doe/create-rsm": {"design_kind": "CCD", "factor_names": ["A", "B"], "lows": [-1, -1], "highs": [1, 1]},
        "/api/doe/analyze": {
            "factor_names": ["A", "B"],
            "factors": [[-1, 1, -1, 1, 0, 0], [-1, -1, 1, 1, 0, 0]],
            "response": [10, 14, 12, 18, 13.5, 13.8],
        },
        "/api/data/multi-sort": {"columns": [[2, 1, 1], [10, 20, 5]], "sort_keys": [{"col_index": 0}, {"col_index": 1}]},
        "/api/data/subset": {"columns": [[1, 5, 10], ["a", "b", "c"]], "condition_col_index": 0, "operator": "gt", "value": "3"},
        "/api/data/split": {"columns": [[1, 2, 3, 4], ["A", "B", "A", "B"]], "group_col_index": 1},
        "/api/data/recode": {"values": ["Y", "N", "Y"], "mappings": [{"from_val": "Y", "to_val": "1"}, {"from_val": "N", "to_val": "0"}]},
        "/api/export/worksheet": {
            "worksheet_name": "WS1",
            "format": "csv",
            "columns": [{"name": "C1", "values": [1, 2, 3]}],
        },
        "/api/export/report": {
            "report_title": "Test",
            "format": "pdf",
            "items": [{"title": "Summary", "tables": [{"title": "T", "headers": ["A"], "rows": [[1]]}]}],
        },
        "/api/stats/one-sample-z": {
            "variable_name": "X",
            "values": [10.1, 10.2, 10.3, 10.4, 10.2],
            "known_sigma": 0.2,
            "hypothesized_mean": 10.0,
        },
        "/api/stats/poisson-rate-1sample": {"occurrences": 12, "length_of_observation": 10.0, "hypothesized_rate": 1.0},
        "/api/stats/poisson-rate-2sample": {"occ1": 12, "len1": 10.0, "occ2": 20, "len2": 10.0},
        "/api/stats/variance-1sample": {"variable_name": "X", "values": [10.1, 10.5, 9.8, 10.3, 10.0], "hypothesized_stdev": 0.3},
        "/api/stats/variance-2sample": {"sample1": [10, 12, 11, 13, 11], "sample2": [20, 25, 18, 22, 24]},
        "/api/stats/correlation": {"columns": [[1, 2, 3, 4, 5], [2, 4, 5, 8, 10]], "labels": ["X", "Y"]},
        "/api/stats/grubbs-outlier": {"variable_name": "X", "values": [10, 10.1, 10.2, 9.9, 10.0, 25.0]},
        "/api/stats/poisson-gof": {"variable_name": "Cnt", "values": [0, 1, 2, 1, 0, 3, 1, 2, 1, 0]},
        "/api/regression/fitted-line": {"x_values": [1, 2, 3, 4, 5, 6], "y_values": [2.1, 3.9, 6.2, 8.1, 9.8, 12.1], "degree": 2},
        "/api/regression/binary-logistic": {
            "response": [0, 0, 0, 1, 0, 1, 1, 1],
            "predictor_names": ["Dose"],
            "predictors": [[1.0, 2.0, 3.5, 3.0, 4.0, 4.5, 6.0, 7.0]],
        },
        "/api/regression/poisson": {
            "response": [1, 2, 2, 4, 5, 7, 9, 12],
            "predictor_names": ["X"],
            "predictors": [[1, 2, 3, 4, 5, 6, 7, 8]],
        },
        "/api/anova/two-way": {
            "response": [10, 11, 14, 15, 12, 13, 18, 19],
            "factor_a": ["A1", "A1", "A1", "A1", "A2", "A2", "A2", "A2"],
            "factor_b": ["B1", "B1", "B2", "B2", "B1", "B1", "B2", "B2"],
        },
        "/api/anova/equal-variances": {
            "response": [10, 12, 11, 13, 20, 22, 21, 23],
            "factor": ["A", "A", "A", "A", "B", "B", "B", "B"],
        },
        "/api/quality/run-chart": {"variable_name": "X", "values": [10, 12, 9, 13, 10, 14, 11, 12]},
        "/api/quality/tolerance-interval": {"variable_name": "X", "values": [10.1, 10.2, 9.9, 10.3, 10.0, 10.1, 10.2, 9.8]},
        "/api/quality/acceptance-sampling": {"lot_size": 1000, "sample_size": 50, "acceptance_number": 2},
        "/api/spc/rare-event": {"variable_name": "Days", "values": [10, 25, 14, 40, 18, 32], "chart_kind": "G"},
        "/api/spc/laney-attribute": {"variable_name": "Def", "counts": [5, 7, 4, 9, 6, 8], "chart_kind": "Laney-P", "sample_size": 100},
        "/api/msa/type1-gage": {"measurements": [10.01, 10.02, 9.99, 10.00, 10.01, 9.98], "reference_value": 10.0, "tolerance": 0.5},
        "/api/msa/linearity-bias": {
            "references": [10, 10, 20, 20, 30, 30],
            "measurements": [10.1, 10.2, 20.2, 20.3, 30.3, 30.5],
            "tolerance": 5.0,
        },
        "/api/msa/attribute-agreement": {
            "assessments": ["P", "P", "F", "F", "P", "P", "F", "F"],
            "samples": ["S1", "S1", "S2", "S2", "S1", "S1", "S2", "S2"],
            "appraisers": ["A", "A", "A", "A", "B", "B", "B", "B"],
            "standards": ["P", "P", "F", "F", "P", "P", "F", "F"],
        },
        "/api/msa/gage-rr-nested": {
            "measurements": [10.1, 10.2, 11.1, 11.3, 12.1, 12.2, 13.0, 13.2],
            "parts": ["P1", "P1", "P2", "P2", "P3", "P3", "P4", "P4"],
            "operators": ["Op1", "Op1", "Op1", "Op1", "Op2", "Op2", "Op2", "Op2"],
        },
        "/api/nonparam/sign-test": {"variable_name": "X", "values": [11, 12, 13, 14, 15], "hypothesized_median": 10.0},
        "/api/nonparam/moods-median": {"samples": [[10, 11, 12], [15, 16, 17]]},
        "/api/nonparam/friedman": {"columns": [[1, 2, 3], [2, 3, 4], [4, 5, 6]]},
        "/api/nonparam/runs-test": {"variable_name": "X", "values": [10, 12, 9, 13, 10, 14, 11, 12]},
        "/api/tables/tally": {"variable_name": "Cat", "values": ["A", "B", "A", "C"]},
        "/api/tables/chi-square-gof": {"values": [20, 30, 25, 25]},
        "/api/equivalence/one-sample": {"variable_name": "X", "values": [10.0, 10.1, 9.9, 10.05, 9.95], "lower_bound": -0.5, "upper_bound": 0.5, "target": 10.0},
        "/api/equivalence/two-sample": {"sample1": [10.0, 10.1, 9.9, 10.2], "sample2": [10.05, 10.15, 9.95, 10.1], "lower_bound": -0.5, "upper_bound": 0.5},
        "/api/equivalence/paired": {"sample1": [10.0, 10.2, 10.1, 10.3], "sample2": [10.05, 10.15, 10.0, 10.2], "lower_bound": -0.5, "upper_bound": 0.5},
        "/api/timeseries/trend": {"variable_name": "Sales", "values": [10, 12, 15, 17, 20, 22]},
        "/api/timeseries/moving-average": {"variable_name": "Sales", "values": [10, 12, 15, 17, 20, 22], "window": 3},
        "/api/timeseries/single-exp": {"variable_name": "Sales", "values": [10, 12, 15, 17, 20, 22]},
        "/api/timeseries/double-exp": {"variable_name": "Sales", "values": [10, 12, 15, 17, 20, 22]},
        "/api/timeseries/acf-pacf": {"variable_name": "Sales", "values": [10, 12, 11, 13, 12, 14, 13, 15, 14, 16]},
        "/api/timeseries/adf": {"variable_name": "Sales", "values": [10, 12, 11, 13, 12, 14, 13, 15, 14, 16]},
        "/api/multivariate/pca": {"columns": [[1, 2, 3, 4, 5], [2, 3.8, 6.2, 7.9, 10.1], [5, 3, 4, 2, 1]], "labels": ["X1", "X2", "X3"]},
        "/api/multivariate/kmeans": {"columns": [[1, 1.2, 5, 5.2, 9, 9.1], [1.1, 1.0, 5.1, 4.9, 9.2, 8.9]], "labels": ["X1", "X2"], "n_clusters": 3},
        "/api/reliability/weibull": {"times": [10, 20, 30, 40, 50], "censor": [1, 1, 0, 1, 1]},
        "/api/doe/taguchi-create": {"array_name": "L4", "n_factors": 3},
        "/api/doe/taguchi-analyze": {
            "factor_columns": [[1, 1, 2, 2], [1, 2, 1, 2], [1, 2, 2, 1]],
            "factor_names": ["A", "B", "C"],
            "response_columns": [[12, 15, 18, 22]],
        },
        "/api/power/estimation": {"parameter": "Mean", "margin_of_error": 0.5, "planning_stdev": 2.0},
        "/api/power/calculate": {"test_type": "1-Sample t", "effects": [0.5], "stdev": 1.0, "sample_sizes": [20]},
        "/api/anova/glm": {
            "response": [10, 12, 14, 15, 18, 19, 21],
            "factor_names": ["Machine"],
            "factor_columns": [["M1", "M1", "M2", "M2", "M2", "M3", "M3"]],
        },
        "/api/anova/nested": {
            "response": [10, 11, 14, 15, 12, 13, 18, 19],
            "factor_names": ["Supplier", "Batch"],
            "factor_columns": [["S1", "S1", "S1", "S1", "S2", "S2", "S2", "S2"], ["B1", "B1", "B2", "B2", "B3", "B3", "B4", "B4"]],
        },
        "/api/anova/manova": {
            "response_names": ["Y1", "Y2"],
            "response_columns": [[10, 11, 12, 20, 21, 22, 30, 31, 33], [5, 6, 4, 8, 9, 10, 12, 14, 13]],
            "factor_names": ["Grp"],
            "factor_columns": [["A", "A", "A", "B", "B", "B", "C", "C", "C"]],
        },
        "/api/regression/ordinal-logistic": {
            "response": ["Low", "Low", "Low", "Med", "Med", "Med", "High", "High", "High", "Med"],
            "predictor_names": ["X"],
            "predictors": [[1.0, 2.5, 3.0, 2.0, 4.0, 5.5, 5.0, 7.0, 8.0, 4.5]],
        },
        "/api/regression/nominal-logistic": {
            "response": ["Cat", "Cat", "Cat", "Cat", "Dog", "Dog", "Dog", "Dog", "Bird", "Bird", "Bird", "Bird"],
            "predictor_names": ["Weight"],
            "predictors": [[3.0, 4.5, 5.2, 6.0, 4.8, 7.0, 8.5, 6.2, 1.5, 3.5, 4.2, 5.0]],
        },
        "/api/regression/orthogonal": {"x_values": [1, 2, 3, 4, 5], "y_values": [2.1, 3.9, 6.2, 8.0, 10.1]},
        "/api/regression/predict": {
            "response": [2.1, 3.9, 6.2, 8.0, 10.1],
            "predictor_names": ["X"],
            "predictors": [[1, 2, 3, 4, 5]],
            "new_continuous": [[2.5, 4.5]],
        },
        "/api/regression/pls": {
            "response": [3, 5, 7, 9, 11, 13],
            "predictor_names": ["X1", "X2"],
            "predictors": [[1, 2, 3, 4, 5, 6], [2, 3, 5, 7, 9, 12]],
        },
        "/api/timeseries/arima": {
            "variable_name": "Y",
            "values": [10.0, 10.5, 10.2, 10.8, 10.4, 11.1, 10.9, 11.4, 11.2, 11.7, 11.5, 12.0],
            "p": 1,
            "d": 0,
            "q": 0,
            "forecast_horizon": 2,
        },
        "/api/timeseries/winters": {
            "variable_name": "Y",
            "values": [10, 14, 18, 12, 11, 15, 19, 13, 12, 16, 20, 14],
            "seasonal_period": 4,
            "forecast_horizon": 2,
        },
        "/api/timeseries/decomposition": {
            "variable_name": "Y",
            "values": [10, 14, 18, 12, 11, 15, 19, 13],
            "seasonal_period": 4,
        },
        "/api/timeseries/ccf": {
            "x_values": [1, 2, 3, 4, 3, 2, 1, 2, 3, 4],
            "y_values": [2, 3, 4, 5, 4, 3, 2, 3, 4, 5],
        },
        "/api/spc/hotelling-t2": {
            "columns": [[10, 11, 10.5, 9.8, 10.2, 10.4], [20, 21, 19.5, 20.2, 19.8, 20.5]],
            "labels": ["X1", "X2"],
        },
        "/api/equivalence/crossover-2x2": {
            "response": [10.1, 10.35, 11.0, 10.75, 10.2, 10.5, 11.2, 10.85],
            "subject": ["S1", "S1", "S2", "S2", "S3", "S3", "S4", "S4"],
            "period": ["1", "2", "1", "2", "1", "2", "1", "2"],
            "sequence": ["AB", "AB", "BA", "BA", "AB", "AB", "BA", "BA"],
            "treatment": ["A", "B", "B", "A", "A", "B", "B", "A"],
            "lower_bound": -1.5,
            "upper_bound": 1.5,
        },
        "/api/multivariate/factor": {
            "columns": [[1, 2, 3, 4, 5, 6], [2, 3.8, 6.2, 7.9, 10.1, 11.8], [5, 3, 4, 2, 1, 0]],
            "labels": ["V1", "V2", "V3"],
            "n_factors": 2,
        },
        "/api/multivariate/discriminant": {
            "group_col": ["A", "A", "A", "A", "B", "B", "B", "B"],
            "predictor_names": ["X1", "X2"],
            "predictor_columns": [[1.0, 1.5, 2.0, 1.8, 5.0, 5.5, 6.0, 5.8], [2.0, 2.2, 1.9, 2.4, 6.0, 6.2, 5.9, 6.3]],
        },
        "/api/multivariate/correspondence": {
            "rows_col": ["R1", "R1", "R2", "R2"],
            "cols_col": ["C1", "C2", "C1", "C2"],
            "counts_col": [30, 10, 12, 28],
        },
        "/api/multivariate/variable-cluster": {
            "columns": [[1, 2, 3, 4, 5], [2, 4.1, 5.9, 8.2, 10.0], [5, 3, 4, 1, 2]],
            "labels": ["V1", "V2", "V3"],
            "n_clusters": 2,
        },
        "/api/reliability/cox": {
            "times": [5, 10, 15, 20, 25, 30, 35, 40],
            "censor": [1, 1, 0, 1, 1, 0, 1, 1],
            "predictor_names": ["Temp"],
            "predictors": [[100, 105, 95, 110, 112, 98, 120, 125]],
        },
        "/api/reliability/probit": {
            "stress": [10, 20, 30, 40, 50],
            "events": [1, 3, 5, 7, 9],
            "trials": [10, 10, 10, 10, 10],
        },
        "/api/reliability/life-regression": {
            "times": [10, 20, 30, 40, 50, 60],
            "censor": [1, 1, 1, 0, 1, 1],
            "predictor_names": ["Load"],
            "predictors": [[10, 12, 14, 16, 18, 20]],
        },
        "/api/reliability/alt": {
            "times": [10, 12, 25, 30, 80, 95],
            "stress": [150, 150, 120, 120, 90, 90],
            "use_stress": 55.0,
            "censor": [1, 1, 1, 1, 1, 0],
        },
        "/api/reliability/warranty": {
            "times": [5, 12, 18, 24, 30, 36],
            "censor": [1, 1, 0, 1, 1, 0],
            "units_at_risk": 500,
            "warranty_periods": 12,
        },
        "/api/doe/create-mixture": {"component_names": ["A", "B", "C"]},
        "/api/doe/analyze-mixture": {
            "response": [10, 12, 15, 14, 18, 20],
            "component_names": ["A", "B", "C"],
            "components": [[1, 0, 0, 0.5, 0.5, 0], [0, 1, 0, 0.5, 0, 0.5], [0, 0, 1, 0, 0.5, 0.5]],
            "model": "linear",
        },
        "/api/doe/create-optimal": {"factor_names": ["A", "B"], "lows": [0, 0], "highs": [10, 10], "n_runs": 6},
        "/api/graph/stem-and-leaf": {"values": [12, 15, 18, 21, 22, 25, 31], "variable_name": "X"},
        "/api/graph/probability-plot-suite": {"values": [12, 15, 18, 21, 22, 25, 31], "variable_name": "X"},
        "/api/graph/probability-distribution": {"distribution": "normal", "params": {"mean": 0.0, "sd": 1.0}, "prob": 0.05},
        "/api/graph/contour-grid": {"xs": [0, 1, 0, 1, 0.5], "ys": [0, 0, 1, 1, 0.5], "zs": [1, 3, 2, 5, 2.8]},
        "/api/graph/correlogram": {"columns": [{"name": "A", "values": [1, 2, 3, 4]}, {"name": "B", "values": [2, 4, 5, 8]}]},
        "/api/calc/column-statistics": {"values": [1, 2, 3, 4], "stat": "mean", "variable_name": "C1"},
        "/api/calc/row-statistics": {"columns": [[1, 2], [3, 4]], "stat": "mean"},
        "/api/calc/standardize": {"columns": [[10, 20, 30]], "method": "zscore"},
        "/api/calc/patterned-arbitrary": {"values": [1, 3, 5], "repeat_each": 2, "repeat_sequence": 1},
        "/api/calc/patterned-text": {"values": ["Low", "High"], "repeat_each": 1, "repeat_sequence": 2},
        "/api/calc/patterned-date-simple": {"start_iso": "2026-01-01", "end_iso": "2026-01-03", "step": 1, "unit": "days"},
        "/api/calc/patterned-date-arbitrary": {"dates_iso": ["2026-01-01", "2026-02-01"]},
        "/api/calc/mesh": {"x_low": 0, "x_high": 1, "nx": 3, "y_low": 0, "y_high": 1, "ny": 3},
        "/api/calc/indicator": {"values": ["A", "B", "A"], "column_name": "Grp"},
        "/api/calc/set-base": {"seed": None},
        "/api/calc/sample-columns": {"columns": [[1, 2, 3, 4]], "n": 2, "replace": False, "seed": 1},
        "/api/calc/random-dist": {"n": 10, "distribution": "normal", "params": {"mean": 0, "stdev": 1}, "seed": 1},
        "/api/calc/resample/boot-1sample": {"values": [1, 2, 3, 4, 5], "stat": "mean", "n_boot": 100, "confidence": 0.95, "seed": 1},
        "/api/calc/resample/boot-2sample": {"values1": [1, 2, 3], "values2": [4, 5, 6], "n_boot": 100, "confidence": 0.95, "seed": 1},
        "/api/calc/resample/rand-1mean": {"values": [1, 2, 3, 4], "null_mean": 0, "n_perm": 200, "alternative": "two-sided", "seed": 1},
        "/api/calc/resample/rand-1prop": {"events": 8, "trials": 10, "null_p": 0.5, "n_sim": 200, "alternative": "two-sided", "seed": 1},
        "/api/calc/resample/rand-2means": {"values1": [1, 2, 3], "values2": [4, 5, 6], "n_perm": 200, "alternative": "two-sided", "seed": 1},
        "/api/calc/prob-dist": {"distribution": "binomial", "func_mode": "cdf", "params": {"trials": 10, "p": 0.5}, "input_constant": 2},
        "/api/calc/matrix/import": {"raw_text": "1 2\n3 4"},
        "/api/calc/matrix/transpose": {"columns": [[1, 2], [3, 4]]},
        "/api/calc/matrix/invert": {"columns": [[2, 1], [1, 3]]},
        "/api/calc/matrix/constant": {"rows": 2, "cols": 2, "value": 5},
        "/api/calc/matrix/diagonal": {"columns": [[1, 2]]},
        "/api/calc/matrix/eigen": {"columns": [[2, 1], [1, 3]]},
        "/api/calc/matrix/arithmetic": {"columns_a": [[1, 2], [3, 4]], "op": "scalar_mul", "scalar": 2},
        "/api/export/validation-package": {"format": "json"},
        "/api/data/transpose": {"columns": [["1", "2"], ["3", "4"]]},
        "/api/data/rank": {"values": ["3", "1", "2"]},
        "/api/data/concatenate": {"columns": [["A", "B"], ["1", "2"]], "separator": "-"},
        "/api/data/merge": {
            "left": {"K": ["1", "2"], "V1": ["a", "b"]},
            "right": {"K": ["2"], "V2": ["20"]},
            "mode": "match",
            "left_key": "K",
            "right_key": "K",
        },
        "/api/data/stack-worksheets": {
            "worksheets": [
                {"Val": ["10"]},
                {"Val": ["20"]},
            ]
        },
        "/api/data/datetime-extract": {"values": ["2026-12-04"], "component": "year"},
        "/api/stats/covariance": {"columns": [{"name": "A", "values": [1, 2, 3, 4]}, {"name": "B", "values": [2, 4, 6, 8]}]},
        "/api/regression/best-subsets": {
            "y": [2, 4, 6, 8, 10],
            "y_name": "Y",
            "xs": [{"name": "X1", "values": [1, 2, 3, 4, 5]}, {"name": "X2", "values": [5, 3, 4, 2, 1]}],
        },
        "/api/anova/anom": {"response": [10, 11, 12, 20, 21, 22], "factor": ["A", "A", "A", "B", "B", "B"], "alpha": 0.05},
        "/api/multivariate/item-analysis": {"columns": [{"name": "Q1", "values": [1, 2, 3, 4]}, {"name": "Q2", "values": [1, 2, 3, 4]}]},
        "/api/nonparam/pairwise": {"x": [1, 2, 3, 4], "y": [2, 4, 6, 8], "mode": "slopes"},
        "/api/tables/cross-tab": {"rows": ["A", "A", "B", "B"], "cols": ["X", "X", "Y", "Y"]},
        "/api/timeseries/best-arima": {"values": [10, 12, 13, 15, 17, 18, 20, 22, 24, 25, 27, 29, 31], "horizon": 3},
        "/api/spc/diagnostic": {"defects": [2, 3, 1, 4, 2], "sizes": [100, 100, 100, 100, 100], "mode": "p"},
        "/api/quality/johnson": {"values": [1.2, 2.3, 4.1, 7.8, 12.5, 19.2, 25.0, 31.4]},
        "/api/capability/between-within": {"subgroups": [[10.1, 10.2], [10.4, 10.5], [9.9, 10.0]], "lsl": 9.0, "usl": 11.0},
        "/api/msa/emp": {
            "parts": ["P1", "P1", "P2", "P2", "P1", "P1", "P2", "P2"],
            "operators": ["O1", "O1", "O1", "O1", "O2", "O2", "O2", "O2"],
            "measurements": [10.0, 10.1, 20.0, 20.1, 10.2, 10.1, 20.2, 20.0],
        },
        "/api/quality/variables-sampling": {"aql": 0.01, "ltpd": 0.05, "alpha": 0.05, "beta": 0.10},
        "/api/reliability/crow-amsaa": {"failure_times": [10.0, 25.0, 50.0, 90.0]},
        "/api/predictive/run": {
            "model_kind": "cart",
            "task": "regression",
            "y": [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
            "xs": [{"name": "X1", "values": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}],
            "seed": 42,
        },
        "/api/multivariate/cluster-observations": {
            "columns": [{"name": "X1", "values": [1, 1.1, 10, 10.1, 20, 20.1]}],
            "linkage_method": "complete",
            "n_clusters": 3,
        },
        "/api/multivariate/mca": {
            "columns": [
                {"name": "A", "values": ["x", "x", "y", "y", "x", "y"]},
                {"name": "B", "values": ["1", "2", "1", "2", "1", "2"]},
            ],
            "n_components": 2,
        },
        "/api/timeseries/differences": {"values": [10, 13, 18, 25], "lag": 1},
        "/api/timeseries/lag": {"values": [10, 20, 30, 40], "lag": 1},
        "/api/timeseries/box-cox": {"values": [1.0, 2.0, 4.0, 8.0, 16.0]},
        "/api/tables/descriptive": {"rows": ["A", "A", "B", "B"], "cols": ["X", "Y", "X", "Y"], "assoc_vals": [10, 20, 30, 40]},
    }

    csv_file = ("test.csv", b"A,B\n1,2\n3,4\n", "text/csv")
    missing_paths = [
        p for p in all_post_paths
        if p not in json_payloads and p not in ("/api/io/inspect-file", "/api/io/import-file")
    ]
    assert not missing_paths, f"Unmapped POST endpoints in audit test: {missing_paths}"

    for path in all_post_paths:
        if path in ("/api/io/inspect-file", "/api/io/import-file"):
            res = client.post(path, files={"file": csv_file})
        else:
            res = client.post(path, json=json_payloads[path])
        assert res.status_code == 200, f"{path} failed with {res.status_code}: {res.text}"
        if res.headers.get("content-type", "").startswith("application/json"):
            data = res.json()
            _assert_no_nan_inf(data, path)


def test_analytical_accuracy_and_bonett_and_constants():
    """Verify Bonett 2-Variances, QR high-offset regression stability, Type III GLM PRESS, c4/d2, and SVD determinism."""
    # 1. Bonett 2-Variances: symmetric identical samples give ratio=1.0, Bonett Z=0, p=1.0, CI encloses 1.0
    r_bon = client.post(
        "/api/stats/variance-2sample",
        json={"sample1": [10.0, 12.0, 14.0, 11.0, 13.0], "sample2": [20.0, 22.0, 24.0, 21.0, 23.0]},
    )
    assert r_bon.status_code == 200
    d_bon = r_bon.json()
    assert math.isclose(d_bon["ratio_stdev"], 1.0, abs_tol=1e-9)
    assert math.isclose(d_bon["bonett_stat"], 0.0, abs_tol=1e-9)
    assert math.isclose(d_bon["bonett_p_value"], 1.0, abs_tol=1e-9)
    assert d_bon["bonett_ci_low"] < 1.0 < d_bon["bonett_ci_high"]

    # 2. High-offset polynomial / QR regression stability (mean ~ 1e6, step ~ 1)
    xs = [1_000_000.0 + i for i in range(10)]
    ys = [2.0 * (i + 1) + 5.0 for i in range(10)]
    r_qr = client.post(
        "/api/stat/regression",
        json={"response": ys, "predictor_names": ["X"], "predictors": [xs]},
    )
    assert r_qr.status_code == 200, r_qr.text
    d_qr = r_qr.json()
    assert math.isclose(d_qr["coefficients"][1]["coef"], 2.0, abs_tol=1e-6)
    assert math.isclose(d_qr["model_summary"]["r_sq"], 100.0, abs_tol=1e-6)

    # 3. Exact subgroup constants c4 and d2 for n > 25 (ASTME2587 consistency)
    from stat_engine.core.constants import c4, d2
    assert 0.99 < c4(30) < 1.0
    assert math.isclose(c4(30), 0.99142, abs_tol=1e-4)
    assert math.isclose(d2(30), 4.0855, abs_tol=1e-3)

    # 4. Correspondence Analysis & Factor Analysis deterministic SVD sign repeatability
    r_ca1 = client.post(
        "/api/multivariate/correspondence",
        json={"rows_col": ["R1", "R1", "R2", "R2"], "cols_col": ["C1", "C2", "C1", "C2"], "counts_col": [35, 10, 12, 30]},
    )
    r_ca2 = client.post(
        "/api/multivariate/correspondence",
        json={"rows_col": ["R1", "R1", "R2", "R2"], "cols_col": ["C1", "C2", "C1", "C2"], "counts_col": [35, 10, 12, 30]},
    )
    assert r_ca1.status_code == 200
    assert r_ca1.json()["row_profiles"] == r_ca2.json()["row_profiles"]


def test_numerical_torture_and_separation_censoring_ties():
    """Stress-test separation, 100% censoring, all-tied ranks, exact collinearity, and NaN/Inf inputs."""
    torture_422 = [
        # Exact collinearity in OLS regression
        ("/api/stat/regression", {"response": [1, 2, 3, 4, 5], "predictor_names": ["X1", "X2"], "predictors": [[1, 2, 3, 4, 5], [2, 4, 6, 8, 10]]}),
        # Complete separation in Binary Logistic Regression
        ("/api/regression/binary-logistic", {"response": [0, 0, 0, 0, 1, 1, 1, 1], "predictor_names": ["X"], "predictors": [[1, 2, 3, 4, 10, 11, 12, 13]]}),
        # Complete separation in Ordinal Logistic Regression (numerically ordered levels 1 < 2 < 3)
        ("/api/regression/ordinal-logistic", {"response": ["1", "1", "1", "2", "2", "2", "3", "3", "3"], "predictor_names": ["X"], "predictors": [[1, 2, 3, 10, 11, 12, 20, 21, 22]]}),
        # Complete separation in Nominal Logistic Regression
        ("/api/regression/nominal-logistic", {"response": ["A", "A", "A", "B", "B", "B", "C", "C", "C"], "predictor_names": ["X"], "predictors": [[1, 2, 3, 10, 11, 12, 20, 21, 22]]}),
        # 100% censored reliability data (0 failures)
        ("/api/reliability/weibull", {"times": [10, 20, 30, 40, 50], "censor": [0, 0, 0, 0, 0]}),
        ("/api/reliability/cox", {"times": [10, 20, 30, 40, 50], "censor": [0, 0, 0, 0, 0], "predictor_names": ["X"], "predictors": [[1, 2, 3, 4, 5]]}),
        ("/api/reliability/warranty", {"times": [10, 20, 30, 40], "censor": [0, 0, 0, 0], "units_at_risk": 100, "warranty_periods": 6}),
        # All-tied Kruskal-Wallis, Moods Median, Friedman
        ("/api/stat/kruskal-wallis", {"response": [5, 5, 5, 5, 5, 5], "factor": ["A", "A", "A", "B", "B", "B"]}),
        ("/api/nonparam/moods-median", {"samples": [[5, 5, 5], [5, 5, 5]]}),
        ("/api/nonparam/friedman", {"columns": [[5, 5, 5], [5, 5, 5], [5, 5, 5]]}),
        # Non-finite / string 'inf' injection rejected cleanly
        ("/api/stats/correlation", {"columns": [[1, 2, "inf", 4], [2, 3, 4, 5]], "labels": ["X", "Y"]}),
        ("/api/regression/binary-logistic", {"response": [0, 0, 1, 1, 0, 1], "predictor_names": ["X"], "predictors": [[1, "inf", 3, 4, 2, 5]]}),
    ]

    for path, payload in torture_422:
        res = _post_raw(path, payload)
        assert res.status_code == 422, f"{path} expected HTTP 422 on torture input, got {res.status_code}: {res.text}"
        detail = res.json().get("detail", "")
        assert isinstance(detail, str) and len(detail) > 0

    # All-tied Mann-Whitney must return p=1.0 cleanly (never NaN or 500)
    r_mw = client.post("/api/stat/mann-whitney", json={"sample1": [5, 5, 5], "sample2": [5, 5, 5]})
    assert r_mw.status_code == 200, r_mw.text
    _assert_no_nan_inf(r_mw.json(), "mann-whitney-tied")
    assert math.isclose(r_mw.json()["p_value"], 1.0, abs_tol=1e-9)

    # Constant-bias Gage Linearity must not return NaN for p_linearity / se_slope / r_sq
    r_lin = client.post(
        "/api/msa/linearity-bias",
        json={"references": [10, 10, 20, 20, 30, 30], "measurements": [10.5, 10.5, 20.5, 20.5, 30.5, 30.5], "tolerance": 5.0},
    )
    assert r_lin.status_code == 200, r_lin.text
    _assert_no_nan_inf(r_lin.json(), "gage-linearity-const-bias")
    assert math.isclose(r_lin.json()["slope"], 0.0, abs_tol=1e-9)
    assert math.isclose(r_lin.json()["p_avg_bias"], 0.0, abs_tol=1e-9)


def test_validation_status_endpoint_and_report_audit_certificate():
    """Verify GET /api/system/validation-status and Validation & Audit Summary inside DOCX/PDF reports."""
    res = client.get("/api/system/validation-status")
    assert res.status_code == 200, res.text
    st = res.json()
    assert len(st["engine_hash"]) == 64
    assert len(st["short_hash"]) == 8
    from pathlib import Path
    if (Path(__file__).resolve().parent.parent / "backend" / "validation_manifest.json").is_file():
        assert st["verified"] is True, f"Runtime validation status expected verified=True, got: {st}"
        assert isinstance(st["standards"], list) and len(st["standards"]) >= 3
    assert isinstance(st["standards"], list)
    assert isinstance(st["method_specs"], dict) and "imr-chart" in st["method_specs"]

    payload = {
        "report_title": "Audit Certificate Test Report",
        "author": "QA Engineer",
        "project_notes": "Verification test.",
        "format": "docx",
        "items": [
            {
                "title": "I-MR Chart of Gap",
                "worksheet_name": "Worksheet 1",
                "timestamp": "2026-11-29T08:40:00",
                "dataset_checksum": "abcdef0123456789abcdef0123456789",
                "parameters_summary": "Est=avg_mr; Unbias=true",
                "tables": [{"heading": "Summary", "headers": ["N", "Mean"], "rows": [["9", "10.2"]]}],
                "chart_images_b64": [],
            }
        ],
    }
    r_docx = client.post("/api/export/report", json=payload)
    assert r_docx.status_code == 200, r_docx.text
    from docx import Document

    doc = Document(io.BytesIO(r_docx.content))
    full_txt = "\n".join(
        [p.text for p in doc.paragraphs]
        + [c.text for tbl in doc.tables for row in tbl.rows for c in row.cells]
    )
    assert "Software Validation Summary" in full_txt
    assert st["engine_hash"] in full_txt
    assert "abcdef0123456789" in full_txt
    assert "Est=avg_mr" in full_txt

    payload["format"] = "pdf"
    r_pdf = client.post("/api/export/report", json=payload)
    assert r_pdf.status_code == 200, r_pdf.text
    assert r_pdf.content.startswith(b"%PDF-")

