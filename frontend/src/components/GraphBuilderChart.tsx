import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBox, ChartThemePalette } from "./EChartBox";
import { Plot3DCard } from "./Plot3DCard";
import type { SummaryStatsSpec } from "../utils/hdExport";
import {
  buildGroupedBuckets,
  computeGraphBottomTable,
  computeGraphSummaryStats,
  GraphBottomTableSpec,
  tCrit975,
  weibullPercentile,
} from "../utils/chartStatsHelper";
export { tCrit975, weibullPercentile };
import { computeHorizontalBarHeight } from "../utils/chartEngine";
import {
  computeIdwContourGrid,
  fmtVal,
  pearsonR,
} from "../utils/graphChartHelpers";
import { buildGraphChartOption } from "../utils/graphChartOptionBuilder";
import type { GraphBuilderSpec, GraphBuilderType } from "../utils/graphMenu";
export type { GraphBuilderSpec, GraphBuilderType };

const GraphBottomTableView: React.FC<{ table: GraphBottomTableSpec | null }> = ({ table }) => {
  if (!table || table.rows.length === 0) return null;
  return (
    <div className="plate-bottom-table-wrap">
      {!table.isMatrix && <div className="plate-bottom-table-hdr">{table.heading}</div>}
      <table
        className={`mt-table plate-bottom-table ${table.isMatrix ? "pareto-minitab-matrix" : ""}`}
      >
        <thead>
          <tr>
            {table.headers.map((h, idx) => (
              <th key={`${h}-${idx}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const MatrixPlotView: React.FC<{ spec: GraphBuilderSpec }> = ({ spec }) => {
  const vars = spec.ySeries.slice(0, 5);
  if (vars.length < 2) {
    return <div className="empty-state">Select at least 2 numeric Y variables for Matrix Plot.</div>;
  }
  const n = vars.length;
  const cellHeight = Math.max(125, Math.min(185, Math.round(520 / n)));

  const matrixSummary = useMemo(() => computeGraphSummaryStats(spec), [spec]);
  const matrixTable = useMemo(() => computeGraphBottomTable(spec), [spec]);

  return (
    <div className="unified-report-plate" data-export-plate="true">
      <div style={{ fontWeight: 700, fontSize: 12.5, paddingLeft: 4 }}>{spec.title || "Matrix Plot"}</div>
      <div className="report-plate-body">
        <div
          className="matrix-plot-grid"
          style={{ flex: 1, minWidth: 0, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        >
          {vars.map((rowVar, ri) =>
            vars.map((colVar, ci) => {
              if (ri === ci) {
                const singleSpec: GraphBuilderSpec = {
                  chartType: "histogram",
                  title: rowVar.name,
                  xLabel: rowVar.name,
                  yLabel: rowVar.name,
                  xValues: [],
                  ySeries: [rowVar],
                  showDensity: true,
                  bins: 10,
                };
                return (
                  <div key={`${ri}-${ci}`} className="matrix-cell">
                    <SingleGraphPanel spec={singleSpec} titleOverride={rowVar.name} compact heightOverride={cellHeight} />
                  </div>
                );
              }
              if (ri < ci) {
                const scSpec: GraphBuilderSpec = {
                  chartType: "scatter",
                  title: `${rowVar.name} vs ${colVar.name}`,
                  xLabel: colVar.name,
                  yLabel: rowVar.name,
                  xValues: colVar.values,
                  ySeries: [rowVar],
                  groups: spec.groups,
                  trendline: spec.trendline === "ols" ? "ols" : "none",
                };
                return (
                  <div key={`${ri}-${ci}`} className="matrix-cell">
                    <SingleGraphPanel
                      spec={scSpec}
                      titleOverride={`${rowVar.name} × ${colVar.name}`}
                      compact
                      heightOverride={cellHeight}
                    />
                  </div>
                );
              }
              const r = pearsonR(colVar.values, rowVar.values);
              const absR = r !== null ? Math.abs(r) : 0;
              const tone = absR >= 0.7 ? "good" : absR >= 0.4 ? "warn" : "info";
              return (
                <div key={`${ri}-${ci}`} className={`matrix-cell matrix-corr-cell kpi-${tone}`}>
                  <span className="matrix-corr-pair">{rowVar.name} × {colVar.name}</span>
                  <span className="matrix-corr-val">r = {r !== null ? r.toFixed(3) : "*"}</span>
                </div>
              );
            })
          )}
        </div>
        {matrixSummary.rows.length > 0 && (
          <aside className="report-plate-stats-box" aria-label="Summary Statistics">
            <div className="report-plate-stats-hdr">
              {matrixSummary.heading || "Summary Statistics"}
            </div>
            <div className="report-plate-stats-rows">
              {matrixSummary.rows.map((r, idx) => (
                <div key={`${r.label}-${idx}`} className="report-plate-stat-row">
                  <span className="report-plate-stat-lbl">{r.label}</span>
                  <span className={`report-plate-stat-val tone-${r.tone ?? "neutral"}`}>
                    {r.value}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
      <GraphBottomTableView table={matrixTable} />
    </div>
  );
};

const SingleGraphPanel: React.FC<{
  spec: GraphBuilderSpec;
  titleOverride?: string;
  compact?: boolean;
  heightOverride?: number;
}> = ({ spec, titleOverride, compact = false, heightOverride }) => {
  const title = titleOverride || spec.title || "Custom Graph";
  const ct = spec.chartType === "line" ? "line-summary" : spec.chartType;
  const gbSummaryStats = useMemo<SummaryStatsSpec>(
    () => computeGraphSummaryStats(spec),
    [spec]
  );
  const gbBottomTable = useMemo<GraphBottomTableSpec | null>(
    () => (compact ? null : computeGraphBottomTable(spec)),
    [spec, compact]
  );

  // 3D Scatterplot & 3D Surface Plot delegate to offline interactive SVG 3D card
  if (ct === "scatter-3d" || ct === "surface-3d") {
    const pts: { x: number; y: number; z: number; group?: string }[] = [];
    const yArr = spec.ySeries[0]?.values ?? [];
    const zArr = spec.zValues ?? spec.ySeries[1]?.values ?? [];
    const len = Math.min(spec.xValues.length, yArr.length, zArr.length);
    for (let i = 0; i < len; i += 1) {
      const xv = typeof spec.xValues[i] === "number" ? (spec.xValues[i] as number) : Number(spec.xValues[i]);
      const yv = yArr[i];
      const zv = zArr[i];
      if (Number.isFinite(xv) && yv !== null && Number.isFinite(yv) && zv !== null && Number.isFinite(zv)) {
        pts.push({ x: xv, y: yv, z: zv, group: spec.groups?.[i] });
      }
    }
    const surfaceGrid =
      ct === "surface-3d"
        ? spec.contourData ??
          computeIdwContourGrid(
            pts.map((p) => p.x),
            pts.map((p) => p.y),
            pts.map((p) => p.z),
            24
          )
        : null;
    const card3d = (
      <Plot3DCard
        mode={ct === "surface-3d" ? "surface3d" : "scatter3d"}
        title={title}
        xLabel={spec.xLabel || "X"}
        yLabel={spec.ySeries[0]?.name || spec.yLabel || "Y"}
        zLabel={spec.zLabel || "Z"}
        points={pts}
        surface={surfaceGrid}
        height={heightOverride ?? (compact ? 250 : 350)}
        compact={compact}
        summaryStats={gbSummaryStats}
      />
    );
    if (compact) return card3d;
    return (
      <div className="unified-report-plate" data-export-plate="true">
        {card3d}
        <GraphBottomTableView table={gbBottomTable} />
      </div>
    );
  }

  const pointCount = useMemo(() => {
    if (ct === "pareto") {
      return new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)).size;
    }
    if (ct === "time-series" || ct === "area-graph" || ct === "line-summary" || ct === "scatter" || ct === "bubble" || ct === "ecdf") {
      return Math.max(spec.xValues.length, ...(spec.ySeries.map((s) => s.values.length)));
    }
    return 0;
  }, [spec, ct]);

  const dynamicHeight = useMemo(() => {
    if (heightOverride) return heightOverride;
    if (compact) return 260;
    if (ct === "pareto") {
      const catCount = new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)).size;
      return catCount > 12 ? Math.max(computeHorizontalBarHeight(catCount), 380) : 390;
    }
    if (ct === "stem-and-leaf" && spec.stemLeafData) {
      return Math.max(computeHorizontalBarHeight(spec.stemLeafData.stems.length), 360);
    }
    if (ct === "boxplot" || ct === "interval" || ct === "individual-value") {
      const grouped = buildGroupedBuckets(spec);
      const catCount = Math.max(grouped.buckets.length, spec.ySeries.length);
      return catCount > 8 ? Math.max(computeHorizontalBarHeight(catCount), 390) : 395;
    }
    if (ct === "marginal-plot") return 390;
    if (ct === "correlogram" || ct === "contour-plot") return 375;
    return pointCount > 60 ? 375 : 360;
  }, [heightOverride, compact, spec, ct, pointCount]);

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption =>
      buildGraphChartOption(spec, pal, containerWidth, title, compact, pointCount),
    [spec, title, pointCount, compact]
  );

  return (
    <div
      className={compact ? undefined : "unified-report-plate"}
      data-export-plate={!compact || ct === "stem-and-leaf" ? "true" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: 8 }}
    >
      <EChartBox
        buildOption={buildOption}
        height={dynamicHeight}
        pointCount={pointCount}
        filename={`graph-${ct}`}
        compact={compact}
        summaryStats={gbSummaryStats}
      />
      {ct === "stem-and-leaf" && spec.stemLeafData && (
        <div className="stem-leaf-monospace">
          <div className="stem-leaf-quartiles">
            <span>N = {spec.stemLeafData.n}</span>
            <span>Q1 = {fmtVal(spec.stemLeafData.quartiles.q1, 4)}</span>
            <span>Median = {fmtVal(spec.stemLeafData.quartiles.median, 4)}</span>
            <span>Q3 = {fmtVal(spec.stemLeafData.quartiles.q3, 4)}</span>
            <span>Leaf Unit = {spec.stemLeafData.leaf_unit}</span>
          </div>
          <pre>{spec.stemLeafData.text_lines.join("\n")}</pre>
        </div>
      )}
      {!compact && <GraphBottomTableView table={gbBottomTable} />}
    </div>
  );
};

export const GraphBuilderChart: React.FC<{ spec: GraphBuilderSpec }> = ({ spec }) => {
  const facetRef = useRef<HTMLDivElement | null>(null);
  const [facetWidth, setFacetWidth] = useState(900);
  const overallBottomTable = useMemo<GraphBottomTableSpec | null>(
    () => computeGraphBottomTable(spec),
    [spec]
  );

  useEffect(() => {
    const el = facetRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setFacetWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (spec.chartType === "matrix-plot") {
    return <MatrixPlotView spec={spec} />;
  }

  const facetPanels = useMemo(() => {
    if (!spec.panels || spec.panels.every((p) => p.trim() === "")) return null;
    const unique = Array.from(new Set(spec.panels.filter((p) => p.trim() !== ""))).slice(0, 12);
    if (unique.length <= 1) return null;
    return unique.map((panelVal) => {
      const idxs: number[] = [];
      spec.panels!.forEach((p, i) => {
        if (p === panelVal) idxs.push(i);
      });
      const subSpec: GraphBuilderSpec = {
        ...spec,
        xValues: idxs.map((i) => spec.xValues[i] ?? null),
        ySeries: spec.ySeries.map((s) => ({ name: s.name, values: idxs.map((i) => s.values[i] ?? null) })),
        zValues: spec.zValues ? idxs.map((i) => spec.zValues![i] ?? null) : undefined,
        groups: spec.groups ? idxs.map((i) => spec.groups![i] ?? "") : undefined,
        groupCols: spec.groupCols ? spec.groupCols.map((gc) => ({ name: gc.name, values: idxs.map((i) => gc.values[i] ?? "") })) : undefined,
        paretoCounts: spec.paretoCounts ? idxs.map((i) => spec.paretoCounts![i] ?? null) : undefined,
        paretoByValues: spec.paretoByValues ? idxs.map((i) => spec.paretoByValues![i] ?? "") : undefined,
        sizes: spec.sizes ? idxs.map((i) => spec.sizes![i] ?? null) : undefined,
        panels: undefined,
      };
      return { panelVal, subSpec };
    });
  }, [spec]);

  if (!facetPanels) {
    return <SingleGraphPanel spec={spec} />;
  }

  const cols = facetWidth >= 960 ? 3 : facetWidth >= 560 ? 2 : 1;
  return (
    <div ref={facetRef} data-export-plate="true" className="unified-report-plate">
      <div className="grr-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {facetPanels.map(({ panelVal, subSpec }) => (
          <div key={panelVal} className="panel-box">
            <SingleGraphPanel spec={subSpec} titleOverride={`${spec.title || "Panel"}: ${panelVal}`} compact />
          </div>
        ))}
      </div>
      <GraphBottomTableView table={overallBottomTable} />
    </div>
  );
};
