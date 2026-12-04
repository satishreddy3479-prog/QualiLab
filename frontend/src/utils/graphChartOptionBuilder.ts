import type { EChartsOption } from "echarts";
import type { ChartThemePalette } from "../components/EChartBox";
import {
  buildNormalProbPercentAxisConfig,
  computeCleanAxisSpec,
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
} from "./chartEngine";
import {
  buildGroupedBuckets,
  computeBeeswarmOffsets,
  computeNiceHistogramSpec,
  computePolyRegression,
  tCrit975,
  weibullPercentile,
} from "./chartStatsHelper";
import {
  aggregateValues,
  computeIdwContourGrid,
  computeLoess,
  computeOlsWithCi,
  fmtVal,
  normCdfApprox,
  normPpfApprox,
  pearsonR,
  SERIES_COLORS,
} from "./graphChartHelpers";
import type { GraphBuilderSpec } from "./graphMenu";

export function buildGraphChartOption(
  spec: GraphBuilderSpec,
  pal: ChartThemePalette,
  containerWidth: number,
  title: string,
  compact = false,
  pointCount = 0
): EChartsOption {
  const ct = spec.chartType === "line" ? "line-summary" : spec.chartType;
  const palette = [pal.accent, pal.danger, pal.success, pal.amber, ...SERIES_COLORS.slice(4)];
  const activeGroupVec = spec.groupCols?.[0]?.values ?? spec.groups;
  const hasGroups = Array.isArray(activeGroupVec) && activeGroupVec.some((g) => g.trim() !== "");

  // 1. SCATTER & BUBBLE (Simple, With Groups, With Regression [Linear/Quad/Cubic/LOESS], Reg & Groups)
  if (ct === "scatter" || ct === "bubble") {
    const yS = spec.ySeries[0];
    if (!yS) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const xNums = spec.xValues.map((v) => (typeof v === "number" ? v : Number(v)));
    const validIdx: number[] = [];
    for (let i = 0; i < Math.min(xNums.length, yS.values.length); i += 1) {
      const x = xNums[i];
      const y = yS.values[i];
      if (Number.isFinite(x) && y !== null && Number.isFinite(y)) validIdx.push(i);
    }
    const sVar = spec.variation;
    const allowScatterGroups =
      sVar !== "scatter-simple" &&
      sVar !== "scatter-regression" &&
      hasGroups;
    const uniqueGroups = allowScatterGroups
      ? Array.from(new Set(validIdx.map((i) => (activeGroupVec![i] || "(Blank)").trim() || "(Blank)"))).sort()
      : [yS.name];
    const sizeVals = validIdx
      .map((i) => spec.sizes?.[i] ?? null)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const minS = sizeVals.length > 0 ? Math.min(...sizeVals) : 1;
    const maxS = sizeVals.length > 0 ? Math.max(...sizeVals) : 1;

    const series: any[] = [];
    const quota = Math.max(300, Math.floor(2000 / Math.max(1, uniqueGroups.length)));
    const polyDeg = spec.polyOrder ?? 1;
    const wantFit =
      sVar === "scatter-regression" ||
      sVar === "scatter-reg-groups" ||
      (sVar !== "scatter-simple" && sVar !== "scatter-groups" && spec.trendline && spec.trendline !== "none");
    const fitKind = spec.trendline && spec.trendline !== "none" ? spec.trendline : wantFit ? "ols" : "none";

    const ySeriesPool =
      !allowScatterGroups && spec.ySeries.length > 1 && ct === "scatter"
        ? spec.ySeries
        : [yS];

    if (ySeriesPool.length > 1) {
      ySeriesPool.forEach((ysItem, si) => {
        const color = palette[si % palette.length];
        const ptsIdx = validIdx.filter((i) => ysItem.values[i] !== null && Number.isFinite(ysItem.values[i]));
        const gx = ptsIdx.map((i) => xNums[i]);
        const gy = ptsIdx.map((i) => ysItem.values[i] as number);
        const sampled = gx.length > 5000 ? lttbDownsampleXY(gx, gy, quota) : { xs: gx, ys: gy };
        series.push({
          name: ysItem.name,
          type: "scatter",
          symbolSize: gx.length > 1500 ? 4 : 6.5,
          data: sampled.xs.map((x, k) => [x, sampled.ys[k]]),
          itemStyle: { color, opacity: 0.86 },
        });
        if (fitKind === "ols") {
          const poly = computePolyRegression(gx, gy, polyDeg);
          if (poly) {
            series.push({
              name: `${ysItem.name} Fit (R²=${(poly.rSq * 100).toFixed(1)}%)`,
              type: "line",
              symbol: "none",
              data: poly.gridX.map((x, i) => [x, poly.fit[i]]),
              lineStyle: { color, width: 2, type: "dashed" },
            });
          }
        }
      });
    } else {
      uniqueGroups.forEach((grp, gi) => {
        const idxs = allowScatterGroups
          ? validIdx.filter((i) => ((activeGroupVec![i] || "(Blank)").trim() || "(Blank)") === grp)
          : validIdx;
        const gx = idxs.map((i) => xNums[i]);
        const gy = idxs.map((i) => yS.values[i] as number);
        const color = palette[gi % palette.length];
        if (ct === "bubble" && spec.sizes) {
          const pts = idxs.slice(0, 2500).map((i) => {
            const rawSz = spec.sizes![i];
            const norm =
              rawSz !== null && Number.isFinite(rawSz) && maxS > minS
                ? 8 + ((rawSz - minS) / (maxS - minS)) * 24
                : 12;
            return { value: [xNums[i], yS.values[i], rawSz], symbolSize: norm };
          });
          series.push({
            name: grp,
            type: "scatter",
            data: pts,
            itemStyle: { color, opacity: 0.78, borderColor: pal.bg, borderWidth: 1 },
          });
        } else {
          const sampled = gx.length > 5000 ? lttbDownsampleXY(gx, gy, quota) : { xs: gx, ys: gy };
          series.push({
            name: grp,
            type: "scatter",
            symbolSize: gx.length > 1500 ? 4 : 6.5,
            data: sampled.xs.map((x, k) => [x, sampled.ys[k]]),
            itemStyle: { color, opacity: 0.86 },
          });
        }
        if (ct === "scatter" && spec.connectScatterLine && gx.length > 1) {
          const sortedPairs = gx.map((x, k) => [x, gy[k]] as [number, number]).sort((a, b) => a[0] - b[0]);
          series.push({
            name: allowScatterGroups ? `${grp} Connect` : "Connect Line",
            type: "line",
            symbol: "none",
            data: sortedPairs,
            lineStyle: { color, width: 1.4, opacity: 0.75 },
          });
        }
        if (ct === "scatter" && spec.projectScatterLines && gx.length > 0 && gx.length <= 250) {
          const baseY = Math.min(...gy, 0);
          series.push({
            name: allowScatterGroups ? `${grp} Project` : "Project Lines",
            type: "custom",
            renderItem: (_params: any, api: any) => {
              const pTop = api.coord([api.value(0), api.value(1)]);
              const pBot = api.coord([api.value(0), baseY]);
              return { type: "line", shape: { x1: pTop[0], y1: pTop[1], x2: pBot[0], y2: pBot[1] }, style: { stroke: color, lineWidth: 1, opacity: 0.45 } };
            },
            data: gx.map((x, k) => [x, gy[k]]),
            silent: true,
          });
        }
        if ((sVar === "scatter-reg-groups" || (!allowScatterGroups && wantFit)) && ct === "scatter") {
          if (fitKind === "ols") {
            if (polyDeg === 1) {
              const ols = computeOlsWithCi(gx, gy);
              if (ols) {
                if (spec.showCi && !allowScatterGroups) {
                  const poly = [
                    ...ols.gridX.map((x, i) => [x, ols.ciLow[i]]),
                    ...ols.gridX.slice().reverse().map((x, i) => [x, ols.ciHigh[ols.gridX.length - 1 - i]]),
                  ];
                  series.push({
                    name: "95% CI",
                    type: "custom",
                    silent: true,
                    encode: { x: -1, y: -1 },
                    renderItem: (_p: any, api: any) =>
                      _p.dataIndex === 0
                        ? { type: "polygon", shape: { points: poly.map((pt) => api.coord(pt)) }, style: { fill: "rgba(79, 70, 229, 0.14)" } }
                        : null,
                    data: [0],
                  });
                }
                series.push({
                  name: allowScatterGroups ? `${grp} Fit (R²=${(ols.rSq * 100).toFixed(1)}%)` : `OLS Fit (R²=${(ols.rSq * 100).toFixed(1)}%)`,
                  type: "line",
                  symbol: "none",
                  data: ols.gridX.map((x, i) => [x, ols.fit[i]]),
                  lineStyle: { color: allowScatterGroups ? color : pal.danger, width: 2.2 },
                });
              }
            } else {
              const poly = computePolyRegression(gx, gy, polyDeg);
              if (poly) {
                const degLabel = polyDeg === 2 ? "Quadratic" : "Cubic";
                series.push({
                  name: `${allowScatterGroups ? `${grp} ` : ""}${degLabel} Fit (R²=${(poly.rSq * 100).toFixed(1)}%)`,
                  type: "line",
                  smooth: true,
                  symbol: "none",
                  data: poly.gridX.map((x, i) => [x, poly.fit[i]]),
                  lineStyle: { color: allowScatterGroups ? color : pal.danger, width: 2.2 },
                });
              }
            }
          } else if (fitKind === "loess") {
            const lo = computeLoess(gx, gy);
            if (lo) {
              series.push({
                name: allowScatterGroups ? `${grp} LOESS` : "LOESS Smooth",
                type: "line",
                smooth: true,
                symbol: "none",
                data: lo.x.map((x, i) => [x, lo.y[i]]),
                lineStyle: { color: allowScatterGroups ? color : pal.danger, width: 2.2 },
              });
            }
          }
        }
      });
    }

    const allX = validIdx.map((i) => xNums[i]);
    const allY = ySeriesPool.flatMap((ysItem) =>
      ysItem.values.filter((v): v is number => v !== null && Number.isFinite(v))
    );
    const xAxisSpec = computeCleanAxisSpec(allX, 0.05);
    const yAxisSpec = computeCleanAxisSpec(allY, 0.06);

    const showScatterLegend = !compact && series.length > 1;
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: compact ? 11 : 13, fontWeight: 600, color: pal.text } },
      legend: showScatterLegend ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      grid: { left: compact ? 24 : 44, right: 20, top: compact ? 30 : showScatterLegend ? 58 : 40, bottom: pointCount > 60 && !compact ? 52 : 36, containLabel: true },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          const [x, y] = extractTooltipXY(par);
          if (x === null || y === null) return "";
          const rawSz = Array.isArray(par.value) && par.value.length >= 3 ? par.value[2] : null;
          return formatTooltipCard(par.seriesName || title, [
            { label: spec.xLabel || "X", value: formatTooltipVal(x, 4) },
            { label: spec.yLabel || yS.name || "Y", value: formatTooltipVal(y, 4), color: par.color, bold: true },
            ...(ct === "bubble" && rawSz !== null && Number.isFinite(Number(rawSz))
              ? [{ label: "Size", value: formatTooltipVal(rawSz, 4) }]
              : []),
          ]);
        },
      },
      xAxis: {
        type: "value",
        scale: true,
        min: xAxisSpec.min,
        max: xAxisSpec.max,
        name: compact ? "" : spec.xLabel,
        nameLocation: "middle",
        nameGap: 24,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: {
          color: pal.muted,
          fontSize: 10.5,
          showMinLabel: xAxisSpec.showMinLabel,
          showMaxLabel: xAxisSpec.showMaxLabel,
        },
      },
      yAxis: {
        type: "value",
        scale: true,
        min: yAxisSpec.min,
        max: yAxisSpec.max,
        name: compact ? "" : spec.yLabel || spec.ySeries[0]?.name || "Value",
        nameLocation: "middle",
        nameGap: 38,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: {
          color: pal.muted,
          fontSize: 10.5,
          showMinLabel: yAxisSpec.showMinLabel,
          showMaxLabel: yAxisSpec.showMaxLabel,
        },
      },
      series,
    };
  }

  // 2. BINNED SCATTERPLOT (2D Density Heatmap)
  if (ct === "binned-scatter") {
    const yS = spec.ySeries[0];
    if (!yS) return { title: { text: "Select X and Y columns", left: "center", top: "middle" } };
    const pts: [number, number][] = [];
    for (let i = 0; i < Math.min(spec.xValues.length, yS.values.length); i += 1) {
      const x = typeof spec.xValues[i] === "number" ? (spec.xValues[i] as number) : Number(spec.xValues[i]);
      const y = yS.values[i];
      if (Number.isFinite(x) && y !== null && Number.isFinite(y)) pts.push([x, y]);
    }
    if (pts.length === 0) return { title: { text: "No numeric pairs", left: "center", top: "middle" } };
    const bx = Math.max(6, Math.min(32, spec.bins ?? 16));
    const by = bx;
    const xMin = Math.min(...pts.map((p) => p[0]));
    const xMax = Math.max(...pts.map((p) => p[0]));
    const yMin = Math.min(...pts.map((p) => p[1]));
    const yMax = Math.max(...pts.map((p) => p[1]));
    const xSpan = Math.max(xMax - xMin, 1e-9);
    const ySpan = Math.max(yMax - yMin, 1e-9);
    const gridCnt = new Map<string, number>();
    pts.forEach(([x, y]) => {
      const xi = Math.min(bx - 1, Math.max(0, Math.floor(((x - xMin) / xSpan) * bx)));
      const yi = Math.min(by - 1, Math.max(0, Math.floor(((y - yMin) / ySpan) * by)));
      const key = `${xi}:${yi}`;
      gridCnt.set(key, (gridCnt.get(key) ?? 0) + 1);
    });
    const xLabels = Array.from({ length: bx }, (_, i) => fmtVal(xMin + ((i + 0.5) * xSpan) / bx, 2));
    const yLabels = Array.from({ length: by }, (_, i) => fmtVal(yMin + ((i + 0.5) * ySpan) / by, 2));
    const cells: [number, number, number][] = [];
    let maxCnt = 1;
    gridCnt.forEach((cnt, key) => {
      const [xi, yi] = key.split(":").map(Number);
      maxCnt = Math.max(maxCnt, cnt);
      cells.push([xi, yi, cnt]);
    });
    const axisCfg = computeSmartCategoryAxis(xLabels, containerWidth);
    return {
      title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      grid: { left: 18, right: 66, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
      tooltip: {
        trigger: "item",
        formatter: (p: any) => {
          const [xi, yi, cnt] = p.value || [0, 0, 0];
          return `Bin (${xLabels[xi]}, ${yLabels[yi]})<br/>Count: <b>${cnt}</b>`;
        },
      },
      xAxis: { type: "category", data: xLabels, name: spec.xLabel, axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
      yAxis: { type: "category", data: yLabels, name: spec.yLabel || yS.name, axisLabel: { color: pal.muted, fontSize: 9.5 } },
      visualMap: {
        min: 0,
        max: maxCnt,
        calculable: true,
        orient: "vertical",
        right: 8,
        top: "center",
        textStyle: { color: pal.muted, fontSize: 9.5 },
        inRange: { color: ["#eff6ff", "#60a5fa", "#4F46E5", "#1e1b4b"] },
      },
      series: [{ name: "Density", type: "heatmap", data: cells }],
    };
  }

  // 3. CORRELOGRAM (Correlation Matrix Heatmap with r + significance stars)
  if (ct === "correlogram") {
    const corr = spec.correlogramData;
    const vars = corr?.variables ?? spec.ySeries.map((s) => s.name);
    const rMat =
      corr?.r_matrix ??
      vars.map((_, i) =>
        vars.map((__, j) => (i === j ? 1 : pearsonR(spec.ySeries[i].values, spec.ySeries[j].values) ?? 0))
      );
    const stars = corr?.stars ?? vars.map(() => vars.map(() => ""));
    const cells: any[] = [];
    for (let i = 0; i < vars.length; i += 1) {
      for (let j = 0; j < vars.length; j += 1) {
        const rv = rMat[i]?.[j] ?? 0;
        const st = stars[i]?.[j] ?? "";
        cells.push({
          value: [j, vars.length - 1 - i, Number(rv.toFixed(3))],
          star: st,
        });
      }
    }
    const axisCfg = computeSmartCategoryAxis(vars, containerWidth);
    return {
      title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      grid: { left: 18, right: 68, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
      tooltip: {
        formatter: (p: any) => {
          const [xi, yi, val] = p.data.value;
          const rowName = vars[vars.length - 1 - yi];
          const colName = vars[xi];
          return `<b>${rowName} × ${colName}</b><br/>Pearson r: <b>${val}</b> ${p.data.star || ""}`;
        },
      },
      xAxis: { type: "category", data: vars, axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: 0, hideOverlap: true } },
      yAxis: { type: "category", data: vars.slice().reverse(), axisLabel: { color: pal.muted, fontSize: 10 } },
      visualMap: {
        min: -1,
        max: 1,
        calculable: true,
        orient: "vertical",
        right: 8,
        top: "center",
        textStyle: { color: pal.muted, fontSize: 9.5 },
        inRange: { color: ["#dc2626", "#fca5a5", "#f8fafc", "#93c5fd", "#2563eb"] },
      },
      series: [
        {
          name: "Correlation",
          type: "heatmap",
          data: cells,
          label: {
            show: vars.length <= 10,
            fontSize: 10,
            color: "#0f172a",
            formatter: (p: any) => `${Number(p.data.value[2]).toFixed(2)}${p.data.star || ""}`,
          },
        },
      ],
    };
  }

  // 4. MARGINAL PLOT (Main Scatter + Top X Hist/Box + Right Y Hist/Box)
  if (ct === "marginal-plot") {
    const yS = spec.ySeries[0];
    if (!yS) return { title: { text: "Select X and Y", left: "center", top: "middle" } };
    const pts: [number, number][] = [];
    for (let i = 0; i < Math.min(spec.xValues.length, yS.values.length); i += 1) {
      const x = typeof spec.xValues[i] === "number" ? (spec.xValues[i] as number) : Number(spec.xValues[i]);
      const y = yS.values[i];
      if (Number.isFinite(x) && y !== null && Number.isFinite(y)) pts.push([x, y]);
    }
    if (pts.length < 2) return { title: { text: "Need >= 2 numeric pairs", left: "center", top: "middle" } };
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    const yMin = Math.min(...ys);
    const yMax = Math.max(...ys);
    const bCount = 14;
    const xW = Math.max((xMax - xMin) / bCount, 1e-9);
    const yW = Math.max((yMax - yMin) / bCount, 1e-9);
    const xHist = new Array(bCount).fill(0);
    const yHist = new Array(bCount).fill(0);
    xs.forEach((v) => {
      xHist[Math.min(bCount - 1, Math.max(0, Math.floor((v - xMin) / xW)))] += 1;
    });
    ys.forEach((v) => {
      yHist[Math.min(bCount - 1, Math.max(0, Math.floor((v - yMin) / yW)))] += 1;
    });
    const sampled = pts.length > 5000 ? lttbDownsampleXY(xs, ys, 2000) : { xs, ys };

    return {
      title: { text: title, left: 10, top: 4, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          const [x, y] = extractTooltipXY(par);
          if (x === null || y === null) return "";
          if (par.seriesName === "X Marginal") {
            return formatTooltipCard(`${spec.xLabel || "X"} Marginal Bin`, [
              { label: "Center ≈", value: formatTooltipVal(x, 4) },
              { label: "Count", value: formatTooltipVal(y, 0), bold: true },
            ]);
          }
          if (par.seriesName === "Y Marginal") {
            return formatTooltipCard(`${spec.yLabel || yS.name || "Y"} Marginal Bin`, [
              { label: "Center ≈", value: formatTooltipVal(y, 4) },
              { label: "Count", value: formatTooltipVal(x, 0), bold: true },
            ]);
          }
          return formatTooltipCard("Observation", [
            { label: spec.xLabel || "X", value: formatTooltipVal(x, 4) },
            { label: spec.yLabel || yS.name || "Y", value: formatTooltipVal(y, 4), color: par.color, bold: true },
          ]);
        },
      },
      grid: [
        { left: "10%", right: "26%", top: "28%", bottom: "13%" },
        { left: "10%", right: "26%", top: "10%", height: "14%" },
        { left: "77%", right: "5%", top: "28%", bottom: "13%" },
      ],
      xAxis: [
        { gridIndex: 0, type: "value", min: xMin, max: xMax, name: spec.xLabel, nameLocation: "middle", nameGap: 22, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
        { gridIndex: 1, type: "value", min: xMin, max: xMax, show: false },
        { gridIndex: 2, type: "value", min: 0, show: false },
      ],
      yAxis: [
        { gridIndex: 0, type: "value", min: yMin, max: yMax, name: spec.yLabel || yS.name, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
        { gridIndex: 1, type: "value", min: 0, show: false },
        { gridIndex: 2, type: "value", min: yMin, max: yMax, show: false },
      ],
      series: [
        {
          name: "Observations",
          type: "scatter",
          xAxisIndex: 0,
          yAxisIndex: 0,
          symbolSize: 6,
          data: sampled.xs.map((x, k) => [x, sampled.ys[k]]),
          itemStyle: { color: pal.accent, opacity: 0.85 },
        },
        {
          name: "X Marginal",
          type: "bar",
          xAxisIndex: 1,
          yAxisIndex: 1,
          barWidth: "90%",
          data: xHist.map((c, i) => [xMin + (i + 0.5) * xW, c]),
          itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderRadius: [2, 2, 0, 0] },
        },
        {
          name: "Y Marginal",
          type: "bar",
          xAxisIndex: 2,
          yAxisIndex: 2,
          barWidth: "90%",
          data: yHist.map((c, i) => [c, yMin + (i + 0.5) * yW]),
          itemStyle: { color: pal.success, opacity: 0.72, borderRadius: [0, 2, 2, 0] },
        },
      ],
    };
  }

  // 5. HISTOGRAM (Simple, Grouped 1-4 Cols, Multiple Y's, Normal/Lognormal/Weibull Fit)
  if (ct === "histogram") {
    const grouped = buildGroupedBuckets(spec);
    if (grouped.buckets.length === 0) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const nums = grouped.buckets.flatMap((b) => b.vals);
    if (nums.length < 2) return { title: { text: "Need >= 2 numeric values", left: "center", top: "middle" } };
    const minV = Math.min(...nums);
    const histSpec = computeNiceHistogramSpec(nums, spec.bins, {
      binMode: spec.binMode ?? "midpoint",
    });
    const { start: histStart, end: histEnd, curveMin, curveMax, step: binW, binCount, centers, mean, stdev } = histSpec;
    const histScale = spec.histScale ?? "frequency";
    const scaleBarY = (cnt: number, nGrp: number): number => {
      if (histScale === "percent") return (cnt / Math.max(1, nGrp)) * 100;
      if (histScale === "density") return cnt / Math.max(1e-12, nGrp * binW);
      return cnt;
    };
    const scalePdfY = (pdf: number, nObs: number): number => {
      if (histScale === "percent") return pdf * binW * 100;
      if (histScale === "density") return pdf;
      return pdf * nObs * binW;
    };
    const yAxisLabel = histScale === "percent" ? "Percent (%)" : histScale === "density" ? "Density" : "Frequency";
    const series: any[] = [];
    let maxBarY = 0;

    if (grouped.buckets.length > 1) {
      grouped.buckets.slice(0, 12).forEach((b, gi) => {
        const counts = new Array(binCount).fill(0);
        b.vals.forEach((v) => {
          const bi = Math.min(binCount - 1, Math.max(0, Math.floor((v - histStart) / binW)));
          counts[bi] += 1;
        });
        const scaled = counts.map((c) => scaleBarY(c, b.vals.length));
        maxBarY = Math.max(maxBarY, ...scaled);
        series.push({
          name: b.label,
          type: "bar",
          barGap: "-50%",
          data: centers.map((c, idx) => [c, scaled[idx]]),
          itemStyle: { color: palette[gi % palette.length], opacity: 0.52 },
        });
      });
    } else {
      const singleVals = grouped.buckets[0].vals;
      const counts = new Array(binCount).fill(0);
      singleVals.forEach((v) => {
        counts[Math.min(binCount - 1, Math.max(0, Math.floor((v - histStart) / binW)))] += 1;
      });
      const scaled = counts.map((c) => scaleBarY(c, singleVals.length));
      maxBarY = Math.max(maxBarY, ...scaled);
      series.push({
        name: yAxisLabel,
        type: "bar",
        barWidth: "96%",
        data: centers.map((c, i) => [c, scaled[i]]),
        itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderWidth: 1, borderRadius: [2, 2, 0, 0] },
      });
    }

    const fitMode = spec.fitDist ?? (spec.showDensity ? "normal" : "none");
    let maxCurveY = 0;
    let xBoundMin = histStart;
    let xBoundMax = histEnd;
    if (fitMode !== "none") {
      const curvePts: [number, number][] = [];
      if (fitMode === "normal" && stdev > 1e-12) {
        xBoundMin = curveMin;
        xBoundMax = curveMax;
        for (let k = 0; k <= 72; k += 1) {
          const x = curveMin + ((curveMax - curveMin) * k) / 72;
          const pdf = Math.exp(-0.5 * ((x - mean) / stdev) ** 2) / (stdev * Math.sqrt(2 * Math.PI));
          const yVal = scalePdfY(pdf, nums.length);
          maxCurveY = Math.max(maxCurveY, yVal);
          curvePts.push([x, yVal]);
        }
      } else if (fitMode === "lognormal" && minV > 0) {
        const logs = nums.map((v) => Math.log(v));
        const muL = logs.reduce((a, b) => a + b, 0) / logs.length;
        const sdL = Math.sqrt(logs.reduce((a, b) => a + (b - muL) ** 2, 0) / Math.max(1, logs.length - 1));
        if (sdL > 1e-12) {
          xBoundMin = Math.max(1e-6, Math.min(histStart, Math.exp(muL - 2.3 * sdL)));
          xBoundMax = Math.max(histEnd, Math.exp(muL + 2.3 * sdL));
          for (let k = 0; k <= 72; k += 1) {
            const x = Math.max(1e-6, xBoundMin + ((xBoundMax - xBoundMin) * k) / 72);
            const pdf = Math.exp(-0.5 * ((Math.log(x) - muL) / sdL) ** 2) / (x * sdL * Math.sqrt(2 * Math.PI));
            const yVal = scalePdfY(pdf, nums.length);
            maxCurveY = Math.max(maxCurveY, yVal);
            curvePts.push([x, yVal]);
          }
        }
      } else if (fitMode === "weibull" && minV > 0) {
        const cv = stdev / Math.max(mean, 1e-12);
        const kShape = Math.max(0.5, Math.min(12, Math.pow(cv, -1.086)));
        const lambda = mean / Math.exp(Math.log(Math.max(0.4, 1 - 0.1 * (1 / kShape))));
        xBoundMin = Math.max(1e-6, Math.min(histStart, curveMin));
        xBoundMax = Math.max(histEnd, curveMax);
        for (let m = 0; m <= 72; m += 1) {
          const x = Math.max(1e-6, xBoundMin + ((xBoundMax - xBoundMin) * m) / 72);
          const t = x / Math.max(lambda, 1e-9);
          const pdf = (kShape / lambda) * Math.pow(t, kShape - 1) * Math.exp(-Math.pow(t, kShape));
          const yVal = scalePdfY(pdf, nums.length);
          maxCurveY = Math.max(maxCurveY, yVal);
          curvePts.push([x, yVal]);
        }
      }
      if (curvePts.length > 0) {
        series.push({
          name: `${fitMode[0].toUpperCase()}${fitMode.slice(1)} Fit`,
          type: "line",
          smooth: true,
          symbol: "none",
          data: curvePts,
          lineStyle: { color: pal.danger, width: 2.1 },
        });
      }
    }

    const histYMax = Math.max(histScale === "density" ? 1e-6 : 1, maxBarY, maxCurveY) * 1.12;
    const xTickSpec = computeUniformAxisTicks(xBoundMin, xBoundMax, 0.02, 7);
    const histLegend = !compact && series.length > 1;
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: compact ? 11 : 12.5, fontWeight: 600, color: pal.text } },
      legend: histLegend ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      grid: { left: 16, right: 18, top: compact ? 30 : histLegend ? 58 : 40, bottom: 36, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: any) => {
          const arr = Array.isArray(params) ? params : [params];
          if (arr.length === 0) return "";
          const rawX = Number(arr[0]?.axisValue ?? (Array.isArray(arr[0]?.value) ? arr[0].value[0] : NaN));
          const lines: string[] = [];
          if (Number.isFinite(rawX) && rawX >= histStart - 1e-12 && rawX <= histEnd + 1e-12) {
            const bi = Math.min(binCount - 1, Math.max(0, Math.floor((rawX - histStart) / binW)));
            const lo = histStart + bi * binW;
            const hi = lo + binW;
            const mid = centers[bi] ?? 0.5 * (lo + hi);
            lines.push(`<strong>Bin [${fmtVal(lo, 4)}, ${fmtVal(hi, 4)}${bi === binCount - 1 ? "]" : ")"}</strong>`);
            lines.push(`Bin Size: <b>${fmtVal(binW, 4)}</b> &nbsp;|&nbsp; Midpoint: <b>${fmtVal(mid, 4)}</b>`);
          } else if (Number.isFinite(rawX)) {
            lines.push(`<strong>X: ${fmtVal(rawX, 4)}</strong>`);
          }
          for (const pt of arr) {
            const val = Array.isArray(pt?.value) ? Number(pt.value[1]) : Number(pt?.value);
            if (pt?.seriesName && Number.isFinite(val)) {
              const unit = histScale === "percent" ? "%" : "";
              lines.push(`${pt.marker ?? ""}${pt.seriesName}: <b>${fmtVal(val, histScale === "frequency" ? 0 : 3)}${unit}</b>`);
            }
          }
          return lines.join("<br/>");
        },
      },
      xAxis: {
        type: "value",
        min: xTickSpec.min,
        max: xTickSpec.max,
        interval: xTickSpec.interval,
        name: compact ? "" : spec.yLabel || spec.ySeries[0]?.name || "Value",
        nameLocation: "middle",
        nameGap: 22,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: {
          color: pal.muted,
          fontSize: 9.5,
          formatter: (v: number) => formatUniformTick(v, xTickSpec.decimals),
        },
      },
      yAxis: { type: "value", min: 0, max: histYMax, name: compact ? "" : yAxisLabel, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
      series,
    };
  }

  // 6. DOTPLOT (Simple, With Groups 1-4 Cols, Multiple Y's, Stacked dots)
  if (ct === "dotplot") {
    const grouped = buildGroupedBuckets(spec);
    if (grouped.buckets.length === 0) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const pairs: { val: number; grp: string }[] = [];
    grouped.buckets.forEach((b) => {
      b.vals.forEach((v) => pairs.push({ val: v, grp: b.label }));
    });
    if (pairs.length < 2) return { title: { text: "Need >= 2 values", left: "center", top: "middle" } };
    const minV = Math.min(...pairs.map((p) => p.val));
    const maxV = Math.max(...pairs.map((p) => p.val));
    const span = Math.max(maxV - minV, 1e-9);
    const binCount = Math.min(35, Math.max(10, spec.bins ?? 22));
    const binW = span / binCount;
    const binStack = new Map<number, number>();
    const byGroup = new Map<string, [number, number][]>();

    pairs
      .slice()
      .sort((a, b) => a.val - b.val)
      .forEach((p) => {
        const bi = Math.min(binCount - 1, Math.max(0, Math.floor((p.val - minV) / binW)));
        const lvl = (binStack.get(bi) ?? 0) + 1;
        binStack.set(bi, lvl);
        const cx = minV + (bi + 0.5) * binW;
        if (!byGroup.has(p.grp)) byGroup.set(p.grp, []);
        byGroup.get(p.grp)!.push([cx, lvl]);
      });

    const maxStack = Math.max(1, ...Array.from(binStack.values()));
    const dotSize = Math.max(4, Math.min(11, Math.floor(175 / maxStack)));

    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: byGroup.size > 1 ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      grid: { left: 22, right: 20, top: byGroup.size > 1 ? 58 : 40, bottom: 38, containLabel: true },
      tooltip: {
        trigger: "item",
        formatter: (p: any) =>
          formatTooltipCard(p.seriesName || title, [
            { label: "Bin ≈", value: formatTooltipVal(p.value?.[0], 3) },
            { label: "Stack #", value: formatTooltipVal(p.value?.[1], 0), color: p.color, bold: true },
          ]),
      },
      xAxis: { type: "value", scale: true, name: spec.yLabel || spec.ySeries[0]?.name || "Value", nameLocation: "middle", nameGap: 24, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", min: 0, max: maxStack + 1, name: "Stack", nameLocation: "middle", nameGap: 36, splitLine: { show: false }, axisLabel: { color: pal.muted, fontSize: 10 } },
      series: Array.from(byGroup.entries()).map(([grp, pts], gi) => ({
        name: grp,
        type: "scatter",
        symbolSize: dotSize,
        data: pts,
        itemStyle: { color: palette[gi % palette.length], opacity: 0.9 },
      })),
    };
  }

  // 7. STEM-AND-LEAF (Horizontal Stem Bars)
  if (ct === "stem-and-leaf") {
    const sl = spec.stemLeafData;
    if (!sl) return { title: { text: "Computing Stem-and-Leaf...", left: "center", top: "middle" } };
    const rev = sl.stems.slice().reverse();
    return {
      title: {
        text: `${title} (Leaf Unit = ${sl.leaf_unit})`,
        left: 10,
        top: 6,
        textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
      },
      grid: { left: 18, right: 26, top: 40, bottom: 36, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const idx = par[0]?.dataIndex ?? 0;
          const row = rev[idx];
          return `Stem <b>${row.stem_label}</b> (${row.depth || "—"})<br/>Count: ${row.count}<br/>Leaves: ${row.leaves.join(" ") || "(empty)"}`;
        },
      },
      xAxis: { type: "value", min: 0, name: "Leaf Count", nameLocation: "middle", nameGap: 22, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: {
        type: "category",
        data: rev.map((r) => `${r.depth.padStart(4, " ")} | ${r.stem_label}`),
        axisLabel: { color: pal.text, fontSize: 10, fontFamily: "monospace" },
      },
      series: [
        {
          name: "Leaves",
          type: "bar",
          data: rev.map((r) => ({
            value: r.count,
            itemStyle: {
              color: r.is_median ? pal.amber : pal.bar,
              borderColor: r.is_median ? pal.amber : pal.barBorder,
              borderRadius: [0, 3, 3, 0],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: pal.text,
            fontFamily: "monospace",
            fontSize: 10,
            formatter: (p: any) => rev[p.dataIndex]?.leaves.join("") || "",
          },
        },
      ],
    };
  }

  // 8. PROBABILITY PLOT (Single, Multiple Y's, or With Groups 1-4 Cols) — Percent Probability Scale
  if (ct === "probability-plot") {
    const grouped = buildGroupedBuckets(spec);
    const pp = spec.probPlotData;
    if (pp && grouped.buckets.length <= 1) {
      const adTxt = `AD=${pp.anderson_darling.ad.toFixed(3)}${pp.anderson_darling.p_value != null ? `, P=${pp.anderson_darling.p_value.toFixed(3)}` : ""}`;
      const allZ = [...pp.points.z, ...pp.fit_line.z, ...pp.confidence_bands.z];
      const percentCfg = buildNormalProbPercentAxisConfig(allZ, pal.grid, pal.muted, compact, "Percent");
      const xAxisSpec = computeSnappedUniformAxis(
        [...pp.points.x, ...pp.fit_line.x, ...pp.confidence_bands.x_low, ...pp.confidence_bands.x_high],
        0.04,
        6
      );
      return {
        title: {
          text: `${title} (${pp.distribution.toUpperCase()} • ${adTxt})`,
          left: "center",
          top: 6,
          textStyle: { fontSize: 12, fontWeight: 600, color: pal.text },
        },
        legend: { bottom: 4, left: "center", textStyle: { color: pal.muted, fontSize: 10 } },
        grid: { left: compact ? 46 : 58, right: 20, top: 44, bottom: compact ? 36 : 58 },
        tooltip: {
          trigger: "item",
          formatter: (par: any) => {
            if (!Array.isArray(par.value)) return "";
            const pct = (normCdfApprox(par.value[1]) * 100).toFixed(2);
            return `Value: <b>${fmtVal(par.value[0], 4)}</b><br/>Percent: <b>${pct}%</b><br/>Z: <b>${fmtVal(par.value[1], 3)}</b>`;
          },
        },
        xAxis: {
          type: "value",
          ...xAxisSpec,
          name: pp.variable,
          nameLocation: "middle",
          nameGap: 24,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10, showMinLabel: true, showMaxLabel: true },
        },
        yAxis: percentCfg.yAxisConfig,
        series: [
          { name: "95% Lower CI", type: "line", symbol: "none", smooth: 0.15, data: pp.confidence_bands.x_low.map((x, i) => [x, pp.confidence_bands.z[i]]), lineStyle: { color: pal.danger, type: "solid", width: 1.15, opacity: 0.72 } },
          { name: "95% Upper CI", type: "line", symbol: "none", smooth: 0.15, data: pp.confidence_bands.x_high.map((x, i) => [x, pp.confidence_bands.z[i]]), lineStyle: { color: pal.danger, type: "solid", width: 1.15, opacity: 0.72 } },
          {
            name: "Fit Line",
            type: "line",
            symbol: "none",
            data: pp.fit_line.x.map((x, i) => [x, pp.fit_line.z[i]]),
            lineStyle: { color: pal.danger, width: 2 },
            markLine: {
              symbol: ["none", "none"],
              silent: true,
              animation: false,
              data: percentCfg.markLineData,
            },
          },
          { name: "Data", type: "scatter", symbolSize: 6.2, data: pp.points.x.map((x, i) => [x, pp.points.z[i]]), itemStyle: { color: pal.accent } },
        ],
      };
    }
    // Multi-Y or Grouped Normal Probability Plot (Benard median ranks + full [0.1%, 99.9%] fit lines)
    const validBuckets = grouped.buckets.filter((b) => b.vals.length >= 3).slice(0, 12);
    if (validBuckets.length === 0) return { title: { text: "Need >= 3 numeric values per series", left: "center", top: "middle" } };
    const ppSeries: any[] = [];
    const allX: number[] = [];
    const allZ: number[] = [];
    const zSpan = 3.090232306;
    validBuckets.forEach((b, bi) => {
      const sorted = b.vals.slice().sort((a, b2) => a - b2);
      const n = sorted.length;
      const color = palette[bi % palette.length];
      const pts = sorted.map((x, i) => {
        const z = normPpfApprox((i + 1 - 0.3) / (n + 0.4));
        allX.push(x);
        allZ.push(z);
        return [x, z];
      });
      const mean = sorted.reduce((a, v) => a + v, 0) / n;
      const sd = Math.sqrt(sorted.reduce((a, v) => a + (v - mean) ** 2, 0) / Math.max(1, n - 1));
      if (sd > 1e-12) {
        allX.push(mean - zSpan * sd, mean + zSpan * sd);
        ppSeries.push({
          name: `${b.label} Fit`,
          type: "line",
          symbol: "none",
          data: [
            [mean - zSpan * sd, -zSpan],
            [mean + zSpan * sd, zSpan],
          ],
          lineStyle: { color, width: 1.7, type: validBuckets.length > 1 ? "solid" : "dashed" },
        });
      }
      ppSeries.push({
        name: b.label,
        type: "scatter",
        symbolSize: 6,
        data: pts,
        itemStyle: { color },
      });
    });
    const percentCfg = buildNormalProbPercentAxisConfig(allZ, pal.grid, pal.muted, compact, "Percent");
    if (ppSeries.length > 0) {
      ppSeries[0].markLine = {
        symbol: ["none", "none"],
        silent: true,
        animation: false,
        data: percentCfg.markLineData,
      };
    }
    const xAxisSpec = computeSnappedUniformAxis(allX, 0.04, 6);
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: { bottom: 4, left: "center", textStyle: { color: pal.muted, fontSize: 10 } },
      grid: { left: compact ? 46 : 58, right: 20, top: 44, bottom: compact ? 36 : 58 },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          if (!Array.isArray(par.value)) return "";
          const pct = (normCdfApprox(par.value[1]) * 100).toFixed(2);
          return `<b>${par.seriesName || ""}</b><br/>Value: <b>${fmtVal(par.value[0], 4)}</b><br/>Percent: <b>${pct}%</b><br/>Z: <b>${fmtVal(par.value[1], 3)}</b>`;
        },
      },
      xAxis: {
        type: "value",
        ...xAxisSpec,
        name: spec.yLabel || validBuckets[0].yName,
        nameLocation: "middle",
        nameGap: 24,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: { color: pal.muted, fontSize: 10, showMinLabel: true, showMaxLabel: true },
      },
      yAxis: percentCfg.yAxisConfig,
      series: ppSeries,
    };
  }

  // 9. EMPIRICAL CDF (Simple, Multiple Y's, or With Groups 1-4 Cols + Normal CDF overlay)
  if (ct === "ecdf") {
    const grouped = buildGroupedBuckets(spec);
    if (grouped.buckets.length === 0) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const series: any[] = [];
    grouped.buckets.slice(0, 12).forEach((b, gi) => {
      const vals = b.vals.slice().sort((a, b2) => a - b2);
      const n = vals.length;
      const stepPts = vals.map((x, i) => [x, Number((((i + 1) / n) * 100).toFixed(2))]);
      series.push({
        name: b.label,
        type: "line",
        step: "end",
        symbolSize: n > 80 ? 0 : 4,
        data: stepPts,
        lineStyle: { color: palette[gi % palette.length], width: 2.1 },
        itemStyle: { color: palette[gi % palette.length] },
      });
    });

    if (spec.showDensity) {
      const all = grouped.buckets.flatMap((b) => b.vals);
      if (all.length >= 2) {
        const m = all.reduce((a, b) => a + b, 0) / all.length;
        const sd = Math.sqrt(all.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, all.length - 1));
        const minV = Math.min(...all);
        const maxV = Math.max(...all);
        if (sd > 1e-12) {
          const theo = Array.from({ length: 50 }, (_, k) => {
            const x = minV + ((maxV - minV) * k) / 49;
            return [x, Number((normCdfApprox((x - m) / sd) * 100).toFixed(2))];
          });
          series.push({
            name: "Normal CDF Fit",
            type: "line",
            smooth: true,
            symbol: "none",
            data: theo,
            lineStyle: { color: pal.danger, type: "dashed", width: 1.8 },
          });
        }
      }
    }

    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } },
      grid: { left: 22, right: 20, top: 58, bottom: 38, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const [xVal] = extractTooltipXY(first);
          return formatAxisSeriesTooltip(par, {
            header: () => `${spec.yLabel || grouped.buckets[0]?.yName || "Value"}: ${formatTooltipVal(xVal, 4)}`,
            valueDigits: 2,
            unit: "%",
          });
        },
      },
      xAxis: { type: "value", scale: true, name: spec.yLabel || grouped.buckets[0].yName, nameLocation: "middle", nameGap: 24, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: { type: "value", min: 0, max: 100, name: "Cumulative %", nameLocation: "middle", nameGap: 38, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10, formatter: "{value}%" } },
      series,
    };
  }

  // 10. PROBABILITY DISTRIBUTION PLOT
  if (ct === "prob-dist") {
    const pd = spec.probDistData;
    if (!pd) return { title: { text: "Computing Distribution...", left: "center", top: "middle" } };
    const mode = pd.view_mode ?? "probability";
    const isCdf = pd.curve_mode === "cdf";
    const isSingle = mode === "single";
    const isMulti = (mode === "vary_params" || mode === "two_distributions") && Array.isArray(pd.extra_series) && pd.extra_series.length > 0;
    const yAxisTitle = isCdf ? "Cumulative Probability" : pd.is_discrete ? "Probability" : "Density";

    const pPct = (pd.shaded_prob * 100).toFixed(2);
    const cutoffTxt = [
      pd.c_low != null ? `x₁=${fmtVal(pd.c_low, 4)}` : "",
      pd.c_high != null ? `x₂=${fmtVal(pd.c_high, 4)}` : "",
    ].filter(Boolean).join(", ");
    const subText = isSingle || isMulti
      ? (pd.subtitle ?? pd.distribution.toUpperCase())
      : `Shaded P = ${pd.shaded_prob.toFixed(4)} (${pPct}%)${cutoffTxt ? ` • ${cutoffTxt}` : ""}`;
    const subStyle = isSingle || isMulti
      ? { color: pal.muted, fontWeight: 500, fontSize: 11 }
      : { color: pal.accent, fontWeight: 600, fontSize: 11 };

    if (isMulti && pd.extra_series) {
      const multi = pd.extra_series;
      if (pd.is_discrete) {
        const tickInterval = pd.xs.length > 24 ? Math.ceil(pd.xs.length / 10) - 1 : pd.xs.length > 10 ? 1 : 0;
        return {
          title: { text: title, subtext: subText, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text }, subtextStyle: subStyle },
          legend: { show: true, top: 44, left: "center", textStyle: { color: pal.text, fontSize: 10.5 } },
          grid: { left: compact ? 24 : 48, right: 20, top: 82, bottom: 42, containLabel: true },
          tooltip: {
            trigger: "axis",
            formatter: (par: any) => {
              const first = Array.isArray(par) ? par[0] : par;
              const idx = first?.dataIndex ?? -1;
              return formatTooltipCard(
                `X = ${pd.xs[idx]}`,
                (Array.isArray(par) ? par : [par]).map((pItem: any) => ({
                  label: pItem.seriesName ?? "P(X = x)",
                  value: formatTooltipVal(Number(pItem.value), 6),
                  color: pItem.color ?? pal.bar,
                })),
                subText
              );
            },
          },
          xAxis: {
            type: "category",
            name: "X",
            nameLocation: "middle",
            nameGap: 24,
            data: pd.xs.map(String),
            axisLabel: { color: pal.muted, fontSize: 10, interval: tickInterval },
          },
          yAxis: {
            type: "value",
            min: 0,
            ...(isCdf ? { max: 1.05 } : {}),
            name: yAxisTitle,
            nameLocation: "middle",
            nameGap: 40,
            splitLine: { lineStyle: { color: pal.grid } },
            axisLabel: { color: pal.muted, fontSize: 10 },
          },
          series: multi.map((s, sIdx) => ({
            name: s.label,
            type: isCdf ? "line" : "bar",
            ...(isCdf ? { step: "end", symbol: "circle", symbolSize: 4 } : {}),
            data: s.ys,
            ...(isCdf
              ? { lineStyle: { color: palette[sIdx % palette.length], width: 2.2 }, itemStyle: { color: palette[sIdx % palette.length] } }
              : { itemStyle: { color: palette[sIdx % palette.length], opacity: 0.85, borderRadius: [2, 2, 0, 0] } }),
          })),
        };
      }

      const maxMultiY = Math.max(
        ...multi.flatMap((s) => s.ys.filter((v) => typeof v === "number" && Number.isFinite(v))),
        1e-6
      );
      return {
        title: { text: title, subtext: subText, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text }, subtextStyle: subStyle },
        legend: { show: true, top: 44, left: "center", textStyle: { color: pal.text, fontSize: 10.5 } },
        grid: { left: compact ? 24 : 48, right: 20, top: 82, bottom: 40, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const [xVal] = extractTooltipXY(first);
            return formatAxisSeriesTooltip(par, {
              header: () => `X = ${formatTooltipVal(xVal, 4)}`,
              subheader: () => subText,
              valueDigits: 5,
            });
          },
        },
        xAxis: { type: "value", scale: true, name: "X", nameLocation: "middle", nameGap: 24, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
        yAxis: {
          type: "value",
          min: 0,
          max: isCdf ? 1.05 : Number((maxMultiY * 1.18).toPrecision(4)),
          name: yAxisTitle,
          nameLocation: "middle",
          nameGap: 40,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10 },
        },
        series: multi.map((s, sIdx) => ({
          name: s.label,
          type: "line",
          smooth: true,
          symbol: "none",
          data: s.xs.map((xv, i) => [xv, s.ys[i]]),
          lineStyle: { color: palette[sIdx % palette.length], width: 2.2 },
        })),
      };
    }

    if (pd.is_discrete) {
      const tickInterval = pd.xs.length > 24 ? Math.ceil(pd.xs.length / 10) - 1 : pd.xs.length > 10 ? 1 : 0;
      const maxDiscreteY = Math.max(...pd.ys.filter((v) => typeof v === "number" && Number.isFinite(v)), 1e-6);
      return {
        title: { text: title, subtext: subText, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text }, subtextStyle: subStyle },
        grid: { left: compact ? 24 : 48, right: 20, top: 66, bottom: 40, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const idx = first?.dataIndex ?? -1;
            const xVal = pd.xs[idx];
            const prob = pd.ys[idx];
            if (prob == null || !Number.isFinite(prob)) return "";
            const inShaded = !isSingle && Boolean(pd.shaded_mask?.[idx]);
            const rows: { label: string; value: string; color?: string; bold?: boolean }[] = [
              { label: isCdf ? "P(X ≤ x)" : "P(X = x)", value: `${formatTooltipVal(prob, 6)} (${(prob * 100).toFixed(2)}%)`, color: inShaded ? pal.danger : pal.bar, bold: true },
            ];
            if (!isSingle) {
              rows.push({ label: "Region", value: inShaded ? "Shaded" : "Unshaded" });
            }
            return formatTooltipCard(`X = ${formatTooltipVal(xVal, 0)}`, rows, subText);
          },
        },
        xAxis: {
          type: "category",
          name: "X",
          nameLocation: "middle",
          nameGap: 24,
          data: pd.xs.map(String),
          axisLabel: { color: pal.muted, fontSize: 10, interval: tickInterval },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: isCdf ? 1.05 : Number((maxDiscreteY * 1.15).toPrecision(3)),
          name: yAxisTitle,
          nameLocation: "middle",
          nameGap: 40,
          splitLine: { lineStyle: { color: pal.grid } },
          axisLabel: { color: pal.muted, fontSize: 10 },
        },
        series: [
          {
            name: yAxisTitle,
            type: "bar",
            barCategoryGap: "0%",
            barGap: "0%",
            data: pd.ys.map((y, idx) => ({
              value: y,
              itemStyle: {
                color: !isSingle && pd.shaded_mask?.[idx] ? pal.danger : pal.bar,
                borderColor: pal.barBorder,
                borderWidth: 1,
                borderRadius: 0,
              },
            })),
          },
        ],
      };
    }

    const markLines: any[] = [];
    if (!isSingle) {
      const buildCutoffPill = (val: number, dist: number) => ({
        xAxis: val,
        lineStyle: { color: pal.danger, type: "dashed", width: 1.6 },
        label: {
          show: true,
          formatter: fmtVal(val, 3),
          position: "insideEndTop" as const,
          distance: dist,
          backgroundColor: pal.danger,
          color: "#ffffff",
          padding: [2, 6],
          borderRadius: 3,
          fontSize: 10,
          fontWeight: 600,
        },
      });
      if (pd.c_low != null) markLines.push(buildCutoffPill(pd.c_low, 6));
      if (pd.c_high != null) markLines.push(buildCutoffPill(pd.c_high, pd.c_low != null ? 26 : 6));
    }
    const maxPdfY = Math.max(...pd.ys.filter((v) => typeof v === "number" && Number.isFinite(v)), 1e-6);

    return {
      title: { text: title, subtext: subText, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text }, subtextStyle: subStyle },
      grid: { left: compact ? 24 : 48, right: 20, top: 68, bottom: 38, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const [xVal] = extractTooltipXY(first);
          return formatAxisSeriesTooltip(par, {
            header: () => `X = ${formatTooltipVal(xVal, 4)}`,
            subheader: () => subText,
            valueDigits: 5,
          });
        },
      },
      xAxis: { type: "value", scale: true, name: "X", nameLocation: "middle", nameGap: 24, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
      yAxis: {
        type: "value",
        min: 0,
        max: isCdf ? 1.05 : Number((maxPdfY * 1.2).toPrecision(4)),
        name: yAxisTitle,
        nameLocation: "middle",
        nameGap: 40,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: { color: pal.muted, fontSize: 10 },
      },
      series: [
        ...(!isSingle
          ? [
              {
                name: "Shaded Probability",
                type: "line" as const,
                symbol: "none",
                connectNulls: false,
                data: pd.xs.map((x, i) => [x, pd.shaded_ys?.[i] ?? null]),
                lineStyle: { width: 0 },
                areaStyle: { color: "rgba(225, 29, 72, 0.35)" },
              },
            ]
          : []),
        {
          name: yAxisTitle,
          type: "line",
          smooth: true,
          symbol: "none",
          data: pd.xs.map((x, i) => [x, pd.ys[i]]),
          lineStyle: { color: pal.accent, width: 2.2 },
          ...(isSingle ? { areaStyle: { color: pal.accent, opacity: 0.1 } } : {}),
          markLine: markLines.length ? { silent: true, symbol: ["none", "none"], data: markLines } : undefined,
        },
      ],
    };
  }

  // 11. BOXPLOT (One Y Simple / One Y With Groups [1-4 cols] / Multiple Y's Simple / Multiple Y's With Groups)
  if (ct === "boxplot") {
    const grouped = buildGroupedBuckets(spec);
    const categories = grouped.buckets;
    if (categories.length === 0) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const bxOpt = spec.ivView ?? {};
    const showIqrBox = bxOpt.showIqrBox ?? true;
    const showOutliers = bxOpt.showOutliers ?? true;
    const showMeanSym = bxOpt.showMeanSymbol ?? true;
    const showMedianSym = bxOpt.showMedianSymbol ?? false;
    const showRangeBox = bxOpt.showRangeBox ?? false;
    const showPoints = bxOpt.showPoints ?? false;
    const transpose = bxOpt.transposeAxes ?? false;

    const boxData: any[] = [];
    const outlierPts: [number, number][] = [];
    const meanPts: [number, number][] = [];
    const medianPts: [number, number][] = [];
    const indivPts: [number, number][] = [];
    const rangeSegs: [number, number, number][] = [];

    categories.forEach((cat, idx) => {
      const sorted = cat.vals.slice().sort((a, b) => a - b);
      const q1 = weibullPercentile(sorted, 0.25);
      const med = weibullPercentile(sorted, 0.5);
      const q3 = weibullPercentile(sorted, 0.75);
      const iqr = q3 - q1;
      const loFence = q1 - 1.5 * iqr;
      const hiFence = q3 + 1.5 * iqr;
      const inliers = sorted.filter((v) => v >= loFence && v <= hiFence);
      const cColor = categories.length > 1 ? palette[cat.colorIndex % palette.length] : pal.bar;
      boxData.push({
        value: [
          inliers.length > 0 ? inliers[0] : sorted[0],
          q1,
          med,
          q3,
          inliers.length > 0 ? inliers[inliers.length - 1] : sorted[sorted.length - 1],
        ],
        itemStyle: categories.length > 1 ? { color: cColor, opacity: 0.35, borderColor: cColor, borderWidth: 1.6 } : undefined,
      });
      meanPts.push(transpose ? [sorted.reduce((a, b) => a + b, 0) / sorted.length, idx] : [idx, sorted.reduce((a, b) => a + b, 0) / sorted.length]);
      medianPts.push(transpose ? [med, idx] : [idx, med]);
      rangeSegs.push([idx, sorted[0], sorted[sorted.length - 1]]);
      sorted.forEach((v, vi) => {
        if (v < loFence || v > hiFence) outlierPts.push(transpose ? [v, idx] : [idx, v]);
        if (showPoints) {
          const jitter = ((vi % 7) - 3) * 0.045;
          indivPts.push(transpose ? [v, idx + jitter] : [idx + jitter, v]);
        }
      });
    });
    const axisLabels = categories.map((c) => c.axisLabel);
    const fullLabels = categories.map((c) => c.label);
    const flatLabels = categories.map((c) => c.levels[c.levels.length - 1] || c.yName);
    const axisCfg = computeSmartCategoryAxis(flatLabels, containerWidth);
    const maxLines = Math.max(1, ...axisLabels.map((l) => l.split("\n").length));
    const bottomSpace = Math.max(axisCfg.bottomMargin, 18 + maxLines * 14);
    const boxAllVals = categories.flatMap((c) => c.vals);
    const yClean = computeCleanAxisSpec(boxAllVals, 0.05);
    const catAxisDef = {
      type: "category" as const,
      data: axisLabels,
      axisLabel: { color: pal.muted, fontSize: 10, rotate: transpose || maxLines > 1 ? 0 : axisCfg.rotate, interval: maxLines > 1 ? 0 : axisCfg.interval, hideOverlap: maxLines === 1, lineHeight: 13 },
    };
    const valAxisDef = {
      type: "value" as const,
      scale: true,
      min: yClean.min,
      max: yClean.max,
      name: spec.yLabel || categories[0]?.yName || "",
      nameLocation: "middle" as const,
      nameGap: transpose ? 28 : 44,
      splitLine: { lineStyle: { color: pal.grid } },
      axisLabel: { color: pal.muted, fontSize: 11, showMinLabel: yClean.showMinLabel, showMaxLabel: yClean.showMaxLabel },
    };
    const refMarks = (spec.refLinesY || []).filter(Number.isFinite).map((yv) => (transpose ? { xAxis: yv } : { yAxis: yv }));
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } },
      grid: { left: 22, right: 20, top: 58, bottom: bottomSpace, containLabel: true },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          const i = par.dataIndex ?? 0;
          if (par.seriesName === "Boxplot" && Array.isArray(par.value)) {
            const vals = par.value.length >= 6 ? par.value.slice(1) : par.value;
            const [wLo, q1, med, q3, wHi] = vals;
            const n = categories[i]?.vals.length;
            return formatTooltipCard(
              fullLabels[i] || "Boxplot",
              [
                { label: "Whisker High", value: formatTooltipVal(wHi, 4) },
                { label: "Q3 (75%)", value: formatTooltipVal(q3, 4) },
                { label: "Median", value: formatTooltipVal(med, 4), bold: true },
                { label: "Q1 (25%)", value: formatTooltipVal(q1, 4) },
                { label: "Whisker Low", value: formatTooltipVal(wLo, 4) },
                ...(Number.isFinite(q3 - q1) ? [{ label: "IQR", value: formatTooltipVal(q3 - q1, 4) }] : []),
                ...(n != null ? [{ label: "N", value: n }] : []),
              ]
            );
          }
          const catIdx = Array.isArray(par.value) ? Math.round(Number(transpose ? par.value[1] : par.value[0])) : i;
          const yVal = Array.isArray(par.value) ? (transpose ? par.value[0] : par.value[1]) : par.value;
          return formatTooltipCard(fullLabels[catIdx] || fullLabels[i] || "", [
            { label: par.seriesName || "Value", value: formatTooltipVal(yVal, 4), color: par.color, bold: true },
          ]);
        },
      },
      xAxis: transpose ? valAxisDef : catAxisDef,
      yAxis: transpose ? catAxisDef : valAxisDef,
      series: [
        ...(showIqrBox
          ? [{ name: "Boxplot", type: "boxplot" as const, layout: (transpose ? "vertical" : "horizontal") as "vertical" | "horizontal", data: boxData, itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderWidth: 1.5 }, ...(refMarks.length > 0 ? { markLine: { symbol: "none", silent: true, lineStyle: { color: pal.danger, type: "dashed" as const }, data: refMarks } } : {}) }]
          : []),
        ...(showRangeBox
          ? [{
              name: "Range Box",
              type: "custom" as const,
              renderItem: (_params: any, api: any) => {
                const idx = api.value(0);
                const lo = api.value(1);
                const hi = api.value(2);
                const p1 = api.coord(transpose ? [lo, idx] : [idx, lo]);
                const p2 = api.coord(transpose ? [hi, idx] : [idx, hi]);
                return { type: "line" as const, shape: { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] }, style: { stroke: pal.muted, lineWidth: 1.5, lineDash: [3, 3] } };
              },
              data: rangeSegs,
            }]
          : []),
        ...(showPoints ? [{ name: "Individual", type: "scatter" as const, symbolSize: 4.5, data: indivPts, itemStyle: { color: pal.accent, opacity: 0.65 } }] : []),
        ...(showMedianSym ? [{ name: "Median", type: "scatter" as const, symbol: "circle", symbolSize: 7, data: medianPts, itemStyle: { color: "#D97706", borderColor: "#fff", borderWidth: 1 } }] : []),
        ...(bxOpt.connectMedians && medianPts.length > 1 ? [{ name: "Median Connect", type: "line" as const, symbol: "none", data: medianPts, lineStyle: { color: "#D97706", width: 1.6, type: "dashed" as const } }] : []),
        ...(showMeanSym ? [{ name: "Mean", type: "scatter" as const, symbol: "diamond", symbolSize: 8, data: meanPts, itemStyle: { color: pal.success, borderColor: "#ffffff", borderWidth: 1 } }] : []),
        ...(bxOpt.connectMeans && meanPts.length > 1
          ? [{ name: "Mean Connect", type: "line" as const, symbol: "none", data: meanPts, lineStyle: { color: pal.success, width: 1.8 } }]
          : []),
        ...(showOutliers && outlierPts.length > 0 ? [{ name: "Outliers", type: "scatter" as const, symbolSize: 6, data: outlierPts, itemStyle: { color: pal.danger } }] : []),
      ],
    };
  }

  // 12. INTERVAL PLOT & 13. INDIVIDUAL VALUE PLOT (Minitab Beeswarm + Multi-Level Grouping + Multi-Y + Data View)
  if (ct === "interval" || ct === "individual-value") {
    const grouped = buildGroupedBuckets(spec);
    const categories = grouped.buckets;
    if (categories.length === 0) return { title: { text: "Select Y column", left: "center", top: "middle" } };
    const ivView = spec.ivView ?? {};
    const showPoints = ct === "individual-value" ? (ivView.showPoints ?? true) : false;
    const showMeanSym = ct === "interval" ? true : (ivView.showMeanSymbol ?? false);
    const showMedianSym = ct === "individual-value" ? (ivView.showMedianSymbol ?? false) : false;
    const showCenterBar = ct === "individual-value" ? (ivView.showCenterBar ?? true) : false;
    const connectMeans = ivView.connectMeans ?? false;
    const showCi = ct === "interval" ? true : (ivView.showCi ?? spec.ivShowCi ?? false);

    const intervals = categories.map((cat, idx) => {
      const n = cat.vals.length;
      const sorted = cat.vals.slice().sort((a, b) => a - b);
      const mean = cat.vals.reduce((a, b) => a + b, 0) / n;
      const med = weibullPercentile(sorted, 0.5);
      const sd = n > 1 ? Math.sqrt(cat.vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
      const half = n > 1 ? tCrit975(n - 1) * (sd / Math.sqrt(n)) : 0;
      const centerVal = spec.ivStat === "median" ? med : mean;
      return [idx, mean - half, centerVal, mean + half, n, med, mean];
    });
    const axisLabels = categories.map((c) => c.axisLabel);
    const fullLabels = categories.map((c) => c.label);
    const flatLabels = categories.map((c) => c.levels[c.levels.length - 1] || c.yName);
    const axisCfg = computeSmartCategoryAxis(flatLabels, containerWidth);
    const maxLines = Math.max(1, ...axisLabels.map((l) => l.split("\n").length));
    const bottomSpace = Math.max(axisCfg.bottomMargin, 18 + maxLines * 14);
    const series: any[] = [];

    if (ct === "individual-value" && showPoints) {
      // Symmetric Minitab density beeswarm per group
      const multiBucket = categories.length > 1;
      if (multiBucket) {
        const groupedPts = categories.map((cat, gi) => {
          const offsets = computeBeeswarmOffsets(cat.vals, 46);
          return {
            name: fullLabels[gi],
            color: palette[cat.colorIndex % palette.length],
            pts: cat.vals.map((v, k) => [gi + offsets[k], v] as [number, number]),
          };
        });
        // Render one series when > 6 categories to keep legend readable, coloring per point
        if (groupedPts.length > 6) {
          series.push({
            name: "Individual Values",
            type: "scatter",
            symbolSize: categories.flatMap((c) => c.vals).length > 800 ? 4.5 : 5.8,
            data: groupedPts.flatMap((gp) =>
              gp.pts.map((pt) => ({ value: pt, itemStyle: { color: gp.color, opacity: 0.8 } }))
            ),
          });
        } else {
          groupedPts.forEach((gp) => {
            series.push({
              name: gp.name,
              type: "scatter",
              symbolSize: categories.flatMap((c) => c.vals).length > 800 ? 4.5 : 5.8,
              data: gp.pts,
              itemStyle: { color: gp.color, opacity: 0.82 },
            });
          });
        }
      } else {
        const cat = categories[0];
        const offsets = computeBeeswarmOffsets(cat.vals, 46);
        series.push({
          name: "Individual Values",
          type: "scatter",
          symbolSize: cat.vals.length > 800 ? 4.5 : 5.8,
          data: cat.vals.map((v, k) => [offsets[k], v]),
          itemStyle: { color: pal.accent, opacity: 0.82 },
        });
      }
    }

    if (ct === "individual-value" && showCenterBar) {
      series.push({
        name: spec.ivStat === "median" ? "Median Bar" : "Mean Bar",
        type: "custom",
        encode: { x: 0, y: 2 },
        renderItem: (_p: any, api: any) => {
          const idx = api.value(0);
          const center = api.coord([idx, api.value(2)]);
          return {
            type: "line",
            shape: { x1: center[0] - 16, y1: center[1], x2: center[0] + 16, y2: center[1] },
            style: { stroke: pal.danger, lineWidth: 2.5 },
          };
        },
        data: intervals,
      });
    }

    if (showCi) {
      series.push({
        name: "95% CI",
        type: "custom",
        encode: { x: 0, y: [1, 3] },
        renderItem: (_p: any, api: any) => {
          const idx = api.value(0);
          const pLo = api.coord([idx, api.value(1)]);
          const pHi = api.coord([idx, api.value(3)]);
          return {
            type: "group",
            children: [
              { type: "line", shape: { x1: pLo[0], y1: pLo[1], x2: pHi[0], y2: pHi[1] }, style: { stroke: pal.accent, lineWidth: 2 } },
              { type: "line", shape: { x1: pLo[0] - 8, y1: pLo[1], x2: pLo[0] + 8, y2: pLo[1] }, style: { stroke: pal.accent, lineWidth: 2 } },
              { type: "line", shape: { x1: pHi[0] - 8, y1: pHi[1], x2: pHi[0] + 8, y2: pHi[1] }, style: { stroke: pal.accent, lineWidth: 2 } },
            ],
          };
        },
        data: intervals,
      });
    }

    if (showMeanSym) {
      series.push({
        name: "Mean",
        type: "scatter",
        symbol: ct === "interval" ? "circle" : "circle",
        symbolSize: ct === "interval" ? 8.5 : 8,
        data: intervals.map((d) => [d[0], d[6]]),
        itemStyle: { color: ct === "interval" ? pal.accent : "#ffffff", borderColor: ct === "interval" ? "#ffffff" : pal.danger, borderWidth: 2 },
        z: 6,
      });
    }

    if (showMedianSym) {
      series.push({
        name: "Median",
        type: "scatter",
        symbol: "diamond",
        symbolSize: 8.5,
        data: intervals.map((d) => [d[0], d[5]]),
        itemStyle: { color: pal.success, borderColor: "#ffffff", borderWidth: 1.3 },
        z: 6,
      });
    }

    if (connectMeans && intervals.length > 1) {
      series.push({
        name: spec.ivStat === "median" ? "Connect Medians" : "Connect Means",
        type: "line",
        symbol: "none",
        data: intervals.map((d) => [d[0], d[2]]),
        lineStyle: { color: pal.accent, width: 2 },
        z: 5,
      });
    }

    const yClean = computeCleanAxisSpec(
      ct === "individual-value"
        ? [...categories.flatMap((c) => c.vals), ...(showCi ? intervals.flatMap((d) => [d[1], d[3]]) : [])]
        : intervals.flatMap((d) => [d[1], d[2], d[3]]),
      0.05
    );

    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } },
      grid: { left: 22, right: 20, top: 58, bottom: bottomSpace, containLabel: true },
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          if (par.seriesName === "Individual Values" || (categories.length > 1 && categories.length <= 6 && fullLabels.includes(par.seriesName))) {
            const catIdx = Array.isArray(par.value) ? Math.round(Number(par.value[0])) : 0;
            const grpHdr = categories.length > 1 ? fullLabels[catIdx] || par.seriesName : "Individual Value";
            return formatTooltipCard(grpHdr, [
              { label: spec.yLabel || categories[catIdx]?.yName || "Value", value: formatTooltipVal(par.value?.[1], 4), color: par.color, bold: true },
            ]);
          }
          const [idx, lo, m, hi, n] = Array.isArray(par.value) && par.value.length >= 5 ? par.value : intervals[par.value?.[0] ?? 0] ?? [0, 0, 0, 0, 0];
          return formatTooltipCard(
            `${fullLabels[idx] || ""} (N=${n})`,
            [
              { label: "95% CI Upper", value: formatTooltipVal(hi, 4) },
              { label: spec.ivStat === "median" ? "Median" : "Mean", value: formatTooltipVal(m, 4), bold: true },
              { label: "95% CI Lower", value: formatTooltipVal(lo, 4) },
            ]
          );
        },
      },
      xAxis:
        ct === "individual-value"
          ? {
              type: "value" as const,
              min: -0.55,
              max: Math.max(0.55, axisLabels.length - 0.45),
              interval: 1,
              axisLine: { onZero: false },
              splitLine: { show: false },
              name: grouped.groupColNames.length > 0 ? grouped.groupColNames.join(" | ") : "",
              nameLocation: "middle",
              nameGap: 18 + maxLines * 12,
              axisLabel: {
                color: pal.muted,
                fontSize: 10,
                lineHeight: 13,
                formatter: (v: number) => (Number.isInteger(v) && axisLabels[v] ? axisLabels[v] : ""),
              },
            }
          : {
              type: "category" as const,
              data: axisLabels,
              axisLine: { onZero: false },
              axisLabel: { color: pal.muted, fontSize: 10, rotate: maxLines > 1 ? 0 : axisCfg.rotate, interval: maxLines > 1 ? 0 : axisCfg.interval, hideOverlap: maxLines === 1, lineHeight: 13 },
            },
      yAxis: {
        type: "value",
        scale: true,
        min: yClean.min,
        max: yClean.max,
        axisLine: { onZero: false },
        name: spec.yLabel || categories[0]?.yName || "",
        nameLocation: "middle",
        nameGap: 44,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: {
          color: pal.muted,
          fontSize: 11,
          showMinLabel: yClean.showMinLabel,
          showMaxLabel: yClean.showMaxLabel,
        },
      },
      series,
    };
  }

  // 14. PARALLEL COORDINATES PLOT
  if (ct === "parallel-coords") {
    const cols = spec.ySeries.slice(0, 8);
    if (cols.length < 2) return { title: { text: "Select >= 2 numeric columns", left: "center", top: "middle" } };
    const nRows = Math.max(...cols.map((c) => c.values.length));
    const mins = cols.map((c) => {
      const vs = c.values.filter((v): v is number => v !== null && Number.isFinite(v));
      return vs.length ? Math.min(...vs) : 0;
    });
    const maxs = cols.map((c) => {
      const vs = c.values.filter((v): v is number => v !== null && Number.isFinite(v));
      return vs.length ? Math.max(...vs) : 1;
    });
    const normalize = Boolean(spec.parallelNormalize);
    const groups = hasGroups ? Array.from(new Set(spec.groups!.filter((g) => g.trim() !== ""))).sort() : ["All"];

    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: hasGroups ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      tooltip: {
        trigger: "item",
        formatter: (par: any) => {
          const vals = Array.isArray(par.value) ? par.value : [];
          if (vals.length === 0) return "";
          const rows = cols.map((c, ci) => {
            const v = vals[ci];
            const disp = normalize && Number.isFinite(v) ? mins[ci] + v * (maxs[ci] - mins[ci]) : v;
            return { label: c.name, value: formatTooltipVal(disp, 4) };
          });
          return formatTooltipCard(
            hasGroups ? `${par.seriesName} — Row #${(par.dataIndex ?? 0) + 1}` : `Row #${(par.dataIndex ?? 0) + 1}`,
            rows,
            normalize ? "Normalized Scale [0, 1]" : undefined
          );
        },
      },
      parallelAxis: cols.map((c, ci) => ({
        dim: ci,
        name: c.name,
        min: normalize ? 0 : mins[ci],
        max: normalize ? 1 : maxs[ci],
        nameTextStyle: { color: pal.text, fontSize: 10 },
        axisLabel: { color: pal.muted, fontSize: 9 },
      })),
      parallel: { left: 42, right: 42, top: hasGroups ? 72 : 54, bottom: 26 },
      series: groups.map((grp, gi) => {
        const rows: number[][] = [];
        for (let r = 0; r < nRows && rows.length < 1500; r += 1) {
          if (hasGroups && (spec.groups![r] || "") !== grp) continue;
          const vec = cols.map((c, ci) => {
            const v = c.values[r];
            if (v === null || !Number.isFinite(v)) return NaN;
            if (!normalize) return v;
            return maxs[ci] > mins[ci] ? (v - mins[ci]) / (maxs[ci] - mins[ci]) : 0.5;
          });
          if (vec.every(Number.isFinite)) rows.push(vec);
        }
        return {
          name: grp,
          type: "parallel",
          lineStyle: { width: 1.4, opacity: 0.55, color: palette[gi % palette.length] },
          data: rows,
        };
      }),
    };
  }

  // 15. PARETO (Single or Multi-Pareto BY variable + optional Frequencies + Combine threshold)
  if (ct === "pareto") {
    const freqVals = spec.paretoCounts;
    const combineAfter = spec.paretoCombinePct ?? null;
    const buildParetoRows = (filterBy?: string) => {
      const counts = new Map<string, number>();
      spec.xValues.forEach((v, i) => {
        if (filterBy !== undefined && ((spec.paretoByValues?.[i] || "").trim() || "(Blank)") !== filterBy) return;
        const s = v === null ? "" : String(v).trim();
        const w = freqVals && freqVals[i] !== null && Number.isFinite(freqVals[i]) ? Number(freqVals[i]) : 1;
        if (s && w > 0) counts.set(s, (counts.get(s) ?? 0) + w);
      });
      const sorted = Array.from(counts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
      const total = sorted.reduce((a, b) => a + b.count, 0) || 1;
      let run = 0;
      const kept: { category: string; count: number; cum: number }[] = [];
      let otherCount = 0;
      for (const r of sorted) {
        if (combineAfter !== null && kept.length > 0 && (run / total) * 100 >= combineAfter) {
          otherCount += r.count;
        } else {
          run += r.count;
          kept.push({ category: r.category, count: r.count, cum: (run / total) * 100 });
        }
      }
      if (otherCount > 0) kept.push({ category: "Other", count: otherCount, cum: 100 });
      return kept;
    };

    const hasParetoBy = Boolean(
      spec.variation === "pareto-by" &&
      spec.paretoByValues &&
      spec.paretoByValues.some((v) => v.trim() !== "")
    );
    if (hasParetoBy) {
      const byGroups = Array.from(new Set(spec.paretoByValues!.filter((v) => v.trim() !== ""))).sort().slice(0, 6);
      const allCats = Array.from(new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)));
      const axisCfg = computeSmartCategoryAxis(allCats, containerWidth);
      const nCols = Math.min(3, Math.max(1, byGroups.length));
      const nRows = Math.ceil(byGroups.length / nCols);
      const grids: any[] = [];
      const xAxes: any[] = [];
      const yAxes: any[] = [];
      const pSeries: any[] = [];
      const panelRowsByGroup = new Map<string, { rows: { category: string; count: number; cum: number }[]; total: number }>();
      const colW = 86 / nCols;
      const rowH = 74 / nRows;
      byGroups.forEach((bg, bi) => {
        const r = Math.floor(bi / nCols);
        const c = bi % nCols;
        const leftPct = 7 + c * (colW + 4);
        const topPct = 14 + r * (rowH + 10);
        const subRows = buildParetoRows(bg);
        const subTotal = subRows.reduce((acc, sr) => acc + sr.count, 0) || 1;
        panelRowsByGroup.set(bg, { rows: subRows, total: subTotal });
        grids.push({ left: `${leftPct}%`, top: `${topPct}%`, width: `${colW - 6}%`, height: `${rowH - 12}%` });
        xAxes.push({
          type: "category",
          gridIndex: bi,
          data: subRows.map((sr) => sr.category),
          name: `${spec.paretoByName || "Group"} = ${bg}`,
          nameLocation: "middle",
          nameGap: 18,
          axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate },
        });
        yAxes.push(
          { type: "value", gridIndex: bi, min: 0, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 9.5 } },
          { type: "value", gridIndex: bi, min: 0, max: 100, splitLine: { show: false }, axisLabel: { color: pal.muted, fontSize: 9, formatter: "{value}%" } }
        );
        pSeries.push(
          { name: `${bg} Count`, type: "bar", xAxisIndex: bi, yAxisIndex: bi * 2, data: subRows.map((sr) => sr.count), itemStyle: { color: palette[bi % palette.length], borderRadius: [3, 3, 0, 0] } },
          { name: `${bg} Cum %`, type: "line", xAxisIndex: bi, yAxisIndex: bi * 2 + 1, data: subRows.map((sr) => Number(sr.cum.toFixed(1))), lineStyle: { color: pal.danger, width: 1.8 }, itemStyle: { color: pal.danger } }
        );
      });
      return {
        title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const sName = String(first?.seriesName || "");
            const matchEntry = Array.from(panelRowsByGroup.entries()).find(([bg]) => sName.startsWith(`${bg} `));
            const row = matchEntry?.[1].rows[first?.dataIndex ?? -1];
            if (!matchEntry || !row) return formatAxisSeriesTooltip(par);
            const pct = ((row.count / matchEntry[1].total) * 100).toFixed(1);
            return formatTooltipCard(
              `${matchEntry[0]} — ${row.category}`,
              [
                { label: "Count", value: formatTooltipVal(row.count, 2), bold: true },
                { label: "Share %", value: `${pct}%` },
                { label: "Cumulative %", value: `${row.cum.toFixed(1)}%`, color: pal.danger, bold: true },
              ]
            );
          },
        },
        grid: grids,
        xAxis: xAxes,
        yAxis: yAxes,
        series: pSeries,
      };
    }

    const rows = buildParetoRows();
    const grandTotal = rows.reduce((acc, r) => acc + r.count, 0) || 1;
    if (rows.length > 12) {
      const rev = rows.slice().reverse();
      return {
        title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        grid: { left: 18, right: 26, top: 54, bottom: 30, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) => {
            const first = Array.isArray(par) ? par[0] : par;
            const r = rev[first?.dataIndex ?? -1];
            if (!r) return formatAxisSeriesTooltip(par);
            return formatTooltipCard(r.category, [
              { label: "Count", value: formatTooltipVal(r.count, 2), color: pal.bar, bold: true },
              { label: "Share %", value: `${((r.count / grandTotal) * 100).toFixed(1)}%` },
              { label: "Cumulative %", value: `${r.cum.toFixed(1)}%`, color: pal.danger, bold: true },
            ]);
          },
        },
        xAxis: [
          { type: "value", min: 0, name: "Count", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
          { type: "value", min: 0, max: 100, position: "top", name: "Cum %", splitLine: { show: false }, axisLabel: { color: pal.muted, fontSize: 10, formatter: "{value}%" } },
        ],
        yAxis: { type: "category", data: rev.map((r) => r.category), axisLabel: { color: pal.text, fontSize: 10, width: 150, overflow: "truncate" } },
        series: [
          { name: "Count", type: "bar", xAxisIndex: 0, data: rev.map((r) => r.count), itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderRadius: [0, 3, 3, 0] } },
          { name: "Cumulative %", type: "line", xAxisIndex: 1, data: rev.map((r) => Number(r.cum.toFixed(1))), lineStyle: { color: pal.danger, width: 2 }, itemStyle: { color: pal.danger } },
        ],
      };
    }
    const labels = rows.map((r) => r.category);
    const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
    return {
      title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      grid: { left: 18, right: 20, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => {
          const first = Array.isArray(par) ? par[0] : par;
          const r = rows[first?.dataIndex ?? -1];
          if (!r) return formatAxisSeriesTooltip(par);
          return formatTooltipCard(r.category, [
            { label: "Count", value: formatTooltipVal(r.count, 2), color: pal.bar, bold: true },
            { label: "Share %", value: `${((r.count / grandTotal) * 100).toFixed(1)}%` },
            { label: "Cumulative %", value: `${r.cum.toFixed(1)}%`, color: pal.danger, bold: true },
          ]);
        },
      },
      xAxis: { type: "category", data: labels, axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
      yAxis: [
        { type: "value", min: 0, name: "Count", splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
        { type: "value", min: 0, max: 100, name: "Cum %", splitLine: { show: false }, axisLabel: { color: pal.muted, fontSize: 10, formatter: "{value}%" } },
      ],
      series: [
        { name: "Count", type: "bar", data: rows.map((r) => r.count), itemStyle: { color: pal.bar, borderColor: pal.barBorder, borderRadius: [3, 3, 0, 0] } },
        { name: "Cumulative %", type: "line", yAxisIndex: 1, data: rows.map((r) => Number(r.cum.toFixed(1))), lineStyle: { color: pal.danger, width: 2 }, itemStyle: { color: pal.danger } },
      ],
    };
  }

  // 16. LINE PLOT (Summary across categorical X-levels or raw series)
  if (ct === "line-summary") {
    const yS = spec.ySeries[0];
    const summaryFn = spec.summaryFn ?? "mean";
    const hasCatX = spec.xValues.some((v) => v !== null && String(v).trim() !== "");
    if (hasCatX && yS) {
      const xCats = Array.from(new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)));
      const axisCfg = computeSmartCategoryAxis(xCats, containerWidth);
      const grpList = hasGroups ? Array.from(new Set(activeGroupVec!.filter((g) => g.trim() !== ""))).sort() : [yS.name];
      const lineLegend = grpList.length > 1;
      return {
        title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
        legend: lineLegend ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
        grid: { left: 22, right: 20, top: lineLegend ? 58 : 40, bottom: axisCfg.bottomMargin, containLabel: true },
        tooltip: {
          trigger: "axis",
          formatter: (par: any) =>
            formatAxisSeriesTooltip(par, {
              subheader: () => `${summaryFn}(${yS.name})`,
            }),
        },
        xAxis: { type: "category", data: xCats, name: spec.xLabel, nameLocation: "middle", nameGap: Math.max(24, axisCfg.bottomMargin - 14), axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
        yAxis: { type: "value", scale: true, name: `${summaryFn}(${yS.name})`, nameLocation: "middle", nameGap: 42, splitLine: { lineStyle: { color: pal.grid } }, axisLabel: { color: pal.muted, fontSize: 10 } },
        series: grpList.map((grp, gi) => ({
          name: grp,
          type: "line",
          symbolSize: 7,
          lineStyle: { color: palette[gi % palette.length], width: 2 },
          itemStyle: { color: palette[gi % palette.length] },
          data: xCats.map((xc) => {
            const vals: number[] = [];
            spec.xValues.forEach((xv, i) => {
              const yv = yS.values[i];
              if (String(xv) === xc && (!hasGroups || (activeGroupVec![i] || "") === grp) && yv !== null && Number.isFinite(yv)) {
                vals.push(yv);
              }
            });
            const agg = aggregateValues(vals, summaryFn);
            return agg === null ? null : Number(agg.toFixed(4));
          }),
        })),
      };
    }
  }

  // 17. TIME SERIES PLOT & 18. AREA GRAPH
  if (ct === "time-series" || ct === "area-graph" || ct === "line-summary") {
    const xCats = spec.xValues.map((v, i) => (v !== null && String(v).trim() !== "" ? String(v) : String(i + 1)));
    const maxLen = Math.max(xCats.length, ...spec.ySeries.map((s) => s.values.length));
    let indices = Array.from({ length: maxLen }, (_, i) => i);
    if (maxLen > 5000 && spec.ySeries[0]) {
      const validI: number[] = [];
      const validV: number[] = [];
      spec.ySeries[0].values.forEach((v, i) => {
        if (v !== null && Number.isFinite(v)) {
          validI.push(i);
          validV.push(v);
        }
      });
      if (validI.length > 5000) indices = lttbDownsampleXY(validI, validV, 2000).xs.map((x) => Math.round(x));
    }
    const labels = indices.map((i) => xCats[i] ?? String(i + 1));
    const axisCfg = computeSmartCategoryAxis(labels, containerWidth);
    const isArea = ct === "area-graph";
    const useGrp = hasGroups && spec.variation !== "multi-y-simple" && spec.variation !== "one-y-simple" && spec.ySeries[0];
    const series =
      useGrp
        ? Array.from(new Set(activeGroupVec!.filter((g) => g.trim() !== ""))).sort().map((grp, gi) => ({
            name: grp,
            type: "line" as const,
            stack: isArea && spec.areaStacked ? "area" : undefined,
            areaStyle: isArea ? { opacity: spec.areaStacked ? 0.45 : 0.25 } : undefined,
            symbolSize: maxLen > 200 ? 3 : 5,
            data: indices.map((i) => ((activeGroupVec![i] || "") === grp ? spec.ySeries[0].values[i] ?? null : null)),
            connectNulls: true,
            lineStyle: { color: palette[gi % palette.length], width: 2 },
            itemStyle: { color: palette[gi % palette.length] },
          }))
        : spec.ySeries.map((s, si) => ({
            name: s.name,
            type: "line" as const,
            stack: isArea && spec.areaStacked ? "area" : undefined,
            areaStyle: isArea ? { opacity: spec.areaStacked ? 0.45 : 0.24 } : undefined,
            symbolSize: maxLen > 200 ? 3 : 5,
            data: indices.map((i) => s.values[i] ?? null),
            lineStyle: { color: palette[si % palette.length], width: 2 },
            itemStyle: { color: palette[si % palette.length] },
          }));

    const showTsLegend = series.length > 1;
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: showTsLegend ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      grid: { left: 46, right: 20, top: showTsLegend ? 58 : 40, bottom: maxLen > 60 ? Math.max(axisCfg.bottomMargin, 52) : axisCfg.bottomMargin, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) => formatAxisSeriesTooltip(par),
      },
      xAxis: { type: "category", data: labels, name: spec.xLabel, nameLocation: "middle", nameGap: Math.max(24, axisCfg.bottomMargin - 14), axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
      yAxis: {
        type: "value",
        scale: true,
        ...(isArea && spec.areaStacked
          ? {}
          : computeTightBounds(spec.ySeries.flatMap((s) => s.values), 0.12)),
        name: spec.yLabel,
        nameLocation: "middle",
        nameGap: 38,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: { color: pal.muted, fontSize: 11 },
      },
      series,
    };
  }

  // 19. BAR CHART (Counts [Simple/Clustered/Stacked/100%] | Function of Y | Values from a Table)
  if (ct === "bar") {
    const xCats = Array.from(new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)));
    const axisCfg = computeSmartCategoryAxis(xCats, containerWidth);
    const mode =
      spec.variation === "counts-simple"
        ? "simple"
        : spec.variation === "counts-clustered"
          ? "clustered"
          : spec.variation === "counts-stacked"
            ? "stacked"
            : spec.variation === "counts-stacked100"
              ? "stacked100"
              : spec.barMode ?? "clustered";
    const stacked = mode === "stacked" || mode === "stacked100";
    const isValuesTable = spec.variation === "values-table" && spec.ySeries.length > 0;
    const summaryFn = isValuesTable
      ? "sum"
      : spec.variation?.startsWith("counts-")
        ? "count"
        : spec.summaryFn ?? (spec.ySeries.length > 0 ? "mean" : "count");

    let rawMatrix: { name: string; vals: (number | null)[]; color: string }[];
    if (hasGroups && mode !== "simple") {
      const grpVals = Array.from(new Set(activeGroupVec!.filter((g) => g.trim() !== ""))).sort();
      rawMatrix = grpVals.map((g, gi) => ({
        name: g,
        color: palette[gi % palette.length],
        vals: xCats.map((xc) => {
          const vals: number[] = [];
          spec.xValues.forEach((xv, i) => {
            if (String(xv) === xc && (activeGroupVec![i] || "") === g) {
              const yv = spec.ySeries[0]?.values[i];
              if (!spec.ySeries[0] || summaryFn === "count") vals.push(1);
              else if (yv !== null && Number.isFinite(yv)) vals.push(yv);
            }
          });
          if (summaryFn === "count") return vals.length;
          const agg = aggregateValues(vals, summaryFn);
          return agg === null ? null : Number(agg.toFixed(3));
        }),
      }));
    } else if (spec.ySeries.length > 0 && summaryFn !== "count") {
      rawMatrix = spec.ySeries.map((s, si) => ({
        name: s.name,
        color: palette[si % palette.length],
        vals: xCats.map((xc) => {
          const vals: number[] = [];
          spec.xValues.forEach((xv, i) => {
            const yv = s.values[i];
            if (String(xv) === xc && yv !== null && Number.isFinite(yv)) vals.push(yv);
          });
          const agg = aggregateValues(vals, summaryFn);
          return agg === null ? null : Number(agg.toFixed(3));
        }),
      }));
    } else {
      rawMatrix = [
        {
          name: "Count",
          color: pal.bar,
          vals: xCats.map((xc) => spec.xValues.filter((xv) => String(xv) === xc).length),
        },
      ];
    }

    if (mode === "stacked100") {
      const totals = xCats.map((_, xi) =>
        rawMatrix.reduce((acc, s) => acc + Math.max(0, s.vals[xi] ?? 0), 0) || 1
      );
      rawMatrix = rawMatrix.map((s) => ({
        ...s,
        vals: s.vals.map((v, xi) =>
          v === null ? null : Number(((Math.max(0, v) / totals[xi]) * 100).toFixed(2))
        ),
      }));
    }

    const showBarLegend = rawMatrix.length > 1;
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
      legend: showBarLegend ? { top: 28, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: 10 } } : undefined,
      grid: { left: 44, right: 20, top: showBarLegend ? 58 : 40, bottom: axisCfg.bottomMargin, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (par: any) =>
          formatAxisSeriesTooltip(par, {
            valueDigits: summaryFn === "count" ? 0 : mode === "stacked100" ? 2 : 3,
            unit: mode === "stacked100" ? "%" : "",
            extraRows: (list) => {
              if (!stacked || list.length <= 1 || mode === "stacked100") return [];
              const sum = list.reduce((acc, it) => acc + (Number(it.value) || 0), 0);
              return [{ label: "Total", value: formatTooltipVal(sum, summaryFn === "count" ? 0 : 3), bold: true }];
            },
          }),
      },
      xAxis: { type: "category", data: xCats, axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
      yAxis: {
        type: "value",
        min: mode === "stacked100" ? 0 : undefined,
        max: mode === "stacked100" ? 100 : undefined,
        name: mode === "stacked100" ? "%" : spec.yLabel || (isValuesTable ? spec.ySeries[0].name : summaryFn),
        nameLocation: "middle",
        nameGap: 36,
        splitLine: { lineStyle: { color: pal.grid } },
        axisLabel: { color: pal.muted, fontSize: 10, formatter: mode === "stacked100" ? "{value}%" : undefined },
      },
      series: rawMatrix.map((s) => ({
        name: s.name,
        type: "bar",
        stack: stacked ? "total" : undefined,
        itemStyle: { color: s.color, borderRadius: stacked ? 0 : [3, 3, 0, 0] },
        data: s.vals,
      })),
    };
  }

  // 20. PIE / DONUT CHART (Counts of unique values OR Values from a table)
  if (ct === "pie") {
    const useTableVals = spec.variation === "values-table" && spec.ySeries.length > 0;
    const counts = new Map<string, number>();
    spec.xValues.forEach((v, i) => {
      const s = v === null ? "" : String(v).trim();
      if (!s) return;
      if (useTableVals) {
        const yv = spec.ySeries[0].values[i];
        if (yv !== null && Number.isFinite(yv)) counts.set(s, (counts.get(s) ?? 0) + yv);
      } else {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    });
    const sorted = Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const total = sorted.reduce((a, b) => a + b.value, 0) || 1;
    let finalSlices = sorted;
    if (spec.pieGroupSmall) {
      const kept: { name: string; value: number }[] = [];
      let otherSum = 0;
      sorted.forEach((sl) => {
        if (sl.value / total < 0.02) otherSum += sl.value;
        else kept.push(sl);
      });
      if (otherSum > 0) kept.push({ name: "Other (<2%)", value: otherSum });
      finalSlices = kept;
    }
    return {
      title: { text: title, left: "center", top: 6, textStyle: { fontSize: compact ? 11 : 12.5, fontWeight: 600, color: pal.text } },
      tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
      legend: { bottom: 4, left: "center", type: "scroll", textStyle: { color: pal.muted, fontSize: compact ? 9.5 : 10 } },
      series: [
        {
          name: spec.xLabel || "Category",
          type: "pie",
          radius: spec.pieDonut
            ? compact
              ? ["24%", "44%"]
              : ["36%", "56%"]
            : compact
              ? "46%"
              : "58%",
          center: ["50%", compact ? "51%" : "49%"],
          data: finalSlices.map((sl, idx) => ({ ...sl, itemStyle: { color: palette[idx % palette.length] } })),
          minShowLabelAngle: 4,
          labelLayout: { hideOverlap: true },
          label: {
            color: pal.text,
            fontSize: compact ? 9.5 : 10.5,
            formatter: compact ? "{b}: {d}%" : "{b}: {c} ({d}%)",
          },
        },
      ],
    };
  }

  // 21. CONTOUR PLOT (Interpolated 2D (X, Y, Z) grid + threshold levels)
  if (ct === "contour-plot") {
    const yArr = spec.ySeries[0]?.values ?? [];
    const zArr = spec.zValues ?? spec.ySeries[1]?.values ?? [];
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < Math.min(spec.xValues.length, yArr.length, zArr.length); i += 1) {
      const xv = typeof spec.xValues[i] === "number" ? (spec.xValues[i] as number) : Number(spec.xValues[i]);
      const yv = yArr[i];
      const zv = zArr[i];
      if (Number.isFinite(xv) && yv !== null && Number.isFinite(yv) && zv !== null && Number.isFinite(zv)) {
        xs.push(xv);
        ys.push(yv);
        zs.push(zv);
      }
    }
    const grid = spec.contourData ?? computeIdwContourGrid(xs, ys, zs, 24);
    if (!grid) return { title: { text: "Need >= 4 (X, Y, Z) numeric rows", left: "center", top: "middle" } };
    const xCats = grid.x_grid.map((v) => fmtVal(v, 2));
    const yCats = grid.y_grid.map((v) => fmtVal(v, 2));
    const cells: [number, number, number][] = [];
    for (let yi = 0; yi < grid.y_grid.length; yi += 1) {
      for (let xi = 0; xi < grid.x_grid.length; xi += 1) {
        cells.push([xi, yi, Number(grid.z_matrix[yi][xi].toFixed(3))]);
      }
    }
    const axisCfg = computeSmartCategoryAxis(xCats, containerWidth);
    return {
      title: {
        text: title,
        subtext: `Levels: ${grid.levels.slice(0, 6).map((v) => fmtVal(v, 2)).join(" • ")}`,
        left: "center",
        top: 6,
        textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text },
        subtextStyle: { fontSize: 10, color: pal.muted },
      },
      grid: { left: 18, right: 72, top: 64, bottom: Math.max(axisCfg.bottomMargin, 40), containLabel: true },
      tooltip: {
        formatter: (p: any) => {
          const [xi, yi, z] = p.value || [0, 0, 0];
          return `${spec.xLabel || "X"}: ${xCats[xi]}<br/>${spec.yLabel || "Y"}: ${yCats[yi]}<br/>${spec.zLabel || "Z"}: <b>${fmtVal(z, 4)}</b>`;
        },
      },
      xAxis: { type: "category", data: xCats, name: spec.xLabel || "X", nameLocation: "middle", nameGap: Math.max(24, axisCfg.bottomMargin - 14), axisLabel: { color: pal.muted, fontSize: 9.5, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
      yAxis: { type: "category", data: yCats, name: spec.yLabel || "Y", nameLocation: "middle", nameGap: 44, axisLabel: { color: pal.muted, fontSize: 9.5, interval: "auto" } },
      visualMap: {
        min: grid.z_min,
        max: grid.z_max === grid.z_min ? grid.z_min + 1 : grid.z_max,
        splitNumber: 7,
        type: "piecewise",
        orient: "vertical",
        right: 6,
        top: "center",
        textStyle: { color: pal.muted, fontSize: 9.5 },
        inRange: { color: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"] },
      },
      series: [{ name: "Contour Surface", type: "heatmap", data: cells }],
    };
  }

  // 22. HEATMAP (2D categorical/numeric matrix with Viridis / Coolwarm / Accent)
  const xCats = Array.from(new Set(spec.xValues.filter((v) => v !== null && String(v).trim() !== "").map(String)));
  const yCats = hasGroups ? Array.from(new Set(spec.groups!.filter((g) => g.trim() !== ""))) : [spec.ySeries[0]?.name || "Count"];
  const cells: [number, number, number][] = [];
  let minZ = Infinity;
  let maxZ = -Infinity;
  xCats.forEach((xc, xi) => {
    yCats.forEach((yc, yi) => {
      const vals: number[] = [];
      spec.xValues.forEach((xv, i) => {
        const matchY = !hasGroups || (spec.groups![i] || "") === yc;
        if (String(xv) === xc && matchY) {
          const yv = spec.ySeries[0]?.values[i];
          if (spec.ySeries[0] && yv !== null && Number.isFinite(yv)) vals.push(yv);
          else if (!spec.ySeries[0]) vals.push(1);
        }
      });
      const agg = spec.ySeries[0] ? (vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0) : vals.length;
      minZ = Math.min(minZ, agg);
      maxZ = Math.max(maxZ, agg);
      cells.push([xi, yi, Number(agg.toFixed(3))]);
    });
  });
  if (!Number.isFinite(minZ)) {
    minZ = 0;
    maxZ = 1;
  }
  const gradColors =
    spec.heatmapGradient === "viridis"
      ? ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"]
      : spec.heatmapGradient === "coolwarm"
        ? ["#2563eb", "#93c5fd", "#f8fafc", "#fca5a5", "#dc2626"]
        : ["#eff6ff", "#60a5fa", pal.accent, "#1e1b4b"];
  const axisCfg = computeSmartCategoryAxis(xCats, containerWidth);
  return {
    title: { text: title, left: 10, top: 6, textStyle: { fontSize: 12.5, fontWeight: 600, color: pal.text } },
    tooltip: {
      position: "top",
      formatter: (p: any) => {
        const [xi, yi, val] = p.value || [0, 0, 0];
        return `<b>${xCats[xi]} × ${yCats[yi]}</b><br/>Value: ${fmtVal(val)}`;
      },
    },
    grid: { left: 18, right: 68, top: 40, bottom: axisCfg.bottomMargin, containLabel: true },
    xAxis: { type: "category", data: xCats, axisLabel: { color: pal.muted, fontSize: 10, rotate: axisCfg.rotate, interval: axisCfg.interval, hideOverlap: true } },
    yAxis: { type: "category", data: yCats, axisLabel: { color: pal.muted, fontSize: 10 } },
    visualMap: {
      min: minZ,
      max: maxZ === minZ ? minZ + 1 : maxZ,
      calculable: true,
      orient: "vertical",
      right: 8,
      top: "center",
      textStyle: { color: pal.muted, fontSize: 9.5 },
      inRange: { color: gradColors },
    },
    series: [
      {
        name: "Heatmap",
        type: "heatmap",
        data: cells,
        label: { show: spec.heatmapLabels ?? cells.length <= 48, fontSize: 9.5 },
      },
    ],
  };
}
