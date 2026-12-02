import React from "react";
import { HistogramChartSvg, NormalProbPlotSvg, ScatterGroupSvg } from "./SvgCharts";

function normPpf(p: number): number {
  if (p <= 0) return -6;
  if (p >= 1) return 6;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > phigh) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

interface ResidualPlotsProps {
  title?: string;
  fitted?: (number | null)[];
  residuals?: (number | null)[];
  stdResiduals?: (number | null)[];
  mode?: string;
  residualType?: string;
}

export const ResidualPlotsPanel: React.FC<ResidualPlotsProps> = ({
  title = "Residual Plots",
  fitted = [],
  residuals = [],
  stdResiduals = [],
  mode = "four_in_one",
  residualType = "regular",
}) => {
  const useStd = residualType === "standardized" && stdResiduals.length === residuals.length;
  const rawRes = useStd ? stdResiduals : residuals;
  const resLabel = useStd ? "Standardized Residual" : "Residual";

  const pairs: { fit: number; res: number; order: number }[] = [];
  for (let i = 0; i < rawRes.length; i += 1) {
    const rv = rawRes[i];
    const fv = fitted[i];
    if (typeof rv === "number" && Number.isFinite(rv)) {
      pairs.push({
        fit: typeof fv === "number" && Number.isFinite(fv) ? fv : i + 1,
        res: rv,
        order: i + 1,
      });
    }
  }
  if (pairs.length < 3) return null;

  const resArr = pairs.map((pt) => pt.res);
  const fitArr = pairs.map((pt) => pt.fit);
  const ordArr = pairs.map((pt) => pt.order);
  const n = resArr.length;

  const sorted = [...resArr].sort((a, b) => a - b);
  const zScores = sorted.map((_, idx) => normPpf((idx + 1 - 0.375) / (n + 0.25)));
  const meanR = resArr.reduce((a, b) => a + b, 0) / n;
  const sdR = Math.sqrt(Math.max(1e-12, resArr.reduce((s, v) => s + (v - meanR) ** 2, 0) / Math.max(1, n - 1)));
  const zLine = [-2.5, 2.5];
  const fitXLine = zLine.map((z) => meanR + z * sdR);

  // Histogram bins
  const rMin = sorted[0];
  const rMax = sorted[n - 1];
  const nBins = Math.max(4, Math.min(15, Math.ceil(Math.log2(n) + 1)));
  const span = Math.max(1e-9, rMax - rMin);
  const binW = span / nBins;
  const binEdges = Array.from({ length: nBins + 1 }, (_, i) => rMin + i * binW);
  const counts = Array(nBins).fill(0);
  sorted.forEach((v) => {
    const idx = Math.min(nBins - 1, Math.max(0, Math.floor((v - rMin) / binW)));
    counts[idx] += 1;
  });

  const showNormHist = mode === "four_in_one" || mode === "hist_norm";
  const showFitsOrder = mode === "four_in_one" || mode === "fits_order";

  return (
    <div style={{ marginTop: 12 }}>
      <div className="mt-section-title">{title}</div>
      <div className="sixpack-grid" data-export-plate="true">
        {showNormHist && (
          <>
            <div className="panel-box">
              <NormalProbPlotSvg
                title={`Normal Probability Plot (${resLabel})`}
                pointsX={sorted}
                pointsZ={zScores}
                fitX={fitXLine}
                fitZ={zLine}
                compact
                height={250}
              />
            </div>
            <div className="panel-box">
              <HistogramChartSvg
                title={`Histogram of ${resLabel}s`}
                binEdges={binEdges}
                counts={counts}
                compact
                height={250}
              />
            </div>
          </>
        )}
        {showFitsOrder && (
          <>
            <div className="panel-box">
              <ScatterGroupSvg
                title={`${resLabel}s vs Fits`}
                xLabel="Fitted Value"
                yLabel={resLabel}
                xs={fitArr}
                ys={resArr}
                height={250}
              />
            </div>
            <div className="panel-box">
              <ScatterGroupSvg
                title={`${resLabel}s vs Order`}
                xLabel="Observation Order"
                yLabel={resLabel}
                xs={ordArr}
                ys={resArr}
                height={250}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
