import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Pin,
  Trash2,
} from "lucide-react";
import { OutputItem } from "../types/minitab";
import { computeInsightBanner, computeKpiTiles, getToolCategoryMeta } from "../utils/insights";
import {
  copyCardChartPng,
  downloadBackendFile,
  exportCardChartPng,
  extractStructuredItemForExport,
} from "../utils/exportReport";
import {
  BoxplotSvg,
  CapabilityHistogramMinitabSvg,
  ControlChartSvg,
  CusumChartSvg,
  DoeMainEffectsSvg,
  DoeParetoEffectsSvg,
  GageRRSixPanelSvg,
  GroupIntervalPlotSvg,
  HistogramChartSvg,
  IndividualValuePlotSvg,
  MultiParetoFacetSvg,
  NormalProbPlotSvg,
  ParetoSvg,
} from "./SvgCharts";
import { SecondaryPlotsPanel } from "./SecondaryPlotsPanel";
import { RegressionPredictModal } from "./RegressionPredictModal";
import { ExpandedOutputView } from "./ExpandedOutputViews";
import { ResidualPlotsPanel } from "./ResidualPlotsPanel";
import { GraphBuilderChart, GraphBuilderSpec } from "./GraphBuilderChart";
import { ChartAuthProvider, extractAuditMetadata, useValidationStatus } from "../utils/chartVerification";

/** Subgroup numbers as shown to the user: the row-block number for fixed-size subgroups, else 1..k. */
const subgroupPoints = (labels: string[]): number[] => {
  const nums = labels.map((l) => Number(l));
  return nums.every((v) => Number.isInteger(v) && v > 0) ? nums : labels.map((_, i) => i + 1);
};

function fmt(v: unknown, digits = 4): string {
  if (v === null || v === undefined) return "*";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "*";
    return Number(v.toFixed(digits)).toString();
  }
  return String(v);
}

function fmtFixed(v: unknown, digits = 2): string {
  if (v === null || v === undefined) return "*";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "*";
    return v.toFixed(digits);
  }
  return String(v);
}

function PCell({ p }: { p: number | null | undefined }) {
  if (p === null || p === undefined || !Number.isFinite(p)) return <td>*</td>;
  const sig = p < 0.05;
  return <td className={sig ? "p-significant" : undefined}>{p.toFixed(4)}</td>;
}

export const OutputCard = React.memo<{
  item: OutputItem;
  isPinned?: boolean;
  onTogglePin?: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdateNotes?: (id: string, notes: string) => void;
  onStatus?: (msg: string) => void;
  readOnly?: boolean;
}>(({ item, isPinned = false, onTogglePin, onDelete, onUpdateNotes, onStatus, readOnly = false }) => {
  const p = item.payload as Record<string, any>;
  const [showNotes, setShowNotes] = useState<boolean>(Boolean(item.notes));
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [chartSize, setChartSize] = useState<"sm" | "md" | "lg">("md");
  const [probViewMode, setProbViewMode] = useState<"percent" | "worm" | "zscore">("percent");
  const [showPngMenu, setShowPngMenu] = useState<boolean>(false);
  const [showPredictModal, setShowPredictModal] = useState<boolean>(false);
  const insight = useMemo(() => computeInsightBanner(item), [item]);
  const kpiTiles = useMemo(() => computeKpiTiles(item), [item]);
  const catMeta = useMemo(() => getToolCategoryMeta(item.toolId), [item.toolId]);
  const validationStatus = useValidationStatus();
  const auditMeta = useMemo(
    () => extractAuditMetadata(item.toolId, p, validationStatus.method_specs),
    [item.toolId, p, validationStatus.method_specs]
  );
  const chartAuthValue = useMemo(
    () => ({
      toolId: item.toolId,
      title: item.title,
      datasetHash: auditMeta.datasetHash,
      methodSpec: auditMeta.methodSpec,
      parametersSummary: auditMeta.parametersSummary,
    }),
    [item.toolId, item.title, auditMeta]
  );

  useEffect(() => {
    if (!showPngMenu) return;
    const close = () => setShowPngMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [showPngMenu]);

  const renderBody = () => {
    switch (item.toolId) {
      case "descriptive": {
        const rows = (p.rows ?? []) as Record<string, any>[];
        const ui = (p._uiOptions ?? {}) as Record<string, any>;
        const statDefs: { key: string; label: string; digits?: number }[] = [
          { key: "n", label: "N" },
          { key: "n_missing", label: "N*" },
          { key: "mean", label: "Mean" },
          { key: "se_mean", label: "SE Mean" },
          { key: "stdev", label: "StDev" },
          { key: "variance", label: "Variance" },
          { key: "coef_var", label: "CoefVar" },
          { key: "minimum", label: "Min" },
          { key: "q1", label: "Q1" },
          { key: "median", label: "Median" },
          { key: "q3", label: "Q3" },
          { key: "maximum", label: "Max" },
          { key: "iqr", label: "IQR" },
          { key: "total_sum", label: "Sum" },
          { key: "skewness", label: "Skewness", digits: 3 },
          { key: "kurtosis", label: "Kurtosis", digits: 3 },
        ];
        const chosenSet = new Set<string>(
          Array.isArray(ui.descStats) && ui.descStats.length > 0
            ? ui.descStats
            : ["n", "n_missing", "mean", "se_mean", "stdev", "minimum", "q1", "median", "q3", "maximum"]
        );
        const activeCols = statDefs.filter((d) => chosenSet.has(d.key));
        const plots = (p.plots ?? []) as Array<{
          variable: string;
          group: string | null;
          histogram: { bin_edges: number[]; counts: number[]; normal_curve_x: number[]; normal_curve_y: number[] };
          boxplot: { q1: number; median: number; q3: number; whisker_low: number; whisker_high: number; outliers: number[]; mean: number };
        }>;
        const showHist = Boolean(ui.graphHistogram || ui.graphHistNormal);
        const showInd = Boolean(ui.graphIndividual);
        const showBox = Boolean(ui.graphBoxplot);
        return (
          <>
            <div className="mt-section-title">Descriptive Statistics</div>
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Variable</th>
                  {rows.some((r) => r.group != null) && <th>Group</th>}
                  {activeCols.map((c) => (
                    <th key={c.key}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.variable}</td>
                    {rows.some((x) => x.group != null) && <td>{r.group ?? ""}</td>}
                    {activeCols.map((c) => (
                      <td key={c.key}>
                        {c.key === "n" || c.key === "n_missing"
                          ? r[c.key]
                          : fmt(r[c.key], c.digits ?? 4)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {(showHist || showBox || showInd) && plots.length > 0 && (
              <div className="sixpack-grid" style={{ marginTop: 12 }}>
                {showInd && (
                  <div className="panel-box" style={{ gridColumn: "1 / -1" }}>
                    <IndividualValuePlotSvg
                      title={`Individual Value Plot`}
                      groups={plots.map((pl) => ({
                        label: pl.group ? `${pl.variable} (${pl.group})` : pl.variable,
                        values: Array.isArray((pl as any).values) ? (pl as any).values : [],
                        mean: pl.boxplot?.mean,
                      }))}
                    />
                  </div>
                )}
                {(showHist || showBox) && plots.map((pl, idx) => {
                  const plotLabel = pl.group ? `${pl.variable} (${pl.group})` : pl.variable;
                  return (
                    <div key={idx} className="panel-box">
                      {showHist && pl.histogram && (
                        <HistogramChartSvg
                          title={`Histogram of ${plotLabel}`}
                          binEdges={pl.histogram.bin_edges}
                          counts={pl.histogram.counts}
                          curveX={ui.graphHistNormal ? pl.histogram.normal_curve_x : undefined}
                          curveY={ui.graphHistNormal ? pl.histogram.normal_curve_y : undefined}
                        />
                      )}
                      {showBox && pl.boxplot && (
                        <BoxplotSvg
                          title={`Boxplot of ${plotLabel}`}
                          q1={pl.boxplot.q1}
                          median={pl.boxplot.median}
                          q3={pl.boxplot.q3}
                          whiskerLow={pl.boxplot.whisker_low}
                          whiskerHigh={pl.boxplot.whisker_high}
                          outliers={pl.boxplot.outliers}
                          mean={pl.boxplot.mean}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        );
      }

      case "graphical-summary": {
        const renderGsPanel = (gp: Record<string, any>, idx?: number) => {
          const d = gp.descriptive;
          const ad = gp.anderson_darling;
          const ci = gp.ci;
          const h = gp.histogram;
          const bp = gp.boxplot;
          return (
            <div key={idx ?? 0} style={{ marginBottom: idx != null ? 18 : 0 }}>
              <div className="sixpack-grid" data-export-plate="true">
                <div className="panel-box">
                  <HistogramChartSvg
                    title={`Summary Report for ${gp.variable}`}
                    subtitle={`N = ${d.n}  •  Anderson-Darling P = ${fmt(ad.p_value, 3)}`}
                    summaryStats={{
                      heading: "Descriptive Stats",
                      rows: [
                        { label: "N / N*", value: `${d.n} / ${d.n_missing}` },
                        { label: "Mean", value: fmt(d.mean) },
                        { label: "StDev", value: fmt(d.stdev) },
                        { label: "Median", value: fmt(d.median) },
                        { label: "AD A²", value: fmt(ad.a2_adjusted, 3) },
                        { label: "P-Value", value: fmt(ad.p_value, 3), tone: ad.p_value >= 0.05 ? "good" : "warn" },
                      ],
                    }}
                    binEdges={h.bin_edges}
                    counts={h.counts}
                    curveX={h.normal_curve_x}
                    curveY={h.normal_curve_y}
                  />
                  <BoxplotSvg
                    title="Boxplot"
                    q1={bp.q1}
                    median={bp.median}
                    q3={bp.q3}
                    whiskerLow={bp.whisker_low}
                    whiskerHigh={bp.whisker_high}
                    outliers={bp.outliers}
                    mean={bp.mean}
                  />
                </div>
                <div className="panel-box">
                  <div className="mt-section-title">Anderson-Darling Normality Test</div>
                  <table className="mt-table" style={{ minWidth: "100%" }}>
                    <tbody>
                      <tr><td>A-Squared</td><td>{fmt(ad.a2_adjusted, 3)}</td></tr>
                      <tr><td>P-Value</td><PCell p={ad.p_value} /></tr>
                      <tr><td>Mean / StDev</td><td>{fmt(d.mean)} / {fmt(d.stdev)}</td></tr>
                      <tr><td>Skewness / Kurtosis</td><td>{fmt(d.skewness, 3)} / {fmt(d.kurtosis, 3)}</td></tr>
                      <tr><td>N / N*</td><td>{d.n} / {d.n_missing}</td></tr>
                      <tr><td>{Math.round(gp.confidence * 100)}% CI for Mean</td><td>({fmt(ci.mean[0])}, {fmt(ci.mean[1])})</td></tr>
                      <tr><td>{Math.round(gp.confidence * 100)}% CI for Median</td><td>({fmt(ci.median[0])}, {fmt(ci.median[1])})</td></tr>
                      <tr><td>{Math.round(gp.confidence * 100)}% CI for StDev</td><td>({fmt(ci.stdev[0])}, {fmt(ci.stdev[1])})</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        };
        if (p.is_multi && Array.isArray(p.panels)) {
          return (
            <div>
              <div className="subdialog-result-note">
                <strong>Graphical Summary by {p.by_name}:</strong> {p.panels.length} groups ({p.variable})
              </div>
              {p.panels.map((gp: Record<string, any>, idx: number) => renderGsPanel(gp, idx))}
            </div>
          );
        }
        return renderGsPanel(p);
      }

      case "histogram": {
        const h = p.histogram;
        const d = p.descriptive ?? {};
        const nObs = d.n ?? (h.counts as number[]).reduce((a: number, b: number) => a + b, 0);
        return (
          <div className="unified-report-plate" data-export-plate="true" style={{ maxWidth: 880, margin: "0 auto" }}>
            <HistogramChartSvg
              title={`Histogram of ${p.variable}`}
              subtitle={`N = ${nObs} observations`}
              summaryStats={{
                heading: "Histogram Stats",
                rows: [
                  { label: "Total N", value: String(nObs) },
                  { label: "Bins", value: String(h.counts.length) },
                  ...(typeof (d.mean ?? p.mean) === "number" ? [{ label: "Mean", value: fmt(d.mean ?? p.mean) }] : []),
                  ...(typeof (d.stdev ?? p.stdev) === "number" ? [{ label: "StDev", value: fmt(d.stdev ?? p.stdev) }] : []),
                ],
              }}
              binEdges={h.bin_edges}
              counts={h.counts}
              curveX={h.normal_curve_x}
              curveY={h.normal_curve_y}
            />
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Histogram Data Summary</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>N</th>
                    <th>N*</th>
                    <th>Mean</th>
                    <th>StDev</th>
                    <th>Min</th>
                    <th>Median</th>
                    <th>Max</th>
                    <th>Bins</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{p.variable}</td>
                    <td>{nObs}</td>
                    <td>{d.n_missing ?? 0}</td>
                    <td>{fmt(d.mean ?? p.mean)}</td>
                    <td>{fmt(d.stdev ?? p.stdev)}</td>
                    <td>{fmt(d.minimum ?? h.bin_edges?.[0])}</td>
                    <td>{fmt(d.median)}</td>
                    <td>{fmt(d.maximum ?? h.bin_edges?.[h.bin_edges.length - 1])}</td>
                    <td>{h.counts.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "boxplot": {
        const bp = p.boxplot;
        const d = p.descriptive ?? {};
        return (
          <div className="unified-report-plate" data-export-plate="true" style={{ maxWidth: 880, margin: "0 auto" }}>
            <BoxplotSvg
              title={`Boxplot of ${p.variable}`}
              subtitle="IQR Box • Mean Diamond • 1.5×IQR Whiskers"
              summaryStats={{
                heading: "Quartile Summary",
                rows: [
                  { label: "Q1", value: fmt(bp.q1) },
                  { label: "Median", value: fmt(bp.median) },
                  { label: "Q3", value: fmt(bp.q3) },
                  { label: "IQR", value: fmt(bp.q3 - bp.q1) },
                  ...(bp.mean !== undefined ? [{ label: "Mean", value: fmt(bp.mean) }] : []),
                  {
                    label: "Outliers",
                    value: String(bp.outliers.length),
                    tone: bp.outliers.length > 0 ? "warn" : "good",
                  },
                ],
              }}
              q1={bp.q1}
              median={bp.median}
              q3={bp.q3}
              whiskerLow={bp.whisker_low}
              whiskerHigh={bp.whisker_high}
              outliers={bp.outliers}
              mean={bp.mean}
            />
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Boxplot Five-Number &amp; Quartile Data</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>N</th>
                    <th>Mean</th>
                    <th>StDev</th>
                    <th>Whisker Low</th>
                    <th>Q1</th>
                    <th>Median</th>
                    <th>Q3</th>
                    <th>Whisker High</th>
                    <th>IQR</th>
                    <th>Outliers</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{p.variable}</td>
                    <td>{d.n ?? "*"}</td>
                    <td>{fmt(bp.mean ?? d.mean)}</td>
                    <td>{fmt(d.stdev)}</td>
                    <td>{fmt(bp.whisker_low)}</td>
                    <td>{fmt(bp.q1)}</td>
                    <td>{fmt(bp.median)}</td>
                    <td>{fmt(bp.q3)}</td>
                    <td>{fmt(bp.whisker_high)}</td>
                    <td>{fmt(bp.q3 - bp.q1)}</td>
                    <td>{bp.outliers.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "probability-plot": {
        const nt = p.normality_test;
        const testLabel =
          nt === "sw" && p.shapiro_wilk
            ? "Shapiro-Wilk"
            : nt === "rj"
              ? "Ryan-Joiner"
              : nt === "lilliefors" && p.lilliefors
                ? "Lilliefors (Corrected KS)"
                : nt === "dagostino" && p.dagostino_pearson
                  ? "D'Agostino-Pearson K²"
                  : nt === "ks"
                    ? "Kolmogorov-Smirnov"
                    : "Anderson-Darling";
        const statVal =
          nt === "sw" && p.shapiro_wilk
            ? p.shapiro_wilk.w
            : nt === "rj" && p.ryan_joiner
              ? p.ryan_joiner.r
              : nt === "lilliefors" && p.lilliefors
                ? p.lilliefors.ks
                : nt === "dagostino" && p.dagostino_pearson
                  ? p.dagostino_pearson.k2
                  : nt === "ks" && p.kolmogorov_smirnov
                    ? p.kolmogorov_smirnov.ks
                    : p.anderson_darling?.a2_adjusted;
        const testTag =
          nt === "sw" && p.shapiro_wilk
            ? `W=${fmt(p.shapiro_wilk.w, 4)}, P=${fmt(p.shapiro_wilk.p_value, 3)}`
            : nt === "rj" && p.ryan_joiner
              ? `RJ=${fmt(p.ryan_joiner.r, 4)}, P=${fmt(p.ryan_joiner.p_value, 3)}`
              : nt === "lilliefors" && p.lilliefors
                ? `Lilliefors D=${fmt(p.lilliefors.ks, 4)}, P=${fmt(p.lilliefors.p_value, 3)}`
                : nt === "dagostino" && p.dagostino_pearson
                  ? `K²=${fmt(p.dagostino_pearson.k2, 3)}, P=${fmt(p.dagostino_pearson.p_value, 3)}`
                  : nt === "ks" && p.kolmogorov_smirnov
                    ? `KS=${fmt(p.kolmogorov_smirnov.ks, 4)}, P=${fmt(p.kolmogorov_smirnov.p_value, 3)}`
                    : `AD=${fmt(p.anderson_darling.a2_adjusted, 3)}, P=${fmt(p.anderson_darling.p_value, 3)}`;
        const xsPts: number[] = Array.isArray(p.points?.x) ? p.points.x : [];
        const pValNorm =
          nt === "sw" && p.shapiro_wilk
            ? p.shapiro_wilk.p_value
            : nt === "rj" && p.ryan_joiner
              ? p.ryan_joiner.p_value
              : nt === "lilliefors" && p.lilliefors
                ? p.lilliefors.p_value
                : nt === "dagostino" && p.dagostino_pearson
                  ? p.dagostino_pearson.p_value
                  : nt === "ks" && p.kolmogorov_smirnov
                    ? p.kolmogorov_smirnov.p_value
                    : p.anderson_darling?.p_value;
        const subtle = p.subtle_diagnostics as Record<string, any> | undefined;
        const sensitivityFlags: string[] = Array.isArray(subtle?.sensitivity_flags)
          ? subtle.sensitivity_flags
          : [];
        const batteryRows: { test: string; stat: string; pVal: number | null | undefined; focus: string }[] = [
          {
            test: "Anderson-Darling (AD)",
            stat: fmt(p.anderson_darling?.a2_adjusted, 4),
            pVal: p.anderson_darling?.p_value,
            focus: "Tail sensitivity (Stephens 1986)",
          },
          ...(p.shapiro_wilk
            ? [
                {
                  test: "Shapiro-Wilk (W)",
                  stat: fmt(p.shapiro_wilk.w, 4),
                  pVal: p.shapiro_wilk.p_value,
                  focus: "Highest overall omnibus power",
                },
              ]
            : []),
          ...(p.ryan_joiner
            ? [
                {
                  test: "Ryan-Joiner (Rp)",
                  stat: fmt(p.ryan_joiner.r, 4),
                  pVal: p.ryan_joiner.p_value,
                  focus: `Blom correlation (CV₅%=${fmt(p.ryan_joiner.cv_05, 4)})`,
                },
              ]
            : []),
          ...(p.dagostino_pearson
            ? [
                {
                  test: "D'Agostino-Pearson (K²)",
                  stat: fmt(p.dagostino_pearson.k2, 3),
                  pVal: p.dagostino_pearson.p_value,
                  focus: `Skew Z=${fmt(p.dagostino_pearson.skewness_z, 2)} • Kurt Z=${fmt(p.dagostino_pearson.kurtosis_z, 2)}`,
                },
              ]
            : []),
          ...(p.lilliefors
            ? [
                {
                  test: "Lilliefors (Corrected KS)",
                  stat: fmt(p.lilliefors.ks, 4),
                  pVal: p.lilliefors.p_value,
                  focus: "EDF max deviation (estimated params)",
                },
              ]
            : []),
          ...(p.jarque_bera
            ? [
                {
                  test: "Jarque-Bera (JB)",
                  stat: fmt(p.jarque_bera.jb, 3),
                  pVal: p.jarque_bera.p_value,
                  focus: `g₁=${fmt(p.jarque_bera.skewness, 3)} • g₂=${fmt(p.jarque_bera.excess_kurtosis, 3)}`,
                },
              ]
            : []),
          ...(p.unimodality
            ? [
                {
                  test: "Hartigan's Dip Test (D)",
                  stat: fmt(p.unimodality.dip, 4),
                  pVal: p.unimodality.p_value,
                  focus: `Multimodality check (BC=${fmt(p.unimodality.bimodality_coeff, 3)})`,
                },
              ]
            : []),
        ];

        return (
          <div className="unified-report-plate" data-export-plate="true" style={{ maxWidth: 900, margin: "0 auto" }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                marginBottom: 8,
                padding: "4px 6px",
              }}
            >
              <div style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                {(
                  [
                    { id: "percent", label: "Probability Plot (Percent Scale)" },
                    { id: "worm", label: "Detrended Worm Plot (Minor Variations)" },
                    { id: "zscore", label: "Z-Score Q-Q" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`btn btn-xs ${probViewMode === tab.id ? "btn-primary" : ""}`}
                    onClick={() => setProbViewMode(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {subtle?.shape_classification && (
                <span
                  className={`badge ${subtle.consensus_normal ? "badge-good" : "badge-warn"}`}
                  style={{ fontSize: 11, fontWeight: 600 }}
                >
                  Shape: {subtle.shape_classification}
                </span>
              )}
            </div>

            <NormalProbPlotSvg
              title={`Probability Plot of ${p.variable}`}
              subtitle={`Normal — 95% CI  •  ${testTag}`}
              summaryStats={{
                heading: "Normality Stats",
                rows: [
                  { label: "Mean", value: typeof p.mean === "number" ? fmt(p.mean, 4) : "*" },
                  { label: "StDev", value: typeof p.stdev === "number" ? fmt(p.stdev, 4) : "*" },
                  { label: "N", value: String(xsPts.length) },
                  ...(p.anderson_darling
                    ? [{ label: "AD", value: fmt(p.anderson_darling.a2_adjusted, 3) }]
                    : []),
                  ...(pValNorm != null
                    ? [
                        {
                          label: "P-Value",
                          value: fmt(pValNorm, 3),
                          tone: (pValNorm >= 0.05 ? "good" : "warn") as "good" | "warn",
                        },
                      ]
                    : []),
                  ...(p.shapiro_wilk
                    ? [
                        {
                          label: "SW P",
                          value: fmt(p.shapiro_wilk.p_value, 3),
                          tone: (p.shapiro_wilk.p_value >= 0.05 ? "good" : "warn") as "good" | "warn",
                        },
                      ]
                    : []),
                  ...(subtle && typeof subtle.outside_ci_count === "number"
                    ? [
                        {
                          label: "Out 95% CI",
                          value: `${subtle.outside_ci_count} (${fmt(subtle.outside_ci_pct, 1)}%)`,
                          tone: (subtle.outside_ci_count === 0 ? "good" : "warn") as "good" | "warn",
                        },
                      ]
                    : []),
                ],
              }}
              pointsX={p.points.x}
              pointsZ={p.points.z}
              fitX={p.fit_line.x}
              fitZ={p.fit_line.z}
              bandZ={p.confidence_bands?.z}
              bandLowX={p.confidence_bands?.x_low}
              bandHighX={p.confidence_bands?.x_high}
              detrended={p.detrended}
              outsideCiIndices={subtle?.outside_ci_indices}
              viewMode={probViewMode}
              adText={testTag}
            />

            {sensitivityFlags.length > 0 && (
              <div
                style={{
                  marginTop: 8,
                  padding: "8px 12px",
                  borderRadius: 6,
                  border: "1px solid var(--mt-border)",
                  background: "var(--mt-panel-alt, rgba(245, 158, 11, 0.06))",
                  fontSize: 11.5,
                  lineHeight: 1.45,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 3 }}>Subtle Departure &amp; Sensitivity Signals</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {sensitivityFlags.map((flag, i) => (
                    <li key={i}>{flag}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Normality &amp; Distribution Parameters</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>N</th>
                    <th>Mean</th>
                    <th>StDev</th>
                    <th>Primary Test</th>
                    <th>Statistic</th>
                    <th>P-Value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{p.variable}</td>
                    <td>{xsPts.length}</td>
                    <td>{fmt(p.mean)}</td>
                    <td>{fmt(p.stdev)}</td>
                    <td>{testLabel}</td>
                    <td>{fmt(statVal, 4)}</td>
                    <PCell p={pValNorm} />
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="plate-bottom-table-wrap" style={{ marginTop: 8 }}>
              <div className="plate-bottom-table-hdr">Multi-Test Normality &amp; Minor-Variation Battery</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Diagnostic Test</th>
                    <th className="num">Statistic</th>
                    <th className="num">P-Value</th>
                    <th>Sensitivity &amp; Shape Focus</th>
                  </tr>
                </thead>
                <tbody>
                  {batteryRows.map((row) => (
                    <tr key={row.test}>
                      <td>{row.test}</td>
                      <td className="num">{row.stat}</td>
                      <PCell p={row.pVal} />
                      <td>{row.focus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "pareto-chart": {
        const varLabel =
          typeof p.variable === "string" && p.variable.trim()
            ? p.variable
            : item.title.replace(/^Pareto Chart:\s*/i, "").trim() || "Category";
        if (p.is_multi && Array.isArray(p.panels)) {
          if (p.by_layout === "combined_same_order") {
            return (
              <div style={{ maxWidth: 960, margin: "0 auto" }}>
                <MultiParetoFacetSvg
                  variableName={varLabel}
                  byName={String(p.by_name || "BY Group")}
                  panels={p.panels}
                  sharedCategories={Array.isArray(p.shared_categories) ? p.shared_categories : []}
                  sharedMaxCount={Number(p.shared_max_count || 1)}
                />
              </div>
            );
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 880, margin: "0 auto" }}>
              {p.panels.map((pnl: any) => (
                <div key={pnl.group}>
                  <div className="mt-section-title">
                    Pareto Chart of {varLabel} ({String(p.by_name || "Group")} = {pnl.group})
                  </div>
                  <ParetoSvg rows={pnl.rows} variableName={`${varLabel} (${pnl.group})`} />
                </div>
              ))}
            </div>
          );
        }
        return (
          <div style={{ maxWidth: 880, margin: "0 auto" }}>
            <ParetoSvg rows={p.rows} variableName={varLabel} />
          </div>
        );
      }

      case "one-sample-t":
      case "paired-t": {
        const d = p.descriptive;
        return (
          <>
            <div className="mt-section-title">Descriptive Statistics</div>
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Variable</th>
                  <th>N</th>
                  <th>Mean</th>
                  <th>StDev</th>
                  <th>SE Mean</th>
                  <th>{Math.round(p.confidence * 100)}% CI</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{p.variable}</td>
                  <td>{d.n}</td>
                  <td>{fmt(d.mean)}</td>
                  <td>{fmt(d.stdev)}</td>
                  <td>{fmt(d.se_mean)}</td>
                  <td>({fmt(d.ci_low)}, {fmt(d.ci_high)})</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-section-title">Test (H₀: μ = {p.hypothesized_mean})</div>
            <table className="mt-table">
              <thead>
                <tr><th>T-Value</th><th>DF</th><th>P-Value</th></tr>
              </thead>
              <tbody>
                <tr><td>{fmt(p.t_value, 3)}</td><td>{p.df}</td><PCell p={p.p_value} /></tr>
              </tbody>
            </table>
            <SecondaryPlotsPanel plotData={p.plot_data} uiOptions={p._uiOptions} titleLabel={String(p.variable ?? "Sample")} />
          </>
        );
      }

      case "two-sample-t": {
        return (
          <>
            <div className="mt-section-title">Descriptive Statistics</div>
            <table className="mt-table">
              <thead>
                <tr><th>Sample</th><th>N</th><th>Mean</th><th>StDev</th><th>SE Mean</th></tr>
              </thead>
              <tbody>
                {p.samples.map((s: any) => (
                  <tr key={s.label}>
                    <td>{s.label}</td><td>{s.n}</td><td>{fmt(s.mean)}</td><td>{fmt(s.stdev)}</td><td>{fmt(s.se_mean)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-section-title">
              Estimation & Test ({p.equal_variance_assumed ? "Equal Variances" : "Welch"})
            </div>
            <table className="mt-table">
              <thead>
                <tr><th>Difference</th><th>{Math.round(p.confidence * 100)}% CI</th><th>T-Value</th><th>DF</th><th>P-Value</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>{fmt(p.difference)}</td>
                  <td>({fmt(p.ci_low)}, {fmt(p.ci_high)})</td>
                  <td>{fmt(p.t_value, 3)}</td>
                  <td>{fmt(p.df, 1)}</td>
                  <PCell p={p.p_value} />
                </tr>
              </tbody>
            </table>
            <SecondaryPlotsPanel
              plotData={p.plot_data}
              uiOptions={p._uiOptions}
              titleLabel={(p.samples as any[])?.map((s) => s.label).join(" vs ") || "Samples"}
            />
          </>
        );
      }

      case "one-way-anova": {
        const compNames: Record<string, string> = {
          tukey: "Tukey Pairwise Comparisons",
          fisher: "Fisher Pairwise Comparisons (LSD)",
          dunnett: "Dunnett Multiple Comparisons with a Control",
          games_howell: "Games-Howell Pairwise Comparisons (Unequal Variances)",
          hsu: "Hsu Multiple Comparisons with the Best (MCB)",
        };
        const compsObj: Record<string, any[]> = p.comparisons ?? (p.tukey_pairwise?.length ? { tukey: p.tukey_pairwise } : {});
        return (
          <>
            {p.welch_anova ? (
              <>
                <div className="mt-section-title">Welch&apos;s ANOVA Test (Equal Variances Not Assumed)</div>
                <table className="mt-table">
                  <thead>
                    <tr><th>Source</th><th>DF Num</th><th>DF Den</th><th>F-Value</th><th>P-Value</th></tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{p.factor}</td>
                      <td>{p.welch_anova.df1}</td>
                      <td>{fmt(p.welch_anova.df2, 2)}</td>
                      <td>{fmt(p.welch_anova.f_value, 2)}</td>
                      <PCell p={p.welch_anova.p_value} />
                    </tr>
                  </tbody>
                </table>
              </>
            ) : (
              <>
                <div className="mt-section-title">Analysis of Variance</div>
                <table className="mt-table">
                  <thead>
                    <tr><th>Source</th><th>DF</th><th>Adj SS</th><th>Adj MS</th><th>F-Value</th><th>P-Value</th></tr>
                  </thead>
                  <tbody>
                    {p.anova_table.map((row: any) => (
                      <tr key={row.source}>
                        <td>{row.source}</td>
                        <td>{row.df}</td>
                        <td>{fmt(row.ss)}</td>
                        <td>{fmt(row.ms)}</td>
                        <td>{fmt(row.f_value, 2)}</td>
                        <PCell p={row.p_value} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <div className="mt-section-title">Model Summary</div>
            <table className="mt-table">
              <thead>
                <tr><th>S</th><th>R-sq</th><th>R-sq(adj)</th><th>R-sq(pred)</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>{fmt(p.model_summary.s)}</td>
                  <td>{fmt(p.model_summary.r_sq, 2)}%</td>
                  <td>{fmt(p.model_summary.r_sq_adj, 2)}%</td>
                  <td>{fmt(p.model_summary.r_sq_pred, 2)}%</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-section-title">
              Means ({p.assume_equal_var === false ? "Individual StDevs — Welch" : `Pooled StDev = ${fmt(p.model_summary.s)}`})
            </div>
            <table className="mt-table">
              <thead>
                <tr><th>Level</th><th>N</th><th>Mean</th><th>StDev</th><th>{Math.round((p.confidence ?? 0.95) * 100)}% CI</th></tr>
              </thead>
              <tbody>
                {p.means.map((m: any) => (
                  <tr key={m.level}>
                    <td>{m.level}</td><td>{m.n}</td><td>{fmt(m.mean)}</td><td>{fmt(m.stdev)}</td><td>({fmt(m.ci_low)}, {fmt(m.ci_high)})</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {Object.entries(compsObj).map(([cKey, rows]) => (
              <React.Fragment key={cKey}>
                <div className="mt-section-title">{compNames[cKey] ?? cKey}</div>
                <table className="mt-table">
                  <thead>
                    <tr><th>Difference of Levels</th><th>Difference</th><th>SE of Diff</th><th>95% CI</th><th>T-Value</th><th>Adjusted P-Value</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((pw: any) => (
                      <tr key={pw.comparison}>
                        <td>{pw.comparison}</td>
                        <td>{fmt(pw.diff)}</td>
                        <td>{fmt(pw.se_diff)}</td>
                        <td>({fmt(pw.ci_low)}, {fmt(pw.ci_high)})</td>
                        <td>{fmt(pw.t_value, 2)}</td>
                        <PCell p={pw.adjusted_p} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </React.Fragment>
            ))}
            {p._uiOptions?.graphInterval !== false && Array.isArray(p.means) && p.means.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <GroupIntervalPlotSvg
                  title={`Interval Plot of ${p.response} vs ${p.factor}`}
                  yLabel={String(p.response ?? "Mean")}
                  items={(p.means as any[]).map((m) => ({
                    label: String(m.level),
                    estimate: Number(m.mean),
                    ciLow: Number(m.ci_low),
                    ciHigh: Number(m.ci_high),
                  }))}
                />
              </div>
            )}
            <SecondaryPlotsPanel
              plotData={p.plot_data}
              uiOptions={p._uiOptions}
              titleLabel={`${p.response} by ${p.factor}`}
              yLabel={String(p.response ?? "Value")}
            />
            {p.diagnostics && (
              <ResidualPlotsPanel
                title={`Residual Plots for ${p.response}`}
                fitted={p.diagnostics.fitted}
                residuals={p.diagnostics.residuals}
                stdResiduals={p.diagnostics.std_residuals}
                mode={(p._uiOptions?.residualPlotMode as string) ?? "four_in_one"}
              />
            )}
          </>
        );
      }

      case "regression": {
        const ui = (p._uiOptions ?? {}) as Record<string, any>;
        const showRes = ui.showResidualPlots !== false;
        const confPct = Math.round((p.confidence ?? 0.95) * 100);
        return (
          <>
            {p.equation && (
              <div className="subdialog-result-note" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div><strong>Regression Equation:</strong> {p.equation}</div>
                {p._modelSpec && (
                  <button
                    type="button"
                    className="tool-btn compact"
                    onClick={() => setShowPredictModal(true)}
                  >
                    Predict Response...
                  </button>
                )}
              </div>
            )}
            {p.boxcox_info && (
              <div className="subdialog-result-note">
                Box-Cox Transformation Applied ({p.boxcox_info.mode}): λ = {fmt(p.boxcox_info.lambda, 4)}
              </div>
            )}
            {p.weighted && (
              <div className="subdialog-result-note">Weighted Least Squares (WLS) fit</div>
            )}
            <div className="mt-section-title">Model Summary</div>
            <table className="mt-table">
              <thead>
                <tr><th>S</th><th>R-sq</th><th>R-sq(adj)</th><th>R-sq(pred)</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>{fmt(p.model_summary.s)}</td>
                  <td>{fmt(p.model_summary.r_sq, 2)}%</td>
                  <td>{fmt(p.model_summary.r_sq_adj, 2)}%</td>
                  <td>{fmt(p.model_summary.r_sq_pred, 2)}%</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-section-title">Coefficients</div>
            <table className="mt-table">
              <thead>
                <tr><th>Term</th><th>Coef</th><th>SE Coef</th><th>{confPct}% CI</th><th>T-Value</th><th>P-Value</th><th>VIF</th></tr>
              </thead>
              <tbody>
                {p.coefficients.map((c: any) => (
                  <tr key={c.term}>
                    <td>{c.term}</td><td>{fmt(c.coef)}</td><td>{fmt(c.se_coef)}</td>
                    <td>{c.ci_low != null ? `(${fmt(c.ci_low)}, ${fmt(c.ci_high)})` : "*"}</td>
                    <td>{fmt(c.t_value, 2)}</td><PCell p={c.p_value} /><td>{fmt(c.vif, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-section-title">Analysis of Variance</div>
            <table className="mt-table">
              <thead>
                <tr><th>Source</th><th>DF</th><th>Adj SS</th><th>Adj MS</th><th>F-Value</th><th>P-Value</th></tr>
              </thead>
              <tbody>
                {p.anova_table.map((row: any) => (
                  <tr key={row.source}>
                    <td>{row.source}</td><td>{row.df}</td><td>{fmt(row.ss)}</td><td>{fmt(row.ms)}</td><td>{fmt(row.f_value, 2)}</td><PCell p={row.p_value} />
                  </tr>
                ))}
              </tbody>
            </table>
            {Array.isArray(p.stepwise_history) && p.stepwise_history.length > 0 && (
              <>
                <div className="mt-section-title">Stepwise Term Selection ({p.stepwise_method})</div>
                <table className="mt-table">
                  <thead><tr><th>Step</th><th>Action</th><th>Term</th><th>P-Value</th></tr></thead>
                  <tbody>
                    {p.stepwise_history.map((s: any, idx: number) => (
                      <tr key={idx}>
                        <td>{s.step}</td><td>{s.action}</td><td>{s.term}</td><PCell p={s.p_value} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {showRes && p.diagnostics && (
              <ResidualPlotsPanel
                title={`Residual Plots for ${p.response}`}
                fitted={p.diagnostics.fitted}
                residuals={p.diagnostics.residuals}
                stdResiduals={p.diagnostics.std_residuals}
                mode={(ui.residualPlotMode as string) ?? "four_in_one"}
                residualType={(ui.residualType as string) ?? "regular"}
              />
            )}
          </>
        );
      }

      case "imr-chart": {
        return (
          <div className="unified-report-plate" data-export-plate="true">
            {p.boxcox_info && (
              <div className="subdialog-result-note">
                Box-Cox Transformation Applied ({p.boxcox_info.mode}): λ = {fmt(p.boxcox_info.lambda, 4)}
              </div>
            )}
            <div className="panel-box">
              <ControlChartSvg
                title={`I Chart of ${p.variable}`}
                yLabel="Individual Value"
                points={p.individuals.points}
                values={p.individuals.values}
                cl={p.individuals.cl}
                ucl={p.individuals.ucl}
                lcl={p.individuals.lcl}
                violations={p.individuals.violations}
                sigmaWithin={p.sigma_within}
              />
              <ControlChartSvg
                title={`MR Chart of ${p.variable}`}
                yLabel="Moving Range"
                points={p.moving_range.points}
                values={p.moving_range.values}
                cl={p.moving_range.cl}
                ucl={p.moving_range.ucl}
                lcl={p.moving_range.lcl}
                violations={p.moving_range.violations}
                sigmaWithin={p.sigma_within}
              />
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Control Chart Limits &amp; Process Summary</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Chart</th>
                    <th>Points</th>
                    <th>LCL</th>
                    <th>Center Line</th>
                    <th>UCL</th>
                    <th>Within σ</th>
                    <th>Violations</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Individuals (I)</td>
                    <td>{p.individuals.points?.length ?? 0}</td>
                    <td>{fmt(p.individuals.lcl)}</td>
                    <td>{fmt(p.individuals.cl)}</td>
                    <td>{fmt(p.individuals.ucl)}</td>
                    <td>{fmt(p.sigma_within)}</td>
                    <td>{(p.individuals.violations ?? []).length}</td>
                  </tr>
                  <tr>
                    <td>Moving Range (MR)</td>
                    <td>{p.moving_range.points?.length ?? 0}</td>
                    <td>{fmt(p.moving_range.lcl)}</td>
                    <td>{fmt(p.moving_range.cl)}</td>
                    <td>{fmt(p.moving_range.ucl)}</td>
                    <td>{fmt(p.sigma_within)}</td>
                    <td>{(p.moving_range.violations ?? []).length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {Array.isArray(p.stages) && p.stages.length > 0 && (
              <div className="plate-bottom-table-wrap">
                <div className="plate-bottom-table-hdr">Stage Summary</div>
                <table className="mt-table plate-bottom-table">
                  <thead><tr><th>Stage</th><th>Points</th><th>CL (Mean)</th><th>Within σ</th><th>UCL</th><th>LCL</th></tr></thead>
                  <tbody>
                    {p.stages.map((st: any, idx: number) => (
                      <tr key={idx}>
                        <td>{st.stage}</td><td>{st.start_point}–{st.end_point}</td><td>{fmt(st.cl)}</td><td>{fmt(st.sigma_within)}</td><td>{fmt(st.ucl)}</td><td>{fmt(st.lcl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }

      case "xbar-r-chart":
      case "xbar-s-chart": {
        const pts = subgroupPoints(p.labels);
        return (
          <div className="unified-report-plate" data-export-plate="true">
            {p.boxcox_info && (
              <div className="subdialog-result-note">
                Box-Cox Transformation Applied ({p.boxcox_info.mode}): λ = {fmt(p.boxcox_info.lambda, 4)}
              </div>
            )}
            <div className="panel-box">
              <ControlChartSvg
                title={`${p.chart_type} Chart of ${p.variable} (Xbar)`}
                yLabel="Sample Mean"
                points={pts}
                values={p.xbar.values}
                cl={p.xbar.cl}
                ucl={p.xbar.ucl}
                lcl={p.xbar.lcl}
                violations={p.xbar.violations}
                sigmaWithin={p.sigma_within}
              />
              <ControlChartSvg
                title={`${p.chart_type} Chart of ${p.variable} (${p.dispersion.name})`}
                yLabel={p.dispersion.name}
                points={pts}
                values={p.dispersion.values}
                cl={p.dispersion.cl}
                ucl={p.dispersion.ucl}
                lcl={p.dispersion.lcl}
                violations={p.dispersion.violations}
                sigmaWithin={p.sigma_within}
              />
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Subgroup Control Limits &amp; Parameters</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Chart</th>
                    <th>Subgroups</th>
                    <th>LCL</th>
                    <th>Center Line</th>
                    <th>UCL</th>
                    <th>Within σ</th>
                    <th>Violations</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Xbar</td>
                    <td>{pts.length}</td>
                    <td>{fmt(p.xbar.lcl)}</td>
                    <td>{fmt(p.xbar.cl)}</td>
                    <td>{fmt(p.xbar.ucl)}</td>
                    <td>{fmt(p.sigma_within)}</td>
                    <td>{(p.xbar.violations ?? []).length}</td>
                  </tr>
                  <tr>
                    <td>{p.dispersion.name}</td>
                    <td>{pts.length}</td>
                    <td>{fmt(p.dispersion.lcl)}</td>
                    <td>{fmt(p.dispersion.cl)}</td>
                    <td>{fmt(p.dispersion.ucl)}</td>
                    <td>{fmt(p.sigma_within)}</td>
                    <td>{(p.dispersion.violations ?? []).length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "capability-normal": {
        const pw = p.potential_within;
        const ov = p.overall;
        const obs = p.performance.observed;
        const expO = p.performance.expected_overall;
        const expW = p.performance.expected_within;
        return (
          <div className="cap-report-card" data-export-plate="true">
            <div className="cap-report-title">
              Process Capability Report for {p.variable}
              {p.transform_info && (
                <span style={{ fontSize: 11.5, fontWeight: 500, marginLeft: 8, opacity: 0.85 }}>
                  ({p.transform_info.method}{p.transform_info.lambda != null ? ` λ=${fmt(p.transform_info.lambda, 3)}` : ` ${p.transform_info.family}`})
                </span>
              )}
            </div>
            <div className="cap-report-body">
              <div className="cap-side-block">
                <div className="cap-block-heading">Process Data</div>
                <table className="cap-kv-table">
                  <tbody>
                    <tr><td>LSL</td><td>{p.lsl != null ? fmt(p.lsl, 4) : "*"}</td></tr>
                    <tr><td>Target</td><td>{p.target != null ? fmt(p.target, 4) : "*"}</td></tr>
                    <tr><td>USL</td><td>{p.usl != null ? fmt(p.usl, 4) : "*"}</td></tr>
                    <tr><td>Sample Mean</td><td>{fmtFixed(p.mean, 3)}</td></tr>
                    <tr><td>Sample N</td><td>{p.n}</td></tr>
                    <tr><td>StDev(Overall)</td><td>{fmtFixed(p.sigma_overall, 6)}</td></tr>
                    <tr><td>StDev(Within)</td><td>{fmtFixed(p.sigma_within, 6)}</td></tr>
                  </tbody>
                </table>
              </div>

              <div className="cap-center-chart">
                <CapabilityHistogramMinitabSvg
                  title={`Process Capability of ${p.variable}`}
                  exportSubtitle={`N = ${p.n}  •  LSL = ${p.lsl != null ? fmt(p.lsl, 4) : "*"}  •  Target = ${p.target != null ? fmt(p.target, 4) : "*"}  •  USL = ${p.usl != null ? fmt(p.usl, 4) : "*"}`}
                  binEdges={p.histogram.bin_edges}
                  counts={p.histogram.counts}
                  xGrid={p.histogram.x_grid}
                  overallCurveY={p.histogram.overall_curve_y}
                  withinCurveY={p.histogram.within_curve_y}
                  lsl={p.lsl}
                  usl={p.usl}
                  target={p.target}
                />
              </div>

              <div className="cap-side-block">
                <div className="cap-legend">
                  <div><span className="cap-leg-overall" /> Overall</div>
                  <div><span className="cap-leg-within" /> Within</div>
                </div>
                <div className="cap-block-heading">Overall Capability</div>
                <table className="cap-kv-table">
                  <tbody>
                    <tr><td>Pp</td><td>{fmtFixed(ov.pp, 2)}</td></tr>
                    <tr><td>PPL</td><td>{fmtFixed(ov.ppl, 2)}</td></tr>
                    <tr><td>PPU</td><td>{fmtFixed(ov.ppu, 2)}</td></tr>
                    <tr><td>Ppk</td><td>{fmtFixed(ov.ppk, 2)}</td></tr>
                    <tr><td>Cpm</td><td>{fmtFixed(ov.cpm, 2)}</td></tr>
                  </tbody>
                </table>
                <div className="cap-block-heading" style={{ marginTop: 10 }}>
                  Potential (Within) Capability
                </div>
                <table className="cap-kv-table">
                  <tbody>
                    <tr><td>Cp</td><td>{fmtFixed(pw.cp, 2)}</td></tr>
                    <tr><td>CPL</td><td>{fmtFixed(pw.cpl, 2)}</td></tr>
                    <tr><td>CPU</td><td>{fmtFixed(pw.cpu, 2)}</td></tr>
                    <tr><td>Cpk</td><td>{fmtFixed(pw.cpk, 2)}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="cap-perf-wrap">
              <div className="cap-block-heading" style={{ textAlign: "center", marginBottom: 4 }}>
                Performance
              </div>
              <table className="cap-perf-table">
                <thead>
                  <tr>
                    <th />
                    <th>Observed</th>
                    <th>Expected Overall</th>
                    <th>Expected Within</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>PPM &lt; LSL</td>
                    <td>{fmtFixed(obs.ppm_lt_lsl, 2)}</td>
                    <td>{fmtFixed(expO.ppm_lt_lsl, 2)}</td>
                    <td>{fmtFixed(expW.ppm_lt_lsl, 2)}</td>
                  </tr>
                  <tr>
                    <td>PPM &gt; USL</td>
                    <td>{fmtFixed(obs.ppm_gt_usl, 2)}</td>
                    <td>{fmtFixed(expO.ppm_gt_usl, 2)}</td>
                    <td>{fmtFixed(expW.ppm_gt_usl, 2)}</td>
                  </tr>
                  <tr>
                    <td>PPM Total</td>
                    <td>{fmtFixed(obs.ppm_total, 2)}</td>
                    <td>{fmtFixed(expO.ppm_total, 2)}</td>
                    <td>{fmtFixed(expW.ppm_total, 2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="cap-footnote">
              The actual process spread is represented by 6 sigma.
            </div>
          </div>
        );
      }

      case "capability-sixpack": {
        const cap = p.capability;
        const spc = cap.spc;
        const prob = p.normal_probability;
        const l25 = p.last_25;
        const isIMR = spc.chart_type === "I-MR";
        return (
          <>
            <div className="sixpack-grid" data-export-plate="true">
              <div className="panel-box">
                <ControlChartSvg
                  title={isIMR ? "I Chart" : "Xbar Chart"}
                  yLabel={isIMR ? "Individual" : "Mean"}
                  points={isIMR ? spc.individuals.points : subgroupPoints(spc.labels)}
                  values={isIMR ? spc.individuals.values : spc.xbar.values}
                  cl={isIMR ? spc.individuals.cl : spc.xbar.cl}
                  ucl={isIMR ? spc.individuals.ucl : spc.xbar.ucl}
                  lcl={isIMR ? spc.individuals.lcl : spc.xbar.lcl}
                  violations={isIMR ? spc.individuals.violations : spc.xbar.violations}
                  width={460}
                  height={190}
                />
              </div>
              <div className="panel-box">
                <HistogramChartSvg
                  title="Capability Histogram"
                  subtitle={`Cp=${fmt(cap.potential_within.cp, 2)} • Cpk=${fmt(cap.potential_within.cpk, 2)} • Ppk=${fmt(cap.overall.ppk, 2)}`}
                  binEdges={cap.histogram.bin_edges}
                  counts={cap.histogram.counts}
                  curveX={cap.histogram.x_grid}
                  curveY={cap.histogram.within_curve_y}
                  secondCurveY={cap.histogram.overall_curve_y}
                  lsl={cap.lsl}
                  usl={cap.usl}
                  target={cap.target}
                  width={460}
                  height={190}
                />
              </div>
              <div className="panel-box">
                <ControlChartSvg
                  title={isIMR ? "Moving Range Chart" : `${spc.dispersion.name} Chart`}
                  yLabel={isIMR ? "MR" : spc.dispersion.name}
                  points={isIMR ? spc.moving_range.points : subgroupPoints(spc.labels)}
                  values={isIMR ? spc.moving_range.values : spc.dispersion.values}
                  cl={isIMR ? spc.moving_range.cl : spc.dispersion.cl}
                  ucl={isIMR ? spc.moving_range.ucl : spc.dispersion.ucl}
                  lcl={isIMR ? spc.moving_range.lcl : spc.dispersion.lcl}
                  violations={isIMR ? spc.moving_range.violations : spc.dispersion.violations}
                  width={460}
                  height={190}
                />
              </div>
              <div className="panel-box">
                <NormalProbPlotSvg
                  title="Normal Prob Plot"
                  pointsX={prob.points.x}
                  pointsZ={prob.points.z}
                  fitX={prob.fit_line.x}
                  fitZ={prob.fit_line.z}
                  bandZ={prob.confidence_bands?.z}
                  bandLowX={prob.confidence_bands?.x_low}
                  bandHighX={prob.confidence_bands?.x_high}
                  outsideCiIndices={prob.subtle_diagnostics?.outside_ci_indices}
                  adText={`AD=${fmt(prob.anderson_darling.a2_adjusted, 3)}, P=${fmt(prob.anderson_darling.p_value, 3)}`}
                  compact
                  width={460}
                  height={210}
                />
              </div>
              <div className="panel-box">
                <ControlChartSvg
                  title={`Last 25 ${l25.mode === "observations" ? "Observations" : "Subgroups"}`}
                  yLabel="Value"
                  points={l25.indices}
                  values={l25.values}
                  cl={l25.mean}
                  ucl={l25.mean}
                  lcl={l25.mean}
                  violations={[]}
                  width={460}
                  height={180}
                />
              </div>
              <div className="panel-box">
                <div className="panel-title">Capability Plot & Summary</div>
                <table className="mt-table" style={{ minWidth: "100%" }}>
                  <thead>
                    <tr><th>Within</th><th>Val</th><th>Overall</th><th>Val</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>StDev</td><td>{fmt(cap.sigma_within)}</td><td>StDev</td><td>{fmt(cap.sigma_overall)}</td></tr>
                    <tr><td>Cp</td><td>{fmt(cap.potential_within.cp, 2)}</td><td>Pp</td><td>{fmt(cap.overall.pp, 2)}</td></tr>
                    <tr><td>Cpk</td><td>{fmt(cap.potential_within.cpk, 2)}</td><td>Ppk</td><td>{fmt(cap.overall.ppk, 2)}</td></tr>
                    <tr><td>PPM (Within)</td><td>{fmt(cap.performance.expected_within.ppm_total, 1)}</td><td>PPM (Obs)</td><td>{fmt(cap.performance.observed.ppm_total, 1)}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
      }

      case "gage-rr": {
        return (
          <div className="unified-report-plate" data-export-plate="true">
            <GageRRSixPanelSvg components={p.components} charts={p.charts} ndc={p.ndc} />
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Two-Way ANOVA Table With Interaction</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr><th>Source</th><th>DF</th><th>SS</th><th>MS</th><th>F</th><th>P</th></tr>
                </thead>
                <tbody>
                  {p.anova_with_interaction.map((row: any) => (
                    <tr key={row.source}>
                      <td>{row.source}</td><td>{row.df}</td><td>{fmt(row.ss)}</td><td>{fmt(row.ms)}</td><td>{fmt(row.f_value, 3)}</td><PCell p={row.p_value} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {p.anova_without_interaction && (
              <div className="plate-bottom-table-wrap">
                <div className="plate-bottom-table-hdr">Two-Way ANOVA Without Interaction (Pooled α = {p.alpha_remove_interaction})</div>
                <table className="mt-table plate-bottom-table">
                  <thead>
                    <tr><th>Source</th><th>DF</th><th>SS</th><th>MS</th><th>F</th><th>P</th></tr>
                  </thead>
                  <tbody>
                    {p.anova_without_interaction.map((row: any) => (
                      <tr key={row.source}>
                        <td>{row.source}</td><td>{row.df}</td><td>{fmt(row.ss)}</td><td>{fmt(row.ms)}</td><td>{fmt(row.f_value, 3)}</td><PCell p={row.p_value} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Gage R&amp;R Variance Components &amp; Evaluation (ndc = {p.ndc ?? "*"})</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>VarComp</th>
                    <th>%Contribution</th>
                    <th>StdDev (SD)</th>
                    <th>Study Var ({p.study_var_multiplier}*SD)</th>
                    <th>%Study Var</th>
                    {p.tolerance != null && <th>%Tolerance</th>}
                  </tr>
                </thead>
                <tbody>
                  {p.components.map((c: any) => (
                    <tr key={c.source}>
                      <td>{c.source}</td>
                      <td>{fmt(c.var_comp, 5)}</td>
                      <td>{fmt(c.pct_contribution, 2)}</td>
                      <td>{fmt(c.stdev, 5)}</td>
                      <td>{fmt(c.study_var, 5)}</td>
                      <td>{fmt(c.pct_study_var, 2)}</td>
                      {p.tolerance != null && <td>{fmt(c.pct_tolerance, 2)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "p-chart":
      case "np-chart":
      case "c-chart":
      case "u-chart":
      case "ewma-chart": {
        const lclDisp = Array.isArray(p.lcl) ? `${fmt(Math.min(...p.lcl))}..${fmt(Math.max(...p.lcl))}` : fmt(p.lcl);
        const uclDisp = Array.isArray(p.ucl) ? `${fmt(Math.min(...p.ucl))}..${fmt(Math.max(...p.ucl))}` : fmt(p.ucl);
        return (
          <div className="unified-report-plate" data-export-plate="true">
            <div className="panel-box">
              <ControlChartSvg
                title={`${p.chart_type} Chart of ${p.variable}`}
                yLabel={p.chart_type === "P" ? "Proportion" : p.chart_type === "U" ? "Count / Unit" : p.chart_type === "EWMA" ? "EWMA" : "Count"}
                points={p.points}
                values={p.values}
                cl={p.cl}
                ucl={p.ucl}
                lcl={p.lcl}
                violations={p.violations}
              />
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">{p.chart_type} Chart Summary</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>Points</th>
                    <th>LCL</th>
                    <th>Center Line</th>
                    <th>UCL</th>
                    <th>Violations</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{p.variable}</td>
                    <td>{p.points?.length ?? 0}</td>
                    <td>{lclDisp}</td>
                    <td>{fmt(p.cl)}</td>
                    <td>{uclDisp}</td>
                    <td>{(p.violations ?? []).length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "cusum-chart": {
        return (
          <div className="unified-report-plate" data-export-plate="true">
            <div className="panel-box">
              <CusumChartSvg
                title={`CUSUM Chart of ${p.variable} (Target=${fmt(p.target, 3)}, k=${p.k_sigma}σ, h=${p.h_sigma}σ)`}
                points={p.points}
                cPlus={p.c_plus}
                cMinusNeg={p.c_minus_neg}
                ucl={p.ucl}
                lcl={p.lcl}
                violations={p.violations}
              />
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">CUSUM Parameters &amp; Signals</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>Points</th>
                    <th>Target</th>
                    <th>k (σ)</th>
                    <th>h (σ)</th>
                    <th>LCL (-h)</th>
                    <th>UCL (+h)</th>
                    <th>Signals</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{p.variable}</td>
                    <td>{p.points?.length ?? 0}</td>
                    <td>{fmt(p.target, 3)}</td>
                    <td>{fmt(p.k_sigma, 2)}</td>
                    <td>{fmt(p.h_sigma, 2)}</td>
                    <td>{fmt(p.lcl)}</td>
                    <td>{fmt(p.ucl)}</td>
                    <td>{(p.violations ?? []).length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case "identify-dist": {
        return (
          <>
            <div className="mt-section-title">
              Individual Distribution Identification (Best: {p.best_distribution ?? "None"})
              {p.boxcox_optimal_lambda != null && ` • Box-Cox Optimal λ = ${fmt(p.boxcox_optimal_lambda, 3)}`}
            </div>
            <table className="mt-table">
              <thead>
                <tr><th>Distribution</th><th>AD</th><th>KS Stat</th><th>KS P-Value</th><th>AIC</th><th>Parameters</th></tr>
              </thead>
              <tbody>
                {p.results.map((r: any) => (
                  <tr key={r.distribution}>
                    <td>{r.distribution}</td>
                    <td>{fmt(r.ad, 3)}</td>
                    <td>{fmt(r.ks, 4)}</td>
                    <PCell p={r.ks_p_value} />
                    <td>{fmt(r.aic, 2)}</td>
                    <td style={{ textAlign: "left" }}>
                      {r.eligible
                        ? Object.entries(r.params).map(([k, v]) => `${k}=${fmt(v, 3)}`).join(", ")
                        : r.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }

      case "capability-nonnormal": {
        return (
          <div className="cap-report-card" data-export-plate="true">
            <div style={{ maxWidth: 820, margin: "0 auto" }}>
              <HistogramChartSvg
                title={`Nonnormal Capability (${p.distribution}): ${p.variable}`}
                binEdges={p.histogram.bin_edges}
                counts={p.histogram.counts}
                curveX={p.histogram.x_grid}
                curveY={p.histogram.curve_y}
                lsl={p.lsl}
                usl={p.usl}
                target={p.target}
                summaryStats={{
                  heading: "Capability Fit",
                  rows: [
                    { label: "Distribution", value: String(p.distribution) },
                    { label: "Ppk", value: fmt(p.overall?.ppk, 2) },
                    { label: "Pp", value: fmt(p.overall?.pp, 2) },
                    { label: "AD", value: fmt(p.ad, 3) },
                    { label: "PPM Total", value: fmt(p.performance?.expected_overall?.ppm_total, 1) },
                  ],
                }}
              />
            </div>
            <table className="mt-table" style={{ marginTop: 10 }}>
              <thead>
                <tr><th>Overall Index</th><th>Value</th><th>Performance</th><th>Observed PPM</th><th>Expected PPM</th></tr>
              </thead>
              <tbody>
                <tr><td>Pp</td><td>{fmt(p.overall.pp, 2)}</td><td>PPM &lt; LSL</td><td>{fmt(p.performance.observed.ppm_lt_lsl, 1)}</td><td>{fmt(p.performance.expected_overall.ppm_lt_lsl, 1)}</td></tr>
                <tr><td>PPL</td><td>{fmt(p.overall.ppl, 2)}</td><td>PPM &gt; USL</td><td>{fmt(p.performance.observed.ppm_gt_usl, 1)}</td><td>{fmt(p.performance.expected_overall.ppm_gt_usl, 1)}</td></tr>
                <tr><td>PPU</td><td>{fmt(p.overall.ppu, 2)}</td><td>PPM Total</td><td>{fmt(p.performance.observed.ppm_total, 1)}</td><td>{fmt(p.performance.expected_overall.ppm_total, 1)}</td></tr>
                <tr><td>Ppk</td><td>{fmt(p.overall.ppk, 2)}</td><td>AD Stat</td><td colSpan={2}>{fmt(p.ad, 3)}</td></tr>
              </tbody>
            </table>
          </div>
        );
      }

      case "mann-whitney": {
        return (
          <>
            <table className="mt-table">
              <thead><tr><th>Sample</th><th>N</th><th>Median</th></tr></thead>
              <tbody>
                {p.samples.map((s: any) => (
                  <tr key={s.label}><td>{s.label}</td><td>{s.n}</td><td>{fmt(s.median)}</td></tr>
                ))}
              </tbody>
            </table>
            <table className="mt-table">
              <thead><tr><th>Point Estimate (η₁ - η₂)</th><th>{Math.round(p.confidence * 100)}% CI</th><th>W</th><th>P-Value</th></tr></thead>
              <tbody>
                <tr><td>{fmt(p.hodges_lehmann_diff)}</td><td>({fmt(p.ci_low)}, {fmt(p.ci_high)})</td><td>{fmt(p.w_statistic, 1)}</td><PCell p={p.p_value} /></tr>
              </tbody>
            </table>
            <SecondaryPlotsPanel
              plotData={p.plot_data}
              uiOptions={p._uiOptions}
              titleLabel={(p.samples as any[])?.map((s) => s.label).join(" vs ") || "Samples"}
            />
          </>
        );
      }

      case "kruskal-wallis": {
        const pairwise = (p.pairwise ?? []) as Array<{
          comparison: string;
          diff_mean_rank: number;
          z_value: number;
          p_raw: number;
          p_adjusted: number;
        }>;
        return (
          <>
            <table className="mt-table">
              <thead><tr><th>{p.factor}</th><th>N</th><th>Median</th><th>Mean Rank</th><th>Z-Value</th></tr></thead>
              <tbody>
                {p.groups.map((g: any) => (
                  <tr key={g.level}><td>{g.level}</td><td>{g.n}</td><td>{fmt(g.median)}</td><td>{fmt(g.ave_rank, 1)}</td><td>{fmt(g.z_value, 2)}</td></tr>
                ))}
              </tbody>
            </table>
            <table className="mt-table">
              <thead><tr><th>DF</th><th>H (Unadjusted)</th><th>H (Adjusted for Ties)</th>{p.n_ties != null && <th>Ties</th>}<th>P-Value</th></tr></thead>
              <tbody>
                <tr><td>{p.df}</td><td>{fmt(p.h_unadjusted, 2)}</td><td>{fmt(p.h_adjusted_ties, 2)}</td>{p.n_ties != null && <td>{p.n_ties}</td>}<PCell p={p.p_value} /></tr>
              </tbody>
            </table>
            {pairwise.length > 0 && (
              <>
                <div className="mt-section-title" style={{ marginTop: 10 }}>
                  Dunn&apos;s Pairwise Comparisons (Bonferroni, &alpha; = {p.alpha ?? 0.05})
                </div>
                <table className="mt-table">
                  <thead>
                    <tr>
                      <th>Comparison</th>
                      <th>Mean Rank Diff</th>
                      <th>Z-Value</th>
                      <th>Raw P-Value</th>
                      <th>Adj. P-Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pairwise.map((pw, idx) => (
                      <tr key={idx}>
                        <td>{pw.comparison}</td>
                        <td>{fmt(pw.diff_mean_rank, 2)}</td>
                        <td>{fmt(pw.z_value, 2)}</td>
                        <PCell p={pw.p_raw} />
                        <PCell p={pw.p_adjusted} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        );
      }

      case "wilcoxon": {
        return (
          <>
            <table className="mt-table">
              <thead><tr><th>Variable</th><th>N</th><th>N for Test</th><th>Wilcoxon Stat</th><th>P-Value</th><th>Estimated Median</th><th>{Math.round(p.confidence * 100)}% CI</th></tr></thead>
              <tbody>
                <tr><td>{p.variable}</td><td>{p.n}</td><td>{p.n_for_test}</td><td>{fmt(p.w_statistic, 1)}</td><PCell p={p.p_value} /><td>{fmt(p.estimated_median)}</td><td>({fmt(p.ci_low)}, {fmt(p.ci_high)})</td></tr>
              </tbody>
            </table>
            <SecondaryPlotsPanel plotData={p.plot_data} uiOptions={p._uiOptions} titleLabel={String(p.variable ?? "Sample")} />
          </>
        );
      }

      case "chi-square": {
        return (
          <>
            <div className="mt-section-title">Tabulated Statistics: {p.rows_label} vs {p.cols_label} (Observed / Expected)</div>
            <table className="mt-table">
              <thead>
                <tr><th>{p.rows_label} \ {p.cols_label}</th>{p.col_levels.map((c: string) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {p.row_levels.map((r: string, i: number) => (
                  <tr key={r}>
                    <td>{r}</td>
                    {p.col_levels.map((_: string, j: number) => (
                      <td key={j}>{p.observed[i][j]} ({fmt(p.expected[i][j], 2)})</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="mt-table">
              <thead><tr><th>Test</th><th>Chi-Square</th><th>DF</th><th>P-Value</th></tr></thead>
              <tbody>
                <tr><td>Pearson</td><td>{fmt(p.pearson_chi2, 3)}</td><td>{p.df}</td><PCell p={p.pearson_p_value} /></tr>
                <tr><td>Likelihood Ratio</td><td>{fmt(p.likelihood_ratio_g2, 3)}</td><td>{p.df}</td><PCell p={p.likelihood_ratio_p_value} /></tr>
              </tbody>
            </table>
          </>
        );
      }

      case "one-proportion": {
        return (
          <table className="mt-table">
            <thead><tr><th>Event</th><th>N</th><th>Sample p</th><th>{Math.round(p.confidence * 100)}% Exact CI</th><th>Exact P-Value (H₀: p = {p.hypothesized_p})</th></tr></thead>
            <tbody>
              <tr><td>{p.events}</td><td>{p.trials}</td><td>{fmt(p.sample_p, 4)}</td><td>({fmt(p.ci_low, 4)}, {fmt(p.ci_high, 4)})</td><PCell p={p.p_value} /></tr>
            </tbody>
          </table>
        );
      }

      case "two-proportion": {
        return (
          <>
            <table className="mt-table">
              <thead><tr><th>Sample</th><th>X</th><th>N</th><th>Sample p</th></tr></thead>
              <tbody>
                <tr><td>Sample 1</td><td>{p.sample1.events}</td><td>{p.sample1.trials}</td><td>{fmt(p.sample1.sample_p, 4)}</td></tr>
                <tr><td>Sample 2</td><td>{p.sample2.events}</td><td>{p.sample2.trials}</td><td>{fmt(p.sample2.sample_p, 4)}</td></tr>
              </tbody>
            </table>
            <table className="mt-table">
              <thead><tr><th>Difference</th><th>{Math.round(p.confidence * 100)}% CI</th><th>Z-Value</th><th>Normal Approx P</th><th>Fisher's Exact P</th></tr></thead>
              <tbody>
                <tr><td>{fmt(p.difference, 4)}</td><td>({fmt(p.ci_low, 4)}, {fmt(p.ci_high, 4)})</td><td>{fmt(p.z_value, 2)}</td><PCell p={p.p_value_normal} /><PCell p={p.p_value_fisher} /></tr>
              </tbody>
            </table>
          </>
        );
      }

      case "doe-analyze": {
        return (
          <div className="unified-report-plate" data-export-plate="true">
            <div className="sixpack-grid">
              <div className="panel-box">
                <DoeParetoEffectsSvg
                  metric={p.pareto_effects.metric}
                  criticalLine={p.pareto_effects.critical_line}
                  bars={p.pareto_effects.bars}
                />
              </div>
              <div className="panel-box">
                <DoeMainEffectsSvg mainEffects={p.main_effects} />
              </div>
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Model Summary ({p.saturated ? "Saturated Design" : "Unaliased"})</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th>S</th><th>R-sq</th><th>R-sq(adj)</th><th>R-sq(pred)</th></tr></thead>
                <tbody>
                  <tr><td>{fmt(p.model_summary.s)}</td><td>{fmt(p.model_summary.r_sq, 2)}%</td><td>{fmt(p.model_summary.r_sq_adj, 2)}%</td><td>{fmt(p.model_summary.r_sq_pred, 2)}%</td></tr>
                </tbody>
              </table>
            </div>
            <div className="plate-bottom-table-wrap">
              <div className="plate-bottom-table-hdr">Coded Coefficients</div>
              <table className="mt-table plate-bottom-table">
                <thead><tr><th>Term</th><th>Effect</th><th>Coef</th><th>SE Coef</th><th>T-Value</th><th>P-Value</th></tr></thead>
                <tbody>
                  {p.coefficients.map((c: any) => (
                    <tr key={c.term}><td>{c.term}</td><td>{fmt(c.effect)}</td><td>{fmt(c.coef)}</td><td>{fmt(c.se_coef)}</td><td>{fmt(c.t_value, 2)}</td><PCell p={c.p_value} /></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {p.optimizer && (
              <div className="plate-bottom-table-wrap">
                <div className="plate-bottom-table-hdr">Response Optimizer (Goal: {p.optimizer.goal})</div>
                <table className="mt-table plate-bottom-table">
                  <thead><tr>{Object.keys(p.optimizer.optimal_settings).map((k) => <th key={k}>{k}</th>)}<th>Predicted {p.response}</th></tr></thead>
                  <tbody>
                    <tr>
                      {Object.values(p.optimizer.optimal_settings).map((v: any, idx: number) => <td key={idx}>{fmt(v, 4)}</td>)}
                      <td style={{ fontWeight: 700, color: "#15803d" }}>{fmt(p.optimizer.predicted_response, 4)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }

      case "graph-builder":
        return <GraphBuilderChart spec={p as unknown as GraphBuilderSpec} />;

      default:
        return <ExpandedOutputView item={item} />;
    }
  };

  const handleCopyPng = async () => {
    setShowPngMenu(false);
    try {
      await copyCardChartPng(item);
      onStatus?.(`Copied PNG image for ${item.title} to clipboard.`);
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : "PNG copy failed.");
    }
  };

  const handleExportPng = async () => {
    setShowPngMenu(false);
    try {
      const res = await exportCardChartPng(item);
      onStatus?.(res.saved ? `Saved PNG to ${res.path}` : "PNG export cancelled.");
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : "PNG export failed.");
    }
  };

  const handleExportDocx = async () => {
    try {
      const structured = await extractStructuredItemForExport(item);
      const safeName = item.title.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 50);
      const res = await downloadBackendFile(
        "/api/export/report",
        {
          report_title: item.title,
          author: "",
          project_notes: "",
          format: "docx",
          items: [structured],
        },
        `${safeName}.docx`
      );
      onStatus?.(res.saved ? `Saved Word report to ${res.path}` : "DOCX export cancelled.");
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : "DOCX export failed.");
    }
  };

  return (
    <div className={`output-card chart-size-${chartSize} ${isPinned ? "is-pinned" : ""}`} id={`output-${item.id}`}>
      <div className="output-card-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <button
            type="button"
            className="tool-btn compact no-print"
            title={collapsed ? "Expand analysis card" : "Collapse analysis card"}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          </button>
          <div style={{ minWidth: 0 }}>
            <span className="output-ws-tag">⊞ {item.worksheetName.toUpperCase()}</span>
            <span className={`cat-badge cat-${catMeta.key}`}>{catMeta.label}</span>
            <div className="output-card-title">{item.title}</div>
          </div>
        </div>
        <div className="no-print" style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span className="output-card-meta">{item.timestamp}</span>
          {onTogglePin && (
            <button
              className={`tool-btn compact ${isPinned ? "pin-active" : ""}`}
              title={isPinned ? "Pinned to Report Basket (click to unpin)" : "Pin to Executive Report Basket"}
              onClick={() => onTogglePin(item.id)}
            >
              <Pin size={12} /> {isPinned ? "Pinned" : "Pin to Report"}
            </button>
          )}
          <div className="size-pills" title="Adjust chart size">
            {(["sm", "md", "lg"] as const).map((sz) => (
              <button
                key={sz}
                className={`size-pill ${chartSize === sz ? "active" : ""}`}
                onClick={() => setChartSize(sz)}
              >
                {sz.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            className="tool-btn compact"
            title="Toggle analyst commentary notes"
            onClick={() => setShowNotes((s) => !s)}
          >
            <MessageSquare size={12} /> Notes
          </button>
          <div className="png-menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              className="tool-btn compact"
              title="Copy or save chart as PNG"
              onClick={() => setShowPngMenu((s) => !s)}
            >
              <ImageIcon size={12} /> PNG <ChevronDown size={11} />
            </button>
            {showPngMenu && (
              <div className="png-dropdown">
                <button className="png-menu-item" onClick={handleCopyPng}>
                  <Copy size={12} /> Copy Image
                </button>
                <button className="png-menu-item" onClick={handleExportPng}>
                  <Download size={12} /> Save to Computer...
                </button>
              </div>
            )}
          </div>
          <button
            className="tool-btn compact"
            title="Save this analysis as Word (.docx)"
            onClick={handleExportDocx}
          >
            <FileText size={12} /> DOCX
          </button>
          <button
            className="tool-btn compact"
            disabled={readOnly}
            title={readOnly ? "Study is locked (Read-Only)" : "Delete output"}
            onClick={() => {
              if (!readOnly) onDelete(item.id);
            }}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      {insight && (
        <div className={`insight-banner insight-${insight.tone}`}>
          <span className="insight-dot" />
          <div className="insight-text">
            <strong>{insight.headline}</strong>
            {insight.detail && <span className="insight-detail"> — {insight.detail}</span>}
          </div>
        </div>
      )}
      {!collapsed && kpiTiles.length > 0 && (
        <div className="kpi-strip">
          {kpiTiles.map((k) => (
            <div key={k.label} className={`kpi-tile kpi-${k.tone}`}>
              <span className="kpi-label">{k.label}</span>
              <span className="kpi-value">{k.value}</span>
              {k.sub && <span className="kpi-sub">{k.sub}</span>}
            </div>
          ))}
        </div>
      )}
      {!collapsed && (
        <ChartAuthProvider value={chartAuthValue}>
          <div className="output-card-body">{renderBody()}</div>
        </ChartAuthProvider>
      )}
      {(showNotes || (item.notes && item.notes.trim() !== "")) && (
        <div className="card-notes-box">
          <div className="card-notes-label">Analyst Notes / Conclusion</div>
          <textarea
            className="card-notes-input"
            rows={2}
            readOnly={readOnly}
            placeholder={readOnly ? "No analyst notes recorded." : "Record root cause, capability verdict, or corrective action notes..."}
            value={item.notes ?? ""}
            onChange={(e) => {
              if (!readOnly) onUpdateNotes?.(item.id, e.target.value);
            }}
          />
        </div>
      )}
      {showPredictModal && item.toolId === "regression" && p._modelSpec && (
        <RegressionPredictModal payload={p} onClose={() => setShowPredictModal(false)} />
      )}
    </div>
  );
});
