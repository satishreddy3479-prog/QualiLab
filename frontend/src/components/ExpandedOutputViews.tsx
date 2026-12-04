import React from "react";
import { OutputItem } from "../types/minitab";
import {
  AcceptanceOcCurveSvg,
  AcfBarSvg,
  ChiSquareGofBarSvg,
  ControlChartSvg,
  CorrespondenceBiplotSvg,
  DendrogramSvg,
  EquivalenceIntervalSvg,
  FittedLineChartSvg,
  GroupIntervalPlotSvg,
  HistogramChartSvg,
  PowerCurveSvg,
  ScatterGroupSvg,
  TaguchiMainEffectsSvg,
  TimeSeriesOverlaySvg,
  WeibullSurvivalSvg,
} from "./SvgCharts";
import { ResidualPlotsPanel } from "./ResidualPlotsPanel";
import { SecondaryPlotsPanel } from "./SecondaryPlotsPanel";

function fmt(v: unknown, digits = 4): string {
  if (v === null || v === undefined) return "*";
  const num = Number(v);
  if (!Number.isFinite(num)) return String(v);
  if (Math.abs(num) >= 1e5 || (Math.abs(num) > 0 && Math.abs(num) < 1e-4)) {
    return num.toExponential(3);
  }
  return Number(num.toFixed(digits)).toString();
}

const PCell: React.FC<{ p: unknown }> = ({ p }) => {
  if (p === null || p === undefined) return <td className="num">*</td>;
  const val = Number(p);
  const sig = Number.isFinite(val) && val < 0.05;
  return (
    <td className={`num ${sig ? "p-sig" : ""}`} title={sig ? "Significant at alpha = 0.05" : ""}>
      {Number.isFinite(val) ? (val < 0.0005 ? "0.000" : val.toFixed(3)) : "*"}
    </td>
  );
};

const HypothesisFooter: React.FC<{ p: Record<string, any> }> = ({ p }) => {
  if (!p.h0 && !p.decision && !p.practical_interpretation) return null;
  return (
    <div style={{ marginTop: 8, padding: "6px 10px", background: "var(--surface-sub, rgba(148,163,184,0.08))", borderRadius: 4, fontSize: 12 }}>
      {p.h0 && <div><strong>Null Hypothesis (H0):</strong> {String(p.h0)}</div>}
      {p.h1 && <div><strong>Alternative (H1):</strong> {String(p.h1)}</div>}
      {p.decision && <div style={{ marginTop: 3 }}><strong>Decision:</strong> {String(p.decision)}</div>}
      {p.practical_interpretation && <div style={{ marginTop: 2, opacity: 0.9 }}>{String(p.practical_interpretation)}</div>}
    </div>
  );
};

function buildHistBins(raw: unknown): { binEdges: number[]; counts: number[] } | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const vals = raw.map(Number).filter((v) => Number.isFinite(v));
  if (vals.length === 0) return null;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min === max) {
    return { binEdges: [min - 0.5, max + 0.5], counts: [vals.length] };
  }
  const k = Math.min(24, Math.max(8, Math.ceil(Math.log2(vals.length) + 1)));
  const width = (max - min) / k;
  const binEdges = Array.from({ length: k + 1 }, (_, i) => min + i * width);
  const counts = new Array<number>(k).fill(0);
  for (const v of vals) {
    const idx = Math.min(k - 1, Math.max(0, Math.floor((v - min) / width)));
    counts[idx] += 1;
  }
  return { binEdges, counts };
}

export const ExpandedOutputView: React.FC<{ item: OutputItem }> = ({ item }) => {
  const p = item.payload as Record<string, any>;
  const ui = (p._uiOptions ?? {}) as Record<string, any>;

  switch (item.toolId) {
    case "one-sample-z":
      return (
        <>
          <table className="mt-table">
            <thead>
              <tr><th>Variable</th><th className="num">N</th><th className="num">N*</th><th className="num">Mean</th><th className="num">SE Mean</th><th className="num">95% CI</th><th className="num">Z-Value</th><th className="num">P-Value</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>{p.variable}</td><td className="num">{p.n}</td><td className="num">{p.n_missing}</td>
                <td className="num">{fmt(p.mean)}</td><td className="num">{fmt(p.se_mean)}</td>
                <td className="num">({fmt(p.ci_low)}, {fmt(p.ci_high)})</td>
                <td className="num">{fmt(p.z_value, 2)}</td><PCell p={p.p_value} />
              </tr>
            </tbody>
          </table>
          <SecondaryPlotsPanel plotData={p.plot_data} uiOptions={ui} titleLabel={String(p.variable ?? "Sample")} />
        </>
      );

    case "poisson-rate-1sample": {
      const nObsVal = p.n_obs ?? p.length_of_observation;
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      const ciLabel = p.method === "normal" ? `${confPct} Normal CI` : `${confPct} Exact CI`;
      return (
        <>
          <table className="mt-table">
            <thead>
              <tr>
                <th className="num">Total Occurrences</th>
                <th className="num">Length (N)</th>
                <th className="num">Sample Rate</th>
                <th className="num">Hypothesized Rate</th>
                <th>Method</th>
                <th className="num">{ciLabel}</th>
                <th className="num">P-Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="num">{p.occurrences}</td>
                <td className="num">{fmt(nObsVal)}</td>
                <td className="num">{fmt(p.sample_rate)}</td>
                <td className="num">{fmt(p.hypothesized_rate)}</td>
                <td>{p.method === "normal" ? "Normal Approx" : "Exact"}</td>
                <td className="num">({fmt(p.ci_low)}, {fmt(p.ci_high)})</td>
                <PCell p={p.p_value} />
              </tr>
            </tbody>
          </table>
          {p.alternative && (
            <div style={{ marginTop: 6, fontSize: 12 }}>
              <strong>Alternative:</strong> {p.alternative}
            </div>
          )}
        </>
      );
    }

    case "poisson-rate-2sample": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Sample</th><th className="num">Occurrences</th><th className="num">Length</th><th className="num">Rate of Occurrence</th></tr></thead>
            <tbody>
              <tr><td>Sample 1</td><td className="num">{p.sample1?.occurrences}</td><td className="num">{fmt(p.sample1?.length)}</td><td className="num">{fmt(p.sample1?.rate)}</td></tr>
              <tr><td>Sample 2</td><td className="num">{p.sample2?.occurrences}</td><td className="num">{fmt(p.sample2?.length)}</td><td className="num">{fmt(p.sample2?.rate)}</td></tr>
            </tbody>
          </table>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            <strong>Method:</strong> {p.method === "normal" ? "Normal Approx" : "Exact"} &nbsp;|&nbsp;{" "}
            <strong>Difference (R1 - R2):</strong> {fmt(p.difference)} &nbsp;|&nbsp;{" "}
            <strong>{confPct} CI:</strong> ({fmt(p.ci_low)}, {fmt(p.ci_high)}) &nbsp;|&nbsp;{" "}
            <strong>P-Value ({p.alternative ?? "two-sided"}):</strong> {fmt(p.p_value, 4)}
          </div>
        </>
      );
    }

    case "variance-1sample": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Variable</th>
                <th className="num">N</th>
                <th className="num">N*</th>
                <th className="num">StDev</th>
                <th className="num">Variance</th>
                <th className="num">{confPct} CI (Bonett)</th>
                <th className="num">{confPct} CI (Chi-Square)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{p.variable}</td>
                <td className="num">{p.n}</td>
                <td className="num">{p.n_missing ?? 0}</td>
                <td className="num">{fmt(p.stdev)}</td>
                <td className="num">{fmt(p.variance)}</td>
                <td className="num">({fmt(p.bonett_ci_low)}, {fmt(p.bonett_ci_high)})</td>
                <td className="num">({fmt(p.ci_stdev_low)}, {fmt(p.ci_stdev_high)})</td>
              </tr>
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead>
              <tr><th>Method</th><th className="num">DF</th><th className="num">Test Statistic</th><th className="num">P-Value</th></tr>
            </thead>
            <tbody>
              {p.bonett_p_value != null && (
                <tr>
                  <td>Bonett</td>
                  <td className="num">&mdash;</td>
                  <td className="num">{fmt(p.bonett_stat, 2)}</td>
                  <PCell p={p.bonett_p_value} />
                </tr>
              )}
              <tr>
                <td>Chi-Square</td>
                <td className="num">{p.df}</td>
                <td className="num">{fmt(p.chi2_stat, 2)}</td>
                <PCell p={p.p_value} />
              </tr>
            </tbody>
          </table>
          <SecondaryPlotsPanel plotData={p.plot_data} uiOptions={ui} titleLabel={String(p.variable ?? "Sample")} />
        </>
      );
    }

    case "variance-2sample": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && p.ratio_stdev != null && p.bonett_ci_low != null && p.bonett_ci_high != null && (
            <GroupIntervalPlotSvg
              title={`2-Sample StDev Ratio (${confPct} Bonett & F CIs vs 1.0)`}
              yLabel="Ratio (σ1 / σ2)"
              referenceValue={1.0}
              referenceLabel="Ratio=1"
              items={[
                { label: "Bonett Ratio CI", estimate: Number(p.ratio_stdev), ciLow: Number(p.bonett_ci_low), ciHigh: Number(p.bonett_ci_high) },
                ...(p.ci_ratio_stdev_low != null && p.ci_ratio_stdev_high != null
                  ? [{ label: "F-Test Ratio CI", estimate: Number(p.ratio_stdev), ciLow: Number(p.ci_ratio_stdev_low), ciHigh: Number(p.ci_ratio_stdev_high) }]
                  : []),
              ]}
            />
          )}
          <table className="mt-table">
            <thead><tr><th>Sample</th><th className="num">N</th><th className="num">StDev</th><th className="num">Variance</th></tr></thead>
            <tbody>
              {(p.samples as any[] ?? []).map((s, i) => (
                <tr key={i}><td>{s.label}</td><td className="num">{s.n}</td><td className="num">{fmt(s.stdev)}</td><td className="num">{fmt(s.variance)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            <strong>Ratio (&sigma;1/&sigma;2):</strong> {fmt(p.ratio_stdev)} &nbsp;|&nbsp;{" "}
            <strong>{confPct} Bonett CI:</strong> ({fmt(p.bonett_ci_low)}, {fmt(p.bonett_ci_high)}) &nbsp;|&nbsp;{" "}
            <strong>{confPct} F CI:</strong> ({fmt(p.ci_ratio_stdev_low)}, {fmt(p.ci_ratio_stdev_high)})
          </div>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead>
              <tr><th>Method</th><th className="num">Test Statistic</th><th className="num">P-Value</th></tr>
            </thead>
            <tbody>
              {p.bonett_p_value != null && (
                <tr><td>Bonett</td><td className="num">{fmt(p.bonett_stat, 2)}</td><PCell p={p.bonett_p_value} /></tr>
              )}
              <tr><td>F-Test</td><td className="num">{fmt(p.f_stat ?? p.ratio_variance, 3)}</td><PCell p={p.f_p_value} /></tr>
              <tr><td>Levene&apos;s</td><td className="num">{fmt(p.levene_stat, 3)}</td><PCell p={p.levene_p_value} /></tr>
            </tbody>
          </table>
        </div>
      );
    }

    case "correlation": {
      const isCov = p.method === "covariance";
      const valHeader = isCov ? "Covariance" : `Correlation (${p.method})`;
      const labels = (p.labels ?? []) as string[];
      const matrix = (p.matrix ?? []) as number[][];
      const pMatrix = (p.p_matrix ?? []) as number[][];
      return (
        <>
          <div style={{ marginBottom: 6, fontSize: 12 }}>
            <strong>Method:</strong> {p.method} &nbsp;|&nbsp; <strong>Missing Data:</strong> {p.missing_mode ?? "listwise"}
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Sample 1</th>
                <th>Sample 2</th>
                <th className="num">N</th>
                <th className="num">{valHeader}</th>
                <th className="num">P-Value</th>
              </tr>
            </thead>
            <tbody>
              {(p.pairs as any[] ?? []).map((r, i) => (
                <tr key={i}>
                  <td>{r.var1}</td>
                  <td>{r.var2}</td>
                  <td className="num">{r.n ?? p.n}</td>
                  <td className="num">{fmt(r.r, isCov ? 4 : 3)}</td>
                  <PCell p={r.p_value} />
                </tr>
              ))}
            </tbody>
          </table>
          {labels.length >= 2 && matrix.length === labels.length && (
            <>
              <div className="mt-section-title" style={{ marginTop: 10 }}>
                {isCov ? "Covariance Matrix" : "Correlation Matrix"}
              </div>
              <table className="mt-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    {labels.map((lbl) => <th key={lbl} className="num">{lbl}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {labels.map((rowLbl, ri) => (
                    <tr key={rowLbl}>
                      <td><strong>{rowLbl}</strong></td>
                      {labels.map((_, ci) => (
                        <td key={ci} className="num">
                          {fmt(matrix[ri]?.[ci], isCov ? 4 : 3)}
                          {!isCov && pMatrix[ri]?.[ci] != null && ri !== ci && (
                            <div style={{ fontSize: 10, opacity: 0.75 }}>p={fmt(pMatrix[ri][ci], 3)}</div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      );
    }

    case "grubbs-outlier":
      return (
        <table className="mt-table">
          <thead>
            <tr>
              <th>Variable</th>
              <th className="num">N</th>
              <th className="num">Mean</th>
              <th className="num">StDev</th>
              <th>Alternative</th>
              <th className="num">Suspected Row</th>
              <th className="num">Value</th>
              <th className="num">G</th>
              <th className="num">G Crit</th>
              <th className="num">P-Value</th>
              <th>Outlier?</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{p.variable}</td>
              <td className="num">{p.n}</td>
              <td className="num">{fmt(p.mean)}</td>
              <td className="num">{fmt(p.stdev)}</td>
              <td>{p.alternative ?? "two-sided"}</td>
              <td className="num">{p.suspected_row}</td>
              <td className="num">{fmt(p.suspected_value)}</td>
              <td className="num">{fmt(p.g_stat, 2)}</td>
              <td className="num">{fmt(p.g_critical, 2)}</td>
              <PCell p={p.p_value} />
              <td>{p.is_outlier ? "Yes (Significant)" : "No"}</td>
            </tr>
          </tbody>
        </table>
      );

    case "poisson-gof":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && Array.isArray(p.bins) && p.bins.length > 0 && (
            <ChiSquareGofBarSvg
              title={`Poisson Goodness-of-Fit (${p.variable})`}
              rows={(p.bins as any[]).map((b) => ({
                category: String(b.k),
                observed: Number(b.obs),
                expected: Number(b.exp),
              }))}
            />
          )}
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Mean (λ):</strong> {fmt(p.mean_lambda)} &nbsp;|&nbsp; <strong>Chi-Square:</strong> {fmt(p.chi2_stat, 2)} &nbsp;|&nbsp; <strong>DF:</strong> {p.df} &nbsp;|&nbsp; <strong>P-Value:</strong> {fmt(p.p_value, 4)}
          </div>
          <table className="mt-table">
            <thead><tr><th>Count Bin</th><th className="num">Observed</th><th className="num">Expected</th></tr></thead>
            <tbody>
              {(p.bins as any[] ?? []).map((b, i) => (
                <tr key={i}><td>{b.k}</td><td className="num">{b.obs}</td><td className="num">{fmt(b.exp, 2)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "fitted-line": {
      const showCI = ui.showCI !== false;
      const showPI = ui.showPI !== false;
      const showRes = ui.showResidualPlots !== false;
      const curveFiltered = p.curve
        ? {
            x: p.curve.x,
            fit: p.curve.fit,
            ...(showCI ? { ci_low: p.curve.ci_low, ci_high: p.curve.ci_high } : {}),
            ...(showPI ? { pi_low: p.curve.pi_low, pi_high: p.curve.pi_high } : {}),
          }
        : p.curve;
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <FittedLineChartSvg
            title={`Fitted Line Plot: ${p.y_name} vs ${p.x_name}`}
            subtitle={`S = ${fmt(p.s)}  •  R-Sq = ${fmt(p.r_sq, 2)}%  •  R-Sq(adj) = ${fmt(p.r_sq_adj, 2)}%`}
            summaryStats={{
              heading: "Regression Fit",
              rows: [
                { label: "N", value: String(p.points?.x?.length ?? 0) },
                { label: "S", value: fmt(p.s) },
                { label: "R-Sq", value: `${fmt(p.r_sq, 2)}%` },
                { label: "R-Sq(adj)", value: `${fmt(p.r_sq_adj, 2)}%` },
              ],
            }}
            xName={p.x_name}
            yName={p.y_name}
            points={p.points}
            curve={curveFiltered}
            rSq={p.r_sq}
          />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">
              Fitted Line Coefficients (S = {fmt(p.s)} • R-Sq = {fmt(p.r_sq, 2)}% • R-Sq(adj) = {fmt(p.r_sq_adj, 2)}%)
            </div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Term</th><th className="num">Coefficient</th></tr></thead>
              <tbody>
                {(p.coefficients as any[] ?? []).map((c, i) => (
                  <tr key={i}><td>{c.term}</td><td className="num">{fmt(c.coef)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {showRes && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.y_name}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
              stdResiduals={p.diagnostics.std_residuals}
            />
          )}
        </div>
      );
    }

    case "binary-logistic":
    case "poisson-regression": {
      const showRes = ui.showPlots !== false;
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>N:</strong> {p.n} &nbsp;|&nbsp;{" "}
            {p.link && <><strong>Link:</strong> {p.link} &nbsp;|&nbsp;{" "}</>}
            {p.event_level && <><strong>Event:</strong> {p.event_level} &nbsp;|&nbsp;{" "}</>}
            <strong>Deviance R-Sq:</strong> {fmt(p.deviance_r_sq, 2)}% &nbsp;|&nbsp;{" "}
            <strong>AIC:</strong> {fmt(p.aic, 2)}
            {p.roc_auc !== undefined && <> &nbsp;|&nbsp; <strong>ROC AUC:</strong> {fmt(p.roc_auc, 3)}</>}
            {p.accuracy_pct !== undefined && <> &nbsp;|&nbsp; <strong>Accuracy:</strong> {fmt(p.accuracy_pct, 1)}%</>}
            {p.pearson_p !== undefined && <> &nbsp;|&nbsp; <strong>Pearson GOF P:</strong> {fmt(p.pearson_p, 3)}</>}
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Term</th>
                <th className="num">Coef</th>
                <th className="num">SE Coef</th>
                <th className="num">Z-Value</th>
                <th className="num">P-Value</th>
                {item.toolId === "binary-logistic" && (
                  <>
                    <th className="num">Odds Ratio</th>
                    <th className="num">{confPct} OR CI</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}>
                  <td>{c.term}</td>
                  <td className="num">{fmt(c.coef)}</td>
                  <td className="num">{fmt(c.se_coef)}</td>
                  <td className="num">{fmt(c.z_value, 2)}</td>
                  <PCell p={c.p_value} />
                  {item.toolId === "binary-logistic" && (
                    <>
                      <td className="num">{fmt(c.odds_ratio)}</td>
                      <td className="num">{c.or_ci_low != null ? `(${fmt(c.or_ci_low, 3)}, ${fmt(c.or_ci_high, 3)})` : "*"}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {showRes && item.toolId === "poisson-regression" && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Deviance Residual Plots for ${p.response}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
              stdResiduals={p.diagnostics.std_residuals}
            />
          )}
          {showRes && item.toolId === "binary-logistic" && Array.isArray(p.deviance_res) && (
            <ResidualPlotsPanel
              title={`Deviance Residual Plots for ${p.response}`}
              fitted={p.event_prob}
              residuals={p.deviance_res}
            />
          )}
        </>
      );
    }

    case "two-way-anova":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Source</th><th className="num">DF</th><th className="num">SS</th><th className="num">MS</th><th className="num">F-Value</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.anova_table as any[] ?? []).map((r, i) => (
                <tr key={i}><td>{r.source}</td><td className="num">{r.df}</td><td className="num">{fmt(r.ss)}</td><td className="num">{fmt(r.ms)}</td><td className="num">{fmt(r.f_value, 2)}</td><PCell p={r.p_value} /></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, fontSize: 12 }}>S = {fmt(p.model_summary?.s)} &nbsp;|&nbsp; R-Sq = {fmt(p.model_summary?.r_sq, 2)}% &nbsp;|&nbsp; R-Sq(adj) = {fmt(p.model_summary?.r_sq_adj, 2)}%</div>
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.response}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
              stdResiduals={p.diagnostics.std_residuals}
            />
          )}
        </>
      );

    case "equal-variances": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      const indPct = p.individual_confidence ? `${(Number(p.individual_confidence) * 100).toFixed(1)}%` : confPct;
      const eqGroups = (p.groups as any[] ?? []);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && eqGroups.some((g) => g.ci_low != null && g.ci_high != null) && (
            <GroupIntervalPlotSvg
              title={`Test for Equal Variances (${confPct} Bonferroni StDev CIs)`}
              yLabel="Standard Deviation"
              items={eqGroups
                .filter((g) => g.ci_low != null && g.ci_high != null)
                .map((g) => ({
                  label: String(g.level),
                  estimate: Number(g.stdev),
                  ciLow: Number(g.ci_low),
                  ciHigh: Number(g.ci_high),
                }))}
            />
          )}
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Multiple Comparisons / Levene P:</strong> {fmt(p.levene_p, 4)} &nbsp;|&nbsp;{" "}
            <strong>Bartlett P:</strong> {fmt(p.bartlett_p, 4)} &nbsp;|&nbsp;{" "}
            <strong>Family Confidence:</strong> {confPct} (Individual {indPct})
          </div>
          <table className="mt-table">
            <thead><tr><th>Factor Level</th><th className="num">N</th><th className="num">StDev</th><th className="num">{confPct} Bonferroni CI</th></tr></thead>
            <tbody>
              {eqGroups.map((g, i) => (
                <tr key={i}>
                  <td>{g.level}</td>
                  <td className="num">{g.n}</td>
                  <td className="num">{fmt(g.stdev)}</td>
                  <td className="num">({fmt(g.ci_low)}, {fmt(g.ci_high)})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case "rare-event-chart":
    case "laney-attribute": {
      const lclDisp = Array.isArray(p.lcl) ? `${fmt(Math.min(...p.lcl))}..${fmt(Math.max(...p.lcl))}` : fmt(p.lcl);
      const uclDisp = Array.isArray(p.ucl) ? `${fmt(Math.min(...p.ucl))}..${fmt(Math.max(...p.ucl))}` : fmt(p.ucl);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <ControlChartSvg
            title={`${p.chart_type} of ${p.variable}`}
            yLabel={String(p.chart_type)}
            points={p.points}
            values={p.values}
            cl={p.cl}
            ucl={p.ucl}
            lcl={p.lcl}
            violations={p.violations ?? []}
          />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">{p.chart_type} Control Chart Summary</div>
            <table className="mt-table plate-bottom-table">
              <thead>
                <tr>
                  <th>Variable</th>
                  <th className="num">Points</th>
                  {p.sigma_z != null && <th className="num">Sigma Z</th>}
                  <th className="num">LCL</th>
                  <th className="num">Center Line</th>
                  <th className="num">UCL</th>
                  <th className="num">Violations</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{p.variable}</td>
                  <td className="num">{(p.points as any[] ?? []).length}</td>
                  {p.sigma_z != null && <td className="num">{fmt(p.sigma_z, 3)}</td>}
                  <td className="num">{lclDisp}</td>
                  <td className="num">{fmt(p.cl)}</td>
                  <td className="num">{uclDisp}</td>
                  <td className="num">{(p.violations as any[] ?? []).length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case "run-chart":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <TimeSeriesOverlaySvg title={`Run Chart of ${p.variable}`} time={p.points} actual={p.values} medianLine={p.median} yLabel={p.variable} />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Run Chart Pattern Tests (N = {(p.values as any[] ?? []).length}, Median = {fmt(p.median)})</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Pattern Test</th><th className="num">Runs Observed</th><th className="num">Expected</th><th className="num">Longest Run</th><th className="num">P-Value (Clustering / Trends)</th><th className="num">P-Value (Mixtures / Osc.)</th></tr></thead>
              <tbody>
                <tr><td>About Median</td><td className="num">{p.tests?.runs_about_median}</td><td className="num">{fmt(p.tests?.expected_runs_about_median, 2)}</td><td className="num">{p.tests?.longest_run_about_median}</td><PCell p={p.tests?.p_clustering} /><PCell p={p.tests?.p_mixture} /></tr>
                <tr><td>Up or Down</td><td className="num">{p.tests?.runs_up_or_down}</td><td className="num">{fmt(p.tests?.expected_runs_up_or_down, 2)}</td><td className="num">{p.tests?.longest_run_up_or_down}</td><PCell p={p.tests?.p_trends} /><PCell p={p.tests?.p_oscillation} /></tr>
              </tbody>
            </table>
          </div>
        </div>
      );

    case "tolerance-interval": {
      const h = p.histogram;
      const showPlot = ui.showPlots !== false && h && Array.isArray(h.bin_edges) && Array.isArray(h.counts);
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Method</th><th className="num">N</th><th className="num">Pop %</th><th className="num">Achieved Conf %</th><th className="num">Lower Limit</th><th className="num">Upper Limit</th></tr></thead>
            <tbody>
              <tr><td>Normal Parametric (k={fmt(p.normal_k_factor, 3)})</td><td className="num">{p.n}</td><td className="num">{p.percent_in_population}%</td><td className="num">{(p.confidence * 100).toFixed(1)}%</td><td className="num">{fmt(p.normal_interval?.[0])}</td><td className="num">{fmt(p.normal_interval?.[1])}</td></tr>
              <tr><td>Nonparametric</td><td className="num">{p.n}</td><td className="num">{p.percent_in_population}%</td><td className="num">{(p.nonparametric_achieved_confidence * 100).toFixed(1)}%</td><td className="num">{fmt(p.nonparametric_interval?.[0])}</td><td className="num">{fmt(p.nonparametric_interval?.[1])}</td></tr>
            </tbody>
          </table>
          {showPlot && (
            <div style={{ marginTop: 10 }}>
              <HistogramChartSvg
                title={`Tolerance Interval Distribution for ${p.variable}`}
                subtitle={`${p.percent_in_population}% of Population at ${(p.confidence * 100).toFixed(0)}% Confidence`}
                binEdges={h.bin_edges}
                counts={h.counts}
                curveX={h.normal_curve_x}
                curveY={h.normal_curve_y}
                lsl={p.normal_interval?.[0]}
                usl={p.normal_interval?.[1]}
              />
            </div>
          )}
        </>
      );
    }

    case "acceptance-sampling":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <AcceptanceOcCurveSvg curve={p.oc_curve ?? []} aqlPct={p.aql_pct} rqlPct={p.rql_pct} />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Acceptance Sampling Plan Parameters</div>
            <table className="mt-table plate-bottom-table">
              <thead>
                <tr>
                  <th className="num">Lot N</th>
                  <th className="num">Sample n</th>
                  <th className="num">Accept c</th>
                  <th className="num">Pa @ AQL ({p.aql_pct}%)</th>
                  <th className="num">Alpha Risk</th>
                  <th className="num">Pa @ RQL ({p.rql_pct}%)</th>
                  <th className="num">AOQL (%)</th>
                  <th className="num">ATI @ AQL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="num">{p.lot_size}</td>
                  <td className="num">{p.sample_size}</td>
                  <td className="num">{p.acceptance_number}</td>
                  <td className="num">{fmt(p.pa_at_aql, 4)}</td>
                  <td className="num">{fmt(p.producers_risk_alpha, 4)}</td>
                  <td className="num">{fmt(p.pa_at_rql, 4)}</td>
                  <td className="num">{fmt(p.aoql_pct, 3)}%</td>
                  <td className="num">{fmt(p.ati_at_aql, 1)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );

    case "type1-gage":
      return (
        <table className="mt-table">
          <thead><tr><th className="num">N</th><th className="num">Reference</th><th className="num">Mean</th><th className="num">StDev</th><th className="num">Bias</th><th className="num">P-Value (Bias=0)</th><th className="num">Cg</th><th className="num">Cgk</th><th className="num">%Var(R&B)</th></tr></thead>
          <tbody>
            <tr><td className="num">{p.n}</td><td className="num">{fmt(p.reference)}</td><td className="num">{fmt(p.mean)}</td><td className="num">{fmt(p.stdev)}</td><td className="num">{fmt(p.bias)}</td><PCell p={p.p_bias} /><td className="num">{fmt(p.cg, 2)}</td><td className="num">{fmt(p.cgk, 2)}</td><td className="num">{fmt(p.pct_var_repeatability_and_bias, 2)}%</td></tr>
          </tbody>
        </table>
      );

    case "gage-linearity-bias": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Slope:</strong> {fmt(p.slope)} (P = {fmt(p.p_linearity, 4)}, {confPct} CI:{" "}
            {p.slope_ci ? `(${fmt(p.slope_ci[0])}, ${fmt(p.slope_ci[1])})` : "*"}) &nbsp;|&nbsp;{" "}
            <strong>Linearity %:</strong> {fmt(p.pct_linearity, 2)}% &nbsp;|&nbsp;{" "}
            <strong>Avg Bias:</strong> {fmt(p.avg_bias)} (P = {fmt(p.p_avg_bias, 4)}, {confPct} CI:{" "}
            {p.avg_bias_ci ? `(${fmt(p.avg_bias_ci[0])}, ${fmt(p.avg_bias_ci[1])})` : "*"})
          </div>
          {ui.showPlots !== false && p.points && p.curve && (
            <div style={{ marginBottom: 10 }}>
              <FittedLineChartSvg
                title="Gage Linearity and Bias Plot (Bias vs Reference)"
                xName="Reference"
                yName="Bias"
                points={p.points}
                curve={p.curve}
                rSq={p.r_sq}
              />
            </div>
          )}
          <table className="mt-table">
            <thead><tr><th className="num">Reference</th><th className="num">N</th><th className="num">Mean Bias</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.by_reference as any[] ?? []).map((r, i) => (
                <tr key={i}><td className="num">{fmt(r.reference)}</td><td className="num">{r.n}</td><td className="num">{fmt(r.bias_mean)}</td><PCell p={r.p_value} /></tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "attribute-agreement": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Appraiser</th>
                <th className="num">Inspected</th>
                <th className="num">Within Matched</th>
                <th className="num">Within %</th>
                <th className="num">{confPct} Within CI</th>
                <th className="num">Within Kappa</th>
                <th className="num">vs Std %</th>
              </tr>
            </thead>
            <tbody>
              {(p.within_appraiser as any[] ?? []).map((r, i) => (
                <tr key={i}>
                  <td>{r.appraiser}</td>
                  <td className="num">{r.inspected}</td>
                  <td className="num">{r.within_matched}</td>
                  <td className="num">{fmt(r.within_pct, 1)}%</td>
                  <td className="num">{r.within_ci_low != null ? `(${fmt(r.within_ci_low, 1)}%, ${fmt(r.within_ci_high, 1)}%)` : "*"}</td>
                  <td className="num">{fmt(r.within_kappa, 3)}</td>
                  <td className="num">{r.vs_std_pct != null ? `${fmt(r.vs_std_pct, 1)}%` : "*"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            <strong>Between Appraisers:</strong> {p.between_appraisers?.matched}/{p.between_appraisers?.inspected} ({fmt(p.between_appraisers?.pct, 1)}%,{" "}
            {p.between_appraisers?.ci_low != null ? `${confPct} CI: (${fmt(p.between_appraisers.ci_low, 1)}%, ${fmt(p.between_appraisers.ci_high, 1)}%), ` : ""}
            Fleiss&apos; Kappa = {fmt(p.between_appraisers?.fleiss_kappa, 3)})
            {p.all_vs_standard && (
              <>
                {" "}&nbsp;|&nbsp; <strong>All Appraisers vs Standard:</strong> {p.all_vs_standard.matched}/{p.all_vs_standard.inspected} ({fmt(p.all_vs_standard.pct, 1)}%,{" "}
                {confPct} CI: ({fmt(p.all_vs_standard.ci_low, 1)}%, {fmt(p.all_vs_standard.ci_high, 1)}%))
              </>
            )}
          </div>
        </>
      );
    }

    case "gage-rr-nested":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Source</th><th className="num">DF</th><th className="num">SS</th><th className="num">MS</th><th className="num">F</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.anova_table as any[] ?? []).map((r, i) => (
                <tr key={i}><td>{r.source}</td><td className="num">{r.df}</td><td className="num">{fmt(r.ss)}</td><td className="num">{fmt(r.ms)}</td><td className="num">{fmt(r.f_value, 2)}</td><PCell p={r.p_value} /></tr>
              ))}
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead><tr><th>Variance Component</th><th className="num">VarComp</th><th className="num">%Contrib</th><th className="num">StudyVar</th><th className="num">%StudyVar</th><th className="num">%Tolerance</th></tr></thead>
            <tbody>
              {(p.components as any[] ?? []).map((c, i) => (
                <tr key={i}><td>{c.source}</td><td className="num">{fmt(c.var_comp)}</td><td className="num">{fmt(c.pct_contribution, 2)}%</td><td className="num">{fmt(c.study_var)}</td><td className="num">{fmt(c.pct_study_var, 2)}%</td><td className="num">{c.pct_tolerance != null ? `${fmt(c.pct_tolerance, 2)}%` : "*"}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      );

    case "taguchi-analyze":
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Goal:</strong> {p.goal} &nbsp;|&nbsp; <strong>Optimal Settings:</strong> {Object.entries(p.optimal_settings ?? {}).map(([k, v]) => `${k}=${v}`).join(", ")}
            {p.optimal_prediction && (
              <>
                {" "}&nbsp;|&nbsp; <strong>Predicted S/N:</strong> {fmt(p.optimal_prediction.predicted_snr, 3)} dB
                {" "}&nbsp;|&nbsp; <strong>Predicted Mean:</strong> {fmt(p.optimal_prediction.predicted_mean, 4)}
              </>
            )}
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Factor</th>
                <th className="num">Delta (S/N)</th>
                <th className="num">Rank (S/N)</th>
                <th className="num">Delta (Mean)</th>
                <th className="num">Rank (Mean)</th>
                <th className="num">Optimal Level</th>
                <th>Level Mean S/N (Mean)</th>
              </tr>
            </thead>
            <tbody>
              {(p.response_table as any[] ?? []).map((f, i) => (
                <tr key={i}>
                  <td>{f.factor}</td>
                  <td className="num">{fmt(f.delta_snr, 3)}</td>
                  <td className="num">{f.rank_snr}</td>
                  <td className="num">{fmt(f.delta_mean, 3)}</td>
                  <td className="num">{f.rank_mean ?? "*"}</td>
                  <td className="num">{f.optimal_level}</td>
                  <td>{(f.levels as any[]).map((lv) => `[L${lv.level}: ${fmt(lv.mean_snr, 2)} (${fmt(lv.mean_response, 2)})]`).join(" ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ui.showPlots !== false && Array.isArray(p.response_table) && p.response_table.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
              <TaguchiMainEffectsSvg
                metric="mean_snr"
                grandMean={p.grand_mean_snr}
                responseTable={p.response_table}
              />
              <TaguchiMainEffectsSvg
                metric="mean_response"
                grandMean={p.grand_mean_response}
                responseTable={p.response_table}
              />
            </div>
          )}
        </>
      );

    case "sign-test":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Variable</th><th className="num">N</th><th className="num">Below</th><th className="num">Equal</th><th className="num">Above</th><th className="num">Median</th><th className="num">Achieved CI</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              <tr><td>{p.variable}</td><td className="num">{p.n}</td><td className="num">{p.n_below}</td><td className="num">{p.n_equal}</td><td className="num">{p.n_above}</td><td className="num">{fmt(p.sample_median)}</td><td className="num">({fmt(p.ci_low)}, {fmt(p.ci_high)})</td><PCell p={p.p_value} /></tr>
            </tbody>
          </table>
          <HypothesisFooter p={p} />
          <SecondaryPlotsPanel plotData={p.plot_data} uiOptions={ui} titleLabel={String(p.variable ?? "Sample")} />
        </>
      );

    case "moods-median": {
      const moodsGroups = (p.groups as any[] ?? []);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && moodsGroups.some((g) => g.ci_low != null && g.ci_high != null) && (
            <GroupIntervalPlotSvg
              title="Mood's Median Test — Individual 95% Median CIs"
              yLabel="Median"
              referenceValue={p.overall_median != null ? Number(p.overall_median) : null}
              referenceLabel="Overall Median"
              items={moodsGroups
                .filter((g) => g.ci_low != null && g.ci_high != null)
                .map((g) => ({
                  label: String(g.label),
                  estimate: Number(g.median),
                  ciLow: Number(g.ci_low),
                  ciHigh: Number(g.ci_high),
                }))}
            />
          )}
          <table className="mt-table">
            <thead><tr><th>Group</th><th className="num">N</th><th className="num">Median</th><th className="num">IQR</th><th className="num">95% Median CI</th><th className="num">N &lt;= Overall</th><th className="num">N &gt; Overall</th></tr></thead>
            <tbody>
              {moodsGroups.map((g, i) => (
                <tr key={i}>
                  <td>{g.label}</td>
                  <td className="num">{g.n}</td>
                  <td className="num">{fmt(g.median)}</td>
                  <td className="num">{fmt(g.iqr)}</td>
                  <td className="num">{g.ci_low != null ? `(${fmt(g.ci_low)}, ${fmt(g.ci_high)})` : "*"}</td>
                  <td className="num">{g.n_le_overall}</td>
                  <td className="num">{g.n_gt_overall}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, fontSize: 12 }}>Overall Median = {fmt(p.overall_median)} &nbsp;|&nbsp; Chi-Square = {fmt(p.chi_square, 2)} (DF = {p.df})</div>
          <HypothesisFooter p={p} />
        </div>
      );
    }

    case "friedman":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Treatment</th><th className="num">N (Blocks)</th><th className="num">Est. Median</th><th className="num">Sum of Ranks</th><th className="num">Mean Rank</th></tr></thead>
            <tbody>
              {(p.treatments as any[] ?? []).map((t, i) => (
                <tr key={i}><td>{t.label}</td><td className="num">{t.n}</td><td className="num">{fmt(t.median)}</td><td className="num">{fmt(t.sum_of_ranks, 1)}</td><td className="num">{fmt(t.mean_rank, 2)}</td></tr>
              ))}
            </tbody>
          </table>
          <HypothesisFooter p={p} />
        </>
      );

    case "runs-test":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Variable</th><th className="num">N</th><th className="num">Cutoff K</th><th className="num">Observed Runs</th><th className="num">Expected Runs</th><th className="num">Z-Value</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              <tr><td>{p.variable}</td><td className="num">{p.n}</td><td className="num">{fmt(p.cutoff_k)}</td><td className="num">{p.observed_runs}</td><td className="num">{fmt(p.expected_runs, 2)}</td><td className="num">{fmt(p.z_statistic, 2)}</td><PCell p={p.p_value} /></tr>
            </tbody>
          </table>
          <HypothesisFooter p={p} />
        </>
      );

    case "tally":
      return (
        <table className="mt-table">
          <thead><tr><th>Value</th><th className="num">Count</th><th className="num">CumCount</th><th className="num">Percent</th><th className="num">CumPct</th></tr></thead>
          <tbody>
            {(p.rows as any[] ?? []).map((r, i) => (
              <tr key={i}><td>{r.value}</td><td className="num">{r.count}</td><td className="num">{r.cum_count}</td><td className="num">{fmt(r.percent, 2)}%</td><td className="num">{fmt(r.cum_percent, 2)}%</td></tr>
            ))}
          </tbody>
        </table>
      );

    case "chi-square-gof":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && Array.isArray(p.rows) && p.rows.length > 0 && (
            <ChiSquareGofBarSvg title={`Chi-Square Goodness-of-Fit (${p.variable})`} rows={p.rows} />
          )}
          <table className="mt-table">
            <thead><tr><th>Category</th><th className="num">Observed</th><th className="num">Test Prop</th><th className="num">Expected</th><th className="num">Contribution</th></tr></thead>
            <tbody>
              {(p.rows as any[] ?? []).map((r, i) => (
                <tr key={i}><td>{r.category}</td><td className="num">{fmt(r.observed, 1)}</td><td className="num">{fmt(r.test_proportion, 4)}</td><td className="num">{fmt(r.expected, 2)}</td><td className="num">{fmt(r.contribution_to_chi2, 3)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, fontSize: 12 }}>Chi-Sq = {fmt(p.chi_square, 2)}, DF = {p.df}, P-Value = {fmt(p.p_value, 4)} ({p.assumption_status})</div>
          <HypothesisFooter p={p} />
        </div>
      );

    case "equiv-1sample":
    case "equiv-2sample":
    case "equiv-paired":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && p.estimate != null && p.ci_low != null && p.ci_high != null && (
            <EquivalenceIntervalSvg
              title={`${p.test ?? "Equivalence Test (TOST)"} — Interval Plot`}
              estimate={Number(p.estimate)}
              ciLow={Number(p.ci_low)}
              ciHigh={Number(p.ci_high)}
              lowerBound={Number(p.lower_bound)}
              upperBound={Number(p.upper_bound)}
              ciLevel={Number(p.ci_level ?? 0.9)}
              equivalent={Boolean(p.equivalent)}
            />
          )}
          <table className="mt-table">
            <thead><tr><th className="num">Estimate</th><th className="num">SE</th><th className="num">{((p.ci_level ?? 0.9) * 100).toFixed(0)}% CI</th><th className="num">Bounds</th><th className="num">P (Lower)</th><th className="num">P (Upper)</th><th className="num">Overall P</th></tr></thead>
            <tbody>
              <tr>
                <td className="num">{fmt(p.estimate)}</td><td className="num">{fmt(p.se)}</td>
                <td className="num">({fmt(p.ci_low)}, {fmt(p.ci_high)})</td>
                <td className="num">({fmt(p.lower_bound)}, {fmt(p.upper_bound)})</td>
                <PCell p={p.p_lower} /><PCell p={p.p_upper} /><PCell p={p.p_value} />
              </tr>
            </tbody>
          </table>
          <HypothesisFooter p={p} />
        </div>
      );

    case "ts-trend":
    case "ts-moving-avg":
    case "ts-single-exp":
    case "ts-double-exp":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <TimeSeriesOverlaySvg
              title={`${p.test} — ${p.variable}`}
              time={p.time}
              actual={p.actual}
              fitted={p.fitted ?? p.ma_series}
              forecastTime={p.forecast_time}
              forecasts={p.forecasts}
              mape={p.accuracy?.mape}
              mad={p.accuracy?.mad}
              yLabel={p.variable}
            />
          )}
          <div className="plate-summary-strip">
            {p.equation && <span><strong>Equation:</strong> {p.equation} &nbsp;|&nbsp; </span>}
            <strong>MAPE:</strong> {p.accuracy?.mape != null ? `${fmt(p.accuracy.mape, 2)}%` : "*"} &nbsp;|&nbsp;
            <strong>MAD:</strong> {fmt(p.accuracy?.mad)} &nbsp;|&nbsp;
            <strong>MSD:</strong> {fmt(p.accuracy?.msd)}
          </div>
          {Array.isArray(p.forecasts) && p.forecasts.length > 0 && (
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Forecasts</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th className="num">Period</th><th className="num">Forecast</th></tr></thead>
                <tbody>
                  {p.forecasts.map((fv: number, idx: number) => (
                    <tr key={idx}><td className="num">{p.forecast_time[idx]}</td><td className="num">{fmt(fv)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );

    case "ts-acf-pacf":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <AcfBarSvg title={`ACF (${p.variable})`} items={(p.rows as any[] ?? []).map((r) => ({ lag: r.lag, val: r.acf, bound: r.acf_bound }))} />
            <AcfBarSvg title={`PACF (${p.variable})`} items={(p.rows as any[] ?? []).map((r) => ({ lag: r.lag, val: r.pacf, bound: r.pacf_bound }))} />
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">ACF / PACF Autocorrelation Table (First 12 Lags)</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Lag</th><th className="num">ACF</th><th className="num">PACF</th><th className="num">95% Bound</th><th className="num">Ljung-Box Q</th><th className="num">P-Value</th></tr></thead>
              <tbody>
                {(p.rows as any[] ?? []).slice(0, 12).map((r, i) => (
                  <tr key={i}><td className="num">{r.lag}</td><td className="num">{fmt(r.acf, 4)}</td><td className="num">{fmt(r.pacf, 4)}</td><td className="num">±{fmt(r.acf_bound, 4)}</td><td className="num">{fmt(r.lbq_stat, 2)}</td><PCell p={r.lbq_p_value} /></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "ts-adf":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Variable</th><th className="num">Lags</th><th className="num">N Used</th><th className="num">ADF Statistic</th><th className="num">P-Value</th><th className="num">1% Crit</th><th className="num">5% Crit</th></tr></thead>
            <tbody>
              <tr>
                <td>{p.variable}</td><td className="num">{p.lags_used}</td><td className="num">{p.nobs_used}</td>
                <td className="num">{fmt(p.adf_statistic, 3)}</td><PCell p={p.p_value} />
                <td className="num">{fmt(p.critical_values?.["1%"], 3)}</td><td className="num">{fmt(p.critical_values?.["5%"], 3)}</td>
              </tr>
            </tbody>
          </table>
          <HypothesisFooter p={p} />
        </>
      );

    case "mv-pca":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <ScatterGroupSvg title="PCA Score Plot (PC1 vs PC2)" xLabel="PC1" yLabel="PC2" xs={p.scores_pc1 ?? []} ys={p.scores_pc2 ?? []} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Eigenanalysis of the Correlation/Covariance Matrix</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Component</th><th className="num">Eigenvalue</th><th className="num">Proportion</th><th className="num">Cumulative</th></tr></thead>
              <tbody>
                {(p.eigen_table as any[] ?? []).map((e, i) => (
                  <tr key={i}><td>{e.component}</td><td className="num">{fmt(e.eigenvalue, 4)}</td><td className="num">{fmt(e.proportion * 100, 1)}%</td><td className="num">{fmt(e.cumulative * 100, 1)}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "mv-kmeans":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <ScatterGroupSvg title={`K-Means Clusters (${p.n_clusters} Clusters)`} xLabel={p.plot_x_label} yLabel={p.plot_y_label} xs={p.plot_x ?? []} ys={p.plot_y ?? []} groups={p.assignments} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Cluster Summary</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Cluster</th><th className="num">Observations</th><th className="num">Within SS</th><th className="num">Avg Distance</th><th className="num">Max Distance</th></tr></thead>
              <tbody>
                {(p.clusters as any[] ?? []).map((c, i) => (
                  <tr key={i}><td>Cluster {c.cluster}</td><td className="num">{c.count}</td><td className="num">{fmt(c.within_ss)}</td><td className="num">{fmt(c.avg_distance)}</td><td className="num">{fmt(c.max_distance)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "rel-weibull":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <WeibullSurvivalSvg kmCurve={p.km_curve ?? []} weibullCurve={p.weibull_curve ?? []} variable={p.variable} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Weibull Distribution Estimates &amp; Percentiles</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">N Failed / Censored</th><th className="num">Shape (β)</th><th className="num">Scale (η)</th><th className="num">MTTF</th><th className="num">B10 Life</th><th className="num">Median (B50)</th></tr></thead>
              <tbody>
                <tr><td className="num">{p.n_failed} / {p.n_censored}</td><td className="num">{fmt(p.shape, 3)}</td><td className="num">{fmt(p.scale, 3)}</td><td className="num">{fmt(p.mttf, 3)}</td><td className="num">{fmt(p.b10_life, 3)}</td><td className="num">{fmt(p.median_life, 3)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      );

    case "power-estimation":
      return (
        <table className="mt-table">
          <thead><tr><th>Parameter</th><th className="num">Confidence</th><th className="num">Requested MOE</th><th className="num">Required Sample Size</th><th className="num">Achieved MOE</th><th>Planning Assumption</th></tr></thead>
          <tbody>
            <tr><td>{p.parameter}</td><td className="num">{(p.confidence * 100).toFixed(1)}%</td><td className="num">{fmt(p.requested_margin_of_error)}</td><td className="num">{p.required_sample_size}</td><td className="num">{fmt(p.achieved_margin_of_error)}</td><td>{p.planning_assumption}</td></tr>
          </tbody>
        </table>
      );

    case "power-calculate":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <PowerCurveSvg title={`Power Curve (n = ${p.curve_sample_size})`} curve={p.curve ?? []} alpha={p.alpha} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Power &amp; Sample Size Table</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Effect / Comp Prop</th><th className="num">Sample Size</th><th className="num">{p.solving_for === "Sample Size" ? "Target Power" : "Calculated Power"}</th>{p.solving_for === "Sample Size" && <th className="num">Actual Power</th>}</tr></thead>
              <tbody>
                {(p.rows as any[] ?? []).map((r, i) => (
                  <tr key={i}><td className="num">{fmt(r.effect)}</td><td className="num">{r.sample_size}</td><td className="num">{fmt(r.target_power ?? r.power, 4)}</td>{p.solving_for === "Sample Size" && <td className="num">{fmt(r.actual_power, 4)}</td>}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "glm": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      const emsRows = (p.expected_mean_squares as any[] ?? []);
      const vcRows = (p.variance_components as any[] ?? []);
      const tukeyList = (p.tukey_comparisons as any[] ?? []);
      return (
        <>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Source (Type III)</th>
                <th className="num">DF</th>
                <th className="num">Adj SS</th>
                <th className="num">Adj MS</th>
                <th className="num">F-Value</th>
                <th className="num">P-Value</th>
                {emsRows.length > 0 && <th>Error Term</th>}
              </tr>
            </thead>
            <tbody>
              {(p.anova_table as any[] ?? []).map((r, i) => (
                <tr key={i}>
                  <td>{r.source}</td>
                  <td className="num">{r.df}</td>
                  <td className="num">{fmt(r.adj_ss)}</td>
                  <td className="num">{fmt(r.adj_ms)}</td>
                  <td className="num">{fmt(r.f_value, 2)}</td>
                  <PCell p={r.p_value} />
                  {emsRows.length > 0 && <td>{r.error_term ?? ""}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, marginBottom: 8, fontSize: 12 }}>
            <strong>S:</strong> {fmt(p.model_summary?.s)} &nbsp;|&nbsp; <strong>R-Sq:</strong> {fmt(p.model_summary?.r_sq, 2)}% &nbsp;|&nbsp;
            <strong>R-Sq(adj):</strong> {fmt(p.model_summary?.r_sq_adj, 2)}% &nbsp;|&nbsp; <strong>R-Sq(pred):</strong> {p.model_summary?.r_sq_pred != null ? `${fmt(p.model_summary.r_sq_pred, 2)}%` : "*"}
          </div>
          {p.unsupported_features_warning && (
            <div className="subdialog-result-note" style={{ fontSize: 11.5, marginTop: 6 }}>
              <strong>Model Scope Notice:</strong> {String(p.unsupported_features_warning)}
            </div>
          )}
          {Array.isArray(p.model_assumptions) && p.model_assumptions.length > 0 && (
            <div style={{ fontSize: 11.5, color: "var(--mt-text-muted)", marginTop: 6, marginBottom: 6 }}>
              <strong>Model Assumptions:</strong> {(p.model_assumptions as string[]).join(" | ")}
            </div>
          )}
          {emsRows.length > 0 && (
            <>
              <div className="mt-section-title">Expected Mean Squares &amp; Variance Components (Mixed / Random GLM)</div>
              {p.ems_note && (
                <div className="subdialog-result-note" style={{ fontSize: 11.5 }}>{String(p.ems_note)}</div>
              )}
              <table className="mt-table" style={{ marginBottom: 8 }}>
                <thead>
                  <tr><th>Source</th><th>Type</th><th>Error Term</th><th className="num">Denom DF</th><th>Expected Mean Square</th></tr>
                </thead>
                <tbody>
                  {emsRows.map((e, i) => (
                    <tr key={i}>
                      <td>{e.source}</td>
                      <td>{e.type}</td>
                      <td>{e.error_term ?? "*"}</td>
                      <td className="num">{e.denominator_df != null ? fmt(e.denominator_df, 2) : "*"}</td>
                      <td>{e.ems}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {vcRows.length > 0 && (
                <table className="mt-table" style={{ marginBottom: 8 }}>
                  <thead>
                    <tr><th>Variance Component</th><th className="num">VarComp</th><th className="num">Raw Est</th><th className="num">% of Total</th><th className="num">StDev</th></tr>
                  </thead>
                  <tbody>
                    {vcRows.map((v, i) => (
                      <tr key={i}>
                        <td>{v.source}{v.clamped ? " (clamped)" : ""}</td>
                        <td className="num">{fmt(v.var_comp)}</td>
                        <td className="num">{v.raw_var_comp != null ? fmt(v.raw_var_comp) : fmt(v.var_comp)}</td>
                        <td className="num">{fmt(v.pct_total, 2)}%</td>
                        <td className="num">{fmt(v.stdev)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
          {tukeyList.map((tk, ti) => (
            <div key={ti} style={{ marginTop: 8, marginBottom: 8 }}>
              <div className="mt-section-title">
                Tukey Pairwise Comparisons: {tk.factor} ({Math.round((tk.confidence ?? 0.95) * 100)}% Simultaneous, Error: {tk.error_term}, DF = {tk.df_error})
              </div>
              <table className="mt-table" style={{ marginBottom: 6 }}>
                <thead><tr><th>{tk.factor}</th><th className="num">LS Mean</th><th className="num">SE Mean</th><th>Grouping</th></tr></thead>
                <tbody>
                  {(tk.means as any[] ?? []).map((m, mi) => (
                    <tr key={mi}>
                      <td>{m.level}</td>
                      <td className="num">{fmt(m.lsmean)}</td>
                      <td className="num">{fmt(m.se_mean)}</td>
                      <td><strong>{m.grouping ?? ""}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="mt-table">
                <thead>
                  <tr><th>Comparison</th><th className="num">Diff</th><th className="num">SE Diff</th><th className="num">{Math.round((tk.confidence ?? 0.95) * 100)}% CI</th><th className="num">T-Value</th><th className="num">Adj P-Value</th></tr>
                </thead>
                <tbody>
                  {(tk.pairwise as any[] ?? []).map((pw, pi) => (
                    <tr key={pi}>
                      <td>{pw.comparison}</td>
                      <td className="num">{fmt(pw.diff)}</td>
                      <td className="num">{fmt(pw.se_diff)}</td>
                      <td className="num">({fmt(pw.ci_low)}, {fmt(pw.ci_high)})</td>
                      <td className="num">{fmt(pw.t_value, 2)}</td>
                      <PCell p={pw.adjusted_p} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <table className="mt-table">
            <thead><tr><th>Term</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">{confPct} CI</th><th className="num">T-Value</th><th className="num">P-Value</th><th className="num">VIF</th></tr></thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}>
                  <td>{c.term}</td>
                  <td className="num">{fmt(c.coef)}</td>
                  <td className="num">{fmt(c.se_coef)}</td>
                  <td className="num">{c.ci_low != null ? `(${fmt(c.ci_low)}, ${fmt(c.ci_high)})` : "*"}</td>
                  <td className="num">{fmt(c.t_value, 2)}</td>
                  <PCell p={c.p_value} />
                  <td className="num">{fmt(c.vif, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.response}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
              stdResiduals={p.diagnostics.std_residuals}
            />
          )}
        </>
      );
    }

    case "nested-anova":
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Source</th><th className="num">DF</th><th className="num">SS (Type III)</th><th className="num">MS</th><th className="num">F-Value</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.anova_table as any[] ?? []).map((r, i) => (
                <tr key={i}><td>{r.source}</td><td className="num">{r.df}</td><td className="num">{fmt(r.ss)}</td><td className="num">{fmt(r.ms)}</td><td className="num">{fmt(r.f_value, 2)}</td><PCell p={r.p_value} /></tr>
              ))}
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead><tr><th>Variance Component</th><th className="num">VarComp</th><th className="num">% of Total</th><th className="num">StDev</th></tr></thead>
            <tbody>
              {(p.variance_components as any[] ?? []).map((v, i) => (
                <tr key={i}><td>{v.source}</td><td className="num">{fmt(v.var_comp)}</td><td className="num">{fmt(v.pct_total, 2)}%</td><td className="num">{fmt(v.stdev)}</td></tr>
              ))}
            </tbody>
          </table>
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.response}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
              stdResiduals={p.diagnostics.std_residuals}
            />
          )}
        </>
      );

    case "manova":
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Responses:</strong> {(p.responses as string[] ?? []).join(", ")} &nbsp;|&nbsp; <strong>N:</strong> {p.n} (N* = {p.n_missing})
          </div>
          {(p.terms as any[] ?? []).map((t, ti) => (
            <div key={ti} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>MANOVA Test Criteria for {t.term}</div>
              <table className="mt-table">
                <thead><tr><th>Criterion</th><th className="num">Test Statistic</th><th className="num">F-Value</th><th className="num">Num DF</th><th className="num">Den DF</th><th className="num">P-Value</th></tr></thead>
                <tbody>
                  {(t.criteria as any[] ?? []).map((c, ci) => (
                    <tr key={ci}><td>{c.criterion}</td><td className="num">{fmt(c.value, 5)}</td><td className="num">{fmt(c.f_value, 3)}</td><td className="num">{fmt(c.num_df, 1)}</td><td className="num">{fmt(c.den_df, 1)}</td><PCell p={c.p_value} /></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {(p.custom_contrasts as any[] ?? []).map((cc, cIdx) => (
            <div key={`cc-${cIdx}`} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                Custom Contrast: {cc.name} (Factor: {cc.factor} [{(cc.levels as string[]).join(", ")}], Rank/DF = {cc.rank}, Error DF = {cc.df_error})
              </div>
              <table className="mt-table">
                <thead><tr><th>Criterion</th><th className="num">Test Statistic</th><th className="num">F-Value</th><th className="num">Num DF</th><th className="num">Den DF</th><th className="num">P-Value</th></tr></thead>
                <tbody>
                  {(cc.criteria as any[] ?? []).map((c, ci) => (
                    <tr key={ci}><td>{c.criterion}</td><td className="num">{fmt(c.value, 5)}</td><td className="num">{fmt(c.f_value, 3)}</td><td className="num">{fmt(c.num_df, 1)}</td><td className="num">{fmt(c.den_df, 1)}</td><PCell p={c.p_value} /></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      );

    case "ordinal-logistic": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Levels (Ordered):</strong> {(p.levels as string[] ?? []).join(" < ")} &nbsp;|&nbsp;{" "}
            <strong>Log-Likelihood:</strong> {fmt(p.log_likelihood, 3)} &nbsp;|&nbsp;{" "}
            <strong>McFadden R-Sq:</strong> {fmt(p.mcfadden_r_sq, 2)}% &nbsp;|&nbsp;{" "}
            <strong>Somers&apos; D:</strong> {fmt(p.somers_d, 3)}
            {p.accuracy_pct !== undefined && <> &nbsp;|&nbsp; <strong>Accuracy:</strong> {fmt(p.accuracy_pct, 1)}%</>}
          </div>
          <table className="mt-table">
            <thead><tr><th>Predictor / Threshold</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">Z-Value</th><th className="num">P-Value</th><th className="num">Odds Ratio</th><th className="num">{confPct} OR CI</th></tr></thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}>
                  <td>{c.term}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td>
                  <td className="num">{fmt(c.z_value, 2)}</td><PCell p={c.p_value} />
                  <td className="num">{c.odds_ratio != null ? fmt(c.odds_ratio, 3) : "*"}</td>
                  <td className="num">{c.or_ci_low != null ? `(${fmt(c.or_ci_low, 3)}, ${fmt(c.or_ci_high, 3)})` : "*"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "nominal-logistic": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Reference Level:</strong> {p.reference_level} &nbsp;|&nbsp;{" "}
            <strong>Log-Likelihood:</strong> {fmt(p.log_likelihood, 3)} &nbsp;|&nbsp;{" "}
            <strong>G (All Slopes=0):</strong> {fmt(p.llr_g, 2)} (DF={p.llr_df}, P={fmt(p.llr_p_value, 4)}) &nbsp;|&nbsp;{" "}
            <strong>AIC:</strong> {fmt(p.aic, 2)}
            {p.accuracy_pct !== undefined && <> &nbsp;|&nbsp; <strong>Accuracy:</strong> {fmt(p.accuracy_pct, 1)}%</>}
          </div>
          {(p.logits as any[] ?? []).map((lg, li) => (
            <div key={li} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>{lg.logit_label}</div>
              <table className="mt-table">
                <thead><tr><th>Predictor</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">Z-Value</th><th className="num">P-Value</th><th className="num">Odds Ratio</th><th className="num">{confPct} OR CI</th></tr></thead>
                <tbody>
                  {(lg.coefficients as any[] ?? []).map((c, ci) => (
                    <tr key={ci}>
                      <td>{c.term}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td>
                      <td className="num">{fmt(c.z_value, 2)}</td><PCell p={c.p_value} />
                      <td className="num">{c.odds_ratio != null ? fmt(c.odds_ratio, 3) : "*"}</td>
                      <td className="num">{c.or_ci_low != null ? `(${fmt(c.or_ci_low, 3)}, ${fmt(c.or_ci_high, 3)})` : "*"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      );
    }

    case "orthogonal-regression":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <FittedLineChartSvg title={`Orthogonal Regression: ${p.y_name} vs ${p.x_name}`} xName={p.x_name} yName={p.y_name} points={p.points} curve={p.curve} />
          <div className="plate-summary-strip">
            <strong>Equation:</strong> {p.equation} &nbsp;|&nbsp; <strong>Error Variance Ratio (δ):</strong> {fmt(p.error_variance_ratio)} &nbsp;|&nbsp; <strong>Est. Var(X):</strong> {fmt(p.estimated_var_x)} &nbsp;|&nbsp; <strong>Est. Var(Y):</strong> {fmt(p.estimated_var_y)}
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Orthogonal Regression Coefficients</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Predictor</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">{((p.confidence ?? 0.95) * 100).toFixed(0)}% CI</th></tr></thead>
              <tbody>
                <tr><td>Constant</td><td className="num">{fmt(p.intercept)}</td><td className="num">{fmt(p.se_intercept)}</td><td className="num">({fmt(p.intercept_ci?.[0])}, {fmt(p.intercept_ci?.[1])})</td></tr>
                <tr><td>{p.x_name}</td><td className="num">{fmt(p.slope)}</td><td className="num">{fmt(p.se_slope)}</td><td className="num">({fmt(p.slope_ci?.[0])}, {fmt(p.slope_ci?.[1])})</td></tr>
              </tbody>
            </table>
          </div>
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.y_name}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
            />
          )}
        </div>
      );

    case "pls-regression":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <ScatterGroupSvg title={`PLS Fitted vs Actual (${p.selected_components} Comp.)`} xLabel="Actual" yLabel="Fitted" xs={p.actual ?? []} ys={p.fitted ?? []} />
            <ScatterGroupSvg title="PLS Score Plot (T1 vs T2)" xLabel="T1" yLabel="T2" xs={p.scores_t1 ?? []} ys={p.scores_t2 ?? []} />
          </div>
          <div className="plate-summary-strip">
            <strong>Selected Components:</strong> {p.selected_components} ({p.cv_method} Cross-Validation) &nbsp;|&nbsp; <strong>Standardized:</strong> {p.standardized ? "Yes" : "No"}
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Model Selection &amp; Validation</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Components</th><th className="num">X Variance</th><th className="num">Error SS</th><th className="num">R-Sq</th><th className="num">PRESS</th><th className="num">R-Sq (pred)</th></tr></thead>
              <tbody>
                {(p.selection_table as any[] ?? []).map((r, i) => (
                  <tr key={i}><td className="num">{r.components}</td><td className="num">{fmt(r.x_variance_pct, 2)}%</td><td className="num">{fmt(r.error_ss)}</td><td className="num">{fmt(r.r_sq, 2)}%</td><td className="num">{fmt(r.press)}</td><td className="num">{fmt(r.r_sq_pred, 2)}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">PLS Coefficients</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Term</th><th className="num">Unstandardized Coef</th></tr></thead>
              <tbody>
                {(p.coefficients as any[] ?? []).map((c, i) => (
                  <tr key={i}><td>{c.term}</td><td className="num">{fmt(c.coef)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.response}`}
              fitted={p.diagnostics.fitted}
              residuals={p.diagnostics.residuals}
            />
          )}
        </div>
      );

    case "ts-arima":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <TimeSeriesOverlaySvg
              title={`${p.test} — ${p.variable}`}
              time={p.time}
              actual={p.actual}
              fitted={p.fitted}
              forecastTime={p.forecast_time}
              forecasts={p.forecasts}
              yLabel={p.variable}
            />
          )}
          <div className="plate-summary-strip">
            <strong>MS (Error):</strong> {fmt(p.ms_resid)} (DF = {p.df_resid}) &nbsp;|&nbsp; <strong>Log-Likelihood:</strong> {fmt(p.log_likelihood, 2)} &nbsp;|&nbsp; <strong>AIC:</strong> {fmt(p.aic, 2)} &nbsp;|&nbsp; <strong>BIC:</strong> {fmt(p.bic, 2)}
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Final Estimates of Parameters</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Parameter Type</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">T-Value</th><th className="num">P-Value</th></tr></thead>
              <tbody>
                {(p.parameters as any[] ?? []).map((r, i) => (
                  <tr key={i}><td>{r.type}</td><td className="num">{fmt(r.coef)}</td><td className="num">{fmt(r.se_coef)}</td><td className="num">{fmt(r.t_value, 2)}</td><PCell p={r.p_value} /></tr>
                ))}
              </tbody>
            </table>
          </div>
          {(p.ljung_box as any[] ?? []).length > 0 && (
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Modified Box-Pierce (Ljung-Box) Chi-Square Statistic</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th>Ljung-Box Lag</th><th className="num">Chi-Square</th><th className="num">DF</th><th className="num">P-Value</th></tr></thead>
                <tbody>
                  {(p.ljung_box as any[]).map((lb, i) => (
                    <tr key={i}><td>Lag {lb.lag}</td><td className="num">{fmt(lb.chi_square, 2)}</td><td className="num">{lb.df}</td><PCell p={lb.p_value} /></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(p.forecasts as number[] ?? []).length > 0 && (
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">ARIMA Forecasts</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th className="num">Period</th><th className="num">Forecast</th><th className="num">Lower {((p.confidence ?? 0.95) * 100).toFixed(0)}%</th><th className="num">Upper {((p.confidence ?? 0.95) * 100).toFixed(0)}%</th></tr></thead>
                <tbody>
                  {(p.forecasts as number[]).map((fv, idx) => (
                    <tr key={idx}><td className="num">{p.forecast_time[idx]}</td><td className="num">{fmt(fv)}</td><td className="num">{fmt(p.forecast_ci_low?.[idx])}</td><td className="num">{fmt(p.forecast_ci_high?.[idx])}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );

    case "ts-winters":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <TimeSeriesOverlaySvg
              title={`${p.test} — ${p.variable}`}
              time={p.time}
              actual={p.actual}
              fitted={p.fitted}
              forecastTime={p.forecast_time}
              forecasts={p.forecasts}
              yLabel={p.variable}
            />
          )}
          <div className="plate-summary-strip">
            <strong>Weights:</strong> α = {fmt(p.level_weight, 3)}, γ = {fmt(p.trend_weight, 3)}, δ = {fmt(p.seasonal_weight, 3)} &nbsp;|&nbsp;
            <strong>MAPE:</strong> {p.accuracy?.mape != null ? `${fmt(p.accuracy.mape, 2)}%` : "*"} &nbsp;|&nbsp;
            <strong>MAD:</strong> {fmt(p.accuracy?.mad)} &nbsp;|&nbsp; <strong>MSD:</strong> {fmt(p.accuracy?.msd)}
          </div>
          {(p.forecasts as number[] ?? []).length > 0 && (
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Winters' Forecasts</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th className="num">Period</th><th className="num">Forecast</th></tr></thead>
                <tbody>
                  {(p.forecasts as number[]).map((fv, idx) => (
                    <tr key={idx}><td className="num">{p.forecast_time[idx]}</td><td className="num">{fmt(fv)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );

    case "ts-decomposition":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <TimeSeriesOverlaySvg title={`Original vs Trend (${p.variable})`} time={p.time} actual={p.actual} fitted={p.trend} yLabel={p.variable} />
              <TimeSeriesOverlaySvg title={`Original vs Seasonally Adjusted`} time={p.time} actual={p.actual} fitted={p.seasonally_adjusted} yLabel={p.variable} />
            </div>
          )}
          <div className="plate-summary-strip">
            <strong>MAPE:</strong> {p.accuracy?.mape != null ? `${fmt(p.accuracy.mape, 2)}%` : "*"} &nbsp;|&nbsp;
            <strong>MAD:</strong> {fmt(p.accuracy?.mad)} &nbsp;|&nbsp; <strong>MSD:</strong> {fmt(p.accuracy?.msd)}
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Seasonal Indices</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Season Period</th><th className="num">Seasonal Index</th></tr></thead>
              <tbody>
                {(p.seasonal_indices as any[] ?? []).map((si, i) => (
                  <tr key={i}><td className="num">{si.season}</td><td className="num">{fmt(si.index, 4)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "ts-ccf": {
      const rowsCcf = (p.rows as any[] ?? []);
      const centerIdx = Math.floor(rowsCcf.length / 2);
      const sliceStart = Math.max(0, centerIdx - 6);
      const visibleCcf = rowsCcf.slice(sliceStart, sliceStart + 13);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <AcfBarSvg
            title={`Cross Correlation: ${p.x_name} vs ${p.y_name}`}
            items={rowsCcf.map((r) => ({ lag: r.lag, val: r.ccf, bound: r.bound }))}
          />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Cross-Correlation Values (Central Lags)</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Lag</th><th className="num">CCF</th><th className="num">95% Bound</th><th>Significant</th></tr></thead>
              <tbody>
                {visibleCcf.map((r, i) => (
                  <tr key={i}>
                    <td className="num">{r.lag}</td>
                    <td className="num">{fmt(r.ccf, 4)}</td>
                    <td className="num">±{fmt(r.bound, 4)}</td>
                    <td>{Math.abs(Number(r.ccf)) > Number(r.bound) ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case "hotelling-t2":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          <ControlChartSvg
            title={String(p.chart_type)}
            yLabel="T²"
            points={p.points}
            values={p.values}
            cl={p.cl}
            ucl={p.ucl}
            lcl={p.lcl}
            violations={p.violations ?? []}
          />
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Multivariate Control Chart Summary</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Variables</th><th className="num">Points</th><th className="num">Alpha</th><th className="num">LCL</th><th className="num">CL</th><th className="num">UCL</th><th className="num">Out-of-Control</th></tr></thead>
              <tbody>
                <tr>
                  <td>{(p.variables as string[] ?? []).join(", ")}</td>
                  <td className="num">{(p.points as any[] ?? []).length}</td>
                  <td className="num">{p.alpha}</td>
                  <td className="num">{fmt(p.lcl)}</td>
                  <td className="num">{fmt(p.cl)}</td>
                  <td className="num">{fmt(p.ucl, 4)}</td>
                  <td className="num">{(p.violations as any[] ?? []).length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      );

    case "equiv-crossover-2x2":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && p.estimate != null && p.ci_low != null && p.ci_high != null && (
            <EquivalenceIntervalSvg
              title={`2x2 Crossover Equivalence (${p.test_treatment} - ${p.reference_treatment})`}
              estimate={Number(p.estimate)}
              ciLow={Number(p.ci_low)}
              ciHigh={Number(p.ci_high)}
              lowerBound={Number(p.lower_bound)}
              upperBound={Number(p.upper_bound)}
              ciLevel={Number(p.ci_level ?? 0.9)}
              equivalent={Boolean(p.equivalent)}
            />
          )}
          <table className="mt-table">
            <thead><tr><th>Effect Tested</th><th className="num">Estimate</th><th className="num">SE</th><th className="num">{((p.ci_level ?? 0.9) * 100).toFixed(0)}% CI</th><th className="num">T / DF</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              <tr>
                <td>Treatment ({p.test_treatment} - {p.reference_treatment}) [TOST]</td>
                <td className="num">{fmt(p.estimate)}</td><td className="num">{fmt(p.se)}</td>
                <td className="num">({fmt(p.ci_low)}, {fmt(p.ci_high)})</td>
                <td className="num">{fmt(p.t_lower, 2)} / {p.df}</td><PCell p={p.p_value} />
              </tr>
              <tr>
                <td>Period Effect</td>
                <td className="num">{fmt(p.period_effect?.estimate)}</td><td className="num">{fmt(p.period_effect?.se)}</td>
                <td className="num">*</td>
                <td className="num">{fmt(p.period_effect?.t_value, 2)} / {p.df}</td><PCell p={p.period_effect?.p_value} />
              </tr>
              <tr>
                <td>Sequence (Carryover) Effect</td>
                <td className="num">{fmt(p.sequence_effect?.estimate)}</td><td className="num">{fmt(p.sequence_effect?.se)}</td>
                <td className="num">*</td>
                <td className="num">{fmt(p.sequence_effect?.t_value, 2)} / {p.df}</td><PCell p={p.sequence_effect?.p_value} />
              </tr>
            </tbody>
          </table>
          <HypothesisFooter p={p} />
        </div>
      );

    case "mv-factor":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <ScatterGroupSvg title="Factor Score Plot (Factor 1 vs Factor 2)" xLabel="Factor 1" yLabel="Factor 2" xs={p.scores_f1 ?? []} ys={p.scores_f2 ?? []} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Factor Loadings &amp; Communalities</div>
            <table className="mt-table plate-bottom-table">
              <thead>
                <tr>
                  <th>Variable</th>
                  {Array.from({ length: p.n_factors ?? 1 }).map((_, idx) => <th key={idx} className="num">Factor {idx + 1}</th>)}
                  <th className="num">Communality</th>
                </tr>
              </thead>
              <tbody>
                {(p.loadings as any[] ?? []).map((r, i) => (
                  <tr key={i}>
                    <td>{r.variable}</td>
                    {(r.loadings as number[]).map((lv, j) => <td key={j} className="num">{fmt(lv, 3)}</td>)}
                    <td className="num">{fmt(r.communality, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Variance Explained</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Factor</th><th className="num">Variance</th><th className="num">% Var</th><th className="num">Cumulative %</th></tr></thead>
              <tbody>
                {(p.factor_summary as any[] ?? []).map((fs, i) => (
                  <tr key={i}><td>{fs.factor}</td><td className="num">{fmt(fs.variance, 4)}</td><td className="num">{fmt(fs.pct_var, 1)}%</td><td className="num">{fmt(fs.cum_pct_var, 1)}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "mv-discriminant":
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Resubstitution Accuracy:</strong> {p.resubstitution?.n_correct}/{p.resubstitution?.n_total} ({fmt(p.resubstitution?.accuracy_pct, 1)}%) &nbsp;|&nbsp;
            <strong>Cross-Validated (LOO-CV):</strong> {p.cross_validation?.n_correct}/{p.cross_validation?.n_total} ({fmt(p.cross_validation?.accuracy_pct, 1)}%)
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>True Group</th><th className="num">N</th><th className="num">Correct</th><th className="num">% Correct</th>
                {(p.classes as string[] ?? []).map((c) => <th key={c} className="num">Pred {c}</th>)}
              </tr>
            </thead>
            <tbody>
              {(p.cross_validation?.rows as any[] ?? []).map((r, i) => (
                <tr key={i}>
                  <td>{r.true_group} (CV)</td><td className="num">{r.n}</td><td className="num">{r.n_correct}</td><td className="num">{fmt(r.pct_correct, 1)}%</td>
                  {(p.classes as string[] ?? []).map((c) => <td key={c} className="num">{r.predicted_counts?.[c] ?? 0}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {(p.linear_functions as any[] ?? []).length > 0 && (
            <table className="mt-table" style={{ marginTop: 8 }}>
              <thead><tr><th>Group Function</th><th className="num">Constant</th>{(p.predictors as string[] ?? []).map((pr) => <th key={pr} className="num">{pr}</th>)}</tr></thead>
              <tbody>
                {(p.linear_functions as any[]).map((lf, i) => (
                  <tr key={i}><td>{lf.group}</td><td className="num">{fmt(lf.constant, 3)}</td>{(p.predictors as string[] ?? []).map((pr) => <td key={pr} className="num">{fmt(lf.coefs?.[pr], 3)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      );

    case "mv-correspondence":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <CorrespondenceBiplotSvg title={`Correspondence Map (${p.rows_name} vs ${p.cols_name})`} rows={p.row_profiles ?? []} cols={p.col_profiles ?? []} />
          )}
          <div className="plate-summary-strip">
            <strong>Total Inertia:</strong> {fmt(p.total_inertia, 4)} &nbsp;|&nbsp; <strong>Chi-Square:</strong> {fmt(p.chi_square, 2)} (DF = {p.df}, P = {fmt(p.p_value, 4)})
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Analysis of Contingency Table (Inertia)</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Axis</th><th className="num">Inertia</th><th className="num">Chi-Square</th><th className="num">Proportion</th><th className="num">Cumulative</th></tr></thead>
              <tbody>
                {(p.inertia_table as any[] ?? []).map((r, i) => (
                  <tr key={i}><td>{r.axis}</td><td className="num">{fmt(r.inertia, 4)}</td><td className="num">{fmt(r.chi_square, 2)}</td><td className="num">{fmt(r.proportion * 100, 1)}%</td><td className="num">{fmt(r.cumulative * 100, 1)}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "mv-var-cluster":
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && (
            <DendrogramSvg title={`Variable Clustering Dendrogram (${p.linkage}, ${p.distance})`} ivl={p.dendrogram?.ivl ?? []} icoord={p.dendrogram?.icoord ?? []} dcoord={p.dendrogram?.dcoord ?? []} />
          )}
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Amalgamation Steps</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th className="num">Step</th><th>Cluster Joined 1</th><th>Cluster Joined 2</th><th className="num">Distance</th><th className="num">Similarity (%)</th><th className="num">Vars</th></tr></thead>
              <tbody>
                {(p.amalgamation_steps as any[] ?? []).map((s, i) => (
                  <tr key={i}><td className="num">{s.step}</td><td>{s.cluster1}</td><td>{s.cluster2}</td><td className="num">{fmt(s.distance, 4)}</td><td className="num">{fmt(s.similarity_pct, 2)}%</td><td className="num">{s.n_vars_joined}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="plate-bottom-table-wrap">
            <div className="plate-bottom-table-hdr">Final Cluster Membership</div>
            <table className="mt-table plate-bottom-table">
              <thead><tr><th>Variable</th><th className="num">Assigned Cluster</th></tr></thead>
              <tbody>
                {(p.variables as any[] ?? []).map((v, i) => (
                  <tr key={i}><td>{v.variable}</td><td className="num">Cluster {v.cluster}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case "rel-cox":
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Total / Events / Censored:</strong> {p.n_total} / {p.n_events} / {p.n_censored} &nbsp;|&nbsp;
            <strong>Log-Likelihood:</strong> {fmt(p.log_likelihood, 3)} &nbsp;|&nbsp;
            <strong>LR Chi-Sq:</strong> {fmt(p.lr_chi2, 2)} (DF={p.lr_df}, P={fmt(p.lr_p_value, 4)}) &nbsp;|&nbsp;
            <strong>C-Index:</strong> {fmt(p.c_index, 3)}
          </div>
          <table className="mt-table">
            <thead><tr><th>Predictor</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">Z-Score</th><th className="num">P-Value</th><th className="num">Hazard Ratio</th><th className="num">{((p.confidence ?? 0.95) * 100).toFixed(0)}% HR CI</th></tr></thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}>
                  <td>{c.term}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td>
                  <td className="num">{fmt(c.z_score, 2)}</td><PCell p={c.p_value} />
                  <td className="num">{fmt(c.hazard_ratio, 3)}</td>
                  <td className="num">{c.hr_ci_low != null ? `(${fmt(c.hr_ci_low, 3)}, ${fmt(c.hr_ci_high, 3)})` : "*"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );

    case "rel-probit": {
      const dr = (p.dose_response as any[] ?? []);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && dr.length > 0 && (
            <FittedLineChartSvg
              title={`Probit Dose-Response Curve (${p.stress_name})`}
              xName={String(p.stress_name ?? "Stress")}
              yName="Event Probability (%)"
              points={{ x: dr.map((d) => Number(d.stress)), y: dr.map((d) => Number(d.observed_pct)) }}
              curve={{ x: dr.map((d) => Number(d.stress)), fit: dr.map((d) => Number(d.fitted_pct)) }}
            />
          )}
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Events / Trials:</strong> {p.n_events} / {p.n_total_trials} &nbsp;|&nbsp;
            <strong>Mean Tolerance (LD50):</strong> {fmt(p.mean_tolerance, 4)} &nbsp;|&nbsp;
            <strong>StDev:</strong> {fmt(p.stdev_tolerance, 4)} &nbsp;|&nbsp;
            <strong>Pearson GoF P:</strong> {p.gof_p_value != null ? fmt(p.gof_p_value, 4) : "*"}
          </div>
          <table className="mt-table">
            <thead><tr><th>Term</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">Z-Value</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}><td>{c.term}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td><td className="num">{fmt(c.z_value, 2)}</td><PCell p={c.p_value} /></tr>
              ))}
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead><tr><th className="num">Percent</th><th className="num">Stress Percentile</th><th className="num">{((p.confidence ?? 0.95) * 100).toFixed(0)}% Fiducial CI</th></tr></thead>
            <tbody>
              {(p.percentiles as any[] ?? []).map((r, i) => (
                <tr key={i}><td className="num">{r.percent}%</td><td className="num">{fmt(r.stress_estimate)}</td><td className="num">{r.fiducial_ci_low != null ? `(${fmt(r.fiducial_ci_low)}, ${fmt(r.fiducial_ci_high)})` : "*"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case "rel-life-regression":
    case "rel-alt": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Failed / Censored:</strong> {p.n_failed} / {p.n_censored} &nbsp;|&nbsp;
            <strong>Log-Likelihood:</strong> {fmt(p.log_likelihood, 3)} &nbsp;|&nbsp;
            <strong>Scale (σ):</strong> {fmt(p.scale_sigma, 4)}
            {p.weibull_shape != null && <> &nbsp;|&nbsp; <strong>Shape (β):</strong> {fmt(p.weibull_shape, 4)}</>}
          </div>
          <table className="mt-table">
            <thead><tr><th>Predictor</th><th className="num">Coef</th><th className="num">SE Coef</th><th className="num">Z-Value</th><th className="num">P-Value</th><th className="num">{confPct} CI</th></tr></thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}><td>{c.term}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td><td className="num">{fmt(c.z_value, 2)}</td><PCell p={c.p_value} /><td className="num">({fmt(c.ci_low)}, {fmt(c.ci_high)})</td></tr>
              ))}
            </tbody>
          </table>
          {(p.use_stress_percentiles as any[] ?? []).length > 0 && (
            <table className="mt-table" style={{ marginTop: 8 }}>
              <thead><tr><th className="num">Percentile</th><th className="num">Predicted Life at Use Stress ({p.use_stress})</th></tr></thead>
              <tbody>
                {(p.use_stress_percentiles as any[]).map((r, i) => (
                  <tr key={i}><td className="num">B{r.percent}</td><td className="num">{fmt(r.life_at_use_stress, 3)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      );
    }

    case "rel-warranty": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      const preds = (p.predictions as any[] ?? []);
      return (
        <div className="unified-report-plate" data-export-plate="true">
          {ui.showPlots !== false && preds.length > 0 && (
            <TimeSeriesOverlaySvg
              title={`Warranty Cumulative Failure Forecast (${p.distribution})`}
              time={preds.map((r) => Number(r.period))}
              actual={preds.map((r) => Number(r.expected_cumulative_failures))}
              yLabel="Expected Cumulative Failures"
            />
          )}
          <div style={{ fontSize: 12, marginBottom: 6 }}>
            <strong>Fleet At Risk:</strong> {p.units_at_risk} &nbsp;|&nbsp;
            <strong>B10 Life:</strong> {fmt(p.b10_life, 3)} &nbsp;|&nbsp;
            <strong>Median Life:</strong> {fmt(p.median_life, 3)}
            {p.weibull_shape != null && <> &nbsp;|&nbsp; <strong>Shape (β):</strong> {fmt(p.weibull_shape, 3)}, <strong>Scale (η):</strong> {fmt(p.weibull_scale_eta, 3)}</>}
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th className="num">Period</th><th className="num">Cum Fail %</th><th className="num">New Failures</th>
                <th className="num">Cum Failures</th><th className="num">{confPct} Prediction CI</th>
                {p.cost_per_failure != null && <th className="num">Expected Cum Cost</th>}
              </tr>
            </thead>
            <tbody>
              {preds.map((r, i) => (
                <tr key={i}>
                  <td className="num">{r.period}</td><td className="num">{fmt(r.cum_fail_pct, 2)}%</td>
                  <td className="num">{fmt(r.expected_incremental_failures, 2)}</td>
                  <td className="num">{fmt(r.expected_cumulative_failures, 2)}</td>
                  <td className="num">({fmt(r.ci_low, 1)}, {fmt(r.ci_high, 1)})</td>
                  {p.cost_per_failure != null && <td className="num">{fmt(r.expected_cumulative_cost, 2)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case "doe-analyze-mixture": {
      const confPct = p.confidence ? `${Math.round(Number(p.confidence) * 100)}%` : "95%";
      return (
        <>
          <table className="mt-table">
            <thead><tr><th>Source</th><th className="num">DF</th><th className="num">Seq SS</th><th className="num">Adj MS</th><th className="num">F-Value</th><th className="num">P-Value</th></tr></thead>
            <tbody>
              {(p.anova_table as any[] ?? []).map((r, i) => (
                <tr key={i}><td>{r.source}</td><td className="num">{r.df}</td><td className="num">{fmt(r.ss)}</td><td className="num">{fmt(r.ms)}</td><td className="num">{fmt(r.f_value, 2)}</td><PCell p={r.p_value} /></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, marginBottom: 8, fontSize: 12 }}>
            <strong>S:</strong> {fmt(p.model_summary?.s)} &nbsp;|&nbsp; <strong>R-Sq:</strong> {fmt(p.model_summary?.r_sq, 2)}% &nbsp;|&nbsp;
            <strong>R-Sq(adj):</strong> {fmt(p.model_summary?.r_sq_adj, 2)}% &nbsp;|&nbsp; <strong>R-Sq(pred):</strong> {p.model_summary?.r_sq_pred != null ? `${fmt(p.model_summary.r_sq_pred, 2)}%` : "*"}
          </div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Term</th><th>Order</th><th className="num">Coef</th><th className="num">SE Coef</th>
                <th className="num">{confPct} CI</th><th className="num">T-Value</th><th className="num">P-Value</th>
              </tr>
            </thead>
            <tbody>
              {(p.coefficients as any[] ?? []).map((c, i) => (
                <tr key={i}>
                  <td>{c.term}</td><td>{c.order}</td><td className="num">{fmt(c.coef)}</td><td className="num">{fmt(c.se_coef)}</td>
                  <td className="num">{c.ci_low != null ? `(${fmt(c.ci_low)}, ${fmt(c.ci_high)})` : "*"}</td>
                  <td className="num">{fmt(c.t_value, 2)}</td><PCell p={c.p_value} />
                </tr>
              ))}
            </tbody>
          </table>
          {p.optimizer && (
            <div style={{ marginTop: 8, fontSize: 12 }}>
              <strong>Optimal Blend ({p.optimizer.goal}):</strong>{" "}
              {Object.entries(p.optimizer.optimal_blend ?? {}).map(([k, v]) => `${k}=${fmt(v, 4)}`).join(", ")} &nbsp;→&nbsp;
              <strong>Predicted {p.response}:</strong> {fmt(p.optimizer.predicted_response, 4)}
            </div>
          )}
          {ui.showPlots !== false && p.diagnostics && (
            <ResidualPlotsPanel
              title={`Residual Plots for ${p.response ?? "Mixture Response"}`}
              fitted={p.diagnostics.fitted ?? []}
              residuals={p.diagnostics.residuals ?? []}
              stdResiduals={p.diagnostics.std_residuals ?? []}
            />
          )}
        </>
      );
    }

    case "calc-output": {
      if (p.kind === "column-statistics") {
        return (
          <table className="mt-table">
            <thead>
              <tr><th>Variable</th><th>Statistic</th><th className="num">N</th><th className="num">N*</th><th className="num">Value</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>{String(p.variable ?? "")}</td>
                <td>{String(p.stat ?? "").toUpperCase()}</td>
                <td className="num">{p.n}</td>
                <td className="num">{p.n_missing}</td>
                <td className="num" style={{ fontWeight: 700 }}>{fmt(p.value, 6)}</td>
              </tr>
            </tbody>
          </table>
        );
      }

      if (p.kind === "prob-calc") {
        const dec = typeof p.precision === "number" ? p.precision : 7;
        const isDiscInv = p.func_mode === "invcdf" && Boolean(p.is_discrete);
        const colHeader = p.func_mode === "invcdf" ? "Requested P(X ≤ x)" : "x";
        const resHeader =
          p.func_mode === "invcdf"
            ? isDiscInv
              ? "Upper x (P ≥ p)"
              : "Quantile (x)"
            : p.func_mode === "cdf"
              ? "P(X ≤ x)"
              : p.is_discrete
                ? "P(X = x)"
                : "f(x)";
        return (
          <>
            <div style={{ fontSize: 12, marginBottom: 6 }}>
              <strong>{String(p.mode_label ?? "")}</strong> — {String(p.description ?? "")}
            </div>
            <table className="mt-table">
              <thead>
                <tr>
                  <th className="num">{colHeader}</th>
                  {isDiscInv && <th className="num">Lower x (P ≤ p)</th>}
                  {isDiscInv && <th className="num">Attainable P(X ≤ x<sub>L</sub>)</th>}
                  <th className="num">{resHeader}</th>
                  {isDiscInv && <th className="num">Attainable P(X ≤ x<sub>U</sub>)</th>}
                </tr>
              </thead>
              <tbody>
                {(p.rows as any[] ?? []).slice(0, 100).map((r, i) => (
                  <tr key={i}>
                    <td className="num">{fmt(r.x, dec)}</td>
                    {isDiscInv && (
                      <td className="num">{r.lower_x != null ? fmt(r.lower_x, 0) : "—"}</td>
                    )}
                    {isDiscInv && (
                      <td className="num">{r.lower_cdf != null ? fmt(r.lower_cdf, dec) : "—"}</td>
                    )}
                    <td className="num" style={{ fontWeight: 600 }}>
                      {fmt(r.result, isDiscInv ? 0 : dec)}
                    </td>
                    {isDiscInv && (
                      <td className="num" style={{ fontWeight: 600 }}>
                        {r.actual_cdf != null ? fmt(r.actual_cdf, dec) : "—"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }

      if (p.kind === "boot-1sample" || p.kind === "boot-2sample") {
        const hist = buildHistBins(p.distribution);
        const pct = Math.round(Number(p.confidence ?? 0.95) * 1000) / 10;
        const label = p.kind === "boot-1sample"
          ? `${String(p.variable ?? "Sample")} (${String(p.stat ?? "mean")})`
          : `${String(p.name1 ?? "Sample 1")} − ${String(p.name2 ?? "Sample 2")}`;
        return (
          <>
            {hist && (
              <div style={{ marginBottom: 10 }}>
                <HistogramChartSvg
                  title={`Bootstrap Distribution — ${label}`}
                  subtitle={`${p.n_resamples} resamples • Observed=${fmt(p.observed, 4)} • ${pct}% CI=(${fmt(p.ci_low, 4)}, ${fmt(p.ci_high, 4)})`}
                  binEdges={hist.binEdges}
                  counts={hist.counts}
                  lsl={typeof p.ci_low === "number" ? p.ci_low : null}
                  usl={typeof p.ci_high === "number" ? p.ci_high : null}
                  target={typeof p.observed === "number" ? p.observed : null}
                />
              </div>
            )}
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Target</th>
                  <th className="num">Resamples</th>
                  <th className="num">Observed</th>
                  <th className="num">Boot Mean</th>
                  {p.bias != null && <th className="num">Bias</th>}
                  <th className="num">SE Boot</th>
                  <th className="num">{pct}% CI</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{label}</td>
                  <td className="num">{p.n_resamples}</td>
                  <td className="num">{fmt(p.observed, 5)}</td>
                  <td className="num">{fmt(p.boot_mean, 5)}</td>
                  {p.bias != null && <td className="num">{fmt(p.bias, 5)}</td>}
                  <td className="num">{fmt(p.se_boot, 5)}</td>
                  <td className="num">({fmt(p.ci_low, 5)}, {fmt(p.ci_high, 5)})</td>
                </tr>
              </tbody>
            </table>
          </>
        );
      }

      if (p.kind === "rand-1mean" || p.kind === "rand-1prop" || p.kind === "rand-2means") {
        const hist = buildHistBins(p.distribution);
        const label =
          p.kind === "rand-1prop"
            ? `${p.events}/${p.trials} (p̂)`
            : p.kind === "rand-1mean"
              ? String(p.variable ?? "Sample")
              : `${String(p.name1 ?? "Sample 1")} − ${String(p.name2 ?? "Sample 2")}`;
        return (
          <>
            {hist && (
              <div style={{ marginBottom: 10 }}>
                <HistogramChartSvg
                  title={`Null Randomization Distribution — ${label}`}
                  subtitle={`${p.n_resamples} permutations • Null=${fmt(p.null_value, 4)} • Observed=${fmt(p.observed, 4)} • P=${fmt(p.p_value, 4)}`}
                  binEdges={hist.binEdges}
                  counts={hist.counts}
                  lsl={typeof p.null_value === "number" ? p.null_value : null}
                  target={typeof p.observed === "number" ? p.observed : null}
                />
              </div>
            )}
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th className="num">Resamples</th>
                  <th className="num">Null Value</th>
                  <th className="num">Observed</th>
                  <th>Alternative</th>
                  <th className="num">P-Value</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{label}</td>
                  <td className="num">{p.n_resamples}</td>
                  <td className="num">{fmt(p.null_value, 5)}</td>
                  <td className="num">{fmt(p.observed, 5)}</td>
                  <td>{String(p.alternative ?? "two-sided")}</td>
                  <PCell p={p.p_value} />
                </tr>
              </tbody>
            </table>
          </>
        );
      }

      if (p.kind === "matrix-op") {
        const mat = (p.matrix as number[][] | undefined) ?? [];
        const shape = (p.shape as number[] | undefined) ?? [mat.length, mat[0]?.length ?? 0];
        return (
          <>
            <div style={{ fontSize: 12, marginBottom: 6 }}>
              <strong>{String(p.op ?? "Matrix")}</strong> &nbsp;|&nbsp; Dimensions: {shape[0]} × {shape[1]}
              {p.determinant != null && <> &nbsp;|&nbsp; <strong>Determinant:</strong> {fmt(p.determinant, 6)}</>}
            </div>
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Row</th>
                  {(mat[0] ?? []).map((_, j) => (
                    <th key={j} className="num">Col {j + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mat.slice(0, 50).map((row, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    {row.map((v, j) => (
                      <td key={j} className="num">{fmt(v, 6)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }

      if (p.kind === "matrix-eigen") {
        const vals = (p.eigenvalues as number[] | undefined) ?? [];
        const vecs = (p.eigenvectors as number[][] | undefined) ?? [];
        return (
          <>
            <div style={{ fontSize: 12, marginBottom: 6 }}>
              <strong>Eigen Analysis</strong> &nbsp;|&nbsp; Symmetric: {p.symmetric ? "Yes" : "No"} &nbsp;|&nbsp; Order: {vals.length}
            </div>
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th className="num">Eigenvalue (λ)</th>
                  {vecs.map((_, rIdx) => (
                    <th key={rIdx} className="num">v[{rIdx + 1}]</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vals.map((ev, j) => (
                  <tr key={j}>
                    <td>λ{j + 1}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{fmt(ev, 6)}</td>
                    {vecs.map((row, rIdx) => (
                      <td key={rIdx} className="num">{fmt(row[j], 6)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }

      return <pre style={{ fontSize: 11 }}>{JSON.stringify(p, null, 2)}</pre>;
    }

    case "covariance": {
      const names = (p.names ?? []) as string[];
      const matrix = (p.matrix ?? []) as number[][];
      return (
        <>
          <div className="mt-section-title">Covariance Matrix (N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr><th></th>{names.map((nm) => <th key={nm} className="num">{nm}</th>)}</tr>
            </thead>
            <tbody>
              {names.map((nm, i) => (
                <tr key={nm}>
                  <td style={{ fontWeight: 600 }}>{nm}</td>
                  {matrix[i]?.map((v, j) => (
                    <td key={j} className="num">{j <= i ? fmt(v, 5) : ""}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "best-subsets": {
      const models = (p.models ?? []) as Array<{
        vars_count: number;
        predictors: string[];
        r_sq_pct: number;
        adj_r_sq_pct: number;
        mallows_cp: number;
        s: number;
        bic: number;
      }>;
      return (
        <>
          <div className="mt-section-title">Best Subsets Regression: {p.response} (N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr>
                <th className="num">Vars</th>
                <th className="num">R-Sq (%)</th>
                <th className="num">R-Sq(adj) (%)</th>
                <th className="num">Mallows Cp</th>
                <th className="num">S</th>
                {ui.resultsDetail !== "simple" && <th className="num">BIC</th>}
                <th>Predictors</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m, idx) => (
                <tr key={idx}>
                  <td className="num">{m.vars_count}</td>
                  <td className="num">{fmt(m.r_sq_pct, 2)}</td>
                  <td className="num">{fmt(m.adj_r_sq_pct, 2)}</td>
                  <td className="num">{fmt(m.mallows_cp, 2)}</td>
                  <td className="num">{fmt(m.s, 4)}</td>
                  {ui.resultsDetail !== "simple" && <td className="num">{fmt(m.bic, 2)}</td>}
                  <td>{m.predictors.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "anom": {
      const levels = (p.levels ?? []) as Array<{
        level: string;
        n: number;
        mean: number;
        ldl: number;
        udl: number;
        outside_limits: boolean;
      }>;
      return (
        <>
          <div className="mt-section-title">One-Way Normal ANOM (Grand Mean = {fmt(p.grand_mean, 4)}, α = {p.alpha})</div>
          <table className="mt-table">
            <thead>
              <tr><th>Level</th><th className="num">N</th><th className="num">Mean</th><th className="num">LDL</th><th className="num">UDL</th><th>Status</th></tr>
            </thead>
            <tbody>
              {levels.map((lv) => (
                <tr key={lv.level}>
                  <td>{lv.level}</td>
                  <td className="num">{lv.n}</td>
                  <td className="num">{fmt(lv.mean, 4)}</td>
                  <td className="num">{fmt(lv.ldl, 4)}</td>
                  <td className="num">{fmt(lv.udl, 4)}</td>
                  <td style={{ color: lv.outside_limits ? "#dc2626" : "#15803d", fontWeight: 600 }}>
                    {lv.outside_limits ? "Outside Limits" : "Within Limits"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "item-analysis": {
      const items = (p.items ?? []) as Array<{
        item: string;
        mean: number;
        stdev: number;
        adj_total_corr: number;
        alpha_if_deleted: number;
      }>;
      return (
        <>
          <div className="mt-section-title">Item Analysis (Cronbach's Alpha = {fmt(p.cronbach_alpha, 4)}, N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr><th>Item</th><th className="num">Mean</th><th className="num">StDev</th><th className="num">Adj. Total Corr</th><th className="num">Alpha if Deleted</th></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.item}>
                  <td>{it.item}</td>
                  <td className="num">{fmt(it.mean, 4)}</td>
                  <td className="num">{fmt(it.stdev, 4)}</td>
                  <td className="num">{fmt(it.adj_total_corr, 4)}</td>
                  <td className="num">{fmt(it.alpha_if_deleted, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "pairwise-averages":
    case "pairwise-differences":
    case "pairwise-slopes": {
      const vals = (p.values ?? []) as number[];
      return (
        <>
          <div className="mt-section-title">{p.mode}</div>
          <table className="mt-table">
            <thead>
              <tr>
                <th className="num">Pair Count</th>
                {p.median != null && <th className="num">Median</th>}
                {p.median_slope != null && <th className="num">Median Slope (Theil-Sen)</th>}
                {p.median_intercept != null && <th className="num">Median Intercept</th>}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="num">{p.count}</td>
                {p.median != null && <td className="num">{fmt(p.median, 5)}</td>}
                {p.median_slope != null && <td className="num">{fmt(p.median_slope, 5)}</td>}
                {p.median_intercept != null && <td className="num">{fmt(p.median_intercept, 5)}</td>}
              </tr>
            </tbody>
          </table>
          {ui.resultsDetail !== "simple" && vals.length > 0 && (
            <div style={{ marginTop: 8, fontSize: 11.5, color: "#475569" }}>
              Sample Values (first {Math.min(12, vals.length)}): {vals.slice(0, 12).map((v) => fmt(v, 4)).join(", ")}
            </div>
          )}
        </>
      );
    }

    case "cross-tab": {
      const rowLvls = (p.row_levels ?? []) as string[];
      const colLvls = (p.col_levels ?? []) as string[];
      const counts = (p.counts ?? []) as number[][];
      const expected = (p.expected ?? []) as number[][];
      return (
        <>
          <div className="mt-section-title">Cross Tabulation (N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr><th>Row \ Col</th>{colLvls.map((c) => <th key={c} className="num">{c}</th>)}</tr>
            </thead>
            <tbody>
              {rowLvls.map((r, i) => (
                <tr key={r}>
                  <td style={{ fontWeight: 600 }}>{r}</td>
                  {colLvls.map((_, j) => (
                    <td key={j} className="num">
                      {counts[i]?.[j] ?? 0}
                      {ui.resultsDetail !== "simple" && expected[i]?.[j] != null ? ` (${fmt(expected[i][j], 2)})` : ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead>
              <tr><th className="num">Pearson Chi-Square</th><th className="num">DF</th><th className="num">P-Value</th>{p.cramers_v != null && <th className="num">Cramer's V</th>}{p.fisher_exact_p != null && <th className="num">Fisher's Exact P</th>}</tr>
            </thead>
            <tbody>
              <tr>
                <td className="num">{fmt(p.pearson_chi2, 4)}</td>
                <td className="num">{p.df}</td>
                <PCell p={p.p_value} />
                {p.cramers_v != null && <td className="num">{fmt(p.cramers_v, 4)}</td>}
                {p.fisher_exact_p != null && <PCell p={p.fisher_exact_p} />}
              </tr>
            </tbody>
          </table>
        </>
      );
    }

    case "best-arima": {
      const ord = (p.best_order ?? []) as number[];
      const fc = (p.forecasts ?? []) as number[];
      return (
        <>
          <div className="mt-section-title">Best ARIMA({ord.join(", ")}) (N = {p.n})</div>
          <table className="mt-table">
            <thead><tr><th className="num">AICc</th><th className="num">AIC</th><th className="num">BIC</th></tr></thead>
            <tbody><tr><td className="num">{fmt(p.aicc, 3)}</td><td className="num">{fmt(p.aic, 3)}</td><td className="num">{fmt(p.bic, 3)}</td></tr></tbody>
          </table>
          {fc.length > 0 && (
            <table className="mt-table" style={{ marginTop: 8 }}>
              <thead><tr><th className="num">Period</th><th className="num">Forecast</th></tr></thead>
              <tbody>
                {fc.map((val, idx) => (
                  <tr key={idx}><td className="num">{idx + 1}</td><td className="num">{fmt(val, 4)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      );
    }

    case "spc-diagnostic":
      return (
        <>
          <div className="mt-section-title">{p.mode} Chart Overdispersion Diagnostic</div>
          <table className="mt-table">
            <thead><tr><th className="num">Subgroups</th><th className="num">Obs / Exp Ratio (σ_Z)</th><th>Overdispersed?</th><th>Recommendation</th></tr></thead>
            <tbody>
              <tr>
                <td className="num">{p.subgroups}</td>
                <td className="num">{fmt(p.observed_to_expected_ratio, 4)}</td>
                <td style={{ fontWeight: 600, color: p.overdispersed ? "#b45309" : "#15803d" }}>{p.overdispersed ? "Yes" : "No"}</td>
                <td>{p.recommendation}</td>
              </tr>
            </tbody>
          </table>
        </>
      );

    case "johnson-transform": {
      const params = (p.params ?? {}) as Record<string, number>;
      return (
        <>
          <div className="mt-section-title">Johnson Transformation (Best Family: {p.family})</div>
          <table className="mt-table">
            <thead><tr><th>Family</th><th className="num">Anderson-Darling</th>{Object.keys(params).map((k) => <th key={k} className="num">{k}</th>)}</tr></thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 600 }}>{p.family}</td>
                <td className="num">{fmt(p.ad_statistic, 4)}</td>
                {Object.values(params).map((v, i) => <td key={i} className="num">{fmt(v, 5)}</td>)}
              </tr>
            </tbody>
          </table>
        </>
      );
    }

    case "capability-bw":
      return (
        <>
          <div className="mt-section-title">Between / Within Capability Analysis (N = {p.n})</div>
          <table className="mt-table">
            <thead><tr><th className="num">Mean</th><th className="num">σ(Within)</th><th className="num">σ(Between)</th><th className="num">σ(B/W)</th><th className="num">σ(Overall)</th><th className="num">Cp</th><th className="num">Cpk</th><th className="num">Pp</th><th className="num">Ppk</th></tr></thead>
            <tbody>
              <tr>
                <td className="num">{fmt(p.mean, 4)}</td>
                <td className="num">{fmt(p.sigma_within, 4)}</td>
                <td className="num">{fmt(p.sigma_between, 4)}</td>
                <td className="num">{fmt(p.sigma_combined_bw, 4)}</td>
                <td className="num">{fmt(p.sigma_overall, 4)}</td>
                <td className="num">{p.cp != null ? fmt(p.cp, 3) : "—"}</td>
                <td className="num">{p.cpk != null ? fmt(p.cpk, 3) : "—"}</td>
                <td className="num">{p.pp != null ? fmt(p.pp, 3) : "—"}</td>
                <td className="num">{p.ppk != null ? fmt(p.ppk, 3) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </>
      );

    case "emp-crossed":
      return (
        <>
          <div className="mt-section-title">Evaluating the Measurement Process (EMP)</div>
          <table className="mt-table">
            <thead><tr><th className="num">ICC</th><th className="num">Attenuation Factor</th><th>Monitor Class</th><th className="num">Probable Error</th><th className="num">Var(Gage)</th><th className="num">Var(Part)</th></tr></thead>
            <tbody>
              <tr>
                <td className="num" style={{ fontWeight: 700 }}>{fmt(p.icc, 4)}</td>
                <td className="num">{fmt(p.attenuation_factor, 4)}</td>
                <td style={{ fontWeight: 600 }}>{p.monitor_class}</td>
                <td className="num">{fmt(p.probable_error, 4)}</td>
                <td className="num">{fmt(p.var_gage, 6)}</td>
                <td className="num">{fmt(p.var_part, 6)}</td>
              </tr>
            </tbody>
          </table>
        </>
      );

    case "variables-sampling":
      return (
        <>
          <div className="mt-section-title">Variables Acceptance Sampling Plan</div>
          <table className="mt-table">
            <thead><tr><th className="num">Sample Size (n)</th><th className="num">Critical Constant (k)</th><th className="num">AQL</th><th className="num">LTPD</th><th className="num">α</th><th className="num">β</th></tr></thead>
            <tbody>
              <tr>
                <td className="num" style={{ fontWeight: 700 }}>{p.sample_size_n}</td>
                <td className="num" style={{ fontWeight: 700 }}>{fmt(p.k_critical, 4)}</td>
                <td className="num">{p.aql}</td>
                <td className="num">{p.ltpd}</td>
                <td className="num">{p.alpha}</td>
                <td className="num">{p.beta}</td>
              </tr>
            </tbody>
          </table>
        </>
      );

    case "crow-amsaa":
      return (
        <>
          <div className="mt-section-title">Crow-AMSAA Reliability Growth (NHPP)</div>
          <table className="mt-table">
            <thead><tr><th className="num">Failures</th><th className="num">End Time (T)</th><th className="num">Shape (β)</th><th className="num">Scale (λ)</th><th className="num">MTBF (Cum)</th><th className="num">MTBF (Inst)</th><th>Trend</th></tr></thead>
            <tbody>
              <tr>
                <td className="num">{p.n_failures}</td>
                <td className="num">{fmt(p.end_time, 3)}</td>
                <td className="num">{fmt(p.beta_shape, 4)}</td>
                <td className="num">{fmt(p.lambda_scale, 6)}</td>
                <td className="num">{fmt(p.mtbf_cumulative, 4)}</td>
                <td className="num">{fmt(p.mtbf_instantaneous, 4)}</td>
                <td style={{ fontWeight: 600 }}>{p.trend}</td>
              </tr>
            </tbody>
          </table>
        </>
      );

    case "ml-cart":
    case "ml-random-forest":
    case "ml-gradient-boosting":
    case "ml-automl": {
      const leaderboard = (p.leaderboard ?? []) as Array<{ model: string; metric_name: string; cv_score: number; cv_r2?: number; cv_folds: number }>;
      const featImp = (p.feature_importance ?? []) as Array<{ predictor: string; importance_pct: number }>;
      return (
        <>
          <div className="mt-section-title">
            {p.model_kind} ({p.task}) — N = {p.n}, Seed = {p.seed}
          </div>
          {leaderboard.length > 0 ? (
            <table className="mt-table">
              <thead><tr><th>Model</th><th>Metric</th><th className="num">CV Score</th><th className="num">CV R²</th><th className="num">Folds</th></tr></thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr key={row.model}>
                    <td style={{ fontWeight: row.model === p.best_model ? 700 : 400 }}>{row.model}{row.model === p.best_model ? " (Best)" : ""}</td>
                    <td>{row.metric_name}</td>
                    <td className="num">{fmt(row.cv_score, 5)}</td>
                    <td className="num">{row.cv_r2 != null ? fmt(row.cv_r2, 4) : "—"}</td>
                    <td className="num">{row.cv_folds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="mt-table">
              <thead><tr><th>Metric</th><th className="num">CV Score</th>{p.cv_r2 != null && <th className="num">CV R²</th>}<th className="num">CV Folds</th>{p.oob_score != null && <th className="num">OOB Score</th>}</tr></thead>
              <tbody>
                <tr>
                  <td>{p.metric_name}</td>
                  <td className="num">{fmt(p.cv_score, 5)}</td>
                  {p.cv_r2 != null && <td className="num">{fmt(p.cv_r2, 4)}</td>}
                  <td className="num">{p.cv_folds}</td>
                  {p.oob_score != null && <td className="num">{fmt(p.oob_score, 4)}</td>}
                </tr>
              </tbody>
            </table>
          )}
          {ui.resultsDetail !== "simple" && featImp.length > 0 && (
            <table className="mt-table" style={{ marginTop: 8 }}>
              <thead><tr><th>Predictor</th><th className="num">Relative Importance (%)</th></tr></thead>
              <tbody>
                {featImp.map((fi) => (
                  <tr key={fi.predictor}><td>{fi.predictor}</td><td className="num">{fmt(fi.importance_pct, 2)}%</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      );
    }

    case "mv-cluster-obs": {
      const clusters = (p.clusters ?? []) as Array<{ cluster: number; n_obs: number; centroid: Record<string, number> }>;
      const varNames = clusters.length > 0 ? Object.keys(clusters[0].centroid) : [];
      return (
        <>
          <div className="mt-section-title">Cluster Observations ({p.linkage}, {p.metric}, N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr><th className="num">Cluster</th><th className="num">N Obs</th>{varNames.map((vn) => <th key={vn} className="num">{vn} Centroid</th>)}</tr>
            </thead>
            <tbody>
              {clusters.map((c) => (
                <tr key={c.cluster}>
                  <td className="num" style={{ fontWeight: 600 }}>{c.cluster}</td>
                  <td className="num">{c.n_obs}</td>
                  {varNames.map((vn) => <td key={vn} className="num">{fmt(c.centroid[vn], 4)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "mv-mca": {
      const axes = (p.axes ?? []) as Array<{ axis: number; eigenvalue: number; inertia_pct: number }>;
      const cats = (p.categories ?? []) as Array<{ category: string; mass: number; coords: number[] }>;
      return (
        <>
          <div className="mt-section-title">Multiple Correspondence Analysis (N = {p.n}, Total Inertia = {fmt(p.total_inertia, 4)})</div>
          <table className="mt-table">
            <thead><tr><th className="num">Axis</th><th className="num">Eigenvalue</th><th className="num">Inertia (%)</th></tr></thead>
            <tbody>
              {axes.map((a) => (
                <tr key={a.axis}><td className="num">{a.axis}</td><td className="num">{fmt(a.eigenvalue, 5)}</td><td className="num">{fmt(a.inertia_pct, 2)}%</td></tr>
              ))}
            </tbody>
          </table>
          <table className="mt-table" style={{ marginTop: 8 }}>
            <thead><tr><th>Category</th><th className="num">Mass</th>{axes.map((a) => <th key={a.axis} className="num">Dim {a.axis}</th>)}</tr></thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.category}>
                  <td>{c.category}</td>
                  <td className="num">{fmt(c.mass, 4)}</td>
                  {c.coords.map((v, i) => <td key={i} className="num">{fmt(v, 4)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    case "ts-differences":
      return (
        <>
          <div className="mt-section-title">Time Series Differences (Lag = {p.lag})</div>
          <table className="mt-table">
            <thead><tr><th className="num">Original N</th><th className="num">Diff N</th><th className="num">Mean</th><th className="num">StDev</th></tr></thead>
            <tbody><tr><td className="num">{p.n_original}</td><td className="num">{p.n_diff}</td><td className="num">{fmt(p.mean, 4)}</td><td className="num">{fmt(p.stdev, 4)}</td></tr></tbody>
          </table>
        </>
      );

    case "ts-lag":
      return (
        <>
          <div className="mt-section-title">Time Series Lag (k = {p.lag}, N = {p.n})</div>
          <div style={{ fontSize: 12, color: "#475569" }}>
            First values: {((p.values ?? []) as Array<number | null>).slice(0, 12).map((v) => (v == null ? "*" : fmt(v, 4))).join(", ")}
          </div>
        </>
      );

    case "ts-box-cox":
      return (
        <>
          <div className="mt-section-title">Box-Cox Transformation (N = {p.n})</div>
          <table className="mt-table">
            <thead><tr><th className="num">λ Used</th><th className="num">Transformed Mean</th><th className="num">Transformed StDev</th></tr></thead>
            <tbody><tr><td className="num" style={{ fontWeight: 700 }}>{fmt(p.lambda_used, 4)}</td><td className="num">{fmt(p.mean_transformed, 4)}</td><td className="num">{fmt(p.stdev_transformed, 4)}</td></tr></tbody>
          </table>
        </>
      );

    case "tables-descriptive": {
      const cells = (p.cells ?? []) as Array<{ row: string; col: string; count: number; total_pct: number; mean: number | null; stdev: number | null; median: number | null }>;
      return (
        <>
          <div className="mt-section-title">Table of Descriptive Statistics (N = {p.n})</div>
          <table className="mt-table">
            <thead>
              <tr>
                <th>Row</th><th>Col</th><th className="num">Count</th><th className="num">% Total</th>
                {p.assoc_name && <><th className="num">Mean ({p.assoc_name})</th><th className="num">StDev</th><th className="num">Median</th></>}
              </tr>
            </thead>
            <tbody>
              {cells.map((c, idx) => (
                <tr key={idx}>
                  <td>{c.row}</td><td>{c.col}</td><td className="num">{c.count}</td><td className="num">{fmt(c.total_pct, 2)}%</td>
                  {p.assoc_name && <><td className="num">{c.mean != null ? fmt(c.mean, 4) : "—"}</td><td className="num">{c.stdev != null ? fmt(c.stdev, 4) : "—"}</td><td className="num">{c.median != null ? fmt(c.median, 4) : "—"}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }

    default:
      return <pre style={{ fontSize: 11 }}>{JSON.stringify(p, null, 2)}</pre>;
  }
};
