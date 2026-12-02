export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let _fallbackSessionId: string | null = null;

export function getClientSessionId(): string {
  const key = "sixsigma-session-id";
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `ss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, created);
    return created;
  } catch {
    if (!_fallbackSessionId) {
      _fallbackSessionId = `ss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
    return _fallbackSessionId;
  }
}

export async function getStat<TResponse>(endpoint: string): Promise<TResponse> {
  const res = await fetch(endpoint, {
    method: "GET",
    headers: { "X-SixSigma-Session": getClientSessionId() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : `Request failed with status ${res.status}`;
    throw new ApiError(res.status, detail);
  }
  return data as TResponse;
}

export async function postStat<TResponse>(
  endpoint: string,
  body: Record<string, unknown>
): Promise<TResponse> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SixSigma-Session": getClientSessionId(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d: { msg?: string }) => d.msg ?? JSON.stringify(d)).join("; ")
          : `Request failed with status ${res.status}`;
    throw new ApiError(res.status, detail);
  }
  return data as TResponse;
}

export interface ImportedColSpec {
  id: string;
  name: string;
  type: "numeric" | "text" | "date";
  values: unknown[];
}

export interface InspectFileResponse {
  filename: string;
  sheets: { name: string; rows: number; cols: number }[];
  active_sheet: string;
  raw_rows: string[][];
  preview_columns: ImportedColSpec[];
}

export interface ImportFileResponse {
  worksheet_name: string;
  columns: ImportedColSpec[];
  worksheets?: { worksheet_name: string; columns: ImportedColSpec[] }[];
}

export async function inspectWorksheetFile(
  file: File,
  opts?: {
    sheetName?: string;
    headerRow?: number;
    dataStartRow?: number;
    typeOverrides?: Record<string, string>;
  }
): Promise<InspectFileResponse> {
  const form = new FormData();
  form.append("file", file);
  if (opts?.sheetName) form.append("sheet_name", opts.sheetName);
  if (opts?.headerRow !== undefined) form.append("header_row", String(opts.headerRow));
  if (opts?.dataStartRow !== undefined) form.append("data_start_row", String(opts.dataStartRow));
  if (opts?.typeOverrides) form.append("type_overrides", JSON.stringify(opts.typeOverrides));

  const res = await fetch("/api/io/inspect-file", {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? "File inspection failed.");
  }
  return data;
}

export async function importWorksheetFile(
  file: File,
  opts?: {
    sheetName?: string;
    importAllSheets?: boolean;
    headerRow?: number;
    dataStartRow?: number;
    typeOverrides?: Record<string, string>;
  }
): Promise<ImportFileResponse> {
  const form = new FormData();
  form.append("file", file);
  if (opts?.sheetName) form.append("sheet_name", opts.sheetName);
  if (opts?.importAllSheets) form.append("import_all_sheets", "true");
  if (opts?.headerRow !== undefined) form.append("header_row", String(opts.headerRow));
  if (opts?.dataStartRow !== undefined) form.append("data_start_row", String(opts.dataStartRow));
  if (opts?.typeOverrides) form.append("type_overrides", JSON.stringify(opts.typeOverrides));

  const res = await fetch("/api/io/import-file", {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? "File import failed.");
  }
  return data;
}

export interface StemAndLeafResponse {
  variable: string;
  n: number;
  n_missing: number;
  leaf_unit: number;
  increment: number;
  quartiles: { q1: number; median: number; q3: number };
  stems: {
    stem_label: string;
    bin_start: number;
    leaves: number[];
    count: number;
    depth: string;
    depth_num: number;
    is_median: boolean;
  }[];
  text_lines: string[];
}

export type ProbPlotDistType =
  | "normal"
  | "weibull"
  | "weibull_3p"
  | "lognormal"
  | "lognormal_3p"
  | "exponential"
  | "exponential_2p"
  | "gamma"
  | "gamma_3p"
  | "logistic"
  | "loglogistic"
  | "loglogistic_3p"
  | "smallest_extreme_value"
  | "largest_extreme_value";

export interface ProbPlotSuiteResponse {
  variable: string;
  distribution: ProbPlotDistType;
  n: number;
  n_missing: number;
  params: Record<string, number>;
  anderson_darling: { ad: number; p_value: number | null };
  points: { x: number[]; percent: number[]; z: number[] };
  fit_line: { x: number[]; percent: number[]; z: number[] };
  confidence_bands: { confidence: number; z: number[]; percent: number[]; x_low: number[]; x_high: number[] };
}

export interface ProbDistPlotSeries {
  label: string;
  distribution: string;
  is_discrete: boolean;
  xs: number[];
  ys: number[];
}

export interface ProbDistPlotResponse {
  distribution: string;
  view_mode?: "single" | "probability" | "vary_params" | "two_distributions";
  curve_mode?: "pdf" | "cdf";
  subtitle?: string;
  is_discrete: boolean;
  tail: "left" | "right" | "both" | "middle";
  shaded_prob: number;
  c_low: number | null;
  c_high: number | null;
  mean?: number | null;
  stdev?: number | null;
  xs: number[];
  ys: number[];
  shaded_ys?: (number | null)[];
  shaded_mask?: boolean[];
  extra_series?: ProbDistPlotSeries[];
}

export interface ContourGridResponse {
  x_grid: number[];
  y_grid: number[];
  z_matrix: number[][];
  z_min: number;
  z_max: number;
  levels: number[];
  n_points: number;
}

export interface CorrelogramResponse {
  variables: string[];
  r_matrix: number[][];
  p_matrix: number[][];
  stars: string[][];
}

export const fetchStemAndLeaf = (values: unknown[], variableName: string, increment?: number | null) =>
  postStat<StemAndLeafResponse>("/api/graph/stem-and-leaf", {
    values,
    variable_name: variableName,
    increment: increment ?? null,
  });

export const fetchProbPlotSuite = (
  values: unknown[],
  variableName: string,
  distribution: ProbPlotDistType = "normal",
  confidence = 0.95
) =>
  postStat<ProbPlotSuiteResponse>("/api/graph/probability-plot-suite", {
    values,
    variable_name: variableName,
    distribution,
    confidence,
  });

export const fetchProbDistPlot = (body: {
  distribution: string;
  params: Record<string, unknown>;
  shade_mode?: "x" | "probability";
  tail?: "left" | "right" | "both" | "middle";
  x1?: number | null;
  x2?: number | null;
  prob?: number | null;
  view_mode?: "single" | "probability" | "vary_params" | "two_distributions";
  compare_params?: Record<string, unknown>[];
  second_distribution?: string | null;
  second_params?: Record<string, unknown> | null;
  curve_mode?: "pdf" | "cdf";
  x_min?: number | null;
  x_max?: number | null;
}) => postStat<ProbDistPlotResponse>("/api/graph/probability-distribution", body);

export const fetchContourGrid = (
  xs: unknown[],
  ys: unknown[],
  zs: unknown[],
  gridSize = 28,
  method: "tps" | "linear" = "tps"
) =>
  postStat<ContourGridResponse>("/api/graph/contour-grid", {
    xs,
    ys,
    zs,
    grid_size: gridSize,
    method,
  });

export const fetchCorrelogram = (
  columns: { name: string; values: unknown[] }[],
  clusterOrder = true
) =>
  postStat<CorrelogramResponse>("/api/graph/correlogram", {
    columns,
    cluster_order: clusterOrder,
  });
