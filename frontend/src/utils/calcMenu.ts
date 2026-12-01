import { CalcProbDistKey, CalcRandomDistKey, CalcToolId } from "../types/minitab";

export interface DistParamDef {
  key: string;
  label: string;
  defaultValue: number;
  step?: string;
}

export interface DistMeta {
  key: CalcRandomDistKey;
  label: string;
  group: "continuous-basic" | "discrete" | "continuous-ext";
  probSupported: boolean;
  params: DistParamDef[];
}

export const CALC_DISTRIBUTIONS: DistMeta[] = [
  // Group 1 (matching screenshot order)
  {
    key: "chi2",
    label: "Chi-Square",
    group: "continuous-basic",
    probSupported: true,
    params: [{ key: "df", label: "Degrees of freedom (df)", defaultValue: 4, step: "any" }],
  },
  {
    key: "normal",
    label: "Normal",
    group: "continuous-basic",
    probSupported: true,
    params: [
      { key: "mean", label: "Mean (μ)", defaultValue: 0, step: "any" },
      { key: "stdev", label: "Standard deviation (σ)", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "mvn",
    label: "Multivariate Normal",
    group: "continuous-basic",
    probSupported: false,
    params: [],
  },
  {
    key: "f",
    label: "F",
    group: "continuous-basic",
    probSupported: true,
    params: [
      { key: "dfn", label: "Numerator df", defaultValue: 2, step: "any" },
      { key: "dfd", label: "Denominator df", defaultValue: 10, step: "any" },
    ],
  },
  {
    key: "t",
    label: "t",
    group: "continuous-basic",
    probSupported: true,
    params: [{ key: "df", label: "Degrees of freedom (df)", defaultValue: 5, step: "any" }],
  },
  {
    key: "uniform",
    label: "Uniform",
    group: "continuous-basic",
    probSupported: true,
    params: [
      { key: "low", label: "Lower endpoint", defaultValue: 0, step: "any" },
      { key: "high", label: "Upper endpoint", defaultValue: 1, step: "any" },
    ],
  },

  // Group 2 (Discrete)
  {
    key: "bernoulli",
    label: "Bernoulli",
    group: "discrete",
    probSupported: false,
    params: [{ key: "p", label: "Event probability (p)", defaultValue: 0.5, step: "0.01" }],
  },
  {
    key: "binomial",
    label: "Binomial",
    group: "discrete",
    probSupported: true,
    params: [
      { key: "trials", label: "Number of trials (n)", defaultValue: 10, step: "1" },
      { key: "p", label: "Event probability (p)", defaultValue: 0.5, step: "0.01" },
    ],
  },
  {
    key: "geometric",
    label: "Geometric",
    group: "discrete",
    probSupported: true,
    params: [{ key: "p", label: "Event probability (p)", defaultValue: 0.5, step: "0.01" }],
  },
  {
    key: "negbinomial",
    label: "Negative Binomial",
    group: "discrete",
    probSupported: true,
    params: [
      { key: "r", label: "Successes target (r)", defaultValue: 5, step: "1" },
      { key: "p", label: "Event probability (p)", defaultValue: 0.5, step: "0.01" },
    ],
  },
  {
    key: "hypergeometric",
    label: "Hypergeometric",
    group: "discrete",
    probSupported: true,
    params: [
      { key: "pop_n", label: "Population size (N)", defaultValue: 50, step: "1" },
      { key: "m_good", label: "Event count in population (M)", defaultValue: 20, step: "1" },
      { key: "sample_n", label: "Sample size (n)", defaultValue: 10, step: "1" },
    ],
  },
  {
    key: "discrete",
    label: "Discrete",
    group: "discrete",
    probSupported: false,
    params: [],
  },
  {
    key: "integer",
    label: "Integer",
    group: "discrete",
    probSupported: false,
    params: [
      { key: "low", label: "Minimum value", defaultValue: 1, step: "1" },
      { key: "high", label: "Maximum value", defaultValue: 10, step: "1" },
    ],
  },
  {
    key: "poisson",
    label: "Poisson",
    group: "discrete",
    probSupported: true,
    params: [{ key: "mean", label: "Mean (λ)", defaultValue: 5, step: "any" }],
  },

  // Group 3 (Continuous extended)
  {
    key: "beta",
    label: "Beta",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "a", label: "First shape parameter (α)", defaultValue: 2, step: "any" },
      { key: "b", label: "Second shape parameter (β)", defaultValue: 2, step: "any" },
    ],
  },
  {
    key: "cauchy",
    label: "Cauchy",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "exponential",
    label: "Exponential",
    group: "continuous-ext",
    probSupported: true,
    params: [{ key: "scale", label: "Scale (mean)", defaultValue: 1, step: "any" }],
  },
  {
    key: "gamma",
    label: "Gamma",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "shape", label: "Shape", defaultValue: 2, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "laplace",
    label: "Laplace",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "lev",
    label: "Largest Extreme Value",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "logistic",
    label: "Logistic",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "loglogistic",
    label: "Loglogistic",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "shape", label: "Shape", defaultValue: 2, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "lognormal",
    label: "Lognormal",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location (log mean)", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale (log stdev)", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "sev",
    label: "Smallest Extreme Value",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "loc", label: "Location", defaultValue: 0, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "triangular",
    label: "Triangular",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "low", label: "Lower endpoint", defaultValue: 0, step: "any" },
      { key: "mode", label: "Mode", defaultValue: 0.5, step: "any" },
      { key: "high", label: "Upper endpoint", defaultValue: 1, step: "any" },
    ],
  },
  {
    key: "weibull",
    label: "Weibull",
    group: "continuous-ext",
    probSupported: true,
    params: [
      { key: "shape", label: "Shape", defaultValue: 2, step: "any" },
      { key: "scale", label: "Scale", defaultValue: 1, step: "any" },
    ],
  },
];

export const PROB_DISTRIBUTIONS = CALC_DISTRIBUTIONS.filter(
  (d): d is DistMeta & { key: CalcProbDistKey } => d.probSupported
);

export const PATTERNED_MENU_ITEMS: { id: CalcToolId; label: string }[] = [
  { id: "calc-patterned", label: "Simple Set of Numbers..." },
  { id: "calc-patterned-arbitrary", label: "Arbitrary Set of Numbers..." },
  { id: "calc-patterned-text", label: "Text Values..." },
  { id: "calc-patterned-date-simple", label: "Simple Set of Date/Time Values..." },
  { id: "calc-patterned-date-arbitrary", label: "Arbitrary Set of Date/Time Values..." },
];

export const RESAMPLING_MENU_ITEMS: { id: CalcToolId; label: string }[] = [
  { id: "calc-resample-boot-1sample", label: "Bootstrapping for 1-Sample Function..." },
  { id: "calc-resample-boot-2sample", label: "Bootstrapping for 2-Sample Means..." },
  { id: "calc-resample-rand-1mean", label: "Randomization Test for 1-Sample Mean..." },
  { id: "calc-resample-rand-1prop", label: "Randomization Test for 1-Sample Proportion..." },
  { id: "calc-resample-rand-2means", label: "Randomization Test for 2-Sample Means..." },
];

export const MATRIX_MENU_ITEMS: { id: CalcToolId; label: string }[] = [
  { id: "calc-matrix-import", label: "Import..." },
  { id: "calc-matrix-transpose", label: "Transpose..." },
  { id: "calc-matrix-invert", label: "Invert..." },
  { id: "calc-matrix-constant", label: "Define Constant..." },
  { id: "calc-matrix-diagonal", label: "Diagonal..." },
  { id: "calc-matrix-eigen", label: "Eigen Analysis..." },
  { id: "calc-matrix-arithmetic", label: "Arithmetic..." },
];

export function isReadOnlyCalcTool(id: CalcToolId): boolean {
  return (
    id === "calc-set-base" ||
    id === "calc-col-stats" ||
    id === "calc-prob-dist" ||
    id.startsWith("calc-prob-") ||
    id.startsWith("calc-resample-")
  );
}
