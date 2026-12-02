"""FastAPI routes exposing Minitab Workspace parity features (/api/workspace/*)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from stat_engine.core.validation import ValidationError
from stat_engine.workspace.formulas import (
    compute_aiag_vda_ap,
    compute_fmea_rpn,
    compute_process_map_metrics,
    compute_vsm_metrics,
    lookup_triz_contradiction,
)
from stat_engine.workspace.monte_carlo import (
    optimize_parameters,
    run_monte_carlo,
    run_sensitivity,
    suggest_distribution,
)
from stat_engine.workspace.template_catalog import (
    evaluate_form_document,
    get_workspace_catalog,
)

workspace_router = APIRouter(prefix="/api/workspace", tags=["workspace"])


class FormEvalRequest(BaseModel):
    template_id: str
    values: dict[str, Any] = Field(default_factory=dict)


class FmeaScoreRequest(BaseModel):
    severity: int = Field(ge=1, le=10)
    occurrence: int = Field(ge=1, le=10)
    detection: int = Field(ge=1, le=10)


class TrizLookupRequest(BaseModel):
    improving_id: int = Field(ge=1, le=39)
    worsening_id: int = Field(ge=1, le=39)


class VsmComputeRequest(BaseModel):
    customer_demand_per_day: float = Field(ge=0.0)
    available_production_seconds: float = Field(ge=0.0)
    steps: list[dict[str, Any]] = Field(default_factory=list)


class ProcessMapMetricsRequest(BaseModel):
    shapes: list[dict[str, Any]] = Field(default_factory=list)


class SuggestDistRequest(BaseModel):
    values: list[float]


class MonteCarloRunRequest(BaseModel):
    inputs: list[dict[str, Any]]
    outputs: list[dict[str, Any]]
    n_trials: int = Field(default=50_000, ge=100, le=200_000)
    seed: int | None = None


class MonteCarloOptimizeRequest(BaseModel):
    inputs: list[dict[str, Any]]
    outputs: list[dict[str, Any]]
    controllable_bounds: list[dict[str, Any]]
    goal: str = "minimize_oos"
    n_trials: int = Field(default=10_000, ge=500, le=25_000)
    seed: int | None = None


class MonteCarloSensitivityRequest(BaseModel):
    inputs: list[dict[str, Any]]
    outputs: list[dict[str, Any]]
    n_trials: int = Field(default=25_000, ge=500, le=50_000)
    seed: int | None = None


@workspace_router.get("/catalog")
def api_workspace_catalog() -> dict[str, Any]:
    """Return all 9 Roadmaps, 17 Diagram definitions, 118 Form schemas, & TRIZ parameters."""
    return get_workspace_catalog()


@workspace_router.post("/forms/evaluate")
def api_workspace_evaluate_form(req: FormEvalRequest) -> dict[str, Any]:
    """Evaluate formulas and domain summaries (Kano, QFD, Force Field, Kanban, FMEA) deterministically."""
    try:
        return evaluate_form_document(req.template_id, req.values)
    except (ValueError, ValidationError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@workspace_router.post("/fmea/score")
def api_workspace_fmea_score(req: FmeaScoreRequest) -> dict[str, Any]:
    """Return exact Traditional RPN and AIAG-VDA 2019 Action Priority ('H'/'M'/'L')."""
    try:
        return {
            "rpn": compute_fmea_rpn(req.severity, req.occurrence, req.detection),
            "action_priority": compute_aiag_vda_ap(req.severity, req.occurrence, req.detection),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@workspace_router.post("/triz/lookup")
def api_workspace_triz_lookup(req: TrizLookupRequest) -> dict[str, Any]:
    """Lookup TRIZ contradiction matrix principles for (improving_id, worsening_id)."""
    try:
        return lookup_triz_contradiction(req.improving_id, req.worsening_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@workspace_router.post("/vsm/compute")
def api_workspace_vsm_compute(req: VsmComputeRequest) -> dict[str, Any]:
    """Compute VSM Takt Time, Sawtooth timeline VA/Lead Time, PCE %, and bottlenecks."""
    try:
        return compute_vsm_metrics(
            req.customer_demand_per_day,
            req.available_production_seconds,
            req.steps,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@workspace_router.post("/process-map/metrics")
def api_workspace_process_metrics(req: ProcessMapMetricsRequest) -> dict[str, Any]:
    """Aggregate Process Flow RTY, Cycle Time, VA %, FTE, and bottleneck step."""
    return compute_process_map_metrics(req.shapes)


@workspace_router.post("/monte-carlo/suggest-dist")
def api_workspace_mc_suggest(req: SuggestDistRequest) -> dict[str, Any]:
    """Fit candidate probability distributions ranked by AIC / KS test."""
    try:
        return suggest_distribution(req.values)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@workspace_router.post("/monte-carlo/simulate")
def api_workspace_mc_simulate(req: MonteCarloRunRequest) -> dict[str, Any]:
    """Run batched PCG64 Monte Carlo simulation with capability metrics."""
    try:
        return run_monte_carlo(req.inputs, req.outputs, n_trials=req.n_trials, seed=req.seed)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@workspace_router.post("/monte-carlo/optimize")
def api_workspace_mc_optimize(req: MonteCarloOptimizeRequest) -> dict[str, Any]:
    """Run CRN Parameter Optimization across controllable X [low, high] bounds."""
    try:
        return optimize_parameters(
            req.inputs,
            req.outputs,
            req.controllable_bounds,
            goal=req.goal,
            n_trials=req.n_trials,
            seed=req.seed,
        )
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@workspace_router.post("/monte-carlo/sensitivity")
def api_workspace_mc_sensitivity(req: MonteCarloSensitivityRequest) -> dict[str, Any]:
    """Run variation sweep (0.5x..1.5x StDev) and Spearman variance contribution analysis."""
    try:
        return run_sensitivity(req.inputs, req.outputs, n_trials=req.n_trials, seed=req.seed)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
