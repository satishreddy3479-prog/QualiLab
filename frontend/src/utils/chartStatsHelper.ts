/**
 * Pure statistical summary & Minitab-parity helper utilities for charts.
 * Zero DOM/React/ECharts dependencies so Node/esbuild tests can execute directly.
 */

export interface SummaryStatRow {
  label: string;
  value: string;
  tone?: "good" | "warn" | "bad" | "neutral";
}

export interface SummaryStatsSpec {
  heading?: string;
  rows: SummaryStatRow[];
}

export type GraphChartKind =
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

export type ChartVariation =
  | "one-y-simple"
  | "one-y-grouped"
  | "multi-y-simple"
  | "multi-y-grouped"
  | "counts-simple"
  | "counts-clustered"
  | "counts-stacked"
  | "counts-stacked100"
  | "values-table"
  | "scatter-simple"
  | "scatter-groups"
  | "scatter-regression"
  | "scatter-reg-groups"
  | "pareto-single"
  | "pareto-by"
  | "prob-single"
  | "prob-shaded"
  | "prob-vary"
  | "prob-two";

export interface GroupColEntry {
  name: string;
  values: string[];
}

export interface IvViewOptions {
  showPoints?: boolean;
  showMeanSymbol?: boolean;
  showMedianSymbol?: boolean;
  connectMeans?: boolean;
  connectMedians?: boolean;
  showCenterBar?: boolean;
  showCi?: boolean;
  showIqrBox?: boolean;
  showOutliers?: boolean;
  showMedianCiBox?: boolean;
  showRangeBox?: boolean;
  transposeAxes?: boolean;
}

export interface GraphSummaryInputSpec {
  chartType: GraphChartKind;
  variation?: ChartVariation;
  xLabel?: string;
  yLabel?: string;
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
  bins?: number;
  binMode?: "midpoint" | "cutpoint";
  histScale?: "frequency" | "percent" | "density";
  fitDist?: "none" | "normal" | "lognormal" | "weibull";
  probDistType?:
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
  parallelNormalize?: boolean;
  summaryFn?: "count" | "mean" | "median" | "sum";
  barMode?: "simple" | "clustered" | "stacked" | "stacked100";
  stemLeafData?: {
    n: number;
    quartiles: { q1: number; median: number; q3: number; iqr?: number };
    leaf_unit?: number;
  } | null;
  probPlotData?: {
    distribution: string;
    n: number;
    anderson_darling: { ad: number; p_value: number | null };
    parameters?: Record<string, number>;
  } | null;
  probDistData?: {
    distribution: string;
    view_mode?: "single" | "probability" | "vary_params" | "two_distributions";
    curve_mode?: "pdf" | "cdf";
    subtitle?: string;
    mean?: number | null;
    stdev?: number | null;
    shaded_prob: number;
    c_low?: number | null;
    c_high?: number | null;
    tail?: string;
    extra_series?: { label: string; distribution: string; is_discrete: boolean }[];
  } | null;
  contourData?: {
    x_grid: number[];
    y_grid: number[];
    z_min: number;
    z_max: number;
  } | null;
  correlogramData?: {
    variables: string[];
    n_rows?: number;
    r_matrix?: number[][];
    matrix?: number[][];
  } | null;
}

export function fmtStat(v: number | null | undefined, digits = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "*";
  if (Math.abs(v) >= 100000 || (Math.abs(v) > 0 && Math.abs(v) < 0.0005)) {
    return v.toPrecision(4);
  }
  return Number(v.toFixed(digits)).toString();
}

/** Exact two-tailed t_0.975 critical values for df=1..30 and Cornish-Fisher for df>30 */
export function tCrit975(df: number): number {
  const table: Record<number, number> = {
    1: 12.7062,
    2: 4.3027,
    3: 3.1824,
    4: 2.7764,
    5: 2.5706,
    6: 2.4469,
    7: 2.3646,
    8: 2.306,
    9: 2.2622,
    10: 2.2281,
    11: 2.201,
    12: 2.1788,
    13: 2.1604,
    14: 2.1448,
    15: 2.1314,
    16: 2.1199,
    17: 2.1098,
    18: 2.1009,
    19: 2.093,
    20: 2.086,
    21: 2.0796,
    22: 2.0739,
    23: 2.0687,
    24: 2.0639,
    25: 2.0595,
    26: 2.0555,
    27: 2.0518,
    28: 2.0484,
    29: 2.0452,
    30: 2.0423,
  };
  if (df <= 1) return 12.7062;
  if (df <= 30) return table[Math.round(df)] ?? 2.0423;
  const z = 1.95996398454;
  return (
    z +
    (z ** 3 + z) / (4 * df) +
    (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df)
  );
}

/** Minitab Weibull quartile/percentile method: k = (n + 1) * p (1-based) */
export function weibullPercentile(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const k = (n + 1) * p;
  if (k <= 1) return sorted[0];
  if (k >= n) return sorted[n - 1];
  const lo = Math.floor(k) - 1;
  const hi = Math.ceil(k) - 1;
  const frac = k - Math.floor(k);
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

/** Benard's median rank approximation (i - 0.3) / (n + 0.4) */
export function benardMedianRank(i1Based: number, n: number): number {
  if (n <= 0) return 0.5;
  return (i1Based - 0.3) / (n + 0.4);
}

export function normCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

function logGamma(z: number): number {
  const cof = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.1208650973866179e-2,
    -0.5395239384953e-5,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j += 1) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betaCf(a: number, b: number, x: number): number {
  const maxIt = 200;
  const eps = 3e-12;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIt; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regIncBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) return (bt * betaCf(a, b, x)) / a;
  return 1 - (bt * betaCf(b, a, 1 - x)) / b;
}

/** Exact two-tailed P-value for Student's t-statistic */
export function twoTailedTPValue(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || df <= 0) return 1;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  return Math.max(0, Math.min(1, regIncBeta(df / 2, 0.5, x)));
}

export interface NiceHistogramSpec {
  start: number;
  end: number;
  curveMin: number;
  curveMax: number;
  step: number;
  binCount: number;
  edges: number[];
  centers: number[];
  binMode: "midpoint" | "cutpoint";
  mean: number;
  stdev: number;
}

export interface NiceHistogramOptions {
  binMode?: "midpoint" | "cutpoint";
}

/**
 * Minitab-style nice-interval histogram binning supporting both:
 * - Cutpoint binning (edges on nice 1/2/2.5/5 * 10^k steps)
 * - Midpoint binning (bin centers on nice 1/2/2.5/5 * 10^k steps)
 * Plus smooth left/right density curve bounds covering [mean - 2.3*sd, mean + 2.3*sd].
 */
export function computeNiceHistogramSpec(
  nums: number[],
  requestedBins?: number,
  options?: NiceHistogramOptions
): NiceHistogramSpec {
  const n = nums.length;
  const minV = Math.min(...nums);
  const maxV = Math.max(...nums);
  const mean = nums.reduce((a, b) => a + b, 0) / Math.max(1, n);
  const stdev =
    n >= 2
      ? Math.sqrt(
          nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)
        )
      : 0;
  const rawSpan = maxV - minV;
  const binMode = options?.binMode ?? "midpoint";

  if (rawSpan <= 0) {
    const half = Math.abs(minV) * 0.05 || 0.5;
    const step = (2 * half) / 5;
    const edges = Array.from({ length: 6 }, (_, i) => minV - half + i * step);
    const centers = Array.from(
      { length: 5 },
      (_, i) => (edges[i] + edges[i + 1]) / 2
    );
    return {
      start: edges[0],
      end: edges[5],
      curveMin: edges[0],
      curveMax: edges[5],
      step,
      binCount: 5,
      edges,
      centers,
      binMode,
      mean,
      stdev,
    };
  }

  const targetBins =
    requestedBins && requestedBins >= 3
      ? Math.min(60, Math.round(requestedBins))
      : Math.max(10, Math.min(25, Math.round(2.5 * Math.pow(n, 1 / 3))));

  const rawStep = rawSpan / targetBins;
  const exp = Math.floor(Math.log10(rawStep));
  const mag = 10 ** exp;
  const frac = rawStep / mag;
  let nice = 10;
  for (const [threshold, cand] of [
    [1.4, 1.0],
    [2.25, 2.0],
    [3.5, 2.5],
    [7.5, 5.0],
  ] as const) {
    if (frac < threshold) {
      nice = cand;
      break;
    }
  }
  const step = Number((nice * mag).toPrecision(12));

  let start: number;
  let end: number;
  if (binMode === "midpoint") {
    const firstCenter = Number((Math.round(minV / step) * step).toPrecision(12));
    const lastCenter = Number((Math.round(maxV / step) * step).toPrecision(12));
    start = Number((firstCenter - step / 2).toPrecision(12));
    end = Number((lastCenter + step / 2).toPrecision(12));
    if (start > minV) start = Number((start - step).toPrecision(12));
    if (end <= maxV) end = Number((end + step).toPrecision(12));
  } else {
    start = Number((Math.floor(minV / step) * step).toPrecision(12));
    end = Number((Math.ceil(maxV / step) * step).toPrecision(12));
    if (end <= maxV) end = Number((end + step).toPrecision(12));
    if (start > minV) start = Number((start - step).toPrecision(12));
  }

  const binCount = Math.max(2, Math.round((end - start) / step));
  const edges = Array.from({ length: binCount + 1 }, (_, i) =>
    Number((start + i * step).toPrecision(12))
  );
  const centers = Array.from(
    { length: binCount },
    (_, i) => Number(((edges[i] + edges[i + 1]) / 2).toPrecision(12))
  );

  const curveMin =
    stdev > 1e-12 ? Math.min(edges[0], mean - 4.0 * stdev) : edges[0];
  const curveMax =
    stdev > 1e-12
      ? Math.max(edges[binCount], mean + 4.0 * stdev)
      : edges[binCount];

  return {
    start: edges[0],
    end: edges[binCount],
    curveMin,
    curveMax,
    step,
    binCount,
    edges,
    centers,
    binMode,
    mean,
    stdev,
  };
}

export interface BasicSampleStats {
  n: number;
  mean: number;
  stdev: number;
  seMean: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  iqr: number;
  max: number;
  ciLow: number;
  ciHigh: number;
}

export function computeBasicStats(vals: number[]): BasicSampleStats | null {
  if (vals.length === 0) return null;
  const sorted = vals.slice().sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const stdev =
    n >= 2
      ? Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
      : 0;
  const seMean = stdev / Math.sqrt(n);
  const q1 = weibullPercentile(sorted, 0.25);
  const median = weibullPercentile(sorted, 0.5);
  const q3 = weibullPercentile(sorted, 0.75);
  const halfCi = n >= 2 ? tCrit975(n - 1) * seMean : 0;
  return {
    n,
    mean,
    stdev,
    seMean,
    min: sorted[0],
    q1,
    median,
    q3,
    iqr: q3 - q1,
    max: sorted[n - 1],
    ciLow: mean - halfCi,
    ciHigh: mean + halfCi,
  };
}

export interface PearsonStats {
  n: number;
  r: number;
  rSq: number;
  rSqAdj: number;
  s: number;
  pValue: number;
  slope: number;
  intercept: number;
}

export function computePearsonStats(
  xs: (string | number | null)[],
  ys: (number | null)[]
): PearsonStats | null {
  const px: number[] = [];
  const py: number[] = [];
  const len = Math.min(xs.length, ys.length);
  for (let i = 0; i < len; i += 1) {
    const xv =
      typeof xs[i] === "number" ? (xs[i] as number) : Number(xs[i]);
    const yv = ys[i];
    if (Number.isFinite(xv) && yv !== null && Number.isFinite(yv)) {
      px.push(xv);
      py.push(yv);
    }
  }
  const n = px.length;
  if (n < 3) return null;
  const mx = px.reduce((a, b) => a + b, 0) / n;
  const my = py.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = px[i] - mx;
    const dy = py[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx <= 1e-12 || syy <= 1e-12) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const rSq = r * r;
  const rSqAdj = Math.max(0, 1 - ((1 - rSq) * (n - 1)) / (n - 2));
  let sse = 0;
  for (let i = 0; i < n; i += 1) {
    const err = py[i] - (intercept + slope * px[i]);
    sse += err * err;
  }
  const s = Math.sqrt(Math.max(0, sse / (n - 2)));
  const denom = Math.max(1e-12, 1 - rSq);
  const tAbs = Math.abs(r) * Math.sqrt((n - 2) / denom);
  const pValue = twoTailedTPValue(tAbs, n - 2);
  return { n, r, rSq, rSqAdj, s, pValue, slope, intercept };
}

/** Minitab exact AD* & piecewise Anderson-Darling P-value for Normal distribution */
export function computeAndersonDarlingNormal(
  values: number[]
): { ad: number; pValue: number | null } {
  const n = values.length;
  if (n < 4) return { ad: 0, pValue: null };
  const sorted = values.slice().sort((a, b) => a - b);
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const stdev = Math.sqrt(
    sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)
  );
  if (stdev <= 1e-12) return { ad: 0, pValue: null };
  let sumTerm = 0;
  for (let i = 0; i < n; i += 1) {
    const f1 = Math.max(
      1e-12,
      Math.min(1 - 1e-12, normCdf((sorted[i] - mean) / stdev))
    );
    const f2 = Math.max(
      1e-12,
      Math.min(1 - 1e-12, normCdf((sorted[n - 1 - i] - mean) / stdev))
    );
    sumTerm += (2 * (i + 1) - 1) * (Math.log(f1) + Math.log(1 - f2));
  }
  const a2 = -n - sumTerm / n;
  const adStar = a2 * (1 + 0.75 / n + 2.25 / (n * n));
  let pVal: number;
  if (adStar >= 0.6) {
    pVal = Math.exp(1.2937 - 5.709 * adStar + 0.0186 * adStar * adStar);
  } else if (adStar > 0.34) {
    pVal = Math.exp(0.9177 - 4.279 * adStar - 1.38 * adStar * adStar);
  } else if (adStar > 0.2) {
    pVal = 1 - Math.exp(-8.318 + 42.796 * adStar - 59.938 * adStar * adStar);
  } else {
    pVal = 1 - Math.exp(-13.436 + 101.14 * adStar - 223.73 * adStar * adStar);
  }
  return { ad: adStar, pValue: Math.max(0.0001, Math.min(0.9999, pVal)) };
}

function collectNumericValues(series: { values: (number | null)[] }[]): number[] {
  return series.flatMap((s) =>
    s.values.filter((v): v is number => v !== null && Number.isFinite(v))
  );
}

function summarizeCategories(spec: GraphSummaryInputSpec): {
  total: number;
  categories: number;
  topName: string;
  topPct: number;
  cum80Cats: number;
} {
  const counts = new Map<string, number>();
  spec.xValues.forEach((v) => {
    const s = v === null ? "" : String(v).trim();
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
  });
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((acc, [, c]) => acc + c, 0);
  if (total === 0 || sorted.length === 0) {
    return { total: 0, categories: 0, topName: "*", topPct: 0, cum80Cats: 0 };
  }
  let run = 0;
  let cum80Cats = 0;
  for (const [, c] of sorted) {
    run += c;
    cum80Cats += 1;
    if ((run / total) * 100 >= 80) break;
  }
  return {
    total,
    categories: sorted.length,
    topName: sorted[0][0],
    topPct: (sorted[0][1] / total) * 100,
    cum80Cats,
  };
}

export interface GroupedBucket {
  key: string;
  label: string;
  axisLabel: string;
  outerGroup: string;
  yName: string;
  yIndex: number;
  levels: string[];
  vals: number[];
  colorIndex: number;
}

function sortLevelValues(vals: string[]): string[] {
  const allNumeric = vals.length > 0 && vals.every((v) => v !== "" && Number.isFinite(Number(v)));
  return vals.slice().sort((a, b) => (allNumeric ? Number(a) - Number(b) : a.localeCompare(b)));
}

/**
 * Resolve Minitab's 4 variation modes (One Y Simple / One Y With Groups /
 * Multiple Y's Simple / Multiple Y's With Groups) across 1–4 ordered
 * categorical grouping columns (outermost first).
 */
export function buildGroupedBuckets(spec: {
  variation?: ChartVariation;
  ySeries: { name: string; values: (number | null)[] }[];
  groups?: string[];
  groupCols?: GroupColEntry[];
}): { buckets: GroupedBucket[]; groupColNames: string[]; isMultiY: boolean; isGrouped: boolean } {
  const activeGroupCols: GroupColEntry[] =
    spec.groupCols && spec.groupCols.length > 0
      ? spec.groupCols.filter((gc) => gc.values.some((v) => v.trim() !== "")).slice(0, 4)
      : spec.groups && spec.groups.some((g) => g.trim() !== "")
        ? [{ name: "Group", values: spec.groups }]
        : [];

  const vMode = spec.variation;
  const allowMultiY =
    vMode === "multi-y-simple" ||
    vMode === "multi-y-grouped" ||
    (!vMode && spec.ySeries.length > 1);
  const allowGroups =
    activeGroupCols.length > 0 &&
    vMode !== "one-y-simple" &&
    vMode !== "multi-y-simple";

  const selectedSeries = allowMultiY ? spec.ySeries : spec.ySeries.slice(0, 1);
  const groupColNames = allowGroups ? activeGroupCols.map((c) => c.name) : [];
  const buckets: GroupedBucket[] = [];

  if (selectedSeries.length === 0) {
    return { buckets, groupColNames, isMultiY: allowMultiY, isGrouped: allowGroups };
  }

  if (!allowGroups) {
    selectedSeries.forEach((s, si) => {
      const vals = s.values.filter((v): v is number => v !== null && Number.isFinite(v));
      if (vals.length > 0) {
        buckets.push({
          key: `y:${si}:${s.name}`,
          label: s.name,
          axisLabel: s.name,
          outerGroup: s.name,
          yName: s.name,
          yIndex: si,
          levels: [],
          vals,
          colorIndex: si,
        });
      }
    });
    return { buckets, groupColNames, isMultiY: allowMultiY, isGrouped: false };
  }

  // Group rows per Y series using hierarchical outermost-first factor tuples
  selectedSeries.forEach((s, si) => {
    const tupleMap = new Map<string, { levels: string[]; vals: number[] }>();
    const len = s.values.length;
    for (let i = 0; i < len; i += 1) {
      const yv = s.values[i];
      if (yv === null || !Number.isFinite(yv)) continue;
      const levels = activeGroupCols.map((gc) => (gc.values[i] ?? "").trim());
      if (levels.every((lv) => lv === "")) continue;
      const cleanLevels = levels.map((lv) => (lv === "" ? "(Blank)" : lv));
      const tKey = cleanLevels.join("\u0001");
      if (!tupleMap.has(tKey)) tupleMap.set(tKey, { levels: cleanLevels, vals: [] });
      tupleMap.get(tKey)!.vals.push(yv);
    }

    const sortedKeys = Array.from(tupleMap.keys()).sort((ka, kb) => {
      const la = tupleMap.get(ka)!.levels;
      const lb = tupleMap.get(kb)!.levels;
      for (let d = 0; d < la.length; d += 1) {
        if (la[d] === lb[d]) continue;
        const sortedPair = sortLevelValues([la[d], lb[d]]);
        return sortedPair[0] === la[d] ? -1 : 1;
      }
      return 0;
    });

    const outerLevels = sortLevelValues(
      Array.from(new Set(sortedKeys.map((k) => tupleMap.get(k)!.levels[0])))
    );

    sortedKeys.forEach((tk, ti) => {
      const entry = tupleMap.get(tk)!;
      const grpText = entry.levels.join(" | ");
      // Innermost level near axis tick, outermost below — matching Minitab multi-level X-axis
      const multiLine = entry.levels.slice().reverse().join("\n");
      const label = selectedSeries.length > 1 ? `${s.name} [${grpText}]` : grpText;
      const axisLabel = selectedSeries.length > 1 ? `${multiLine}\n${s.name}` : multiLine;
      const outerIdx = outerLevels.indexOf(entry.levels[0]);
      buckets.push({
        key: `y:${si}:${tk}`,
        label,
        axisLabel,
        outerGroup: entry.levels[0],
        yName: s.name,
        yIndex: si,
        levels: entry.levels,
        vals: entry.vals,
        colorIndex:
          selectedSeries.length > 1
            ? Math.max(0, outerIdx >= 0 && activeGroupCols.length > 1 ? outerIdx : ti)
            : activeGroupCols.length > 1
              ? Math.max(0, outerIdx)
              : ti,
      });
    });
  });

  return {
    buckets,
    groupColNames,
    isMultiY: selectedSeries.length > 1,
    isGrouped: true,
  };
}

/**
 * Deterministic symmetric beeswarm horizontal offsets matching Minitab
 * Individual Value Plot density spindles (center spine for sparse extremes,
 * balanced symmetric fanning [0, -dx, +dx, -2dx, +2dx, ...] in dense bands).
 */
export function computeBeeswarmOffsets(vals: number[], numBins = 44): number[] {
  const n = vals.length;
  if (n <= 1) return new Array(n).fill(0);
  let minV = Infinity;
  let maxV = -Infinity;
  for (const v of vals) {
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const span = maxV - minV;
  const bins = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const b =
      span <= 1e-12
        ? 0
        : Math.min(numBins - 1, Math.max(0, Math.floor(((vals[i] - minV) / span) * (numBins - 1))));
    if (!bins.has(b)) bins.set(b, []);
    bins.get(b)!.push(i);
  }
  let maxLen = 1;
  bins.forEach((idxs) => {
    if (idxs.length > maxLen) maxLen = idxs.length;
  });
  const halfSlots = Math.ceil((maxLen - 1) / 2);
  const dx = halfSlots <= 0 ? 0 : Math.min(0.055, 0.34 / halfSlots);
  const offsets = new Array(n).fill(0);
  bins.forEach((idxs) => {
    // Sort within bin by exact Y so symmetric layout stays smooth
    const ordered = idxs.slice().sort((a, b) => vals[a] - vals[b] || a - b);
    ordered.forEach((origIdx, slot) => {
      if (slot === 0) {
        offsets[origIdx] = 0;
      } else {
        const ring = Math.ceil(slot / 2);
        const sign = slot % 2 === 1 ? -1 : 1;
        offsets[origIdx] = Math.max(-0.38, Math.min(0.38, sign * ring * dx));
      }
    });
  });
  return offsets;
}

/**
 * Polynomial OLS fit of degree 1 (Linear), 2 (Quadratic), or 3 (Cubic)
 * with exact R², Adjusted R², S, and 95% confidence grid.
 */
export function computePolyRegression(
  xs: (string | number | null)[],
  ys: (number | null)[],
  degree: 1 | 2 | 3 = 1
): {
  n: number;
  degree: 1 | 2 | 3;
  coeffs: number[];
  rSq: number;
  rSqAdj: number;
  s: number;
  gridX: number[];
  fit: number[];
} | null {
  const pts: [number, number][] = [];
  const len = Math.min(xs.length, ys.length);
  for (let i = 0; i < len; i += 1) {
    const x = typeof xs[i] === "number" ? (xs[i] as number) : Number(xs[i]);
    const y = ys[i];
    if (Number.isFinite(x) && y !== null && Number.isFinite(y)) pts.push([x, y]);
  }
  const n = pts.length;
  const p = degree + 1;
  if (n <= p) return null;

  // Normal equations (X^T X) b = X^T y via Gauss-Jordan with partial pivoting
  const A = Array.from({ length: p }, () => new Array(p + 1).fill(0));
  for (const [x, y] of pts) {
    const xp: number[] = [1];
    for (let k = 1; k <= 2 * degree; k += 1) xp.push(xp[k - 1] * x);
    for (let r = 0; r < p; r += 1) {
      for (let c = 0; c < p; c += 1) A[r][c] += xp[r + c];
      A[r][p] += xp[r] * y;
    }
  }
  for (let col = 0; col < p; col += 1) {
    let piv = col;
    for (let r = col + 1; r < p; r += 1) {
      if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    }
    if (Math.abs(A[piv][col]) < 1e-14) return null;
    if (piv !== col) {
      const tmp = A[col];
      A[col] = A[piv];
      A[piv] = tmp;
    }
    const div = A[col][col];
    for (let c = col; c <= p; c += 1) A[col][c] /= div;
    for (let r = 0; r < p; r += 1) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c <= p; c += 1) A[r][c] -= factor * A[col][c];
    }
  }
  const coeffs = A.map((row) => row[p]);
  const evalPoly = (x: number) => coeffs.reduce((acc, c, k) => acc + c * x ** k, 0);

  const meanY = pts.reduce((a, [, y]) => a + y, 0) / n;
  let ssTot = 0;
  let ssRes = 0;
  for (const [x, y] of pts) {
    ssTot += (y - meanY) ** 2;
    ssRes += (y - evalPoly(x)) ** 2;
  }
  const rSq = ssTot > 1e-15 ? Math.max(0, 1 - ssRes / ssTot) : 0;
  const rSqAdj = n > p ? 1 - ((1 - rSq) * (n - 1)) / (n - p) : rSq;
  const s = Math.sqrt(ssRes / Math.max(1, n - p));

  const xMin = Math.min(...pts.map(([x]) => x));
  const xMax = Math.max(...pts.map(([x]) => x));
  const gridX = Array.from({ length: 48 }, (_, k) => xMin + ((xMax - xMin) * k) / 47);
  const fit = gridX.map(evalPoly);
  return { n, degree, coeffs, rSq, rSqAdj, s, gridX, fit };
}

/**
 * Compute uniform Minitab Summary Statistics Box rows for ALL 25+ Graph Builder types.
 */
export function computeGraphSummaryStats(
  spec: GraphSummaryInputSpec
): SummaryStatsSpec {
  const ct = spec.chartType === "line" ? "line-summary" : spec.chartType;
  const firstY = spec.ySeries[0]?.values ?? [];
  const firstNums = firstY.filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const allNums = collectNumericValues(spec.ySeries);

  // 1. Histogram & ECDF
  if (ct === "histogram" || ct === "ecdf") {
    const grouped = buildGroupedBuckets(spec);
    const allGroupedNums = grouped.buckets.flatMap((b) => b.vals);
    const st = computeBasicStats(allGroupedNums.length > 0 ? allGroupedNums : firstNums);
    const groupCount = grouped.buckets.length;
    return {
      heading: ct === "histogram" ? "Histogram Stats" : "ECDF Summary",
      rows: [
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        { label: "N", value: String(st?.n ?? 0) },
        ...(ct === "ecdf" && st
          ? [{ label: "Median", value: fmtStat(st.median, 4) }]
          : []),
        ...(groupCount > 1
          ? [{ label: "Groups", value: String(groupCount) }]
          : []),
      ],
    };
  }

  // 2. Dotplot & Stem-and-Leaf
  if (ct === "dotplot" || ct === "stem-and-leaf") {
    const st = computeBasicStats(firstNums);
    const sl = spec.stemLeafData;
    const medianVal = sl?.quartiles?.median ?? st?.median;
    const iqrVal =
      sl?.quartiles != null
        ? sl.quartiles.q3 - sl.quartiles.q1
        : st?.iqr;
    return {
      heading: ct === "dotplot" ? "Dotplot Summary" : "Stem-Leaf Stats",
      rows: [
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        { label: "Median", value: fmtStat(medianVal, 4) },
        { label: "IQR", value: fmtStat(iqrVal, 4) },
        { label: "N", value: String(sl?.n ?? st?.n ?? 0) },
      ],
    };
  }

  // 3. Probability Plot
  if (ct === "probability-plot") {
    const pp = spec.probPlotData;
    const st = computeBasicStats(firstNums);
    const adRes =
      pp?.anderson_darling ??
      (() => {
        const res = computeAndersonDarlingNormal(firstNums);
        return { ad: res.ad, p_value: res.pValue };
      })();
    const dist = pp?.distribution ?? "normal";
    const rows: SummaryStatRow[] = [];
    if (dist === "normal" || !pp?.parameters) {
      rows.push({
        label: "Mean",
        value: fmtStat(pp?.parameters?.mean ?? st?.mean, 4),
      });
      rows.push({
        label: "StDev",
        value: fmtStat(pp?.parameters?.stdev ?? st?.stdev, 4),
      });
    } else {
      const entries = Object.entries(pp.parameters).slice(0, 2);
      entries.forEach(([k, v]) => {
        rows.push({
          label: k.charAt(0).toUpperCase() + k.slice(1),
          value: fmtStat(v, 4),
        });
      });
    }
    rows.push({ label: "N", value: String(pp?.n ?? st?.n ?? 0) });
    rows.push({ label: "AD", value: fmtStat(adRes.ad, 3) });
    rows.push({
      label: "P-Value",
      value: adRes.p_value != null ? fmtStat(adRes.p_value, 3) : "*",
      tone:
        adRes.p_value != null
          ? adRes.p_value >= 0.05
            ? "good"
            : "warn"
          : "neutral",
    });
    return { heading: "Distribution Fit", rows };
  }

  // 4. Probability Distribution Plot
  if (ct === "prob-dist") {
    const pd = spec.probDistData;
    const mode = pd?.view_mode ?? "probability";
    const rows: SummaryStatRow[] = [
      {
        label: "Distribution",
        value: pd?.subtitle || (pd?.distribution ?? spec.probDistType ?? "normal").toUpperCase(),
      },
    ];
    if (mode === "single" || mode === "vary_params" || mode === "two_distributions") {
      if (pd?.mean != null) rows.push({ label: "Mean", value: fmtStat(pd.mean, 4) });
      if (pd?.stdev != null) rows.push({ label: "StDev", value: fmtStat(pd.stdev, 4) });
      return { heading: "Distribution Plot", rows };
    }
    rows.push({
      label: "Shaded P",
      value: pd ? fmtStat(pd.shaded_prob, 4) : "*",
      tone: "good",
    });
    if (pd?.c_low != null) {
      rows.push({ label: "Cutoff X₁", value: fmtStat(pd.c_low, 4) });
    }
    if (pd?.c_high != null) {
      rows.push({
        label: pd?.c_low != null ? "Cutoff X₂" : "Cutoff X",
        value: fmtStat(pd.c_high, 4),
      });
    }
    if (pd?.tail) {
      rows.push({ label: "Tail", value: pd.tail });
    }
    return { heading: "Distribution Plot", rows };
  }

  // 5. Boxplot & Individual Value Plot
  if (ct === "boxplot" || ct === "individual-value") {
    const grouped = buildGroupedBuckets(spec);
    const pooled = grouped.buckets.flatMap((b) => b.vals);
    const st = computeBasicStats(pooled.length > 0 ? pooled : allNums);
    const groupCount = Math.max(grouped.buckets.length, 1);
    return {
      heading: ct === "boxplot" ? "Boxplot Summary" : "Individual Value Stats",
      rows: [
        { label: "N", value: String(st?.n ?? 0) },
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        { label: "Median", value: st ? fmtStat(st.median, 4) : "*" },
        { label: "Q1", value: st ? fmtStat(st.q1, 4) : "*" },
        { label: "Q3", value: st ? fmtStat(st.q3, 4) : "*" },
        { label: "IQR", value: st ? fmtStat(st.iqr, 4) : "*" },
        ...(groupCount > 1
          ? [{ label: "Groups", value: String(groupCount) }]
          : []),
      ],
    };
  }

  // 6. Interval Plot & Line Summary
  if (ct === "interval" || ct === "line-summary") {
    const grouped = buildGroupedBuckets(spec);
    const pooled = grouped.buckets.flatMap((b) => b.vals);
    const st = computeBasicStats(pooled.length > 0 ? pooled : allNums);
    const groupCount = Math.max(grouped.buckets.length, 1);
    return {
      heading: ct === "interval" ? "Interval Summary" : "Line Summary",
      rows: [
        { label: "N", value: String(st?.n ?? 0) },
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "SE Mean", value: st ? fmtStat(st.seMean, 4) : "*" },
        { label: "95% CI Low", value: st ? fmtStat(st.ciLow, 4) : "*" },
        { label: "95% CI High", value: st ? fmtStat(st.ciHigh, 4) : "*" },
        ...(groupCount > 1
          ? [{ label: "Groups", value: String(groupCount) }]
          : []),
      ],
    };
  }

  // 7. Scatterplot, Binned Scatter, Bubble, Marginal Plot
  if (
    ct === "scatter" ||
    ct === "binned-scatter" ||
    ct === "bubble" ||
    ct === "marginal-plot"
  ) {
    const reg = computePearsonStats(spec.xValues, firstY);
    return {
      heading: "Correlation & Fit",
      rows: [
        { label: "Pearson r", value: reg ? fmtStat(reg.r, 4) : "*" },
        {
          label: "P-Value",
          value: reg ? fmtStat(reg.pValue, 4) : "*",
          tone: reg ? (reg.pValue < 0.05 ? "good" : "neutral") : "neutral",
        },
        {
          label: "R-Sq",
          value: reg ? `${(reg.rSq * 100).toFixed(1)}%` : "*",
        },
        {
          label: "R-Sq (adj)",
          value: reg ? `${(reg.rSqAdj * 100).toFixed(1)}%` : "*",
        },
        { label: "S", value: reg ? fmtStat(reg.s, 4) : "*" },
        { label: "N", value: String(reg?.n ?? firstNums.length) },
      ],
    };
  }

  // 8. Matrix Plot & Correlogram
  if (ct === "matrix-plot" || ct === "correlogram") {
    const corrMat = spec.correlogramData?.r_matrix ?? spec.correlogramData?.matrix;
    const vars = spec.correlogramData?.variables ?? spec.ySeries.map((s) => s.name);
    const pairRs: number[] = [];
    if (corrMat && corrMat.length >= 2) {
      for (let i = 0; i < corrMat.length; i += 1) {
        for (let j = i + 1; j < corrMat[i].length; j += 1) {
          const val = corrMat[i][j];
          if (Number.isFinite(val)) pairRs.push(val);
        }
      }
    } else if (spec.ySeries.length >= 2) {
      for (let i = 0; i < spec.ySeries.length; i += 1) {
        for (let j = i + 1; j < spec.ySeries.length; j += 1) {
          const st = computePearsonStats(
            spec.ySeries[i].values,
            spec.ySeries[j].values
          );
          if (st) pairRs.push(st.r);
        }
      }
    }
    const maxAbsR = pairRs.length > 0 ? Math.max(...pairRs.map(Math.abs)) : null;
    const minR = pairRs.length > 0 ? Math.min(...pairRs) : null;
    const maxR = pairRs.length > 0 ? Math.max(...pairRs) : null;
    const nRows =
      spec.correlogramData?.n_rows ??
      Math.max(0, ...spec.ySeries.map((s) => s.values.filter((v) => v !== null && Number.isFinite(v)).length));
    return {
      heading: ct === "matrix-plot" ? "Matrix Summary" : "Correlogram Stats",
      rows: [
        { label: "Variables", value: String(vars.length) },
        { label: "Pairs", value: String(pairRs.length) },
        { label: "Strongest |r|", value: maxAbsR != null ? fmtStat(maxAbsR, 3) : "*" },
        {
          label: "Min / Max r",
          value:
            minR != null && maxR != null
              ? `${minR.toFixed(2)} / ${maxR.toFixed(2)}`
              : "*",
        },
        { label: "N", value: String(nRows) },
      ],
    };
  }

  // 9. Pareto & Bar Chart
  if (ct === "pareto" || ct === "bar") {
    const cat = summarizeCategories(spec);
    const shortTop =
      cat.topName.length > 10 ? `${cat.topName.slice(0, 9)}…` : cat.topName;
    const rows: SummaryStatRow[] = [
      { label: "Total Count (N)", value: String(cat.total || allNums.length) },
      { label: "Categories", value: String(cat.categories) },
      { label: "Top Category", value: shortTop },
      { label: "Top %", value: `${cat.topPct.toFixed(1)}%` },
    ];
    if (ct === "pareto") {
      rows.push({ label: "Cum 80% Cats", value: String(cat.cum80Cats) });
    }
    return { heading: ct === "pareto" ? "Pareto Summary" : "Bar Summary", rows };
  }

  // 10. Pie / Donut Chart
  if (ct === "pie") {
    const useTableVals = spec.variation === "values-table" && spec.ySeries.length > 0;
    if (useTableVals) {
      const valMap = new Map<string, number>();
      spec.xValues.forEach((v, i) => {
        const s = v === null ? "" : String(v).trim();
        const yv = spec.ySeries[0].values[i];
        if (s && yv !== null && Number.isFinite(yv)) valMap.set(s, (valMap.get(s) ?? 0) + yv);
      });
      const sorted = Array.from(valMap.entries()).sort((a, b) => b[1] - a[1]);
      const sumAll = sorted.reduce((acc, [, val]) => acc + Math.max(0, val), 0);
      const topName = sorted[0]?.[0] ?? "*";
      const topPct = sumAll > 0 && sorted[0] ? (Math.max(0, sorted[0][1]) / sumAll) * 100 : 0;
      return {
        heading: "Pie Summary",
        rows: [
          { label: `Total (${spec.ySeries[0].name})`, value: fmtStat(sumAll, 2) },
          { label: "Slices", value: String(sorted.length) },
          { label: "Top Category", value: topName.length > 10 ? `${topName.slice(0, 9)}…` : topName },
          { label: "Top Share", value: `${topPct.toFixed(1)}%` },
        ],
      };
    }
    const cat = summarizeCategories(spec);
    const shortTop =
      cat.topName.length > 10 ? `${cat.topName.slice(0, 9)}…` : cat.topName;
    return {
      heading: "Pie Summary",
      rows: [
        { label: "Total N", value: String(cat.total) },
        { label: "Slices", value: String(cat.categories) },
        { label: "Top Category", value: shortTop },
        { label: "Top Share", value: `${cat.topPct.toFixed(1)}%` },
      ],
    };
  }

  // 11. Heatmap
  if (ct === "heatmap") {
    const xCats = Array.from(
      new Set(
        spec.xValues
          .filter((v) => v !== null && String(v).trim() !== "")
          .map(String)
      )
    );
    const hasGroups = Boolean(
      spec.groups && spec.groups.some((g) => g.trim() !== "")
    );
    const yCats = hasGroups
      ? Array.from(new Set(spec.groups!.filter((g) => g.trim() !== "")))
      : [spec.ySeries[0]?.name || "Count"];
    const cellVals: number[] = [];
    xCats.forEach((xc) => {
      yCats.forEach((yc) => {
        const vals: number[] = [];
        spec.xValues.forEach((xv, i) => {
          const matchY = !hasGroups || (spec.groups![i] || "") === yc;
          if (String(xv) === xc && matchY) {
            const yv = spec.ySeries[0]?.values[i];
            if (spec.ySeries[0] && yv !== null && Number.isFinite(yv)) vals.push(yv);
            else if (!spec.ySeries[0]) vals.push(1);
          }
        });
        const agg = spec.ySeries[0]
          ? vals.length > 0
            ? vals.reduce((a, b) => a + b, 0) / vals.length
            : 0
          : vals.length;
        cellVals.push(agg);
      });
    });
    const minCell = cellVals.length ? Math.min(...cellVals) : 0;
    const maxCell = cellVals.length ? Math.max(...cellVals) : 0;
    return {
      heading: "Heatmap Summary",
      rows: [
        { label: "X Levels", value: String(xCats.length) },
        { label: "Y Levels", value: String(yCats.length) },
        { label: "Cells", value: String(cellVals.length) },
        { label: "Min Cell", value: fmtStat(minCell, 3) },
        { label: "Max Cell", value: fmtStat(maxCell, 3) },
      ],
    };
  }

  // 12. Time Series & Area Graph
  if (ct === "time-series" || ct === "area-graph") {
    const st = computeBasicStats(firstNums);
    return {
      heading: ct === "time-series" ? "Time Series Stats" : "Area Summary",
      rows: [
        { label: "N", value: String(st?.n ?? 0) },
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        { label: "Min", value: st ? fmtStat(st.min, 4) : "*" },
        { label: "Max", value: st ? fmtStat(st.max, 4) : "*" },
      ],
    };
  }

  // 13. Parallel Coordinates
  if (ct === "parallel-coords") {
    const nVars = spec.ySeries.length;
    const nRows =
      spec.ySeries[0]?.values.filter((v) => v !== null && Number.isFinite(v))
        .length ?? 0;
    return {
      heading: "Multivariate Profile",
      rows: [
        { label: "Variables", value: String(nVars) },
        { label: "Total N", value: String(nRows) },
        {
          label: "Scale",
          value: spec.parallelNormalize !== false ? "Min-Max [0..1]" : "Raw",
        },
      ],
    };
  }

  // 14. Contour Plot, 3D Scatter, 3D Surface
  const xNums = spec.xValues
    .map((v) => (typeof v === "number" ? v : Number(v)))
    .filter((v) => Number.isFinite(v));
  const zNums = (spec.zValues ?? spec.ySeries[1]?.values ?? []).filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const zSt = computeBasicStats(zNums);
  const ySt = computeBasicStats(firstNums);
  const xSt = computeBasicStats(xNums);
  return {
    heading:
      ct === "contour-plot"
        ? "Contour Surface"
        : ct === "surface-3d"
          ? "3D Surface Stats"
          : "3D Scatter Stats",
    rows: [
      { label: "Total N", value: String(zSt?.n ?? ySt?.n ?? xSt?.n ?? 0) },
      { label: "X Mean", value: xSt ? fmtStat(xSt.mean, 3) : "*" },
      { label: "Y Mean", value: ySt ? fmtStat(ySt.mean, 3) : "*" },
      {
        label: "Z Range",
        value:
          spec.contourData != null
            ? `${fmtStat(spec.contourData.z_min, 2)}..${fmtStat(spec.contourData.z_max, 2)}`
            : zSt
              ? `${fmtStat(zSt.min, 2)}..${fmtStat(zSt.max, 2)}`
              : "*",
      },
      ...(zSt ? [{ label: "Z Mean", value: fmtStat(zSt.mean, 3) }] : []),
    ],
  };
}

export interface GraphBottomTableSpec {
  heading: string;
  headers: string[];
  rows: string[][];
  isMatrix?: boolean;
}

/**
 * Compute a Minitab-style structured data & statistics table displayed
 * directly below every Graph Builder visualization (Live UI + HD Exports).
 */
export function computeGraphBottomTable(
  spec: GraphSummaryInputSpec
): GraphBottomTableSpec | null {
  const ct = spec.chartType === "line" ? "line-summary" : spec.chartType;
  const firstY = spec.ySeries[0]?.values ?? [];
  const firstNums = firstY.filter((v): v is number => v !== null && Number.isFinite(v));
  const hasGroups = Boolean(spec.groups && spec.groups.some((g) => g.trim() !== ""));

  // 1. Pareto Chart (Single or BY-variable Multi-Pareto; Minitab matrix when <= 12 categories, else vertical table)
  if (ct === "pareto") {
    const hasBy = Boolean(
      spec.paretoByValues && spec.paretoByValues.some((v) => v.trim() !== "")
    );
    const freqVals = spec.paretoCounts;
    if (hasBy) {
      const byLevels = Array.from(new Set(spec.paretoByValues!.filter((v) => v.trim() !== ""))).sort();
      const rows: string[][] = [];
      byLevels.slice(0, 10).forEach((bv) => {
        const subMap = new Map<string, number>();
        spec.xValues.forEach((xv, i) => {
          if ((spec.paretoByValues![i] || "").trim() !== bv) return;
          const s = xv === null ? "" : String(xv).trim();
          const w = freqVals && freqVals[i] !== null && Number.isFinite(freqVals[i]) ? Number(freqVals[i]) : 1;
          if (s && w > 0) subMap.set(s, (subMap.get(s) ?? 0) + w);
        });
        const sortedSub = Array.from(subMap.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        const subTot = sortedSub.reduce((a, [, c]) => a + c, 0) || 1;
        let run = 0;
        sortedSub.slice(0, 10).forEach(([cat, c]) => {
          run += c;
          rows.push([
            bv,
            cat,
            fmtStat(c, Number.isInteger(c) ? 0 : 2),
            `${((c / subTot) * 100).toFixed(1)}%`,
            `${((run / subTot) * 100).toFixed(1)}%`,
          ]);
        });
      });
      if (rows.length > 0) {
        return {
          heading: `Pareto Data by ${spec.paretoByName || "Group"}`,
          headers: [spec.paretoByName || "By Group", spec.xLabel || "Category", "Count", "Percent", "Cum %"],
          rows,
        };
      }
    }

    const counts = new Map<string, number>();
    spec.xValues.forEach((v, i) => {
      const s = v === null ? "" : String(v).trim();
      const w = freqVals && freqVals[i] !== null && Number.isFinite(freqVals[i]) ? Number(freqVals[i]) : 1;
      if (s && w > 0) counts.set(s, (counts.get(s) ?? 0) + w);
    });
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const total = sorted.reduce((acc, [, c]) => acc + c, 0);
    if (sorted.length === 0 || total <= 0) return null;

    if (sorted.length <= 12) {
      let run = 0;
      const cats = sorted.map(([name]) => name);
      const cntRow = ["Count", ...sorted.map(([, c]) => String(c))];
      const pctRow = ["Percent", ...sorted.map(([, c]) => `${((c / total) * 100).toFixed(1)}%`)];
      const cumRow = [
        "Cum %",
        ...sorted.map(([, c]) => {
          run += c;
          return `${((run / total) * 100).toFixed(1)}%`;
        }),
      ];
      return {
        heading: `Pareto Data — ${spec.xLabel || "Category"}`,
        headers: [spec.xLabel || "Category", ...cats],
        rows: [cntRow, pctRow, cumRow],
        isMatrix: true,
      };
    }

    let run = 0;
    return {
      heading: `Pareto Data Table — ${spec.xLabel || "Category"}`,
      headers: [spec.xLabel || "Category", "Count", "Percent", "Cum %"],
      rows: sorted.slice(0, 20).map(([name, c]) => {
        run += c;
        return [
          name,
          String(c),
          `${((c / total) * 100).toFixed(2)}%`,
          `${((run / total) * 100).toFixed(2)}%`,
        ];
      }),
    };
  }

  // 2. Bar Chart & Pie Chart
  if (ct === "bar" || ct === "pie") {
    const summaryFn =
      ct === "pie"
        ? spec.variation === "values-table" && spec.ySeries.length > 0
          ? "sum"
          : "count"
        : spec.variation === "values-table" && spec.ySeries.length > 0
          ? "sum"
          : spec.variation?.startsWith("counts-")
            ? "count"
            : spec.summaryFn ?? (spec.ySeries.length > 0 ? "mean" : "count");
    const xCats = Array.from(
      new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String))
    );
    if (xCats.length === 0) return null;

    const buckets = xCats.map((xc) => {
      const vals: number[] = [];
      spec.xValues.forEach((xv, i) => {
        if (String(xv) === xc) {
          const yv = spec.ySeries[0]?.values[i];
          if (spec.ySeries[0] && summaryFn !== "count") {
            if (yv !== null && Number.isFinite(yv)) vals.push(yv);
          } else {
            vals.push(1);
          }
        }
      });
      let agg = vals.length;
      if (spec.ySeries[0] && summaryFn !== "count") {
        if (vals.length === 0) agg = 0;
        else if (summaryFn === "sum") agg = vals.reduce((a, b) => a + b, 0);
        else if (summaryFn === "median") {
          const s = vals.slice().sort((a, b) => a - b);
          agg = weibullPercentile(s, 0.5);
        } else {
          agg = vals.reduce((a, b) => a + b, 0) / vals.length;
        }
      }
      return { name: xc, n: vals.length, value: agg };
    });

    const sorted =
      ct === "pie" ? buckets.slice().sort((a, b) => b.value - a.value) : buckets;
    const sumVals = sorted.reduce((acc, b) => acc + Math.max(0, b.value), 0) || 1;
    let cum = 0;
    const rows = sorted.slice(0, 16).map((b) => {
      const share = (Math.max(0, b.value) / sumVals) * 100;
      cum += share;
      return [
        b.name,
        String(b.n),
        fmtStat(b.value, summaryFn === "count" ? 0 : 4),
        `${share.toFixed(1)}%`,
        `${cum.toFixed(1)}%`,
      ];
    });
    return {
      heading: ct === "pie" ? "Pie Slice Breakdown" : `Category Summary (${summaryFn})`,
      headers: [spec.xLabel || "Category", "N", summaryFn === "count" ? "Count" : `${summaryFn}`, "% Share", "Cum %"],
      rows,
    };
  }

  // 3. Boxplot, Interval, Individual Value, Line Summary
  if (ct === "boxplot" || ct === "interval" || ct === "individual-value" || ct === "line-summary") {
    const groupedBuckets: { name: string; vals: number[] }[] = [];
    const xCats = Array.from(
      new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String))
    );
    const hasExplicitGroupCols = Boolean(
      spec.groupCols && spec.groupCols.some((gc) => gc.values.some((v) => v.trim() !== ""))
    );
    const xIsCat =
      !hasExplicitGroupCols &&
      spec.variation !== "multi-y-grouped" &&
      spec.variation !== "one-y-grouped" &&
      xCats.length > 0 &&
      xCats.some((c) => !Number.isFinite(Number(c)));
    if (xIsCat && spec.ySeries[0]) {
      xCats.slice(0, 24).forEach((xc) => {
        const vals: number[] = [];
        spec.xValues.forEach((xv, i) => {
          const yv = spec.ySeries[0].values[i];
          if (String(xv) === xc && yv !== null && Number.isFinite(yv)) vals.push(yv);
        });
        if (vals.length > 0) groupedBuckets.push({ name: xc, vals });
      });
    } else {
      const grouped = buildGroupedBuckets(spec);
      grouped.buckets.slice(0, 24).forEach((b) => {
        groupedBuckets.push({ name: b.label, vals: b.vals });
      });
    }
    if (groupedBuckets.length === 0) return null;

    return {
      heading:
        ct === "boxplot"
          ? "Quartile & Descriptive Summary"
          : ct === "interval"
            ? "Group Means & 95% Confidence Intervals"
            : "Group Summary Statistics",
      headers: ["Group / Variable", "N", "Mean", "StDev", "SE Mean", "Q1", "Median", "Q3", "IQR", "95% CI"],
      rows: groupedBuckets.map((b) => {
        const st = computeBasicStats(b.vals)!;
        return [
          b.name,
          String(st.n),
          fmtStat(st.mean, 4),
          fmtStat(st.stdev, 4),
          fmtStat(st.seMean, 4),
          fmtStat(st.q1, 4),
          fmtStat(st.median, 4),
          fmtStat(st.q3, 4),
          fmtStat(st.iqr, 4),
          `(${fmtStat(st.ciLow, 4)}, ${fmtStat(st.ciHigh, 4)})`,
        ];
      }),
    };
  }

  // 4. Histogram, Dotplot, Stem-and-Leaf, Probability Plot, ECDF
  if (ct === "histogram" || ct === "dotplot" || ct === "stem-and-leaf" || ct === "probability-plot" || ct === "ecdf") {
    const grouped = buildGroupedBuckets(spec);
    const validList = grouped.buckets.slice(0, 16).map((b) => ({ name: b.label, vals: b.vals }));
    if (validList.length === 0) return null;

    return {
      heading: ct === "probability-plot" ? "Distribution & Normality Summary" : "Distribution Data Summary",
      headers: ["Variable / Group", "N", "Mean", "StDev", "Min", "Q1", "Median", "Q3", "Max", "AD", "P-Value"],
      rows: validList.map((s) => {
        const st = computeBasicStats(s.vals)!;
        const ad =
          ct === "probability-plot" && spec.probPlotData && validList.length === 1
            ? { ad: spec.probPlotData.anderson_darling.ad, pValue: spec.probPlotData.anderson_darling.p_value }
            : computeAndersonDarlingNormal(s.vals);
        return [
          s.name,
          String(st.n),
          fmtStat(st.mean, 4),
          fmtStat(st.stdev, 4),
          fmtStat(st.min, 4),
          fmtStat(st.q1, 4),
          fmtStat(st.median, 4),
          fmtStat(st.q3, 4),
          fmtStat(st.max, 4),
          fmtStat(ad.ad, 3),
          ad.pValue != null ? fmtStat(ad.pValue, 4) : "*",
        ];
      }),
    };
  }

  // 5. Probability Distribution Plot
  if (ct === "prob-dist") {
    const pd = spec.probDistData;
    if (!pd) return null;
    if (pd.view_mode === "single" || pd.view_mode === "vary_params" || pd.view_mode === "two_distributions") {
      if (pd.extra_series && pd.extra_series.length > 0) {
        return {
          heading: "Probability Distribution Comparison",
          headers: ["Curve", "Distribution", "Support / Function"],
          rows: pd.extra_series.map((s) => [
            s.label,
            s.distribution,
            `${s.is_discrete ? "Discrete" : "Continuous"} (${pd.curve_mode === "cdf" ? "CDF" : s.is_discrete ? "PMF" : "PDF"})`,
          ]),
        };
      }
      return {
        heading: "Probability Distribution Summary",
        headers: ["Distribution", "Specification", "Mean", "StDev"],
        rows: [[pd.distribution, pd.subtitle ?? pd.distribution, pd.mean != null ? fmtStat(pd.mean, 4) : "*", pd.stdev != null ? fmtStat(pd.stdev, 4) : "*"]],
      };
    }
    const bounds =
      pd.c_low != null && pd.c_high != null
        ? `[${fmtStat(pd.c_low, 4)}, ${fmtStat(pd.c_high, 4)}]`
        : pd.c_high != null
          ? fmtStat(pd.c_high, 4)
          : pd.c_low != null
            ? fmtStat(pd.c_low, 4)
            : "*";
    return {
      heading: "Probability Distribution Parameters",
      headers: ["Distribution", "Tail Region", "Critical X / Bound(s)", "Shaded Probability"],
      rows: [[pd.distribution, pd.tail || "*", bounds, fmtStat(pd.shaded_prob, 5)]],
    };
  }

  // 6. Scatter, Binned Scatter, Bubble, Marginal Plot
  if (ct === "scatter" || ct === "binned-scatter" || ct === "bubble" || ct === "marginal-plot") {
    const firstGrpCol = spec.groupCols?.[0]?.values ?? spec.groups;
    const useGrp =
      spec.variation !== "scatter-simple" &&
      spec.variation !== "scatter-regression" &&
      Boolean(firstGrpCol && firstGrpCol.some((g) => g.trim() !== ""));
    const groupsList =
      useGrp && spec.ySeries[0]
        ? Array.from(new Set(firstGrpCol!.filter((g) => g.trim() !== "")))
            .sort()
            .slice(0, 12)
            .map((g) => {
              const gx: (string | number | null)[] = [];
              const gy: (number | null)[] = [];
              spec.ySeries[0].values.forEach((yv, i) => {
                if ((firstGrpCol![i] || "") === g) {
                  gx.push(spec.xValues[i] ?? null);
                  gy.push(yv ?? null);
                }
              });
              return { label: g, xs: gx, ys: gy };
            })
        : spec.ySeries.slice(0, 12).map((s) => ({
            label: `${s.name} vs ${spec.xLabel || "X"}`,
            xs: spec.xValues,
            ys: s.values,
          }));
    if (groupsList.length === 0) return null;

    return {
      heading: "Correlation & Linear Fit Summary",
      headers: ["Series / Group", "N", "Pearson r", "R-Sq", "S", "Slope", "Intercept", "P-Value"],
      rows: groupsList.map((g) => {
        const reg = computePearsonStats(g.xs, g.ys);
        const validN = g.ys.filter((v, idx) => v !== null && Number.isFinite(v) && Number.isFinite(Number(g.xs[idx]))).length;
        return [
          g.label,
          String(reg?.n ?? validN),
          reg ? fmtStat(reg.r, 4) : "*",
          reg ? `${(reg.rSq * 100).toFixed(2)}%` : "*",
          reg ? fmtStat(reg.s, 4) : "*",
          reg ? fmtStat(reg.slope, 4) : "*",
          reg ? fmtStat(reg.intercept, 4) : "*",
          reg ? fmtStat(reg.pValue, 4) : "*",
        ];
      }),
    };
  }

  // 7. Matrix Plot & Correlogram
  if (ct === "matrix-plot" || ct === "correlogram") {
    const vars = spec.correlogramData?.variables ?? spec.ySeries.map((s) => s.name);
    const corrMat = spec.correlogramData?.r_matrix ?? spec.correlogramData?.matrix;
    if (vars.length < 2) return null;
    const rows = vars.slice(0, 8).map((vName, ri) => {
      const cells = vars.slice(0, 8).map((_, ci) => {
        if (ri === ci) return "1.000";
        if (corrMat && corrMat[ri] && Number.isFinite(corrMat[ri][ci])) {
          return corrMat[ri][ci].toFixed(3);
        }
        const st =
          spec.ySeries[ri] && spec.ySeries[ci]
            ? computePearsonStats(spec.ySeries[ri].values, spec.ySeries[ci].values)
            : null;
        return st ? st.r.toFixed(3) : "*";
      });
      return [vName, ...cells];
    });
    return {
      heading: "Pairwise Correlation Matrix (Pearson r)",
      headers: ["Variable", ...vars.slice(0, 8)],
      rows,
    };
  }

  // 8. Heatmap
  if (ct === "heatmap") {
    const xCats = Array.from(
      new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String))
    );
    const yCats = hasGroups
      ? Array.from(new Set(spec.groups!.filter((g) => g.trim() !== "")))
      : [spec.ySeries[0]?.name || "Count"];
    const cellVals: number[] = [];
    xCats.forEach((xc) => {
      yCats.forEach((yc) => {
        const vals: number[] = [];
        spec.xValues.forEach((xv, i) => {
          const matchY = !hasGroups || (spec.groups![i] || "") === yc;
          if (String(xv) === xc && matchY) {
            const yv = spec.ySeries[0]?.values[i];
            if (spec.ySeries[0] && yv !== null && Number.isFinite(yv)) vals.push(yv);
            else if (!spec.ySeries[0]) vals.push(1);
          }
        });
        cellVals.push(spec.ySeries[0] ? (vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0) : vals.length);
      });
    });
    const st = computeBasicStats(cellVals);
    return {
      heading: "Heatmap Matrix Summary",
      headers: ["X Levels", "Y Levels", "Total Cells", "Min Cell", "Mean Cell", "Max Cell"],
      rows: [
        [
          String(xCats.length),
          String(yCats.length),
          String(cellVals.length),
          st ? fmtStat(st.min, 3) : "*",
          st ? fmtStat(st.mean, 3) : "*",
          st ? fmtStat(st.max, 3) : "*",
        ],
      ],
    };
  }

  // 9. Time Series, Area Graph, Parallel Coordinates
  if (ct === "time-series" || ct === "area-graph" || ct === "parallel-coords") {
    const validSeries = spec.ySeries
      .slice(0, 12)
      .map((s) => ({ name: s.name, vals: s.values.filter((v): v is number => v !== null && Number.isFinite(v)) }))
      .filter((s) => s.vals.length > 0);
    if (validSeries.length === 0) return null;
    return {
      heading: "Series Descriptive Data",
      headers: ["Series", "N", "Mean", "StDev", "Min", "Median", "Max", "First → Last"],
      rows: validSeries.map((s) => {
        const st = computeBasicStats(s.vals)!;
        const first = s.vals[0];
        const last = s.vals[s.vals.length - 1];
        return [
          s.name,
          String(st.n),
          fmtStat(st.mean, 4),
          fmtStat(st.stdev, 4),
          fmtStat(st.min, 4),
          fmtStat(st.median, 4),
          fmtStat(st.max, 4),
          `${fmtStat(first, 3)} → ${fmtStat(last, 3)}`,
        ];
      }),
    };
  }

  // 10. Contour Plot, 3D Scatter, 3D Surface
  const xNums = spec.xValues
    .map((v) => (typeof v === "number" ? v : Number(v)))
    .filter((v) => Number.isFinite(v));
  const zNums = (spec.zValues ?? spec.ySeries[1]?.values ?? []).filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const axes: { axis: string; name: string; st: BasicSampleStats | null }[] = [
    { axis: "X", name: spec.xLabel || "X", st: computeBasicStats(xNums) },
    { axis: "Y", name: spec.ySeries[0]?.name || spec.yLabel || "Y", st: computeBasicStats(firstNums) },
    { axis: "Z", name: spec.zLabel || "Z", st: computeBasicStats(zNums) },
  ];
  return {
    heading: "3D / Surface Variable Data Summary",
    headers: ["Axis", "Variable", "N", "Mean", "StDev", "Min", "Median", "Max"],
    rows: axes.map((a) => [
      a.axis,
      a.name,
      String(a.st?.n ?? 0),
      a.st ? fmtStat(a.st.mean, 4) : "*",
      a.st ? fmtStat(a.st.stdev, 4) : "*",
      a.st ? fmtStat(a.st.min, 4) : "*",
      a.st ? fmtStat(a.st.median, 4) : "*",
      a.st ? fmtStat(a.st.max, 4) : "*",
    ]),
  };
}
