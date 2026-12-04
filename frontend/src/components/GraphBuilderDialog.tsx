import React, { useEffect, useMemo, useState } from "react";
import { CalcProbDistKey, WorksheetColumn } from "../types/minitab";
import { PROB_PLOT_DISTRIBUTIONS } from "../utils/calcMenu";
import {
  ContourGridResponse,
  CorrelogramResponse,
  fetchContourGrid,
  fetchCorrelogram,
  fetchProbDistPlot,
  fetchProbPlotSuite,
  fetchStemAndLeaf,
  ProbDistPlotResponse,
  ProbPlotSuiteResponse,
  StemAndLeafResponse,
} from "../utils/api";
import { GraphBuilderChart, GraphBuilderSpec, GraphBuilderType } from "./GraphBuilderChart";
import {
  GRAPH_MENU_GROUPS,
  defaultVariationForChart,
  getVariationsForChart,
} from "../utils/graphMenu";
export { GRAPH_MENU_GROUPS };
import type { ChartVariation, IvViewOptions } from "../utils/chartStatsHelper";
import { useDraggableDialog, useEscapeToClose } from "../utils/useDraggableDialog";

interface GraphBuilderDialogProps {
  isOpen: boolean;
  initialType?: GraphBuilderType | null;
  initialVariation?: ChartVariation | null;
  onClose: () => void;
  columns: WorksheetColumn[];
  onAddOutput: (title: string, spec: GraphBuilderSpec) => void;
  isPopoutWindow?: boolean;
  onPopoutWindow?: () => void;
}

const FLAT_CHART_TYPES = GRAPH_MENU_GROUPS.flatMap((g) => g.items);

function buildProbDefaults(key: CalcProbDistKey, variant = 0): Record<string, string> {
  const meta = PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === key) ?? PROB_PLOT_DISTRIBUTIONS[1];
  const out: Record<string, string> = {};
  meta.params.forEach((p, idx) => {
    let val = p.defaultValue;
    if (variant > 0 && idx === 0) {
      if (key === "normal" || key === "logistic" || key === "laplace" || key === "cauchy" || key === "lev" || key === "sev" || key === "lognormal" || key === "loglogistic") {
        val = p.defaultValue + variant * 1.5;
      } else if (key === "binomial" || key === "integer") {
        val = p.defaultValue + variant * 5;
      } else if (key === "beta" || key === "chi2" || key === "t" || key === "f" || key === "gamma" || key === "weibull") {
        val = Number((p.defaultValue + variant * 1.5).toFixed(2));
      } else if (key === "geometric" || key === "negbinomial") {
        val = p.key === "p" ? Math.max(0.1, Number((p.defaultValue - variant * 0.15).toFixed(2))) : p.defaultValue + variant * 2;
      } else if (key === "poisson") {
        val = p.defaultValue + variant * 3;
      } else if (key === "exponential") {
        val = p.defaultValue + variant;
      } else {
        val = Number((p.defaultValue + variant * 0.5).toFixed(2));
      }
    }
    out[p.key] = String(val);
  });
  return out;
}

function formatColTag(c: WorksheetColumn): string {
  const tag = c.type === "date" ? "Date" : c.type === "text" ? "Text" : "Num";
  return `${c.id}: ${c.name} [${tag}]`;
}

function parseNumericCell(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const s = raw.trim();
  if (!s || s === "*" || s === "NA" || s === "N/A" || s === "#N/A") return null;
  const cleaned = s.replace(/[$₹€,]/g, "").replace(/%$/, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export const GraphBuilderDialog: React.FC<GraphBuilderDialogProps> = ({
  isOpen,
  initialType,
  initialVariation,
  onClose,
  columns,
  onAddOutput,
  isPopoutWindow = false,
  onPopoutWindow,
}) => {
  const { dragStyle, onHeaderMouseDown } = useDraggableDialog(isPopoutWindow);
  useEscapeToClose(onClose, isOpen && !isPopoutWindow);
  const populatedCols = useMemo(
    () => columns.filter((c) => c.values.some((v) => v.trim() !== "")),
    [columns]
  );
  const numericCols = useMemo(
    () => populatedCols.filter((c) => c.type === "numeric" || c.values.some((v) => parseNumericCell(v) !== null)),
    [populatedCols]
  );

  const [chartType, setChartType] = useState<GraphBuilderType>(initialType || "scatter");
  const [variation, setVariation] = useState<ChartVariation | undefined>(() =>
    defaultVariationForChart(initialType || "scatter")
  );
  const [xColId, setXColId] = useState<string>("");
  const [yColIds, setYColIds] = useState<string[]>([]);
  const [zColId, setZColId] = useState<string>("");
  const [groupColIds, setGroupColIds] = useState<string[]>([""]);
  const [panelColId, setPanelColId] = useState<string>("");
  const [sizeColId, setSizeColId] = useState<string>("");

  const [trendline, setTrendline] = useState<"none" | "ols" | "loess">("ols");
  const [polyOrder, setPolyOrder] = useState<1 | 2 | 3>(1);
  const [showCi, setShowCi] = useState<boolean>(true);
  const [fitDist, setFitDist] = useState<"none" | "normal" | "lognormal" | "weibull">("normal");
  const [probPlotDist, setProbPlotDist] = useState<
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
    | "largest_extreme_value"
  >("normal");
  const [showDensity, setShowDensity] = useState<boolean>(true);
  const [barMode, setBarMode] = useState<"simple" | "clustered" | "stacked" | "stacked100">("clustered");
  const [summaryFn, setSummaryFn] = useState<"count" | "mean" | "median" | "sum">("mean");
  const [heatmapGradient, setHeatmapGradient] = useState<"viridis" | "coolwarm" | "accent">("viridis");
  const [pieDonut, setPieDonut] = useState<boolean>(false);
  const [pieGroupSmall, setPieGroupSmall] = useState<boolean>(true);
  const [areaStacked, setAreaStacked] = useState<boolean>(false);
  const [parallelNormalize, setParallelNormalize] = useState<boolean>(true);
  const [ivPoints, setIvPoints] = useState<boolean>(true);
  const [ivMeanSym, setIvMeanSym] = useState<boolean>(false);
  const [ivMedianSym, setIvMedianSym] = useState<boolean>(false);
  const [ivConnectMeans, setIvConnectMeans] = useState<boolean>(false);
  const [ivCenterBar, setIvCenterBar] = useState<boolean>(true);
  const [ivShowCi, setIvShowCi] = useState<boolean>(false);
  const [ivStat, setIvStat] = useState<"mean" | "median">("mean");
  const [bxIqrBox, setBxIqrBox] = useState<boolean>(true);
  const [bxOutliers, setBxOutliers] = useState<boolean>(true);
  const [bxMeanSym, setBxMeanSym] = useState<boolean>(true);
  const [bxRangeBox, setBxRangeBox] = useState<boolean>(false);
  const [bxConnectMedians, setBxConnectMedians] = useState<boolean>(false);
  const [transposeAxes, setTransposeAxes] = useState<boolean>(false);
  const [connectScatterLine, setConnectScatterLine] = useState<boolean>(false);
  const [projectScatterLines, setProjectScatterLines] = useState<boolean>(false);
  const [refLinesYText, setRefLinesYText] = useState<string>("");
  const [paretoFreqColId, setParetoFreqColId] = useState<string>("");
  const [paretoByColId, setParetoByColId] = useState<string>("");
  const [paretoCombinePct, setParetoCombinePct] = useState<string>("95");
  const [clusterCorrelogram, setClusterCorrelogram] = useState<boolean>(true);
  const [bins, setBins] = useState<number>(14);
  const [binMode, setBinMode] = useState<"midpoint" | "cutpoint">("midpoint");
  const [histScale, setHistScale] = useState<"frequency" | "percent" | "density">("frequency");
  const [customTitle, setCustomTitle] = useState<string>("");

  // Probability Distribution Plot controls
  const [distKind, setDistKind] = useState<CalcProbDistKey>("normal");
  const [distParamMap, setDistParamMap] = useState<Record<string, string>>(() => buildProbDefaults("normal"));
  const [varyParamSets, setVaryParamSets] = useState<Record<string, string>[]>(() => [
    buildProbDefaults("normal", 1),
    buildProbDefaults("normal", 2),
  ]);
  const [countMode1, setCountMode1] = useState<"trials" | "nonevents">("trials");
  const [distKind2, setDistKind2] = useState<CalcProbDistKey>("t");
  const [distParamMapTwo, setDistParamMapTwo] = useState<Record<string, string>>(() => buildProbDefaults("t"));
  const [countMode2, setCountMode2] = useState<"trials" | "nonevents">("trials");
  const [shadeMode, setShadeMode] = useState<"x" | "probability">("probability");
  const [tail, setTail] = useState<"left" | "right" | "both" | "middle">("right");
  const [probVal, setProbVal] = useState<string>("0.05");
  const [x1Val, setX1Val] = useState<string>("1.96");
  const [x2Val, setX2Val] = useState<string>("-1.96");
  const [probCurveMode, setProbCurveMode] = useState<"pdf" | "cdf">("pdf");
  const [probXRangeMode, setProbXRangeMode] = useState<"auto" | "manual">("auto");
  const [probXMin, setProbXMin] = useState<string>("");
  const [probXMax, setProbXMax] = useState<string>("");

  // Backend payloads
  const [stemLeafData, setStemLeafData] = useState<StemAndLeafResponse | null>(null);
  const [probPlotData, setProbPlotData] = useState<ProbPlotSuiteResponse | null>(null);
  const [probDistData, setProbDistData] = useState<ProbDistPlotResponse | null>(null);
  const [contourData, setContourData] = useState<ContourGridResponse | null>(null);
  const [correlogramData, setCorrelogramData] = useState<CorrelogramResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialType) {
      setChartType(initialType);
      setVariation(initialVariation ?? defaultVariationForChart(initialType));
      setApiError(null);
    }
  }, [isOpen, initialType, initialVariation]);

  // Reset sensible parameter defaults when distribution switches
  useEffect(() => {
    const meta1 = PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind);
    setCountMode1(meta1?.defaultCountMode ?? "trials");
    setDistParamMap(buildProbDefaults(distKind));
    setVaryParamSets([buildProbDefaults(distKind, 1), buildProbDefaults(distKind, 2)]);
    if (distKind === "normal") { setX1Val("1.96"); setX2Val("-1.96"); }
    else if (distKind === "t") { setX1Val("2.228"); setX2Val("-2.228"); }
    else if (distKind === "chi2") { setX1Val("11.07"); setX2Val("1.15"); }
    else if (distKind === "f") { setX1Val("3.10"); setX2Val("0.20"); }
    else if (distKind === "weibull" || distKind === "exponential" || distKind === "gamma" || distKind === "lognormal" || distKind === "loglogistic") {
      setX1Val("2"); setX2Val("0.5");
    }
    else if (distKind === "binomial" || distKind === "poisson" || distKind === "integer") {
      setX1Val("8"); setX2Val("2");
    }
    else if (distKind === "geometric") { setX1Val("4"); setX2Val("1"); }
    else if (distKind === "negbinomial") { setX1Val("6"); setX2Val("2"); }
    else if (distKind === "hypergeometric") { setX1Val("6"); setX2Val("2"); }
    else if (distKind === "beta" || distKind === "uniform" || distKind === "triangular") {
      setX1Val("0.8"); setX2Val("0.2");
    }
  }, [distKind]);

  useEffect(() => {
    const meta2 = PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind2);
    setCountMode2(meta2?.defaultCountMode ?? "trials");
    setDistParamMapTwo(buildProbDefaults(distKind2));
  }, [distKind2]);

  const requiresNumericX =
    chartType === "scatter" ||
    chartType === "binned-scatter" ||
    chartType === "bubble" ||
    chartType === "marginal-plot" ||
    chartType === "contour-plot" ||
    chartType === "scatter-3d" ||
    chartType === "surface-3d";

  const effectiveX = useMemo(() => {
    if (requiresNumericX) {
      if (numericCols.some((c) => c.id === xColId)) return xColId;
      return numericCols[0]?.id || "";
    }
    if (populatedCols.some((c) => c.id === xColId)) return xColId;
    return populatedCols[0]?.id || "";
  }, [populatedCols, numericCols, xColId, requiresNumericX]);

  const effectiveY = useMemo(() => {
    const valid = yColIds.filter((id) => populatedCols.some((c) => c.id === id));
    if (valid.length > 0) return valid;
    if (
      chartType === "matrix-plot" ||
      chartType === "correlogram" ||
      chartType === "parallel-coords"
    ) {
      return numericCols.slice(0, Math.min(4, numericCols.length)).map((c) => c.id);
    }
    if (numericCols.length > 1) return [numericCols[1].id];
    if (numericCols.length === 1) return [numericCols[0].id];
    return [];
  }, [yColIds, populatedCols, numericCols, chartType]);

  const effectiveZ = useMemo(() => {
    if (numericCols.some((c) => c.id === zColId)) return zColId;
    return numericCols[2]?.id ?? numericCols[numericCols.length - 1]?.id ?? "";
  }, [numericCols, zColId]);

  const colMap = useMemo(() => {
    const m = new Map<string, WorksheetColumn>();
    populatedCols.forEach((c) => m.set(c.id, c));
    return m;
  }, [populatedCols]);

  // Fetch exact backend statistical calculations when needed
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setApiError(null);

    const run = async () => {
      try {
        if (chartType === "prob-dist") {
          const activeVar = variation ?? defaultVariationForChart("prob-dist");
          const viewMode: "single" | "probability" | "vary_params" | "two_distributions" =
            activeVar === "prob-single"
              ? "single"
              : activeVar === "prob-vary"
                ? "vary_params"
                : activeVar === "prob-two"
                  ? "two_distributions"
                  : "probability";

          const parseMap = (
            key: CalcProbDistKey,
            rawMap: Record<string, string>,
            cm?: "trials" | "nonevents"
          ): Record<string, unknown> | null => {
            const meta = PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === key);
            if (!meta) return null;
            const out: Record<string, unknown> = {};
            for (const p of meta.params) {
              const s = (rawMap[p.key] ?? "").trim();
              const v = Number(s);
              if (!s || !Number.isFinite(v)) return null;
              out[p.key] = v;
            }
            if (meta.hasCountMode && cm) {
              out.count_mode = cm;
            }
            return out;
          };

          const params1 = parseMap(distKind, distParamMap, countMode1);
          if (!params1) return;

          const probNum = Number(probVal);
          const x1Num = Number(x1Val);
          const x2Num = Number(x2Val);
          const needsX2 = tail === "both" || tail === "middle";
          if (
            viewMode === "probability" &&
            ((shadeMode === "probability" && (!probVal.trim() || !Number.isFinite(probNum))) ||
              (shadeMode === "x" &&
                (!x1Val.trim() ||
                  !Number.isFinite(x1Num) ||
                  (needsX2 && (!x2Val.trim() || !Number.isFinite(x2Num))))))
          ) {
            return;
          }

          let compareParams: Record<string, unknown>[] | undefined;
          let secondParams: Record<string, unknown> | null = null;
          if (viewMode === "vary_params") {
            const parsedList = varyParamSets
              .map((s) => parseMap(distKind, s, countMode1))
              .filter((x): x is Record<string, unknown> => x !== null);
            if (parsedList.length === 0) return;
            compareParams = parsedList;
          } else if (viewMode === "two_distributions") {
            secondParams = parseMap(distKind2, distParamMapTwo, countMode2);
            if (!secondParams) return;
          }

          const xMinNum = probXRangeMode === "manual" && probXMin.trim() ? Number(probXMin) : null;
          const xMaxNum = probXRangeMode === "manual" && probXMax.trim() ? Number(probXMax) : null;
          if (probXRangeMode === "manual") {
            if ((xMinNum !== null && !Number.isFinite(xMinNum)) || (xMaxNum !== null && !Number.isFinite(xMaxNum))) {
              return;
            }
            if (xMinNum !== null && xMaxNum !== null && xMaxNum <= xMinNum) {
              if (!cancelled) setApiError("Manual X Max must be strictly greater than X Min.");
              return;
            }
          }

          const res = await fetchProbDistPlot({
            distribution: distKind,
            params: params1,
            shade_mode: shadeMode,
            tail,
            prob: Number.isFinite(probNum) ? probNum : 0.05,
            x1: Number.isFinite(x1Num) ? x1Num : 0,
            x2: Number.isFinite(x2Num) ? x2Num : 0,
            view_mode: viewMode,
            compare_params: compareParams,
            second_distribution: viewMode === "two_distributions" ? distKind2 : null,
            second_params: secondParams,
            curve_mode: probCurveMode,
            x_min: xMinNum,
            x_max: xMaxNum,
          });
          if (!cancelled) setProbDistData(res);
          return;
        }

        const primaryYCol = colMap.get(effectiveY[0] || "");
        if (chartType === "stem-and-leaf" && primaryYCol) {
          const res = await fetchStemAndLeaf(primaryYCol.values, primaryYCol.name || primaryYCol.id);
          if (!cancelled) setStemLeafData(res);
          return;
        }
        if (chartType === "probability-plot" && primaryYCol) {
          const res = await fetchProbPlotSuite(
            primaryYCol.values,
            primaryYCol.name || primaryYCol.id,
            probPlotDist
          );
          if (!cancelled) setProbPlotData(res);
          return;
        }
        if (chartType === "correlogram" && effectiveY.length >= 2) {
          const colsPayload = effectiveY
            .map((id) => colMap.get(id))
            .filter((c): c is WorksheetColumn => Boolean(c))
            .map((c) => ({ name: c.name || c.id, values: c.values }));
          const res = await fetchCorrelogram(colsPayload, clusterCorrelogram);
          if (!cancelled) setCorrelogramData(res);
          return;
        }
        if ((chartType === "contour-plot" || chartType === "surface-3d") && effectiveY[0] && effectiveZ) {
          const xCol = colMap.get(effectiveX);
          const yCol = colMap.get(effectiveY[0]);
          const zCol = colMap.get(effectiveZ);
          if (xCol && yCol && zCol) {
            const res = await fetchContourGrid(xCol.values, yCol.values, zCol.values, 26, "tps");
            if (!cancelled) setContourData(res);
          }
        }
      } catch (err) {
        if (!cancelled) setApiError(err instanceof Error ? err.message : String(err));
      }
    };

    const timer = setTimeout(run, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isOpen,
    chartType,
    variation,
    distKind,
    distParamMap,
    varyParamSets,
    countMode1,
    distKind2,
    distParamMapTwo,
    countMode2,
    shadeMode,
    tail,
    probVal,
    x1Val,
    x2Val,
    probCurveMode,
    probXRangeMode,
    probXMin,
    probXMax,
    effectiveX,
    effectiveY,
    effectiveZ,
    probPlotDist,
    clusterCorrelogram,
    colMap,
  ]);

  const spec = useMemo<GraphBuilderSpec>(() => {
    const xCol = colMap.get(effectiveX);
    const zCol = colMap.get(effectiveZ);
    const activeGroupCols = groupColIds
      .map((id) => colMap.get(id))
      .filter((c): c is WorksheetColumn => Boolean(c));
    const panelCol = colMap.get(panelColId);
    const sizeCol = colMap.get(sizeColId);
    const paretoFreqCol = colMap.get(paretoFreqColId);
    const paretoByCol = colMap.get(paretoByColId);

    const maxRows = Math.max(
      xCol?.values.length ?? 0,
      ...effectiveY.map((id) => colMap.get(id)?.values.length ?? 0),
      zCol?.values.length ?? 0,
      ...activeGroupCols.map((gc) => gc.values.length),
      panelCol?.values.length ?? 0,
      paretoByCol?.values.length ?? 0
    );

    const trimmedLen = (() => {
      let last = -1;
      for (let i = 0; i < maxRows; i += 1) {
        const hasX = xCol ? (xCol.values[i] ?? "").trim() !== "" : false;
        const hasY = effectiveY.some((id) => (colMap.get(id)?.values[i] ?? "").trim() !== "");
        if (hasX || hasY) last = i;
      }
      return last + 1;
    })();

    const numericXChart =
      chartType === "scatter" ||
      chartType === "binned-scatter" ||
      chartType === "bubble" ||
      chartType === "marginal-plot" ||
      chartType === "contour-plot" ||
      chartType === "scatter-3d" ||
      chartType === "surface-3d";

    const xValues = Array.from({ length: trimmedLen }, (_, i) => {
      if (!xCol) return i + 1;
      const raw = (xCol.values[i] ?? "").trim();
      if (!raw || raw === "*") return null;
      return numericXChart ? parseNumericCell(raw) : raw;
    });

    const activeVariation = variation ?? defaultVariationForChart(chartType);
    const isCountOnlyChart =
      chartType === "pareto" ||
      (chartType === "pie" && activeVariation !== "values-table") ||
      (chartType === "bar" && Boolean(activeVariation?.startsWith("counts-")));
    const wantValuesTable =
      (chartType === "bar" || chartType === "pie") && activeVariation === "values-table";
    const ySeries =
      isCountOnlyChart
        ? []
        : (wantValuesTable ? effectiveY.slice(0, 1) : effectiveY).map((id) => {
            const col = colMap.get(id);
            return {
              name: col ? col.name || col.id : id,
              values: Array.from({ length: trimmedLen }, (_, i) =>
                parseNumericCell(col?.values[i])
              ),
            };
          });
    const paretoCounts =
      chartType === "pareto" && paretoFreqCol
        ? Array.from({ length: trimmedLen }, (_, i) => parseNumericCell(paretoFreqCol.values[i]))
        : undefined;

    const zValues = zCol
      ? Array.from({ length: trimmedLen }, (_, i) => parseNumericCell(zCol.values[i]))
      : undefined;

    const groupColsPayload = activeGroupCols.map((gc) => ({
      name: gc.name || gc.id,
      values: Array.from({ length: trimmedLen }, (_, i) => (gc.values[i] ?? "").trim()),
    }));

    const ivView: IvViewOptions = {
      showPoints: chartType === "boxplot" ? (ivPoints && !ivPoints ? false : ivPoints) : ivPoints,
      showMeanSymbol: chartType === "boxplot" ? bxMeanSym : ivMeanSym,
      showMedianSymbol: ivMedianSym,
      connectMeans: ivConnectMeans,
      connectMedians: bxConnectMedians,
      showCenterBar: ivCenterBar,
      showCi: ivShowCi,
      showIqrBox: bxIqrBox,
      showOutliers: bxOutliers,
      showRangeBox: bxRangeBox,
      transposeAxes,
    };

    const parsedCombine = Number(paretoCombinePct);
    const showGroupLabel =
      activeGroupCols.length > 0 &&
      (activeVariation === "one-y-grouped" ||
        activeVariation === "multi-y-grouped" ||
        activeVariation === "scatter-groups" ||
        activeVariation === "scatter-reg-groups");

    const typeMeta = FLAT_CHART_TYPES.find((c) => c.id === chartType);
    const yTitleList =
      activeVariation === "one-y-simple" || activeVariation === "one-y-grouped"
        ? ySeries.slice(0, 1).map((s) => s.name)
        : ySeries.map((s) => s.name);
    const defaultTitle =
      customTitle.trim() ||
      (chartType === "prob-dist"
        ? activeVariation === "prob-shaded"
          ? `Probability Distribution Plot (${distKind.toUpperCase()})`
          : "Distribution Plot"
        : chartType === "pareto"
          ? `Pareto Chart of ${xCol?.name || xCol?.id || "Defects"}${activeVariation === "pareto-by" && paretoByCol ? ` by ${paretoByCol.name || paretoByCol.id}` : ""}`
          : `${typeMeta?.label || "Chart"} of ${yTitleList.join(", ") || xCol?.name || xCol?.id || "Worksheet"}${showGroupLabel ? ` by ${activeGroupCols.map((g) => g.name).join(", ")}` : ""}`);

    return {
      chartType,
      variation: activeVariation,
      title: defaultTitle,
      xLabel: xCol ? xCol.name || xCol.id : "Index",
      yLabel: yTitleList.length === 1 ? yTitleList[0] : "Value",
      zLabel: zCol ? zCol.name || zCol.id : "Z",
      xValues,
      ySeries,
      zValues,
      groups: groupColsPayload[0]?.values,
      groupCols: groupColsPayload.length > 0 ? groupColsPayload : undefined,
      ivView,
      polyOrder,
      paretoCounts,
      paretoByValues: paretoByCol
        ? Array.from({ length: trimmedLen }, (_, i) => (paretoByCol.values[i] ?? "").trim())
        : undefined,
      paretoByName: paretoByCol ? paretoByCol.name || paretoByCol.id : undefined,
      paretoCombinePct:
        paretoCombinePct.trim() !== "" && Number.isFinite(parsedCombine) && parsedCombine > 0 && parsedCombine < 100
          ? parsedCombine
          : null,
      panels: panelCol ? Array.from({ length: trimmedLen }, (_, i) => (panelCol.values[i] ?? "").trim()) : undefined,
      sizes: sizeCol ? Array.from({ length: trimmedLen }, (_, i) => parseNumericCell(sizeCol.values[i])) : undefined,
      trendline,
      showCi,
      showDensity,
      fitDist,
      probDistType: probPlotDist,
      barMode,
      summaryFn,
      heatmapGradient,
      pieDonut,
      pieGroupSmall,
      areaStacked,
      parallelNormalize,
      ivShowCi,
      ivStat,
      connectScatterLine,
      projectScatterLines,
      refLinesY: refLinesYText
        .split(/[\s,;]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n)),
      bins,
      binMode,
      histScale,
      stemLeafData: chartType === "stem-and-leaf" ? stemLeafData : undefined,
      probPlotData: chartType === "probability-plot" ? probPlotData : undefined,
      probDistData: chartType === "prob-dist" ? probDistData : undefined,
      contourData: chartType === "contour-plot" || chartType === "surface-3d" ? contourData : undefined,
      correlogramData: chartType === "correlogram" ? correlogramData : undefined,
    };
  }, [
    colMap,
    effectiveX,
    effectiveY,
    effectiveZ,
    groupColIds,
    variation,
    panelColId,
    sizeColId,
    paretoFreqColId,
    paretoByColId,
    paretoCombinePct,
    chartType,
    distKind,
    trendline,
    polyOrder,
    showCi,
    showDensity,
    fitDist,
    probPlotDist,
    barMode,
    summaryFn,
    heatmapGradient,
    pieDonut,
    pieGroupSmall,
    areaStacked,
    parallelNormalize,
    ivPoints,
    ivMeanSym,
    ivMedianSym,
    ivConnectMeans,
    ivCenterBar,
    ivShowCi,
    ivStat,
    bxIqrBox,
    bxOutliers,
    bxMeanSym,
    bxRangeBox,
    bxConnectMedians,
    transposeAxes,
    connectScatterLine,
    projectScatterLines,
    refLinesYText,
    bins,
    binMode,
    histScale,
    customTitle,
    stemLeafData,
    probPlotData,
    probDistData,
    contourData,
    correlogramData,
  ]);

  if (!isOpen) return null;

  const variationCards = getVariationsForChart(chartType);
  const activeVariation = variation ?? defaultVariationForChart(chartType);
  const isGroupedVariation =
    activeVariation === "one-y-grouped" ||
    activeVariation === "multi-y-grouped" ||
    activeVariation === "scatter-groups" ||
    activeVariation === "scatter-reg-groups" ||
    activeVariation === "counts-clustered" ||
    activeVariation === "counts-stacked" ||
    activeVariation === "counts-stacked100";
  const isMultiYMode =
    activeVariation === "multi-y-simple" ||
    activeVariation === "multi-y-grouped" ||
    chartType === "matrix-plot" ||
    chartType === "correlogram" ||
    chartType === "parallel-coords" ||
    (chartType === "line-summary" && variation !== "one-y-simple");

  const toggleYCol = (id: string) => {
    setYColIds((prev) => {
      const base = prev.length > 0 ? prev : effectiveY;
      if (isMultiYMode) {
        return base.includes(id)
          ? base.length > 1
            ? base.filter((x) => x !== id)
            : base
          : [...base, id];
      }
      // In One-Y mode: clicking a different column switches to it, OR clicking a 2nd col while Holding/clicking switches cleanly if desired
      if (base.includes(id) && base.length === 1) return base;
      return [id];
    });
  };

  const handleSelectVariation = (nextVar: ChartVariation) => {
    setVariation(nextVar);
    if (
      (nextVar === "multi-y-simple" || nextVar === "multi-y-grouped") &&
      effectiveY.length < 2 &&
      numericCols.length >= 2
    ) {
      const second = numericCols.find((c) => !effectiveY.includes(c.id))?.id;
      if (second) setYColIds([...effectiveY, second]);
    } else if (nextVar === "one-y-simple" || nextVar === "one-y-grouped") {
      if (effectiveY.length > 1) setYColIds([effectiveY[0]]);
    }
    if (
      (nextVar === "one-y-grouped" ||
        nextVar === "multi-y-grouped" ||
        nextVar === "scatter-groups" ||
        nextVar === "scatter-reg-groups" ||
        nextVar === "counts-clustered" ||
        nextVar === "counts-stacked") &&
      groupColIds.every((g) => !g)
    ) {
      const firstCat = populatedCols.find((c) => c.type !== "numeric") ?? populatedCols[0];
      if (firstCat) setGroupColIds([firstCat.id]);
    }
    if (nextVar === "scatter-regression") setTrendline((t) => (t === "none" ? "ols" : t));
    if (nextVar === "counts-simple") setBarMode("simple");
    if (nextVar === "counts-clustered") setBarMode("clustered");
    if (nextVar === "counts-stacked") setBarMode("stacked");
    if (nextVar === "pareto-by" && !paretoByColId) {
      const firstCat = populatedCols.find((c) => c.id !== effectiveX && c.type !== "numeric") ?? populatedCols[1] ?? populatedCols[0];
      if (firstCat) setParetoByColId(firstCat.id);
    }
  };

  const needsNoWorksheet = chartType === "prob-dist";
  const needsZ = chartType === "contour-plot" || chartType === "scatter-3d" || chartType === "surface-3d";
  const needsX =
    chartType === "scatter" ||
    chartType === "binned-scatter" ||
    chartType === "bubble" ||
    chartType === "marginal-plot" ||
    chartType === "line-summary" ||
    chartType === "bar" ||
    chartType === "heatmap" ||
    chartType === "pie" ||
    chartType === "pareto" ||
    chartType === "time-series" ||
    chartType === "area-graph" ||
    needsZ;

  return (
    <div className={isPopoutWindow ? "popout-host-wrap" : "modal-backdrop floating-tool-backdrop"}>
      <div className="modal-dialog graph-builder-dialog" style={dragStyle} onClick={(e) => e.stopPropagation()}>
        <div className={`modal-header ${isPopoutWindow ? "" : "draggable-dialog-header"}`} onMouseDown={onHeaderMouseDown}>
          <div>
            <h3>Graph Suite &amp; Interactive Builder</h3>
            <p className="muted-sub">{FLAT_CHART_TYPES.length} publication-grade statistical charts • multi-Y &amp; 1–4 level grouping • live preview</p>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            {!isPopoutWindow && onPopoutWindow && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={onPopoutWindow}
                title="Open in separate Six Sigma window"
              >
                ↗ Pop Out
              </button>
            )}
            <button className="btn btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="gb-layout">
          <div className="gb-controls">
            <div className="gb-section-label">1. Select Graph ({FLAT_CHART_TYPES.length} plots)</div>
            <div className="form-group">
              <select
                className="form-control"
                value={chartType}
                onChange={(e) => {
                  const next = e.target.value as GraphBuilderType;
                  setChartType(next);
                  setVariation(defaultVariationForChart(next));
                }}
              >
                {GRAPH_MENU_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.items.map((it) => (
                      <option key={it.id} value={it.id}>{it.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span className="muted-sub" style={{ fontSize: 10.5 }}>
                {FLAT_CHART_TYPES.find((c) => c.id === chartType)?.hint}
              </span>
            </div>

            {variationCards.length > 0 && (
              <div className="form-group">
                <label>Plot Variation</label>
                <div className="gb-var-grid">
                  {variationCards.map((vc) => (
                    <button
                      key={vc.id}
                      type="button"
                      className={`gb-var-btn ${activeVariation === vc.id ? "active" : ""}`}
                      onClick={() => handleSelectVariation(vc.id)}
                    >
                      <span>{vc.title}</span>
                      <small>{vc.sub}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chartType === "prob-dist" ? (
              <>
                <div className="gb-section-label">2. Distribution &amp; Parameters</div>
                <div className="form-group">
                  <label>{activeVariation === "prob-two" ? "Distribution 1" : "Distribution"}</label>
                  <select className="form-control" value={distKind} onChange={(e) => setDistKind(e.target.value as CalcProbDistKey)}>
                    {PROB_PLOT_DISTRIBUTIONS.map((d) => (
                      <option key={d.key} value={d.key}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="gb-row-2">
                  {(PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind)?.params ?? []).map((pm) => (
                    <div key={pm.key} className="form-group">
                      <label>{pm.label}</label>
                      <input
                        className="form-control"
                        value={distParamMap[pm.key] ?? String(pm.defaultValue)}
                        onChange={(e) =>
                          setDistParamMap((prev) => ({ ...prev, [pm.key]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                </div>
                {PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind)?.hasCountMode && (
                  <div className="form-group">
                    <label>Model</label>
                    <select
                      className="form-control"
                      value={countMode1}
                      onChange={(e) => setCountMode1(e.target.value as "trials" | "nonevents")}
                    >
                      <option value="trials">
                        {distKind === "geometric" ? "Total number of trials (X ≥ 1)" : "Total number of trials (X ≥ r)"}
                      </option>
                      <option value="nonevents">Number of non-events / failures (X ≥ 0)</option>
                    </select>
                  </div>
                )}

                {activeVariation === "prob-vary" && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                      <div className="gb-section-label">Comparison Sets ({varyParamSets.length + 1} curves)</div>
                      {varyParamSets.length < 3 && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() =>
                            setVaryParamSets((prev) => [...prev, buildProbDefaults(distKind, prev.length + 1)])
                          }
                        >
                          + Add Set
                        </button>
                      )}
                    </div>
                    {varyParamSets.map((setMap, sIdx) => (
                      <div
                        key={`varset-${sIdx}`}
                        style={{
                          padding: 6,
                          border: "1px solid var(--mt-border)",
                          borderRadius: 6,
                          display: "grid",
                          gap: 6,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 700, color: "var(--mt-muted)" }}>
                          <span>Parameter Set {sIdx + 2}</span>
                          {varyParamSets.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => setVaryParamSets((prev) => prev.filter((_, i) => i !== sIdx))}
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div className="gb-row-2">
                          {(PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind)?.params ?? []).map((pm) => (
                            <div key={`p-${sIdx}-${pm.key}`} className="form-group">
                              <label>{pm.label}</label>
                              <input
                                className="form-control"
                                value={setMap[pm.key] ?? String(pm.defaultValue)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setVaryParamSets((prev) =>
                                    prev.map((m, i) => (i === sIdx ? { ...m, [pm.key]: val } : m))
                                  );
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {activeVariation === "prob-two" && (
                  <>
                    <div className="gb-section-label" style={{ marginTop: 4 }}>Distribution 2</div>
                    <div className="form-group">
                      <label>Second Distribution</label>
                      <select className="form-control" value={distKind2} onChange={(e) => setDistKind2(e.target.value as CalcProbDistKey)}>
                        {PROB_PLOT_DISTRIBUTIONS.map((d) => (
                          <option key={`d2-${d.key}`} value={d.key}>{d.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="gb-row-2">
                      {(PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind2)?.params ?? []).map((pm) => (
                        <div key={`d2p-${pm.key}`} className="form-group">
                          <label>{pm.label}</label>
                          <input
                            className="form-control"
                            value={distParamMapTwo[pm.key] ?? String(pm.defaultValue)}
                            onChange={(e) =>
                              setDistParamMapTwo((prev) => ({ ...prev, [pm.key]: e.target.value }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                    {PROB_PLOT_DISTRIBUTIONS.find((d) => d.key === distKind2)?.hasCountMode && (
                      <div className="form-group">
                        <label>Distribution 2 Model</label>
                        <select
                          className="form-control"
                          value={countMode2}
                          onChange={(e) => setCountMode2(e.target.value as "trials" | "nonevents")}
                        >
                          <option value="trials">
                            {distKind2 === "geometric" ? "Total number of trials (X ≥ 1)" : "Total number of trials (X ≥ r)"}
                          </option>
                          <option value="nonevents">Number of non-events / failures (X ≥ 0)</option>
                        </select>
                      </div>
                    )}
                  </>
                )}

                {activeVariation === "prob-shaded" && (
                  <>
                    <div className="gb-row-2">
                      <div className="form-group">
                        <label>Specify By</label>
                        <select className="form-control" value={shadeMode} onChange={(e) => setShadeMode(e.target.value as any)}>
                          <option value="probability">Probability</option>
                          <option value="x">X Value(s)</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Shaded Area</label>
                        <select className="form-control" value={tail} onChange={(e) => setTail(e.target.value as any)}>
                          <option value="right">Right Tail</option>
                          <option value="left">Left Tail</option>
                          <option value="both">Both Tails</option>
                          <option value="middle">Middle Area</option>
                        </select>
                      </div>
                    </div>
                    {shadeMode === "probability" ? (
                      <div className="form-group">
                        <label>Probability (0 &lt; p &lt; 1)</label>
                        <input className="form-control" value={probVal} onChange={(e) => setProbVal(e.target.value)} />
                      </div>
                    ) : (
                      <div className="gb-row-2">
                        <div className="form-group">
                          <label>{tail === "both" || tail === "middle" ? "X₁ Value" : "X Value"}</label>
                          <input className="form-control" value={x1Val} onChange={(e) => setX1Val(e.target.value)} />
                        </div>
                        {(tail === "both" || tail === "middle") && (
                          <div className="form-group">
                            <label>X₂ Value</label>
                            <input className="form-control" value={x2Val} onChange={(e) => setX2Val(e.target.value)} />
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="gb-section-label">3. Graph Function &amp; X-Axis Scale</div>
                <div className="gb-row-2">
                  <div className="form-group">
                    <label>Function Displayed</label>
                    <select
                      className="form-control"
                      value={probCurveMode}
                      onChange={(e) => setProbCurveMode(e.target.value as "pdf" | "cdf")}
                    >
                      <option value="pdf">Density / Probability (PDF / PMF)</option>
                      <option value="cdf">Cumulative Probability (CDF)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>X-Axis Range</label>
                    <select
                      className="form-control"
                      value={probXRangeMode}
                      onChange={(e) => setProbXRangeMode(e.target.value as "auto" | "manual")}
                    >
                      <option value="auto">Automatic</option>
                      <option value="manual">Specify Min / Max</option>
                    </select>
                  </div>
                </div>
                {probXRangeMode === "manual" && (
                  <div className="gb-row-2">
                    <div className="form-group">
                      <label>X Minimum</label>
                      <input
                        className="form-control"
                        value={probXMin}
                        onChange={(e) => setProbXMin(e.target.value)}
                        placeholder="Auto"
                      />
                    </div>
                    <div className="form-group">
                      <label>X Maximum</label>
                      <input
                        className="form-control"
                        value={probXMax}
                        onChange={(e) => setProbXMax(e.target.value)}
                        placeholder="Auto"
                      />
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="gb-section-label">2. Variable Mapping</div>
                {needsX && (
                  <div className="form-group">
                    <label>{chartType === "pie" || chartType === "pareto" || chartType === "bar" ? "Category / Defect Variable (X)" : "X Variable"}</label>
                    <select className="form-control" value={effectiveX} onChange={(e) => setXColId(e.target.value)}>
                      <option value="">-- Row Index --</option>
                      {populatedCols.map((c) => (
                        <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                      ))}
                    </select>
                  </div>
                )}

                {chartType === "pareto" ? (
                  <>
                    <div className="form-group">
                      <label>Frequencies in (Optional)</label>
                      <select className="form-control" value={paretoFreqColId} onChange={(e) => setParetoFreqColId(e.target.value)}>
                        <option value="">None (Raw Defect Rows)</option>
                        {numericCols.map((c) => (
                          <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                        ))}
                      </select>
                    </div>
                    {activeVariation === "pareto-by" && (
                      <div className="form-group">
                        <label>BY Variable (Split Multi-Pareto)</label>
                        <select className="form-control" value={paretoByColId} onChange={(e) => setParetoByColId(e.target.value)}>
                          <option value="">-- Select BY Column --</option>
                          {populatedCols.map((c) => (
                            <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="form-group">
                      <label>Combine remaining defects after % (blank = none)</label>
                      <input className="form-control" value={paretoCombinePct} onChange={(e) => setParetoCombinePct(e.target.value)} placeholder="e.g. 95" />
                    </div>
                  </>
                ) : (
                  (chartType !== "pie" && !(chartType === "bar" && activeVariation?.startsWith("counts-"))) ||
                  ((chartType === "pie" || chartType === "bar") && activeVariation === "values-table")
                ) && (
                  <div className="form-group">
                    <label>
                      {activeVariation === "values-table"
                        ? "Summary Value Variable (Y)"
                        : isMultiYMode
                          ? "Graph Variables / Y's (Multi-select)"
                          : "Graph Variable (Y)"}
                    </label>
                    <div className="gb-col-pills">
                      {numericCols.map((c) => {
                        const active = effectiveY.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className={`gb-col-pill ${active ? "active" : ""}`}
                            onClick={() => toggleYCol(c.id)}
                          >
                            {c.id}: {c.name}
                          </button>
                        );
                      })}
                      {numericCols.length === 0 && <span className="muted-sub">No numeric columns found</span>}
                    </div>
                  </div>
                )}

                {needsZ && (
                  <div className="form-group">
                    <label>Z Variable (Response / Elevation)</label>
                    <select className="form-control" value={effectiveZ} onChange={(e) => setZColId(e.target.value)}>
                      {numericCols.map((c) => (
                        <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                      ))}
                    </select>
                  </div>
                )}

                {chartType !== "pareto" && chartType !== "pie" && (
                  <div className="form-group">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <label>
                        {isGroupedVariation
                          ? "Categorical Grouping Vars (1–4, outermost first)"
                          : "Group / Color Variable (Optional)"}
                      </label>
                      {groupColIds.length < 4 && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => setGroupColIds((p) => [...p, ""])}
                        >
                          + Level
                        </button>
                      )}
                    </div>
                    <div className="gb-group-list">
                      {groupColIds.map((gid, idx) => (
                        <div key={idx} className="gb-group-row">
                          <span className="gb-group-badge">G{idx + 1}</span>
                          <select
                            className="form-control"
                            value={gid}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGroupColIds((prev) => prev.map((x, i) => (i === idx ? val : x)));
                              if (val && activeVariation === "one-y-simple") setVariation("one-y-grouped");
                              if (val && activeVariation === "multi-y-simple") setVariation("multi-y-grouped");
                              if (val && activeVariation === "scatter-simple") setVariation("scatter-groups");
                            }}
                          >
                            <option value="">None</option>
                            {populatedCols.map((c) => (
                              <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                            ))}
                          </select>
                          {groupColIds.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => setGroupColIds((prev) => prev.filter((_, i) => i !== idx))}
                              title="Remove grouping level"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="form-group">
                  <label>Panel / Facet Variable (By Panel)</label>
                  <select className="form-control" value={panelColId} onChange={(e) => setPanelColId(e.target.value)}>
                    <option value="">None</option>
                    {populatedCols.map((c) => (
                      <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                    ))}
                  </select>
                </div>

                {chartType === "bubble" && (
                  <div className="form-group">
                    <label>Bubble Size Variable</label>
                    <select className="form-control" value={sizeColId} onChange={(e) => setSizeColId(e.target.value)}>
                      <option value="">Uniform Size</option>
                      {numericCols.map((c) => (
                        <option key={c.id} value={c.id}>{formatColTag(c)}</option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}

            <div className="gb-section-label">3. Data View &amp; Plot Options</div>
            <div className="form-group">
              <label>Chart Title</label>
              <input
                type="text"
                className="form-control"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Auto-generated title"
              />
            </div>

            {(chartType === "scatter" || chartType === "bubble" || chartType === "matrix-plot") && (
              <>
                <div className="gb-row-2">
                  <div className="form-group">
                    <label>Fit / Smooth</label>
                    <select className="form-control" value={trendline} onChange={(e) => setTrendline(e.target.value as any)}>
                      <option value="none">None</option>
                      <option value="ols">Regression Fit</option>
                      <option value="loess">LOESS Smooth</option>
                    </select>
                  </div>
                  {trendline === "ols" && chartType === "scatter" && (
                    <div className="form-group">
                      <label>Polynomial Model</label>
                      <select className="form-control" value={polyOrder} onChange={(e) => setPolyOrder(Number(e.target.value) as 1 | 2 | 3)}>
                        <option value={1}>Linear</option>
                        <option value={2}>Quadratic</option>
                        <option value={3}>Cubic</option>
                      </select>
                    </div>
                  )}
                </div>
                {trendline === "ols" && polyOrder === 1 && chartType !== "matrix-plot" && (
                  <label className="gb-check-label">
                    <input type="checkbox" checked={showCi} onChange={(e) => setShowCi(e.target.checked)} />
                    95% CI Band
                  </label>
                )}
                {chartType === "scatter" && (
                  <div className="gb-data-view-grid">
                    <label className="gb-check-label">
                      <input type="checkbox" checked={connectScatterLine} onChange={(e) => setConnectScatterLine(e.target.checked)} />
                      Connect Line
                    </label>
                    <label className="gb-check-label">
                      <input type="checkbox" checked={projectScatterLines} onChange={(e) => setProjectScatterLines(e.target.checked)} />
                      Project Lines
                    </label>
                  </div>
                )}
              </>
            )}

            {chartType === "histogram" && (
              <>
                <div className="gb-row-2">
                  <div className="form-group">
                    <label>Bins</label>
                    <input type="number" min={3} max={60} className="form-control" value={bins} onChange={(e) => setBins(Math.max(3, Math.min(60, Number(e.target.value) || 12)))} />
                  </div>
                  <div className="form-group">
                    <label>Density Curve</label>
                    <select className="form-control" value={fitDist} onChange={(e) => setFitDist(e.target.value as any)}>
                      <option value="normal">Normal</option>
                      <option value="lognormal">Lognormal</option>
                      <option value="weibull">Weibull</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                </div>
                <div className="gb-row-2">
                  <div className="form-group">
                    <label>Interval Type</label>
                    <select className="form-control" value={binMode} onChange={(e) => setBinMode(e.target.value as any)}>
                      <option value="midpoint">Midpoint</option>
                      <option value="cutpoint">Cutpoint</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Y Scale</label>
                    <select className="form-control" value={histScale} onChange={(e) => setHistScale(e.target.value as any)}>
                      <option value="frequency">Frequency</option>
                      <option value="percent">Percent (%)</option>
                      <option value="density">Density</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {(chartType === "binned-scatter" || chartType === "dotplot") && (
              <div className="form-group">
                <label>Bin Count</label>
                <input type="number" min={6} max={36} className="form-control" value={bins} onChange={(e) => setBins(Math.max(6, Math.min(36, Number(e.target.value) || 16)))} />
              </div>
            )}

            {chartType === "probability-plot" && (
              <div className="form-group">
                <label>Distribution</label>
                <select className="form-control" value={probPlotDist} onChange={(e) => setProbPlotDist(e.target.value as any)}>
                  <option value="normal">Normal</option>
                  <option value="weibull">Weibull</option>
                  <option value="weibull_3p">3-Parameter Weibull (Threshold)</option>
                  <option value="lognormal">Lognormal</option>
                  <option value="lognormal_3p">3-Parameter Lognormal (Threshold)</option>
                  <option value="exponential">Exponential</option>
                  <option value="exponential_2p">2-Parameter Exponential (Threshold)</option>
                  <option value="gamma">Gamma</option>
                  <option value="gamma_3p">3-Parameter Gamma (Threshold)</option>
                  <option value="logistic">Logistic</option>
                  <option value="loglogistic">Loglogistic</option>
                  <option value="loglogistic_3p">3-Parameter Loglogistic (Threshold)</option>
                  <option value="smallest_extreme_value">Smallest Extreme Value (SEV)</option>
                  <option value="largest_extreme_value">Largest Extreme Value (LEV)</option>
                </select>
              </div>
            )}

            {chartType === "ecdf" && (
              <label className="gb-check-label">
                <input type="checkbox" checked={showDensity} onChange={(e) => setShowDensity(e.target.checked)} />
                Overlay Theoretical Normal CDF
              </label>
            )}

            {(chartType === "individual-value" || chartType === "interval" || chartType === "boxplot") && (
              <div className="form-group">
                <label>Data View Display</label>
                <div className="gb-data-view-grid">
                  {chartType === "boxplot" && (
                    <>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={bxIqrBox} onChange={(e) => setBxIqrBox(e.target.checked)} />
                        IQR Box
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={bxOutliers} onChange={(e) => setBxOutliers(e.target.checked)} />
                        Outlier Symbols
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={bxRangeBox} onChange={(e) => setBxRangeBox(e.target.checked)} />
                        Range Box
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={bxMeanSym} onChange={(e) => setBxMeanSym(e.target.checked)} />
                        Mean Symbol
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={ivMedianSym} onChange={(e) => setIvMedianSym(e.target.checked)} />
                        Median Symbol
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={bxConnectMedians} onChange={(e) => setBxConnectMedians(e.target.checked)} />
                        Median Connect
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={ivPoints} onChange={(e) => setIvPoints(e.target.checked)} />
                        Individual Symbols
                      </label>
                      <label className="gb-check-label">
                        <input type="checkbox" checked={transposeAxes} onChange={(e) => setTransposeAxes(e.target.checked)} />
                        Transpose X &amp; Y
                      </label>
                    </>
                  )}
                  {chartType === "individual-value" && (
                    <label className="gb-check-label">
                      <input type="checkbox" checked={ivPoints} onChange={(e) => setIvPoints(e.target.checked)} />
                      Individual Symbols
                    </label>
                  )}
                  {chartType === "individual-value" && (
                    <label className="gb-check-label">
                      <input type="checkbox" checked={ivCenterBar} onChange={(e) => setIvCenterBar(e.target.checked)} />
                      Center Bar
                    </label>
                  )}
                  {chartType === "individual-value" && (
                    <label className="gb-check-label">
                      <input type="checkbox" checked={ivMeanSym} onChange={(e) => setIvMeanSym(e.target.checked)} />
                      Mean Symbol
                    </label>
                  )}
                  {chartType === "individual-value" && (
                    <label className="gb-check-label">
                      <input type="checkbox" checked={ivMedianSym} onChange={(e) => setIvMedianSym(e.target.checked)} />
                      Median Symbol
                    </label>
                  )}
                  <label className="gb-check-label">
                    <input type="checkbox" checked={ivConnectMeans} onChange={(e) => setIvConnectMeans(e.target.checked)} />
                    Mean Connect Line
                  </label>
                  {chartType === "individual-value" && (
                    <label className="gb-check-label">
                      <input type="checkbox" checked={ivShowCi} onChange={(e) => setIvShowCi(e.target.checked)} />
                      95% CI Bars
                    </label>
                  )}
                </div>
                {chartType === "individual-value" && ivCenterBar && (
                  <div className="form-group" style={{ marginTop: 4 }}>
                    <label>Center Statistic</label>
                    <select className="form-control" value={ivStat} onChange={(e) => setIvStat(e.target.value as any)}>
                      <option value="mean">Mean</option>
                      <option value="median">Median</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {(chartType === "boxplot" || chartType === "scatter" || chartType === "individual-value") && (
              <div className="form-group">
                <label>Scale Reference Lines (Y values, comma-separated)</label>
                <input
                  type="text"
                  className="form-control"
                  value={refLinesYText}
                  onChange={(e) => setRefLinesYText(e.target.value)}
                  placeholder="e.g. 10, 25"
                />
              </div>
            )}

            {(chartType === "bar" || chartType === "line-summary") && (
              <div className="gb-row-2">
                {chartType === "bar" && (
                  <div className="form-group">
                    <label>Bar Layout</label>
                    <select className="form-control" value={barMode} onChange={(e) => setBarMode(e.target.value as any)}>
                      <option value="clustered">Clustered</option>
                      <option value="stacked">Stacked</option>
                      <option value="stacked100">100% Stacked</option>
                      <option value="simple">Simple</option>
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label>Summary Function</label>
                  <select className="form-control" value={summaryFn} onChange={(e) => setSummaryFn(e.target.value as any)}>
                    <option value="mean">Mean</option>
                    <option value="median">Median</option>
                    <option value="sum">Sum</option>
                    <option value="count">Count</option>
                  </select>
                </div>
              </div>
            )}

            {chartType === "heatmap" && (
              <div className="form-group">
                <label>Color Gradient</label>
                <select className="form-control" value={heatmapGradient} onChange={(e) => setHeatmapGradient(e.target.value as any)}>
                  <option value="viridis">Viridis</option>
                  <option value="coolwarm">Coolwarm</option>
                  <option value="accent">Theme Accent</option>
                </select>
              </div>
            )}

            {chartType === "pie" && (
              <div className="gb-row-2">
                <label className="gb-check-label">
                  <input type="checkbox" checked={pieDonut} onChange={(e) => setPieDonut(e.target.checked)} />
                  Donut Style
                </label>
                <label className="gb-check-label">
                  <input type="checkbox" checked={pieGroupSmall} onChange={(e) => setPieGroupSmall(e.target.checked)} />
                  Group &lt;2% Other
                </label>
              </div>
            )}

            {chartType === "area-graph" && (
              <label className="gb-check-label">
                <input type="checkbox" checked={areaStacked} onChange={(e) => setAreaStacked(e.target.checked)} />
                Stacked Cumulative Areas
              </label>
            )}

            {chartType === "parallel-coords" && (
              <label className="gb-check-label">
                <input type="checkbox" checked={parallelNormalize} onChange={(e) => setParallelNormalize(e.target.checked)} />
                Normalize Axes [0–1]
              </label>
            )}

            {chartType === "correlogram" && (
              <label className="gb-check-label">
                <input type="checkbox" checked={clusterCorrelogram} onChange={(e) => setClusterCorrelogram(e.target.checked)} />
                Hierarchical Variable Ordering
              </label>
            )}
          </div>

          <div className="gb-preview">
            <div className="gb-preview-header">
              <span>Live Interactive Preview</span>
              <span className="muted-sub">Use the chart gear icon to customize labels, bounds &amp; palette</span>
            </div>
            {apiError && <div className="error-banner">{apiError}</div>}
            {!needsNoWorksheet && populatedCols.length === 0 ? (
              <div className="empty-state">Load or paste data into the worksheet first.</div>
            ) : (
              <GraphBuilderChart spec={spec} />
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!needsNoWorksheet && populatedCols.length === 0}
            onClick={() => {
              onAddOutput(spec.title, spec);
              if (!isPopoutWindow) onClose();
            }}
          >
            Add to Session Output
          </button>
        </div>
      </div>
    </div>
  );
};
