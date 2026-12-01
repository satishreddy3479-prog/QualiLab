import type { EChartsOption } from "echarts";

export type PaletteId = "minitab" | "okabe-ito" | "viridis" | "monochrome";
export type AspectPreset = "auto" | "16:9" | "4:3" | "tall";

export interface ReferenceLineSpec {
  id: string;
  axis: "x" | "y";
  value: number;
  label: string;
  color?: string;
}

export interface ChartCustomConfig {
  title?: string;
  subtitle?: string;
  xLabel?: string;
  yLabel?: string;
  yMin?: number | null;
  yMax?: number | null;
  paletteId?: PaletteId;
  showDataLabels?: boolean;
  showVerificationStamp?: boolean;
  referenceLines?: ReferenceLineSpec[];
}

export const PALETTE_SETS: Record<PaletteId, { name: string; colors: string[] }> = {
  minitab: {
    name: "Classic",
    colors: ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2"],
  },
  "okabe-ito": {
    name: "Okabe-Ito (Colorblind-Safe)",
    colors: ["#0072B2", "#D55E00", "#009E73", "#E69F00", "#CC79A7", "#56B4E9"],
  },
  viridis: {
    name: "Viridis",
    colors: ["#440154", "#3b528b", "#21918c", "#5ec962", "#d6a818", "#31688e"],
  },
  monochrome: {
    name: "Monochrome",
    colors: ["#0f172a", "#475569", "#64748b", "#94a3b8", "#334155", "#1e293b"],
  },
};

export function computeHorizontalBarHeight(categoryCount: number): number {
  return Math.max(320, Math.min(960, categoryCount * 34 + 120));
}

export function computeSmartCategoryAxis(
  labels: string[],
  containerWidth: number
): { rotate: number; interval: number | "auto"; bottomMargin: number } {
  if (labels.length === 0) return { rotate: 0, interval: "auto", bottomMargin: 36 };
  const maxLen = Math.max(...labels.map((s) => String(s).length));
  const avgSlot = containerWidth / Math.max(1, labels.length);

  if (labels.length > 24 || avgSlot < 34) {
    return {
      rotate: maxLen > 12 ? 45 : 30,
      interval: "auto",
      bottomMargin: maxLen > 12 ? 78 : 54,
    };
  }
  if (maxLen > 12 || avgSlot < maxLen * 7.2) {
    return {
      rotate: maxLen > 16 ? 45 : 30,
      interval: 0,
      bottomMargin: maxLen > 16 ? 76 : 56,
    };
  }
  return { rotate: 0, interval: "auto", bottomMargin: 36 };
}

export function computeRightMarginForPills(pillLabels: string[]): number {
  if (pillLabels.length === 0) return 24;
  const maxLen = Math.max(...pillLabels.map((s) => s.length));
  return Math.max(76, Math.min(138, maxLen * 6.5 + 20));
}

export function computeAspectHeight(
  preset: AspectPreset,
  containerWidth: number,
  autoHeight: number
): number {
  const w = Math.max(320, containerWidth || 640);
  if (preset === "16:9") return Math.max(220, Math.round((w * 9) / 16));
  if (preset === "4:3") return Math.max(240, Math.round((w * 3) / 4));
  if (preset === "tall") return Math.max(420, Math.round(w * 0.85));
  return autoHeight;
}

/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling for >5,000 points
 * so interactive SVG rendering remains instant while preserving envelope spikes.
 */
export function lttbDownsampleXY(
  xs: number[],
  ys: number[],
  threshold = 2000
): { xs: number[]; ys: number[]; sampled: boolean } {
  const n = Math.min(xs.length, ys.length);
  if (n <= threshold || threshold < 3) {
    return { xs: xs.slice(0, n), ys: ys.slice(0, n), sampled: false };
  }

  const outX: number[] = [xs[0]];
  const outY: number[] = [ys[0]];
  const every = (n - 2) / (threshold - 2);
  let a = 0;

  for (let i = 0; i < threshold - 2; i += 1) {
    let avgX = 0;
    let avgY = 0;
    const avgRangeStart = Math.floor((i + 1) * every) + 1;
    const avgRangeEnd = Math.min(n, Math.floor((i + 2) * every) + 1);
    const avgLen = Math.max(1, avgRangeEnd - avgRangeStart);
    for (let j = avgRangeStart; j < avgRangeEnd; j += 1) {
      avgX += xs[j];
      avgY += ys[j];
    }
    avgX /= avgLen;
    avgY /= avgLen;

    const rangeOffs = Math.floor(i * every) + 1;
    const rangeTo = Math.min(n - 1, Math.floor((i + 1) * every) + 1);
    const ptAX = xs[a];
    const ptAY = ys[a];

    let maxArea = -1;
    let nextA = rangeOffs;
    for (let j = rangeOffs; j < rangeTo; j += 1) {
      const area =
        Math.abs((ptAX - avgX) * (ys[j] - ptAY) - (ptAX - xs[j]) * (avgY - ptAY)) * 0.5;
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }
    outX.push(xs[nextA]);
    outY.push(ys[nextA]);
    a = nextA;
  }

  outX.push(xs[n - 1]);
  outY.push(ys[n - 1]);
  return { xs: outX, ys: outY, sampled: true };
}

export function buildWideDataZoom(pointCount: number, existing?: any): any[] | undefined {
  if (Array.isArray(existing) && existing.length > 0) return existing;
  if (pointCount > 60) {
    return [
      { type: "inside", xAxisIndex: 0, filterMode: "none" },
      {
        type: "slider",
        xAxisIndex: 0,
        height: 18,
        bottom: 6,
        borderColor: "transparent",
        handleSize: "85%",
        showDetail: false,
      },
    ];
  }
  return [{ type: "inside", xAxisIndex: 0, filterMode: "none" }];
}

export function applyChartCustomizations(
  base: EChartsOption,
  custom: ChartCustomConfig,
  textColor: string,
  mutedColor: string
): EChartsOption {
  const out: any = { ...base };
  const palColors = custom.paletteId ? PALETTE_SETS[custom.paletteId].colors : undefined;
  if (palColors) {
    out.color = palColors;
  }

  if (custom.title || custom.subtitle) {
    const existingTitle = (typeof out.title === "object" && out.title ? out.title : {}) as Record<string, any>;
    out.title = {
      ...existingTitle,
      ...(custom.title ? { text: custom.title } : {}),
      ...(custom.subtitle ? { subtext: custom.subtitle } : {}),
    };
  }

  if (custom.xLabel && out.xAxis) {
    const applyX = (ax: any) => ({ ...ax, name: custom.xLabel, nameLocation: "middle", nameGap: 26 });
    out.xAxis = Array.isArray(out.xAxis) ? out.xAxis.map(applyX) : applyX(out.xAxis);
  }

  if ((custom.yLabel || custom.yMin != null || custom.yMax != null) && out.yAxis) {
    const applyY = (ax: any, idx: number) =>
      idx === 0
        ? {
            ...ax,
            ...(custom.yLabel ? { name: custom.yLabel } : {}),
            ...(custom.yMin != null ? { min: custom.yMin } : {}),
            ...(custom.yMax != null ? { max: custom.yMax } : {}),
          }
        : ax;
    out.yAxis = Array.isArray(out.yAxis) ? out.yAxis.map(applyY) : applyY(out.yAxis, 0);
  }

  const refLines = custom.referenceLines ?? [];
  if (Array.isArray(out.series)) {
    out.series = out.series.map((s: any, idx: number) => {
      const nextS = { ...s };
      if (palColors && s.type !== "custom") {
        const c = palColors[idx % palColors.length];
        if (!Array.isArray(s.data) || s.name !== "UCL") {
          nextS.lineStyle = s.lineStyle ? { ...s.lineStyle, color: c } : undefined;
          nextS.itemStyle = s.itemStyle && !s.itemStyle.shadowBlur ? { ...s.itemStyle, color: c } : s.itemStyle;
        }
      }
      if (custom.showDataLabels && (s.type === "line" || s.type === "bar" || s.type === "scatter")) {
        nextS.label = {
          show: true,
          position: "top",
          fontSize: 9.5,
          color: textColor,
          formatter: (par: any) => {
            const v = Array.isArray(par.value) ? par.value[1] : par.value;
            return typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(2)).toString() : "";
          },
        };
        nextS.labelLayout = { hideOverlap: true };
      }
      if (idx === 0 && refLines.length > 0) {
        const prevML = nextS.markLine?.data ?? [];
        const extraML = refLines.map((rl) => ({
          ...(rl.axis === "x" ? { xAxis: rl.value } : { yAxis: rl.value }),
          lineStyle: { color: rl.color ?? "#7c3aed", type: "dashed", width: 1.5 },
          label: {
            show: true,
            formatter: rl.label || String(rl.value),
            backgroundColor: rl.color ?? "#7c3aed",
            color: "#ffffff",
            padding: [2, 6],
            borderRadius: 4,
            fontSize: 10,
          },
        }));
        nextS.markLine = {
          silent: true,
          symbol: ["none", "none"],
          ...(nextS.markLine ?? {}),
          data: [...prevML, ...extraML],
        };
      }
      return nextS;
    });
  }

  if (custom.subtitle && out.grid && !Array.isArray(out.grid)) {
    out.grid = { ...out.grid, top: Math.max(Number(out.grid.top ?? 38), 54) };
  }
  if (custom.xLabel && out.grid && !Array.isArray(out.grid)) {
    out.grid = { ...out.grid, bottom: Math.max(Number(out.grid.bottom ?? 34), 46) };
  }
  void mutedColor;
  return out;
}

/**
 * Compute tight padded numeric axis bounds (8-12% headroom) around actual values
 * so charts never collapse around zero when data lives far from origin (e.g. 50.0 or 147.6).
 */
export function computeTightBounds(
  values: (number | null | undefined)[],
  padRatio = 0.1,
  zeroFloor = false
): { min?: number; max?: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return {};
  const span = hi - lo;
  const pad = span > 1e-12 ? span * padRatio : Math.max(Math.abs(lo) * 0.05, 0.5);
  const niceMin = zeroFloor ? Math.max(0, lo - pad) : lo - pad;
  const niceMax = hi + pad;
  return {
    min: Number(niceMin.toPrecision(6)),
    max: Number(niceMax.toPrecision(6)),
  };
}

export function uniformTickDecimals(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 2;
  const clean = Number(step.toPrecision(10));
  if (clean >= 1 && Math.abs(clean - Math.round(clean)) < 1e-9) return 0;
  const s = clean.toString();
  if (s.includes("e-")) {
    const [mant, expStr] = s.split("e-");
    const mantDec = mant.includes(".") ? mant.split(".")[1].length : 0;
    return Math.min(6, Number(expStr) + mantDec);
  }
  const dotIdx = s.indexOf(".");
  return dotIdx >= 0 ? Math.min(6, s.length - dotIdx - 1) : 0;
}

export function formatUniformTick(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return "";
  const clean = Math.abs(value) < Math.pow(10, -(decimals + 3)) ? 0 : value;
  if (Math.abs(clean) >= 1e6 || (Math.abs(clean) > 0 && Math.abs(clean) < 1e-4)) {
    return clean.toExponential(2);
  }
  return clean.toFixed(decimals);
}

/**
 * Compute tight outer axis bounds + human-clean uniform tick interval and fixed
 * decimal count so ticks align cleanly (e.g. 146.7, 147.0, ..., 148.5) with
 * uniform decimal places and no spurious outer ticks.
 */
export function computeUniformAxisTicks(
  rawMin: number,
  rawMax: number,
  padRatio = 0.04,
  targetTicks = 7
): { min: number; max: number; interval: number; decimals: number } {
  const span = Math.max(rawMax - rawMin, 1e-9);
  const pad = span * padRatio;
  const min = Number((rawMin - pad).toPrecision(10));
  const max = Number((rawMax + pad).toPrecision(10));
  const fullSpan = max - min;
  const baseExp = Math.floor(Math.log10(fullSpan / Math.max(2, targetTicks - 1)));

  let bestStep = Number((fullSpan / Math.max(2, targetTicks - 1)).toPrecision(2));
  let bestScore = Infinity;

  const mults = [1, 2, 2.5, 3, 5];
  for (let e = baseExp - 1; e <= baseExp + 1; e += 1) {
    const mag = 10 ** e;
    for (const m of mults) {
      const cand = Number((m * mag).toPrecision(10));
      if (cand <= 0) continue;
      const firstT = Math.ceil(min / cand - 1e-9) * cand;
      const lastT = Math.floor(max / cand + 1e-9) * cand;
      if (lastT < firstT) continue;
      const cnt = Math.round((lastT - firstT) / cand) + 1;
      if (cnt < 4 || cnt > 10) continue;
      const standardPenalty = m === 3 ? 0.35 : 0;
      const score = Math.abs(cnt - targetTicks) + standardPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestStep = cand;
      }
    }
  }

  return {
    min,
    max,
    interval: bestStep,
    decimals: uniformTickDecimals(bestStep),
  };
}

/**
 * Compute padded axis bounds with clean rounding so outer labels never show ugly
 * fractional extremes (e.g. -48 / 559 around 0..500 data). Sets showMinLabel /
 * showMaxLabel to false whenever the padded boundary itself does not land on a
 * clean tick multiple.
 */
export function computeCleanAxisSpec(
  values: (number | null | undefined)[],
  padRatio = 0.05,
  zeroFloor = false,
  targetTicks = 6
): {
  min?: number;
  max?: number;
  decimals?: number;
  showMinLabel?: boolean;
  showMaxLabel?: boolean;
} {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return {};
  const effLo = hi - lo > 1e-12 ? lo : lo - Math.max(Math.abs(lo) * 0.05, 0.5);
  const effHi = hi - lo > 1e-12 ? hi : hi + Math.max(Math.abs(hi) * 0.05, 0.5);
  const u = computeUniformAxisTicks(effLo, effHi, padRatio, targetTicks);
  const minVal = zeroFloor ? Math.max(0, u.min) : u.min;
  const maxVal = u.max;
  const isCleanMult = (val: number, step: number) =>
    step > 0 && Math.abs(val / step - Math.round(val / step)) < 1e-4;
  return {
    min: minVal,
    max: maxVal,
    decimals: u.decimals,
    showMinLabel: isCleanMult(minVal, u.interval),
    showMaxLabel: isCleanMult(maxVal, u.interval),
  };
}

/**
 * Apply Minitab-grade Report Plate typography, inner plot-box frame, crisp axis ticks,
 * and centered Main Title / Subtitle without colliding with legends or data.
 */
export function applyPublicationPlateDefaults(
  base: EChartsOption,
  textColor: string,
  mutedColor: string,
  isDark: boolean,
  compact = false,
  subtitleOverride?: string
): EChartsOption {
  const out: any = { ...base };
  const frameBorder = isDark ? "#334155" : "#CBD5E1";
  const tickColor = isDark ? "#475569" : "#94A3B8";

  const rawTitle = typeof out.title === "object" && out.title ? (out.title as Record<string, any>) : null;
  const subText = subtitleOverride ?? rawTitle?.subtext;
  const hasMainTitle = Boolean(rawTitle?.text);
  const hasSub = Boolean(subText);

  if (rawTitle || subText) {
    out.title = {
      ...(rawTitle ?? {}),
      ...(subText ? { subtext: subText } : {}),
      left: "center",
      top: 6,
      itemGap: 4,
      textStyle: {
        ...(rawTitle?.textStyle ?? {}),
        fontSize: compact ? 12 : 15,
        fontWeight: 600,
        color: textColor,
      },
      subtextStyle: {
        ...(rawTitle?.subtextStyle ?? {}),
        fontSize: compact ? 10 : 11,
        fontWeight: 400,
        color: mutedColor,
      },
    };
  }

  // Place single-chart and pie legends cleanly at the BOTTOM so titles, subtitles,
  // top axis labels, and upper pie callouts NEVER collide with the legend.
  const isMultiGrid = Array.isArray(out.grid);
  const isPieChart =
    Array.isArray(out.series) && out.series.some((s: any) => s && s.type === "pie");
  const hasLegendObj = Boolean(
    out.legend && !Array.isArray(out.legend) && out.legend.show !== false && !isMultiGrid
  );

  let legendRows = 0;
  if (hasLegendObj) {
    const legData = Array.isArray(out.legend.data) ? out.legend.data : [];
    const totalChars = legData.reduce(
      (acc: number, d: any) => acc + String(typeof d === "string" ? d : d?.name ?? "").length + 4,
      0
    );
    const shouldScroll = legData.length > 6 || totalChars > 72;
    legendRows = 1;
    out.legend = {
      ...out.legend,
      left: "center",
      right: undefined,
      top: undefined,
      bottom: compact ? 2 : 4,
      type: shouldScroll ? "scroll" : out.legend.type ?? "plain",
      itemWidth: compact ? 11 : 14,
      itemHeight: compact ? 7 : 8,
      itemGap: compact ? 10 : 14,
      textStyle: {
        fontSize: compact ? 9.5 : 10.5,
        color: mutedColor,
        ...(out.legend.textStyle ?? {}),
      },
    };
  }

  // Keep title/subtitle clearance clean at top (no legend or markLine crowding top!)
  const minTop = hasMainTitle
    ? hasSub
      ? compact
        ? 54
        : 68
      : compact
        ? 34
        : 44
    : 16;

  // Prevent vertical markLine labels (cutoffs, LSL/USL, critical lines) from colliding with
  // centered titles/subtitles or each other across ALL charts globally.
  if (hasMainTitle && Array.isArray(out.series)) {
    const vertCount = out.series.reduce(
      (acc: number, s: any) =>
        acc +
        (Array.isArray(s?.markLine?.data)
          ? s.markLine.data.filter((d: any) => d && typeof d === "object" && !Array.isArray(d) && d.xAxis !== undefined).length
          : 0),
      0
    );
    if (vertCount > 0) {
      let vertIdx = 0;
      const pillBg = isDark ? "rgba(15, 23, 42, 0.88)" : "rgba(255, 255, 255, 0.92)";
      out.series = out.series.map((s: any) => {
        if (!Array.isArray(s?.markLine?.data)) return s;
        const nextData = s.markLine.data.map((d: any) => {
          if (!d || typeof d !== "object" || Array.isArray(d) || d.xAxis === undefined) return d;
          const lbl = d.label ?? {};
          const rawPos = lbl.position;
          const sticksAboveFrame = !rawPos || rawPos === "end" || rawPos === "start";
          const staggeredDist = lbl.distance ?? (vertCount > 1 && vertIdx % 2 === 1 ? 24 : 6);
          vertIdx += 1;
          return {
            ...d,
            label: {
              ...lbl,
              ...(sticksAboveFrame ? { position: "insideEndTop" } : {}),
              distance: staggeredDist,
              backgroundColor: lbl.backgroundColor ?? pillBg,
              borderRadius: lbl.borderRadius ?? 3,
              padding: lbl.padding ?? [2, 5],
              fontSize: lbl.fontSize ?? (compact ? 9.5 : 10.5),
            },
          };
        });
        return { ...s, markLine: { ...s.markLine, data: nextData } };
      });
    }
  }

  // When a pie chart sits in a compact facet card, guarantee radial margin from title & bottom legend
  if (isPieChart && Array.isArray(out.series)) {
    out.series = out.series.map((s: any) => {
      if (s?.type !== "pie") return s;
      const isDonut = Array.isArray(s.radius);
      const safeRadius = isDonut
        ? compact
          ? ["24%", "44%"]
          : ["36%", "56%"]
        : compact
          ? "46%"
          : "58%";
      return {
        ...s,
        center: ["50%", compact ? "51%" : "49%"],
        radius: safeRadius,
        labelLayout: { hideOverlap: true, ...(s.labelLayout ?? {}) },
      };
    });
  }

  const firstYAxis = Array.isArray(out.yAxis) ? out.yAxis[0] : out.yAxis;
  const hasVisibleYName = Boolean(firstYAxis && firstYAxis.show !== false && firstYAxis.name);

  const enhanceGrid = (g: any, isSingle: boolean) => {
    const rawTop = g?.top;
    const numericTop = typeof rawTop === "number" ? rawTop : Number.isFinite(Number(rawTop)) ? Number(rawTop) : 0;
    const resolvedTop = typeof rawTop === "string" && rawTop.includes("%") ? rawTop : Math.max(numericTop, minTop);
    const rawLeft = g?.left;
    const numericLeft = typeof rawLeft === "number" ? rawLeft : Number.isFinite(Number(rawLeft)) ? Number(rawLeft) : 0;
    const resolvedLeft =
      typeof rawLeft === "string" && rawLeft.includes("%")
        ? rawLeft
        : g?.containLabel
          ? g?.left
          : Math.max(numericLeft, hasVisibleYName ? (compact ? 50 : 58) : numericLeft || 22);
    const rawBottom = g?.bottom;
    const baseBottom =
      typeof rawBottom === "number"
        ? rawBottom
        : Number.isFinite(Number(rawBottom))
          ? Number(rawBottom)
          : 30;
    const extraLegBottom = legendRows > 0 ? (compact ? 24 : 28) : 0;
    const resolvedBottom =
      typeof rawBottom === "string" && rawBottom.includes("%")
        ? rawBottom
        : baseBottom + extraLegBottom;
    return {
      show: true,
      borderColor: frameBorder,
      borderWidth: 1,
      ...(g ?? {}),
      ...(isSingle ? { top: resolvedTop, left: resolvedLeft, bottom: resolvedBottom } : {}),
    };
  };

  if (Array.isArray(out.grid)) {
    out.grid = out.grid.map((g: any) => enhanceGrid(g, false));
  } else if (out.grid || out.xAxis || out.yAxis) {
    out.grid = enhanceGrid(out.grid, true);
  }

  const enhanceAxis = (ax: any, isY: boolean) => {
    if (!ax || ax.show === false) return ax;
    const prevFontSize = Number(ax.axisLabel?.fontSize ?? 12);
    let uniformFormatter = ax.axisLabel?.formatter;
    let resolvedInterval = ax.interval;
    if (
      ax.type === "value" &&
      !uniformFormatter &&
      typeof ax.min === "number" &&
      typeof ax.max === "number" &&
      Number.isFinite(ax.min) &&
      Number.isFinite(ax.max) &&
      ax.max > ax.min
    ) {
      if (typeof ax.interval === "number" && ax.interval > 0) {
        const dec = uniformTickDecimals(ax.interval);
        uniformFormatter = (v: number) => formatUniformTick(v, dec);
      } else {
        const roughStep = computeUniformAxisTicks(ax.min, ax.max, 0, 6);
        uniformFormatter = (v: number) => formatUniformTick(v, roughStep.decimals);
      }
    }
    const centerNameCfg =
      ax.name && !ax.nameLocation
        ? isY
          ? {
              nameLocation: "middle" as const,
              nameGap: ax.nameGap ?? (compact ? 38 : 48),
              nameTextStyle: { color: mutedColor, fontSize: compact ? 10 : 11, ...(ax.nameTextStyle ?? {}) },
            }
          : ax.type === "value"
            ? {
                nameLocation: "middle" as const,
                nameGap: ax.nameGap ?? 24,
                nameTextStyle: { color: mutedColor, fontSize: compact ? 10 : 11, ...(ax.nameTextStyle ?? {}) },
              }
            : {}
        : {};
    return {
      ...ax,
      ...centerNameCfg,
      ...(resolvedInterval !== undefined ? { interval: resolvedInterval } : {}),
      axisLabel: {
        ...(ax.axisLabel ?? {}),
        ...(ax.showMinLabel !== undefined ? { showMinLabel: ax.showMinLabel } : {}),
        ...(ax.showMaxLabel !== undefined ? { showMaxLabel: ax.showMaxLabel } : {}),
        ...(uniformFormatter ? { formatter: uniformFormatter } : {}),
        fontSize: compact ? Math.min(prevFontSize, 10) : Math.max(prevFontSize, 11.5),
      },
      axisLine: {
        show: true,
        onZero: false,
        ...(ax.axisLine ?? {}),
        lineStyle: { color: tickColor, width: 1, ...(ax.axisLine?.lineStyle ?? {}) },
      },
      axisTick: {
        show: true,
        inside: false,
        length: 4,
        ...(ax.axisTick ?? {}),
        lineStyle: { color: tickColor, ...(ax.axisTick?.lineStyle ?? {}) },
      },
    };
  };

  if (out.xAxis) {
    out.xAxis = Array.isArray(out.xAxis) ? out.xAxis.map((a: any) => enhanceAxis(a, false)) : enhanceAxis(out.xAxis, false);
  }
  if (out.yAxis) {
    out.yAxis = Array.isArray(out.yAxis) ? out.yAxis.map((a: any) => enhanceAxis(a, true)) : enhanceAxis(out.yAxis, true);
  }

  return out;
}

export const PROB_PERCENT_LEVELS = [0.1, 1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 99.9];
export const PROB_PERCENT_LEVELS_COMPACT = [0.1, 1, 5, 10, 30, 50, 70, 90, 95, 99, 99.9];

export function normPpfChart(p: number): number {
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

export function normCdfChart(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

/**
 * Compute snapped round min/max/interval bounds for numeric value axes so
 * probability plots & scatter axes land on crisp human-readable ticks.
 */
export function computeSnappedUniformAxis(
  values: (number | null | undefined)[],
  padRatio = 0.05,
  targetTicks = 6
): { min?: number; max?: number; interval?: number; decimals?: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return {};
  const span = hi - lo;
  const effLo = span > 1e-12 ? lo : lo - Math.max(Math.abs(lo) * 0.05, 0.5);
  const effHi = span > 1e-12 ? hi : hi + Math.max(Math.abs(hi) * 0.05, 0.5);
  const u = computeUniformAxisTicks(effLo, effHi, padRatio, targetTicks);
  const snappedMin = Number((Math.floor(u.min / u.interval + 1e-9) * u.interval).toPrecision(10));
  const snappedMax = Number((Math.ceil(u.max / u.interval - 1e-9) * u.interval).toPrecision(10));
  return {
    min: snappedMin,
    max: snappedMax,
    interval: u.interval,
    decimals: u.decimals,
  };
}

/**
 * Build non-linear Normal Probability Percent Scale (0.1% .. 99.9%) in Z-coordinate space
 * along with matching horizontal gridline markLines & left-aligned Percent tick labels.
 */
export function buildNormalProbPercentAxisConfig(
  zValues: number[],
  gridColor: string,
  mutedColor: string,
  compact = false,
  yName = "Percent"
): {
  yAxisConfig: Record<string, any>;
  markLineData: any[];
} {
  const finiteZ = zValues.filter((z) => Number.isFinite(z));
  const minObsZ = finiteZ.length > 0 ? Math.min(...finiteZ) : -3.0902;
  const maxObsZ = finiteZ.length > 0 ? Math.max(...finiteZ) : 3.0902;
  const yMin = Math.min(-3.22, minObsZ - 0.14);
  const yMax = Math.max(3.22, maxObsZ + 0.14);
  const levels = compact ? PROB_PERCENT_LEVELS_COMPACT : PROB_PERCENT_LEVELS;

  const markLineData = levels.map((pct) => {
    const zVal = normPpfChart(pct / 100);
    const isMedian = pct === 50;
    return {
      yAxis: zVal,
      name: String(pct),
      lineStyle: {
        color: isMedian ? mutedColor : gridColor,
        type: isMedian ? "dashed" : "solid",
        width: isMedian ? 0.95 : 0.75,
        opacity: isMedian ? 0.45 : 0.85,
      },
      label: {
        show: true,
        position: "start",
        distance: 6,
        formatter: "{b}",
        color: mutedColor,
        fontSize: compact ? 9 : 10.5,
      },
    };
  });

  return {
    yAxisConfig: {
      type: "value",
      min: yMin,
      max: yMax,
      name: yName,
      nameLocation: "middle",
      nameGap: compact ? 36 : 44,
      nameTextStyle: { color: mutedColor, fontSize: compact ? 10 : 11 },
      splitLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
    },
    markLineData,
  };
}

export interface TooltipRow {
  label: string;
  value: string | number;
  color?: string;
  bold?: boolean;
}

export function escapeTooltipHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatTooltipVal(v: unknown, digits = 4): string {
  if (typeof v === "number" && Number.isFinite(v)) {
    if (digits === 0) return Math.round(v).toLocaleString("en-US");
    const rounded = Number(v.toFixed(digits));
    return Math.abs(rounded) >= 10000
      ? rounded.toLocaleString("en-US", { maximumFractionDigits: digits })
      : String(rounded);
  }
  if (typeof v === "string" && v.trim() !== "") return escapeTooltipHtml(v);
  return "—";
}

export function extractTooltipY(item: any): number | null {
  const raw = item?.value;
  const candidate = Array.isArray(raw)
    ? raw[1]
    : raw && typeof raw === "object" && "value" in raw
    ? Array.isArray(raw.value)
      ? raw.value[1]
      : raw.value
    : raw;
  const num = typeof candidate === "number" ? candidate : Number(candidate);
  return Number.isFinite(num) ? num : null;
}

export function extractTooltipXY(item: any): [number | null, number | null] {
  const raw = item?.value;
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray(raw.value)
    ? raw.value
    : null;
  if (arr) {
    const x = typeof arr[0] === "number" ? arr[0] : Number(arr[0]);
    const y = typeof arr[1] === "number" ? arr[1] : Number(arr[1]);
    return [Number.isFinite(x) ? x : null, Number.isFinite(y) ? y : null];
  }
  return [null, extractTooltipY(item)];
}

export function formatTooltipCard(
  header: string,
  rows: TooltipRow[],
  subheader?: string
): string {
  const headHtml = header
    ? `<div style="font-weight:700;margin-bottom:${subheader ? 1 : 4}px">${escapeTooltipHtml(header)}</div>`
    : "";
  const subHtml = subheader
    ? `<div style="font-size:10.5px;opacity:0.78;margin-bottom:4px">${escapeTooltipHtml(subheader)}</div>`
    : "";
  const bodyHtml = rows
    .map((r) => {
      const dot = r.color
        ? `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${escapeTooltipHtml(r.color)};margin-right:6px;flex-shrink:0"></span>`
        : "";
      const valStr = typeof r.value === "number" ? formatTooltipVal(r.value) : escapeTooltipHtml(r.value);
      const valStyle = `font-variant-numeric:tabular-nums;font-weight:${r.bold ? 700 : 600}`;
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;line-height:1.45">
        <span style="display:inline-flex;align-items:center;opacity:0.86">${dot}${escapeTooltipHtml(r.label)}</span>
        <span style="${valStyle}">${valStr}</span>
      </div>`;
    })
    .join("");
  return `<div style="min-width:140px">${headHtml}${subHtml}${bodyHtml}</div>`;
}

export function formatAxisSeriesTooltip(
  params: any,
  opts?: {
    header?: (first: any, list: any[]) => string;
    subheader?: (first: any, list: any[]) => string | undefined;
    valueDigits?: number;
    unit?: string;
    extraRows?: (list: any[]) => TooltipRow[];
  }
): string {
  const list = Array.isArray(params) ? params : params ? [params] : [];
  if (list.length === 0) return "";
  const first = list[0];
  const digits = opts?.valueDigits ?? 4;
  const unit = opts?.unit ?? "";
  const header = opts?.header
    ? opts.header(first, list)
    : String(first.axisValueLabel ?? first.name ?? first.seriesName ?? "");
  const subheader = opts?.subheader ? opts.subheader(first, list) : undefined;
  const rows: TooltipRow[] = [];
  for (const item of list) {
    const y = extractTooltipY(item);
    if (y === null) continue;
    const rawColor =
      typeof item.color === "string"
        ? item.color
        : item.color?.colorStops?.[0]?.color;
    rows.push({
      label: String(item.seriesName || "Value"),
      value: `${formatTooltipVal(y, digits)}${unit}`,
      color: rawColor,
      bold: true,
    });
  }
  if (opts?.extraRows) {
    rows.push(...opts.extraRows(list));
  }
  if (rows.length === 0 && !subheader) return "";
  return formatTooltipCard(header, rows, subheader);
}

