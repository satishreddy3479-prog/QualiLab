import type {
  ContourGridResponse,
  CorrelogramResponse,
  ProbDistPlotResponse,
  ProbPlotDistType,
  ProbPlotSuiteResponse,
  StemAndLeafResponse,
} from "./api";
import type { ChartVariation, GroupColEntry, IvViewOptions } from "./chartStatsHelper";

export type GraphBuilderType =
  | "scatter"
  | "binned-scatter"
  | "matrix-plot"
  | "correlogram"
  | "bubble"
  | "marginal-plot"
  | "histogram"
  | "dotplot"
  | "stem-and-leaf"
  | "probability-plot"
  | "ecdf"
  | "prob-dist"
  | "boxplot"
  | "interval"
  | "individual-value"
  | "line-summary"
  | "line"
  | "parallel-coords"
  | "bar"
  | "heatmap"
  | "pie"
  | "pareto"
  | "time-series"
  | "area-graph"
  | "contour-plot"
  | "scatter-3d"
  | "surface-3d";

export interface GraphBuilderSpec {
  chartType: GraphBuilderType;
  variation?: ChartVariation;
  title: string;
  xLabel: string;
  yLabel: string;
  zLabel?: string;
  xValues: (string | number | null)[];
  ySeries: { name: string; values: (number | null)[] }[];
  zValues?: (number | null)[];
  groups?: string[];
  groupCols?: GroupColEntry[];
  ivView?: IvViewOptions;
  polyOrder?: 1 | 2 | 3;
  paretoCounts?: (number | null)[];
  paretoByValues?: string[];
  paretoByName?: string;
  paretoLayout?: "all-one-same" | "all-one-sep" | "separate-graphs";
  paretoCombinePct?: number | null;
  panels?: string[];
  sizes?: (number | null)[];
  trendline?: "none" | "ols" | "loess";
  showCi?: boolean;
  showDensity?: boolean;
  fitDist?: "none" | "normal" | "lognormal" | "weibull";
  probDistType?: ProbPlotDistType;
  barMode?: "simple" | "clustered" | "stacked" | "stacked100";
  summaryFn?: "count" | "mean" | "median" | "sum";
  heatmapGradient?: "viridis" | "coolwarm" | "accent";
  heatmapLabels?: boolean;
  pieDonut?: boolean;
  pieGroupSmall?: boolean;
  areaStacked?: boolean;
  parallelNormalize?: boolean;
  marginalType?: "histogram" | "boxplot";
  ivShowCi?: boolean;
  ivStat?: "mean" | "median";
  connectScatterLine?: boolean;
  projectScatterLines?: boolean;
  refLinesY?: number[];
  refLinesX?: number[];
  bins?: number;
  binMode?: "midpoint" | "cutpoint";
  histScale?: "frequency" | "percent" | "density";
  stemLeafData?: StemAndLeafResponse | null;
  probPlotData?: ProbPlotSuiteResponse | null;
  probDistData?: ProbDistPlotResponse | null;
  contourData?: ContourGridResponse | null;
  correlogramData?: CorrelogramResponse | null;
}

export const GRAPH_MENU_GROUPS: {
  group: string;
  items: { id: GraphBuilderType; label: string; hint: string }[];
}[] = [
  {
    group: "Scatter & Multivariate",
    items: [
      { id: "scatter", label: "Scatterplot", hint: "Simple, With Groups, Regression (Linear/Quad/Cubic/LOESS)" },
      { id: "binned-scatter", label: "Binned Scatterplot", hint: "2D density heatmap for large datasets" },
      { id: "matrix-plot", label: "Matrix Plot", hint: "All-pairs N×N scatter matrix & Pearson r" },
      { id: "correlogram", label: "Correlogram", hint: "Correlation matrix with r, stars & clustering" },
      { id: "bubble", label: "Bubble Plot", hint: "X vs Y scaled by 3rd numeric Size variable" },
      { id: "marginal-plot", label: "Marginal Plot", hint: "Scatterplot + top X & right Y histograms" },
    ],
  },
  {
    group: "Distribution",
    items: [
      { id: "histogram", label: "Histogram", hint: "One/Multiple Y's • Simple / Grouped • Fit Curve" },
      { id: "dotplot", label: "Dotplot", hint: "One/Multiple Y's • Simple / With Groups (1–4 cols)" },
      { id: "stem-and-leaf", label: "Stem-and-Leaf", hint: "Visual bars + monospace depth table" },
      { id: "probability-plot", label: "Probability Plot", hint: "Single / Multiple Y's / Grouped + AD normality test" },
      { id: "ecdf", label: "Empirical CDF", hint: "Single / Multiple Y's / Grouped ECDF + Normal CDF" },
      { id: "prob-dist", label: "Probability Distribution Plot", hint: "Interactive PDF/PMF with shaded tail areas" },
    ],
  },
  {
    group: "Group Comparison",
    items: [
      { id: "boxplot", label: "Boxplot", hint: "One/Multiple Y's • Simple / With Groups (1–4 cols)" },
      { id: "interval", label: "Interval Plot", hint: "One/Multiple Y's • Simple / Grouped 95% CI" },
      { id: "individual-value", label: "Individual Value Plot", hint: "One/Multiple Y's • Beeswarm + 1–4 Group Cols" },
      { id: "line-summary", label: "Line Plot", hint: "Mean / Median / Sum across X & Group levels" },
      { id: "parallel-coords", label: "Parallel Coordinates Plot", hint: "Multi-variable normalized/raw profiles" },
    ],
  },
  {
    group: "Categorical & Matrix",
    items: [
      { id: "bar", label: "Bar Chart", hint: "Counts (Simple/Clustered/Stacked) or Table Values" },
      { id: "pareto", label: "Pareto Chart", hint: "Single or Multi-Pareto (BY Variable) + 95% Combine" },
      { id: "heatmap", label: "Heatmap", hint: "2D matrix with Viridis / Coolwarm / Accent" },
      { id: "pie", label: "Pie Chart", hint: "Counts of Unique Values or Values from a Table" },
    ],
  },
  {
    group: "Time Series",
    items: [
      { id: "time-series", label: "Time Series Plot", hint: "Simple / Multiple Y's / Grouped with DataZoom" },
      { id: "area-graph", label: "Area Graph", hint: "Simple / Multiple Y's / Stacked cumulative area" },
    ],
  },
  {
    group: "3D & Surface",
    items: [
      { id: "contour-plot", label: "Contour Plot", hint: "Interpolated 2D (X, Y, Z) contour map" },
      { id: "scatter-3d", label: "3D Scatterplot", hint: "Interactive drag-to-rotate 3D scatter" },
      { id: "surface-3d", label: "3D Surface Plot", hint: "Interactive drag-to-rotate shaded 3D mesh" },
    ],
  },
];

export interface VariationCardDef {
  id: ChartVariation;
  title: string;
  sub: string;
}

const Y_GROUP_VARIATIONS: VariationCardDef[] = [
  { id: "one-y-simple", title: "One Y • Simple", sub: "1 Y column" },
  { id: "one-y-grouped", title: "One Y • With Groups", sub: "1–4 categorical cols" },
  { id: "multi-y-simple", title: "Multiple Y's • Simple", sub: "2+ Y columns" },
  { id: "multi-y-grouped", title: "Multiple Y's • Grouped", sub: "Multiple Y + groups" },
];

const SCATTER_VARIATIONS: VariationCardDef[] = [
  { id: "scatter-simple", title: "Simple", sub: "X vs Y points" },
  { id: "scatter-groups", title: "With Groups", sub: "Colored by group" },
  { id: "scatter-regression", title: "With Regression", sub: "Fitted curve + CI" },
  { id: "scatter-reg-groups", title: "Reg & Groups", sub: "Per-group fits" },
];

const BAR_VARIATIONS: VariationCardDef[] = [
  { id: "counts-simple", title: "Counts • Simple", sub: "Unique value counts" },
  { id: "counts-clustered", title: "Counts • Clustered", sub: "Clustered by group" },
  { id: "counts-stacked", title: "Counts • Stacked", sub: "Stacked bars" },
  { id: "values-table", title: "Values from Table", sub: "Use numeric Y" },
];

const PIE_VARIATIONS: VariationCardDef[] = [
  { id: "counts-simple", title: "Counts of Values", sub: "Tallies of X" },
  { id: "values-table", title: "Values from Table", sub: "Categories + Y vals" },
];

const PARETO_VARIATIONS: VariationCardDef[] = [
  { id: "pareto-single", title: "Single Pareto", sub: "Overall ranked counts" },
  { id: "pareto-by", title: "Multi-Pareto (BY)", sub: "Split across BY col" },
];

const PROB_DIST_VARIATIONS: VariationCardDef[] = [
  { id: "prob-single", title: "View Single", sub: "PDF/PMF curve or bars" },
  { id: "prob-shaded", title: "View Probability", sub: "Shaded tail or middle area" },
  { id: "prob-vary", title: "Vary Parameters", sub: "Compare parameter sets" },
  { id: "prob-two", title: "Two Distributions", sub: "Overlay two distributions" },
];

export function getVariationsForChart(ct: GraphBuilderType): VariationCardDef[] {
  if (
    ct === "individual-value" ||
    ct === "boxplot" ||
    ct === "interval" ||
    ct === "histogram" ||
    ct === "dotplot" ||
    ct === "probability-plot" ||
    ct === "ecdf" ||
    ct === "time-series" ||
    ct === "area-graph"
  ) {
    return Y_GROUP_VARIATIONS;
  }
  if (ct === "scatter") return SCATTER_VARIATIONS;
  if (ct === "bar") return BAR_VARIATIONS;
  if (ct === "pie") return PIE_VARIATIONS;
  if (ct === "pareto") return PARETO_VARIATIONS;
  if (ct === "prob-dist") return PROB_DIST_VARIATIONS;
  return [];
}

export function defaultVariationForChart(ct: GraphBuilderType): ChartVariation | undefined {
  if (ct === "scatter") return "scatter-regression";
  if (ct === "bar") return "counts-clustered";
  if (ct === "pie") return "counts-simple";
  if (ct === "pareto") return "pareto-single";
  if (ct === "prob-dist") return "prob-single";
  if (getVariationsForChart(ct).length > 0) return "one-y-simple";
  return undefined;
}
