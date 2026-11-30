export type ColumnType = "numeric" | "text" | "date";

export interface WorksheetColumn {
  id: string; // e.g., C1, C2
  name: string;
  type: ColumnType;
  values: string[];
}

export interface Worksheet {
  id: string;
  name: string;
  columns: WorksheetColumn[];
  colWidths?: Record<string, number>;
  colDecimals?: Record<string, number>;
  frozenCols?: number;
}

export type AnalysisToolId =
  | "descriptive"
  | "graphical-summary"
  | "one-sample-t"
  | "two-sample-t"
  | "paired-t"
  | "one-proportion"
  | "two-proportion"
  | "one-way-anova"
  | "regression"
  | "mann-whitney"
  | "kruskal-wallis"
  | "wilcoxon"
  | "chi-square"
  | "imr-chart"
  | "xbar-r-chart"
  | "xbar-s-chart"
  | "p-chart"
  | "np-chart"
  | "c-chart"
  | "u-chart"
  | "ewma-chart"
  | "cusum-chart"
  | "identify-dist"
  | "capability-normal"
  | "capability-nonnormal"
  | "capability-sixpack"
  | "gage-rr"
  | "doe-analyze"
  | "probability-plot"
  | "pareto-chart"
  | "histogram"
  | "boxplot"
  | "graph-builder"
  | "one-sample-z"
  | "poisson-rate-1sample"
  | "poisson-rate-2sample"
  | "variance-1sample"
  | "variance-2sample"
  | "correlation"
  | "grubbs-outlier"
  | "poisson-gof"
  | "fitted-line"
  | "binary-logistic"
  | "poisson-regression"
  | "two-way-anova"
  | "equal-variances"
  | "rare-event-chart"
  | "laney-attribute"
  | "run-chart"
  | "tolerance-interval"
  | "acceptance-sampling"
  | "type1-gage"
  | "gage-linearity-bias"
  | "attribute-agreement"
  | "gage-rr-nested"
  | "taguchi-analyze"
  | "sign-test"
  | "moods-median"
  | "friedman"
  | "runs-test"
  | "tally"
  | "chi-square-gof"
  | "equiv-1sample"
  | "equiv-2sample"
  | "equiv-paired"
  | "ts-trend"
  | "ts-moving-avg"
  | "ts-single-exp"
  | "ts-double-exp"
  | "ts-acf-pacf"
  | "ts-adf"
  | "mv-pca"
  | "mv-kmeans"
  | "rel-weibull"
  | "power-estimation"
  | "power-calculate"
  | "glm"
  | "nested-anova"
  | "manova"
  | "ordinal-logistic"
  | "nominal-logistic"
  | "orthogonal-regression"
  | "pls-regression"
  | "ts-arima"
  | "ts-winters"
  | "ts-decomposition"
  | "ts-ccf"
  | "hotelling-t2"
  | "equiv-crossover-2x2"
  | "mv-factor"
  | "mv-discriminant"
  | "mv-correspondence"
  | "mv-var-cluster"
  | "rel-cox"
  | "rel-probit"
  | "rel-life-regression"
  | "rel-alt"
  | "rel-warranty"
  | "doe-analyze-mixture";

export type WorksheetToolId =
  | "data-stack"
  | "data-unstack"
  | "data-sort"
  | "data-subset"
  | "data-split"
  | "data-recode"
  | "calc-patterned"
  | "calc-random"
  | "calc-expression"
  | "doe-create-factorial"
  | "doe-create-rsm"
  | "doe-create-taguchi"
  | "doe-create-mixture"
  | "doe-create-optimal";

export interface ExcludedRowAuditEntry {
  row: number;
  reason: string;
  detail: string;
}

export interface RawAuditSnapshot {
  dataset_sha256: string;
  worksheet_name: string;
  headers: string[];
  rows: string[][];
  excluded_rows: ExcludedRowAuditEntry[];
  omit_points?: number[];
  skipped_subgroups?: string[];
  n_missing?: number;
}

export interface StudyLockMetadata {
  locked: boolean;
  analystName: string;
  partNumber: string;
  lockedAtUtc: string;
  engineHash?: string;
  buildId?: string;
}

export interface OutputItem {
  id: string;
  title: string;
  toolId: AnalysisToolId;
  worksheetId: string;
  worksheetName: string;
  timestamp: string;
  notes?: string;
  payload: Record<string, unknown>;
  rawAudit?: RawAuditSnapshot;
}

export function formatColumnBadge(col: WorksheetColumn): string {
  if (col.type === "text") return `${col.id}-T`;
  if (col.type === "date") return `${col.id}-D`;
  return col.id;
}

export function formatColumnDisplay(col: WorksheetColumn): string {
  const badge = formatColumnBadge(col);
  return col.name.trim() ? `${badge}  ${col.name.trim()}` : badge;
}
