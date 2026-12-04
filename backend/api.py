"""FastAPI server exposing verified stat_engine calculations and file I/O."""

from __future__ import annotations

from contextlib import asynccontextmanager
import hmac
import importlib
import io
import json
import math
import os
import sys
import threading
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.gzip import GZipMiddleware

from stat_engine.core.validation import ValidationError, is_missing

DistName = Literal[
    "normal",
    "weibull",
    "lognormal",
    "gamma",
    "exponential",
    "logistic",
    "loglogistic",
    "boxcox",
]

_LAZY_IMPORTS: dict[str, tuple[str, str]] = {
    "export_report_docx": ("backend.export", "export_report_docx"),
    "export_report_pdf": ("backend.export", "export_report_pdf"),
    "export_report_xlsx": ("backend.export", "export_report_xlsx"),
    "export_worksheet_csv": ("backend.export", "export_worksheet_csv"),
    "export_worksheet_xlsx": ("backend.export", "export_worksheet_xlsx"),
    "compute_contour_grid": ("backend.graph_suite", "compute_contour_grid"),
    "compute_correlogram": ("backend.graph_suite", "compute_correlogram"),
    "compute_multi_probability_plot": ("backend.graph_suite", "compute_multi_probability_plot"),
    "compute_probability_distribution_plot": ("backend.graph_suite", "compute_probability_distribution_plot"),
    "compute_stem_and_leaf": ("backend.graph_suite", "compute_stem_and_leaf"),
    "import_uploaded_file": ("backend.importer", "import_uploaded_file"),
    "inspect_uploaded_file": ("backend.importer", "inspect_uploaded_file"),
    "multi_level_sort_columns": ("backend.importer", "multi_level_sort_columns"),
    "recode_values": ("backend.importer", "recode_values"),
    "recode_values_with_meta": ("backend.importer", "recode_values_with_meta"),
    "split_worksheet_by_group": ("backend.importer", "split_worksheet_by_group"),
    "subset_worksheet_rows": ("backend.importer", "subset_worksheet_rows"),
    "compute_capability_nonnormal": ("stat_engine.capability.nonnormal", "compute_capability_nonnormal"),
    "identify_distributions": ("stat_engine.capability.nonnormal", "identify_distributions"),
    "compute_capability_normal": ("stat_engine.capability.normal", "compute_capability_normal"),
    "compute_capability_sixpack_normal": ("stat_engine.capability.normal", "compute_capability_sixpack_normal"),
    "evaluate_column_expression": ("stat_engine.data_calc.operations", "evaluate_column_expression"),
    "evaluate_column_expression_with_type": ("stat_engine.data_calc.operations", "evaluate_column_expression_with_type"),
    "generate_patterned_data": ("stat_engine.data_calc.operations", "generate_patterned_data"),
    "generate_random_data": ("stat_engine.data_calc.operations", "generate_random_data"),
    "activate_rng_session": ("stat_engine.data_calc.rng_state", "activate_rng_session"),
    "get_rng_status": ("stat_engine.data_calc.rng_state", "get_rng_status"),
    "reset_rng_session": ("stat_engine.data_calc.rng_state", "reset_rng_session"),
    "set_rng_base": ("stat_engine.data_calc.rng_state", "set_rng_base"),
    "sort_worksheet_columns": ("stat_engine.data_calc.operations", "sort_worksheet_columns"),
    "stack_columns": ("stat_engine.data_calc.operations", "stack_columns"),
    "unstack_column": ("stat_engine.data_calc.operations", "unstack_column"),
    "compute_descriptive_by_group": ("stat_engine.descriptive.stats", "compute_descriptive_by_group"),
    "compute_descriptive_plots": ("stat_engine.descriptive.stats", "compute_descriptive_plots"),
    "compute_graphical_summary": ("stat_engine.descriptive.stats", "compute_graphical_summary"),
    "compute_normal_probability_plot": ("stat_engine.descriptive.stats", "compute_normal_probability_plot"),
    "compute_pareto": ("stat_engine.descriptive.stats", "compute_pareto"),
    "analyze_doe_design": ("stat_engine.doe.designs", "analyze_doe_design"),
    "create_factorial_design": ("stat_engine.doe.designs", "create_factorial_design"),
    "create_rsm_design": ("stat_engine.doe.designs", "create_rsm_design"),
    "analyze_mixture_design": ("stat_engine.doe.advanced_doe", "analyze_mixture_design"),
    "create_mixture_design": ("stat_engine.doe.advanced_doe", "create_mixture_design"),
    "create_optimal_doe": ("stat_engine.doe.advanced_doe", "create_optimal_doe"),
    "chi_square_association": ("stat_engine.hypothesis.nonparametric", "chi_square_association"),
    "chi_square_table": ("stat_engine.hypothesis.nonparametric", "chi_square_table"),
    "kruskal_wallis_test": ("stat_engine.hypothesis.nonparametric", "kruskal_wallis_test"),
    "mann_whitney_test": ("stat_engine.hypothesis.nonparametric", "mann_whitney_test"),
    "one_proportion_test": ("stat_engine.hypothesis.nonparametric", "one_proportion_test"),
    "two_proportion_test": ("stat_engine.hypothesis.nonparametric", "two_proportion_test"),
    "wilcoxon_signed_rank": ("stat_engine.hypothesis.nonparametric", "wilcoxon_signed_rank"),
    "one_sample_t": ("stat_engine.hypothesis.tests", "one_sample_t"),
    "one_sample_t_summary": ("stat_engine.hypothesis.tests", "one_sample_t_summary"),
    "one_way_anova": ("stat_engine.hypothesis.tests", "one_way_anova"),
    "paired_t": ("stat_engine.hypothesis.tests", "paired_t"),
    "two_sample_t": ("stat_engine.hypothesis.tests", "two_sample_t"),
    "two_sample_t_summary": ("stat_engine.hypothesis.tests", "two_sample_t_summary"),
    "gage_rr_crossed_anova": ("stat_engine.msa.gage_rr", "gage_rr_crossed_anova"),
    "fit_linear_regression": ("stat_engine.regression.linear", "fit_linear_regression"),
    "predict_linear_regression": ("stat_engine.regression.linear", "predict_linear_regression"),
    "compute_attribute_chart": ("stat_engine.spc.attribute_and_tw", "compute_attribute_chart"),
    "compute_cusum_chart": ("stat_engine.spc.attribute_and_tw", "compute_cusum_chart"),
    "compute_ewma_chart": ("stat_engine.spc.attribute_and_tw", "compute_ewma_chart"),
    "compute_imr_chart": ("stat_engine.spc.charts", "compute_imr_chart"),
    "compute_subgroup_chart": ("stat_engine.spc.charts", "compute_subgroup_chart"),
    "correlation_analysis": ("stat_engine.basic_extra.tests", "correlation_analysis"),
    "grubbs_outlier_test": ("stat_engine.basic_extra.tests", "grubbs_outlier_test"),
    "one_sample_z": ("stat_engine.basic_extra.tests", "one_sample_z"),
    "poisson_goodness_of_fit": ("stat_engine.basic_extra.tests", "poisson_goodness_of_fit"),
    "poisson_rate_1sample": ("stat_engine.basic_extra.tests", "poisson_rate_1sample"),
    "poisson_rate_2sample": ("stat_engine.basic_extra.tests", "poisson_rate_2sample"),
    "variance_test_1sample": ("stat_engine.basic_extra.tests", "variance_test_1sample"),
    "variance_test_2sample": ("stat_engine.basic_extra.tests", "variance_test_2sample"),
    "binary_logistic_regression": ("stat_engine.regression.advanced", "binary_logistic_regression"),
    "equal_variances_test": ("stat_engine.regression.advanced", "equal_variances_test"),
    "fitted_line_plot": ("stat_engine.regression.advanced", "fitted_line_plot"),
    "poisson_regression": ("stat_engine.regression.advanced", "poisson_regression"),
    "two_way_anova": ("stat_engine.regression.advanced", "two_way_anova"),
    "acceptance_sampling_attributes": ("stat_engine.quality.advanced_quality", "acceptance_sampling_attributes"),
    "laney_attribute_chart": ("stat_engine.quality.advanced_quality", "laney_attribute_chart"),
    "rare_event_chart": ("stat_engine.quality.advanced_quality", "rare_event_chart"),
    "run_chart": ("stat_engine.quality.advanced_quality", "run_chart"),
    "tolerance_interval": ("stat_engine.quality.advanced_quality", "tolerance_interval"),
    "attribute_agreement_analysis": ("stat_engine.msa.advanced_msa", "attribute_agreement_analysis"),
    "gage_linearity_bias": ("stat_engine.msa.advanced_msa", "gage_linearity_bias"),
    "gage_rr_nested_anova": ("stat_engine.msa.advanced_msa", "gage_rr_nested_anova"),
    "type1_gage_study": ("stat_engine.msa.advanced_msa", "type1_gage_study"),
    "chi_square_gof": ("stat_engine.nonparametrics_equiv_tables.extra", "chi_square_gof"),
    "equivalence_tost_1sample": ("stat_engine.nonparametrics_equiv_tables.extra", "equivalence_tost_1sample"),
    "equivalence_tost_2sample": ("stat_engine.nonparametrics_equiv_tables.extra", "equivalence_tost_2sample"),
    "equivalence_tost_paired": ("stat_engine.nonparametrics_equiv_tables.extra", "equivalence_tost_paired"),
    "friedman_test": ("stat_engine.nonparametrics_equiv_tables.extra", "friedman_test"),
    "moods_median_test": ("stat_engine.nonparametrics_equiv_tables.extra", "moods_median_test"),
    "runs_test": ("stat_engine.nonparametrics_equiv_tables.extra", "runs_test"),
    "sign_test_1sample": ("stat_engine.nonparametrics_equiv_tables.extra", "sign_test_1sample"),
    "tally_variable": ("stat_engine.nonparametrics_equiv_tables.extra", "tally_variable"),
    "acf_pacf": ("stat_engine.timeseries_mv_rel_power.modules", "acf_pacf"),
    "adf_stationarity_test": ("stat_engine.timeseries_mv_rel_power.modules", "adf_stationarity_test"),
    "analyze_taguchi_snr": ("stat_engine.timeseries_mv_rel_power.modules", "analyze_taguchi_snr"),
    "arima_sarima": ("stat_engine.timeseries_mv_rel_power.modules", "arima_sarima"),
    "create_taguchi_design": ("stat_engine.timeseries_mv_rel_power.modules", "create_taguchi_design"),
    "cross_correlation_ccf": ("stat_engine.timeseries_mv_rel_power.modules", "cross_correlation_ccf"),
    "double_exp_smoothing": ("stat_engine.timeseries_mv_rel_power.modules", "double_exp_smoothing"),
    "kmeans_cluster": ("stat_engine.timeseries_mv_rel_power.modules", "kmeans_cluster"),
    "moving_average": ("stat_engine.timeseries_mv_rel_power.modules", "moving_average"),
    "pca_analysis": ("stat_engine.timeseries_mv_rel_power.modules", "pca_analysis"),
    "power_sample_size": ("stat_engine.timeseries_mv_rel_power.modules", "power_sample_size"),
    "sample_size_estimation": ("stat_engine.timeseries_mv_rel_power.modules", "sample_size_estimation"),
    "seasonal_decomposition": ("stat_engine.timeseries_mv_rel_power.modules", "seasonal_decomposition"),
    "single_exp_smoothing": ("stat_engine.timeseries_mv_rel_power.modules", "single_exp_smoothing"),
    "trend_analysis": ("stat_engine.timeseries_mv_rel_power.modules", "trend_analysis"),
    "weibull_life_analysis": ("stat_engine.timeseries_mv_rel_power.modules", "weibull_life_analysis"),
    "winters_smoothing": ("stat_engine.timeseries_mv_rel_power.modules", "winters_smoothing"),
    "glm_anova": ("stat_engine.advanced_models.models", "glm_anova"),
    "manova_analysis": ("stat_engine.advanced_models.models", "manova_analysis"),
    "nested_anova": ("stat_engine.advanced_models.models", "nested_anova"),
    "nominal_logistic_regression": ("stat_engine.advanced_models.models", "nominal_logistic_regression"),
    "ordinal_logistic_regression": ("stat_engine.advanced_models.models", "ordinal_logistic_regression"),
    "orthogonal_regression": ("stat_engine.advanced_models.models", "orthogonal_regression"),
    "pls_regression": ("stat_engine.advanced_models.models", "pls_regression"),
    "correspondence_analysis": ("stat_engine.multivariate_qc.modules", "correspondence_analysis"),
    "discriminant_analysis": ("stat_engine.multivariate_qc.modules", "discriminant_analysis"),
    "equivalence_tost_2x2_crossover": ("stat_engine.multivariate_qc.modules", "equivalence_tost_2x2_crossover"),
    "factor_analysis": ("stat_engine.multivariate_qc.modules", "factor_analysis"),
    "hotelling_t2_chart": ("stat_engine.multivariate_qc.modules", "hotelling_t2_chart"),
    "variable_clustering": ("stat_engine.multivariate_qc.modules", "variable_clustering"),
    "accelerated_life_testing": ("stat_engine.reliability.models", "accelerated_life_testing"),
    "cox_ph_regression": ("stat_engine.reliability.models", "cox_ph_regression"),
    "probit_analysis": ("stat_engine.reliability.models", "probit_analysis"),
    "regression_life_data": ("stat_engine.reliability.models", "regression_life_data"),
    "warranty_analysis": ("stat_engine.reliability.models", "warranty_analysis"),
    "compute_column_statistics": ("stat_engine.data_calc.calc_suite", "compute_column_statistics"),
    "compute_row_statistics": ("stat_engine.data_calc.calc_suite", "compute_row_statistics"),
    "standardize_columns": ("stat_engine.data_calc.calc_suite", "standardize_columns"),
    "generate_patterned_arbitrary": ("stat_engine.data_calc.calc_suite", "generate_patterned_arbitrary"),
    "generate_patterned_text": ("stat_engine.data_calc.calc_suite", "generate_patterned_text"),
    "generate_patterned_dates_simple": ("stat_engine.data_calc.calc_suite", "generate_patterned_dates_simple"),
    "generate_patterned_dates_arbitrary": ("stat_engine.data_calc.calc_suite", "generate_patterned_dates_arbitrary"),
    "make_mesh_data": ("stat_engine.data_calc.calc_suite", "make_mesh_data"),
    "make_indicator_variables": ("stat_engine.data_calc.calc_suite", "make_indicator_variables"),
    "sample_from_columns": ("stat_engine.data_calc.random_gen", "sample_from_columns"),
    "generate_random_distribution": ("stat_engine.data_calc.random_gen", "generate_random_distribution"),
    "bootstrap_1sample": ("stat_engine.data_calc.resampling", "bootstrap_1sample"),
    "bootstrap_2sample_means": ("stat_engine.data_calc.resampling", "bootstrap_2sample_means"),
    "randomization_test_1mean": ("stat_engine.data_calc.resampling", "randomization_test_1mean"),
    "randomization_test_1prop": ("stat_engine.data_calc.resampling", "randomization_test_1prop"),
    "randomization_test_2means": ("stat_engine.data_calc.resampling", "randomization_test_2means"),
    "evaluate_probability_distribution": ("stat_engine.data_calc.prob_calc", "evaluate_probability_distribution"),
    "matrix_transpose": ("stat_engine.data_calc.matrices", "matrix_transpose"),
    "matrix_invert": ("stat_engine.data_calc.matrices", "matrix_invert"),
    "matrix_define_constant": ("stat_engine.data_calc.matrices", "matrix_define_constant"),
    "matrix_diagonal": ("stat_engine.data_calc.matrices", "matrix_diagonal"),
    "matrix_eigen": ("stat_engine.data_calc.matrices", "matrix_eigen"),
    "matrix_arithmetic": ("stat_engine.data_calc.matrices", "matrix_arithmetic"),
    "parse_text_grid_to_matrix": ("stat_engine.data_calc.matrices", "parse_text_grid_to_matrix"),
}


class _LazyFn:
    __slots__ = ("_mod", "_attr", "_name")

    def __init__(self, mod: str, attr: str, name: str) -> None:
        self._mod = mod
        self._attr = attr
        self._name = name

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        fn = getattr(importlib.import_module(self._mod), self._attr)
        globals()[self._name] = fn
        return fn(*args, **kwargs)


for _sym, (_mod_path, _attr_name) in _LAZY_IMPORTS.items():
    globals()[_sym] = _LazyFn(_mod_path, _attr_name, _sym)

def _sanitize_json_value(obj: Any) -> Any:
    """Recursively replace non-finite floats (NaN, +/-Inf) with None so JSON serialization never crashes."""
    t = type(obj)
    if t is int or t is str or t is bool or obj is None:
        return obj
    if t is float:
        return obj if math.isfinite(obj) else None
    if t is dict:
        return {k: _sanitize_json_value(v) for k, v in obj.items()}
    if t is list or t is tuple:
        return [_sanitize_json_value(v) for v in obj]
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {k: _sanitize_json_value(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_json_value(v) for v in obj]
    # Handle NumPy scalar types gracefully without eagerly importing numpy at module startup
    if t.__module__ == "numpy":
        if hasattr(obj, "tolist"):
            return _sanitize_json_value(obj.tolist())
        try:
            fv = float(obj)
            return fv if math.isfinite(fv) else None
        except (TypeError, ValueError):
            return str(obj)
    return obj


def _warm_scientific_modules() -> None:
    """Pre-import heavy statistical modules in a background thread after server startup."""
    for mod_name in (
        "numpy",
        "scipy.stats",
        "pandas",
        "stat_engine.descriptive.stats",
        "stat_engine.capability.normal",
        "stat_engine.spc.charts",
        "stat_engine.hypothesis.tests",
    ):
        try:
            importlib.import_module(mod_name)
        except Exception:
            pass


@asynccontextmanager
async def _app_lifespan(_fastapi_app: FastAPI):
    if os.environ.get("SIXSIGMA_SKIP_WARMUP") != "1" and os.environ.get("PYTEST_CURRENT_TEST") is None:
        threading.Thread(target=_warm_scientific_modules, daemon=True).start()
    yield


class FiniteJSONResponse(JSONResponse):
    def render(self, content: Any) -> bytes:
        clean = _sanitize_json_value(content)
        return json.dumps(
            clean,
            ensure_ascii=False,
            allow_nan=False,
            separators=(",", ":"),
        ).encode("utf-8")


app = FastAPI(
    title="Six Sigma Desktop Statistical Engine",
    version="0.1.0",
    default_response_class=FiniteJSONResponse,
    lifespan=_app_lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=500)

# The UI is served from the same origin as the API, so no CORS headers are sent: other web
# pages open in a browser cannot read API responses. In the desktop app every launch also
# gets a random token (SIXSIGMA_API_TOKEN) that the UI sends with each request, and the Host
# header must be the loopback address (blocks DNS-rebinding). Hosted/dev servers run without
# the token and are unaffected.
_API_TOKEN = os.environ.get("SIXSIGMA_API_TOKEN") or os.environ.get("QUALILAB_API_TOKEN") or None


@app.middleware("http")
async def _local_access_guard(request: Request, call_next: Any) -> Any:
    path = request.url.path
    if _API_TOKEN and path.startswith("/api/") and path != "/api/health":
        host = (request.headers.get("host") or "").rsplit(":", 1)[0].strip("[]").lower()
        token = request.headers.get("x-sixsigma-token") or request.headers.get("x-qualilab-token") or ""
        if host not in ("127.0.0.1", "localhost") or not hmac.compare_digest(token, _API_TOKEN):
            return JSONResponse(status_code=403, content={"detail": "Forbidden: requests must come from the Six Sigma window."})
    # X-SixSigma-Session / X-Qualilab-Session are unauthenticated client-supplied RNG stream
    # partition keys only — never authentication, authorization, or user-data access tokens.
    session_hdr = request.headers.get("x-sixsigma-session") or request.headers.get("x-qualilab-session")
    rng_token = activate_rng_session(session_hdr)
    try:
        return await call_next(request)
    finally:
        reset_rng_session(rng_token)


@app.exception_handler(ValidationError)
async def validation_exception_handler(_request: Any, exc: ValidationError) -> JSONResponse:
    return FiniteJSONResponse(status_code=422, content={"detail": str(exc)})


class DescriptiveRequest(BaseModel):
    variable_name: str
    values: list[Any]
    group_name: str | None = None
    groups: list[Any] | None = None
    columns: list[list[Any]] | None = None
    labels: list[str] | None = None
    include_plots: bool = False


class GraphicalSummaryRequest(BaseModel):
    variable_name: str
    values: list[Any]
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    group_values: list[Any] | None = None
    group_name: str | None = None


class ProbPlotRequest(BaseModel):
    variable_name: str
    values: list[Any]
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    normality_test: Literal["ad", "sw", "rj", "ks", "lilliefors", "dagostino", "comprehensive"] = "ad"


class ParetoRequest(BaseModel):
    defects: list[Any]
    counts: list[Any] | None = None
    combine_after_pct: float | None = None
    variable_name: str = "Category"
    by_values: list[Any] | None = None
    by_name: str | None = None
    by_layout: Literal[
        "combined_same_order",
        "separate_same_order",
        "separate_independent_order",
    ] = "combined_same_order"


class OneSampleTRequest(BaseModel):
    variable_name: str = "Sample"
    values: list[Any] = Field(default_factory=list)
    hypothesized_mean: float = 0.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    summarized: bool = False
    summary_n: int | None = None
    summary_mean: float | None = None
    summary_stdev: float | None = None
    include_plots: bool = False


class TwoSampleTRequest(BaseModel):
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    sample1: list[Any] = Field(default_factory=list)
    sample2: list[Any] = Field(default_factory=list)
    hypothesized_diff: float = 0.0
    assume_equal_var: bool = False
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    summarized: bool = False
    stacked: bool = False
    summary_n1: int | None = None
    summary_mean1: float | None = None
    summary_stdev1: float | None = None
    summary_n2: int | None = None
    summary_mean2: float | None = None
    summary_stdev2: float | None = None
    include_plots: bool = False


class PairedTRequest(BaseModel):
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    sample1: list[Any]
    sample2: list[Any]
    hypothesized_diff: float = 0.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    include_plots: bool = False


class OneWayAnovaRequest(BaseModel):
    response_name: str = "Response"
    factor_name: str = "Factor"
    response: list[Any] = Field(default_factory=list)
    factor: list[Any] = Field(default_factory=list)
    sample_columns: list[list[Any]] | None = None
    sample_names: list[str] | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    assume_equal_var: bool = True
    comparisons: list[str] | None = None
    control_level: str | None = None
    ci_type: Literal["two-sided", "lower", "upper"] = "two-sided"
    include_plots: bool = False


class RegressionRequest(BaseModel):
    response_name: str = "Y"
    predictor_names: list[str] = Field(default_factory=list)
    response: list[Any]
    predictors: list[list[Any]] = Field(default_factory=list)
    categorical_names: list[str] | None = None
    categorical_predictors: list[list[Any]] | None = None
    reference_levels: dict[str, str] | None = None
    include_interactions: bool = False
    include_squares: bool = False
    enforce_hierarchy: bool = True
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none"
    alpha_enter: float = 0.15
    alpha_remove: float = 0.15
    stepwise_criterion: Literal["pvalue", "aicc", "bic"] = "pvalue"
    weights: list[Any] | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    fit_intercept: bool = True
    boxcox_mode: Literal["none", "optimal", "lambda_0", "lambda_0.5", "custom"] = "none"
    boxcox_lambda: float | None = None


class RegressionPredictRequest(BaseModel):
    response_name: str = "Y"
    predictor_names: list[str] | None = None
    response: list[Any] | None = None
    predictors: list[list[Any]] = Field(default_factory=list)
    categorical_names: list[str] | None = None
    categorical_predictors: list[list[Any]] | None = None
    reference_levels: dict[str, str] | None = None
    include_interactions: bool = False
    include_squares: bool = False
    enforce_hierarchy: bool = True
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none"
    alpha_enter: float = 0.15
    alpha_remove: float = 0.15
    stepwise_criterion: Literal["pvalue", "aicc", "bic"] = "pvalue"
    weights: list[Any] | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    fit_intercept: bool = True
    boxcox_mode: Literal["none", "optimal", "lambda_0", "lambda_0.5", "custom"] = "none"
    boxcox_lambda: float | None = None
    fitted_spec: dict[str, Any] | None = None
    new_continuous: list[list[Any]] = Field(default_factory=list)
    new_categorical: list[list[Any]] | None = None


class IMRRequest(BaseModel):
    variable_name: str
    values: list[Any]
    mr_length: int = Field(default=2, ge=2)
    enabled_tests: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7, 8])
    estimate_method: Literal["avg_mr", "med_mr", "mssd"] = "avg_mr"
    use_unbiasing: bool = True
    historical_mean: float | None = None
    historical_sigma: float | None = None
    omit_points: list[int] | None = None
    nelson_k: dict[int, float] | None = None
    stage_col: list[Any] | None = None
    transform: Literal["none", "boxcox"] = "none"
    boxcox_mode: Literal["optimal", "lambda_0", "lambda_0.5", "custom"] = "optimal"
    boxcox_lambda: float | None = None


class SubgroupChartRequest(BaseModel):
    variable_name: str
    values: list[Any] = Field(default_factory=list)
    chart_kind: Literal["Xbar-R", "Xbar-S"] = "Xbar-R"
    subgroup_size: int | None = None
    subgroup_col: list[Any] | None = None
    subgroup_rows: list[list[Any]] | None = None
    enabled_tests: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7, 8])
    estimate_method: Literal["default", "rbar", "sbar", "pooled"] = "default"
    use_unbiasing: bool = True
    historical_mean: float | None = None
    historical_sigma: float | None = None
    omit_points: list[int] | None = None
    nelson_k: dict[int, float] | None = None
    stage_col: list[Any] | None = None
    transform: Literal["none", "boxcox"] = "none"
    boxcox_mode: Literal["optimal", "lambda_0", "lambda_0.5", "custom"] = "optimal"
    boxcox_lambda: float | None = None


class CapabilityRequest(BaseModel):
    variable_name: str
    values: list[Any] = Field(default_factory=list)
    lsl: float | None = None
    usl: float | None = None
    target: float | None = None
    subgroup_size: int = Field(default=1, ge=1)
    subgroup_col: list[Any] | None = None
    subgroup_rows: list[list[Any]] | None = None
    transform: Literal["none", "boxcox", "johnson"] = "none"
    boxcox_mode: Literal["optimal", "lambda_0", "lambda_0.5", "custom"] = "optimal"
    boxcox_lambda: float | None = None
    estimate_method: Literal["default", "rbar", "sbar", "pooled", "avg_mr", "med_mr", "mssd"] = "default"
    use_unbiasing: bool = True
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    ci_type: Literal["two-sided", "lower", "upper"] = "two-sided"
    historical_mean: float | None = None
    historical_stdev: float | None = None
    benchmark_display: Literal["ppm", "percent", "z_bench"] = "ppm"
    enabled_tests: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7, 8])
    unbias_overall: bool = False


class GageRRRequest(BaseModel):
    measurement_label: str = "Measurement"
    part_label: str = "Part"
    operator_label: str = "Operator"
    measurements: list[Any]
    parts: list[Any]
    operators: list[Any]
    alpha_remove_interaction: float = 0.05
    study_var_multiplier: float = 6.0
    tolerance: float | None = None


class AttributeChartRequest(BaseModel):
    variable_name: str
    counts: list[Any]
    chart_kind: Literal["P", "NP", "C", "U"]
    sample_size: int | None = None
    sample_sizes_col: list[Any] | None = None
    enabled_tests: list[int] = Field(default_factory=lambda: [1, 2, 3, 4])
    historical_param: float | None = None
    nelson_k: dict[int, float] | None = None


class EwmaRequest(BaseModel):
    variable_name: str
    values: list[Any]
    weight: float = 0.2
    sigma_multiplier: float = 3.0
    target: float | None = None
    known_sigma: float | None = None
    estimate_method: Literal["avg_mr", "med_mr", "stdev"] = "avg_mr"


class CusumRequest(BaseModel):
    variable_name: str
    values: list[Any]
    k_sigma: float = 0.5
    h_sigma: float = 5.0
    target: float | None = None
    known_sigma: float | None = None
    estimate_method: Literal["avg_mr", "med_mr", "stdev"] = "avg_mr"
    two_sided: bool = True


class DistIdRequest(BaseModel):
    variable_name: str
    values: list[Any]


class NonnormalCapabilityRequest(BaseModel):
    variable_name: str
    values: list[Any]
    distribution: DistName = "weibull"
    lsl: float | None = None
    usl: float | None = None
    target: float | None = None
    boxcox_lambda: float | None = None
    benchmark_display: Literal["ppm", "percent", "z_bench"] = "ppm"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


class MannWhitneyRequest(BaseModel):
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    sample1: list[Any]
    sample2: list[Any]
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    stacked: bool = False
    include_plots: bool = False


class KruskalWallisRequest(BaseModel):
    response_name: str = "Response"
    factor_name: str = "Factor"
    response: list[Any] = Field(default_factory=list)
    factor: list[Any] = Field(default_factory=list)
    sample_columns: list[list[Any]] | None = None
    sample_names: list[str] | None = None
    alpha: float = 0.05


class WilcoxonRequest(BaseModel):
    variable_name: str
    values: list[Any]
    hypothesized_median: float = 0.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    include_plots: bool = False


class ChiSquareRequest(BaseModel):
    rows_label: str = "Rows"
    cols_label: str = "Columns"
    rows_col: list[Any] = Field(default_factory=list)
    cols_col: list[Any] = Field(default_factory=list)
    summary_columns: list[list[Any]] | None = None
    summary_col_names: list[str] | None = None
    row_label_col: list[Any] | None = None


class OnePropRequest(BaseModel):
    events: int
    trials: int
    hypothesized_p: float = 0.5
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    method: Literal["exact", "normal"] = "exact"


class TwoPropRequest(BaseModel):
    events1: int
    trials1: int
    events2: int
    trials2: int
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    use_pooled: bool = True


class StackRequest(BaseModel):
    columns: list[list[Any]]
    column_labels: list[str]


class UnstackRequest(BaseModel):
    values: list[Any]
    subscripts: list[Any]


class SortRequest(BaseModel):
    columns: list[list[Any]]
    by_col_index: int
    descending: bool = False


class PatternedRequest(BaseModel):
    start: float
    end: float
    step: float = 1.0
    repeat_each: int = 1
    repeat_sequence: int = 1


class RandomDataRequest(BaseModel):
    n: int
    distribution: Literal["normal", "uniform", "weibull", "exponential", "binomial", "poisson"]
    param1: float
    param2: float = 1.0
    seed: int | None = None


class CalcExprRequest(BaseModel):
    expression: str
    columns: dict[str, list[Any]]


class ColumnStatsRequest(BaseModel):
    values: list[Any]
    stat: Literal[
        "sum", "mean", "stdev", "variance", "median", "minimum", "maximum", "range", "n", "n_missing", "ssq"
    ] = "mean"
    variable_name: str = "C1"


class RowStatsRequest(BaseModel):
    columns: list[list[Any]]
    stat: Literal[
        "sum", "mean", "stdev", "variance", "median", "minimum", "maximum", "range", "n", "n_missing", "ssq"
    ] = "mean"


class StandardizeRequest(BaseModel):
    columns: list[list[Any]]
    column_names: list[str] | None = None
    method: Literal["zscore", "subtract_mean", "divide_sd", "specify", "range_0_1", "range_pm1"] = "zscore"
    subtract_val: float = 0.0
    divide_val: float = 1.0


class PatternedArbitraryNumRequest(BaseModel):
    values: list[float]
    repeat_each: int = 1
    repeat_sequence: int = 1


class PatternedTextRequest(BaseModel):
    values: list[str]
    repeat_each: int = 1
    repeat_sequence: int = 1


class PatternedDateSimpleRequest(BaseModel):
    start_iso: str
    end_iso: str
    step: int = 1
    unit: Literal["days", "weeks", "months", "hours"] = "days"
    repeat_each: int = 1
    repeat_sequence: int = 1


class PatternedDateArbitraryRequest(BaseModel):
    dates_iso: list[str]
    repeat_each: int = 1
    repeat_sequence: int = 1


class MeshDataRequest(BaseModel):
    x_low: float
    x_high: float
    nx: int = 10
    y_low: float
    y_high: float
    ny: int = 10


class IndicatorVarRequest(BaseModel):
    values: list[Any]
    column_name: str = "Factor"


class SampleColumnsRequest(BaseModel):
    columns: list[list[Any]]
    n: int = 30
    replace: bool = False
    seed: int | None = None


class RandomDistRequest(BaseModel):
    n: int = 30
    distribution: str = "normal"
    params: dict[str, Any] = Field(default_factory=dict)
    seed: int | None = None


class Boot1SampleRequest(BaseModel):
    values: list[Any]
    stat: Literal["mean", "median", "stdev", "variance", "iqr", "sum"] = "mean"
    n_boot: int = 1000
    confidence: float = 0.95
    seed: int | None = None
    variable_name: str = "Sample"


class Boot2SampleRequest(BaseModel):
    values1: list[Any]
    values2: list[Any]
    n_boot: int = 1000
    confidence: float = 0.95
    seed: int | None = None
    name1: str = "Sample 1"
    name2: str = "Sample 2"


class RandTest1MeanRequest(BaseModel):
    values: list[Any]
    null_mean: float = 0.0
    n_perm: int = 2000
    alternative: Literal["two-sided", "greater", "less"] = "two-sided"
    seed: int | None = None
    variable_name: str = "Sample"


class RandTest1PropRequest(BaseModel):
    events: int
    trials: int
    null_p: float = 0.5
    n_sim: int = 2000
    alternative: Literal["two-sided", "greater", "less"] = "two-sided"
    seed: int | None = None


class RandTest2MeansRequest(BaseModel):
    values1: list[Any]
    values2: list[Any]
    n_perm: int = 2000
    alternative: Literal["two-sided", "greater", "less"] = "two-sided"
    seed: int | None = None
    name1: str = "Sample 1"
    name2: str = "Sample 2"


class CalcProbDistRequest(BaseModel):
    distribution: str = "normal"
    func_mode: Literal["pdf", "cdf", "invcdf"] = "cdf"
    params: dict[str, Any] = Field(default_factory=dict)
    values: list[Any] | None = None
    input_constant: float | None = None
    precision: int | None = Field(default=None, ge=1, le=12)


class MatrixColsRequest(BaseModel):
    columns: list[list[Any]]


class MatrixConstantRequest(BaseModel):
    rows: int = 3
    cols: int = 3
    value: float = 0.0


class MatrixArithmeticRequest(BaseModel):
    columns_a: list[list[Any]]
    op: Literal["add", "sub", "mul", "scalar_mul"] = "add"
    columns_b: list[list[Any]] | None = None
    scalar: float = 1.0


class MatrixImportTextRequest(BaseModel):
    raw_text: str


class CreateFactorialRequest(BaseModel):
    factor_names: list[str]
    lows: list[float]
    highs: list[float]
    fraction_p: int = 0
    replicates: int = 1
    center_points: int = 0
    randomize: bool = False
    seed: int | None = None


class CreateRsmRequest(BaseModel):
    design_kind: Literal["CCD", "Box-Behnken"]
    factor_names: list[str]
    lows: list[float]
    highs: list[float]
    alpha_mode: Literal["rotatable", "face-centered"] = "rotatable"
    center_points: int = 4
    randomize: bool = False
    seed: int | None = None


class AnalyzeDoeRequest(BaseModel):
    response_name: str = "Response"
    factor_names: list[str]
    response: list[Any]
    factors: list[list[Any]]
    include_interactions: bool = True
    include_squares: bool = False
    include_3way: bool = False
    stepwise_method: Literal["none", "stepwise", "forward", "backward"] = "none"
    alpha_enter: float = 0.15
    alpha_remove: float = 0.15
    alpha: float = 0.05
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    optimize_goal: Literal["none", "maximize", "minimize", "target"] = "none"
    optimize_target: float | None = None


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/system/validation-status")
def api_system_validation_status() -> dict[str, Any]:
    from stat_engine.core.validation_hash import evaluate_validation_status

    return evaluate_validation_status(_BASE_DIR)


def _unstack_sample_columns(
    sample_columns: list[list[Any]], sample_names: list[str] | None
) -> tuple[list[Any], list[Any]]:
    if len(sample_columns) < 2:
        raise ValidationError("Separate-columns layout requires at least 2 sample columns.")
    names = (
        sample_names
        if sample_names and len(sample_names) == len(sample_columns)
        else [f"Sample {i + 1}" for i in range(len(sample_columns))]
    )
    resp: list[Any] = []
    fac: list[Any] = []
    for lbl, col in zip(names, sample_columns):
        resp.extend(col)
        fac.extend([lbl] * len(col))
    return resp, fac


def _flatten_subgroup_rows(subgroup_rows: list[list[Any]]) -> tuple[list[Any], int]:
    if len(subgroup_rows) < 2:
        raise ValidationError("Subgroups-in-rows layout requires at least 2 subgroup columns.")
    max_len = max((len(c) for c in subgroup_rows), default=0)
    flat: list[Any] = []
    for r in range(max_len):
        for c in subgroup_rows:
            flat.append(c[r] if r < len(c) else None)
    return flat, len(subgroup_rows)


@app.post("/api/stat/descriptive")
def api_descriptive(req: DescriptiveRequest) -> dict[str, Any]:
    cols = req.columns if req.columns and len(req.columns) > 0 else [req.values]
    lbls = (
        req.labels
        if req.labels and len(req.labels) == len(cols)
        else [req.variable_name if i == 0 else f"Var {i + 1}" for i in range(len(cols))]
    )
    all_rows: list[dict[str, Any]] = []
    all_plots: list[dict[str, Any]] = []
    for col_vals, var_lbl in zip(cols, lbls):
        rows = compute_descriptive_by_group(
            values=col_vals,
            groups=req.groups,
            variable_name=var_lbl,
            group_col_name=req.group_name,
        )
        for r in rows:
            all_rows.append(
                {
                    "variable": r.variable,
                    "group": r.group,
                    "n": r.n,
                    "n_missing": r.n_missing,
                    "mean": r.mean,
                    "se_mean": r.se_mean,
                    "stdev": r.stdev,
                    "variance": r.variance,
                    "coef_var": r.coef_var,
                    "minimum": r.minimum,
                    "q1": r.q1,
                    "median": r.median,
                    "q3": r.q3,
                    "maximum": r.maximum,
                    "iqr": r.iqr,
                    "skewness": r.skewness,
                    "kurtosis": r.kurtosis,
                    "total_sum": r.total_sum,
                }
            )
        if req.include_plots:
            all_plots.extend(
                compute_descriptive_plots(
                    values=col_vals,
                    groups=req.groups,
                    variable_name=var_lbl,
                    group_col_name=req.group_name,
                )
            )
    res: dict[str, Any] = {"rows": all_rows, "is_multi_var": len(cols) > 1}
    if req.include_plots:
        res["plots"] = all_plots
    return res


@app.post("/api/stat/graphical-summary")
def api_graphical_summary(req: GraphicalSummaryRequest) -> dict[str, Any]:
    return compute_graphical_summary(
        req.values,
        req.variable_name,
        req.confidence,
        group_values=req.group_values,
        group_name=req.group_name,
    )


@app.post("/api/graph/probability-plot")
def api_prob_plot(req: ProbPlotRequest) -> dict[str, Any]:
    return compute_normal_probability_plot(req.values, req.variable_name, req.confidence, req.normality_test)


@app.post("/api/graph/pareto")
def api_pareto(req: ParetoRequest) -> dict[str, Any]:
    return compute_pareto(
        req.defects,
        req.counts,
        req.combine_after_pct,
        variable_name=req.variable_name,
        by_values=req.by_values,
        by_name=req.by_name,
        by_layout=req.by_layout,
    )


@app.post("/api/stat/one-sample-t")
def api_one_sample_t(req: OneSampleTRequest) -> dict[str, Any]:
    if req.summarized:
        if req.summary_n is None or req.summary_mean is None or req.summary_stdev is None:
            raise ValidationError("Summarized 1-Sample t requires N, Sample Mean, and StDev.")
        return one_sample_t_summary(
            req.summary_n,
            req.summary_mean,
            req.summary_stdev,
            req.variable_name,
            req.hypothesized_mean,
            req.alternative,
            req.confidence,
        )
    return one_sample_t(
        req.values,
        req.variable_name,
        req.hypothesized_mean,
        req.alternative,
        req.confidence,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/two-sample-t")
def api_two_sample_t(req: TwoSampleTRequest) -> dict[str, Any]:
    if req.summarized:
        if (
            req.summary_n1 is None
            or req.summary_mean1 is None
            or req.summary_stdev1 is None
            or req.summary_n2 is None
            or req.summary_mean2 is None
            or req.summary_stdev2 is None
        ):
            raise ValidationError("Summarized 2-Sample t requires N, Mean, and StDev for both samples.")
        return two_sample_t_summary(
            req.summary_n1,
            req.summary_mean1,
            req.summary_stdev1,
            req.summary_n2,
            req.summary_mean2,
            req.summary_stdev2,
            req.label1,
            req.label2,
            req.hypothesized_diff,
            req.assume_equal_var,
            req.alternative,
            req.confidence,
        )
    return two_sample_t(
        req.sample1,
        req.sample2,
        req.label1,
        req.label2,
        req.hypothesized_diff,
        req.assume_equal_var,
        req.alternative,
        req.confidence,
        stacked=req.stacked,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/paired-t")
def api_paired_t(req: PairedTRequest) -> dict[str, Any]:
    return paired_t(
        req.sample1,
        req.sample2,
        req.label1,
        req.label2,
        req.hypothesized_diff,
        req.alternative,
        req.confidence,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/one-way-anova")
def api_one_way_anova(req: OneWayAnovaRequest) -> dict[str, Any]:
    response, factor = (
        _unstack_sample_columns(req.sample_columns, req.sample_names)
        if req.sample_columns is not None
        else (req.response, req.factor)
    )
    return one_way_anova(
        response,
        factor,
        req.response_name,
        req.factor_name,
        req.confidence,
        req.assume_equal_var,
        req.comparisons,
        req.control_level,
        req.ci_type,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/regression")
def api_regression(req: RegressionRequest) -> dict[str, Any]:
    return fit_linear_regression(
        req.response,
        req.predictors,
        req.response_name,
        req.predictor_names,
        req.include_interactions,
        req.include_squares,
        req.enforce_hierarchy,
        req.stepwise_method,
        req.alpha_enter,
        req.alpha_remove,
        req.stepwise_criterion,
        req.weights,
        req.confidence,
        req.fit_intercept,
        req.boxcox_mode,
        req.boxcox_lambda,
        categorical_predictors=req.categorical_predictors,
        categorical_names=req.categorical_names,
        reference_levels=req.reference_levels,
    )


@app.post("/api/regression/predict")
def api_regression_predict(req: RegressionPredictRequest) -> dict[str, Any]:
    return predict_linear_regression(
        req.response,
        req.predictors,
        req.new_continuous,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        categorical_predictors=req.categorical_predictors,
        categorical_names=req.categorical_names,
        new_categorical=req.new_categorical,
        reference_levels=req.reference_levels,
        include_interactions=req.include_interactions,
        include_squares=req.include_squares,
        enforce_hierarchy=req.enforce_hierarchy,
        stepwise_method=req.stepwise_method,
        alpha_enter=req.alpha_enter,
        alpha_remove=req.alpha_remove,
        stepwise_criterion=req.stepwise_criterion,
        weights=req.weights,
        confidence=req.confidence,
        fit_intercept=req.fit_intercept,
        boxcox_mode=req.boxcox_mode,
        boxcox_lambda=req.boxcox_lambda,
        fitted_spec=req.fitted_spec,
    )


@app.post("/api/spc/imr")
def api_imr(req: IMRRequest) -> dict[str, Any]:
    return compute_imr_chart(
        req.values,
        req.variable_name,
        req.mr_length,
        req.enabled_tests,
        req.estimate_method,
        req.use_unbiasing,
        req.historical_mean,
        req.historical_sigma,
        req.omit_points,
        req.nelson_k,
        req.stage_col,
        transform=req.transform,
        boxcox_mode=req.boxcox_mode,
        boxcox_lambda=req.boxcox_lambda,
    )


@app.post("/api/spc/subgroup")
def api_subgroup(req: SubgroupChartRequest) -> dict[str, Any]:
    vals, sg_sz, sg_col = (
        (*_flatten_subgroup_rows(req.subgroup_rows), None)
        if req.subgroup_rows is not None
        else (req.values, req.subgroup_size, req.subgroup_col)
    )
    return compute_subgroup_chart(
        vals,
        req.variable_name,
        req.chart_kind,
        sg_sz,
        sg_col,
        req.enabled_tests,
        req.estimate_method,
        req.use_unbiasing,
        req.historical_mean,
        req.historical_sigma,
        req.omit_points,
        req.nelson_k,
        req.stage_col,
        transform=req.transform,
        boxcox_mode=req.boxcox_mode,
        boxcox_lambda=req.boxcox_lambda,
    )


@app.post("/api/capability/normal")
def api_capability_normal(req: CapabilityRequest) -> dict[str, Any]:
    vals, sg_sz, sg_col = (
        (*_flatten_subgroup_rows(req.subgroup_rows), None)
        if req.subgroup_rows is not None
        else (req.values, req.subgroup_size, req.subgroup_col)
    )
    return compute_capability_normal(
        vals,
        req.variable_name,
        req.lsl,
        req.usl,
        req.target,
        sg_sz,
        sg_col,
        req.transform,
        req.boxcox_mode,
        req.boxcox_lambda,
        req.estimate_method,
        req.use_unbiasing,
        req.confidence,
        req.ci_type,
        req.historical_mean,
        req.historical_stdev,
        req.benchmark_display,
        req.enabled_tests,
        req.unbias_overall,
    )


@app.post("/api/capability/sixpack")
def api_capability_sixpack(req: CapabilityRequest) -> dict[str, Any]:
    vals, sg_sz, sg_col = (
        (*_flatten_subgroup_rows(req.subgroup_rows), None)
        if req.subgroup_rows is not None
        else (req.values, req.subgroup_size, req.subgroup_col)
    )
    return compute_capability_sixpack_normal(
        vals,
        req.variable_name,
        req.lsl,
        req.usl,
        req.target,
        sg_sz,
        sg_col,
        req.transform,
        req.boxcox_mode,
        req.boxcox_lambda,
        req.estimate_method,
        req.use_unbiasing,
        req.confidence,
        req.ci_type,
        req.historical_mean,
        req.historical_stdev,
        req.enabled_tests,
        req.unbias_overall,
    )


@app.post("/api/msa/gage-rr")
def api_gage_rr(req: GageRRRequest) -> dict[str, Any]:
    return gage_rr_crossed_anova(
        req.measurements,
        req.parts,
        req.operators,
        req.part_label,
        req.operator_label,
        req.measurement_label,
        req.alpha_remove_interaction,
        req.study_var_multiplier,
        req.tolerance,
    )


@app.post("/api/spc/attribute")
def api_attribute_chart(req: AttributeChartRequest) -> dict[str, Any]:
    return compute_attribute_chart(
        req.counts,
        req.variable_name,
        req.chart_kind,
        req.sample_size,
        req.sample_sizes_col,
        req.enabled_tests,
        req.historical_param,
        req.nelson_k,
    )


@app.post("/api/spc/ewma")
def api_ewma(req: EwmaRequest) -> dict[str, Any]:
    return compute_ewma_chart(
        req.values, req.variable_name, req.weight, req.sigma_multiplier, req.target, req.known_sigma, req.estimate_method
    )


@app.post("/api/spc/cusum")
def api_cusum(req: CusumRequest) -> dict[str, Any]:
    return compute_cusum_chart(
        req.values, req.variable_name, req.k_sigma, req.h_sigma, req.target, req.known_sigma, req.estimate_method, req.two_sided
    )


@app.post("/api/capability/identify-dist")
def api_identify_dist(req: DistIdRequest) -> dict[str, Any]:
    return identify_distributions(req.values, req.variable_name)


@app.post("/api/capability/nonnormal")
def api_capability_nonnormal(req: NonnormalCapabilityRequest) -> dict[str, Any]:
    return compute_capability_nonnormal(
        req.values, req.variable_name, req.distribution, req.lsl, req.usl, req.target, req.boxcox_lambda, req.benchmark_display, req.confidence
    )


@app.post("/api/stat/mann-whitney")
def api_mann_whitney(req: MannWhitneyRequest) -> dict[str, Any]:
    return mann_whitney_test(
        req.sample1,
        req.sample2,
        req.label1,
        req.label2,
        req.alternative,
        req.confidence,
        stacked=req.stacked,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/kruskal-wallis")
def api_kruskal_wallis(req: KruskalWallisRequest) -> dict[str, Any]:
    if req.sample_columns is not None and len(req.sample_columns) > 0:
        resp, fact = _unstack_sample_columns(req.sample_columns, req.sample_names)
        return kruskal_wallis_test(resp, fact, req.response_name, req.factor_name, alpha=req.alpha)
    return kruskal_wallis_test(req.response, req.factor, req.response_name, req.factor_name, alpha=req.alpha)


@app.post("/api/stat/wilcoxon")
def api_wilcoxon(req: WilcoxonRequest) -> dict[str, Any]:
    return wilcoxon_signed_rank(
        req.values,
        req.variable_name,
        req.hypothesized_median,
        req.alternative,
        req.confidence,
        include_plots=req.include_plots,
    )


@app.post("/api/stat/chi-square")
def api_chi_square(req: ChiSquareRequest) -> dict[str, Any]:
    if req.summary_columns is not None:
        return chi_square_table(
            req.summary_columns,
            req.summary_col_names,
            req.row_label_col,
            req.rows_label,
            req.cols_label,
        )
    return chi_square_association(req.rows_col, req.cols_col, req.rows_label, req.cols_label)


@app.post("/api/stat/one-proportion")
def api_one_prop(req: OnePropRequest) -> dict[str, Any]:
    return one_proportion_test(
        req.events, req.trials, req.hypothesized_p, req.alternative, req.confidence, req.method
    )


@app.post("/api/stat/two-proportion")
def api_two_prop(req: TwoPropRequest) -> dict[str, Any]:
    return two_proportion_test(
        req.events1, req.trials1, req.events2, req.trials2, req.alternative, req.confidence, req.use_pooled
    )


@app.post("/api/data/stack")
def api_stack(req: StackRequest) -> dict[str, Any]:
    return stack_columns(req.columns, req.column_labels)


@app.post("/api/data/unstack")
def api_unstack(req: UnstackRequest) -> dict[str, Any]:
    return {"groups": unstack_column(req.values, req.subscripts)}


@app.post("/api/data/sort")
def api_sort(req: SortRequest) -> dict[str, Any]:
    return {"columns": sort_worksheet_columns(req.columns, req.by_col_index, req.descending)}


@app.post("/api/calc/patterned")
def api_patterned(req: PatternedRequest) -> dict[str, Any]:
    return {"values": generate_patterned_data(req.start, req.end, req.step, req.repeat_each, req.repeat_sequence)}


@app.post("/api/calc/random")
def api_random(req: RandomDataRequest) -> dict[str, Any]:
    return {"values": generate_random_data(req.n, req.distribution, req.param1, req.param2, req.seed)}


class SetBaseRequest(BaseModel):
    seed: int | None = None


@app.post("/api/calc/set-base")
def api_calc_set_base(req: SetBaseRequest) -> dict[str, Any]:
    return set_rng_base(req.seed)


@app.get("/api/calc/rng-status")
def api_calc_rng_status() -> dict[str, Any]:
    return get_rng_status()


@app.post("/api/calc/evaluate")
def api_calc_eval(req: CalcExprRequest) -> dict[str, Any]:
    vals, col_type = evaluate_column_expression_with_type(req.expression, req.columns)
    return {"values": vals, "type": col_type}


@app.post("/api/calc/column-statistics")
def api_calc_col_stats(req: ColumnStatsRequest) -> dict[str, Any]:
    return compute_column_statistics(req.values, req.stat, req.variable_name)


@app.post("/api/calc/row-statistics")
def api_calc_row_stats(req: RowStatsRequest) -> dict[str, Any]:
    return compute_row_statistics(req.columns, req.stat)


@app.post("/api/calc/standardize")
def api_calc_standardize(req: StandardizeRequest) -> dict[str, Any]:
    return standardize_columns(req.columns, req.column_names, req.method, req.subtract_val, req.divide_val)


@app.post("/api/calc/patterned-arbitrary")
def api_calc_pat_arbitrary(req: PatternedArbitraryNumRequest) -> dict[str, Any]:
    return {"values": generate_patterned_arbitrary(req.values, req.repeat_each, req.repeat_sequence)}


@app.post("/api/calc/patterned-text")
def api_calc_pat_text(req: PatternedTextRequest) -> dict[str, Any]:
    return {"values": generate_patterned_text(req.values, req.repeat_each, req.repeat_sequence)}


@app.post("/api/calc/patterned-date-simple")
def api_calc_pat_date_simple(req: PatternedDateSimpleRequest) -> dict[str, Any]:
    return {
        "values": generate_patterned_dates_simple(
            req.start_iso, req.end_iso, req.step, req.unit, req.repeat_each, req.repeat_sequence
        )
    }


@app.post("/api/calc/patterned-date-arbitrary")
def api_calc_pat_date_arbitrary(req: PatternedDateArbitraryRequest) -> dict[str, Any]:
    return {"values": generate_patterned_dates_arbitrary(req.dates_iso, req.repeat_each, req.repeat_sequence)}


@app.post("/api/calc/mesh")
def api_calc_mesh(req: MeshDataRequest) -> dict[str, Any]:
    return make_mesh_data(req.x_low, req.x_high, req.nx, req.y_low, req.y_high, req.ny)


@app.post("/api/calc/indicator")
def api_calc_indicator(req: IndicatorVarRequest) -> dict[str, Any]:
    return make_indicator_variables(req.values, req.column_name)


@app.post("/api/calc/sample-columns")
def api_calc_sample_cols(req: SampleColumnsRequest) -> dict[str, Any]:
    return sample_from_columns(req.columns, req.n, req.replace, req.seed)


@app.post("/api/calc/random-dist")
def api_calc_random_dist(req: RandomDistRequest) -> dict[str, Any]:
    return generate_random_distribution(req.n, req.distribution, req.params, req.seed)


@app.post("/api/calc/resample/boot-1sample")
def api_calc_boot_1(req: Boot1SampleRequest) -> dict[str, Any]:
    return bootstrap_1sample(req.values, req.stat, req.n_boot, req.confidence, req.seed, req.variable_name)


@app.post("/api/calc/resample/boot-2sample")
def api_calc_boot_2(req: Boot2SampleRequest) -> dict[str, Any]:
    return bootstrap_2sample_means(
        req.values1, req.values2, req.n_boot, req.confidence, req.seed, req.name1, req.name2
    )


@app.post("/api/calc/resample/rand-1mean")
def api_calc_rand_1mean(req: RandTest1MeanRequest) -> dict[str, Any]:
    return randomization_test_1mean(
        req.values, req.null_mean, req.n_perm, req.alternative, req.seed, req.variable_name
    )


@app.post("/api/calc/resample/rand-1prop")
def api_calc_rand_1prop(req: RandTest1PropRequest) -> dict[str, Any]:
    return randomization_test_1prop(
        req.events, req.trials, req.null_p, req.n_sim, req.alternative, req.seed
    )


@app.post("/api/calc/resample/rand-2means")
def api_calc_rand_2means(req: RandTest2MeansRequest) -> dict[str, Any]:
    return randomization_test_2means(
        req.values1, req.values2, req.n_perm, req.alternative, req.seed, req.name1, req.name2
    )


@app.post("/api/calc/prob-dist")
def api_calc_prob_dist(req: CalcProbDistRequest) -> dict[str, Any]:
    return evaluate_probability_distribution(
        req.distribution,
        req.func_mode,
        req.params,
        req.values,
        req.input_constant,
        precision=req.precision,
    )


@app.post("/api/calc/matrix/transpose")
def api_calc_mat_transpose(req: MatrixColsRequest) -> dict[str, Any]:
    return matrix_transpose(req.columns)


@app.post("/api/calc/matrix/invert")
def api_calc_mat_invert(req: MatrixColsRequest) -> dict[str, Any]:
    return matrix_invert(req.columns)


@app.post("/api/calc/matrix/constant")
def api_calc_mat_constant(req: MatrixConstantRequest) -> dict[str, Any]:
    return matrix_define_constant(req.rows, req.cols, req.value)


@app.post("/api/calc/matrix/diagonal")
def api_calc_mat_diagonal(req: MatrixColsRequest) -> dict[str, Any]:
    return matrix_diagonal(req.columns)


@app.post("/api/calc/matrix/eigen")
def api_calc_mat_eigen(req: MatrixColsRequest) -> dict[str, Any]:
    return matrix_eigen(req.columns)


@app.post("/api/calc/matrix/arithmetic")
def api_calc_mat_arith(req: MatrixArithmeticRequest) -> dict[str, Any]:
    return matrix_arithmetic(req.columns_a, req.op, req.columns_b, req.scalar)


@app.post("/api/calc/matrix/import")
def api_calc_mat_import(req: MatrixImportTextRequest) -> dict[str, Any]:
    return parse_text_grid_to_matrix(req.raw_text)


@app.post("/api/doe/create-factorial")
def api_create_factorial(req: CreateFactorialRequest) -> dict[str, Any]:
    return create_factorial_design(
        req.factor_names, req.lows, req.highs, req.fraction_p, req.replicates, req.center_points, req.randomize, req.seed
    )


@app.post("/api/doe/create-rsm")
def api_create_rsm(req: CreateRsmRequest) -> dict[str, Any]:
    return create_rsm_design(
        req.design_kind, req.factor_names, req.lows, req.highs, req.alpha_mode, req.center_points, req.randomize, req.seed
    )


@app.post("/api/doe/analyze")
def api_analyze_doe(req: AnalyzeDoeRequest) -> dict[str, Any]:
    return analyze_doe_design(
        req.response,
        req.factors,
        req.response_name,
        req.factor_names,
        req.include_interactions,
        req.include_squares,
        req.include_3way,
        req.stepwise_method,
        req.alpha_enter,
        req.alpha_remove,
        req.alpha,
        req.confidence,
        req.optimize_goal,
        req.optimize_target,
    )


def _infer_col_type(series: pd.Series) -> str:
    non_null = [v for v in series.tolist() if not is_missing(v)]
    if not non_null:
        return "numeric"
    for val in non_null:
        if isinstance(val, bool):
            return "text"
        try:
            float(val)
        except (TypeError, ValueError):
            return "text"
    return "numeric"


class MultiSortKey(BaseModel):
    col_index: int
    descending: bool = False


class MultiSortRequest(BaseModel):
    columns: list[list[Any]]
    sort_keys: list[MultiSortKey]
    subset_col_indices: list[int] | None = None


class SubsetRequest(BaseModel):
    columns: list[list[Any]]
    condition_col_index: int
    operator: Literal["gt", "lt", "eq", "neq", "contains", "not_missing"]
    value: str = ""


class SplitRequest(BaseModel):
    columns: list[list[Any]]
    group_col_index: int


class RecodeRule(BaseModel):
    from_val: str
    to_val: str


class RecodeIntervalRule(BaseModel):
    lower: float | None = None
    upper: float | None = None
    lower_inclusive: bool = True
    upper_inclusive: bool = True
    to_val: str


class RecodeRequest(BaseModel):
    values: list[Any]
    mappings: list[RecodeRule] = Field(default_factory=list)
    interval_rules: list[RecodeIntervalRule] = Field(default_factory=list)
    missing_to: str | None = None
    default_to: str | None = None


@app.post("/api/data/multi-sort")
def api_multi_sort(req: MultiSortRequest) -> dict[str, Any]:
    return {
        "columns": multi_level_sort_columns(
            req.columns,
            [(k.col_index, k.descending) for k in req.sort_keys],
            subset_col_indices=req.subset_col_indices,
        )
    }


@app.post("/api/data/subset")
def api_subset(req: SubsetRequest) -> dict[str, Any]:
    return {
        "columns": subset_worksheet_rows(
            req.columns, req.condition_col_index, req.operator, req.value
        )
    }


@app.post("/api/data/split")
def api_split(req: SplitRequest) -> dict[str, Any]:
    return {"groups": split_worksheet_by_group(req.columns, req.group_col_index)}


@app.post("/api/data/recode")
def api_recode(req: RecodeRequest) -> dict[str, Any]:
    values, col_type, warnings = recode_values_with_meta(
        req.values,
        [(m.from_val, m.to_val) for m in req.mappings],
        interval_rules=[r.model_dump() for r in req.interval_rules],
        missing_to=req.missing_to,
        default_to=req.default_to,
    )
    return {"values": values, "type": col_type, **({"warnings": warnings} if warnings else {})}


class TransposeRequest(BaseModel):
    columns: list[list[Any]]
    names: list[str] | None = None


class RankRequest(BaseModel):
    values: list[Any]
    descending: bool = False


class ConcatenateRequest(BaseModel):
    columns: list[list[Any]]
    separator: str = ""


class MergeWorksheetsRequest(BaseModel):
    left: dict[str, list[Any]]
    right: dict[str, list[Any]]
    mode: str = "side_by_side"
    left_key: str | None = None
    right_key: str | None = None


class StackWorksheetsRequest(BaseModel):
    worksheets: list[dict[str, list[Any]]]


class DateExtractRequest(BaseModel):
    values: list[Any]
    component: str = "year"


@app.post("/api/data/transpose")
def api_transpose(req: TransposeRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import transpose_columns
    return transpose_columns(req.columns, req.names)


@app.post("/api/data/rank")
def api_rank(req: RankRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import rank_column
    return {"values": rank_column(req.values, req.descending)}


@app.post("/api/data/concatenate")
def api_concatenate(req: ConcatenateRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import concatenate_columns
    return {"values": concatenate_columns(req.columns, req.separator)}


@app.post("/api/data/merge")
def api_merge_worksheets(req: MergeWorksheetsRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import merge_worksheets
    return {"columns": merge_worksheets(req.left, req.right, req.mode, req.left_key, req.right_key)}


@app.post("/api/data/stack-worksheets")
def api_stack_worksheets(req: StackWorksheetsRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import stack_worksheets
    return {"columns": stack_worksheets(req.worksheets)}


@app.post("/api/data/datetime-extract")
def api_datetime_extract(req: DateExtractRequest) -> dict[str, Any]:
    from stat_engine.data_calc.operations import extract_datetime_component
    return {"values": extract_datetime_component(req.values, req.component)}


class NamedColumnsRequest(BaseModel):
    columns: list[dict[str, Any]]


class BestSubsetsRequest(BaseModel):
    y: list[Any]
    y_name: str = "Y"
    xs: list[dict[str, Any]]


class AnomRequest(BaseModel):
    response: list[Any]
    factor: list[Any]
    alpha: float = 0.05


class PairwiseRequest(BaseModel):
    x: list[Any]
    y: list[Any] | None = None
    mode: str = "averages"


class CrossTabRequest(BaseModel):
    rows: list[Any]
    cols: list[Any]


class BestArimaRequest(BaseModel):
    values: list[Any]
    horizon: int = 6


class SpcDiagnosticRequest(BaseModel):
    defects: list[Any]
    sizes: list[Any]
    mode: str = "p"


class JohnsonRequest(BaseModel):
    values: list[Any]


class BwCapabilityRequest(BaseModel):
    subgroups: list[list[float]]
    lsl: float | None = None
    usl: float | None = None


class EmpRequest(BaseModel):
    parts: list[Any]
    operators: list[Any]
    measurements: list[Any]


class VarSamplingRequest(BaseModel):
    aql: float = 0.01
    ltpd: float = 0.05
    alpha: float = 0.05
    beta: float = 0.10


class CrowAmsaaRequest(BaseModel):
    failure_times: list[Any]
    end_time: float | None = None


class PredictiveRequest(BaseModel):
    model_kind: str = "random_forest"
    task: str = "regression"
    y: list[Any]
    xs: list[dict[str, Any]]
    seed: int = 42
    n_estimators: int = 100
    max_depth: int = 4
    criterion: str | None = None


class ClusterObsRequest(BaseModel):
    columns: list[dict[str, Any]]
    linkage_method: str = "complete"
    distance_metric: str = "euclidean"
    n_clusters: int = 3
    standardize: bool = False


class McaRequest(BaseModel):
    columns: list[dict[str, Any]]
    n_components: int = 2


class LagRequest(BaseModel):
    values: list[Any]
    lag: int = 1


class BoxCoxRequest(BaseModel):
    values: list[Any]
    lam: float | None = None


class TableDescRequest(BaseModel):
    rows: list[Any]
    cols: list[Any]
    assoc_vals: list[Any] | None = None
    assoc_name: str = "Value"


@app.post("/api/stats/covariance")
def api_covariance(req: NamedColumnsRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_covariance_matrix
    return compute_covariance_matrix(req.columns)


@app.post("/api/regression/best-subsets")
def api_best_subsets(req: BestSubsetsRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_best_subsets
    return compute_best_subsets(req.y, req.y_name, req.xs)


@app.post("/api/anova/anom")
def api_anom(req: AnomRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_anom_normal
    return compute_anom_normal(req.response, req.factor, req.alpha)


@app.post("/api/multivariate/item-analysis")
def api_item_analysis(req: NamedColumnsRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_item_analysis
    return compute_item_analysis(req.columns)


@app.post("/api/nonparam/pairwise")
def api_pairwise(req: PairwiseRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_pairwise_nonparam
    return compute_pairwise_nonparam(req.x, req.y, req.mode)


@app.post("/api/tables/cross-tab")
def api_cross_tab(req: CrossTabRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_cross_tabulation
    return compute_cross_tabulation(req.rows, req.cols)


@app.post("/api/timeseries/best-arima")
def api_best_arima(req: BestArimaRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_best_arima
    return compute_best_arima(req.values, req.horizon)


@app.post("/api/spc/diagnostic")
def api_spc_diagnostic(req: SpcDiagnosticRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_p_u_diagnostic
    return compute_p_u_diagnostic(req.defects, req.sizes, req.mode)


@app.post("/api/quality/johnson")
def api_johnson(req: JohnsonRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_johnson_transform
    return compute_johnson_transform(req.values)


@app.post("/api/capability/between-within")
def api_bw_capability(req: BwCapabilityRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_between_within_capability
    return compute_between_within_capability(req.subgroups, req.lsl, req.usl)


@app.post("/api/msa/emp")
def api_emp(req: EmpRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_emp_crossed
    return compute_emp_crossed(req.parts, req.operators, req.measurements)


@app.post("/api/quality/variables-sampling")
def api_var_sampling(req: VarSamplingRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_variables_sampling_plan
    return compute_variables_sampling_plan(req.aql, req.ltpd, req.alpha, req.beta)


@app.post("/api/reliability/crow-amsaa")
def api_crow_amsaa(req: CrowAmsaaRequest) -> dict[str, Any]:
    from stat_engine.quality_parity import compute_crow_amsaa
    return compute_crow_amsaa(req.failure_times, req.end_time)


@app.post("/api/predictive/run")
def api_predictive_run(req: PredictiveRequest) -> dict[str, Any]:
    from stat_engine.predictive_parity import run_predictive_model
    return run_predictive_model(req.model_kind, req.y, req.xs, req.task, req.seed, req.n_estimators, req.max_depth, req.criterion)


@app.post("/api/multivariate/cluster-observations")
def api_cluster_obs(req: ClusterObsRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_cluster_observations
    return compute_cluster_observations(req.columns, req.linkage_method, req.distance_metric, req.n_clusters, req.standardize)


@app.post("/api/multivariate/mca")
def api_mca(req: McaRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_multiple_correspondence
    return compute_multiple_correspondence(req.columns, req.n_components)


@app.post("/api/timeseries/differences")
def api_ts_differences(req: LagRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_ts_differences
    return compute_ts_differences(req.values, req.lag)


@app.post("/api/timeseries/lag")
def api_ts_lag(req: LagRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_ts_lag
    return compute_ts_lag(req.values, req.lag)


@app.post("/api/timeseries/box-cox")
def api_ts_boxcox(req: BoxCoxRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_ts_boxcox
    return compute_ts_boxcox(req.values, req.lam)


@app.post("/api/tables/descriptive")
def api_table_descriptive(req: TableDescRequest) -> dict[str, Any]:
    from stat_engine.stat_parity import compute_table_descriptive
    return compute_table_descriptive(req.rows, req.cols, req.assoc_vals, req.assoc_name)


_MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB cap prevents memory exhaustion on Render 512 MB tier


async def _read_bounded_upload(file: UploadFile) -> bytes:
    raw = await file.read(_MAX_UPLOAD_BYTES + 1)
    if len(raw) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Uploaded file exceeds the 25 MB limit for server import.",
        )
    return raw


@app.post("/api/io/inspect-file")
async def api_inspect_file(
    file: UploadFile = File(...),
    sheet_name: str | None = Form(None),
    header_row: int = Form(1),
    data_start_row: int = Form(2),
    type_overrides: str | None = Form(None),
) -> dict[str, Any]:
    raw = await _read_bounded_upload(file)
    overrides: dict[str, str] = {}
    if type_overrides:
        import json as _json

        try:
            loaded = _json.loads(type_overrides)
            if isinstance(loaded, dict):
                overrides = {str(k): str(v) for k, v in loaded.items()}
        except ValueError:
            pass
    try:
        return inspect_uploaded_file(
            raw,
            file.filename or "Imported.csv",
            sheet_name=sheet_name,
            header_row=header_row,
            data_start_row=data_start_row,
            type_overrides=overrides,
        )
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to inspect file: {exc}") from exc


@app.post("/api/io/import-file")
async def api_import_file(
    file: UploadFile = File(...),
    sheet_name: str | None = Form(None),
    import_all_sheets: bool = Form(False),
    header_row: int = Form(1),
    data_start_row: int = Form(2),
    type_overrides: str | None = Form(None),
) -> dict[str, Any]:
    """Import .csv/.tsv or single/multi-sheet .xlsx/.xls into Minitab C1 / C2-T worksheet structure."""
    raw = await _read_bounded_upload(file)
    try:
        return import_uploaded_file(
            raw,
            file.filename or "Imported.csv",
            sheet_name=sheet_name,
            import_all_sheets=import_all_sheets,
            header_row=header_row,
            data_start_row=data_start_row,
            type_overrides_json=type_overrides,
        )
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {exc}") from exc


class WorksheetExportRequest(BaseModel):
    worksheet_name: str = "Worksheet"
    format: Literal["xlsx", "csv"] = "xlsx"
    columns: list[dict[str, Any]]


class ReportExportRequest(BaseModel):
    report_title: str = "Six Sigma Quality & Statistical Analysis Report"
    author: str = ""
    project_notes: str = ""
    format: Literal["docx", "xlsx", "pdf"] = "docx"
    items: list[dict[str, Any]]
    include_raw_data: bool = False
    study_lock: dict[str, Any] | None = None


class ValidationPackageRequest(BaseModel):
    format: Literal["pdf", "json"] = "pdf"


@app.post("/api/export/worksheet")
def api_export_worksheet(req: WorksheetExportRequest) -> Response:
    # Header-safe file name: worksheet names may contain quotes or line breaks
    safe = "".join(ch if (ch.isalnum() or ch in " ._-()") else "_" for ch in req.worksheet_name).strip()[:100] or "Worksheet"
    if req.format == "csv":
        data = export_worksheet_csv(req.columns)
        return Response(
            content=data,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{safe}.csv"'},
        )
    data = export_worksheet_xlsx(req.worksheet_name, req.columns)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{safe}.xlsx"'},
    )


@app.post("/api/export/report")
def api_export_report(req: ReportExportRequest) -> Response:
    from stat_engine.core.validation_hash import evaluate_validation_status

    val_info = evaluate_validation_status(_BASE_DIR)
    if req.format == "xlsx":
        data = export_report_xlsx(
            req.report_title,
            req.items,
            validation_info=val_info,
            include_raw_data=req.include_raw_data,
            study_lock=req.study_lock,
        )
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": 'attachment; filename="sixsigma-report.xlsx"'},
        )
    if req.format == "pdf":
        data = export_report_pdf(
            req.report_title,
            req.author,
            req.project_notes,
            req.items,
            validation_info=val_info,
            include_raw_data=req.include_raw_data,
            study_lock=req.study_lock,
        )
        return Response(
            content=data,
            media_type="application/pdf",
            headers={"Content-Disposition": 'attachment; filename="sixsigma-report.pdf"'},
        )
    data = export_report_docx(
        req.report_title,
        req.author,
        req.project_notes,
        req.items,
        validation_info=val_info,
        include_raw_data=req.include_raw_data,
        study_lock=req.study_lock,
    )
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": 'attachment; filename="sixsigma-report.docx"'},
    )


@app.post("/api/export/validation-package")
def api_export_validation_package(req: ValidationPackageRequest) -> Response:
    from backend.export import export_validation_package_pdf
    from stat_engine.core.validation_hash import evaluate_validation_status

    val_info = evaluate_validation_status(_BASE_DIR)
    manifest_path = _BASE_DIR / "backend" / "validation_manifest.json"
    manifest: dict[str, Any] = {}
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    if req.format == "json":
        payload = json.dumps(
            {"validation_status": val_info, "manifest": manifest},
            indent=2,
            ensure_ascii=False,
        ).encode("utf-8")
        return Response(
            content=payload,
            media_type="application/json",
            headers={"Content-Disposition": 'attachment; filename="sixsigma-iatf-validation-certificate.json"'},
        )

    pdf_bytes = export_validation_package_pdf(val_info, manifest)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="sixsigma-iatf-validation-certificate.pdf"'},
    )


# ---------------------------------------------------------------------------
# EXPANDED MINITAB STAT MENU ENDPOINTS
# ---------------------------------------------------------------------------


class OneSampleZRequest(BaseModel):
    variable_name: str
    values: list[Any]
    known_sigma: float
    hypothesized_mean: float = 0.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = 0.95
    include_plots: bool = False


@app.post("/api/stats/one-sample-z")
def api_one_sample_z(req: OneSampleZRequest) -> dict[str, Any]:
    return one_sample_z(
        req.values,
        req.variable_name,
        known_sigma=req.known_sigma,
        hypothesized_mean=req.hypothesized_mean,
        alternative=req.alternative,
        confidence=req.confidence,
        include_plots=req.include_plots,
    )


class PoissonRate1Request(BaseModel):
    occurrences: int
    length_of_observation: float
    hypothesized_rate: float = 1.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = 0.95
    method: Literal["exact", "normal"] = "exact"


@app.post("/api/stats/poisson-rate-1sample")
def api_poisson_rate_1sample(req: PoissonRate1Request) -> dict[str, Any]:
    return poisson_rate_1sample(
        req.occurrences,
        req.length_of_observation,
        hypothesized_rate=req.hypothesized_rate,
        alternative=req.alternative,
        confidence=req.confidence,
        method=req.method,
    )


class PoissonRate2Request(BaseModel):
    occ1: int
    len1: float
    occ2: int
    len2: float
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = 0.95
    method: Literal["exact", "normal"] = "exact"


@app.post("/api/stats/poisson-rate-2sample")
def api_poisson_rate_2sample(req: PoissonRate2Request) -> dict[str, Any]:
    return poisson_rate_2sample(
        req.occ1,
        req.len1,
        req.occ2,
        req.len2,
        alternative=req.alternative,
        confidence=req.confidence,
        method=req.method,
    )


class Variance1Request(BaseModel):
    variable_name: str
    values: list[Any]
    hypothesized_stdev: float
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = 0.95
    include_plots: bool = False


@app.post("/api/stats/variance-1sample")
def api_variance_1sample(req: Variance1Request) -> dict[str, Any]:
    return variance_test_1sample(
        req.values,
        req.variable_name,
        hypothesized_stdev=req.hypothesized_stdev,
        alternative=req.alternative,
        confidence=req.confidence,
        include_plots=req.include_plots,
    )


class Variance2Request(BaseModel):
    sample1: list[Any] = Field(default_factory=list)
    sample2: list[Any] = Field(default_factory=list)
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    confidence: float = 0.95
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    stacked: bool = False
    response: list[Any] | None = None
    factor: list[Any] | None = None
    response_name: str = "Response"
    factor_name: str = "Factor"


@app.post("/api/stats/variance-2sample")
def api_variance_2sample(req: Variance2Request) -> dict[str, Any]:
    if req.stacked or (req.response is not None and req.factor is not None):
        return variance_test_2sample(
            req.response if req.response is not None else req.sample1,
            req.factor if req.factor is not None else req.sample2,
            label1=req.response_name if req.response is not None else req.label1,
            label2=req.factor_name if req.factor is not None else req.label2,
            confidence=req.confidence,
            alternative=req.alternative,
            stacked=True,
        )
    return variance_test_2sample(
        req.sample1,
        req.sample2,
        label1=req.label1,
        label2=req.label2,
        confidence=req.confidence,
        alternative=req.alternative,
    )


class CorrelationRequest(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    method: Literal["pearson", "spearman", "covariance"] = "pearson"
    missing_mode: Literal["listwise", "pairwise"] = "listwise"


@app.post("/api/stats/correlation")
def api_correlation(req: CorrelationRequest) -> dict[str, Any]:
    return correlation_analysis(
        req.columns, req.labels, method=req.method, missing_mode=req.missing_mode
    )


class OutlierGrubbsRequest(BaseModel):
    variable_name: str
    values: list[Any]
    alpha: float = 0.05
    alternative: Literal["two-sided", "min", "max"] = "two-sided"


@app.post("/api/stats/grubbs-outlier")
def api_grubbs_outlier(req: OutlierGrubbsRequest) -> dict[str, Any]:
    return grubbs_outlier_test(
        req.values, req.variable_name, alpha=req.alpha, alternative=req.alternative
    )


class PoissonGofRequest(BaseModel):
    variable_name: str
    values: list[Any]


@app.post("/api/stats/poisson-gof")
def api_poisson_gof(req: PoissonGofRequest) -> dict[str, Any]:
    return poisson_goodness_of_fit(req.values, req.variable_name)


class FittedLineRequest(BaseModel):
    x_name: str = "X"
    y_name: str = "Y"
    x_values: list[Any]
    y_values: list[Any]
    degree: Literal[1, 2, 3] = 1
    confidence: float = 0.95


@app.post("/api/regression/fitted-line")
def api_fitted_line(req: FittedLineRequest) -> dict[str, Any]:
    return fitted_line_plot(
        req.x_values, req.y_values, x_name=req.x_name, y_name=req.y_name, degree=req.degree, confidence=req.confidence
    )


class BinaryLogisticRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    predictor_names: list[str]
    predictors: list[list[Any]]
    link: Literal["logit", "probit", "cloglog"] = "logit"
    event_level: str | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/regression/binary-logistic")
def api_binary_logistic(req: BinaryLogisticRequest) -> dict[str, Any]:
    return binary_logistic_regression(
        req.response,
        req.predictors,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        link=req.link,
        event_level=req.event_level,
        confidence=req.confidence,
    )


class PoissonRegressionRequest(BaseModel):
    response_name: str = "Count"
    response: list[Any]
    predictor_names: list[str]
    predictors: list[list[Any]]
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/regression/poisson")
def api_poisson_regression(req: PoissonRegressionRequest) -> dict[str, Any]:
    return poisson_regression(
        req.response,
        req.predictors,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        confidence=req.confidence,
    )


class TwoWayAnovaRequest(BaseModel):
    response_name: str = "Response"
    a_name: str = "Factor A"
    b_name: str = "Factor B"
    response: list[Any]
    factor_a: list[Any]
    factor_b: list[Any]
    include_interaction: bool = True
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/anova/two-way")
def api_two_way_anova(req: TwoWayAnovaRequest) -> dict[str, Any]:
    return two_way_anova(
        req.response,
        req.factor_a,
        req.factor_b,
        response_name=req.response_name,
        a_name=req.a_name,
        b_name=req.b_name,
        include_interaction=req.include_interaction,
        confidence=req.confidence,
    )


class EqualVariancesRequest(BaseModel):
    response_name: str = "Response"
    factor_name: str = "Factor"
    response: list[Any] = Field(default_factory=list)
    factor: list[Any] = Field(default_factory=list)
    sample_columns: list[list[Any]] | None = None
    sample_names: list[str] | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/anova/equal-variances")
def api_equal_variances(req: EqualVariancesRequest) -> dict[str, Any]:
    response, factor = (
        _unstack_sample_columns(req.sample_columns, req.sample_names)
        if req.sample_columns is not None
        else (req.response, req.factor)
    )
    return equal_variances_test(
        response,
        factor,
        response_name=req.response_name,
        factor_name=req.factor_name,
        confidence=req.confidence,
    )


class RunChartRequest(BaseModel):
    variable_name: str
    values: list[Any]
    subgroup_size: int = 1


@app.post("/api/quality/run-chart")
def api_run_chart(req: RunChartRequest) -> dict[str, Any]:
    return run_chart(req.values, req.variable_name, subgroup_size=req.subgroup_size)


class ToleranceIntervalRequest(BaseModel):
    variable_name: str
    values: list[Any]
    percent_in_population: float = 95.0
    confidence: float = 0.95
    side: Literal["two-sided", "lower", "upper"] = "two-sided"


@app.post("/api/quality/tolerance-interval")
def api_tolerance_interval(req: ToleranceIntervalRequest) -> dict[str, Any]:
    return tolerance_interval(
        req.values,
        req.variable_name,
        percent_in_population=req.percent_in_population,
        confidence=req.confidence,
        side=req.side,
    )


class AcceptanceSamplingRequest(BaseModel):
    lot_size: int
    sample_size: int
    acceptance_number: int
    aql_pct: float = 1.0
    rql_pct: float = 5.0


@app.post("/api/quality/acceptance-sampling")
def api_acceptance_sampling(req: AcceptanceSamplingRequest) -> dict[str, Any]:
    return acceptance_sampling_attributes(
        req.lot_size, req.sample_size, req.acceptance_number, aql_pct=req.aql_pct, rql_pct=req.rql_pct
    )


class RareEventChartRequest(BaseModel):
    variable_name: str
    values: list[Any]
    chart_kind: Literal["G", "T"] = "G"
    historical_param: float | None = None


@app.post("/api/spc/rare-event")
def api_rare_event_chart(req: RareEventChartRequest) -> dict[str, Any]:
    return rare_event_chart(
        req.values, req.variable_name, chart_kind=req.chart_kind, historical_param=req.historical_param
    )


class LaneyAttributeRequest(BaseModel):
    variable_name: str
    counts: list[Any]
    chart_kind: Literal["Laney-P", "Laney-U"] = "Laney-P"
    sample_size: int | None = None
    sample_sizes_col: list[Any] | None = None
    historical_param: float | None = None
    enabled_tests: list[int] = Field(default_factory=lambda: [1, 2, 3, 4])
    nelson_k: dict[int, float] | None = None


@app.post("/api/spc/laney-attribute")
def api_laney_attribute(req: LaneyAttributeRequest) -> dict[str, Any]:
    return laney_attribute_chart(
        req.counts,
        req.variable_name,
        chart_kind=req.chart_kind,
        sample_size=req.sample_size,
        sample_sizes_col=req.sample_sizes_col,
        historical_param=req.historical_param,
        enabled_tests=req.enabled_tests,
        nelson_k=req.nelson_k,
    )


class Type1GageRequest(BaseModel):
    variable_name: str = "Measurement"
    measurements: list[Any]
    reference_value: float
    tolerance: float
    k_percent: float = 20.0
    study_var_multiplier: float = 6.0


@app.post("/api/msa/type1-gage")
def api_type1_gage(req: Type1GageRequest) -> dict[str, Any]:
    return type1_gage_study(
        req.measurements,
        req.reference_value,
        req.tolerance,
        variable_name=req.variable_name,
        k_percent=req.k_percent,
        study_var_multiplier=req.study_var_multiplier,
    )


class GageLinearityBiasRequest(BaseModel):
    references: list[Any]
    measurements: list[Any]
    tolerance: float | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/msa/linearity-bias")
def api_gage_linearity_bias(req: GageLinearityBiasRequest) -> dict[str, Any]:
    return gage_linearity_bias(
        req.references, req.measurements, tolerance=req.tolerance, confidence=req.confidence
    )


class AttributeAgreementRequest(BaseModel):
    assessments: list[Any]
    samples: list[Any]
    appraisers: list[Any]
    standards: list[Any] | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/msa/attribute-agreement")
def api_attribute_agreement(req: AttributeAgreementRequest) -> dict[str, Any]:
    return attribute_agreement_analysis(
        req.assessments, req.samples, req.appraisers, standards=req.standards, confidence=req.confidence
    )


class GageRRNestedRequest(BaseModel):
    measurements: list[Any]
    parts: list[Any]
    operators: list[Any]
    tolerance: float | None = None
    study_var_multiplier: float = 6.0


@app.post("/api/msa/gage-rr-nested")
def api_gage_rr_nested(req: GageRRNestedRequest) -> dict[str, Any]:
    return gage_rr_nested_anova(
        req.measurements,
        req.parts,
        req.operators,
        tolerance=req.tolerance,
        study_var_multiplier=req.study_var_multiplier,
    )


class SignTestRequest(BaseModel):
    variable_name: str
    values: list[Any]
    hypothesized_median: float = 0.0
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    confidence: float = 0.95
    include_plots: bool = False


@app.post("/api/nonparam/sign-test")
def api_sign_test(req: SignTestRequest) -> dict[str, Any]:
    return sign_test_1sample(
        req.values,
        req.variable_name,
        hypothesized_median=req.hypothesized_median,
        alternative=req.alternative,
        confidence=req.confidence,
        include_plots=req.include_plots,
    )


class MoodsMedianRequest(BaseModel):
    samples: list[list[Any]] = Field(default_factory=list)
    labels: list[str] | None = None
    alpha: float = 0.05
    response: list[Any] | None = None
    factor: list[Any] | None = None
    response_name: str = "Response"
    factor_name: str = "Factor"


@app.post("/api/nonparam/moods-median")
def api_moods_median(req: MoodsMedianRequest) -> dict[str, Any]:
    return moods_median_test(
        req.samples,
        labels=req.labels,
        alpha=req.alpha,
        response=req.response,
        factor=req.factor,
        response_name=req.response_name,
        factor_name=req.factor_name,
    )


class FriedmanRequest(BaseModel):
    columns: list[list[Any]] = Field(default_factory=list)
    treatment_labels: list[str] | None = None
    alpha: float = 0.05
    response: list[Any] | None = None
    treatment: list[Any] | None = None
    block: list[Any] | None = None
    response_name: str = "Response"
    treatment_name: str = "Treatment"
    block_name: str = "Block"


@app.post("/api/nonparam/friedman")
def api_friedman(req: FriedmanRequest) -> dict[str, Any]:
    return friedman_test(
        req.columns,
        treatment_labels=req.treatment_labels,
        alpha=req.alpha,
        response=req.response,
        treatment=req.treatment,
        block=req.block,
        response_name=req.response_name,
        treatment_name=req.treatment_name,
        block_name=req.block_name,
    )


class RunsTestRequest(BaseModel):
    variable_name: str
    values: list[Any]
    cutoff: float | None = None
    alpha: float = 0.05


@app.post("/api/nonparam/runs-test")
def api_runs_test(req: RunsTestRequest) -> dict[str, Any]:
    return runs_test(req.values, req.variable_name, cutoff=req.cutoff, alpha=req.alpha)


class TallyRequest(BaseModel):
    variable_name: str
    values: list[Any]


@app.post("/api/tables/tally")
def api_tally(req: TallyRequest) -> dict[str, Any]:
    return tally_variable(req.values, req.variable_name)


class ChiSquareGofRequest(BaseModel):
    variable_name: str = "Observed"
    values: list[Any]
    categories: list[str] | None = None
    expected_proportions: list[float] | None = None
    is_raw: bool = False
    alpha: float = 0.05


@app.post("/api/tables/chi-square-gof")
def api_chi_square_gof(req: ChiSquareGofRequest) -> dict[str, Any]:
    return chi_square_gof(
        req.values,
        categories=req.categories,
        expected_proportions=req.expected_proportions,
        is_raw=req.is_raw,
        variable_name=req.variable_name,
        alpha=req.alpha,
    )


class Equiv1SampleRequest(BaseModel):
    variable_name: str
    values: list[Any]
    lower_bound: float
    upper_bound: float
    target: float = 0.0
    alpha: float = 0.05


@app.post("/api/equivalence/one-sample")
def api_equiv_1sample(req: Equiv1SampleRequest) -> dict[str, Any]:
    return equivalence_tost_1sample(
        req.values,
        req.variable_name,
        req.lower_bound,
        req.upper_bound,
        target=req.target,
        alpha=req.alpha,
    )


class Equiv2SampleRequest(BaseModel):
    sample1: list[Any]
    sample2: list[Any]
    lower_bound: float
    upper_bound: float
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    alpha: float = 0.05
    equal_var: bool = False


@app.post("/api/equivalence/two-sample")
def api_equiv_2sample(req: Equiv2SampleRequest) -> dict[str, Any]:
    return equivalence_tost_2sample(
        req.sample1,
        req.sample2,
        req.lower_bound,
        req.upper_bound,
        label1=req.label1,
        label2=req.label2,
        alpha=req.alpha,
        equal_var=req.equal_var,
    )


class EquivPairedRequest(BaseModel):
    sample1: list[Any]
    sample2: list[Any]
    lower_bound: float
    upper_bound: float
    label1: str = "Sample 1"
    label2: str = "Sample 2"
    alpha: float = 0.05


@app.post("/api/equivalence/paired")
def api_equiv_paired(req: EquivPairedRequest) -> dict[str, Any]:
    return equivalence_tost_paired(
        req.sample1,
        req.sample2,
        req.lower_bound,
        req.upper_bound,
        label1=req.label1,
        label2=req.label2,
        alpha=req.alpha,
    )


class TrendAnalysisRequest(BaseModel):
    variable_name: str
    values: list[Any]
    model: Literal["linear", "quadratic", "exponential"] = "linear"
    forecast_horizon: int = 0


@app.post("/api/timeseries/trend")
def api_ts_trend(req: TrendAnalysisRequest) -> dict[str, Any]:
    return trend_analysis(req.values, req.variable_name, model=req.model, forecast_horizon=req.forecast_horizon)


class MovingAverageRequest(BaseModel):
    variable_name: str
    values: list[Any]
    window: int = 3
    centered: bool = False
    forecast_horizon: int = 0


@app.post("/api/timeseries/moving-average")
def api_ts_ma(req: MovingAverageRequest) -> dict[str, Any]:
    return moving_average(
        req.values,
        req.variable_name,
        window=req.window,
        centered=req.centered,
        forecast_horizon=req.forecast_horizon,
    )


class SingleExpRequest(BaseModel):
    variable_name: str
    values: list[Any]
    weight: float | None = None
    forecast_horizon: int = 0


@app.post("/api/timeseries/single-exp")
def api_ts_ses(req: SingleExpRequest) -> dict[str, Any]:
    return single_exp_smoothing(
        req.values, req.variable_name, weight=req.weight, forecast_horizon=req.forecast_horizon
    )


class DoubleExpRequest(BaseModel):
    variable_name: str
    values: list[Any]
    level_weight: float | None = None
    trend_weight: float | None = None
    forecast_horizon: int = 0


@app.post("/api/timeseries/double-exp")
def api_ts_des(req: DoubleExpRequest) -> dict[str, Any]:
    return double_exp_smoothing(
        req.values,
        req.variable_name,
        level_weight=req.level_weight,
        trend_weight=req.trend_weight,
        forecast_horizon=req.forecast_horizon,
    )


class AcfPacfRequest(BaseModel):
    variable_name: str
    values: list[Any]
    max_lag: int | None = None


@app.post("/api/timeseries/acf-pacf")
def api_ts_acf_pacf(req: AcfPacfRequest) -> dict[str, Any]:
    return acf_pacf(req.values, req.variable_name, max_lag=req.max_lag)


class AdfRequest(BaseModel):
    variable_name: str
    values: list[Any]
    regression: Literal["c", "ct", "n"] = "c"
    alpha: float = 0.05


@app.post("/api/timeseries/adf")
def api_ts_adf(req: AdfRequest) -> dict[str, Any]:
    return adf_stationarity_test(req.values, req.variable_name, regression=req.regression, alpha=req.alpha)


class PcaRequest(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    standardize: bool = True


@app.post("/api/multivariate/pca")
def api_mv_pca(req: PcaRequest) -> dict[str, Any]:
    return pca_analysis(req.columns, req.labels, standardize=req.standardize)


class KMeansRequest(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    n_clusters: int = 3
    standardize: bool = True


@app.post("/api/multivariate/kmeans")
def api_mv_kmeans(req: KMeansRequest) -> dict[str, Any]:
    return kmeans_cluster(req.columns, req.labels, n_clusters=req.n_clusters, standardize=req.standardize)


class WeibullLifeRequest(BaseModel):
    variable_name: str = "Failure Time"
    times: list[Any]
    censor: list[Any] | None = None
    confidence: float = 0.95


@app.post("/api/reliability/weibull")
def api_rel_weibull(req: WeibullLifeRequest) -> dict[str, Any]:
    return weibull_life_analysis(
        req.times, censor=req.censor, variable_name=req.variable_name, confidence=req.confidence
    )


class TaguchiDesignRequest(BaseModel):
    array_name: Literal["L4", "L8", "L9", "L12", "L16", "L18", "L27", "L32"]
    factor_names: list[str] | None = None
    n_factors: int | None = None


@app.post("/api/doe/taguchi-create")
def api_doe_taguchi_create(req: TaguchiDesignRequest) -> dict[str, Any]:
    return create_taguchi_design(req.array_name, factor_names=req.factor_names, n_factors=req.n_factors)


class TaguchiAnalyzeRequest(BaseModel):
    factor_columns: list[list[Any]]
    factor_names: list[str]
    response_columns: list[list[Any]]
    goal: Literal["larger_is_better", "smaller_is_better", "nominal_is_best"] = "larger_is_better"


@app.post("/api/doe/taguchi-analyze")
def api_doe_taguchi_analyze(req: TaguchiAnalyzeRequest) -> dict[str, Any]:
    return analyze_taguchi_snr(req.factor_columns, req.factor_names, req.response_columns, goal=req.goal)


class SampleSizeEstRequest(BaseModel):
    parameter: Literal["Mean", "Proportion"]
    margin_of_error: float
    confidence: float = 0.95
    planning_stdev: float | None = None
    planning_proportion: float = 0.5


@app.post("/api/power/estimation")
def api_power_estimation(req: SampleSizeEstRequest) -> dict[str, Any]:
    return sample_size_estimation(
        req.parameter,
        req.margin_of_error,
        confidence=req.confidence,
        planning_stdev=req.planning_stdev,
        planning_proportion=req.planning_proportion,
    )


class PowerSampleSizeRequest(BaseModel):
    test_type: Literal[
        "1-Sample Z",
        "1-Sample t",
        "2-Sample t",
        "Paired t",
        "1-Proportion",
        "2-Proportions",
        "One-Way ANOVA",
    ]
    effects: list[float]
    alpha: float = 0.05
    stdev: float | None = None
    sample_sizes: list[int] | None = None
    target_powers: list[float] | None = None
    baseline_proportion: float | None = None
    n_levels: int | None = None


@app.post("/api/power/calculate")
def api_power_calculate(req: PowerSampleSizeRequest) -> dict[str, Any]:
    return power_sample_size(
        req.test_type,
        req.effects,
        alpha=req.alpha,
        stdev=req.stdev,
        sample_sizes=req.sample_sizes,
        target_powers=req.target_powers,
        baseline_proportion=req.baseline_proportion,
        n_levels=req.n_levels,
    )


class GlmRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    factor_names: list[str]
    factor_columns: list[list[Any]]
    covariate_names: list[str] = Field(default_factory=list)
    covariate_columns: list[list[Any]] = Field(default_factory=list)
    include_interactions: bool = False
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)
    random_factors: list[str] = Field(default_factory=list)
    tukey_factors: list[str] = Field(default_factory=list)


@app.post("/api/anova/glm")
def api_anova_glm(req: GlmRequest) -> dict[str, Any]:
    return glm_anova(
        req.response,
        req.factor_columns,
        req.factor_names,
        response_name=req.response_name,
        covariate_columns=req.covariate_columns,
        covariate_names=req.covariate_names,
        include_interactions=req.include_interactions,
        confidence=req.confidence,
        random_factors=req.random_factors,
        tukey_factors=req.tukey_factors,
    )


class NestedAnovaRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    factor_names: list[str]
    factor_columns: list[list[Any]]


@app.post("/api/anova/nested")
def api_anova_nested(req: NestedAnovaRequest) -> dict[str, Any]:
    return nested_anova(
        req.response, req.factor_columns, req.factor_names, response_name=req.response_name
    )


class ManovaContrastRule(BaseModel):
    name: str = "Custom Contrast"
    factor: str
    matrix: list[list[float]]


class ManovaRequest(BaseModel):
    response_names: list[str]
    response_columns: list[list[Any]]
    factor_names: list[str]
    factor_columns: list[list[Any]]
    include_interactions: bool = False
    contrasts: list[ManovaContrastRule] = Field(default_factory=list)


@app.post("/api/anova/manova")
def api_anova_manova(req: ManovaRequest) -> dict[str, Any]:
    return manova_analysis(
        req.response_columns,
        req.response_names,
        req.factor_columns,
        req.factor_names,
        include_interactions=req.include_interactions,
        contrasts=[c.model_dump() for c in req.contrasts],
    )


class OrdinalLogisticRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    predictor_names: list[str]
    predictors: list[list[Any]]
    link: Literal["logit", "probit", "cloglog"] = "logit"
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/regression/ordinal-logistic")
def api_ordinal_logistic(req: OrdinalLogisticRequest) -> dict[str, Any]:
    return ordinal_logistic_regression(
        req.response,
        req.predictors,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        link=req.link,
        confidence=req.confidence,
    )


class NominalLogisticRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    predictor_names: list[str]
    predictors: list[list[Any]]
    reference_level: str | None = None
    confidence: float = Field(default=0.95, ge=0.5, lt=1.0)


@app.post("/api/regression/nominal-logistic")
def api_nominal_logistic(req: NominalLogisticRequest) -> dict[str, Any]:
    return nominal_logistic_regression(
        req.response,
        req.predictors,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        reference_level=req.reference_level,
        confidence=req.confidence,
    )


class OrthogonalRegressionRequest(BaseModel):
    x_name: str = "X"
    y_name: str = "Y"
    x_values: list[Any]
    y_values: list[Any]
    error_variance_ratio: float = 1.0
    confidence: float = 0.95


@app.post("/api/regression/orthogonal")
def api_orthogonal_regression(req: OrthogonalRegressionRequest) -> dict[str, Any]:
    return orthogonal_regression(
        req.x_values,
        req.y_values,
        x_name=req.x_name,
        y_name=req.y_name,
        error_variance_ratio=req.error_variance_ratio,
        confidence=req.confidence,
    )


class PlsRegressionRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    predictor_names: list[str]
    predictors: list[list[Any]]
    n_components: int | None = None
    standardize: bool = True


@app.post("/api/regression/pls")
def api_pls_regression(req: PlsRegressionRequest) -> dict[str, Any]:
    return pls_regression(
        req.response,
        req.predictors,
        response_name=req.response_name,
        predictor_names=req.predictor_names,
        n_components=req.n_components,
        standardize=req.standardize,
    )


class ArimaSarimaRequest(BaseModel):
    variable_name: str
    values: list[Any]
    p: int = 1
    d: int = 0
    q: int = 0
    P: int = 0
    D: int = 0
    Q: int = 0
    s: int = 0
    include_constant: bool = True
    forecast_horizon: int = 0
    confidence: float = 0.95


@app.post("/api/timeseries/arima")
def api_ts_arima(req: ArimaSarimaRequest) -> dict[str, Any]:
    return arima_sarima(
        req.values,
        req.variable_name,
        p=req.p,
        d=req.d,
        q=req.q,
        P=req.P,
        D=req.D,
        Q=req.Q,
        s=req.s,
        include_constant=req.include_constant,
        forecast_horizon=req.forecast_horizon,
        confidence=req.confidence,
    )


class WintersRequest(BaseModel):
    variable_name: str
    values: list[Any]
    seasonal_period: int
    seasonal_type: Literal["add", "mul"] = "add"
    level_weight: float | None = None
    trend_weight: float | None = None
    seasonal_weight: float | None = None
    forecast_horizon: int = 0


@app.post("/api/timeseries/winters")
def api_ts_winters(req: WintersRequest) -> dict[str, Any]:
    return winters_smoothing(
        req.values,
        req.variable_name,
        seasonal_period=req.seasonal_period,
        seasonal_type=req.seasonal_type,
        level_weight=req.level_weight,
        trend_weight=req.trend_weight,
        seasonal_weight=req.seasonal_weight,
        forecast_horizon=req.forecast_horizon,
    )


class SeasonalDecompositionRequest(BaseModel):
    variable_name: str
    values: list[Any]
    seasonal_period: int
    model: Literal["additive", "multiplicative"] = "additive"


@app.post("/api/timeseries/decomposition")
def api_ts_decomposition(req: SeasonalDecompositionRequest) -> dict[str, Any]:
    return seasonal_decomposition(
        req.values,
        req.variable_name,
        seasonal_period=req.seasonal_period,
        model=req.model,
    )


class CcfRequest(BaseModel):
    x_name: str = "X"
    y_name: str = "Y"
    x_values: list[Any]
    y_values: list[Any]
    max_lag: int | None = None


@app.post("/api/timeseries/ccf")
def api_ts_ccf(req: CcfRequest) -> dict[str, Any]:
    return cross_correlation_ccf(
        req.x_values,
        req.y_values,
        x_name=req.x_name,
        y_name=req.y_name,
        max_lag=req.max_lag,
    )


class HotellingT2Request(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    subgroup_col: list[Any] | None = None
    alpha: float = 0.0027


@app.post("/api/spc/hotelling-t2")
def api_hotelling_t2(req: HotellingT2Request) -> dict[str, Any]:
    return hotelling_t2_chart(
        req.columns, req.labels, subgroup_col=req.subgroup_col, alpha=req.alpha
    )


class Crossover2x2Request(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    subject: list[Any]
    period: list[Any]
    sequence: list[Any]
    treatment: list[Any]
    lower_bound: float
    upper_bound: float
    alpha: float = 0.05


@app.post("/api/equivalence/crossover-2x2")
def api_crossover_2x2(req: Crossover2x2Request) -> dict[str, Any]:
    return equivalence_tost_2x2_crossover(
        req.response,
        req.subject,
        req.period,
        req.sequence,
        req.treatment,
        req.lower_bound,
        req.upper_bound,
        alpha=req.alpha,
        response_name=req.response_name,
    )


class FactorAnalysisRequest(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    n_factors: int | None = None
    method: Literal["pc", "ml"] = "pc"
    rotation: Literal["none", "varimax", "quartimax"] = "varimax"


@app.post("/api/multivariate/factor")
def api_mv_factor(req: FactorAnalysisRequest) -> dict[str, Any]:
    return factor_analysis(
        req.columns, req.labels, n_factors=req.n_factors, method=req.method, rotation=req.rotation
    )


class DiscriminantAnalysisRequest(BaseModel):
    group_name: str = "Group"
    group_col: list[Any]
    predictor_names: list[str]
    predictor_columns: list[list[Any]]
    method: Literal["linear", "quadratic"] = "linear"


@app.post("/api/multivariate/discriminant")
def api_mv_discriminant(req: DiscriminantAnalysisRequest) -> dict[str, Any]:
    return discriminant_analysis(
        req.group_col,
        req.predictor_columns,
        predictor_names=req.predictor_names,
        group_name=req.group_name,
        method=req.method,
    )


class CorrespondenceRequest(BaseModel):
    rows_name: str = "Rows"
    cols_name: str = "Columns"
    rows_col: list[Any]
    cols_col: list[Any]
    counts_col: list[Any] | None = None


@app.post("/api/multivariate/correspondence")
def api_mv_correspondence(req: CorrespondenceRequest) -> dict[str, Any]:
    return correspondence_analysis(
        req.rows_col,
        req.cols_col,
        rows_name=req.rows_name,
        cols_name=req.cols_name,
        counts_col=req.counts_col,
    )


class VariableClusterRequest(BaseModel):
    columns: list[list[Any]]
    labels: list[str]
    distance: Literal["abs_corr", "corr"] = "abs_corr"
    linkage_method: Literal["average", "complete", "single", "ward"] = "average"
    n_clusters: int = 2


@app.post("/api/multivariate/variable-cluster")
def api_mv_variable_cluster(req: VariableClusterRequest) -> dict[str, Any]:
    return variable_clustering(
        req.columns,
        req.labels,
        distance=req.distance,
        linkage_method=req.linkage_method,
        n_clusters=req.n_clusters,
    )


class CoxPhRequest(BaseModel):
    time_name: str = "Time"
    times: list[Any]
    censor: list[Any] | None = None
    predictor_names: list[str]
    predictors: list[list[Any]]
    ties: Literal["breslow", "efron"] = "breslow"
    confidence: float = 0.95


@app.post("/api/reliability/cox")
def api_rel_cox(req: CoxPhRequest) -> dict[str, Any]:
    return cox_ph_regression(
        req.times,
        req.predictors,
        censor=req.censor,
        time_name=req.time_name,
        predictor_names=req.predictor_names,
        ties=req.ties,
        confidence=req.confidence,
    )


class ProbitRequest(BaseModel):
    stress_name: str = "Stress"
    stress: list[Any]
    events: list[Any]
    trials: list[Any] | None = None
    confidence: float = 0.95


@app.post("/api/reliability/probit")
def api_rel_probit(req: ProbitRequest) -> dict[str, Any]:
    return probit_analysis(
        req.stress,
        req.events,
        trials=req.trials,
        stress_name=req.stress_name,
        confidence=req.confidence,
    )


class LifeRegressionRequest(BaseModel):
    time_name: str = "Failure Time"
    times: list[Any]
    censor: list[Any] | None = None
    predictor_names: list[str]
    predictors: list[list[Any]]
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull"
    confidence: float = 0.95


@app.post("/api/reliability/life-regression")
def api_rel_life_reg(req: LifeRegressionRequest) -> dict[str, Any]:
    return regression_life_data(
        req.times,
        req.predictors,
        censor=req.censor,
        time_name=req.time_name,
        predictor_names=req.predictor_names,
        distribution=req.distribution,
        confidence=req.confidence,
    )


class AltRequest(BaseModel):
    time_name: str = "Failure Time"
    stress_name: str = "Stress"
    times: list[Any]
    stress: list[Any]
    use_stress: float
    censor: list[Any] | None = None
    relationship: Literal["arrhenius", "power", "linear"] = "arrhenius"
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull"
    confidence: float = 0.95


@app.post("/api/reliability/alt")
def api_rel_alt(req: AltRequest) -> dict[str, Any]:
    return accelerated_life_testing(
        req.times,
        req.stress,
        req.use_stress,
        censor=req.censor,
        time_name=req.time_name,
        stress_name=req.stress_name,
        relationship=req.relationship,
        distribution=req.distribution,
        confidence=req.confidence,
    )


class WarrantyRequest(BaseModel):
    time_name: str = "Age / Cycles"
    times: list[Any]
    censor: list[Any] | None = None
    units_at_risk: int
    warranty_periods: int
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull"
    cost_per_failure: float | None = None
    confidence: float = 0.95


@app.post("/api/reliability/warranty")
def api_rel_warranty(req: WarrantyRequest) -> dict[str, Any]:
    return warranty_analysis(
        req.times,
        req.units_at_risk,
        req.warranty_periods,
        censor=req.censor,
        distribution=req.distribution,
        cost_per_failure=req.cost_per_failure,
        time_name=req.time_name,
        confidence=req.confidence,
    )


class MixtureCreateRequest(BaseModel):
    component_names: list[str]
    design_kind: Literal["simplex-lattice", "simplex-centroid"] = "simplex-centroid"
    lattice_degree: int = 2
    total_amount: float = 1.0
    replicates: int = 1
    augment_axial: bool = False
    center_points: int = 0
    randomize: bool = False
    seed: int | None = None


@app.post("/api/doe/create-mixture")
def api_doe_create_mixture(req: MixtureCreateRequest) -> dict[str, Any]:
    return create_mixture_design(
        req.component_names,
        design_kind=req.design_kind,
        lattice_degree=req.lattice_degree,
        total_amount=req.total_amount,
        replicates=req.replicates,
        augment_axial=req.augment_axial,
        center_points=req.center_points,
        randomize=req.randomize,
        seed=req.seed,
    )


class MixtureAnalyzeRequest(BaseModel):
    response_name: str = "Response"
    response: list[Any]
    component_names: list[str]
    components: list[list[Any]]
    model: Literal["linear", "quadratic", "special-cubic", "full-cubic"] = "quadratic"
    optimize_goal: Literal["none", "maximize", "minimize", "target"] = "maximize"
    optimize_target: float | None = None
    confidence: float = 0.95


@app.post("/api/doe/analyze-mixture")
def api_doe_analyze_mixture(req: MixtureAnalyzeRequest) -> dict[str, Any]:
    return analyze_mixture_design(
        req.response,
        req.components,
        req.component_names,
        response_name=req.response_name,
        model=req.model,
        optimize_goal=req.optimize_goal,
        optimize_target=req.optimize_target,
        confidence=req.confidence,
    )


class OptimalDoeRequest(BaseModel):
    factor_names: list[str]
    lows: list[float]
    highs: list[float]
    n_runs: int
    model: Literal["linear", "interactions", "quadratic"] = "interactions"
    constraints: list[dict[str, Any]] = Field(default_factory=list)
    seed: int | None = 42


@app.post("/api/doe/create-optimal")
def api_doe_create_optimal(req: OptimalDoeRequest) -> dict[str, Any]:
    return create_optimal_doe(
        req.factor_names,
        req.lows,
        req.highs,
        req.n_runs,
        model=req.model,
        constraints=req.constraints,
        seed=req.seed,
    )


class StemLeafRequest(BaseModel):
    values: list[Any]
    variable_name: str = "Data"
    increment: float | None = None


@app.post("/api/graph/stem-and-leaf")
def api_graph_stem_leaf(req: StemLeafRequest) -> dict[str, Any]:
    return compute_stem_and_leaf(req.values, req.variable_name, req.increment)


class ProbPlotSuiteRequest(BaseModel):
    values: list[Any]
    variable_name: str = "Data"
    distribution: Literal[
        "normal",
        "weibull",
        "weibull_3p",
        "lognormal",
        "lognormal_3p",
        "exponential",
        "exponential_2p",
        "gamma",
        "gamma_3p",
        "logistic",
        "loglogistic",
        "loglogistic_3p",
        "smallest_extreme_value",
        "largest_extreme_value",
    ] = "normal"
    confidence: float = 0.95


@app.post("/api/graph/probability-plot-suite")
def api_graph_prob_plot_suite(req: ProbPlotSuiteRequest) -> dict[str, Any]:
    return compute_multi_probability_plot(
        req.values,
        req.variable_name,
        distribution=req.distribution,
        confidence=req.confidence,
    )


class ProbDistPlotRequest(BaseModel):
    distribution: str = "normal"
    params: dict[str, Any] = Field(default_factory=dict)
    shade_mode: Literal["x", "probability"] = "probability"
    tail: Literal["left", "right", "both", "middle"] = "right"
    x1: float | None = None
    x2: float | None = None
    prob: float | None = 0.05
    view_mode: Literal["single", "probability", "vary_params", "two_distributions"] = "probability"
    compare_params: list[dict[str, Any]] | None = None
    second_distribution: str | None = None
    second_params: dict[str, Any] | None = None
    curve_mode: Literal["pdf", "cdf"] = "pdf"
    x_min: float | None = None
    x_max: float | None = None


@app.post("/api/graph/probability-distribution")
def api_graph_prob_dist(req: ProbDistPlotRequest) -> dict[str, Any]:
    return compute_probability_distribution_plot(
        req.distribution,
        req.params,
        shade_mode=req.shade_mode,
        tail=req.tail,
        x1=req.x1,
        x2=req.x2,
        prob=req.prob,
        view_mode=req.view_mode,
        compare_params=req.compare_params,
        second_distribution=req.second_distribution,
        second_params=req.second_params,
        curve_mode=req.curve_mode,
        x_min_override=req.x_min,
        x_max_override=req.x_max,
    )


class ContourGridRequest(BaseModel):
    xs: list[Any]
    ys: list[Any]
    zs: list[Any]
    grid_size: int = 28
    method: Literal["tps", "linear"] = "tps"


@app.post("/api/graph/contour-grid")
def api_graph_contour_grid(req: ContourGridRequest) -> dict[str, Any]:
    return compute_contour_grid(req.xs, req.ys, req.zs, grid_size=req.grid_size, method=req.method)


class CorrelogramRequest(BaseModel):
    columns: list[dict[str, Any]]
    cluster_order: bool = True


@app.post("/api/graph/correlogram")
def api_graph_correlogram(req: CorrelogramRequest) -> dict[str, Any]:
    return compute_correlogram(req.columns, cluster_order=req.cluster_order)


from backend.workspace_routes import workspace_router

app.include_router(workspace_router)

# Serve built React bundle when running standalone, hosted, or PyInstaller-packaged
_BASE_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
_DIST_DIR = next(
    (candidate for candidate in (_BASE_DIR / "frontend" / "dist", _BASE_DIR / "web_dist") if candidate.exists()),
    None,
)
if _DIST_DIR is not None:
    app.mount("/", StaticFiles(directory=str(_DIST_DIR), html=True), name="frontend")
