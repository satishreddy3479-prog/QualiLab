import React, { useEffect, useMemo, useState } from "react";
import {
  AnalysisToolId,
  Worksheet,
  WorksheetColumn,
  formatColumnBadge,
  formatColumnDisplay,
} from "../types/minitab";
import { postStat } from "../utils/api";
import {
  SubDialogButtonDef,
  cloneDefaults,
  getToolSubDialogDef,
  isSubDialogCustomized,
} from "../utils/toolSubdialogs";
import { StoredColumnEntry, extractStorageColumns } from "../utils/worksheetStorage";
import { SubDialogModal } from "./SubDialogModal";
import { useDraggableDialog, useEscapeToClose } from "../utils/useDraggableDialog";
import {
  EXPANDED_NO_PRIMARY_COL,
  EXPANDED_TOOL_TITLES,
  ExpandedToolFields,
  isExpandedTool,
  runExpandedTool,
} from "./ExpandedToolPanels";

interface DialogProps {
  toolId: AnalysisToolId;
  worksheet: Worksheet;
  onClose: () => void;
  onResult: (title: string, toolId: AnalysisToolId, payload: Record<string, unknown>) => void;
  onStoreColumns?: (entries: StoredColumnEntry[]) => void;
  isPopoutWindow?: boolean;
  onPopoutWindow?: () => void;
}

const TOOL_TITLES: Record<AnalysisToolId, string> = {
  ...EXPANDED_TOOL_TITLES,
  descriptive: "Display Descriptive Statistics",
  "graphical-summary": "Graphical Summary",
  "one-sample-t": "1-Sample t",
  "two-sample-t": "2-Sample t",
  "paired-t": "Paired t",
  "one-proportion": "1-Proportion (Summarized)",
  "two-proportion": "2-Proportions (Summarized)",
  "one-way-anova": "One-Way ANOVA",
  regression: "Regression — Fit Regression Model",
  "mann-whitney": "Mann-Whitney Test",
  "kruskal-wallis": "Kruskal-Wallis Test",
  wilcoxon: "1-Sample Wilcoxon",
  "chi-square": "Chi-Square Test for Association",
  "imr-chart": "Individuals-Moving Range (I-MR) Chart",
  "xbar-r-chart": "Xbar-R Chart",
  "xbar-s-chart": "Xbar-S Chart",
  "p-chart": "P Chart",
  "np-chart": "NP Chart",
  "c-chart": "C Chart",
  "u-chart": "U Chart",
  "ewma-chart": "EWMA Chart",
  "cusum-chart": "CUSUM Chart",
  "identify-dist": "Individual Distribution Identification",
  "capability-normal": "Process Capability Analysis (Normal)",
  "capability-nonnormal": "Process Capability Analysis (Nonnormal / Box-Cox)",
  "capability-sixpack": "Process Capability Sixpack (Normal)",
  "gage-rr": "Gage R&R Study (Crossed — ANOVA)",
  "doe-analyze": "Analyze Factorial / Response Surface Design",
  "probability-plot": "Normal Probability Plot",
  "pareto-chart": "Pareto Chart",
  histogram: "Histogram (with Normal Fit)",
  boxplot: "Boxplot",
} as Record<AnalysisToolId, string>;

function trimTrailingEmpty(values: string[]): string[] {
  let end = values.length;
  while (end > 0 && values[end - 1].trim() === "") {
    end -= 1;
  }
  return values.slice(0, end);
}

export const AnalysisDialog: React.FC<DialogProps> = ({
  toolId,
  worksheet,
  onClose,
  onResult,
  onStoreColumns,
  isPopoutWindow = false,
  onPopoutWindow,
}) => {
  const { dragStyle, onHeaderMouseDown } = useDraggableDialog(isPopoutWindow);
  const populatedCols = useMemo(
    () => worksheet.columns.filter((c) => trimTrailingEmpty(c.values).length > 0),
    [worksheet]
  );

  const [focusedField, setFocusedField] = useState<string>("primary");
  const [selectedListCol, setSelectedListCol] = useState<string>(populatedCols[0]?.id ?? "");

  // Slot states
  const [primaryCol, setPrimaryCol] = useState<string>("");
  const [secondaryCol, setSecondaryCol] = useState<string>("");
  const [thirdCol, setThirdCol] = useState<string>("");
  const [multiCols, setMultiCols] = useState<string[]>([]);
  const [multiCols2, setMultiCols2] = useState<string[]>([]);

  // Numeric/option inputs
  const [confidence, setConfidence] = useState<string>("95");
  const [hypMean, setHypMean] = useState<string>("0");
  const [alternative, setAlternative] = useState<"two-sided" | "less" | "greater">("two-sided");
  const [assumeEqualVar, setAssumeEqualVar] = useState<boolean>(false);
  const [subgroupSize, setSubgroupSize] = useState<string>("");
  const [lsl, setLsl] = useState<string>("");
  const [usl, setUsl] = useState<string>("");
  const [target, setTarget] = useState<string>("");
  const [tolerance, setTolerance] = useState<string>("");
  const [alphaRemove, setAlphaRemove] = useState<string>("0.05");

  // Extra params for proportions, attribute/TW charts, nonnormal cap, DOE analyze
  const [events1, setEvents1] = useState<string>("");
  const [trials1, setTrials1] = useState<string>("");
  const [events2, setEvents2] = useState<string>("");
  const [trials2, setTrials2] = useState<string>("");
  const [hypProp, setHypProp] = useState<string>("0.5");
  const [attrSampleSize, setAttrSampleSize] = useState<string>("");
  const [ewmaWeight, setEwmaWeight] = useState<string>("0.2");
  const [cusumK, setCusumK] = useState<string>("0.5");
  const [cusumH, setCusumH] = useState<string>("5.0");
  const [nonnormalDist, setNonnormalDist] = useState<string>("weibull");
  const [doeInteractions, setDoeInteractions] = useState<boolean>(true);
  const [doeSquares, setDoeSquares] = useState<boolean>(false);
  const [doeOptGoal, setDoeOptGoal] = useState<"none" | "maximize" | "minimize" | "target">("maximize");
  const [doeOptTarget, setDoeOptTarget] = useState<string>("");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [subState, setSubState] = useState<Record<string, any>>(() => cloneDefaults(toolId));
  const [activeSubBtn, setActiveSubBtn] = useState<SubDialogButtonDef | null>(null);
  useEscapeToClose(() => {
    if (activeSubBtn) setActiveSubBtn(null);
    else onClose();
  }, !isPopoutWindow);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const setExtraVal = (key: string, val: string) =>
    setExtra((prev) => ({ ...prev, [key]: val }));

  const subDef = useMemo(() => getToolSubDialogDef(toolId), [toolId]);

  const effectiveSubState = useMemo(() => {
    const merged: Record<string, any> = { ...subState };
    if ("confidence" in merged && !isExpandedTool(toolId)) merged.confidence = confidence;
    if ("alternative" in merged && !isExpandedTool(toolId)) merged.alternative = alternative;
    if (toolId === "two-sample-t") merged.assumeEqualVar = assumeEqualVar;
    if (toolId === "doe-analyze") {
      merged.doeInteractions = doeInteractions;
      merged.doeSquares = doeSquares;
      merged.doeOptGoal = doeOptGoal;
      merged.doeOptTarget = doeOptTarget;
    }
    if (toolId === "gage-rr") merged.alphaRemove = alphaRemove;
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== undefined) merged[k] = v;
    });
    return merged;
  }, [subState, toolId, confidence, alternative, assumeEqualVar, doeInteractions, doeSquares, doeOptGoal, doeOptTarget, alphaRemove, extra]);

  const applySubState = (next: Record<string, any>) => {
    setSubState(next);
    if (typeof next.confidence === "string") setConfidence(next.confidence);
    if (next.alternative === "two-sided" || next.alternative === "less" || next.alternative === "greater") {
      setAlternative(next.alternative);
    }
    if (toolId === "two-sample-t" && typeof next.assumeEqualVar === "boolean") {
      setAssumeEqualVar(next.assumeEqualVar);
    }
    if (toolId === "doe-analyze") {
      if (typeof next.doeInteractions === "boolean") setDoeInteractions(next.doeInteractions);
      if (typeof next.doeSquares === "boolean") setDoeSquares(next.doeSquares);
      if (next.doeOptGoal) setDoeOptGoal(next.doeOptGoal);
      if (typeof next.doeOptTarget === "string") setDoeOptTarget(next.doeOptTarget);
    }
    if (toolId === "gage-rr" && typeof next.alphaRemove === "string") {
      setAlphaRemove(next.alphaRemove);
    }
    // Sync expanded panel string keys seamlessly
    const syncKeys = [
      "confidence", "alternative", "alpha", "corrMethod", "missingMode", "rateMethod", "grubbsAlt",
      "degree", "binLink", "eventLevel", "ordLink",
      "refLevel", "errVarRatio", "standardize", "plsComponents", "glmInter", "twoWayInter",
      "rareKind", "laneyKind", "subgroupSize", "popPercent", "tolSide",
      "lotSize", "sampleSize", "acceptC",
      "aqlPct", "rqlPct", "kPercent", "referenceValue", "tolerance", "taguchiGoal", "cutoff", "trendModel",
      "horizon", "maWindow", "maCentered", "tsWeight", "tsTrendWeight",
      "wintersType", "decompModel", "maxLag", "adfReg", "arimaConst",
      "t2Alpha", "nFactors", "faMethod", "faRot", "daMethod", "vcDist",
      "vcLink", "nClusters", "coxTies", "lifeDist", "altRel", "mixModel",
      "mixGoal", "mixTarget", "studyVarMult", "tsSeasWeight", "gofRaw", "expectedProps",
      "equivEqualVar", "lowerBound", "upperBound", "estParam", "pwrTest",
    ];
    setExtra((prev) => {
      const updated = { ...prev };
      syncKeys.forEach((k) => {
        if (k in next && next[k] !== undefined && next[k] !== null) {
          updated[k] = String(next[k]);
        }
      });
      return updated;
    });
  };

  useEffect(() => {
    setError(null);
    setExtra({});
    setMultiCols([]);
    setMultiCols2([]);
    setFocusedField(toolId === "descriptive" ? "multi" : "primary");
    setSubState(cloneDefaults(toolId));
    setActiveSubBtn(null);
  }, [toolId]);

  const colById = (id: string): WorksheetColumn | undefined =>
    worksheet.columns.find((c) => c.id === id);

  const colLabel = (id: string): string => {
    const c = colById(id);
    if (!c) return id;
    return c.name.trim() || formatColumnBadge(c);
  };

  const parseRowSpec = (spec: string, maxLen: number): Set<number> => {
    const indices = new Set<number>();
    for (const part of spec.split(/[,\s]+/)) {
      const p = part.trim();
      if (!p) continue;
      const rangeMatch = p.match(/^(\d+)\s*[-:]\s*(\d+)$/);
      if (rangeMatch) {
        const start = Math.max(1, Number(rangeMatch[1]));
        const end = Math.min(maxLen, Number(rangeMatch[2]));
        for (let r = start; r <= end; r++) indices.add(r - 1);
      } else if (/^\d+$/.test(p)) {
        const r = Number(p);
        if (r >= 1 && r <= maxLen) indices.add(r - 1);
      }
    }
    return indices;
  };

  const getSlice = (id: string, targetLen?: number): string[] => {
    const c = colById(id);
    if (!c) return [];
    let rawValues = c.values;
    const rowMode = effectiveSubState.dataRowMode;
    const rowRange = String(effectiveSubState.dataRowRange ?? "").trim();
    if ((rowMode === "include" || rowMode === "range" || rowMode === "exclude" || rowMode === "exclude-range") && rowRange) {
      const selected = parseRowSpec(rowRange, rawValues.length);
      if (selected.size > 0) {
        const isExclude = rowMode === "exclude" || rowMode === "exclude-range";
        rawValues = rawValues.filter((_, idx) => (isExclude ? !selected.has(idx) : selected.has(idx)));
      }
    }
    const trimmed = trimTrailingEmpty(rawValues);
    if (targetLen == null) return trimmed;
    const out = rawValues.slice(0, targetLen);
    while (out.length < targetLen) out.push("");
    return out;
  };

  const assignColumn = (colId: string) => {
    if (!colId) return;
    if (focusedField === "multi") {
      setMultiCols((prev) => (prev.includes(colId) ? prev : [...prev, colId]));
    } else if (focusedField === "multi2") {
      setMultiCols2((prev) => (prev.includes(colId) ? prev : [...prev, colId]));
    } else if (focusedField === "secondary") {
      setSecondaryCol(colId);
    } else if (focusedField === "third") {
      setThirdCol(colId);
    } else {
      setPrimaryCol(colId);
    }
  };

  const expandedCtx = {
    toolId,
    primaryCol,
    secondaryCol,
    thirdCol,
    multiCols,
    multiCols2,
    focusedField,
    setFocusedField,
    setPrimaryCol,
    setSecondaryCol,
    setThirdCol,
    setMultiCols,
    setMultiCols2,
    colLabel,
    getSlice,
    extra,
    subState: effectiveSubState,
    setExtraVal,
  };

  const parseOmitPoints = (raw: string | undefined): number[] | null => {
    if (!raw || !raw.trim()) return null;
    const nums = raw
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1);
    return nums.length > 0 ? nums : null;
  };

  const optNum = (v: unknown): number | null => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const handleRun = async () => {
    setError(null);
    setLoading(true);
    try {
      const confFrac = Number(confidence) / 100.0;
      const ss = effectiveSubState;
      const emitResult = (title: string, rToolId: AnalysisToolId, payload: Record<string, unknown>) => {
        const selectedStorage: string[] = Array.isArray(ss.storage) ? ss.storage : [];
        if (selectedStorage.length > 0 && onStoreColumns) {
          const entries = extractStorageColumns(rToolId, payload, selectedStorage, worksheet);
          if (entries.length > 0) {
            onStoreColumns(entries);
          }
        }
        onResult(title, rToolId, { ...payload, _uiOptions: ss });
      };

      const twoSampleMode = extra.twoSampleMode ?? "separate-cols";
      const anovaMode = extra.anovaMode ?? "stacked";
      const kwMode = extra.kwMode ?? "stacked";
      const mwMode = extra.mwMode ?? "separate-cols";
      const chiMode = extra.chiMode ?? "raw";
      const oneSampleMode = extra.oneSampleMode ?? "column";
      const propMode = extra.propMode ?? "summarized";
      const subgroupMode = extra.subgroupMode ?? "one-col";

      const noColNeeded =
        (toolId === "one-proportion" && propMode === "summarized") ||
        (toolId === "two-proportion" && propMode === "summarized") ||
        (toolId === "one-sample-t" && oneSampleMode === "summarized") ||
        (toolId === "two-sample-t" && twoSampleMode === "summarized") ||
        (toolId === "descriptive" && multiCols.length > 0) ||
        (toolId === "one-way-anova" && anovaMode === "separate") ||
        (toolId === "kruskal-wallis" && kwMode === "separate") ||
        (toolId === "equal-variances" && extra.evMode === "separate") ||
        (toolId === "chi-square" && chiMode === "table") ||
        ((toolId === "xbar-r-chart" ||
          toolId === "xbar-s-chart" ||
          toolId === "capability-normal" ||
          toolId === "capability-sixpack") &&
          subgroupMode === "across-rows") ||
        EXPANDED_NO_PRIMARY_COL.has(toolId);
      if (!noColNeeded && !primaryCol) {
        throw new Error("Please select the primary column from the left list.");
      }

      if (isExpandedTool(toolId)) {
        await runExpandedTool(expandedCtx, emitResult);
        onClose();
        return;
      }

      if (toolId === "descriptive") {
        const descColIds = multiCols.length > 0 ? multiCols : primaryCol ? [primaryCol] : [];
        if (descColIds.length === 0) throw new Error("Select at least 1 variable column.");
        const firstVals = getSlice(descColIds[0]);
        const groups = secondaryCol ? getSlice(secondaryCol, firstVals.length) : null;
        const data = await postStat<Record<string, unknown>>("/api/stat/descriptive", {
          variable_name: colLabel(descColIds[0]),
          values: firstVals,
          columns: descColIds.map((id) => getSlice(id)),
          labels: descColIds.map(colLabel),
          group_name: secondaryCol ? colLabel(secondaryCol) : null,
          groups,
          include_plots: Boolean(ss.graphHistogram || ss.graphHistNormal || ss.graphIndividual || ss.graphBoxplot),
        });
        emitResult(`Descriptive Statistics: ${descColIds.map(colLabel).join(", ")}`, toolId, data);
      } else if (
        toolId === "graphical-summary" ||
        toolId === "histogram" ||
        toolId === "boxplot"
      ) {
        const vals = getSlice(primaryCol);
        const gsGroups = toolId === "graphical-summary" && secondaryCol ? getSlice(secondaryCol, vals.length) : null;
        const data = await postStat<Record<string, unknown>>("/api/stat/graphical-summary", {
          variable_name: colLabel(primaryCol),
          values: vals,
          confidence: confFrac,
          group_values: gsGroups,
          group_name: toolId === "graphical-summary" && secondaryCol ? colLabel(secondaryCol) : null,
        });
        emitResult(`Process Capability Report for ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "probability-plot") {
        const data = await postStat<Record<string, unknown>>("/api/graph/probability-plot", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
          confidence: confFrac,
          normality_test: ss.normalityTest ?? "ad",
        });
        emitResult(`Normal Probability Plot: ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "pareto-chart") {
        const defects = getSlice(primaryCol);
        const counts = secondaryCol ? getSlice(secondaryCol, defects.length) : null;
        const byVals = thirdCol ? getSlice(thirdCol, defects.length) : null;
        const byLayout = (extra.paretoLayout || ss.paretoByLayout || "combined_same_order") as
          | "combined_same_order"
          | "separate_same_order"
          | "separate_independent_order";
        const data = await postStat<Record<string, unknown>>("/api/graph/pareto", {
          variable_name: colLabel(primaryCol),
          defects,
          counts,
          by_values: byVals,
          by_name: thirdCol ? colLabel(thirdCol) : null,
          by_layout: byLayout,
          combine_after_pct: optNum(ss.combineAfterPct),
        });
        emitResult(
          `Pareto Chart of ${colLabel(primaryCol)}${thirdCol ? ` by ${colLabel(thirdCol)}` : ""}`,
          toolId,
          data
        );
      } else if (toolId === "one-sample-t") {
        if (oneSampleMode === "summarized") {
          const sn = Number(extra.sumN1);
          const sm = Number(extra.sumMean1);
          const sd = Number(extra.sumSd1);
          if (!Number.isInteger(sn) || sn < 2 || !Number.isFinite(sm) || !Number.isFinite(sd) || sd <= 0) {
            throw new Error("Enter valid summarized N (>= 2), Sample Mean, and StDev (> 0).");
          }
          const data = await postStat<Record<string, unknown>>("/api/stat/one-sample-t", {
            variable_name: extra.sumName1?.trim() || "Summary Sample",
            summarized: true,
            summary_n: sn,
            summary_mean: sm,
            summary_stdev: sd,
            hypothesized_mean: Number(hypMean),
            alternative,
            confidence: confFrac,
          });
          emitResult(`1-Sample t: ${extra.sumName1?.trim() || "Summarized Data"}`, toolId, data);
        } else {
          const data = await postStat<Record<string, unknown>>("/api/stat/one-sample-t", {
            variable_name: colLabel(primaryCol),
            values: getSlice(primaryCol),
            hypothesized_mean: Number(hypMean),
            alternative,
            confidence: confFrac,
            include_plots: Boolean(ss.graphHistogram || ss.graphIndividual || ss.graphBoxplot),
          });
          emitResult(`1-Sample t: ${colLabel(primaryCol)}`, toolId, data);
        }
      } else if (toolId === "two-sample-t") {
        if (twoSampleMode === "summarized") {
          const n1 = Number(extra.sumN1), m1 = Number(extra.sumMean1), s1 = Number(extra.sumSd1);
          const n2 = Number(extra.sumN2), m2 = Number(extra.sumMean2), s2 = Number(extra.sumSd2);
          if (!Number.isInteger(n1) || n1 < 2 || !Number.isInteger(n2) || n2 < 2 || !Number.isFinite(m1) || !Number.isFinite(m2) || !Number.isFinite(s1) || !Number.isFinite(s2)) {
            throw new Error("Enter valid summarized N (>= 2), Mean, and StDev for both samples.");
          }
          const data = await postStat<Record<string, unknown>>("/api/stat/two-sample-t", {
            label1: extra.sumName1?.trim() || "Sample 1",
            label2: extra.sumName2?.trim() || "Sample 2",
            summarized: true,
            summary_n1: n1,
            summary_mean1: m1,
            summary_stdev1: s1,
            summary_n2: n2,
            summary_mean2: m2,
            summary_stdev2: s2,
            hypothesized_diff: Number(hypMean),
            assume_equal_var: assumeEqualVar,
            alternative,
            confidence: confFrac,
          });
          emitResult(`2-Sample t: ${extra.sumName1?.trim() || "Sample 1"} vs ${extra.sumName2?.trim() || "Sample 2"}`, toolId, data);
        } else {
          if (!secondaryCol) throw new Error(twoSampleMode === "stacked" ? "Select Subscripts / Sample ID column." : "Select Sample 2 column.");
          const data = await postStat<Record<string, unknown>>("/api/stat/two-sample-t", {
            label1: colLabel(primaryCol),
            label2: colLabel(secondaryCol),
            sample1: getSlice(primaryCol),
            sample2: getSlice(secondaryCol),
            hypothesized_diff: Number(hypMean),
            assume_equal_var: assumeEqualVar,
            alternative,
            confidence: confFrac,
            stacked: twoSampleMode === "stacked",
            include_plots: Boolean(ss.graphIndividual || ss.graphBoxplot),
          });
          emitResult(`2-Sample t: ${colLabel(primaryCol)}, ${colLabel(secondaryCol)}`, toolId, data);
        }
      } else if (toolId === "paired-t") {
        if (!secondaryCol) throw new Error("Select Second sample column.");
        const s1 = getSlice(primaryCol);
        const s2 = getSlice(secondaryCol, s1.length);
        const data = await postStat<Record<string, unknown>>("/api/stat/paired-t", {
          label1: colLabel(primaryCol),
          label2: colLabel(secondaryCol),
          sample1: s1,
          sample2: s2,
          hypothesized_diff: Number(hypMean),
          alternative,
          confidence: confFrac,
          include_plots: Boolean(ss.graphHistogram || ss.graphIndividual || ss.graphBoxplot),
        });
        emitResult(`Paired t: ${colLabel(primaryCol)} - ${colLabel(secondaryCol)}`, toolId, data);
      } else if (toolId === "one-way-anova") {
        if (anovaMode === "separate") {
          if (multiCols.length < 2) throw new Error("Select 2 or more separate sample columns.");
          const data = await postStat<Record<string, unknown>>("/api/stat/one-way-anova", {
            response_name: "Response",
            factor_name: "Factor",
            sample_columns: multiCols.map((id) => getSlice(id)),
            sample_names: multiCols.map(colLabel),
            confidence: confFrac,
            assume_equal_var: ss.assumeEqualVar !== false,
            comparisons: Array.isArray(ss.comparisons) && ss.comparisons.length > 0 ? ss.comparisons : ["tukey"],
            control_level: ss.controlLevel?.trim() ? ss.controlLevel.trim() : null,
            ci_type: ss.ciType ?? "two-sided",
            include_plots: Boolean(ss.graphBoxplot || ss.graphIndividual),
          });
          emitResult(`One-Way ANOVA: ${multiCols.map(colLabel).join(", ")}`, toolId, data);
        } else {
          if (!secondaryCol) throw new Error("Select Factor column.");
          const resp = getSlice(primaryCol);
          const fact = getSlice(secondaryCol, resp.length);
          const data = await postStat<Record<string, unknown>>("/api/stat/one-way-anova", {
            response_name: colLabel(primaryCol),
            factor_name: colLabel(secondaryCol),
            response: resp,
            factor: fact,
            confidence: confFrac,
            assume_equal_var: ss.assumeEqualVar !== false,
            comparisons: Array.isArray(ss.comparisons) && ss.comparisons.length > 0 ? ss.comparisons : ["tukey"],
            control_level: ss.controlLevel?.trim() ? ss.controlLevel.trim() : null,
            ci_type: ss.ciType ?? "two-sided",
            include_plots: Boolean(ss.graphBoxplot || ss.graphIndividual),
          });
          emitResult(`One-Way ANOVA: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
        }
      } else if (toolId === "regression") {
        if (multiCols.length + multiCols2.length === 0) {
          throw new Error("Select at least one Continuous or Categorical Predictor.");
        }
        const resp = getSlice(primaryCol);
        const preds = multiCols.map((id) => getSlice(id, resp.length));
        const catPreds = multiCols2.map((id) => getSlice(id, resp.length));
        const wCol = ss.weightsCol ? getSlice(ss.weightsCol, resp.length) : null;
        const refLevels: Record<string, string> = {};
        if (ss.referenceLevels && typeof ss.referenceLevels === "object") {
          for (const [fn, lv] of Object.entries(ss.referenceLevels as Record<string, string>)) {
            if (typeof lv === "string" && lv.trim()) refLevels[fn] = lv.trim();
          }
        }
        const regReq = {
          response_name: colLabel(primaryCol),
          predictor_names: multiCols.map(colLabel),
          response: resp,
          predictors: preds,
          categorical_names: multiCols2.map(colLabel),
          categorical_predictors: catPreds,
          ...(Object.keys(refLevels).length > 0 ? { reference_levels: refLevels } : {}),
          include_interactions: Boolean(ss.includeInteractions),
          include_squares: Boolean(ss.includeSquares),
          enforce_hierarchy: ss.enforceHierarchy !== false,
          stepwise_method: ss.stepwiseMethod ?? "none",
          alpha_enter: Number(ss.alphaEnter ?? "0.15") || 0.15,
          alpha_remove: Number(ss.alphaRemove ?? "0.15") || 0.15,
          stepwise_criterion: ss.stepwiseCriterion ?? "pvalue",
          weights: wCol,
          confidence: confFrac,
          fit_intercept: ss.fitIntercept !== false,
          boxcox_mode: ss.boxcoxMode ?? "none",
          boxcox_lambda: optNum(ss.boxcoxLambda),
        };
        const data = await postStat<Record<string, unknown>>("/api/stat/regression", regReq);
        data._modelSpec = {
          fitted_spec: data.fitted_spec,
          response_name: colLabel(primaryCol),
          confidence: confFrac,
          ...(Object.keys(refLevels).length > 0 ? { reference_levels: refLevels } : {}),
        };
        emitResult(`Regression: ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "imr-chart") {
        const vals = getSlice(primaryCol);
        const stCol = ss.stageCol ? getSlice(ss.stageCol, vals.length) : null;
        const data = await postStat<Record<string, unknown>>("/api/spc/imr", {
          variable_name: colLabel(primaryCol),
          values: vals,
          mr_length: Math.max(2, Number(ss.mrLength ?? "2") || 2),
          enabled_tests: Array.isArray(ss.enabledTests) ? ss.enabledTests : [1, 2, 3, 4, 5, 6, 7, 8],
          estimate_method: ss.estimateMethod ?? "avg_mr",
          use_unbiasing: ss.useUnbiasing !== false,
          historical_mean: optNum(ss.historicalMean),
          historical_sigma: optNum(ss.historicalSigma),
          omit_points: parseOmitPoints(ss.omitPoints),
          nelson_k: ss.nelsonK ?? null,
          stage_col: stCol,
          transform: ss.transform === "boxcox" ? "boxcox" : "none",
          boxcox_mode: ss.boxcoxMode ?? "optimal",
          boxcox_lambda: optNum(ss.boxcoxLambda),
        });
        emitResult(`I-MR Chart of ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "xbar-r-chart" || toolId === "xbar-s-chart") {
        const useAcrossRows = subgroupMode === "across-rows";
        if (useAcrossRows && multiCols.length < 2) {
          throw new Error("Select 2 or more subgroup columns across rows.");
        }
        const vals = useAcrossRows ? [] : getSlice(primaryCol);
        const sgCol = !useAcrossRows && secondaryCol ? getSlice(secondaryCol, vals.length) : null;
        const stCol = ss.stageCol ? getSlice(ss.stageCol, useAcrossRows ? getSlice(multiCols[0]).length : vals.length) : null;
        if (!useAcrossRows && !sgCol && (!subgroupSize.trim() || Number(subgroupSize) < 2)) {
          throw new Error("Enter a subgroup size >= 2 or select a Subgroup ID column.");
        }
        const chartLabel = useAcrossRows ? multiCols.map(colLabel).join(", ") : colLabel(primaryCol);
        const data = await postStat<Record<string, unknown>>("/api/spc/subgroup", {
          variable_name: chartLabel,
          values: vals,
          subgroup_rows: useAcrossRows ? multiCols.map((id) => getSlice(id)) : null,
          chart_kind: toolId === "xbar-r-chart" ? "Xbar-R" : "Xbar-S",
          subgroup_size: useAcrossRows || sgCol ? null : Number(subgroupSize),
          subgroup_col: sgCol,
          enabled_tests: Array.isArray(ss.enabledTests) ? ss.enabledTests : [1, 2, 3, 4, 5, 6, 7, 8],
          estimate_method: ss.estimateMethod ?? "default",
          use_unbiasing: ss.useUnbiasing !== false,
          historical_mean: optNum(ss.historicalMean),
          historical_sigma: optNum(ss.historicalSigma),
          omit_points: parseOmitPoints(ss.omitPoints),
          nelson_k: ss.nelsonK ?? null,
          stage_col: stCol,
          transform: ss.transform === "boxcox" ? "boxcox" : "none",
          boxcox_mode: ss.boxcoxMode ?? "optimal",
          boxcox_lambda: optNum(ss.boxcoxLambda),
        });
        emitResult(`${toolId === "xbar-r-chart" ? "Xbar-R" : "Xbar-S"} Chart of ${chartLabel}`, toolId, data);
      } else if (toolId === "capability-normal" || toolId === "capability-sixpack") {
        const useAcrossRows = subgroupMode === "across-rows";
        if (useAcrossRows && multiCols.length < 2) {
          throw new Error("Select 2 or more subgroup columns across rows.");
        }
        const vals = useAcrossRows ? [] : getSlice(primaryCol);
        const sgCol = !useAcrossRows && secondaryCol ? getSlice(secondaryCol, vals.length) : null;
        if (!useAcrossRows && !sgCol && !subgroupSize.trim()) {
          throw new Error("Enter subgroup size (1 for Individuals, or >= 2) or select a Subgroup ID column.");
        }
        const endpoint =
          toolId === "capability-sixpack"
            ? "/api/capability/sixpack"
            : "/api/capability/normal";
        const capLabel = useAcrossRows ? multiCols.map(colLabel).join(", ") : colLabel(primaryCol);
        const data = await postStat<Record<string, unknown>>(endpoint, {
          variable_name: capLabel,
          values: vals,
          subgroup_rows: useAcrossRows ? multiCols.map((id) => getSlice(id)) : null,
          lsl: lsl.trim() === "" ? null : Number(lsl),
          usl: usl.trim() === "" ? null : Number(usl),
          target: target.trim() === "" ? null : Number(target),
          subgroup_size: useAcrossRows ? multiCols.length : sgCol ? 1 : Number(subgroupSize),
          subgroup_col: sgCol,
          transform: ss.transform ?? "none",
          boxcox_mode: ss.boxcoxMode ?? "optimal",
          boxcox_lambda: optNum(ss.boxcoxLambda),
          estimate_method: ss.estimateMethod ?? "default",
          use_unbiasing: ss.useUnbiasing !== false,
          unbias_overall: Boolean(ss.unbiasOverall),
          confidence: confFrac,
          ci_type: ss.ciType ?? "two-sided",
          historical_mean: optNum(ss.historicalMean),
          historical_stdev: optNum(ss.historicalStdev),
          benchmark_display: ss.benchmarkDisplay ?? "ppm",
          enabled_tests: Array.isArray(ss.enabledTests) ? ss.enabledTests : [1, 2, 3, 4, 5, 6, 7, 8],
        });
        emitResult(`Process Capability Report for ${capLabel}`, toolId, data);
      } else if (toolId === "gage-rr") {
        if (!secondaryCol || !thirdCol) {
          throw new Error("Select Part, Operator, and Measurement columns.");
        }
        const partVals = getSlice(primaryCol);
        const opVals = getSlice(secondaryCol, partVals.length);
        const measVals = getSlice(thirdCol, partVals.length);
        const data = await postStat<Record<string, unknown>>("/api/msa/gage-rr", {
          part_label: colLabel(primaryCol),
          operator_label: colLabel(secondaryCol),
          measurement_label: colLabel(thirdCol),
          parts: partVals,
          operators: opVals,
          measurements: measVals,
          alpha_remove_interaction: Number(alphaRemove),
          study_var_multiplier: Number(ss.studyVarMult ?? "6.0") || 6.0,
          tolerance: tolerance.trim() === "" ? null : Number(tolerance),
        });
        emitResult(`Gage R&R Study (Crossed): ${colLabel(thirdCol)}`, toolId, data);
      } else if (toolId === "one-proportion") {
        let ev: number;
        let tr: number;
        if (propMode === "raw") {
          if (!primaryCol) throw new Error("Select a data column for 1-Proportion.");
          const rawVals = getSlice(primaryCol).filter((v) => v.trim() !== "" && v.trim() !== "*");
          if (rawVals.length === 0) throw new Error("Selected column has no valid non-missing values.");
          const targetEv = (extra.eventValue?.trim() || rawVals[0].trim()).toLowerCase();
          tr = rawVals.length;
          ev = rawVals.filter((v) => v.trim().toLowerCase() === targetEv).length;
        } else {
          if (!events1.trim() || !trials1.trim()) throw new Error("Enter Events and Trials.");
          ev = Number(events1);
          tr = Number(trials1);
        }
        const data = await postStat<Record<string, unknown>>("/api/stat/one-proportion", {
          events: ev,
          trials: tr,
          hypothesized_p: Number(hypProp),
          alternative,
          confidence: confFrac,
          method: ss.propMethod ?? "exact",
        });
        emitResult(`1-Proportion: ${ev}/${tr}`, toolId, data);
      } else if (toolId === "two-proportion") {
        let ev1: number, tr1: number, ev2: number, tr2: number;
        if (propMode === "raw") {
          if (!primaryCol || !secondaryCol) throw new Error("Select both Sample 1 and Sample 2 columns.");
          const r1 = getSlice(primaryCol).filter((v) => v.trim() !== "" && v.trim() !== "*");
          const r2 = getSlice(secondaryCol).filter((v) => v.trim() !== "" && v.trim() !== "*");
          if (r1.length === 0 || r2.length === 0) throw new Error("Both sample columns must contain valid values.");
          const targetEv = (extra.eventValue?.trim() || r1[0].trim()).toLowerCase();
          tr1 = r1.length;
          ev1 = r1.filter((v) => v.trim().toLowerCase() === targetEv).length;
          tr2 = r2.length;
          ev2 = r2.filter((v) => v.trim().toLowerCase() === targetEv).length;
        } else {
          if (!events1.trim() || !trials1.trim() || !events2.trim() || !trials2.trim()) {
            throw new Error("Enter Events and Trials for both samples.");
          }
          ev1 = Number(events1); tr1 = Number(trials1);
          ev2 = Number(events2); tr2 = Number(trials2);
        }
        const data = await postStat<Record<string, unknown>>("/api/stat/two-proportion", {
          events1: ev1,
          trials1: tr1,
          events2: ev2,
          trials2: tr2,
          alternative,
          confidence: confFrac,
          use_pooled: ss.usePooledProp !== false,
        });
        emitResult(`2-Proportions: ${ev1}/${tr1} vs ${ev2}/${tr2}`, toolId, data);
      } else if (toolId === "mann-whitney") {
        if (!secondaryCol) throw new Error(mwMode === "stacked" ? "Select Group / Subscripts column." : "Select Second Sample column.");
        const data = await postStat<Record<string, unknown>>("/api/stat/mann-whitney", {
          label1: colLabel(primaryCol),
          label2: colLabel(secondaryCol),
          sample1: getSlice(primaryCol),
          sample2: getSlice(secondaryCol),
          alternative,
          confidence: confFrac,
          stacked: mwMode === "stacked",
          include_plots: Boolean(ss.graphIndividual || ss.graphBoxplot),
        });
        emitResult(`Mann-Whitney: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      } else if (toolId === "kruskal-wallis") {
        const kwAlpha = Number(ss.alpha ?? "0.05") || 0.05;
        if (kwMode === "separate") {
          if (multiCols.length < 2) throw new Error("Select 2 or more separate sample columns.");
          const data = await postStat<Record<string, unknown>>("/api/stat/kruskal-wallis", {
            response_name: "Response",
            factor_name: "Factor",
            sample_columns: multiCols.map((id) => getSlice(id)),
            sample_names: multiCols.map(colLabel),
            alpha: kwAlpha,
          });
          emitResult(`Kruskal-Wallis: ${multiCols.map(colLabel).join(", ")}`, toolId, data);
        } else {
          if (!secondaryCol) throw new Error("Select Factor column.");
          const resp = getSlice(primaryCol);
          const data = await postStat<Record<string, unknown>>("/api/stat/kruskal-wallis", {
            response_name: colLabel(primaryCol),
            factor_name: colLabel(secondaryCol),
            response: resp,
            factor: getSlice(secondaryCol, resp.length),
            alpha: kwAlpha,
          });
          emitResult(`Kruskal-Wallis: ${colLabel(primaryCol)} by ${colLabel(secondaryCol)}`, toolId, data);
        }
      } else if (toolId === "wilcoxon") {
        const data = await postStat<Record<string, unknown>>("/api/stat/wilcoxon", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
          hypothesized_median: Number(hypMean),
          alternative,
          confidence: confFrac,
          include_plots: Boolean(ss.graphHistogram || ss.graphIndividual || ss.graphBoxplot),
        });
        emitResult(`1-Sample Wilcoxon: ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "chi-square") {
        if (chiMode === "table") {
          if (multiCols.length < 2) throw new Error("Select 2 or more count columns forming the contingency table.");
          const data = await postStat<Record<string, unknown>>("/api/stat/chi-square", {
            rows_label: primaryCol ? colLabel(primaryCol) : "Rows",
            cols_label: "Columns",
            summary_columns: multiCols.map((id) => getSlice(id)),
            summary_col_names: multiCols.map(colLabel),
            row_label_col: primaryCol ? getSlice(primaryCol) : null,
          });
          emitResult(`Chi-Square (Summarized Table): ${multiCols.map(colLabel).join(", ")}`, toolId, data);
        } else {
          if (!secondaryCol) throw new Error("Select Columns category variable.");
          const rows = getSlice(primaryCol);
          const data = await postStat<Record<string, unknown>>("/api/stat/chi-square", {
            rows_label: colLabel(primaryCol),
            cols_label: colLabel(secondaryCol),
            rows_col: rows,
            cols_col: getSlice(secondaryCol, rows.length),
          });
          emitResult(`Chi-Square: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
        }
      } else if (
        toolId === "p-chart" ||
        toolId === "np-chart" ||
        toolId === "c-chart" ||
        toolId === "u-chart"
      ) {
        const kindMap: Record<string, "P" | "NP" | "C" | "U"> = {
          "p-chart": "P",
          "np-chart": "NP",
          "c-chart": "C",
          "u-chart": "U",
        };
        const counts = getSlice(primaryCol);
        const szCol = secondaryCol ? getSlice(secondaryCol, counts.length) : null;
        if (!szCol && toolId !== "c-chart" && !attrSampleSize.trim()) {
          throw new Error("Enter a constant subgroup size or select a Subgroup sizes column.");
        }
        const data = await postStat<Record<string, unknown>>("/api/spc/attribute", {
          variable_name: colLabel(primaryCol),
          counts,
          chart_kind: kindMap[toolId],
          sample_size: szCol || toolId === "c-chart" ? null : Number(attrSampleSize),
          sample_sizes_col: szCol,
          enabled_tests: Array.isArray(ss.enabledTests) ? ss.enabledTests : [1, 2, 3, 4],
          historical_param: optNum(ss.historicalParam),
          nelson_k: ss.nelsonK ?? null,
        });
        emitResult(`${kindMap[toolId]} Chart of ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "ewma-chart") {
        const data = await postStat<Record<string, unknown>>("/api/spc/ewma", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
          weight: Number(ewmaWeight),
          sigma_multiplier: Number(ss.sigmaMultiplier ?? "3.0") || 3.0,
          target: target.trim() === "" ? null : Number(target),
          known_sigma: optNum(ss.historicalSigma),
          estimate_method: ss.estimateMethod ?? "avg_mr",
        });
        emitResult(`EWMA Chart of ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "cusum-chart") {
        const data = await postStat<Record<string, unknown>>("/api/spc/cusum", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
          k_sigma: Number(cusumK),
          h_sigma: Number(cusumH),
          target: target.trim() === "" ? null : Number(target),
          known_sigma: optNum(ss.historicalSigma),
          estimate_method: ss.estimateMethod ?? "avg_mr",
          two_sided: ss.twoSided !== false,
        });
        emitResult(`CUSUM Chart of ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "identify-dist") {
        const data = await postStat<Record<string, unknown>>("/api/capability/identify-dist", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
        });
        emitResult(`Distribution ID: ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "capability-nonnormal") {
        const data = await postStat<Record<string, unknown>>("/api/capability/nonnormal", {
          variable_name: colLabel(primaryCol),
          values: getSlice(primaryCol),
          distribution: nonnormalDist,
          lsl: lsl.trim() === "" ? null : Number(lsl),
          usl: usl.trim() === "" ? null : Number(usl),
          target: target.trim() === "" ? null : Number(target),
          boxcox_lambda: optNum(ss.boxcoxLambda),
          benchmark_display: ss.benchmarkDisplay ?? "ppm",
          confidence: confFrac,
        });
        emitResult(`Nonnormal Capability (${nonnormalDist}): ${colLabel(primaryCol)}`, toolId, data);
      } else if (toolId === "doe-analyze") {
        if (multiCols.length < 2) throw new Error("Select at least 2 Factor columns.");
        const resp = getSlice(primaryCol);
        const facs = multiCols.map((id) => getSlice(id, resp.length));
        const data = await postStat<Record<string, unknown>>("/api/doe/analyze", {
          response_name: colLabel(primaryCol),
          factor_names: multiCols.map(colLabel),
          response: resp,
          factors: facs,
          include_interactions: doeInteractions,
          include_squares: doeSquares,
          include_3way: Boolean(ss.doe3Way),
          stepwise_method: ss.stepwiseMethod ?? "none",
          alpha_enter: Number(ss.alphaEnter ?? "0.15") || 0.15,
          alpha_remove: Number(ss.alphaRemove ?? "0.15") || 0.15,
          alpha: Number(ss.alpha ?? "0.05") || 0.05,
          confidence: confFrac,
          optimize_goal: doeOptGoal,
          optimize_target: doeOptTarget.trim() === "" ? null : Number(doeOptTarget),
        });
        emitResult(`DOE Analysis: ${colLabel(primaryCol)}`, toolId, data);
      }

      if (!isPopoutWindow) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={isPopoutWindow ? "popout-host-wrap" : "modal-backdrop floating-tool-backdrop"}>
      <div className="mt-dialog" style={dragStyle} onClick={(e) => e.stopPropagation()}>
        <div className={`mt-dialog-header ${isPopoutWindow ? "" : "draggable-dialog-header"}`} onMouseDown={onHeaderMouseDown}>
          <span>{TOOL_TITLES[toolId]}</span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {!isPopoutWindow && onPopoutWindow && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "2px 8px", fontSize: 11.5 }}
                onClick={onPopoutWindow}
                title="Open in separate Six Sigma window"
              >
                ↗ Pop Out
              </button>
            )}
            <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="mt-dialog-body">
          <div>
            <div className="picker-section-label">
              Columns (Double-Click to Assign)
            </div>
            <div className="col-listbox">
              {populatedCols.length === 0 ? (
                <div style={{ padding: 8, color: "#64748b", fontSize: 12 }}>
                  No populated columns in worksheet. Enter, paste, or import data first.
                </div>
              ) : (
                populatedCols.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    title={formatColumnDisplay(col)}
                    className={`col-list-item ${selectedListCol === col.id ? "selected" : ""}`}
                    onClick={() => setSelectedListCol(col.id)}
                    onDoubleClick={() => assignColumn(col.id)}
                  >
                    {formatColumnDisplay(col)}
                  </button>
                ))
              )}
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ width: "100%", marginTop: 6 }}
              onClick={() => assignColumn(selectedListCol)}
            >
              Select &gt;
            </button>
          </div>

          <div className="dialog-fields">
            {isExpandedTool(toolId) ? (
              <ExpandedToolFields ctx={expandedCtx} />
            ) : (
              <>
            {toolId === "one-sample-t" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select className="mt-select" value={extra.oneSampleMode ?? "column"} onChange={(e) => setExtraVal("oneSampleMode", e.target.value)}>
                  <option value="column">One sample in a worksheet column</option>
                  <option value="summarized">Summarized data (Sample size, Mean, StDev)</option>
                </select>
              </div>
            )}
            {toolId === "two-sample-t" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select className="mt-select" value={extra.twoSampleMode ?? "separate-cols"} onChange={(e) => setExtraVal("twoSampleMode", e.target.value)}>
                  <option value="separate-cols">Each sample is in its own column</option>
                  <option value="stacked">Both samples in one column (with Sample ID col)</option>
                  <option value="summarized">Summarized data (N, Mean, StDev per sample)</option>
                </select>
              </div>
            )}
            {toolId === "one-way-anova" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select
                  className="mt-select"
                  value={extra.anovaMode ?? "stacked"}
                  onChange={(e) => {
                    setExtraVal("anovaMode", e.target.value);
                    setFocusedField(e.target.value === "separate" ? "multi" : "primary");
                  }}
                >
                  <option value="stacked">Response data are in one column (Response + Factor)</option>
                  <option value="separate">Response data are in a separate column for each factor level</option>
                </select>
              </div>
            )}
            {toolId === "mann-whitney" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select
                  className="mt-select"
                  value={extra.mwMode ?? "separate-cols"}
                  onChange={(e) => {
                    setExtraVal("mwMode", e.target.value);
                    setFocusedField("primary");
                  }}
                >
                  <option value="separate-cols">First Sample &amp; Second Sample in separate columns</option>
                  <option value="stacked">Both samples in one column (with Group / Subscripts col)</option>
                </select>
              </div>
            )}
            {toolId === "kruskal-wallis" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select
                  className="mt-select"
                  value={extra.kwMode ?? "stacked"}
                  onChange={(e) => {
                    setExtraVal("kwMode", e.target.value);
                    setFocusedField(e.target.value === "separate" ? "multi" : "primary");
                  }}
                >
                  <option value="stacked">Response data are in one column (Response + Factor)</option>
                  <option value="separate">Response data are in separate columns (one per group)</option>
                </select>
              </div>
            )}
            {toolId === "chi-square" && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select
                  className="mt-select"
                  value={extra.chiMode ?? "raw"}
                  onChange={(e) => {
                    setExtraVal("chiMode", e.target.value);
                    setFocusedField(e.target.value === "table" ? "multi" : "primary");
                  }}
                >
                  <option value="raw">Raw data (Categorical variables)</option>
                  <option value="table">Summarized data in a two-way table</option>
                </select>
              </div>
            )}
            {(toolId === "one-proportion" || toolId === "two-proportion") && (
              <div className="field-row">
                <label>Data Input Format:</label>
                <select
                  className="mt-select"
                  value={extra.propMode ?? "summarized"}
                  onChange={(e) => {
                    setExtraVal("propMode", e.target.value);
                    setFocusedField("primary");
                  }}
                >
                  <option value="summarized">Summarized data (Events &amp; Trials)</option>
                  <option value="raw">Raw worksheet column (Count target event)</option>
                </select>
              </div>
            )}
            {(toolId === "xbar-r-chart" ||
              toolId === "xbar-s-chart" ||
              toolId === "capability-normal" ||
              toolId === "capability-sixpack") && (
              <div className="field-row">
                <label>Data Arrangement:</label>
                <select
                  className="mt-select"
                  value={extra.subgroupMode ?? "one-col"}
                  onChange={(e) => {
                    setExtraVal("subgroupMode", e.target.value);
                    setFocusedField(e.target.value === "across-rows" ? "multi" : "primary");
                  }}
                >
                  <option value="one-col">All observations for a chart are in one column</option>
                  <option value="across-rows">Observations for a subgroup are in one row of columns</option>
                </select>
              </div>
            )}

            {toolId === "descriptive" ? (
              <div className="field-row">
                <label>Variables (double-click 1+ columns):</label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={(multiCols.length > 0 ? multiCols : primaryCol ? [primaryCol] : []).map(colLabel).join(", ")}
                    placeholder="Click here, then select 1 or more numeric columns"
                    onFocus={() => setFocusedField("multi")}
                    onClick={() => setFocusedField("multi")}
                  />
                  {multiCols.length > 0 && (
                    <button className="btn-secondary" onClick={() => setMultiCols([])}>Clear</button>
                  )}
                </div>
              </div>
            ) : ((toolId === "one-way-anova" && extra.anovaMode === "separate") ||
              (toolId === "kruskal-wallis" && extra.kwMode === "separate") ||
              (toolId === "chi-square" && extra.chiMode === "table") ||
              ((toolId === "xbar-r-chart" || toolId === "xbar-s-chart" || toolId === "capability-normal" || toolId === "capability-sixpack") && extra.subgroupMode === "across-rows")) ? (
              <div className="field-row">
                <label>
                  {toolId === "one-way-anova" || toolId === "kruskal-wallis"
                    ? "Responses (in separate columns, 2+):"
                    : toolId === "chi-square"
                      ? "Columns containing the table (2+):"
                      : "Subgroup columns (across rows, 2+):"}
                </label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={multiCols.map(colLabel).join(", ")}
                    placeholder="Click here, then double-click 2+ columns"
                    onFocus={() => setFocusedField("multi")}
                    onClick={() => setFocusedField("multi")}
                  />
                  {multiCols.length > 0 && (
                    <button className="btn-secondary" onClick={() => setMultiCols([])}>Clear</button>
                  )}
                </div>
              </div>
            ) : (toolId === "one-sample-t" && extra.oneSampleMode === "summarized") ||
              (toolId === "two-sample-t" && extra.twoSampleMode === "summarized") ||
              ((toolId === "one-proportion" || toolId === "two-proportion") && (extra.propMode ?? "summarized") === "summarized") ? null : (
            <div className="field-row">
              <label>
                {toolId === "gage-rr"
                  ? "Part numbers:"
                  : toolId === "two-sample-t"
                    ? extra.twoSampleMode === "stacked"
                      ? "Samples (stacked column):"
                      : "Sample 1:"
                      : toolId === "mann-whitney"
                        ? extra.mwMode === "stacked"
                          ? "Samples (stacked column):"
                          : "Sample 1:"
                        : toolId === "paired-t"
                          ? "Sample 1:"
                      : toolId === "one-proportion"
                        ? "Data column:"
                        : toolId === "two-proportion"
                          ? "Sample 1 column:"
                          : toolId === "one-way-anova" || toolId === "regression" || toolId === "kruskal-wallis" || toolId === "doe-analyze"
                            ? "Response:"
                            : toolId === "chi-square"
                              ? "Rows variable:"
                              : toolId === "pareto-chart"
                                ? "Defects or attribute data in:"
                                : "Variables:"}
              </label>
              <input
                className="mt-input"
                readOnly
                value={primaryCol ? colLabel(primaryCol) : ""}
                placeholder="Click & select column from left"
                onFocus={() => setFocusedField("primary")}
                onClick={() => setFocusedField("primary")}
              />
            </div>
            )}

            {toolId === "one-sample-t" && extra.oneSampleMode === "summarized" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                <div className="field-row"><label>Sample size (N):</label><input className="mt-input" value={extra.sumN1 ?? ""} onChange={(e) => setExtraVal("sumN1", e.target.value)} /></div>
                <div className="field-row"><label>Sample mean:</label><input className="mt-input" value={extra.sumMean1 ?? ""} onChange={(e) => setExtraVal("sumMean1", e.target.value)} /></div>
                <div className="field-row"><label>StDev:</label><input className="mt-input" value={extra.sumSd1 ?? ""} onChange={(e) => setExtraVal("sumSd1", e.target.value)} /></div>
              </div>
            )}

            {toolId === "two-sample-t" && extra.twoSampleMode === "summarized" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
                <div className="field-row"><label>S1 N:</label><input className="mt-input" value={extra.sumN1 ?? ""} onChange={(e) => setExtraVal("sumN1", e.target.value)} /></div>
                <div className="field-row"><label>S1 Mean:</label><input className="mt-input" value={extra.sumMean1 ?? ""} onChange={(e) => setExtraVal("sumMean1", e.target.value)} /></div>
                <div className="field-row"><label>S1 StDev:</label><input className="mt-input" value={extra.sumSd1 ?? ""} onChange={(e) => setExtraVal("sumSd1", e.target.value)} /></div>
                <div className="field-row"><label>S2 N:</label><input className="mt-input" value={extra.sumN2 ?? ""} onChange={(e) => setExtraVal("sumN2", e.target.value)} /></div>
                <div className="field-row"><label>S2 Mean:</label><input className="mt-input" value={extra.sumMean2 ?? ""} onChange={(e) => setExtraVal("sumMean2", e.target.value)} /></div>
                <div className="field-row"><label>S2 StDev:</label><input className="mt-input" value={extra.sumSd2 ?? ""} onChange={(e) => setExtraVal("sumSd2", e.target.value)} /></div>
              </div>
            )}

            {(toolId === "one-proportion" || toolId === "two-proportion") && extra.propMode === "raw" && (
              <div className="field-row">
                <label>Event value to count (e.g. Fail, 1 — blank = 1st level):</label>
                <input className="mt-input" value={extra.eventValue ?? ""} placeholder="Auto (first value)" onChange={(e) => setExtraVal("eventValue", e.target.value)} />
              </div>
            )}

            {((toolId === "descriptive" ||
              toolId === "graphical-summary" ||
              toolId === "pareto-chart" ||
              (toolId === "two-sample-t" && extra.twoSampleMode !== "summarized") ||
              (toolId === "two-proportion" && extra.propMode === "raw") ||
              toolId === "paired-t" ||
              toolId === "mann-whitney" ||
              (toolId === "kruskal-wallis" && extra.kwMode !== "separate") ||
               (toolId === "chi-square" && extra.chiMode !== "table") ||
              (toolId === "one-way-anova" && extra.anovaMode !== "separate") ||
              ((toolId === "xbar-r-chart" ||
                toolId === "xbar-s-chart" ||
                toolId === "capability-normal" ||
                toolId === "capability-sixpack") &&
                extra.subgroupMode !== "across-rows") ||
              toolId === "p-chart" ||
              toolId === "np-chart" ||
              toolId === "u-chart" ||
              toolId === "gage-rr")) && (
              <div className="field-row">
                <label>
                  {toolId === "descriptive" || toolId === "graphical-summary"
                    ? "By variables (optional):"
                    : toolId === "pareto-chart"
                      ? "Frequencies in (optional):"
                      : toolId === "two-sample-t" && extra.twoSampleMode === "stacked"
                        ? "Sample IDs column:"
                        : toolId === "mann-whitney" && extra.mwMode === "stacked"
                          ? "Group / Subscripts column:"
                          : toolId === "two-sample-t" || toolId === "paired-t" || toolId === "mann-whitney" || toolId === "two-proportion"
                            ? "Sample 2:"
                          : toolId === "one-way-anova" || toolId === "kruskal-wallis"
                            ? "Factor:"
                            : toolId === "chi-square"
                              ? "Columns variable:"
                              : toolId === "p-chart" || toolId === "np-chart" || toolId === "u-chart"
                                ? "Subgroup sizes column (optional):"
                                : toolId === "gage-rr"
                                  ? "Operators:"
                                  : "Subgroup ID column (optional):"}
                </label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={secondaryCol ? colLabel(secondaryCol) : ""}
                    placeholder="Click here, then select column"
                    onFocus={() => setFocusedField("secondary")}
                    onClick={() => setFocusedField("secondary")}
                  />
                  {secondaryCol && (
                    <button className="btn-secondary" onClick={() => setSecondaryCol("")}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {toolId === "chi-square" && extra.chiMode === "table" && (
              <div className="field-row">
                <label>Labels for the table rows (optional):</label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={primaryCol ? colLabel(primaryCol) : ""}
                    placeholder="Optional row labels column"
                    onFocus={() => setFocusedField("primary")}
                    onClick={() => setFocusedField("primary")}
                  />
                  {primaryCol && (
                    <button className="btn-secondary" onClick={() => setPrimaryCol("")}>Clear</button>
                  )}
                </div>
              </div>
            )}

            {toolId === "pareto-chart" && (
              <>
                <div className="field-row">
                  <label>BY variable in (optional — Multi-Pareto):</label>
                  <div className="field-assign-wrap">
                    <input
                      className="mt-input"
                      readOnly
                      value={thirdCol ? colLabel(thirdCol) : ""}
                      placeholder="Click here, then select BY column (e.g. Shift)"
                      onFocus={() => setFocusedField("third")}
                      onClick={() => setFocusedField("third")}
                    />
                    {thirdCol && (
                      <button className="btn-secondary" onClick={() => setThirdCol("")}>
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {thirdCol && (
                  <div className="field-row">
                    <label>Multi-Chart BY Layout:</label>
                    <select
                      className="mt-select"
                      value={extra.paretoLayout || subState.paretoByLayout || "combined_same_order"}
                      onChange={(e) => setExtraVal("paretoLayout", e.target.value)}
                    >
                      <option value="combined_same_order">All BY charts on one graph (same category order)</option>
                      <option value="separate_same_order">Separate charts (overall category order)</option>
                      <option value="separate_independent_order">Separate charts (independent descending order)</option>
                    </select>
                  </div>
                )}
              </>
            )}

            {toolId === "gage-rr" && (
              <>
                <div className="field-row">
                  <label>Measurement data:</label>
                  <input
                    className="mt-input"
                    readOnly
                    value={thirdCol ? colLabel(thirdCol) : ""}
                    placeholder="Click here, then select measurement column"
                    onFocus={() => setFocusedField("third")}
                    onClick={() => setFocusedField("third")}
                  />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                  <div className="field-row">
                    <label>Tolerance (USL - LSL, opt.):</label>
                    <input className="mt-input" value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
                  </div>
                  <div className="field-row">
                    <label>Alpha to remove interaction:</label>
                    <input className="mt-input" value={alphaRemove} onChange={(e) => setAlphaRemove(e.target.value)} />
                  </div>
                </div>
              </>
            )}

            {(toolId === "regression" || toolId === "doe-analyze") && (
              <div className="field-row">
                <label>{toolId === "doe-analyze" ? "Factor columns:" : "Continuous predictors:"}</label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={multiCols.map(colLabel).join(", ")}
                    placeholder={toolId === "doe-analyze" ? "Click here, then select 2+ columns" : "Click here, then select predictor columns"}
                    onFocus={() => setFocusedField("multi")}
                    onClick={() => setFocusedField("multi")}
                  />
                  {multiCols.length > 0 && (
                    <button className="btn-secondary" onClick={() => setMultiCols([])}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {toolId === "regression" && (
              <div className="field-row">
                <label>Categorical predictors (optional factors):</label>
                <div className="field-assign-wrap">
                  <input
                    className="mt-input"
                    readOnly
                    value={multiCols2.map(colLabel).join(", ")}
                    placeholder="Optional factor columns (e.g. Shift, Machine)"
                    onFocus={() => setFocusedField("multi2")}
                    onClick={() => setFocusedField("multi2")}
                  />
                  {multiCols2.length > 0 && (
                    <button className="btn-secondary" onClick={() => setMultiCols2([])}>
                      Clear
                    </button>
                  )}
                </div>
                {multiCols2.length > 0 && (
                  <div style={{ display: "grid", gap: 4, marginTop: 6, padding: "6px 8px", borderRadius: 4, background: "var(--surface-sub, rgba(148,163,184,0.08))" }}>
                    <div style={{ fontSize: 11.5, fontWeight: 600 }}>Categorical Reference Levels (optional; blank = first sorted level):</div>
                    {multiCols2.map((fid) => {
                      const fname = colLabel(fid);
                      const colObj = worksheet.columns.find((c) => c.id === fid);
                      const lvls = Array.from(
                        new Set(
                          (colObj?.values ?? [])
                            .map((v) => String(v ?? "").trim())
                            .filter((s) => s !== "" && s !== "*" && s.toLowerCase() !== "nan")
                        )
                      ).sort();
                      const refMap = (subState.referenceLevels && typeof subState.referenceLevels === "object"
                        ? (subState.referenceLevels as Record<string, string>)
                        : {});
                      return (
                        <div key={fid} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                          <span>{fname}:</span>
                          <select
                            className="mt-select"
                            style={{ maxWidth: 180 }}
                            value={refMap[fname] ?? ""}
                            onChange={(e) => {
                              const nextMap = { ...refMap };
                              if (e.target.value) nextMap[fname] = e.target.value;
                              else delete nextMap[fname];
                              setSubState((prev: Record<string, any>) => ({ ...prev, referenceLevels: nextMap }));
                            }}
                          >
                            <option value="">Default ({lvls[0] ?? "first"})</option>
                            {lvls.map((lv) => (
                              <option key={lv} value={lv}>{lv}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {toolId === "doe-analyze" && (
              <>
                <div style={{ display: "flex", gap: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                    <input type="checkbox" checked={doeInteractions} onChange={(e) => setDoeInteractions(e.target.checked)} />
                    2-Way Interactions
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                    <input type="checkbox" checked={doeSquares} onChange={(e) => setDoeSquares(e.target.checked)} />
                    Quadratic Terms (RSM)
                  </label>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                  <div className="field-row">
                    <label>Response Optimizer Goal:</label>
                    <select className="mt-select" value={doeOptGoal} onChange={(e) => setDoeOptGoal(e.target.value as any)}>
                      <option value="none">None</option>
                      <option value="maximize">Maximize</option>
                      <option value="minimize">Minimize</option>
                      <option value="target">Target</option>
                    </select>
                  </div>
                  {doeOptGoal === "target" && (
                    <div className="field-row">
                      <label>Target Value:</label>
                      <input className="mt-input" value={doeOptTarget} onChange={(e) => setDoeOptTarget(e.target.value)} />
                    </div>
                  )}
                </div>
              </>
            )}

            {(toolId === "one-proportion" || toolId === "two-proportion") && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                {(extra.propMode ?? "summarized") === "summarized" && (
                  <>
                    <div className="field-row"><label>Sample 1 Events:</label><input className="mt-input" value={events1} onChange={(e) => setEvents1(e.target.value)} /></div>
                    <div className="field-row"><label>Sample 1 Trials:</label><input className="mt-input" value={trials1} onChange={(e) => setTrials1(e.target.value)} /></div>
                  </>
                )}
                {toolId === "two-proportion" ? (
                  (extra.propMode ?? "summarized") === "summarized" && (
                    <>
                      <div className="field-row"><label>Sample 2 Events:</label><input className="mt-input" value={events2} onChange={(e) => setEvents2(e.target.value)} /></div>
                      <div className="field-row"><label>Sample 2 Trials:</label><input className="mt-input" value={trials2} onChange={(e) => setTrials2(e.target.value)} /></div>
                    </>
                  )
                ) : (
                  <div className="field-row"><label>Hypothesized p:</label><input className="mt-input" value={hypProp} onChange={(e) => setHypProp(e.target.value)} /></div>
                )}
              </div>
            )}

            {(toolId === "p-chart" || toolId === "np-chart" || toolId === "u-chart") && (
              <div className="field-row">
                <label>Constant Subgroup Size (if no size column):</label>
                <input className="mt-input" placeholder="e.g. 50" value={attrSampleSize} onChange={(e) => setAttrSampleSize(e.target.value)} disabled={Boolean(secondaryCol)} />
              </div>
            )}

            {toolId === "ewma-chart" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                <div className="field-row"><label>Weight of EWMA (λ):</label><input className="mt-input" value={ewmaWeight} onChange={(e) => setEwmaWeight(e.target.value)} /></div>
                <div className="field-row"><label>Target (optional):</label><input className="mt-input" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
              </div>
            )}

            {toolId === "cusum-chart" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                <div className="field-row"><label>k (in σ):</label><input className="mt-input" value={cusumK} onChange={(e) => setCusumK(e.target.value)} /></div>
                <div className="field-row"><label>h (in σ):</label><input className="mt-input" value={cusumH} onChange={(e) => setCusumH(e.target.value)} /></div>
                <div className="field-row"><label>Target (opt.):</label><input className="mt-input" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
              </div>
            )}

            {toolId === "capability-nonnormal" && (
              <div className="field-row">
                <label>Distribution / Transformation:</label>
                <select className="mt-select" value={nonnormalDist} onChange={(e) => setNonnormalDist(e.target.value)}>
                  <option value="weibull">Weibull</option>
                  <option value="lognormal">Lognormal</option>
                  <option value="gamma">Gamma</option>
                  <option value="exponential">Exponential</option>
                  <option value="logistic">Logistic</option>
                  <option value="loglogistic">Loglogistic</option>
                  <option value="boxcox">Box-Cox Transformation</option>
                </select>
              </div>
            )}

            {(toolId === "xbar-r-chart" ||
              toolId === "xbar-s-chart" ||
              toolId === "capability-normal" ||
              toolId === "capability-sixpack") &&
              extra.subgroupMode !== "across-rows" && (
              <div className="field-row">
                <label>
                  Subgroup size {toolId.startsWith("capability") ? "(1 for Individuals):" : ":"}
                </label>
                <input
                  className="mt-input"
                  placeholder={toolId.startsWith("capability") ? "1 for Individuals, or >= 2" : "e.g. 5"}
                  value={subgroupSize}
                  onChange={(e) => setSubgroupSize(e.target.value)}
                  disabled={Boolean(secondaryCol)}
                />
              </div>
            )}

            {(toolId === "capability-normal" || toolId === "capability-nonnormal" || toolId === "capability-sixpack") && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                <div className="field-row">
                  <label>Lower spec (LSL):</label>
                  <input className="mt-input" value={lsl} onChange={(e) => setLsl(e.target.value)} />
                </div>
                <div className="field-row">
                  <label>Target (opt.):</label>
                  <input className="mt-input" value={target} onChange={(e) => setTarget(e.target.value)} />
                </div>
                <div className="field-row">
                  <label>Upper spec (USL):</label>
                  <input className="mt-input" value={usl} onChange={(e) => setUsl(e.target.value)} />
                </div>
              </div>
            )}

            {(toolId === "one-sample-t" || toolId === "two-sample-t" || toolId === "paired-t" || toolId === "wilcoxon") && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                <div className="field-row">
                  <label>Hypothesized {toolId === "two-sample-t" ? "difference" : toolId === "wilcoxon" ? "median" : "mean"}:</label>
                  <input className="mt-input" value={hypMean} onChange={(e) => setHypMean(e.target.value)} />
                </div>
                <div className="field-row">
                  <label>Alternative:</label>
                  <select
                    className="mt-select"
                    value={alternative}
                    onChange={(e) => setAlternative(e.target.value as "two-sided" | "less" | "greater")}
                  >
                    <option value="two-sided">≠ (Not equal)</option>
                    <option value="less">&lt; (Less than)</option>
                    <option value="greater">&gt; (Greater than)</option>
                  </select>
                </div>
              </div>
            )}

            {toolId === "two-sample-t" && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={assumeEqualVar}
                  onChange={(e) => setAssumeEqualVar(e.target.checked)}
                />
                Assume equal variances (Pooled t)
              </label>
            )}

            {(toolId === "graphical-summary" ||
              toolId === "one-sample-t" ||
              toolId === "two-sample-t" ||
              toolId === "paired-t" ||
              toolId === "one-proportion" ||
              toolId === "two-proportion" ||
              toolId === "mann-whitney" ||
              toolId === "wilcoxon" ||
              toolId === "one-way-anova" ||
              toolId === "probability-plot") && (
              <div className="field-row">
                <label>Confidence level (%):</label>
                <input className="mt-input" value={confidence} onChange={(e) => setConfidence(e.target.value)} />
              </div>
            )}
              </>
            )}
          </div>
        </div>

        {subDef.buttons.length > 0 && (
          <div className="subdialog-bar">
            {subDef.buttons.map((btn) => {
              const customized = isSubDialogCustomized(toolId, btn, effectiveSubState);
              return (
                <button
                  key={btn.key}
                  type="button"
                  className={`subdialog-btn ${customized ? "customized" : ""}`}
                  onClick={() => setActiveSubBtn(btn)}
                  title={customized ? `${btn.label} (customized)` : btn.label}
                >
                  <span>{btn.label}</span>
                  {customized && <span className="subdialog-active-dot" aria-label="Customized" />}
                </button>
              );
            })}
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        <div className="mt-dialog-footer">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={loading} onClick={handleRun}>
            {loading ? "Computing..." : "OK"}
          </button>
        </div>
      </div>

      {activeSubBtn && (
        <SubDialogModal
          toolId={toolId}
          toolTitle={TOOL_TITLES[toolId]}
          activeBtn={activeSubBtn}
          subState={effectiveSubState}
          populatedCols={populatedCols}
          onApply={applySubState}
          onClose={() => setActiveSubBtn(null)}
        />
      )}
    </div>
  );
};
