import { getStat, postStat } from "../utils/api";
import { WorkspaceCatalogResponse } from "./types";

let _catalogCache: WorkspaceCatalogResponse | null = null;

export async function fetchWorkspaceCatalog(): Promise<WorkspaceCatalogResponse> {
  if (_catalogCache) return _catalogCache;
  const res = await getStat<WorkspaceCatalogResponse>("/api/workspace/catalog");
  _catalogCache = res;
  return res;
}

export async function evaluateWorkspaceForm(
  templateId: string,
  values: Record<string, unknown>
): Promise<{ template_id: string; values: Record<string, unknown>; derived: Record<string, unknown> }> {
  return postStat("/api/workspace/forms/evaluate", {
    template_id: templateId,
    values,
  });
}

export async function scoreFmeaItem(
  severity: number,
  occurrence: number,
  detection: number
): Promise<{ rpn: number; action_priority: "H" | "M" | "L" }> {
  return postStat("/api/workspace/fmea/score", {
    severity,
    occurrence,
    detection,
  });
}

export async function lookupTrizContradiction(
  improvingId: number,
  worseningId: number
): Promise<{
  improving: { id: number; name: string };
  worsening: { id: number; name: string };
  match_type: string;
  principles: { id: number; name: string; description: string }[];
  note?: string;
}> {
  return postStat("/api/workspace/triz/lookup", {
    improving_id: improvingId,
    worsening_id: worseningId,
  });
}

export async function computeVsmBackend(
  customerDemandPerDay: number,
  availableProductionSeconds: number,
  steps: Record<string, unknown>[]
): Promise<{
  takt_time_sec: number;
  total_va_sec: number;
  total_ct_sec: number;
  total_wait_sec: number;
  total_lead_sec: number;
  pce_pct: number;
  bottleneck_steps: string[];
  timeline_segments: Record<string, unknown>[];
}> {
  return postStat("/api/workspace/vsm/compute", {
    customer_demand_per_day: customerDemandPerDay,
    available_production_seconds: availableProductionSeconds,
    steps,
  });
}

export async function suggestMcDistribution(values: number[]): Promise<{
  n: number;
  best: { distribution: string; params: Record<string, number>; aic: number };
  candidates: { distribution: string; label?: string; params: Record<string, number>; aic: number; ks_pvalue: number }[];
}> {
  return postStat("/api/workspace/monte-carlo/suggest-dist", { values });
}

export async function runMonteCarloSim(payload: {
  inputs: Record<string, unknown>[];
  outputs: Record<string, unknown>[];
  n_trials: number;
  seed?: number | null;
}): Promise<Record<string, unknown>> {
  return postStat("/api/workspace/monte-carlo/simulate", payload);
}

export async function optimizeMonteCarlo(payload: {
  inputs: Record<string, unknown>[];
  outputs: Record<string, unknown>[];
  controllable_bounds: Record<string, unknown>[];
  goal: string;
  n_trials: number;
  seed?: number | null;
}): Promise<Record<string, unknown>> {
  return postStat("/api/workspace/monte-carlo/optimize", payload);
}

export async function runMonteCarloSensitivity(payload: {
  inputs: Record<string, unknown>[];
  outputs: Record<string, unknown>[];
  n_trials: number;
  seed?: number | null;
}): Promise<Record<string, unknown>> {
  return postStat("/api/workspace/monte-carlo/sensitivity", payload);
}
