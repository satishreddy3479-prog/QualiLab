export type ColumnType = "numeric" | "text" | "date";

export interface WorksheetColumn {
  id: string; // e.g., C1, C2
  name: string;
  type: ColumnType;
  values: string[];
  formula?: string;
  description?: string;
  hidden?: boolean;
  valueOrder?: string[];
  displayFormat?: "auto" | "integer" | "decimal" | "exponential" | "currency" | "percentage" | "date" | "time" | "elapsed" | "text";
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
  | "doe-analyze-mixture"
  | "covariance"
  | "best-subsets"
  | "anom"
  | "item-analysis"
  | "cross-tab"
  | "best-arima"
  | "pairwise-averages"
  | "pairwise-differences"
  | "pairwise-slopes"
  | "spc-diagnostic"
  | "johnson-transform"
  | "capability-bw"
  | "emp-crossed"
  | "variables-sampling"
  | "crow-amsaa"
  | "ml-cart"
  | "ml-random-forest"
  | "ml-gradient-boosting"
  | "ml-automl"
  | "mv-cluster-obs"
  | "mv-mca"
  | "ts-differences"
  | "ts-lag"
  | "ts-box-cox"
  | "tables-descriptive"
  | "calc-output";

export type CalcRandomDistKey =
  | "chi2"
  | "normal"
  | "mvn"
  | "f"
  | "t"
  | "uniform"
  | "bernoulli"
  | "binomial"
  | "geometric"
  | "negbinomial"
  | "hypergeometric"
  | "discrete"
  | "integer"
  | "poisson"
  | "beta"
  | "cauchy"
  | "exponential"
  | "gamma"
  | "laplace"
  | "lev"
  | "logistic"
  | "loglogistic"
  | "lognormal"
  | "sev"
  | "triangular"
  | "weibull";

export type CalcProbDistKey = Exclude<
  CalcRandomDistKey,
  "mvn" | "bernoulli"
>;

export type CalcToolId =
  | "calc-expression"
  | "calc-col-stats"
  | "calc-row-stats"
  | "calc-standardize"
  | "calc-patterned"
  | "calc-patterned-arbitrary"
  | "calc-patterned-text"
  | "calc-patterned-date-simple"
  | "calc-patterned-date-arbitrary"
  | "calc-mesh"
  | "calc-indicator"
  | "calc-set-base"
  | "calc-sample-columns"
  | "calc-random"
  | `calc-random-${CalcRandomDistKey}`
  | "calc-resample-boot-1sample"
  | "calc-resample-boot-2sample"
  | "calc-resample-rand-1mean"
  | "calc-resample-rand-1prop"
  | "calc-resample-rand-2means"
  | "calc-prob-dist"
  | `calc-prob-${CalcProbDistKey}`
  | "calc-matrix-import"
  | "calc-matrix-transpose"
  | "calc-matrix-invert"
  | "calc-matrix-constant"
  | "calc-matrix-diagonal"
  | "calc-matrix-eigen"
  | "calc-matrix-arithmetic";

export type WorksheetToolId =
  | "data-stack"
  | "data-unstack"
  | "data-sort"
  | "data-subset"
  | "data-split"
  | "data-recode"
  | "data-transpose"
  | "data-rank"
  | "data-concat"
  | "data-merge"
  | "data-stack-ws"
  | "data-datetime-extract"
  | "doe-create-factorial"
  | "doe-create-rsm"
  | "doe-create-taguchi"
  | "doe-create-mixture"
  | "doe-create-optimal"
  | CalcToolId;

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
