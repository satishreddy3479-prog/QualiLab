import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBox, ChartThemePalette } from "./EChartBox";
import {
  buildNormalProbPercentAxisConfig,
  computeHorizontalBarHeight,
  computeRightMarginForPills,
  computeSmartCategoryAxis,
  computeSnappedUniformAxis,
  computeTightBounds,
  computeUniformAxisTicks,
  extractTooltipXY,
  formatAxisSeriesTooltip,
  formatTooltipCard,
  formatTooltipVal,
  formatUniformTick,
  lttbDownsampleXY,
  normCdfChart,
} from "../utils/chartEngine";
import { SummaryStatRow, SummaryStatsSpec } from "../utils/hdExport";
import { computeBasicStats, computePearsonStats, fmtStat } from "../utils/chartStatsHelper";

interface Violation {
  index: number;
  point: number;
  tests: number[];
  descriptions?: string[];
}

function fmtNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return "*";
  if (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.01)) {
    return v.toPrecision(4);
  }
  return Number(v.toFixed(digits)).toString();
}

function pillMarkLine(
  axis: "x" | "y",
  value: number,
  label: string,
  color: string,
  pos: "insideEndTop" | "insideStartTop" | "end" | "start" = "end"
) {
  return {
    ...(axis === "x" ? { xAxis: value } : { yAxis: value }),
    lineStyle: { color, type: "dashed" as const, width: 1.4 },
    label: {
      show: true,
      formatter: label,
      position: pos,
      backgroundColor: color,
      color: "#ffffff",
      padding: [2, 6],
      borderRadius: 4,
      fontSize: 10,
      fontWeight: 600,
    },
  };
}

/* ============================================================================
 * 1. CONTROL CHARTS (I-MR, Xbar-R, Xbar-S, P/NP/C/U, EWMA, Hotelling T2)
 * ==========================================================================*/

function topSpecMarkLine(value: number, label: string, color: string) {
  return {
    xAxis: value,
    lineStyle: { color, type: "dashed" as const, width: 1.5 },
    label: {
      show: true,
      formatter: label,
      position: "end" as const,
      distance: 5,
      color,
      backgroundColor: "transparent",
      padding: [0, 2],
      fontSize: 11,
      fontWeight: 700,
    },
  };
}

function formatHistogramAxisTooltip(params: any, binEdges: number[], counts: number[]): string {
  const arr = Array.isArray(params) ? params : [params];
  if (arr.length === 0 || counts.length === 0 || binEdges.length < 2) return "";

  const totalN = counts.reduce((acc, v) => acc + v, 0);
  const barPt = arr.find((p: any) => Array.isArray(p?.value) && p.value.length === 3);
  let binIdx = -1;
  if (barPt) {
    binIdx = typeof barPt.dataIndex === "number" ? barPt.dataIndex : -1;
  } else {
    const rawX = Number(arr[0]?.axisValue ?? (Array.isArray(arr[0]?.value) ? arr[0].value[0] : NaN));
    if (Number.isFinite(rawX)) {
      for (let i = 0; i < counts.length; i += 1) {
        const lo = binEdges[i];
        const hi = binEdges[i + 1];
        if (rawX >= lo - 1e-12 && (rawX < hi || (i === counts.length - 1 && rawX <= hi + 1e-12))) {
          binIdx = i;
          break;
        }
      }
    }
  }

  const lines: string[] = [];
  if (binIdx >= 0 && binIdx < counts.length) {
    const lo = binEdges[binIdx];
    const hi = binEdges[binIdx + 1];
    const cnt = counts[binIdx];
    const width = hi - lo;
    const mid = 0.5 * (lo + hi);
    const pct = totalN > 0 ? (cnt / totalN) * 100 : 0;
    const closeBracket = binIdx === counts.length - 1 ? "]" : ")";
    lines.push(`<strong>Bin [${fmtNum(lo, 4)}, ${fmtNum(hi, 4)}${closeBracket}</strong>`);
    lines.push(`Bin Size: <b>${fmtNum(width, 4)}</b> &nbsp;|&nbsp; Midpoint: <b>${fmtNum(mid, 4)}</b>`);
    lines.push(`Value (Count): <b>${cnt}</b> (${pct.toFixed(1)}% of N=${totalN})`);
  } else {
    const rawX = Number(arr[0]?.axisValue ?? (Array.isArray(arr[0]?.value) ? arr[0].value[0] : NaN));
    if (Number.isFinite(rawX)) {
      lines.push(`<strong>X: ${fmtNum(rawX, 4)}</strong>`);
    }
  }

  for (const pt of arr) {
    if (Array.isArray(pt?.value) && pt.value.length === 3) continue;
    const yVal = Array.isArray(pt?.value) ? Number(pt.value[1]) : Number(pt?.value);
    if (pt?.seriesName && Number.isFinite(yVal)) {
      lines.push(`${pt.marker ?? ""}${pt.seriesName}: <b>${fmtNum(yVal, 3)}</b>`);
    }
  }
  return lines.join("<br/>");
}

export const ControlChartSvg: React.FC<{
  title: string;
  subtitle?: string;
  yLabel: string;
  points: number[];
  values: (number | null)[];
  cl: number | number[];
  ucl: number | number[];
  lcl: number | number[];
  violations: Violation[];
  sigmaWithin?: number;
  summaryStats?: SummaryStatsSpec;
  compact?: boolean;
  width?: number;
  height?: number;
}> = ({ title, subtitle, yLabel, points, values, cl, ucl, lcl, violations, sigmaWithin, summaryStats, compact, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const violMap = new Map<number, Violation>();
      violations.forEach((v) => violMap.set(v.index, v));

      const rawClArr = Array.isArray(cl) ? cl : points.map(() => cl);
      const rawUclArr = Array.isArray(ucl) ? ucl : points.map(() => ucl);
      const rawLclArr = Array.isArray(lcl) ? lcl : points.map(() => lcl);

      // LTTB downsampling for >5,000 points while always preserving violation spikes
      let activeIndices: number[];
      if (values.length > 5000) {
        const finiteIdx: number[] = [];
        const finiteVals: number[] = [];
        for (let i = 0; i < values.length; i += 1) {
          const v = values[i];
          if (v !== null && Number.isFinite(v)) {
            finiteIdx.push(i);
            finiteVals.push(v);
          }
        }
        const { xs } = lttbDownsampleXY(finiteIdx, finiteVals, 1800);
        const kept = new Set<number>(xs.map((x) => Math.round(x)));
        violations.forEach((v) => {
          if (v.index >= 0 && v.index < values.length) kept.add(v.index);
        });
        activeIndices = Array.from(kept).sort((a, b) => a - b);
      } else {
        activeIndices = points.map((_, i) => i);
      }

      const xLabels = activeIndices.map((idx) => String(points[idx] ?? idx + 1));
      const clArr = activeIndices.map((idx) => rawClArr[idx]);
      const uclArr = activeIndices.map((idx) => rawUclArr[idx]);
      const lclArr = activeIndices.map((idx) => rawLclArr[idx]);

      const lineData = activeIndices.map((origIdx) => {
        const val = values[origIdx];
        if (val === null || !Number.isFinite(val)) return null;
        const viol = violMap.get(origIdx);
        if (viol) {
          const isRule1 = viol.tests.includes(1);
          const ruleBadge = viol.tests.join(",");
          return {
            value: val,
            symbol: isRule1 ? "diamond" : "rect",
            symbolSize: isRule1 ? 10 : 9,
            itemStyle: {
              color: pal.danger,
              borderColor: "#ffffff",
              borderWidth: 1.5,
              shadowBlur: 10,
              shadowColor: "rgba(220, 38, 38, 0.78)",
            },
            label: {
              show: true,
              formatter: ruleBadge,
              position: "top",
              color: pal.danger,
              fontSize: 9.5,
              fontWeight: 700,
              distance: 4,
            },
          };
        }
        return {
          value: val,
          symbol: "circle",
          symbolSize: activeIndices.length > 200 ? 3 : 5,
          itemStyle: { color: pal.accent },
        };
      });

      const isConstLimits = !Array.isArray(ucl) && !Array.isArray(lcl) && !Array.isArray(cl);
      const uclLabel = isConstLimits ? `UCL=${fmtNum(ucl as number)}` : "";
      const clLabel = isConstLimits ? `CL=${fmtNum(cl as number)}` : "";
      const lclLabel = isConstLimits ? `LCL=${fmtNum(lcl as number)}` : "";
      const constMarkLines = isConstLimits
        ? [
            pillMarkLine("y", ucl as number, uclLabel, pal.danger),
            pillMarkLine("y", cl as number, clLabel, pal.success),
            pillMarkLine("y", lcl as number, lclLabel, pal.danger),
          ]
        : [];

      const axisCfg = computeSmartCategoryAxis(xLabels, containerWidth);
      const rightMargin = isConstLimits
        ? computeRightMarginForPills([uclLabel, clLabel, lclLabel])
        : 28;
      const bottomMargin = points.length > 60 ? Math.max(axisCfg.bottomMargin, 52) : axisCfg.bottomMargin;

      const series: any[] = [
        {
          name: yLabel,
          type: "line",
          data: lineData,
          smooth: false,
          lineStyle: { color: pal.accent, width: 2 },
          itemStyle: { color: pal.accent },
          markLine: isConstLimits
            ? { silent: true, symbol: ["none", "none"], data: constMarkLines }
            : undefined,
        },
      ];

      if (!isConstLimits) {
        series.push(
          {
            name: "UCL",
            type: "line",
            step: "middle",
            symbol: "none",
            data: uclArr,
            lineStyle: { color: pal.danger, type: "dashed", width: 1.3 },
          },
          {
            name: "CL",
            type: "line",
            step: "middle",
            symbol: "none",
            data: clArr,
            lineStyle: { color: pal.success, type: "dashed", width: 1.2 },
          },
          {
            name: "LCL",
            type: "line",
            step: "middle",
            symbol: "none",
            data: lclArr,
            lineStyle: { color: pal.danger, type: "dashed", width: 1.3 },
          }
        );
      }

      return {
        title: {
          text: title,
          left: 10,
          top: 6,
          textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
        },
        grid: {
          left: 16,
          right: rightMargin,
          top: 40,
          bottom: bottomMargin,
          containLabel: true,
        },
        tooltip: {
          trigger: "axis",
          formatter: (params: any) => {
            const arr = Array.isArray(params) ? params : [params];
            const pt = arr[0];
            if (!pt) return "";
            const pos = pt.dataIndex;
            const origIdx = activeIndices[pos] ?? pos;
            const rawVal = values[origIdx];
            const viol = violMap.get(origIdx);
            const lines = [
              `<strong>Point / Subgroup #${points[origIdx] ?? origIdx + 1}</strong>`,
              `${yLabel}: <b>${rawVal != null ? fmtNum(rawVal, 4) : "*"}</b>`,
              `UCL: ${fmtNum(rawUclArr[origIdx], 4)} &nbsp;|&nbsp; CL: ${fmtNum(rawClArr[origIdx], 4)} &nbsp;|&nbsp; LCL: ${fmtNum(rawLclArr[origIdx], 4)}`,
            ];
            if (viol) {
              lines.push(
                `<span style="color:${pal.danger};font-weight:700">Signal (Test${viol.tests.length > 1 ? "s" : ""} ${viol.tests.join(", ")})</span>`
              );
              if (viol.descriptions?.length) {
                lines.push(`<span style="color:${pal.danger};font-size:11px">${viol.descriptions[0]}</span>`);
              }
            }
            return lines.join("<br/>");
          },
        },
        xAxis: {
          type: "category",
          data: xLabels,
          axisLine: { lineStyle: { color: pal.border } },
          axisLabel: {
            color: pal.muted,
            fontSize: 10,
            rotate: axisCfg.rotate,
            interval: axisCfg.interval,
            hideOverlap: true,
          },
        },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...values, ...rawClArr, ...rawUclArr, ...rawLclArr], 0.12),
          name: yLabel,
          nameTextStyle: { color: pal.muted, fontSize: 11 },
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series,
      };
    },
    [title, yLabel, points, values, cl, ucl, lcl, violations]
  );

  const isCompact = compact ?? height < 260;
  const autoSummary = useMemo<SummaryStatsSpec | undefined>(() => {
    if (summaryStats) return summaryStats;
    if (isCompact) return undefined;
    const isConst = !Array.isArray(cl) && !Array.isArray(ucl) && !Array.isArray(lcl);
    const rows: SummaryStatRow[] = [{ label: "Points", value: String(points.length) }];
    if (isConst) {
      rows.push({ label: "UCL", value: fmtNum(ucl as number, 4) });
      rows.push({ label: "CL", value: fmtNum(cl as number, 4) });
      rows.push({ label: "LCL", value: fmtNum(lcl as number, 4) });
    }
    if (sigmaWithin !== undefined && Number.isFinite(sigmaWithin)) {
      rows.push({ label: "StDev (Within)", value: fmtNum(sigmaWithin, 4) });
    }
    rows.push({
      label: "Out-of-Control",
      value: String(violations.length),
      tone: violations.length > 0 ? "bad" : "good",
    });
    return { heading: "Control Summary", rows };
  }, [summaryStats, isCompact, points.length, cl, ucl, lcl, sigmaWithin, violations.length]);

  const dynamicHeight = isCompact ? height : points.length > 60 ? Math.max(height, 375) : height;
  return (
    <EChartBox
      buildOption={buildOption}
      height={dynamicHeight}
      pointCount={points.length}
      filename={title}
      subtitle={subtitle}
      compact={isCompact}
      summaryStats={autoSummary}
    />
  );
};

/* ============================================================================
 * 2. CAPABILITY HISTOGRAM (MINITAB-STYLE WITH OVERALL / WITHIN CURVES)
 * ==========================================================================*/

export const CapabilityHistogramMinitabSvg: React.FC<{
  title?: string;
  subtitle?: string;
  exportSubtitle?: string;
  summaryStats?: SummaryStatsSpec;
  binEdges: number[];
  counts: number[];
  xGrid: number[];
  overallCurveY: number[];
  withinCurveY: number[];
  lsl?: number | null;
  usl?: number | null;
  target?: number | null;
}> = ({ title = "Process Capability Histogram", subtitle, exportSubtitle, summaryStats, binEdges, counts, xGrid, overallCurveY, withinCurveY, lsl, usl, target }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const bars = counts.map((c, i) => [binEdges[i], binEdges[i + 1], c]);
      const overallPts = xGrid.map((x, i) => [x, overallCurveY[i] ?? 0]);
      const withinPts = xGrid.map((x, i) => [x, withinCurveY[i] ?? 0]);

      const allX = [...binEdges, ...xGrid];
      if (lsl != null) allX.push(lsl);
      if (usl != null) allX.push(usl);
      if (target != null) allX.push(target);
      const minX = Math.min(...allX);
      const maxX = Math.max(...allX);
      const tickSpec = computeUniformAxisTicks(minX, maxX, 0.02, 7);

      const markLines: any[] = [];
      if (lsl != null) markLines.push(topSpecMarkLine(lsl, "LSL", pal.danger));
      if (target != null) markLines.push(topSpecMarkLine(target, "Target", pal.success));
      if (usl != null) markLines.push(topSpecMarkLine(usl, "USL", pal.danger));

      const yMax = Math.max(...counts, ...overallCurveY, ...withinCurveY, 1) * 1.12;

      return {
        grid: { left: 18, right: 22, top: 32, bottom: 48 },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "cross" },
          formatter: (params: any) => formatHistogramAxisTooltip(params, binEdges, counts),
        },
        legend: {
          show: false,
        },
        xAxis: {
          type: "value",
          min: tickSpec.min,
          max: tickSpec.max,
          interval: tickSpec.interval,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: {
            color: pal.muted,
            fontSize: 11.5,
            formatter: (v: number) => formatUniformTick(v, tickSpec.decimals),
          },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: yMax,
          show: false,
        },
        series: [
          {
            name: "Observed Bins",
            type: "custom",
            encode: { x: [0, 1], y: 2 },
            renderItem: (_params: any, api: any) => {
              const y0 = api.coord([0, 0])[1];
              const start = api.coord([api.value(0), api.value(2)]);
              const end = api.coord([api.value(1), 0]);
              const w = Math.max(1.5, end[0] - start[0] - 1.5);
              return {
                type: "rect",
                shape: { x: start[0], y: start[1], width: w, height: Math.max(0, y0 - start[1]), r: [2, 2, 0, 0] },
                style: { fill: pal.bar, stroke: pal.barBorder, lineWidth: 1 },
              };
            },
            data: bars,
            markLine: markLines.length > 0 ? { silent: true, symbol: ["none", "none"], data: markLines } : undefined,
          },
          {
            name: "Overall",
            type: "line",
            smooth: true,
            symbol: "none",
            data: overallPts,
            lineStyle: { color: pal.danger, width: 2.2 },
            areaStyle: { color: "rgba(239, 68, 68, 0.08)" },
          },
          {
            name: "Within",
            type: "line",
            smooth: true,
            symbol: "none",
            data: withinPts,
            lineStyle: { color: pal.curve, type: "dashed", width: 2.2 },
          },
        ],
      };
    },
    [binEdges, counts, xGrid, overallCurveY, withinCurveY, lsl, usl, target]
  );

  return (
    <EChartBox
      buildOption={buildOption}
      height={380}
      filename="capability-histogram"
      exportTitle={title}
      exportSubtitle={exportSubtitle ?? subtitle}
      summaryStats={summaryStats}
    />
  );
};

/* ============================================================================
 * 3. HISTOGRAM WITH NORMAL FIT
 * ==========================================================================*/

export const HistogramChartSvg: React.FC<{
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  binEdges: number[];
  counts: number[];
  curveX?: number[];
  curveY?: number[];
  secondCurveY?: number[];
  lsl?: number | null;
  usl?: number | null;
  target?: number | null;
  compact?: boolean;
  width?: number;
  height?: number;
}> = ({ title, subtitle, summaryStats, binEdges, counts, curveX, curveY, secondCurveY, lsl, usl, target, compact, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const bars = counts.map((c, i) => [binEdges[i], binEdges[i + 1], c]);
      const allX = [...binEdges, ...(curveX ?? [])];
      if (lsl != null) allX.push(lsl);
      if (usl != null) allX.push(usl);
      if (target != null) allX.push(target);
      const minX = Math.min(...allX);
      const maxX = Math.max(...allX);
      const tickSpec = computeUniformAxisTicks(minX, maxX, 0.02, 7);
      const yMax = Math.max(...counts, ...(curveY ?? []), ...(secondCurveY ?? []), 1) * 1.12;

      const markLines: any[] = [];
      if (lsl != null) markLines.push(pillMarkLine("x", lsl, `LSL ${fmtNum(lsl)}`, pal.danger, "insideEndTop"));
      if (target != null) markLines.push(pillMarkLine("x", target, `Target ${fmtNum(target)}`, pal.success, "insideEndTop"));
      if (usl != null) markLines.push(pillMarkLine("x", usl, `USL ${fmtNum(usl)}`, pal.danger, "insideEndTop"));

      const series: any[] = [
        {
          name: "Frequency",
          type: "custom",
          encode: { x: [0, 1], y: 2 },
          renderItem: (_params: any, api: any) => {
            const y0 = api.coord([0, 0])[1];
            const start = api.coord([api.value(0), api.value(2)]);
            const end = api.coord([api.value(1), 0]);
            const w = Math.max(1.5, end[0] - start[0] - 1.5);
            return {
              type: "rect",
              shape: { x: start[0], y: start[1], width: w, height: Math.max(0, y0 - start[1]), r: [2, 2, 0, 0] },
              style: { fill: pal.bar, stroke: pal.barBorder, lineWidth: 1 },
            };
          },
          data: bars,
          markLine: markLines.length > 0 ? { silent: true, symbol: ["none", "none"], data: markLines } : undefined,
        },
      ];

      if (curveX && curveY && curveX.length === curveY.length) {
        series.push({
          name: "Normal Fit",
          type: "line",
          smooth: true,
          symbol: "none",
          data: curveX.map((x, i) => [x, curveY[i]]),
          lineStyle: { color: pal.curve, width: 2 },
          areaStyle: { color: "rgba(59, 130, 246, 0.10)" },
        });
      }
      if (curveX && secondCurveY && curveX.length === secondCurveY.length) {
        series.push({
          name: "Within Fit",
          type: "line",
          smooth: true,
          symbol: "none",
          data: curveX.map((x, i) => [x, secondCurveY[i]]),
          lineStyle: { color: pal.danger, type: "dashed", width: 1.8 },
        });
      }

      const hasCurve = Boolean(curveX && curveY && curveX.length === curveY.length);
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 44, right: 20, top: 38, bottom: 44 },
        tooltip: {
          trigger: hasCurve ? "axis" : "item",
          ...(hasCurve ? { axisPointer: { type: "shadow" as const } } : {}),
          formatter: (params: any) => formatHistogramAxisTooltip(params, binEdges, counts),
        },
        xAxis: {
          type: "value",
          min: tickSpec.min,
          max: tickSpec.max,
          interval: tickSpec.interval,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: {
            color: pal.muted,
            fontSize: 10.5,
            formatter: (v: number) => formatUniformTick(v, tickSpec.decimals),
          },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: yMax,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series,
      };
    },
    [title, binEdges, counts, curveX, curveY, secondCurveY, lsl, usl, target]
  );

  const isCompact = compact ?? height < 260;
  const histAutoSummary = useMemo<SummaryStatsSpec | undefined>(() => {
    if (summaryStats) return summaryStats;
    if (isCompact) return undefined;
    const nObs = counts.reduce((a, b) => a + b, 0);
    let weightedSum = 0;
    let weightedSq = 0;
    counts.forEach((c, i) => {
      const mid = (binEdges[i] + binEdges[i + 1]) * 0.5;
      weightedSum += c * mid;
    });
    const approxMean = nObs > 0 ? weightedSum / nObs : 0;
    counts.forEach((c, i) => {
      const mid = (binEdges[i] + binEdges[i + 1]) * 0.5;
      weightedSq += c * (mid - approxMean) ** 2;
    });
    const approxSd = nObs > 1 ? Math.sqrt(weightedSq / (nObs - 1)) : 0;
    return {
      heading: "Histogram Stats",
      rows: [
        { label: "Total N", value: String(nObs) },
        { label: "Bins", value: String(counts.length) },
        { label: "Mean (est)", value: fmtNum(approxMean, 4) },
        { label: "StDev (est)", value: fmtNum(approxSd, 4) },
      ],
    };
  }, [summaryStats, isCompact, counts, binEdges]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={height}
      filename={title}
      subtitle={subtitle}
      compact={isCompact}
      summaryStats={histAutoSummary}
    />
  );
};

/* ============================================================================
 * 4. NORMAL PROBABILITY PLOT WITH 95% CI BANDS, PERCENT SCALE & WORM VIEW
 * ==========================================================================*/

export interface DetrendedWormSpec {
  z_expected: number[];
  z_observed?: number[];
  delta_z: number[];
  delta_x?: number[];
  band_low_delta_z: number[];
  band_high_delta_z: number[];
}

export const NormalProbPlotSvg: React.FC<{
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  pointsX: number[];
  pointsZ: number[];
  fitX: number[];
  fitZ: number[];
  bandZ?: number[];
  bandLowX?: number[];
  bandHighX?: number[];
  detrended?: DetrendedWormSpec;
  outsideCiIndices?: number[];
  viewMode?: "percent" | "worm" | "zscore";
  adText?: string;
  compact?: boolean;
  width?: number;
  height?: number;
}> = ({
  title,
  subtitle,
  summaryStats,
  pointsX,
  pointsZ,
  fitX,
  fitZ,
  bandZ,
  bandLowX,
  bandHighX,
  detrended,
  outsideCiIndices,
  viewMode = "percent",
  adText,
  compact,
  height = 370,
}) => {
  const isCompact = compact ?? height < 260;

  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      // Detrended Worm Plot view (flattens diagonal to highlight minor localized departures)
      if (viewMode === "worm" && detrended && detrended.z_expected.length === detrended.delta_z.length) {
        const dz = detrended.delta_z;
        const zx = detrended.z_expected;
        const loDz = detrended.band_low_delta_z;
        const hiDz = detrended.band_high_delta_z;
        const outSet = new Set(outsideCiIndices ?? []);

        const series: any[] = [];
        if (loDz && hiDz && loDz.length === zx.length && hiDz.length === zx.length) {
          const polygonPts = [
            ...zx.map((z, i) => [z, loDz[i]]),
            ...zx.slice().reverse().map((z, i) => [z, hiDz[zx.length - 1 - i]]),
          ];
          series.push({
            name: "95% CI Funnel",
            type: "custom",
            silent: true,
            encode: { x: -1, y: -1 },
            renderItem: (_params: any, api: any) => {
              if (_params.dataIndex !== 0) return null;
              const coords = polygonPts.map((pt) => api.coord(pt));
              return {
                type: "polygon",
                shape: { points: coords },
                style: { fill: "rgba(37, 99, 235, 0.08)", stroke: "none" },
              };
            },
            data: [0],
          });
          series.push(
            {
              name: "95% Lower Funnel",
              type: "line",
              symbol: "none",
              smooth: 0.18,
              data: zx.map((z, i) => [z, loDz[i]]),
              lineStyle: { color: pal.danger, type: "dashed", width: 1.2, opacity: 0.75 },
            },
            {
              name: "95% Upper Funnel",
              type: "line",
              symbol: "none",
              smooth: 0.18,
              data: zx.map((z, i) => [z, hiDz[i]]),
              lineStyle: { color: pal.danger, type: "dashed", width: 1.2, opacity: 0.75 },
            }
          );
        }

        const inPts: number[][] = [];
        const outPts: number[][] = [];
        zx.forEach((z, i) => {
          const row = [z, dz[i], pointsX[i] ?? z];
          if (outSet.has(i) || (loDz && hiDz && (dz[i] < loDz[i] || dz[i] > hiDz[i]))) {
            outPts.push(row);
          } else {
            inPts.push(row);
          }
        });

        series.push({
          name: "Expected Normal (ΔZ=0)",
          type: "line",
          symbol: "none",
          data: [
            [Math.min(-3.0, ...(zx.length ? zx : [-3])), 0],
            [Math.max(3.0, ...(zx.length ? zx : [3])), 0],
          ],
          lineStyle: { color: pal.text, width: 1.5, type: "solid", opacity: 0.65 },
        });
        series.push({
          name: "Inside 95% CI",
          type: "scatter",
          symbolSize: isCompact ? 4.5 : 6,
          data: inPts,
          itemStyle: { color: pal.accent, opacity: 0.88 },
        });
        if (outPts.length > 0) {
          series.push({
            name: "Outside 95% CI",
            type: "scatter",
            symbolSize: isCompact ? 6.5 : 8,
            data: outPts,
            itemStyle: { color: pal.danger, borderColor: "#FFFFFF", borderWidth: 1.2 },
          });
        }

        const yAll = [...dz, ...(loDz ?? []), ...(hiDz ?? []), 0];
        const xSpec = computeSnappedUniformAxis(zx, 0.04, 6);
        const ySpec = computeSnappedUniformAxis(yAll, 0.08, 5);
        return {
          title: {
            text: `${title} — Detrended Worm Plot`,
            subtext: adText ? `${adText}  •  Flattened 10× minor-departure view` : undefined,
            left: "center",
            top: 4,
            textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
            subtextStyle: { fontSize: 10.5, color: pal.muted },
          },
          legend: {
            bottom: 4,
            left: "center",
            data: ["Inside 95% CI", ...(outPts.length > 0 ? ["Outside 95% CI"] : []), "95% Lower Funnel", "Expected Normal (ΔZ=0)"],
          },
          grid: { left: 56, right: 20, top: adText ? 54 : 38, bottom: 58 },
          tooltip: {
            trigger: "item",
            formatter: (par: any) => {
              if (!Array.isArray(par.value)) return "";
              const pct = (normCdfChart(par.value[0]) * 100).toFixed(2);
              return `Expected Z: <b>${fmtNum(par.value[0], 3)}</b> (${pct}%)<br/>Deviation ΔZ: <b>${fmtNum(par.value[1], 4)}</b><br/>Value: <b>${fmtNum(par.value[2], 4)}</b>`;
            },
          },
          xAxis: {
            type: "value",
            ...xSpec,
            name: "Expected Normal Score (Z)",
            nameLocation: "middle",
            nameGap: 24,
            splitLine: { lineStyle: { color: pal.grid } },
            axisLabel: { color: pal.muted, fontSize: 10.5, showMinLabel: true, showMaxLabel: true },
          },
          yAxis: {
            type: "value",
            ...ySpec,
            name: "Deviation (ΔZ)",
            nameLocation: "middle",
            nameGap: 40,
            splitLine: { lineStyle: { color: pal.grid } },
            axisLabel: { color: pal.muted, fontSize: 10.5, showMinLabel: true, showMaxLabel: true },
          },
          series,
        };
      }

      // Standard Minitab-grade Percent Probability Plot (or optional Z-score mode)
      const resolvedBandZ =
        bandZ && bandLowX && bandZ.length === bandLowX.length
          ? bandZ
          : bandLowX && pointsZ.length === bandLowX.length
            ? pointsZ
            : fitZ;
      const hasValidBands = Boolean(
        bandLowX &&
          bandHighX &&
          bandLowX.length > 1 &&
          bandHighX.length === bandLowX.length &&
          resolvedBandZ.length === bandLowX.length
      );
      const outSet = new Set(outsideCiIndices ?? []);

      const inPts: number[][] = [];
      const outPts: number[][] = [];
      for (let i = 0; i < pointsX.length; i += 1) {
        const x = pointsX[i];
        const z = pointsZ[i];
        const isOut =
          outSet.has(i) ||
          (hasValidBands && bandLowX![i] !== undefined && bandHighX![i] !== undefined && (x < bandLowX![i] || x > bandHighX![i]));
        if (isOut) {
          outPts.push([x, z]);
        } else {
          inPts.push([x, z]);
        }
      }

      const series: any[] = [];
      if (hasValidBands) {
        const polygonPts = [
          ...bandLowX!.map((x, i) => [x, resolvedBandZ[i]]),
          ...bandHighX!.slice().reverse().map((x, i) => [x, resolvedBandZ[resolvedBandZ.length - 1 - i]]),
        ];
        series.push({
          name: "95% CI Band",
          type: "custom",
          silent: true,
          encode: { x: -1, y: -1 },
          renderItem: (_params: any, api: any) => {
            if (_params.dataIndex !== 0) return null;
            const coords = polygonPts.map((pt) => api.coord(pt));
            return {
              type: "polygon",
              shape: { points: coords },
              style: { fill: "rgba(37, 99, 235, 0.08)", stroke: "none" },
            };
          },
          data: [0],
        });
        series.push(
          {
            name: "95% Lower CI",
            type: "line",
            symbol: "none",
            smooth: 0.15,
            data: bandLowX!.map((x, i) => [x, resolvedBandZ[i]]),
            lineStyle: { color: pal.danger, type: "solid", width: 1.15, opacity: 0.72 },
          },
          {
            name: "95% Upper CI",
            type: "line",
            symbol: "none",
            smooth: 0.15,
            data: bandHighX!.map((x, i) => [x, resolvedBandZ[i]]),
            lineStyle: { color: pal.danger, type: "solid", width: 1.15, opacity: 0.72 },
          }
        );
      }

      const allZ = [...pointsZ, ...fitZ, ...(hasValidBands ? resolvedBandZ : [])];
      const usePercentAxis = viewMode !== "zscore";
      const percentCfg = usePercentAxis
        ? buildNormalProbPercentAxisConfig(allZ, pal.grid, pal.muted, isCompact, "Percent")
        : null;

      const fitPts = fitX.map((x, i) => [x, fitZ[i]]);
      series.push(
        {
          name: "Normal Reference",
          type: "line",
          symbol: "none",
          data: fitPts,
          lineStyle: { color: pal.danger, width: 1.9 },
          ...(percentCfg
            ? {
                markLine: {
                  symbol: ["none", "none"],
                  silent: true,
                  animation: false,
                  data: percentCfg.markLineData,
                },
              }
            : {}),
        },
        {
          name: "Observations",
          type: "scatter",
          symbolSize: isCompact ? 4.5 : 6.2,
          data: inPts,
          itemStyle: { color: pal.accent, opacity: 0.9 },
        }
      );

      if (outPts.length > 0) {
        series.push({
          name: "Outside 95% CI",
          type: "scatter",
          symbolSize: isCompact ? 6.5 : 7.8,
          data: outPts,
          itemStyle: { color: pal.amber, borderColor: pal.danger, borderWidth: 1.2 },
        });
      }

      const allX = [...pointsX, ...fitX, ...(bandLowX ?? []), ...(bandHighX ?? [])];
      const xAxisSpec = computeSnappedUniformAxis(allX, 0.04, 6);
      const yZSpec = computeSnappedUniformAxis(allZ, 0.06, 6);

      return {
        title: {
          text: title,
          subtext: adText ?? undefined,
          left: "center",
          top: 4,
          textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
          subtextStyle: { fontSize: 10.5, color: pal.muted },
        },
        legend: isCompact
          ? { show: false }
          : {
              bottom: 4,
              left: "center",
              data: [
                "Observations",
                ...(outPts.length > 0 ? ["Outside 95% CI"] : []),
                "Normal Reference",
                ...(hasValidBands ? ["95% Lower CI", "95% Upper CI"] : []),
              ],
            },
        grid: {
          left: isCompact ? 46 : 58,
          right: 20,
          top: adText ? (isCompact ? 42 : 54) : 36,
          bottom: isCompact ? 28 : 56,
        },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            if (!Array.isArray(par.value)) return "";
            const pct = (normCdfChart(par.value[1]) * 100).toFixed(2);
            return `Value: <b>${fmtNum(par.value[0], 4)}</b><br/>Percent: <b>${pct}%</b><br/>Normal Z: <b>${fmtNum(par.value[1], 3)}</b>`;
          },
        },
        xAxis: {
          type: "value",
          ...xAxisSpec,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: isCompact ? 9.5 : 11, showMinLabel: true, showMaxLabel: true },
        },
        yAxis: percentCfg
          ? percentCfg.yAxisConfig
          : {
              type: "value",
              ...yZSpec,
              name: "Normal Z",
              nameTextStyle: { color: pal.muted, fontSize: 11 },
              splitLine: { lineStyle: { color: pal.grid } },
              axisLabel: { color: pal.muted, fontSize: 11, showMinLabel: true, showMaxLabel: true },
            },
        series,
      };
    },
    [title, pointsX, pointsZ, fitX, fitZ, bandZ, bandLowX, bandHighX, detrended, outsideCiIndices, viewMode, adText, isCompact]
  );

  const probAutoSummary = useMemo<SummaryStatsSpec | undefined>(() => {
    if (summaryStats) return summaryStats;
    if (isCompact) return undefined;
    const st = computeBasicStats(pointsX);
    return {
      heading: "Probability Stats",
      rows: [
        { label: "N", value: String(pointsX.length) },
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        ...(adText ? [{ label: "Normality", value: adText.replace("Anderson-Darling ", "") }] : []),
      ],
    };
  }, [summaryStats, isCompact, pointsX, adText]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={height}
      filename={title}
      subtitle={subtitle ?? adText}
      compact={isCompact}
      summaryStats={probAutoSummary}
    />
  );
};

/* ============================================================================
 * 5. BOXPLOT WITH WHISKERS, MEAN DIAMOND & OUTLIERS
 * ==========================================================================*/

export const BoxplotSvg: React.FC<{
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  q1: number;
  median: number;
  q3: number;
  whiskerLow: number;
  whiskerHigh: number;
  outliers: number[];
  mean?: number;
  width?: number;
  height?: number;
}> = ({ title, subtitle, summaryStats, q1, median, q3, whiskerLow, whiskerHigh, outliers, mean, height = 240 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const boxData = [[whiskerLow, q1, median, q3, whiskerHigh]];
      const series: any[] = [
        {
          name: "Distribution",
          type: "custom",
          encode: { x: [0, 1, 2, 3, 4], y: -1 },
          renderItem: (_params: any, api: any) => {
            const cy = api.coord([0, 0])[1];
            const xWL = api.coord([api.value(0), 0])[0];
            const xQ1 = api.coord([api.value(1), 0])[0];
            const xMed = api.coord([api.value(2), 0])[0];
            const xQ3 = api.coord([api.value(3), 0])[0];
            const xWH = api.coord([api.value(4), 0])[0];
            const bh = 30;
            return {
              type: "group",
              children: [
                { type: "line", shape: { x1: xWL, y1: cy, x2: xQ1, y2: cy }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: xQ3, y1: cy, x2: xWH, y2: cy }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: xWL, y1: cy - 8, x2: xWL, y2: cy + 8 }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: xWH, y1: cy - 8, x2: xWH, y2: cy + 8 }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                {
                  type: "rect",
                  shape: { x: xQ1, y: cy - bh / 2, width: Math.max(2, xQ3 - xQ1), height: bh, r: 3 },
                  style: { fill: pal.bar, stroke: pal.barBorder, lineWidth: 1.5 },
                },
                { type: "line", shape: { x1: xMed, y1: cy - bh / 2, x2: xMed, y2: cy + bh / 2 }, style: { stroke: pal.curve, lineWidth: 2.2 } },
              ],
            };
          },
          data: boxData,
          tooltip: {
            formatter: () =>
              formatTooltipCard(title, [
                { label: "Whisker High", value: formatTooltipVal(whiskerHigh, 4) },
                { label: "Q3 (75%)", value: formatTooltipVal(q3, 4) },
                { label: "Median", value: formatTooltipVal(median, 4), bold: true },
                { label: "Q1 (25%)", value: formatTooltipVal(q1, 4) },
                { label: "Whisker Low", value: formatTooltipVal(whiskerLow, 4) },
                { label: "IQR (Q3 - Q1)", value: formatTooltipVal(q3 - q1, 4) },
                ...(mean !== undefined ? [{ label: "Mean", value: formatTooltipVal(mean, 4) }] : []),
              ]),
          },
        },
      ];

      if (mean !== undefined) {
        series.push({
          name: "Mean",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          data: [[mean, 0]],
          itemStyle: { color: pal.success, borderColor: "#fff", borderWidth: 1 },
        });
      }
      if (outliers.length > 0) {
        series.push({
          name: "Outliers",
          type: "scatter",
          symbolSize: 7,
          data: outliers.map((o) => [o, 0]),
          itemStyle: { color: pal.danger, shadowBlur: 8, shadowColor: "rgba(239,68,68,0.65)" },
        });
      }

      return {
        title: { text: title, left: 10, top: 4, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
        grid: { left: 26, right: 26, top: 30, bottom: 26 },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const [x] = extractTooltipXY(par);
            return formatTooltipCard(title, [
              { label: par.seriesName || "Value", value: formatTooltipVal(x, 4), color: par.color, bold: true },
              { label: "Median", value: formatTooltipVal(median, 4) },
              { label: "IQR", value: formatTooltipVal(q3 - q1, 4) },
            ]);
          },
        },
        xAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([whiskerLow, whiskerHigh, ...outliers, mean], 0.1),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        yAxis: {
          type: "value",
          min: -1,
          max: 1,
          show: false,
        },
        series,
      };
    },
    [title, q1, median, q3, whiskerLow, whiskerHigh, outliers, mean]
  );

  const boxAutoSummary = useMemo<SummaryStatsSpec | undefined>(() => {
    if (summaryStats) return summaryStats;
    if (height < 260) return undefined;
    return {
      heading: "Quartile Summary",
      rows: [
        { label: "Q1", value: fmtNum(q1, 4) },
        { label: "Median", value: fmtNum(median, 4) },
        { label: "Q3", value: fmtNum(q3, 4) },
        { label: "IQR", value: fmtNum(q3 - q1, 4) },
        ...(mean !== undefined ? [{ label: "Mean", value: fmtNum(mean, 4) }] : []),
        { label: "Outliers", value: String(outliers.length), tone: outliers.length > 0 ? "warn" : "good" },
      ],
    };
  }, [summaryStats, height, q1, median, q3, mean, outliers.length]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={height}
      filename={title}
      zoomable={false}
      subtitle={subtitle}
      compact={height < 260}
      summaryStats={boxAutoSummary}
    />
  );
};

export interface GroupBoxplotDatum {
  label: string;
  q1: number;
  median: number;
  q3: number;
  whisker_low: number;
  whisker_high: number;
  outliers?: number[];
  mean?: number;
}

export const MultiGroupBoxplotSvg: React.FC<{
  title?: string;
  yLabel?: string;
  groups: GroupBoxplotDatum[];
  height?: number;
}> = ({ title = "Boxplot", yLabel = "Value", groups, height = 300 }) => {
  const valid = useMemo(
    () => (groups ?? []).filter((g) => Number.isFinite(g.median) && Number.isFinite(g.q1) && Number.isFinite(g.q3)),
    [groups]
  );
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const labels = valid.map((g) => g.label);
      const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
      const allY: number[] = [];
      const boxData: number[][] = [];
      const meanPts: [number, number][] = [];
      const outlierPts: [number, number][] = [];

      valid.forEach((g, gi) => {
        const outs = (g.outliers ?? []).filter((v) => Number.isFinite(v));
        allY.push(g.whisker_low, g.whisker_high, ...outs);
        if (g.mean !== undefined && Number.isFinite(g.mean)) {
          allY.push(g.mean);
          meanPts.push([gi, g.mean]);
        }
        outs.forEach((o) => outlierPts.push([gi, o]));
        boxData.push([gi, g.whisker_low, g.q1, g.median, g.q3, g.whisker_high]);
      });

      const series: any[] = [
        {
          name: "Boxplot",
          type: "custom",
          encode: { x: 0, y: [1, 2, 3, 4, 5] },
          renderItem: (_params: any, api: any) => {
            const gi = api.value(0);
            const pWL = api.coord([gi, api.value(1)]);
            const pQ1 = api.coord([gi, api.value(2)]);
            const pMed = api.coord([gi, api.value(3)]);
            const pQ3 = api.coord([gi, api.value(4)]);
            const pWH = api.coord([gi, api.value(5)]);
            const catW = api.size([1, 0])[0];
            const bw = Math.min(44, Math.max(14, catW * 0.44));
            const cx = pMed[0];
            const yTop = Math.min(pQ3[1], pQ1[1]);
            const boxH = Math.max(2, Math.abs(pQ1[1] - pQ3[1]));
            return {
              type: "group",
              children: [
                { type: "line", shape: { x1: cx, y1: pWH[1], x2: cx, y2: pQ3[1] }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: cx, y1: pQ1[1], x2: cx, y2: pWL[1] }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: cx - 7, y1: pWH[1], x2: cx + 7, y2: pWH[1] }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                { type: "line", shape: { x1: cx - 7, y1: pWL[1], x2: cx + 7, y2: pWL[1] }, style: { stroke: pal.curve, lineWidth: 1.5 } },
                {
                  type: "rect",
                  shape: { x: cx - bw / 2, y: yTop, width: bw, height: boxH, r: 3 },
                  style: { fill: pal.bar, stroke: pal.barBorder, lineWidth: 1.5 },
                },
                { type: "line", shape: { x1: cx - bw / 2, y1: pMed[1], x2: cx + bw / 2, y2: pMed[1] }, style: { stroke: pal.curve, lineWidth: 2.2 } },
              ],
            };
          },
          data: boxData,
          tooltip: {
            formatter: (par: any) => {
              const idx = Math.round(Number(par?.data?.[0] ?? 0));
              const g = valid[idx];
              if (!g) return "";
              return formatTooltipCard(`${title} — ${g.label}`, [
                { label: "Whisker High", value: formatTooltipVal(g.whisker_high, 4) },
                { label: "Q3 (75%)", value: formatTooltipVal(g.q3, 4) },
                { label: "Median", value: formatTooltipVal(g.median, 4), bold: true },
                { label: "Q1 (25%)", value: formatTooltipVal(g.q1, 4) },
                { label: "Whisker Low", value: formatTooltipVal(g.whisker_low, 4) },
                { label: "IQR", value: formatTooltipVal(g.q3 - g.q1, 4) },
                ...(g.mean !== undefined ? [{ label: "Mean", value: formatTooltipVal(g.mean, 4) }] : []),
              ]);
            },
          },
        },
      ];

      if (meanPts.length > 0) {
        series.push({
          name: "Group Mean",
          type: "line",
          data: meanPts,
          symbol: "diamond",
          symbolSize: 9,
          lineStyle: { color: pal.amber, width: 1.5, type: "dashed" },
          itemStyle: { color: pal.amber },
        });
      }
      if (outlierPts.length > 0) {
        series.push({
          name: "Outliers",
          type: "scatter",
          symbolSize: 7,
          data: outlierPts,
          itemStyle: { color: pal.danger },
        });
      }

      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 16, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: { trigger: "item" },
        xAxis: {
          type: "category",
          data: labels,
          axisLabel: { color: pal.muted, fontSize: 10.5, rotate: axisCfg.rotate, interval: axisCfg.interval },
          splitLine: { show: false },
        },
        yAxis: {
          type: "value",
          name: yLabel,
          nameTextStyle: { color: pal.muted, fontSize: 10 },
          scale: true,
          ...computeTightBounds(allY, 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10.5 },
        },
        series,
      };
    },
    [valid, title, yLabel]
  );

  const summary = useMemo<SummaryStatsSpec>(
    () => ({
      heading: "Grouped Boxplot",
      rows: valid.map((g) => ({ label: g.label, value: `Med ${fmtNum(g.median, 3)}` })),
    }),
    [valid]
  );

  return <EChartBox buildOption={buildOption} height={height} filename="grouped-boxplot" summaryStats={summary} />;
};

/* ============================================================================
 * 6. PARETO CHART (DUAL-AXIS BARS + CUMULATIVE %)
 * ==========================================================================*/

export const ParetoSvg: React.FC<{
  rows: { category: string; count: number; percent?: number; cum_percent: number }[];
  variableName?: string;
  summaryStats?: SummaryStatsSpec;
  width?: number;
  height?: number;
}> = ({ rows, variableName, summaryStats, height = 360 }) => {
  const horizontal = rows.length > 12;
  const computedHeight = horizontal ? Math.max(computeHorizontalBarHeight(rows.length), 360) : Math.max(height, 360);

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      if (horizontal) {
        const ordered = rows.slice().reverse();
        const totalCnt = rows.reduce((a, r) => a + r.count, 0) || 1;
        return {
          title: { text: "Pareto Chart (Sorted Categories)", left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
          grid: { left: 18, right: 28, top: 56, bottom: 32, containLabel: true },
          tooltip: {
            trigger: "axis",
            formatter: (par: any) => {
              const first = Array.isArray(par) ? par[0] : par;
              const row = ordered[first?.dataIndex ?? -1];
              if (!row) return formatAxisSeriesTooltip(par);
              const pctVal = row.percent ?? (row.count / totalCnt) * 100;
              return formatTooltipCard(
                row.category,
                [
                  { label: "Count", value: formatTooltipVal(row.count, 2), color: pal.bar, bold: true },
                  { label: "Percent", value: `${pctVal.toFixed(1)}%` },
                  { label: "Cumulative %", value: `${row.cum_percent.toFixed(1)}%`, color: pal.danger, bold: true },
                ],
                row.cum_percent <= 80 ? "Vital Few (≤ 80%)" : "Trivial Many (> 80%)"
              );
            },
          },
          xAxis: [
            {
              type: "value",
              name: "Count",
              min: 0,
              nameTextStyle: { color: pal.muted, fontSize: 10 },
              splitLine: { lineStyle: { color: pal.grid } },
              axisLabel: { color: pal.muted, fontSize: 10 },
            },
            {
              type: "value",
              name: "Cum %",
              min: 0,
              max: 100,
              position: "top",
              nameTextStyle: { color: pal.muted, fontSize: 10 },
              splitLine: { show: false },
              axisLabel: { color: pal.muted, fontSize: 10, formatter: "{value}%" },
            },
          ],
          yAxis: {
            type: "category",
            data: ordered.map((r) => r.category),
            axisLabel: { color: pal.text, fontSize: 10, width: 150, overflow: "truncate" },
            axisLine: { lineStyle: { color: pal.border } },
          },
          series: [
            {
              name: "Count",
              type: "bar",
              xAxisIndex: 0,
              data: ordered.map((r) => r.count),
              itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderWidth: 1, borderRadius: [0, 3, 3, 0] },
            },
            {
              name: "Cumulative %",
              type: "line",
              xAxisIndex: 1,
              data: ordered.map((r) => r.cum_percent),
              symbol: "circle",
              symbolSize: 5,
              lineStyle: { color: pal.danger, width: 2 },
              itemStyle: { color: pal.danger },
              markLine: {
                silent: true,
                symbol: ["none", "none"],
                data: [pillMarkLine("x", 80, "80%", pal.amber, "insideEndTop")],
              },
            },
          ],
        };
      }

      const labels = rows.map((r) => r.category);
      const totalCnt = rows.reduce((a, r) => a + r.count, 0) || 1;
      const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
      return {
        title: { text: "Pareto Chart", left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const row = rows[first?.dataIndex ?? -1];
            if (!row) return formatAxisSeriesTooltip(par);
            const pctVal = row.percent ?? (row.count / totalCnt) * 100;
            return formatTooltipCard(
              row.category,
              [
                { label: "Count", value: formatTooltipVal(row.count, 2), color: pal.bar, bold: true },
                { label: "Percent", value: `${pctVal.toFixed(1)}%` },
                { label: "Cumulative %", value: `${row.cum_percent.toFixed(1)}%`, color: pal.danger, bold: true },
              ],
              row.cum_percent <= 80 ? "Vital Few (≤ 80%)" : "Trivial Many (> 80%)"
            );
          },
        },
        xAxis: {
          type: "category",
          data: labels,
          axisLabel: {
            color: pal.muted,
            fontSize: 10,
            rotate: axisCfg.rotate,
            interval: axisCfg.interval,
            hideOverlap: true,
          },
          axisLine: { lineStyle: { color: pal.border } },
        },
        yAxis: [
          {
            type: "value",
            name: "Count",
            min: 0,
            nameTextStyle: { color: pal.muted, fontSize: 10 },
            splitLine: { lineStyle: { color: pal.grid } },
            axisLabel: { color: pal.muted, fontSize: 10 },
          },
          {
            type: "value",
            name: "Cum %",
            min: 0,
            max: 100,
            nameTextStyle: { color: pal.muted, fontSize: 10 },
            splitLine: { show: false },
            axisLabel: { color: pal.muted, fontSize: 10, formatter: "{value}%" },
          },
        ],
        series: [
          {
            name: "Count",
            type: "bar",
            data: rows.map((r) => r.count),
            itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderWidth: 1, borderRadius: [3, 3, 0, 0] },
          },
          {
            name: "Cumulative %",
            type: "line",
            yAxisIndex: 1,
            data: rows.map((r) => r.cum_percent),
            symbol: "circle",
            symbolSize: 6,
            lineStyle: { color: pal.danger, width: 2 },
            itemStyle: { color: pal.danger },
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              data: [pillMarkLine("y", 80, "80%", pal.amber, "end")],
            },
          },
        ],
      };
    },
    [rows, horizontal]
  );

  const paretoSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const totalCount = rows.reduce((acc, r) => acc + r.count, 0);
    const top = rows[0];
    const topPct = totalCount > 0 && top ? (top.count / totalCount) * 100 : 0;
    const topLabel = top ? (top.category.length > 10 ? `${top.category.slice(0, 9)}…` : top.category) : "*";
    const cum80 = rows.findIndex((r) => r.cum_percent >= 80);
    const cum80Cats = cum80 >= 0 ? cum80 + 1 : rows.length;
    return {
      heading: "Pareto Summary",
      rows: [
        { label: "Total Count (N)", value: String(totalCount) },
        { label: "Categories", value: String(rows.length) },
        { label: "Top Category", value: topLabel },
        { label: "Top %", value: `${topPct.toFixed(1)}%` },
        { label: "Cum 80% Cats", value: String(cum80Cats) },
      ],
    };
  }, [summaryStats, rows]);

  const totalCount = rows.reduce((acc, r) => acc + r.count, 0);
  const fmtPct = (v: number) => `${v.toFixed(1)}%`;
  const fmtCnt = (v: number) => (Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString());

  return (
    <div className="unified-report-plate" data-export-plate="true">
      <EChartBox buildOption={buildOption} height={computedHeight} filename="pareto-chart" summaryStats={paretoSummary} />
      {rows.length > 0 && (
        <div className="plate-bottom-table-wrap">
          {!horizontal ? (
            <table className="mt-table plate-bottom-table pareto-minitab-matrix">
              <thead>
                <tr>
                  <th>{variableName || "Category"}</th>
                  {rows.map((r) => (
                    <th key={r.category}>{r.category}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Count</td>
                  {rows.map((r) => (
                    <td key={r.category}>{fmtCnt(r.count)}</td>
                  ))}
                </tr>
                <tr>
                  <td>Percent</td>
                  {rows.map((r) => {
                    const pct = r.percent ?? (totalCount > 0 ? (r.count / totalCount) * 100 : 0);
                    return <td key={r.category}>{fmtPct(pct)}</td>;
                  })}
                </tr>
                <tr>
                  <td>Cum %</td>
                  {rows.map((r) => (
                    <td key={r.category}>{fmtPct(r.cum_percent)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          ) : (
            <>
              <div className="plate-bottom-table-hdr">Pareto Defect Distribution</div>
              <table className="mt-table plate-bottom-table">
                <thead>
                  <tr>
                    <th>{variableName || "Category"}</th>
                    <th>Count</th>
                    <th>Percent</th>
                    <th>Cum %</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const pct = r.percent ?? (totalCount > 0 ? (r.count / totalCount) * 100 : 0);
                    return (
                      <tr key={r.category}>
                        <td>{r.category}</td>
                        <td>{fmtCnt(r.count)}</td>
                        <td>{fmtPct(pct)}</td>
                        <td>{fmtPct(r.cum_percent)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const MultiParetoFacetSvg: React.FC<{
  variableName: string;
  byName: string;
  panels: { group: string; total: number; rows: { category: string; count: number; percent?: number; cum_percent: number }[] }[];
  sharedCategories: string[];
  sharedMaxCount: number;
}> = ({ variableName, byName, panels, sharedCategories, sharedMaxCount }) => {
  const nPanels = Math.max(1, panels.length);
  const nCols = nPanels <= 2 ? nPanels : nPanels <= 4 ? 2 : 3;
  const nRows = Math.ceil(nPanels / nCols);
  const dynamicHeight = Math.max(380, nRows * 255 + 65);

  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const catPalette = [
        pal.accent,
        pal.danger,
        pal.success,
        pal.amber,
        "#7C3AED",
        "#0284C7",
        "#DB2777",
        "#65A30D",
      ];
      const catColorMap = new Map<string, string>();
      sharedCategories.forEach((c, idx) => {
        catColorMap.set(c, catPalette[idx % catPalette.length]);
      });

      const grids: any[] = [];
      const xAxes: any[] = [];
      const yAxes: any[] = [];
      const series: any[] = [];
      const colSpanPct = 82 / nCols;
      const rowSpanPct = 74 / nRows;
      const yMaxNice = Math.max(1, Math.ceil(sharedMaxCount * 1.08));

      panels.forEach((panel, pi) => {
        const r = Math.floor(pi / nCols);
        const c = pi % nCols;
        const leftPct = 8 + c * (colSpanPct + 5);
        const topPct = 17 + r * (rowSpanPct + 9);
        const cats = panel.rows.map((row) => row.category);
        grids.push({
          show: true,
          borderColor: pal.border,
          borderWidth: 1,
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${colSpanPct - 5}%`,
          height: `${rowSpanPct - 11}%`,
        });
        xAxes.push({
          type: "category",
          gridIndex: pi,
          data: cats,
          name: `${byName} = ${panel.group}`,
          nameLocation: "middle",
          nameGap: 20,
          nameTextStyle: { color: pal.text, fontSize: 10.5, fontWeight: 600 },
          axisLabel: { color: pal.muted, fontSize: 9.5, interval: 0, rotate: cats.length > 6 ? 25 : 0 },
          axisLine: { lineStyle: { color: pal.border } },
        });
        yAxes.push(
          {
            type: "value",
            gridIndex: pi,
            min: 0,
            max: yMaxNice,
            name: c === 0 ? "Count" : "",
            nameTextStyle: { color: pal.muted, fontSize: 9.5 },
            splitLine: { lineStyle: { color: pal.grid } },
            axisLabel: { color: pal.muted, fontSize: 9.5 },
          },
          {
            type: "value",
            gridIndex: pi,
            min: 0,
            max: 100,
            name: c === nCols - 1 || pi === panels.length - 1 ? "Cum %" : "",
            nameTextStyle: { color: pal.muted, fontSize: 9.5 },
            splitLine: { show: false },
            axisLabel: { color: pal.muted, fontSize: 9, formatter: "{value}%" },
          }
        );

        series.push({
          name: `${panel.group} Count`,
          type: "bar",
          xAxisIndex: pi,
          yAxisIndex: pi * 2,
          data: panel.rows.map((row) => ({
            value: row.count,
            itemStyle: {
              color: catColorMap.get(row.category) ?? pal.bar,
              borderRadius: [2, 2, 0, 0],
            },
          })),
        });
        series.push({
          name: `${panel.group} Cum %`,
          type: "line",
          xAxisIndex: pi,
          yAxisIndex: pi * 2 + 1,
          data: panel.rows.map((row) => Number(row.cum_percent.toFixed(1))),
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { color: pal.danger, width: 1.8 },
          itemStyle: { color: pal.danger },
        });
      });

      return {
        title: {
          text: `Pareto Chart of ${variableName} by ${byName}`,
          left: "center",
          top: 6,
          textStyle: { fontSize: 13.5, fontWeight: 600, color: pal.text },
        },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const sName = String(first?.seriesName || "");
            const panel = panels.find((p) => sName.startsWith(`${p.group} `));
            const row = panel?.rows[first?.dataIndex ?? -1];
            if (!panel || !row) return formatAxisSeriesTooltip(par);
            const pctVal = row.percent ?? (panel.total > 0 ? (row.count / panel.total) * 100 : 0);
            return formatTooltipCard(
              `${panel.group} — ${row.category}`,
              [
                { label: "Count", value: formatTooltipVal(row.count, 2), color: pal.bar, bold: true },
                { label: "Share %", value: `${pctVal.toFixed(1)}%` },
                { label: "Cumulative %", value: `${row.cum_percent.toFixed(1)}%`, color: pal.danger, bold: true },
              ],
              `Group Total N = ${panel.total}`
            );
          },
        },
        grid: grids,
        xAxis: xAxes,
        yAxis: yAxes,
        series,
      };
    },
    [panels, sharedCategories, sharedMaxCount, variableName, byName, nCols, nRows]
  );

  const summarySpec = useMemo<SummaryStatsSpec>(() => {
    const grandTotal = panels.reduce((acc, p) => acc + p.total, 0);
    const highestPanel = panels.slice().sort((a, b) => b.total - a.total)[0];
    return {
      heading: "Multi-Pareto Summary",
      rows: [
        { label: "Total Count (N)", value: String(grandTotal) },
        { label: `${byName} Panels`, value: String(panels.length) },
        { label: "Categories", value: String(sharedCategories.length) },
        { label: "Largest Group", value: highestPanel ? `${highestPanel.group} (${highestPanel.total})` : "*" },
      ],
    };
  }, [panels, sharedCategories, byName]);

  const fmtPct = (v: number) => `${v.toFixed(1)}%`;
  const fmtCnt = (v: number) => (Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString());

  return (
    <div className="unified-report-plate" data-export-plate="true">
      <EChartBox buildOption={buildOption} height={dynamicHeight} filename="multi-pareto-chart" summaryStats={summarySpec} />
      <div className="plate-bottom-table-wrap">
        <div className="plate-bottom-table-hdr">
          Multi-Pareto Data — {variableName} by {byName}
        </div>
        <table className="mt-table plate-bottom-table">
          <thead>
            <tr>
              <th>{byName}</th>
              <th>{variableName}</th>
              <th>Count</th>
              <th>Percent</th>
              <th>Cum %</th>
            </tr>
          </thead>
          <tbody>
            {panels.flatMap((panel) =>
              panel.rows.map((row, idx) => {
                const pct = row.percent ?? (panel.total > 0 ? (row.count / panel.total) * 100 : 0);
                return (
                  <tr key={`${panel.group}-${row.category}-${idx}`}>
                    <td>{idx === 0 ? panel.group : ""}</td>
                    <td>{row.category}</td>
                    <td>{fmtCnt(row.count)}</td>
                    <td>{fmtPct(pct)}</td>
                    <td>{fmtPct(row.cum_percent)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. GAGE R&R 6-PANEL SUITE
 * ==========================================================================*/

export const GageRRSixPanelSvg: React.FC<{
  components: { source: string; pct_contribution: number; pct_study_var: number }[];
  charts: {
    r_chart: { cl: number; ucl: number; lcl: number };
    xbar_chart: { cl: number; ucl: number; lcl: number };
    by_operator: {
      operator: string;
      parts: string[];
      cell_means: number[];
      cell_ranges: number[];
      operator_mean: number;
    }[];
    by_part: { part: string; mean: number; values: number[] }[];
  };
  ndc?: number;
}> = ({ components, charts, ndc }) => {
  const grrRef = useRef<HTMLDivElement | null>(null);
  const [grrWidth, setGrrWidth] = useState(980);

  useEffect(() => {
    const el = grrRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setGrrWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gridCols = grrWidth >= 960 ? 3 : grrWidth >= 600 ? 2 : 1;
  const subPanelW = Math.max(240, Math.floor(grrWidth / gridCols) - 24);
  const panelHeight = gridCols === 1 ? 250 : 235;

  const barComp = components.filter((c) => c.source !== "Total Variation");
  const compNames = barComp.map((c) => c.source.trim());

  const opLabels: string[] = [];
  const rVals: number[] = [];
  const xVals: number[] = [];
  charts.by_operator.forEach((op) => {
    op.parts.forEach((pt, idx) => {
      opLabels.push(`${op.operator}:${pt}`);
      rVals.push(op.cell_ranges[idx]);
      xVals.push(op.cell_means[idx]);
    });
  });

  const buildCompOption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const axisCfg = computeSmartCategoryAxis(compNames, w || subPanelW);
      return {
        title: { text: "Components of Variation", left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: 12, top: 34, bottom: Math.max(axisCfg.bottomMargin, 38), containLabel: true },
        legend: { top: 4, right: 8, textStyle: { color: pal.muted, fontSize: 9.5 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Source: ${f.axisValueLabel || f.name}`,
              valueDigits: 2,
              unit: "%",
            }),
        },
        xAxis: { type: "category", data: compNames, axisLabel: { color: pal.muted, fontSize: 9, rotate: axisCfg.rotate || 15, interval: 0, hideOverlap: true } },
        yAxis: { type: "value", min: 0, max: 100, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
        series: [
          { name: "%Contrib", type: "bar", data: barComp.map((c) => Number(c.pct_contribution.toFixed(2))), itemStyle: { color: pal.accent, borderRadius: [2, 2, 0, 0] } },
          { name: "%StudyVar", type: "bar", data: barComp.map((c) => Number(c.pct_study_var.toFixed(2))), itemStyle: { color: pal.amber, borderRadius: [2, 2, 0, 0] } },
        ],
      };
    },
    [barComp, compNames, subPanelW]
  );

  const buildROption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const uclLbl = `UCL=${fmtNum(charts.r_chart.ucl)}`;
      const clLbl = `CL=${fmtNum(charts.r_chart.cl)}`;
      const axisCfg = computeSmartCategoryAxis(opLabels, w || subPanelW);
      return {
        title: { text: `R Chart by Operator (R̄ = ${fmtNum(charts.r_chart.cl)})`, left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: computeRightMarginForPills([uclLbl, clLbl]), top: 32, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Part × Operator: ${f.axisValueLabel || f.name}`,
              extraRows: (list) => {
                const v = list[0] ? Number(list[0].value?.value ?? list[0].value) : NaN;
                const ooc = Number.isFinite(v) && (v > charts.r_chart.ucl || v < charts.r_chart.lcl);
                return [
                  { label: "UCL / CL / LCL", value: `${fmtNum(charts.r_chart.ucl)} / ${fmtNum(charts.r_chart.cl)} / ${fmtNum(charts.r_chart.lcl)}` },
                  ...(ooc ? [{ label: "Status", value: "OUT OF CONTROL", color: pal.danger, bold: true }] : []),
                ];
              },
            }),
        },
        xAxis: { type: "category", data: opLabels, axisLabel: { color: pal.muted, fontSize: 9, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...rVals, charts.r_chart.ucl, charts.r_chart.cl, charts.r_chart.lcl], 0.12, true),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 9.5 },
        },
        series: [
          {
            name: "Range",
            type: "line",
            data: rVals.map((v) =>
              v > charts.r_chart.ucl || v < charts.r_chart.lcl
                ? { value: v, symbolSize: 8, itemStyle: { color: pal.danger, shadowBlur: 10, shadowColor: "rgba(239,68,68,0.8)" } }
                : v
            ),
            lineStyle: { color: pal.accent, width: 1.8 },
            itemStyle: { color: pal.accent },
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              data: [
                pillMarkLine("y", charts.r_chart.ucl, uclLbl, pal.danger),
                pillMarkLine("y", charts.r_chart.cl, clLbl, pal.success),
              ],
            },
          },
        ],
      };
    },
    [charts.r_chart, opLabels, rVals, subPanelW]
  );

  const buildXbarOption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const uclLbl = `UCL=${fmtNum(charts.xbar_chart.ucl)}`;
      const clLbl = `CL=${fmtNum(charts.xbar_chart.cl)}`;
      const lclLbl = `LCL=${fmtNum(charts.xbar_chart.lcl)}`;
      const axisCfg = computeSmartCategoryAxis(opLabels, w || subPanelW);
      return {
        title: { text: `Xbar Chart by Operator (X̄ = ${fmtNum(charts.xbar_chart.cl)})`, left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: computeRightMarginForPills([uclLbl, clLbl, lclLbl]), top: 32, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Part × Operator: ${f.axisValueLabel || f.name}`,
              extraRows: (list) => {
                const v = list[0] ? Number(list[0].value?.value ?? list[0].value) : NaN;
                const ooc = Number.isFinite(v) && (v > charts.xbar_chart.ucl || v < charts.xbar_chart.lcl);
                return [
                  { label: "UCL / CL / LCL", value: `${fmtNum(charts.xbar_chart.ucl)} / ${fmtNum(charts.xbar_chart.cl)} / ${fmtNum(charts.xbar_chart.lcl)}` },
                  ...(ooc ? [{ label: "Status", value: "OUT OF CONTROL", color: pal.danger, bold: true }] : []),
                ];
              },
            }),
        },
        xAxis: { type: "category", data: opLabels, axisLabel: { color: pal.muted, fontSize: 9, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...xVals, charts.xbar_chart.ucl, charts.xbar_chart.cl, charts.xbar_chart.lcl], 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 9.5 },
        },
        series: [
          {
            name: "Mean",
            type: "line",
            data: xVals,
            lineStyle: { color: pal.accent, width: 1.8 },
            itemStyle: { color: pal.accent },
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              data: [
                pillMarkLine("y", charts.xbar_chart.ucl, uclLbl, pal.danger),
                pillMarkLine("y", charts.xbar_chart.cl, clLbl, pal.success),
                pillMarkLine("y", charts.xbar_chart.lcl, lclLbl, pal.danger),
              ],
            },
          },
        ],
      };
    },
    [charts.xbar_chart, opLabels, xVals, subPanelW]
  );

  const buildByPartOption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const pts: [string, number][] = [];
      charts.by_part.forEach((bp) => bp.values.forEach((v) => pts.push([bp.part, v])));
      const partLabels = charts.by_part.map((b) => b.part);
      const axisCfg = computeSmartCategoryAxis(partLabels, w || subPanelW);
      return {
        title: { text: "Measurements by Part", left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: 14, top: 30, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const part = Array.isArray(par.value) ? String(par.value[0]) : String(par.name || "");
            const val = Array.isArray(par.value) ? Number(par.value[1]) : Number(par.value);
            const bp = charts.by_part.find((b) => b.part === part);
            return formatTooltipCard(`Part: ${part}`, [
              { label: par.seriesName || "Measurement", value: formatTooltipVal(val, 4), color: par.color, bold: true },
              ...(bp
                ? [
                    { label: "Part Mean", value: formatTooltipVal(bp.mean, 4) },
                    { label: "Replicates (n)", value: bp.values.length },
                  ]
                : []),
            ]);
          },
        },
        xAxis: { type: "category", data: partLabels, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds(pts.map((p) => p[1]), 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 9.5 },
        },
        series: [
          { name: "Observations", type: "scatter", data: pts, symbolSize: 5.5, itemStyle: { color: pal.muted, opacity: 0.7 } },
          { name: "Part Mean", type: "line", data: charts.by_part.map((b) => b.mean), symbolSize: 7, lineStyle: { color: pal.accent, width: 1.8 }, itemStyle: { color: pal.accent } },
        ],
      };
    },
    [charts.by_part, subPanelW]
  );

  const buildByOpOption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const ops = charts.by_operator.map((o) => o.operator);
      const axisCfg = computeSmartCategoryAxis(ops, w || subPanelW);
      return {
        title: { text: "Measurements by Operator", left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: 14, top: 30, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Operator: ${f.axisValueLabel || f.name}`,
            }),
        },
        xAxis: { type: "category", data: ops, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds(charts.by_operator.map((o) => o.operator_mean), 0.18),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 9.5 },
        },
        series: [
          {
            name: "Operator Mean",
            type: "line",
            data: charts.by_operator.map((o) => o.operator_mean),
            symbolSize: 8,
            lineStyle: { color: pal.accent, width: 2 },
            itemStyle: { color: pal.accent },
          },
        ],
      };
    },
    [charts.by_operator, subPanelW]
  );

  const buildInterOption = useCallback(
    (pal: ChartThemePalette, w: number): EChartsOption => {
      const colors = [pal.accent, pal.danger, pal.success, pal.amber, "#8b5cf6"];
      const partLabels = charts.by_operator[0]?.parts ?? [];
      const axisCfg = computeSmartCategoryAxis(partLabels, w || subPanelW);
      return {
        title: { text: "Part * Operator Interaction", left: 8, top: 4, textStyle: { fontSize: 11.5, fontWeight: 600, color: pal.text } },
        grid: { left: 14, right: 14, top: 34, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 4, right: 8, textStyle: { color: pal.muted, fontSize: 9 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Part: ${f.axisValueLabel || f.name}`,
              subheader: () => "Cell Mean by Operator",
            }),
        },
        xAxis: { type: "category", data: partLabels, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds(charts.by_operator.flatMap((o) => o.cell_means), 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 9.5 },
        },
        series: charts.by_operator.map((op, i) => ({
          name: op.operator,
          type: "line",
          data: op.cell_means,
          symbolSize: 6,
          lineStyle: { color: colors[i % colors.length], width: 1.8 },
          itemStyle: { color: colors[i % colors.length] },
        })),
      };
    },
    [charts.by_operator, subPanelW]
  );

  const totalGrr = components.find((c) => /total\s*gage/i.test(c.source));
  const repeatComp = components.find((c) => /repeatability/i.test(c.source));
  const reproComp = components.find((c) => /reproducibility/i.test(c.source));
  const partComp = components.find((c) => /part-to-part|part to part/i.test(c.source));
  const grrSv = totalGrr?.pct_study_var;
  const grrStatus =
    grrSv == null ? "neutral" : grrSv < 10 ? "good" : grrSv <= 30 ? "warn" : "bad";

  return (
    <div className="grr-report-plate" data-export-plate="true">
      <div className="grr-summary-callout">
        <span className="grr-summary-title">Gage R&amp;R Study Summary</span>
        {grrSv != null && (
          <span className={`grr-stat-pill tone-${grrStatus}`}>
            %Study Var (Total GRR): <b>{grrSv.toFixed(2)}%</b>
          </span>
        )}
        {totalGrr && (
          <span className="grr-stat-pill">
            %Contribution: <b>{totalGrr.pct_contribution.toFixed(2)}%</b>
          </span>
        )}
        {repeatComp && (
          <span className="grr-stat-pill">
            Repeatability: <b>{repeatComp.pct_study_var.toFixed(1)}%</b>
          </span>
        )}
        {reproComp && (
          <span className="grr-stat-pill">
            Reproducibility: <b>{reproComp.pct_study_var.toFixed(1)}%</b>
          </span>
        )}
        {partComp && (
          <span className="grr-stat-pill">
            Part-to-Part: <b>{partComp.pct_study_var.toFixed(1)}%</b>
          </span>
        )}
        {ndc != null && (
          <span className={`grr-stat-pill tone-${ndc >= 5 ? "good" : "warn"}`}>
            ndc: <b>{ndc}</b>
          </span>
        )}
      </div>
      <div
        ref={grrRef}
        className="grr-grid"
        style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
      >
        <div className="panel-box"><EChartBox buildOption={buildCompOption} height={panelHeight} filename="grr-components" zoomable={false} compact /></div>
        <div className="panel-box"><EChartBox buildOption={buildByPartOption} height={panelHeight} filename="grr-by-part" zoomable={false} compact /></div>
        <div className="panel-box"><EChartBox buildOption={buildROption} height={panelHeight} filename="grr-r-chart" zoomable={false} compact /></div>
        <div className="panel-box"><EChartBox buildOption={buildByOpOption} height={panelHeight} filename="grr-by-operator" zoomable={false} compact /></div>
        <div className="panel-box"><EChartBox buildOption={buildXbarOption} height={panelHeight} filename="grr-xbar-chart" zoomable={false} compact /></div>
        <div className="panel-box"><EChartBox buildOption={buildInterOption} height={panelHeight} filename="grr-interaction" zoomable={false} compact /></div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. CUSUM & DOE CHARTS
 * ==========================================================================*/

export const CusumChartSvg: React.FC<{
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  points: number[];
  cPlus: number[];
  cMinusNeg: number[];
  ucl: number;
  lcl: number;
  violations: Violation[];
}> = ({ title, subtitle, summaryStats, points, cPlus, cMinusNeg, ucl, lcl }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      let activeIdx = points.map((_, i) => i);
      if (points.length > 5000) {
        const { xs } = lttbDownsampleXY(activeIdx, cPlus, 1800);
        const kept = new Set<number>(xs.map((x) => Math.round(x)));
        for (let i = 0; i < points.length; i += 1) {
          if (cPlus[i] > ucl || cMinusNeg[i] < lcl) kept.add(i);
        }
        activeIdx = Array.from(kept).sort((a, b) => a - b);
      }

      const xLabels = activeIdx.map((i) => String(points[i] ?? i + 1));
      const hLbl = `H=${fmtNum(ucl)}`;
      const negHLbl = `-H=${fmtNum(lcl)}`;
      const axisCfg = computeSmartCategoryAxis(xLabels, containerWidth);
      const rightMargin = computeRightMarginForPills([hLbl, "CL=0", negHLbl]);
      const bottomMargin = points.length > 60 ? Math.max(axisCfg.bottomMargin, 52) : axisCfg.bottomMargin;

      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: rightMargin, top: 40, bottom: bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => `Point / Subgroup ${f.axisValueLabel || f.name}`,
              extraRows: (list) => {
                const cp = Number(list[0]?.value?.value ?? list[0]?.value);
                const cm = Number(list[1]?.value?.value ?? list[1]?.value);
                const signal =
                  (Number.isFinite(cp) && cp > ucl) || (Number.isFinite(cm) && cm < lcl);
                return [
                  { label: "Limits (+H / -H)", value: `+${fmtNum(ucl)} / ${fmtNum(lcl)}` },
                  ...(signal ? [{ label: "Signal", value: "SHIFT DETECTED", color: pal.danger, bold: true }] : []),
                ];
              },
            }),
        },
        xAxis: {
          type: "category",
          data: xLabels,
          axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...cPlus, ...cMinusNeg, ucl, lcl, 0], 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series: [
          {
            name: "CUSUM+",
            type: "line",
            data: activeIdx.map((i) => {
              const v = cPlus[i];
              return v > ucl
                ? {
                    value: v,
                    symbol: "diamond",
                    symbolSize: 9.5,
                    itemStyle: { color: pal.danger, borderColor: "#ffffff", borderWidth: 1.4, shadowBlur: 10, shadowColor: "rgba(220,38,38,0.8)" },
                    label: { show: true, formatter: "1", position: "top", color: pal.danger, fontSize: 9.5, fontWeight: 700 },
                  }
                : v;
            }),
            lineStyle: { color: pal.accent, width: 2 },
            itemStyle: { color: pal.accent },
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              data: [
                pillMarkLine("y", ucl, hLbl, pal.danger),
                pillMarkLine("y", 0, "CL=0", pal.success),
                pillMarkLine("y", lcl, negHLbl, pal.danger),
              ],
            },
          },
          {
            name: "CUSUM-",
            type: "line",
            data: activeIdx.map((i) => {
              const v = cMinusNeg[i];
              return v < lcl
                ? {
                    value: v,
                    symbol: "diamond",
                    symbolSize: 9.5,
                    itemStyle: { color: pal.danger, borderColor: "#ffffff", borderWidth: 1.4, shadowBlur: 10, shadowColor: "rgba(220,38,38,0.8)" },
                    label: { show: true, formatter: "1", position: "bottom", color: pal.danger, fontSize: 9.5, fontWeight: 700 },
                  }
                : v;
            }),
            lineStyle: { color: pal.amber, width: 2 },
            itemStyle: { color: pal.amber },
          },
        ],
      };
    },
    [title, points, cPlus, cMinusNeg, ucl, lcl]
  );

  const cusumSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const oocCount = cPlus.filter((v, idx) => v > ucl || cMinusNeg[idx] < lcl).length;
    return {
      heading: "CUSUM Summary",
      rows: [
        { label: "Points", value: String(points.length) },
        { label: "Decision H", value: fmtNum(ucl, 4) },
        { label: "-H Limit", value: fmtNum(lcl, 4) },
        { label: "Signals", value: String(oocCount), tone: oocCount > 0 ? "bad" : "good" },
      ],
    };
  }, [summaryStats, points.length, cPlus, cMinusNeg, ucl, lcl]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={points.length > 60 ? 390 : 380}
      pointCount={points.length}
      filename={title}
      subtitle={subtitle}
      summaryStats={cusumSummary}
    />
  );
};

export const DoeParetoEffectsSvg: React.FC<{
  metric: string;
  criticalLine: number | null;
  bars: { term: string; magnitude: number }[];
  summaryStats?: SummaryStatsSpec;
}> = ({ metric, criticalLine, bars, summaryStats }) => {
  const ordered = bars.slice().reverse();
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => ({
      title: { text: `Pareto Chart of Effects (${metric})`, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      grid: { left: 16, right: 32, top: 38, bottom: 28, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const b = ordered[first?.dataIndex ?? -1];
          if (!b) return formatAxisSeriesTooltip(par);
          const isSig = criticalLine != null && b.magnitude >= criticalLine;
          return formatTooltipCard(
            b.term,
            [
              { label: metric, value: formatTooltipVal(b.magnitude, 4), color: pal.bar, bold: true },
              ...(criticalLine != null
                ? [
                    { label: "Critical Line (α=0.05)", value: formatTooltipVal(criticalLine, 3) },
                    {
                      label: "Significance",
                      value: isSig ? "Significant" : "Not Significant",
                      color: isSig ? pal.danger : pal.muted,
                      bold: isSig,
                    },
                  ]
                : []),
            ]
          );
        },
      },
      xAxis: { type: "value", min: 0, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "category", data: ordered.map((b) => b.term), axisLabel: { color: pal.text, fontSize: 10, width: 150, overflow: "truncate" } },
      series: [
        {
          name: metric,
          type: "bar",
          data: ordered.map((b) => b.magnitude),
          itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderRadius: [0, 3, 3, 0] },
          markLine:
            criticalLine != null
              ? { silent: true, symbol: ["none", "none"], data: [pillMarkLine("x", criticalLine, `Crit=${fmtNum(criticalLine, 2)}`, pal.danger, "insideEndTop")] }
              : undefined,
        },
      ],
    }),
    [metric, criticalLine, ordered]
  );

  const doeParetoSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const topTerm = bars[0]?.term ?? "*";
    const sigCount = criticalLine != null ? bars.filter((b) => b.magnitude >= criticalLine).length : 0;
    return {
      heading: "Effects Summary",
      rows: [
        { label: "Metric", value: metric },
        { label: "Terms", value: String(bars.length) },
        { label: "Top Term", value: topTerm.length > 10 ? `${topTerm.slice(0, 9)}…` : topTerm },
        { label: "Crit Line", value: criticalLine != null ? fmtNum(criticalLine, 3) : "*" },
        { label: "Significant", value: String(sigCount), tone: sigCount > 0 ? "good" : "neutral" },
      ],
    };
  }, [summaryStats, metric, criticalLine, bars]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={Math.max(computeHorizontalBarHeight(bars.length), 360)}
      filename="doe-pareto-effects"
      zoomable={false}
      summaryStats={doeParetoSummary}
    />
  );
};

export const DoeMainEffectsSvg: React.FC<{
  mainEffects: {
    factor: string;
    low_level: number;
    high_level: number;
    low_mean: number | null;
    high_mean: number | null;
  }[];
  summaryStats?: SummaryStatsSpec;
}> = ({ mainEffects, summaryStats }) => {
  const valid = mainEffects.filter((m) => m.low_mean != null && m.high_mean != null);
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const colors = [pal.accent, pal.success, pal.amber, pal.danger, "#8b5cf6"];
      const xLabels = valid.flatMap((m) => [`${m.factor}: ${fmtNum(m.low_level, 2)}`, `${m.factor}: ${fmtNum(m.high_level, 2)}`]);
      const axisCfg = computeSmartCategoryAxis(xLabels, containerWidth);
      return {
        title: { text: "Main Effects Plot (Fitted Means)", left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 38, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const factorIdx = Math.floor((first?.dataIndex ?? 0) / 2);
            const eff = valid[factorIdx];
            const delta =
              eff && eff.high_mean != null && eff.low_mean != null
                ? eff.high_mean - eff.low_mean
                : null;
            return formatAxisSeriesTooltip(par, {
              header: (f) => f.axisValueLabel || f.name,
              extraRows: () =>
                delta !== null && Number.isFinite(delta)
                  ? [{ label: "Effect (High - Low)", value: formatTooltipVal(delta, 4) }]
                  : [],
            });
          },
        },
        xAxis: { type: "category", data: xLabels, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds(valid.flatMap((m) => [m.low_mean, m.high_mean]), 0.14),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series: valid.map((m, idx) => {
          const arr: (number | null)[] = Array(valid.length * 2).fill(null);
          arr[idx * 2] = m.low_mean;
          arr[idx * 2 + 1] = m.high_mean;
          return {
            name: m.factor,
            type: "line",
            data: arr,
            symbolSize: 8,
            connectNulls: true,
            lineStyle: { color: colors[idx % colors.length], width: 2 },
            itemStyle: { color: colors[idx % colors.length] },
          };
        }),
      };
    },
    [valid]
  );

  const mainEffectsSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const deltas = valid.map((m) => ({
      factor: m.factor,
      delta: Math.abs((m.high_mean as number) - (m.low_mean as number)),
    }));
    deltas.sort((a, b) => b.delta - a.delta);
    const allMeans = valid.flatMap((m) => [m.low_mean as number, m.high_mean as number]);
    const grandMean = allMeans.reduce((a, b) => a + b, 0) / Math.max(1, allMeans.length);
    const topF = deltas[0]?.factor ?? "*";
    return {
      heading: "Main Effects",
      rows: [
        { label: "Factors", value: String(valid.length) },
        { label: "Grand Mean", value: fmtNum(grandMean, 4) },
        { label: "Top Factor", value: topF.length > 10 ? `${topF.slice(0, 9)}…` : topF },
        { label: "Max |Effect|", value: fmtNum(deltas[0]?.delta ?? 0, 4) },
      ],
    };
  }, [summaryStats, valid]);

  return <EChartBox buildOption={buildOption} height={360} filename="doe-main-effects" zoomable={false} summaryStats={mainEffectsSummary} />;
};

export const TaguchiMainEffectsSvg: React.FC<{
  title?: string;
  yAxisName?: string;
  metric: "mean_snr" | "mean_response";
  grandMean?: number | null;
  responseTable: {
    factor: string;
    delta_snr?: number;
    delta_mean?: number;
    levels: { level: string; mean_snr: number; mean_response: number }[];
  }[];
}> = ({ title, yAxisName, metric, grandMean, responseTable }) => {
  const valid = useMemo(
    () => (responseTable ?? []).filter((f) => Array.isArray(f.levels) && f.levels.length >= 2),
    [responseTable]
  );
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const colors = [pal.accent, pal.success, pal.amber, pal.danger, "#8b5cf6", "#06b6d4", "#ec4899"];
      const xLabels: string[] = [];
      const offsets: number[] = [];
      valid.forEach((f) => {
        offsets.push(xLabels.length);
        f.levels.forEach((lv) => {
          xLabels.push(`${f.factor}:${lv.level}`);
        });
      });
      const axisCfg = computeSmartCategoryAxis(xLabels, containerWidth);
      const allVals = valid.flatMap((f) => f.levels.map((lv) => lv[metric]));
      const seriesList = valid.map((f, idx) => {
        const arr: (number | null)[] = Array(xLabels.length).fill(null);
        const start = offsets[idx];
        f.levels.forEach((lv, li) => {
          arr[start + li] = lv[metric];
        });
        return {
          name: f.factor,
          type: "line" as const,
          data: arr,
          symbolSize: 8,
          connectNulls: true,
          lineStyle: { color: colors[idx % colors.length], width: 2 },
          itemStyle: { color: colors[idx % colors.length] },
          ...(idx === 0 && grandMean != null && Number.isFinite(grandMean)
            ? {
                markLine: {
                  silent: true,
                  symbol: ["none", "none"],
                  lineStyle: { type: "dashed" as const, color: pal.muted, width: 1.3 },
                  label: { formatter: `Mean: ${fmtNum(grandMean, 2)}`, color: pal.muted, fontSize: 10 },
                  data: [{ yAxis: grandMean }],
                },
              }
            : {}),
        };
      });

      return {
        title: {
          text: title ?? (metric === "mean_snr" ? "Main Effects Plot for SN Ratios" : "Main Effects Plot for Means"),
          left: 10,
          top: 6,
          textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
        },
        grid: { left: 16, right: 20, top: 38, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              header: (f) => f.axisValueLabel || f.name,
            }),
        },
        xAxis: {
          type: "category",
          data: xLabels,
          axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          name: yAxisName ?? (metric === "mean_snr" ? "Mean S/N (dB)" : "Mean Response"),
          nameTextStyle: { color: pal.muted, fontSize: 10 },
          scale: true,
          ...computeTightBounds(allVals, 0.14),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series: seriesList,
      };
    },
    [valid, metric, title, yAxisName, grandMean]
  );

  const summary = useMemo<SummaryStatsSpec>(() => {
    const isSnr = metric === "mean_snr";
    const deltas = valid.map((f) => ({
      factor: f.factor,
      delta: isSnr ? (f.delta_snr ?? 0) : (f.delta_mean ?? 0),
    }));
    deltas.sort((a, b) => b.delta - a.delta);
    const topF = deltas[0]?.factor ?? "*";
    return {
      heading: isSnr ? "S/N Main Effects" : "Means Main Effects",
      rows: [
        { label: "Factors", value: String(valid.length) },
        ...(grandMean != null && Number.isFinite(grandMean) ? [{ label: "Grand Mean", value: fmtNum(grandMean, 3) }] : []),
        { label: "Rank 1", value: topF.length > 10 ? `${topF.slice(0, 9)}…` : topF },
        { label: "Max Delta", value: fmtNum(deltas[0]?.delta ?? 0, 3) },
      ],
    };
  }, [valid, metric, grandMean]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={320}
      filename={metric === "mean_snr" ? "taguchi-main-effects-snr" : "taguchi-main-effects-means"}
      zoomable={false}
      summaryStats={summary}
    />
  );
};

/* ============================================================================
 * 9. EXPANDED STAT MENU CHARTS (FITTED LINE, TIME SERIES, CCF/ACF, OC, WEIBULL, MV)
 * ==========================================================================*/

export const FittedLineChartSvg: React.FC<{
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  xName: string;
  yName: string;
  points: { x: number[]; y: number[] };
  curve: { x: number[]; fit: number[]; ci_low?: number[]; ci_high?: number[]; pi_low?: number[]; pi_high?: number[] };
  rSq?: number;
  width?: number;
  height?: number;
}> = ({ title, subtitle, summaryStats, xName, yName, points, curve, rSq, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const series: any[] = [];
      if (curve.ci_low && curve.ci_high) {
        const poly = [
          ...curve.x.map((x, i) => [x, curve.ci_low![i]]),
          ...curve.x.slice().reverse().map((x, i) => [x, curve.ci_high![curve.x.length - 1 - i]]),
        ];
        series.push({
          name: "95% CI",
          type: "custom",
          silent: true,
          encode: { x: -1, y: -1 },
          renderItem: (_params: any, api: any) => {
            if (_params.dataIndex !== 0) return null;
            return {
              type: "polygon",
              shape: { points: poly.map((pt) => api.coord(pt)) },
              style: { fill: "rgba(37, 99, 235, 0.12)" },
            };
          },
          data: [0],
        });
      }
      if (curve.pi_low && curve.pi_high) {
        series.push(
          { name: "95% PI Low", type: "line", symbol: "none", data: curve.x.map((x, i) => [x, curve.pi_low![i]]), lineStyle: { color: pal.muted, type: "dotted", width: 1.2 } },
          { name: "95% PI High", type: "line", symbol: "none", data: curve.x.map((x, i) => [x, curve.pi_high![i]]), lineStyle: { color: pal.muted, type: "dotted", width: 1.2 } }
        );
      }

      const scatterXY = points.x.length > 5000 ? lttbDownsampleXY(points.x, points.y, 2000) : { xs: points.x, ys: points.y };
      series.push(
        { name: "Regression Fit", type: "line", smooth: true, symbol: "none", data: curve.x.map((x, i) => [x, curve.fit[i]]), lineStyle: { color: pal.danger, width: 2.2 } },
        { name: "Observations", type: "scatter", symbolSize: points.x.length > 5000 ? 4 : 7, data: scatterXY.xs.map((x, i) => [x, scatterXY.ys[i]]), itemStyle: { color: pal.accent, opacity: 0.9 } }
      );

      return {
        title: {
          text: `${title}${rSq !== undefined ? `  (R² = ${rSq.toFixed(1)}%)` : ""}`,
          left: 10,
          top: 6,
          textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
        },
        grid: { left: 18, right: 24, top: 40, bottom: 38, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const [x, y] = extractTooltipXY(par);
            if (x === null || y === null) return "";
            const sub = rSq !== undefined ? `Model R² = ${rSq.toFixed(1)}%` : undefined;
            if (par.seriesName === "Observations") {
              return formatTooltipCard(
                "Observation",
                [
                  { label: xName, value: formatTooltipVal(x, 4) },
                  { label: yName, value: formatTooltipVal(y, 4), color: pal.accent, bold: true },
                ],
                sub
              );
            }
            let nearestIdx = -1;
            let bestDist = Infinity;
            for (let i = 0; i < curve.x.length; i += 1) {
              const d = Math.abs(curve.x[i] - x);
              if (d < bestDist) {
                bestDist = d;
                nearestIdx = i;
              }
            }
            const rows: { label: string; value: string | number; color?: string; bold?: boolean }[] = [
              { label: xName, value: formatTooltipVal(x, 4) },
            ];
            if (nearestIdx >= 0) {
              rows.push({ label: "Fit", value: formatTooltipVal(curve.fit[nearestIdx], 4), color: pal.danger, bold: true });
              if (curve.ci_low && curve.ci_high) {
                rows.push({
                  label: "95% CI",
                  value: `[${formatTooltipVal(curve.ci_low[nearestIdx], 4)}, ${formatTooltipVal(curve.ci_high[nearestIdx], 4)}]`,
                });
              }
              if (curve.pi_low && curve.pi_high) {
                rows.push({
                  label: "95% PI",
                  value: `[${formatTooltipVal(curve.pi_low[nearestIdx], 4)}, ${formatTooltipVal(curve.pi_high[nearestIdx], 4)}]`,
                });
              }
            } else {
              rows.push({ label: par.seriesName || yName, value: formatTooltipVal(y, 4), bold: true });
            }
            return formatTooltipCard(par.seriesName || "Fitted Curve", rows, sub);
          },
        },
        xAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...points.x, ...curve.x], 0.06),
          name: xName,
          nameLocation: "middle",
          nameGap: 24,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([
            ...points.y,
            ...curve.fit,
            ...(curve.ci_low ?? []),
            ...(curve.ci_high ?? []),
            ...(curve.pi_low ?? []),
            ...(curve.pi_high ?? []),
          ], 0.1),
          name: yName,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series,
      };
    },
    [title, xName, yName, points, curve, rSq]
  );

  const fittedSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const reg = computePearsonStats(points.x, points.y);
    return {
      heading: "Regression Fit",
      rows: [
        { label: "Pearson r", value: reg ? fmtStat(reg.r, 4) : "*" },
        { label: "P-Value", value: reg ? fmtStat(reg.pValue, 4) : "*", tone: reg && reg.pValue < 0.05 ? "good" : "neutral" },
        { label: "R-Sq", value: rSq !== undefined ? `${rSq.toFixed(1)}%` : reg ? `${(reg.rSq * 100).toFixed(1)}%` : "*" },
        { label: "R-Sq (adj)", value: reg ? `${(reg.rSqAdj * 100).toFixed(1)}%` : "*" },
        { label: "S", value: reg ? fmtStat(reg.s, 4) : "*" },
        { label: "N", value: String(reg?.n ?? points.x.length) },
      ],
    };
  }, [summaryStats, points.x, points.y, rSq]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={height}
      pointCount={points.x.length}
      filename={title}
      subtitle={subtitle}
      summaryStats={fittedSummary}
    />
  );
};

export const TimeSeriesOverlaySvg: React.FC<{
  title: string;
  time: number[];
  actual: number[];
  fitted?: (number | null)[];
  forecastTime?: number[];
  forecasts?: number[];
  medianLine?: number;
  mape?: number | null;
  mad?: number | null;
  yLabel?: string;
  summaryStats?: SummaryStatsSpec;
  width?: number;
  height?: number;
}> = ({ title, time, actual, fitted, forecastTime = [], forecasts = [], medianLine, mape, mad, yLabel = "Value", summaryStats, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const sampledActual = time.length > 5000 ? lttbDownsampleXY(time, actual, 2000) : { xs: time, ys: actual };
      const medianLbl = medianLine !== undefined ? `Median=${fmtNum(medianLine)}` : "";
      const rightMargin = medianLine !== undefined ? computeRightMarginForPills([medianLbl]) : 24;
      const bottomMargin = time.length > 60 ? 52 : 34;

      const series: any[] = [
        {
          name: "Actual",
          type: "line",
          data: sampledActual.xs.map((t, i) => [t, sampledActual.ys[i]]),
          symbolSize: time.length > 200 ? 3 : 5.5,
          lineStyle: { color: pal.accent, width: 2 },
          itemStyle: { color: pal.accent },
          markLine:
            medianLine !== undefined
              ? { silent: true, symbol: ["none", "none"], data: [pillMarkLine("y", medianLine, medianLbl, pal.success)] }
              : undefined,
        },
      ];
      if (fitted) {
        const fitIdx: number[] = [];
        const fitVals: number[] = [];
        fitted.forEach((v, i) => {
          if (v !== null && Number.isFinite(v)) {
            fitIdx.push(time[i]);
            fitVals.push(v);
          }
        });
        const sampledFit = fitIdx.length > 5000 ? lttbDownsampleXY(fitIdx, fitVals, 2000) : { xs: fitIdx, ys: fitVals };
        series.push({
          name: "Fitted",
          type: "line",
          symbol: "none",
          data: sampledFit.xs.map((t, i) => [t, sampledFit.ys[i]]),
          lineStyle: { color: pal.danger, type: "dashed", width: 1.6 },
        });
      }
      if (forecastTime.length > 0 && forecasts.length === forecastTime.length) {
        series.push({
          name: "Forecast",
          type: "line",
          symbol: "rect",
          symbolSize: 6,
          data: forecastTime.map((t, i) => [t, forecasts[i]]),
          lineStyle: { color: pal.success, width: 2.2 },
          itemStyle: { color: pal.success },
        });
      }

      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: rightMargin, top: 40, bottom: bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const [tx] = extractTooltipXY(first);
            return formatAxisSeriesTooltip(par, {
              header: (f) => `Time ${tx !== null ? formatTooltipVal(tx, 2) : f.axisValueLabel || f.name}`,
              extraRows: () =>
                medianLine != null ? [{ label: "Median", value: formatTooltipVal(medianLine, 4) }] : [],
            });
          },
        },
        xAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 11 } },
        yAxis: {
          type: "value",
          scale: true,
          ...computeTightBounds([...actual, ...(fitted ?? []), ...forecasts, medianLine], 0.12),
          name: yLabel,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 11 },
        },
        series,
      };
    },
    [title, time, actual, fitted, forecastTime, forecasts, medianLine, yLabel]
  );

  const tsSummary = useMemo<SummaryStatsSpec>(() => {
    if (summaryStats) return summaryStats;
    const valid = actual.filter((v) => Number.isFinite(v));
    const st = computeBasicStats(valid);
    return {
      heading: "Time Series Stats",
      rows: [
        { label: "N", value: String(st?.n ?? 0) },
        { label: "Mean", value: st ? fmtStat(st.mean, 4) : "*" },
        { label: "StDev", value: st ? fmtStat(st.stdev, 4) : "*" },
        { label: "Min", value: st ? fmtStat(st.min, 4) : "*" },
        { label: "Max", value: st ? fmtStat(st.max, 4) : "*" },
        ...(mape != null ? [{ label: "MAPE", value: `${fmtNum(mape, 2)}%` }] : []),
        ...(mad != null ? [{ label: "MAD", value: fmtNum(mad, 3) }] : []),
      ],
    };
  }, [summaryStats, actual, mape, mad]);

  return (
    <EChartBox
      buildOption={buildOption}
      height={time.length > 60 ? Math.max(height, 375) : height}
      pointCount={time.length}
      filename={title}
      summaryStats={tsSummary}
    />
  );
};

export const AcfBarSvg: React.FC<{
  title: string;
  items: { lag: number; val: number; bound: number }[];
  width?: number;
  height?: number;
}> = ({ title, items, height = 205 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const labels = items.map((d) => String(d.lag));
      const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 18, top: 36, bottom: items.length > 60 ? Math.max(axisCfg.bottomMargin, 48) : axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const d = items[first?.dataIndex ?? -1];
            if (!d) return formatAxisSeriesTooltip(par);
            const sig = Math.abs(d.val) > d.bound;
            return formatTooltipCard(
              `Lag ${d.lag}`,
              [
                { label: "Correlation", value: formatTooltipVal(d.val, 4), color: sig ? pal.danger : pal.accent, bold: true },
                { label: "±95% Band", value: `±${formatTooltipVal(d.bound, 4)}` },
                { label: "Significance", value: sig ? "Significant (|r| > band)" : "Within 95% band", color: sig ? pal.danger : pal.muted },
              ]
            );
          },
        },
        xAxis: { type: "category", data: labels, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: { type: "value", min: -1, max: 1, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
        series: [
          {
            name: "Correlation",
            type: "bar",
            barMaxWidth: 18,
            data: items.map((d) => ({
              value: d.val,
              itemStyle: { color: Math.abs(d.val) > d.bound ? pal.danger : pal.accent, borderRadius: d.val >= 0 ? [2, 2, 0, 0] : [0, 0, 2, 2] },
            })),
          },
          { name: "+95% CI", type: "line", symbol: "none", data: items.map((d) => d.bound), lineStyle: { color: pal.danger, type: "dashed", width: 1.2 } },
          { name: "-95% CI", type: "line", symbol: "none", data: items.map((d) => -d.bound), lineStyle: { color: pal.danger, type: "dashed", width: 1.2 } },
        ],
      };
    },
    [title, items]
  );

  const acfSummary = useMemo<SummaryStatsSpec>(() => {
    const absVals = items.map((d) => Math.abs(d.val));
    const maxAbs = absVals.length ? Math.max(...absVals) : 0;
    const bound = items[0]?.bound ?? 0;
    const sigLags = items.filter((d) => Math.abs(d.val) > d.bound).length;
    return {
      heading: "Lag Summary",
      rows: [
        { label: "Lags", value: String(items.length) },
        { label: "Max |r|", value: fmtNum(maxAbs, 3) },
        { label: "95% Bound", value: `±${fmtNum(bound, 3)}` },
        { label: "Sig. Lags", value: String(sigLags), tone: sigLags > 0 ? "warn" : "good" },
      ],
    };
  }, [items]);

  return <EChartBox buildOption={buildOption} height={height} pointCount={items.length} filename={title} summaryStats={acfSummary} />;
};

export const AcceptanceOcCurveSvg: React.FC<{
  curve: { pct_defective: number; pa: number }[];
  aqlPct: number;
  rqlPct: number;
  width?: number;
  height?: number;
}> = ({ curve, aqlPct, rqlPct, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => ({
      title: { text: "Operating Characteristic (OC) Curve", left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
      grid: { left: 50, right: 20, top: 36, bottom: 34 },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const [pctDef, pa] = extractTooltipXY(first);
          if (pctDef === null || pa === null) return "";
          return formatTooltipCard(
            `% Defective: ${formatTooltipVal(pctDef, 3)}%`,
            [
              { label: "P(Accept)", value: `${(pa * 100).toFixed(2)}% (${formatTooltipVal(pa, 4)})`, color: pal.accent, bold: true },
              { label: "P(Reject)", value: `${((1 - pa) * 100).toFixed(2)}%` },
              { label: "AQL / RQL", value: `${fmtNum(aqlPct, 2)}% / ${fmtNum(rqlPct, 2)}%` },
            ]
          );
        },
      },
      xAxis: { type: "value", scale: true, name: "% Defective", nameLocation: "middle", nameGap: 20, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", min: 0, max: 1, name: "P(Accept)", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      series: [
        {
          name: "P(Accept)",
          type: "line",
          smooth: true,
          symbol: "none",
          data: curve.map((c) => [c.pct_defective, c.pa]),
          lineStyle: { color: pal.accent, width: 2.2 },
          areaStyle: { color: "rgba(37, 99, 235, 0.10)" },
          markLine: {
            silent: true,
            symbol: ["none", "none"],
            data: [
              pillMarkLine("x", aqlPct, `AQL=${aqlPct}%`, pal.success, "insideEndTop"),
              pillMarkLine("x", rqlPct, `RQL=${rqlPct}%`, pal.danger, "insideEndTop"),
            ],
          },
        },
      ],
    }),
    [curve, aqlPct, rqlPct]
  );

  const ocSummary = useMemo<SummaryStatsSpec>(() => {
    const pAtAql = curve.find((c) => c.pct_defective >= aqlPct)?.pa;
    const pAtRql = curve.find((c) => c.pct_defective >= rqlPct)?.pa;
    return {
      heading: "OC Curve Summary",
      rows: [
        { label: "AQL", value: `${fmtNum(aqlPct, 2)}%` },
        { label: "RQL", value: `${fmtNum(rqlPct, 2)}%` },
        { label: "Pa(AQL)", value: pAtAql !== undefined ? fmtNum(pAtAql, 3) : "*" },
        { label: "Pa(RQL)", value: pAtRql !== undefined ? fmtNum(pAtRql, 3) : "*" },
      ],
    };
  }, [curve, aqlPct, rqlPct]);

  return <EChartBox buildOption={buildOption} height={height} filename="oc-curve" summaryStats={ocSummary} />;
};

export const WeibullSurvivalSvg: React.FC<{
  kmCurve: { time: number; survival: number; censored: boolean }[];
  weibullCurve: { time: number; survival: number }[];
  variable: string;
  width?: number;
  height?: number;
}> = ({ kmCurve, weibullCurve, variable, height = 380 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => ({
      title: { text: `Survival Function: ${variable}`, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      grid: { left: 50, right: 20, top: 38, bottom: 32 },
      legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const list = Array.isArray(par) ? par : par ? [par] : [];
          const first = list[0];
          const [t] = extractTooltipXY(first);
          if (t === null) return "";
          const kmPt = kmCurve.find((p) => Math.abs(p.time - t) < 1e-6);
          return formatAxisSeriesTooltip(par, {
            header: () => `Time (t): ${formatTooltipVal(t, 4)}`,
            extraRows: () => [
              ...(kmPt ? [{ label: "Observation", value: kmPt.censored ? "Censored (+)" : "Failure Event" }] : []),
            ],
          });
        },
      },
      xAxis: { type: "value", min: 0, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", min: 0, max: 1.04, name: "S(t)", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      series: [
        {
          name: "Kaplan-Meier",
          type: "line",
          step: "end",
          symbolSize: 5,
          data: kmCurve.map((p) => [p.time, p.survival]),
          lineStyle: { color: pal.accent, width: 2 },
          itemStyle: { color: pal.accent },
        },
        {
          name: "Weibull MLE",
          type: "line",
          smooth: true,
          symbol: "none",
          data: weibullCurve.map((p) => [p.time, p.survival]),
          lineStyle: { color: pal.danger, type: "dashed", width: 2 },
        },
      ],
    }),
    [kmCurve, weibullCurve, variable]
  );

  const survSummary = useMemo<SummaryStatsSpec>(() => {
    const censoredCnt = kmCurve.filter((p) => p.censored).length;
    const minSurv = kmCurve.length ? Math.min(...kmCurve.map((p) => p.survival)) : 1;
    const maxT = kmCurve.length ? Math.max(...kmCurve.map((p) => p.time)) : 0;
    return {
      heading: "Survival Summary",
      rows: [
        { label: "Events/Pts", value: String(kmCurve.length) },
        { label: "Censored", value: String(censoredCnt) },
        { label: "Max Time", value: fmtNum(maxT, 3) },
        { label: "Min S(t)", value: fmtNum(minSurv, 3) },
      ],
    };
  }, [kmCurve]);

  return <EChartBox buildOption={buildOption} height={height} filename={`weibull-survival-${variable}`} summaryStats={survSummary} />;
};

export const ScatterGroupSvg: React.FC<{
  title: string;
  xLabel: string;
  yLabel: string;
  xs: number[];
  ys: number[];
  groups?: number[];
  width?: number;
  height?: number;
}> = ({ title, xLabel, yLabel, xs, ys, groups, height = 380 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const palette = [pal.accent, pal.danger, pal.success, pal.amber, "#8b5cf6", "#ec4899"];
      const uniqueG = groups ? Array.from(new Set(groups)).sort((a, b) => a - b) : [0];
      const perGroupQuota = Math.max(300, Math.floor(2000 / Math.max(1, uniqueG.length)));
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 38, bottom: 38, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const [x, y] = extractTooltipXY(par);
            if (x === null || y === null) return "";
            return formatTooltipCard(par.seriesName || title, [
              { label: xLabel || "X", value: formatTooltipVal(x, 4) },
              { label: yLabel || "Y", value: formatTooltipVal(y, 4), color: par.color, bold: true },
            ]);
          },
        },
        xAxis: { type: "value", scale: true, ...computeTightBounds(xs, 0.08), name: xLabel, nameLocation: "middle", nameGap: 22, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 11 } },
        yAxis: { type: "value", scale: true, ...computeTightBounds(ys, 0.1), name: yLabel, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 11 } },
        series: uniqueG.map((g, gi) => {
          const gx: number[] = [];
          const gy: number[] = [];
          for (let i = 0; i < xs.length; i += 1) {
            if (!groups || groups[i] === g) {
              gx.push(xs[i]);
              gy.push(ys[i]);
            }
          }
          const sampled = gx.length > 5000 ? lttbDownsampleXY(gx, gy, perGroupQuota) : { xs: gx, ys: gy };
          return {
            name: groups ? `Cluster ${g + 1}` : "Points",
            type: "scatter",
            symbolSize: gx.length > 1500 ? 4.5 : 7,
            data: sampled.xs.map((x, idx) => [x, sampled.ys[idx]]),
            itemStyle: { color: palette[gi % palette.length], opacity: 0.88 },
          };
        }),
      };
    },
    [title, xLabel, yLabel, xs, ys, groups]
  );

  const scatterSummary = useMemo<SummaryStatsSpec>(() => {
    const reg = computePearsonStats(xs, ys);
    const groupCnt = groups ? new Set(groups).size : 1;
    return {
      heading: groupCnt > 1 ? "Cluster & Fit" : "Correlation & Fit",
      rows: [
        { label: "Pearson r", value: reg ? fmtStat(reg.r, 4) : "*" },
        { label: "P-Value", value: reg ? fmtStat(reg.pValue, 4) : "*" },
        { label: "R-Sq", value: reg ? `${(reg.rSq * 100).toFixed(1)}%` : "*" },
        { label: "R-Sq (adj)", value: reg ? `${(reg.rSqAdj * 100).toFixed(1)}%` : "*" },
        { label: "S", value: reg ? fmtStat(reg.s, 4) : "*" },
        { label: "N", value: String(reg?.n ?? xs.length) },
        ...(groupCnt > 1 ? [{ label: "Clusters", value: String(groupCnt) }] : []),
      ],
    };
  }, [xs, ys, groups]);

  return <EChartBox buildOption={buildOption} height={height} pointCount={xs.length} filename={title} summaryStats={scatterSummary} />;
};

export const PowerCurveSvg: React.FC<{
  title: string;
  curve: { effect: number; power: number }[];
  alpha: number;
  width?: number;
  height?: number;
}> = ({ title, curve, alpha, height = 360 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => ({
      title: { text: `${title} (Alpha = ${alpha})`, left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
      grid: { left: 50, right: 24, top: 36, bottom: 32 },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const [eff, pwr] = extractTooltipXY(first);
          if (eff === null || pwr === null) return "";
          return formatTooltipCard(
            `Effect / Delta: ${formatTooltipVal(eff, 4)}`,
            [
              { label: "Power (1 - β)", value: `${(pwr * 100).toFixed(2)}% (${formatTooltipVal(pwr, 4)})`, color: pal.accent, bold: true },
              { label: "Type II Error (β)", value: `${((1 - pwr) * 100).toFixed(2)}%` },
              { label: "80% Target", value: pwr >= 0.8 ? "Achieved (≥ 0.80)" : "Below 0.80", color: pwr >= 0.8 ? pal.success : pal.amber },
            ],
            `Alpha = ${alpha}`
          );
        },
      },
      xAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", min: 0, max: 1, name: "Power", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      series: [
        {
          name: "Power",
          type: "line",
          smooth: true,
          symbolSize: 4,
          data: curve.map((c) => [c.effect, c.power]),
          lineStyle: { color: pal.accent, width: 2.2 },
          itemStyle: { color: pal.accent },
          areaStyle: { color: "rgba(37, 99, 235, 0.10)" },
          markLine: { silent: true, symbol: ["none", "none"], data: [pillMarkLine("y", 0.8, "Power=0.80", pal.success)] },
        },
      ],
    }),
    [title, curve, alpha]
  );

  const powerSummary = useMemo<SummaryStatsSpec>(() => {
    const peak = curve.length ? Math.max(...curve.map((c) => c.power)) : 0;
    const hit80 = curve.find((c) => c.power >= 0.8);
    return {
      heading: "Power Summary",
      rows: [
        { label: "Alpha", value: fmtNum(alpha, 3) },
        { label: "Target Power", value: "0.800" },
        { label: "Peak Power", value: fmtNum(peak, 3) },
        { label: "80% Effect", value: hit80 ? fmtNum(hit80.effect, 3) : "*" },
      ],
    };
  }, [curve, alpha]);

  return <EChartBox buildOption={buildOption} height={height} filename={title} summaryStats={powerSummary} />;
};

export const DendrogramSvg: React.FC<{
  title: string;
  ivl: string[];
  icoord: number[][];
  dcoord: number[][];
  width?: number;
  height?: number;
}> = ({ title, ivl, icoord, dcoord, height = 380 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const axisCfg = computeSmartCategoryAxis(ivl, containerWidth);
      const segs = icoord.map((xs, idx) => ({
        name: `Merge ${idx + 1}`,
        type: "line",
        symbol: "none",
        data: xs.map((x, k) => [x, dcoord[idx][k]]),
        lineStyle: { color: pal.accent, width: 1.8 },
      }));
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 38, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const [x, dist] = extractTooltipXY(par);
            if (dist === null) return "";
            return formatTooltipCard(par.seriesName || "Cluster Merge", [
              { label: "Merge Distance", value: formatTooltipVal(dist, 4), color: pal.accent, bold: true },
              ...(x !== null ? [{ label: "Axis Position", value: formatTooltipVal(x, 1) }] : []),
            ]);
          },
        },
        xAxis: {
          type: "value",
          min: 0,
          max: Math.max(ivl.length * 10, 10),
          interval: 10,
          splitLine: { show: false },
          axisLabel: {
            color: pal.text,
            fontSize: 9.5,
            rotate: axisCfg.rotate || (ivl.length > 10 ? 35 : 0),
            hideOverlap: true,
            formatter: (v: number) => {
              const i = Math.round((v - 5) / 10);
              return Math.abs(v - (i * 10 + 5)) < 0.1 && i >= 0 && i < ivl.length ? ivl[i] : "";
            },
          },
        },
        yAxis: { type: "value", min: 0, name: "Distance", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
        series: segs as any,
      };
    },
    [title, ivl, icoord, dcoord]
  );

  const dendroSummary = useMemo<SummaryStatsSpec>(() => {
    const flatD = dcoord.flat().filter((v) => v > 0);
    return {
      heading: "Cluster Summary",
      rows: [
        { label: "Variables", value: String(ivl.length) },
        { label: "Merges", value: String(icoord.length) },
        { label: "Min Dist", value: flatD.length ? fmtNum(Math.min(...flatD), 3) : "*" },
        { label: "Max Dist", value: flatD.length ? fmtNum(Math.max(...flatD), 3) : "*" },
      ],
    };
  }, [ivl.length, icoord.length, dcoord]);

  const dynamicHeight = ivl.length > 20 ? Math.max(height, 340) : height;
  return <EChartBox buildOption={buildOption} height={dynamicHeight} pointCount={ivl.length} filename={title} zoomable={ivl.length > 30} summaryStats={dendroSummary} />;
};

export const CorrespondenceBiplotSvg: React.FC<{
  title: string;
  rows: { label: string; coord1: number; coord2: number }[];
  cols: { label: string; coord1: number; coord2: number }[];
  width?: number;
  height?: number;
}> = ({ title, rows, cols, height = 380 }) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => ({
      title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12, fontWeight: 600, color: pal.text } },
      grid: { left: 48, right: 24, top: 38, bottom: 32 },
      legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => `<b>${par.data?.name ?? ""}</b><br/>Dim 1: ${fmtNum(par.value[0], 3)}<br/>Dim 2: ${fmtNum(par.value[1], 3)}`,
      },
      xAxis: { type: "value", scale: true, name: "Dim 1", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", scale: true, name: "Dim 2", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      series: [
        {
          name: "Row Categories",
          type: "scatter",
          symbolSize: 9,
          label: { show: true, formatter: "{b}", position: "top", color: pal.accent, fontSize: 10 },
          data: rows.map((r) => ({ name: r.label, value: [r.coord1, r.coord2] })),
          itemStyle: { color: pal.accent },
        },
        {
          name: "Column Categories",
          type: "scatter",
          symbol: "triangle",
          symbolSize: 10,
          label: { show: true, formatter: "{b}", position: "top", color: pal.danger, fontSize: 10 },
          data: cols.map((c) => ({ name: c.label, value: [c.coord1, c.coord2] })),
          itemStyle: { color: pal.danger },
        },
      ],
    }),
    [title, rows, cols]
  );

  const biplotSummary = useMemo<SummaryStatsSpec>(() => {
    const all1 = [...rows.map((r) => r.coord1), ...cols.map((c) => c.coord1)];
    const all2 = [...rows.map((r) => r.coord2), ...cols.map((c) => c.coord2)];
    return {
      heading: "Biplot Summary",
      rows: [
        { label: "Row Cats", value: String(rows.length) },
        { label: "Col Cats", value: String(cols.length) },
        { label: "Dim 1 Span", value: all1.length ? fmtNum(Math.max(...all1) - Math.min(...all1), 3) : "*" },
        { label: "Dim 2 Span", value: all2.length ? fmtNum(Math.max(...all2) - Math.min(...all2), 3) : "*" },
      ],
    };
  }, [rows, cols]);

  return <EChartBox buildOption={buildOption} height={height} filename={title} summaryStats={biplotSummary} />;
};

export const ChiSquareGofBarSvg: React.FC<{
  title?: string;
  rows: { category: string; observed: number; expected: number; contribution_to_chi2?: number }[];
}> = ({ title = "Chart of Observed and Expected Values", rows }) => {
  const valid = useMemo(() => (rows ?? []).filter((r) => Number.isFinite(r.observed) && Number.isFinite(r.expected)), [rows]);
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const cats = valid.map((r) => String(r.category));
      const axisCfg = computeSmartCategoryAxis(cats, containerWidth);
      const allVals = valid.flatMap((r) => [r.observed, r.expected]);
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 16, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const idx = first?.dataIndex ?? 0;
            const r = valid[idx];
            return formatAxisSeriesTooltip(par, {
              header: (f) => f.axisValueLabel || f.name,
              extraRows: () =>
                r?.contribution_to_chi2 != null
                  ? [{ label: "Contribution to Chi-Sq", value: formatTooltipVal(r.contribution_to_chi2, 4) }]
                  : [],
            });
          },
        },
        xAxis: {
          type: "category",
          data: cats,
          axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          name: "Count",
          nameTextStyle: { color: pal.muted, fontSize: 10 },
          min: 0,
          ...computeTightBounds([0, ...allVals], 0.12),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10.5 },
        },
        series: [
          { name: "Observed", type: "bar", data: valid.map((r) => r.observed), itemStyle: { color: pal.accent }, barMaxWidth: 28 },
          { name: "Expected", type: "bar", data: valid.map((r) => r.expected), itemStyle: { color: pal.amber }, barMaxWidth: 28 },
        ],
      };
    },
    [valid, title]
  );

  const summary = useMemo<SummaryStatsSpec>(() => {
    const totalObs = valid.reduce((a, r) => a + r.observed, 0);
    const totalChi = valid.reduce((a, r) => a + (r.contribution_to_chi2 ?? 0), 0);
    return {
      heading: "Goodness-of-Fit",
      rows: [
        { label: "Categories", value: String(valid.length) },
        { label: "Total N", value: fmtNum(totalObs, 0) },
        { label: "Chi-Sq", value: fmtNum(totalChi, 3) },
      ],
    };
  }, [valid]);

  return <EChartBox buildOption={buildOption} height={290} filename="chi-square-gof" summaryStats={summary} />;
};

export const EquivalenceIntervalSvg: React.FC<{
  title?: string;
  estimate: number;
  ciLow: number;
  ciHigh: number;
  lowerBound: number;
  upperBound: number;
  ciLevel?: number;
  equivalent?: boolean;
}> = ({
  title = "Equivalence Plot (CI vs Equivalence Limits)",
  estimate,
  ciLow,
  ciHigh,
  lowerBound,
  upperBound,
  ciLevel = 0.9,
  equivalent,
}) => {
  const buildOption = useCallback(
    (pal: ChartThemePalette): EChartsOption => {
      const vals = [ciLow, ciHigh, lowerBound, upperBound, estimate];
      const span = Math.max(1e-6, Math.max(...vals) - Math.min(...vals));
      const pad = span * 0.2;
      const xMin = Math.min(...vals) - pad;
      const xMax = Math.max(...vals) + pad;
      const ciPct = `${Math.round(ciLevel * 100)}% CI`;
      const col = equivalent ? pal.success : pal.danger;
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 40, bottom: 34, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: () =>
            `Estimate: ${fmtNum(estimate, 4)}<br/>${ciPct}: (${fmtNum(ciLow, 4)}, ${fmtNum(ciHigh, 4)})<br/>Bounds: (${fmtNum(lowerBound, 4)}, ${fmtNum(upperBound, 4)})`,
        },
        xAxis: {
          type: "value",
          min: xMin,
          max: xMax,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10.5 },
        },
        yAxis: {
          type: "category",
          data: [ciPct],
          axisLabel: { color: pal.text, fontSize: 11, fontWeight: 600 },
        },
        series: [
          {
            name: ciPct,
            type: "custom",
            renderItem: (_params: any, api: any) => {
              const y = api.coord([0, 0])[1];
              const pLo = api.coord([ciLow, 0])[0];
              const pHi = api.coord([ciHigh, 0])[0];
              const pEst = api.coord([estimate, 0])[0];
              const zLo = api.coord([lowerBound, 0])[0];
              const zHi = api.coord([upperBound, 0])[0];
              return {
                type: "group",
                children: [
                  {
                    type: "rect",
                    shape: { x: zLo, y: 38, width: Math.max(1, zHi - zLo), height: Math.max(20, api.getHeight() - 74) },
                    style: { fill: "rgba(34, 197, 94, 0.10)" },
                  },
                  { type: "line", shape: { x1: pLo, y1: y, x2: pHi, y2: y }, style: { stroke: col, lineWidth: 3 } },
                  { type: "line", shape: { x1: pLo, y1: y - 9, x2: pLo, y2: y + 9 }, style: { stroke: col, lineWidth: 2.5 } },
                  { type: "line", shape: { x1: pHi, y1: y - 9, x2: pHi, y2: y + 9 }, style: { stroke: col, lineWidth: 2.5 } },
                  { type: "circle", shape: { cx: pEst, cy: y, r: 5 }, style: { fill: col } },
                ],
              };
            },
            data: [[estimate, 0]],
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              lineStyle: { type: "dashed", color: pal.amber, width: 1.5 },
              data: [
                { xAxis: lowerBound, label: { formatter: `LEL=${fmtNum(lowerBound, 3)}`, color: pal.amber, fontSize: 10 } },
                { xAxis: upperBound, label: { formatter: `UEL=${fmtNum(upperBound, 3)}`, color: pal.amber, fontSize: 10 } },
              ],
            },
          },
        ],
      };
    },
    [title, estimate, ciLow, ciHigh, lowerBound, upperBound, ciLevel, equivalent]
  );

  const summary = useMemo<SummaryStatsSpec>(
    () => ({
      heading: "TOST Interval",
      rows: [
        { label: "Estimate", value: fmtNum(estimate, 4) },
        { label: `${Math.round(ciLevel * 100)}% CI`, value: `(${fmtNum(ciLow, 3)}, ${fmtNum(ciHigh, 3)})` },
        { label: "Limits", value: `(${fmtNum(lowerBound, 3)}, ${fmtNum(upperBound, 3)})` },
        { label: "Result", value: equivalent ? "Equivalent" : "Not Equiv" },
      ],
    }),
    [estimate, ciLow, ciHigh, lowerBound, upperBound, ciLevel, equivalent]
  );

  return <EChartBox buildOption={buildOption} height={220} filename="equivalence-interval" zoomable={false} summaryStats={summary} />;
};

export const IndividualValuePlotSvg: React.FC<{
  title?: string;
  yLabel?: string;
  groups: { label: string; values: number[]; mean?: number }[];
}> = ({ title = "Individual Value Plot", yLabel = "Value", groups }) => {
  const valid = useMemo(
    () => (groups ?? []).filter((g) => Array.isArray(g.values) && g.values.length > 0),
    [groups]
  );
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const labels = valid.map((g) => g.label);
      const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
      const pts: [number, number][] = [];
      const meanPts: [number, number][] = [];
      const allY: number[] = [];
      valid.forEach((g, gi) => {
        const clean = g.values.filter((v) => Number.isFinite(v));
        clean.forEach((v, vi) => {
          const jitter = ((vi % 5) - 2) * 0.04;
          pts.push([gi + jitter, v]);
          allY.push(v);
        });
        const m = g.mean ?? clean.reduce((a, b) => a + b, 0) / Math.max(1, clean.length);
        if (Number.isFinite(m)) meanPts.push([gi, m]);
      });
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 16, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
        legend: { top: 6, right: 12, textStyle: { color: pal.muted, fontSize: 10 } },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const val = Array.isArray(par?.data) ? par.data : par?.value;
            const gi = Math.round(Number(val?.[0] ?? 0));
            return `${labels[gi] ?? "Group"}<br/>${par.seriesName}: <strong>${fmtNum(val?.[1], 4)}</strong>`;
          },
        },
        xAxis: {
          type: "value",
          min: -0.5,
          max: valid.length - 0.5,
          interval: 1,
          axisLabel: {
            color: pal.muted,
            fontSize: 10,
            formatter: (v: number) => labels[Math.round(v)] ?? "",
          },
          splitLine: { show: false },
        },
        yAxis: {
          type: "value",
          name: yLabel,
          nameTextStyle: { color: pal.muted, fontSize: 10 },
          scale: true,
          ...computeTightBounds(allY, 0.14),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10.5 },
        },
        series: [
          { name: "Observations", type: "scatter", data: pts, symbolSize: 6, itemStyle: { color: pal.accent, opacity: 0.78 } },
          { name: "Group Mean", type: "line", data: meanPts, symbol: "diamond", symbolSize: 9, lineStyle: { color: pal.amber, width: 1.5, type: "dashed" }, itemStyle: { color: pal.amber } },
        ],
      };
    },
    [valid, title, yLabel]
  );

  const summary = useMemo<SummaryStatsSpec>(() => {
    const totalN = valid.reduce((a, g) => a + g.values.length, 0);
    return {
      heading: "Individual Plot",
      rows: [
        { label: "Groups", value: String(valid.length) },
        { label: "Total N", value: String(totalN) },
      ],
    };
  }, [valid]);

  return <EChartBox buildOption={buildOption} height={300} filename="individual-value-plot" summaryStats={summary} />;
};

export const GroupIntervalPlotSvg: React.FC<{
  title?: string;
  yLabel?: string;
  referenceValue?: number | null;
  referenceLabel?: string;
  items: { label: string; estimate: number; ciLow: number; ciHigh: number }[];
}> = ({ title = "Interval Plot", yLabel = "Value", referenceValue = null, referenceLabel = "Ref", items }) => {
  const valid = useMemo(
    () => (items ?? []).filter((it) => Number.isFinite(it.estimate) && Number.isFinite(it.ciLow) && Number.isFinite(it.ciHigh)),
    [items]
  );
  if (valid.length === 0) return null;

  const buildOption = useCallback(
    (pal: ChartThemePalette, containerWidth: number): EChartsOption => {
      const labels = valid.map((it) => it.label);
      const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
      const allY = valid.flatMap((it) => [it.ciLow, it.estimate, it.ciHigh]);
      if (referenceValue != null && Number.isFinite(referenceValue)) allY.push(referenceValue);
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 16, right: 20, top: 38, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            const idx = par?.dataIndex ?? 0;
            const it = valid[idx];
            if (!it) return "";
            return `<strong>${it.label}</strong><br/>Estimate: ${fmtNum(it.estimate, 4)}<br/>CI: (${fmtNum(it.ciLow, 4)}, ${fmtNum(it.ciHigh, 4)})`;
          },
        },
        xAxis: {
          type: "category",
          data: labels,
          axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          name: yLabel,
          nameTextStyle: { color: pal.muted, fontSize: 10 },
          scale: true,
          ...computeTightBounds(allY, 0.16),
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10.5 },
        },
        series: [
          {
            name: "CI Interval",
            type: "custom",
            renderItem: (_params: any, api: any) => {
              const x = api.coord([api.value(0), 0])[0];
              const yLo = api.coord([0, api.value(1)])[1];
              const yEst = api.coord([0, api.value(2)])[1];
              const yHi = api.coord([0, api.value(3)])[1];
              return {
                type: "group",
                children: [
                  { type: "line", shape: { x1: x, y1: yLo, x2: x, y2: yHi }, style: { stroke: pal.accent, lineWidth: 2.2 } },
                  { type: "line", shape: { x1: x - 7, y1: yLo, x2: x + 7, y2: yLo }, style: { stroke: pal.accent, lineWidth: 2 } },
                  { type: "line", shape: { x1: x - 7, y1: yHi, x2: x + 7, y2: yHi }, style: { stroke: pal.accent, lineWidth: 2 } },
                  { type: "circle", shape: { cx: x, cy: yEst, r: 5 }, style: { fill: pal.accent } },
                ],
              };
            },
            data: valid.map((it, idx) => [idx, it.ciLow, it.estimate, it.ciHigh]),
            ...(referenceValue != null && Number.isFinite(referenceValue)
              ? {
                  markLine: {
                    silent: true,
                    symbol: ["none", "none"],
                    lineStyle: { type: "dashed", color: pal.amber, width: 1.4 },
                    label: { formatter: `${referenceLabel}=${fmtNum(referenceValue, 3)}`, color: pal.amber, fontSize: 10 },
                    data: [{ yAxis: referenceValue }],
                  },
                }
              : {}),
          },
        ],
      };
    },
    [valid, title, yLabel, referenceValue, referenceLabel]
  );

  const summary = useMemo<SummaryStatsSpec>(() => {
    const sorted = [...valid].sort((a, b) => b.estimate - a.estimate);
    return {
      heading: "Intervals",
      rows: [
        { label: "Groups", value: String(valid.length) },
        { label: "Highest", value: `${sorted[0]?.label ?? "*"} (${fmtNum(sorted[0]?.estimate, 2)})` },
        { label: "Lowest", value: `${sorted[sorted.length - 1]?.label ?? "*"} (${fmtNum(sorted[sorted.length - 1]?.estimate, 2)})` },
      ],
    };
  }, [valid]);

  return <EChartBox buildOption={buildOption} height={300} filename="group-interval-plot" summaryStats={summary} />;
};
