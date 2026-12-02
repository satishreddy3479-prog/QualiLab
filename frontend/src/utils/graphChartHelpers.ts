import type { ContourGridResponse } from "./api";
import { tCrit975, weibullPercentile } from "./chartStatsHelper";

export const SERIES_COLORS = [
  "#4F46E5",
  "#E11D48",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#0284C7",
  "#DB2777",
  "#65A30D",
];

export function fmtVal(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "*";
  if (Math.abs(v) >= 10000 || (Math.abs(v) > 0 && Math.abs(v) < 0.001)) {
    return v.toPrecision(4);
  }
  return Number(v.toFixed(digits)).toString();
}

export function normCdfApprox(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

export function normPpfApprox(p: number): number {
  const clamped = Math.max(1e-8, Math.min(1 - 1e-8, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (clamped < plow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped > phigh) {
    const q = Math.sqrt(-2 * Math.log(1 - clamped));
    return -(
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  const q = clamped - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

export function pearsonR(xs: (number | null)[], ys: (number | null)[]): number | null {
  const px: number[] = [];
  const py: number[] = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (x !== null && y !== null && Number.isFinite(x) && Number.isFinite(y)) {
      px.push(x);
      py.push(y);
    }
  }
  if (px.length < 3) return null;
  const mx = px.reduce((a, b) => a + b, 0) / px.length;
  const my = py.reduce((a, b) => a + b, 0) / py.length;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < px.length; i += 1) {
    const dx = px[i] - mx;
    const dy = py[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den > 1e-15 ? num / den : null;
}

export function computeOlsWithCi(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 3) return null;
  const xBar = xs.reduce((a, b) => a + b, 0) / n;
  const yBar = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - xBar;
    const dy = ys[i] - yBar;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx <= 1e-15) return null;
  const slope = sxy / sxx;
  const intercept = yBar - slope * xBar;
  let sse = 0;
  for (let i = 0; i < n; i += 1) {
    const err = ys[i] - (intercept + slope * xs[i]);
    sse += err * err;
  }
  const s = Math.sqrt(sse / Math.max(1, n - 2));
  const t = tCrit975(n - 2);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const steps = 40;
  const gridX: number[] = [];
  const fit: number[] = [];
  const ciLow: number[] = [];
  const ciHigh: number[] = [];
  for (let k = 0; k <= steps; k += 1) {
    const x = minX + ((maxX - minX) * k) / steps;
    const yHat = intercept + slope * x;
    const seMean = s * Math.sqrt(1 / n + ((x - xBar) ** 2) / sxx);
    gridX.push(x);
    fit.push(yHat);
    ciLow.push(yHat - t * seMean);
    ciHigh.push(yHat + t * seMean);
  }
  const rSq = syy > 1e-15 ? Math.max(0, 1 - sse / syy) : 1;
  return { gridX, fit, ciLow, ciHigh, slope, intercept, rSq };
}

export function computeLoess(xs: number[], ys: number[], span = 0.45) {
  const n = xs.length;
  if (n < 5) return null;
  const pairs = xs.map((x, i) => ({ x, y: ys[i] })).sort((a, b) => a.x - b.x);
  const minX = pairs[0].x;
  const maxX = pairs[n - 1].x;
  if (maxX <= minX) return null;

  const q = Math.max(3, Math.min(n, Math.ceil(span * n)));
  const gridCount = Math.min(45, n);
  const outX: number[] = [];
  const outY: number[] = [];

  for (let k = 0; k < gridCount; k += 1) {
    const x0 = minX + ((maxX - minX) * k) / (gridCount - 1);
    const dists = pairs.map((p) => ({ ...p, d: Math.abs(p.x - x0) })).sort((a, b) => a.d - b.d);
    const h = Math.max(dists[q - 1].d, 1e-12);
    let sw = 0;
    let swx = 0;
    let swy = 0;
    let swxx = 0;
    let swxy = 0;
    for (let i = 0; i < q; i += 1) {
      const u = dists[i].d / h;
      if (u >= 1) continue;
      const w = (1 - u ** 3) ** 3;
      const xi = dists[i].x;
      const yi = dists[i].y;
      sw += w;
      swx += w * xi;
      swy += w * yi;
      swxx += w * xi * xi;
      swxy += w * xi * yi;
    }
    if (sw <= 1e-15) continue;
    const denom = sw * swxx - swx * swx;
    const yHat =
      Math.abs(denom) > 1e-12
        ? (swxx * swy - swx * swxy) / denom + ((sw * swxy - swx * swy) / denom) * x0
        : swy / sw;
    outX.push(x0);
    outY.push(yHat);
  }
  return outX.length >= 2 ? { x: outX, y: outY } : null;
}

/** Deterministic IDW grid fallback for Contour/3D Surface when backend payload is still loading */
export function computeIdwContourGrid(xs: number[], ys: number[], zs: number[], gs = 24): ContourGridResponse | null {
  if (xs.length < 4) return null;
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  if (xMax <= xMin || yMax <= yMin) return null;

  const gx = Array.from({ length: gs }, (_, i) => xMin + ((xMax - xMin) * i) / (gs - 1));
  const gy = Array.from({ length: gs }, (_, i) => yMin + ((yMax - yMin) * i) / (gs - 1));
  const zMat: number[][] = [];
  let zMin = Infinity;
  let zMax = -Infinity;

  for (let yi = 0; yi < gs; yi += 1) {
    const row: number[] = [];
    for (let xi = 0; xi < gs; xi += 1) {
      let wSum = 0;
      let wzSum = 0;
      let exact: number | null = null;
      for (let k = 0; k < xs.length; k += 1) {
        const dx = (gx[xi] - xs[k]) / (xMax - xMin);
        const dy = (gy[yi] - ys[k]) / (yMax - yMin);
        const d2 = dx * dx + dy * dy;
        if (d2 < 1e-12) {
          exact = zs[k];
          break;
        }
        const w = 1 / d2;
        wSum += w;
        wzSum += w * zs[k];
      }
      const val = exact !== null ? exact : wzSum / Math.max(wSum, 1e-12);
      zMin = Math.min(zMin, val);
      zMax = Math.max(zMax, val);
      row.push(val);
    }
    zMat.push(row);
  }
  return {
    x_grid: gx,
    y_grid: gy,
    z_matrix: zMat,
    z_min: zMin,
    z_max: zMax,
    levels: Array.from({ length: 8 }, (_, k) => zMin + ((zMax - zMin) * k) / 7),
    n_points: xs.length,
  };
}

export function aggregateValues(vals: number[], fn: "count" | "mean" | "median" | "sum"): number | null {
  if (fn === "count") return vals.length;
  if (vals.length === 0) return null;
  if (fn === "sum") return vals.reduce((a, b) => a + b, 0);
  if (fn === "median") {
    const s = vals.slice().sort((a, b) => a - b);
    return weibullPercentile(s, 0.5);
  }
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
