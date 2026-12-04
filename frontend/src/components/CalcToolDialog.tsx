import React, { useEffect, useMemo, useState } from "react";
import {
  AnalysisToolId,
  CalcProbDistKey,
  CalcRandomDistKey,
  CalcToolId,
  ColumnType,
  Worksheet,
  WorksheetColumn,
  formatColumnDisplay,
} from "../types/minitab";
import { getStat, postStat } from "../utils/api";
import {
  CALC_DISTRIBUTIONS,
  MATRIX_MENU_ITEMS,
  PATTERNED_MENU_ITEMS,
  PROB_DISTRIBUTIONS,
  RESAMPLING_MENU_ITEMS,
  isReadOnlyCalcTool,
} from "../utils/calcMenu";
import { useDraggableDialog, useEscapeToClose } from "../utils/useDraggableDialog";

interface Props {
  toolId: CalcToolId;
  worksheet: Worksheet;
  calcSeed: number | null;
  readOnly?: boolean;
  onSetCalcSeed: (seed: number | null) => void;
  onClose: () => void;
  onUpdateWorksheet: (ws: Worksheet) => void;
  onAddOutput: (title: string, toolId: AnalysisToolId, payload: Record<string, unknown>) => void;
  onStatus: (msg: string) => void;
  isPopoutWindow?: boolean;
  onPopoutWindow?: () => void;
}

const STAT_OPTIONS = [
  { value: "sum", label: "Sum" },
  { value: "mean", label: "Mean" },
  { value: "stdev", label: "Standard deviation" },
  { value: "variance", label: "Variance" },
  { value: "median", label: "Median" },
  { value: "minimum", label: "Minimum" },
  { value: "maximum", label: "Maximum" },
  { value: "range", label: "Range" },
  { value: "n", label: "N (nonmissing)" },
  { value: "n_missing", label: "N* (missing)" },
  { value: "ssq", label: "Sum of squares" },
] as const;

interface CalcCatalogEntry {
  name: string;
  category: "Math & Stats" | "Lag & Shift" | "Date / Time" | "Text";
  template: string;
  hint: string;
}

const CALC_CATALOG: CalcCatalogEntry[] = [
  // Math & Stats
  { name: "ABS", category: "Math & Stats", template: "ABS()", hint: "Absolute value" },
  { name: "SQRT", category: "Math & Stats", template: "SQRT()", hint: "Square root" },
  { name: "SQ", category: "Math & Stats", template: "SQ()", hint: "Square x^2" },
  { name: "LOG", category: "Math & Stats", template: "LOG()", hint: "Natural logarithm ln(x)" },
  { name: "LN", category: "Math & Stats", template: "LN()", hint: "Natural logarithm ln(x)" },
  { name: "LOG10", category: "Math & Stats", template: "LOG10()", hint: "Base-10 logarithm" },
  { name: "EXP", category: "Math & Stats", template: "EXP()", hint: "e^x" },
  { name: "ROUND", category: "Math & Stats", template: "ROUND()", hint: "Round to nearest integer" },
  { name: "CEIL", category: "Math & Stats", template: "CEIL()", hint: "Ceiling integer" },
  { name: "FLOOR", category: "Math & Stats", template: "FLOOR()", hint: "Floor integer" },
  { name: "SIGN", category: "Math & Stats", template: "SIGN()", hint: "Sign (-1, 0, +1)" },
  { name: "SIN", category: "Math & Stats", template: "SIN()", hint: "Sine (radians)" },
  { name: "COS", category: "Math & Stats", template: "COS()", hint: "Cosine (radians)" },
  { name: "TAN", category: "Math & Stats", template: "TAN()", hint: "Tangent (radians)" },
  { name: "MEAN", category: "Math & Stats", template: "MEAN()", hint: "Column mean" },
  { name: "SUM", category: "Math & Stats", template: "SUM()", hint: "Column sum" },
  { name: "STDEV", category: "Math & Stats", template: "STDEV()", hint: "Sample standard deviation" },
  { name: "VAR", category: "Math & Stats", template: "VAR()", hint: "Sample variance" },
  { name: "MIN", category: "Math & Stats", template: "MIN()", hint: "Column minimum" },
  { name: "MAX", category: "Math & Stats", template: "MAX()", hint: "Column maximum" },
  { name: "MEDIAN", category: "Math & Stats", template: "MEDIAN()", hint: "Column median" },
  { name: "RANGE", category: "Math & Stats", template: "RANGE()", hint: "MAX - MIN" },
  { name: "COUNT", category: "Math & Stats", template: "COUNT()", hint: "Count non-missing values" },
  // Lag & Shift
  { name: "LAG", category: "Lag & Shift", template: "LAG(C1, 1)", hint: "Shift values down by k rows" },
  { name: "LEAD", category: "Lag & Shift", template: "LEAD(C1, 1)", hint: "Shift values up by k rows" },
  { name: "DIFF", category: "Lag & Shift", template: "DIFF(C1, 1)", hint: "Lag difference C1[i] - C1[i-k]" },
  // Date / Time
  { name: "YEAR", category: "Date / Time", template: "YEAR(C1)", hint: "Extract 4-digit year" },
  { name: "MONTH", category: "Date / Time", template: "MONTH(C1)", hint: "Extract month (1-12)" },
  { name: "DAY", category: "Date / Time", template: "DAY(C1)", hint: "Extract day of month (1-31)" },
  { name: "WEEKDAY", category: "Date / Time", template: "WEEKDAY(C1)", hint: "ISO weekday (1=Mon..7=Sun)" },
  { name: "HOUR", category: "Date / Time", template: "HOUR(C1)", hint: "Extract hour (0-23)" },
  { name: "MINUTE", category: "Date / Time", template: "MINUTE(C1)", hint: "Extract minute (0-59)" },
  { name: "DATEDIFF", category: "Date / Time", template: "DATEDIFF(C2, C1)", hint: "Difference in days (date1 - date2)" },
  { name: "DATEADD", category: "Date / Time", template: "DATEADD(C1, 7)", hint: "Add days to ISO date column" },
  // Text
  { name: "UPPER", category: "Text", template: "UPPER(C1)", hint: "Convert text to UPPERCASE" },
  { name: "LOWER", category: "Text", template: "LOWER(C1)", hint: "Convert text to lowercase" },
  { name: "TRIM", category: "Text", template: "TRIM(C1)", hint: "Strip leading/trailing spaces" },
  { name: "LEN", category: "Text", template: "LEN(C1)", hint: "Character length" },
  { name: "LEFT", category: "Text", template: "LEFT(C1, 3)", hint: "Leftmost n characters" },
  { name: "RIGHT", category: "Text", template: "RIGHT(C1, 3)", hint: "Rightmost n characters" },
  { name: "MID", category: "Text", template: "MID(C1, 1, 3)", hint: "Substring (1-based start, length)" },
  { name: "CONCAT", category: "Text", template: 'CONCAT(C1, "-", C2)', hint: "Concatenate columns/strings" },
  { name: "REPLACE", category: "Text", template: 'REPLACE(C1, "old", "new")', hint: "Replace substring" },
  { name: "FIND", category: "Text", template: 'FIND("sub", C1)', hint: "1-based index of substring (0 if absent)" },
];

function trimTrailing(values: string[]): string[] {
  let end = values.length;
  while (end > 0 && String(values[end - 1] ?? "").trim() === "") end -= 1;
  return values.slice(0, end);
}

function getDialogTitle(toolId: CalcToolId): string {
  if (toolId === "calc-expression") return "Calc — Calculator";
  if (toolId === "calc-col-stats") return "Calc — Column Statistics";
  if (toolId === "calc-row-stats") return "Calc — Row Statistics";
  if (toolId === "calc-standardize") return "Calc — Standardize";
  if (toolId === "calc-patterned") return "Calc — Make Patterned Data (Simple Set of Numbers)";
  if (toolId === "calc-patterned-arbitrary") return "Calc — Make Patterned Data (Arbitrary Set of Numbers)";
  if (toolId === "calc-patterned-text") return "Calc — Make Patterned Data (Text Values)";
  if (toolId === "calc-patterned-date-simple") return "Calc — Make Patterned Data (Simple Date/Time)";
  if (toolId === "calc-patterned-date-arbitrary") return "Calc — Make Patterned Data (Arbitrary Date/Time)";
  if (toolId === "calc-mesh") return "Calc — Make Mesh Data";
  if (toolId === "calc-indicator") return "Calc — Make Indicator Variables";
  if (toolId === "calc-set-base") return "Calc — Set Base (Random Number Generator Seed)";
  if (toolId === "calc-sample-columns") return "Calc — Sample From Columns";
  if (toolId === "calc-random") return "Calc — Random Data";
  if (toolId.startsWith("calc-random-")) {
    const k = toolId.replace("calc-random-", "") as CalcRandomDistKey;
    const found = CALC_DISTRIBUTIONS.find((d) => d.key === k);
    return `Calc — Random Data (${found?.label ?? k})`;
  }
  if (toolId === "calc-resample-boot-1sample") return "Calc — Bootstrapping for 1-Sample Function";
  if (toolId === "calc-resample-boot-2sample") return "Calc — Bootstrapping for 2-Sample Means";
  if (toolId === "calc-resample-rand-1mean") return "Calc — Randomization Test for 1-Sample Mean";
  if (toolId === "calc-resample-rand-1prop") return "Calc — Randomization Test for 1-Sample Proportion";
  if (toolId === "calc-resample-rand-2means") return "Calc — Randomization Test for 2-Sample Means";
  if (toolId === "calc-prob-dist" || toolId.startsWith("calc-prob-")) {
    const k = toolId.startsWith("calc-prob-") && toolId !== "calc-prob-dist"
      ? (toolId.replace("calc-prob-", "") as CalcProbDistKey)
      : "normal";
    const found = PROB_DISTRIBUTIONS.find((d) => d.key === k);
    return `Calc — Probability Distributions (${found?.label ?? k})`;
  }
  const matItem = MATRIX_MENU_ITEMS.find((m) => m.id === toolId);
  if (matItem) return `Calc — Matrices (${matItem.label.replace("...", "")})`;
  return "Calc Tool";
}

function buildDefaultParams(distKey: CalcRandomDistKey): Record<string, string> {
  const meta = CALC_DISTRIBUTIONS.find((d) => d.key === distKey);
  const out: Record<string, string> = {};
  (meta?.params ?? []).forEach((p) => {
    out[p.key] = String(p.defaultValue);
  });
  return out;
}

function formatNumList(vals: unknown[], digits = 6): string[] {
  return vals.map((v) => {
    if (v === null || v === undefined || v === "*") return "*";
    const num = Number(v);
    if (!Number.isFinite(num)) return String(v);
    return String(Number(num.toFixed(digits)));
  });
}

export const CalcToolDialog: React.FC<Props> = ({
  toolId,
  worksheet,
  calcSeed,
  readOnly = false,
  onSetCalcSeed,
  onClose,
  onUpdateWorksheet,
  onAddOutput,
  onStatus,
  isPopoutWindow = false,
  onPopoutWindow,
}) => {
  const { dragStyle, onHeaderMouseDown } = useDraggableDialog(!isPopoutWindow);
  useEscapeToClose(onClose, !isPopoutWindow);

  const nonEmptyCols = useMemo(
    () =>
      worksheet.columns.filter(
        (c) => c.name.trim() !== "" || c.values.some((v) => v.trim() !== "")
      ),
    [worksheet.columns]
  );

  const firstEmptyCol = useMemo(() => {
    const empty = worksheet.columns.find(
      (c) => c.name.trim() === "" && c.values.every((v) => v.trim() === "")
    );
    return empty?.id ?? worksheet.columns[0]?.id ?? "C1";
  }, [worksheet.columns]);

  const secondEmptyCol = useMemo(() => {
    const empties = worksheet.columns.filter(
      (c) => c.name.trim() === "" && c.values.every((v) => v.trim() === "")
    );
    return empties[1]?.id ?? worksheet.columns[1]?.id ?? firstEmptyCol;
  }, [worksheet.columns, firstEmptyCol]);

  // General state
  const [selectedCols, setSelectedCols] = useState<string[]>(() =>
    nonEmptyCols.slice(0, 1).map((c) => c.id)
  );
  const [selectedColsB, setSelectedColsB] = useState<string[]>(() =>
    nonEmptyCols.slice(1, 2).map((c) => c.id)
  );
  const [singleCol, setSingleCol] = useState<string>(nonEmptyCols[0]?.id ?? "C1");
  const [secondCol, setSecondCol] = useState<string>(nonEmptyCols[1]?.id ?? nonEmptyCols[0]?.id ?? "C1");
  const [targetColId, setTargetColId] = useState<string>(firstEmptyCol);
  const [targetColId2, setTargetColId2] = useState<string>(secondEmptyCol);
  const [storeInCol, setStoreInCol] = useState<string>("");

  // Calculator
  const [expr, setExpr] = useState<string>("C1 * 2 + 10");
  const [assignFormula, setAssignFormula] = useState<boolean>(false);

  // Column & Row Statistics
  const [statKind, setStatKind] = useState<string>("mean");
  const [showInOutput, setShowInOutput] = useState<boolean>(true);

  // Standardize
  const [stdMethod, setStdMethod] = useState<
    "zscore" | "subtract_mean" | "divide_sd" | "specify" | "range_0_1" | "range_pm1"
  >("zscore");
  const [subVal, setSubVal] = useState<string>("0");
  const [divVal, setDivVal] = useState<string>("1");

  // Patterned Data
  const [startVal, setStartVal] = useState<string>("1");
  const [endVal, setEndVal] = useState<string>("10");
  const [stepVal, setStepVal] = useState<string>("1");
  const [arbNumsText, setArbNumsText] = useState<string>("1, 2, 5, 10");
  const [textValsText, setTextValsText] = useState<string>("Low, Medium, High");
  const [dateStart, setDateStart] = useState<string>("2026-01-01");
  const [dateEnd, setDateEnd] = useState<string>("2026-01-15");
  const [dateStep, setDateStep] = useState<string>("1");
  const [dateUnit, setDateUnit] = useState<"days" | "weeks" | "months" | "hours">("days");
  const [dateArbText, setDateArbText] = useState<string>("2026-01-01, 2026-02-01, 2026-03-01");
  const [repeatEach, setRepeatEach] = useState<string>("1");
  const [repeatSeq, setRepeatSeq] = useState<string>("1");

  // Mesh Data
  const [xLow, setXLow] = useState<string>("-1");
  const [xHigh, setXHigh] = useState<string>("1");
  const [nxPts, setNxPts] = useState<string>("5");
  const [yLow, setYLow] = useState<string>("-1");
  const [yHigh, setYHigh] = useState<string>("1");
  const [nyPts, setNyPts] = useState<string>("5");

  // Set Base & RNG Seed
  const [baseSeedInput, setBaseSeedInput] = useState<string>(calcSeed !== null ? String(calcSeed) : "");
  const [rngMeta, setRngMeta] = useState<{
    draw_count?: number;
    worker_shared?: boolean;
    persistence_note?: string;
    process_pid?: number;
  } | null>(null);
  const [perRunSeedInput, setPerRunSeedInput] = useState<string>("");

  useEffect(() => {
    let active = true;
    getStat<{
      base_seed: number | null;
      draw_count: number;
      worker_shared: boolean;
      persistence_note?: string;
      process_pid?: number;
    }>("/api/calc/rng-status")
      .then((st) => {
        if (!active) return;
        setRngMeta(st);
        if (st.base_seed !== calcSeed) {
          onSetCalcSeed(st.base_seed);
        }
        setBaseSeedInput(st.base_seed !== null ? String(st.base_seed) : "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [toolId]);
  const [calcFnCategory, setCalcFnCategory] = useState<"All" | "Math & Stats" | "Lag & Shift" | "Date / Time" | "Text">("All");
  const [sampleN, setSampleN] = useState<string>("30");
  const [sampleReplace, setSampleReplace] = useState<boolean>(false);

  // Random Data & Probability Distributions
  const initialRandDist: CalcRandomDistKey = toolId.startsWith("calc-random-")
    ? (toolId.replace("calc-random-", "") as CalcRandomDistKey)
    : "normal";
  const initialProbDist: CalcProbDistKey =
    toolId.startsWith("calc-prob-") && toolId !== "calc-prob-dist"
      ? (toolId.replace("calc-prob-", "") as CalcProbDistKey)
      : "normal";

  const [randDist, setRandDist] = useState<CalcRandomDistKey>(initialRandDist);
  const [probDist, setProbDist] = useState<CalcProbDistKey>(initialProbDist);
  const [distParams, setDistParams] = useState<Record<string, string>>(() =>
    buildDefaultParams(toolId.startsWith("calc-prob-") ? initialProbDist : initialRandDist)
  );
  const [randN, setRandN] = useState<string>("30");
  const [mvnMeans, setMvnMeans] = useState<string>("0, 0");
  const [mvnCov, setMvnCov] = useState<string>("1, 0.4\n0.4, 1");
  const [discVals, setDiscVals] = useState<string>("1, 2, 3, 4");
  const [discProbs, setDiscProbs] = useState<string>("0.1, 0.2, 0.4, 0.3");

  // Prob dist mode
  const [probMode, setProbMode] = useState<"pdf" | "cdf" | "invcdf">("pdf");
  const [probInputKind, setProbInputKind] = useState<"constant" | "column">("constant");
  const [probConstant, setProbConstant] = useState<string>("1");
  const [probPrecision, setProbPrecision] = useState<string>("6");
  const [countMode, setCountMode] = useState<"trials" | "nonevents">("trials");
  const [discInputMode, setDiscInputMode] = useState<"manual" | "columns">("manual");
  const [discValCol, setDiscValCol] = useState<string>(nonEmptyCols[0]?.id ?? "C1");
  const [discProbCol, setDiscProbCol] = useState<string>(nonEmptyCols[1]?.id ?? nonEmptyCols[0]?.id ?? "C1");

  // Resampling
  const [bootStat, setBootStat] = useState<"mean" | "median" | "stdev" | "variance" | "iqr" | "sum">("mean");
  const [nResamples, setNResamples] = useState<string>("1000");
  const [confLevel, setConfLevel] = useState<string>("95");
  const [nullMean, setNullMean] = useState<string>("0");
  const [propEvents, setPropEvents] = useState<string>("14");
  const [propTrials, setPropTrials] = useState<string>("20");
  const [nullProp, setNullProp] = useState<string>("0.5");
  const [altHyp, setAltHyp] = useState<"two-sided" | "greater" | "less">("two-sided");

  // Matrices
  const [matRawText, setMatRawText] = useState<string>("2 1\n1 3");
  const [matRows, setMatRows] = useState<string>("3");
  const [matCols, setMatCols] = useState<string>("3");
  const [matConstVal, setMatConstVal] = useState<string>("1");
  const [matArithOp, setMatArithOp] = useState<"add" | "sub" | "mul" | "scalar_mul">("add");
  const [matScalar, setMatScalar] = useState<string>("2");
  const [matStoreCols, setMatStoreCols] = useState<boolean>(true);
  const [matShowOut, setMatShowOut] = useState<boolean>(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (toolId.startsWith("calc-random-")) {
      const k = toolId.replace("calc-random-", "") as CalcRandomDistKey;
      setRandDist(k);
      setDistParams(buildDefaultParams(k));
    } else if (toolId === "calc-random") {
      setRandDist("normal");
      setDistParams(buildDefaultParams("normal"));
    } else if (toolId.startsWith("calc-prob-") && toolId !== "calc-prob-dist") {
      const k = toolId.replace("calc-prob-", "") as CalcProbDistKey;
      setProbDist(k);
      setDistParams(buildDefaultParams(k));
    }
  }, [toolId]);

  const activeDistKey: CalcRandomDistKey = toolId.startsWith("calc-prob-") ? probDist : randDist;
  const activeDistMeta = useMemo(
    () => CALC_DISTRIBUTIONS.find((d) => d.key === activeDistKey) ?? CALC_DISTRIBUTIONS[1],
    [activeDistKey]
  );

  useEffect(() => {
    setCountMode(activeDistMeta.defaultCountMode ?? "trials");
    if (activeDistMeta.key === "normal" || activeDistMeta.key === "t" || activeDistMeta.key === "laplace" || activeDistMeta.key === "logistic" || activeDistMeta.key === "cauchy" || activeDistMeta.key === "lev" || activeDistMeta.key === "sev") {
      setProbConstant("0");
    } else if (activeDistMeta.key === "beta" || activeDistMeta.key === "uniform") {
      setProbConstant("0.5");
    } else {
      setProbConstant("1");
    }
  }, [activeDistMeta]);

  const toggleCol = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, cid: string) => {
    setList(list.includes(cid) ? list.filter((x) => x !== cid) : [...list, cid]);
  };

  const writeColumnsStartingAt = (
    startId: string,
    colSpecs: { name: string; type: ColumnType; values: string[]; formula?: string }[]
  ) => {
    if (readOnly) {
      throw new Error("Study is finalized/locked: cannot overwrite worksheet columns.");
    }
    const cols: WorksheetColumn[] = worksheet.columns.map((c) => ({ ...c, values: [...c.values] }));
    const foundIdx = cols.findIndex((c) => c.id === startId);
    const startIdx = foundIdx >= 0 ? foundIdx : cols.length;
    while (cols.length < startIdx + colSpecs.length) {
      const nextNum = cols.length + 1;
      cols.push({ id: `C${nextNum}`, name: "", type: "numeric", values: [] });
    }
    const maxLen = Math.max(
      cols.reduce((m, c) => Math.max(m, c.values.length), 0),
      ...colSpecs.map((s) => s.values.length)
    );
    colSpecs.forEach((spec, offset) => {
      const idx = startIdx + offset;
      cols[idx] = {
        ...cols[idx],
        name: spec.name,
        type: spec.type,
        values: spec.values,
        ...(spec.formula !== undefined ? { formula: spec.formula } : {}),
      };
    });
    const normalized = cols.map((c) => {
      const padded = [...c.values];
      while (padded.length < maxLen) padded.push("");
      return { ...c, values: padded };
    });
    onUpdateWorksheet({ ...worksheet, columns: normalized });
  };

  const parseDistParamsNumeric = (): Record<string, unknown> => {
    if (activeDistKey === "mvn") {
      const means = mvnMeans
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);
      const covRows = mvnCov
        .split(/\n+/)
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => r.split(/[\s,;]+/).filter(Boolean).map(Number));
      return { means, cov: covRows };
    }
    if (activeDistKey === "discrete") {
      if (discInputMode === "columns") {
        const vCol = worksheet.columns.find((c) => c.id === discValCol);
        const pCol = worksheet.columns.find((c) => c.id === discProbCol);
        if (!vCol || !pCol) throw new Error("Select both Values and Probabilities columns.");
        const values = trimTrailing(vCol.values).map(Number);
        const probs = trimTrailing(pCol.values).map(Number);
        return { values, probs };
      }
      const values = discVals.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number);
      const probs = discProbs.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number);
      return { values, probs };
    }
    const out: Record<string, unknown> = {};
    for (const p of activeDistMeta.params) {
      const val = Number(distParams[p.key] ?? p.defaultValue);
      if (!Number.isFinite(val)) {
        throw new Error(`Invalid numeric value for ${p.label}.`);
      }
      out[p.key] = val;
    }
    if (activeDistMeta.hasCountMode) {
      out.count_mode = countMode;
    }
    return out;
  };

  const effectiveSeed = (): number | null => {
    // Blank per-run override delegates to the persistent global server PCG64 stream when Set Base is active.
    if (perRunSeedInput.trim() === "") return null;
    const parsed = Number(perRunSeedInput);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new Error("Per-run RNG seed must be a non-negative integer.");
    }
    return parsed;
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const getCol = (id: string) => worksheet.columns.find((c) => c.id === id);

      if (toolId === "calc-set-base") {
        if (baseSeedInput.trim() === "") {
          const st = await postStat<typeof rngMeta>("/api/calc/set-base", { seed: null });
          setRngMeta(st);
          onSetCalcSeed(null);
          onStatus("Cleared session RNG Base (PCG64 stream reset to unseeded OS-entropy draws).");
        } else {
          const s = Number(baseSeedInput);
          if (!Number.isInteger(s) || s < 0) {
            throw new Error("RNG Base must be a non-negative integer.");
          }
          const st = await postStat<typeof rngMeta>("/api/calc/set-base", { seed: s });
          setRngMeta(st);
          onSetCalcSeed(s);
          onStatus(`Set session PCG64 RNG Base seed to ${s} (in-memory worker session stream).`);
        }
        onClose();
        return;
      }

      if (toolId === "calc-expression") {
        const wsActiveLen = Math.max(1, ...worksheet.columns.map((c) => trimTrailing(c.values).length));
        const colMap: Record<string, string[]> = {};
        worksheet.columns.forEach((c) => {
          const sliced = c.values.slice(0, wsActiveLen);
          colMap[c.id] = sliced;
          const trimmed = c.name.trim();
          if (trimmed && !(trimmed in colMap)) {
            colMap[trimmed] = sliced;
          }
        });
        const res = await postStat<{ values: string[]; type?: "numeric" | "text" }>("/api/calc/evaluate", {
          expression: expr,
          columns: colMap,
        });
        writeColumnsStartingAt(targetColId, [
          { name: expr.slice(0, 16), type: res.type === "text" ? "text" : "numeric", values: res.values, formula: assignFormula ? expr : undefined },
        ]);
        onStatus(`Stored expression result in ${targetColId}.`);
      } else if (toolId === "calc-col-stats") {
        const src = getCol(singleCol);
        if (!src) throw new Error("Select an input column.");
        const res = await postStat<Record<string, unknown>>("/api/calc/column-statistics", {
          values: trimTrailing(src.values),
          stat: statKind,
          variable_name: formatColumnDisplay(src),
        });
        if (storeInCol.trim()) {
          const valStr = res.value === null || res.value === undefined ? "*" : String(res.value);
          writeColumnsStartingAt(storeInCol, [{ name: `${statKind}_${src.id}`, type: "numeric", values: [valStr] }]);
        }
        if (showInOutput || !storeInCol.trim()) {
          onAddOutput(`Column Statistics: ${statKind.toUpperCase()} (${formatColumnDisplay(src)})`, "calc-output", res);
        }
        onStatus(`Computed ${statKind} for ${formatColumnDisplay(src)}.`);
      } else if (toolId === "calc-row-stats") {
        if (selectedCols.length === 0) throw new Error("Select at least one input column.");
        const colsData = selectedCols.map((id) => trimTrailing(getCol(id)?.values ?? []));
        const res = await postStat<{ values: string[]; n_rows: number }>("/api/calc/row-statistics", {
          columns: colsData,
          stat: statKind,
        });
        writeColumnsStartingAt(targetColId, [{ name: `Row_${statKind}`, type: "numeric", values: res.values }]);
        onStatus(`Computed row-wise ${statKind} across ${res.n_rows} rows into ${targetColId}.`);
      } else if (toolId === "calc-standardize") {
        if (selectedCols.length === 0) throw new Error("Select at least one numeric column to standardize.");
        const colObjs = selectedCols.map((id) => getCol(id)).filter(Boolean) as WorksheetColumn[];
        const res = await postStat<{ columns: string[][] }>("/api/calc/standardize", {
          columns: colObjs.map((c) => trimTrailing(c.values)),
          column_names: colObjs.map((c) => formatColumnDisplay(c)),
          method: stdMethod,
          subtract_val: Number(subVal),
          divide_val: Number(divVal),
        });
        writeColumnsStartingAt(
          targetColId,
          res.columns.map((vals, i) => ({
            name: `Std_${colObjs[i].name || colObjs[i].id}`,
            type: "numeric" as const,
            values: vals,
          }))
        );
        onStatus(`Standardized ${colObjs.length} column(s) starting at ${targetColId}.`);
      } else if (toolId === "calc-patterned") {
        const res = await postStat<{ values: number[] }>("/api/calc/patterned", {
          start: Number(startVal),
          end: Number(endVal),
          step: Number(stepVal),
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeColumnsStartingAt(targetColId, [{ name: "Pattern", type: "numeric", values: res.values.map(String) }]);
        onStatus(`Generated ${res.values.length} patterned numbers in ${targetColId}.`);
      } else if (toolId === "calc-patterned-arbitrary") {
        const vals = arbNumsText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number);
        const res = await postStat<{ values: number[] }>("/api/calc/patterned-arbitrary", {
          values: vals,
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeColumnsStartingAt(targetColId, [{ name: "ArbPattern", type: "numeric", values: res.values.map(String) }]);
        onStatus(`Generated ${res.values.length} patterned values in ${targetColId}.`);
      } else if (toolId === "calc-patterned-text") {
        const vals = textValsText
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const res = await postStat<{ values: string[] }>("/api/calc/patterned-text", {
          values: vals,
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeColumnsStartingAt(targetColId, [{ name: "TextPattern", type: "text", values: res.values }]);
        onStatus(`Generated ${res.values.length} text values in ${targetColId}.`);
      } else if (toolId === "calc-patterned-date-simple") {
        const res = await postStat<{ values: string[] }>("/api/calc/patterned-date-simple", {
          start_iso: dateStart,
          end_iso: dateEnd,
          step: Number(dateStep),
          unit: dateUnit,
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeColumnsStartingAt(targetColId, [{ name: "DatePattern", type: "text", values: res.values }]);
        onStatus(`Generated ${res.values.length} date/time values in ${targetColId}.`);
      } else if (toolId === "calc-patterned-date-arbitrary") {
        const dates = dateArbText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
        const res = await postStat<{ values: string[] }>("/api/calc/patterned-date-arbitrary", {
          dates_iso: dates,
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeColumnsStartingAt(targetColId, [{ name: "DateArbPattern", type: "text", values: res.values }]);
        onStatus(`Generated ${res.values.length} arbitrary date/time values in ${targetColId}.`);
      } else if (toolId === "calc-mesh") {
        const res = await postStat<{ x: number[]; y: number[]; n_rows: number }>("/api/calc/mesh", {
          x_low: Number(xLow),
          x_high: Number(xHigh),
          nx: Number(nxPts),
          y_low: Number(yLow),
          y_high: Number(yHigh),
          ny: Number(nyPts),
        });
        if (targetColId === targetColId2) throw new Error("Choose two distinct storage columns for X and Y mesh.");
        writeColumnsStartingAt(targetColId, [{ name: "Mesh_X", type: "numeric", values: formatNumList(res.x) }]);
        // Write Y directly into targetColId2 on updated worksheet
        const colsUpdated = worksheet.columns.map((c) => ({ ...c, values: [...c.values] }));
        const applyCol = (cid: string, name: string, vals: string[]) => {
          const i = colsUpdated.findIndex((c) => c.id === cid);
          if (i >= 0) colsUpdated[i] = { ...colsUpdated[i], name, type: "numeric", values: vals };
        };
        applyCol(targetColId, "Mesh_X", formatNumList(res.x));
        applyCol(targetColId2, "Mesh_Y", formatNumList(res.y));
        const maxLen = Math.max(...colsUpdated.map((c) => c.values.length));
        onUpdateWorksheet({
          ...worksheet,
          columns: colsUpdated.map((c) => {
            const p = [...c.values];
            while (p.length < maxLen) p.push("");
            return { ...c, values: p };
          }),
        });
        onStatus(`Generated ${res.n_rows} mesh coordinates into ${targetColId} & ${targetColId2}.`);
      } else if (toolId === "calc-indicator") {
        const src = getCol(singleCol);
        if (!src) throw new Error("Select a variable column.");
        const res = await postStat<{ indicators: { level: string; name: string; values: number[] }[] }>(
          "/api/calc/indicator",
          { values: trimTrailing(src.values), column_name: src.name || src.id }
        );
        writeColumnsStartingAt(
          targetColId,
          res.indicators.map((ind) => ({
            name: ind.name,
            type: "numeric" as const,
            values: ind.values.map(String),
          }))
        );
        onStatus(`Created ${res.indicators.length} indicator column(s) starting at ${targetColId}.`);
      } else if (toolId === "calc-sample-columns") {
        if (selectedCols.length === 0) throw new Error("Select at least one column to sample from.");
        const colObjs = selectedCols.map((id) => getCol(id)).filter(Boolean) as WorksheetColumn[];
        const res = await postStat<{ n: number; columns: string[][] }>("/api/calc/sample-columns", {
          columns: colObjs.map((c) => trimTrailing(c.values)),
          n: Number(sampleN),
          replace: sampleReplace,
          seed: effectiveSeed(),
        });
        writeColumnsStartingAt(
          targetColId,
          res.columns.map((vals, i) => ({
            name: `Samp_${colObjs[i].name || colObjs[i].id}`,
            type: colObjs[i].type,
            values: vals,
          }))
        );
        onStatus(`Sampled ${res.n} row(s) into ${res.columns.length} column(s) starting at ${targetColId}.`);
      } else if (toolId === "calc-random" || toolId.startsWith("calc-random-")) {
        const params = parseDistParamsNumeric();
        const res = await postStat<{ columns: number[][] }>("/api/calc/random-dist", {
          n: Number(randN),
          distribution: randDist,
          params,
          seed: effectiveSeed(),
        });
        writeColumnsStartingAt(
          targetColId,
          res.columns.map((col, idx) => ({
            name: res.columns.length > 1 ? `${activeDistMeta.label}_${idx + 1}` : activeDistMeta.label,
            type: "numeric" as const,
            values: formatNumList(col),
          }))
        );
        onStatus(`Generated ${randN} ${activeDistMeta.label} random sample(s) starting at ${targetColId}.`);
      } else if (toolId === "calc-resample-boot-1sample") {
        const src = getCol(singleCol);
        if (!src) throw new Error("Select sample column.");
        const res = await postStat<Record<string, unknown>>("/api/calc/resample/boot-1sample", {
          values: trimTrailing(src.values),
          stat: bootStat,
          n_boot: Number(nResamples),
          confidence: Number(confLevel) / 100,
          seed: effectiveSeed(),
          variable_name: formatColumnDisplay(src),
        });
        onAddOutput(`Bootstrap 1-Sample (${bootStat}): ${formatColumnDisplay(src)}`, "calc-output", res);
      } else if (toolId === "calc-resample-boot-2sample") {
        const c1 = getCol(singleCol);
        const c2 = getCol(secondCol);
        if (!c1 || !c2) throw new Error("Select both Sample 1 and Sample 2 columns.");
        const res = await postStat<Record<string, unknown>>("/api/calc/resample/boot-2sample", {
          values1: trimTrailing(c1.values),
          values2: trimTrailing(c2.values),
          n_boot: Number(nResamples),
          confidence: Number(confLevel) / 100,
          seed: effectiveSeed(),
          name1: formatColumnDisplay(c1),
          name2: formatColumnDisplay(c2),
        });
        onAddOutput(
          `Bootstrap 2-Sample Means (${formatColumnDisplay(c1)} - ${formatColumnDisplay(c2)})`,
          "calc-output",
          res
        );
      } else if (toolId === "calc-resample-rand-1mean") {
        const src = getCol(singleCol);
        if (!src) throw new Error("Select sample column.");
        const res = await postStat<Record<string, unknown>>("/api/calc/resample/rand-1mean", {
          values: trimTrailing(src.values),
          null_mean: Number(nullMean),
          n_perm: Number(nResamples),
          alternative: altHyp,
          seed: effectiveSeed(),
          variable_name: formatColumnDisplay(src),
        });
        onAddOutput(`Randomization Test 1-Sample Mean: ${formatColumnDisplay(src)}`, "calc-output", res);
      } else if (toolId === "calc-resample-rand-1prop") {
        const res = await postStat<Record<string, unknown>>("/api/calc/resample/rand-1prop", {
          events: Number(propEvents),
          trials: Number(propTrials),
          null_p: Number(nullProp),
          n_sim: Number(nResamples),
          alternative: altHyp,
          seed: effectiveSeed(),
        });
        onAddOutput(`Randomization Test 1-Sample Proportion`, "calc-output", res);
      } else if (toolId === "calc-resample-rand-2means") {
        const c1 = getCol(singleCol);
        const c2 = getCol(secondCol);
        if (!c1 || !c2) throw new Error("Select both Sample 1 and Sample 2 columns.");
        const res = await postStat<Record<string, unknown>>("/api/calc/resample/rand-2means", {
          values1: trimTrailing(c1.values),
          values2: trimTrailing(c2.values),
          n_perm: Number(nResamples),
          alternative: altHyp,
          seed: effectiveSeed(),
          name1: formatColumnDisplay(c1),
          name2: formatColumnDisplay(c2),
        });
        onAddOutput(
          `Randomization Test 2-Sample Means (${formatColumnDisplay(c1)} - ${formatColumnDisplay(c2)})`,
          "calc-output",
          res
        );
      } else if (toolId === "calc-prob-dist" || toolId.startsWith("calc-prob-")) {
        const params = parseDistParamsNumeric();
        const precNum = Math.max(1, Math.min(12, Math.round(Number(probPrecision) || 6)));
        const body: Record<string, unknown> = {
          distribution: probDist,
          func_mode: probMode,
          params,
          precision: precNum,
        };
        if (probInputKind === "constant") {
          const val = Number(probConstant);
          if (!Number.isFinite(val)) throw new Error("Enter a valid numeric input constant.");
          body.input_constant = val;
        } else {
          const src = getCol(singleCol);
          if (!src) throw new Error("Select an input column.");
          body.values = trimTrailing(src.values);
        }
        const res = await postStat<Record<string, unknown> & { description: string; values: string[] }>(
          "/api/calc/prob-dist",
          body
        );
        if (storeInCol.trim()) {
          writeColumnsStartingAt(storeInCol, [
            { name: `${probMode.toUpperCase()}_${probDist}`, type: "numeric", values: res.values },
          ]);
        }
        onAddOutput(`${res.mode_label}: ${res.description}`, "calc-output", res);
      } else if (toolId.startsWith("calc-matrix-")) {
        let res: Record<string, unknown> & { columns: number[][]; op?: string };
        if (toolId === "calc-matrix-import") {
          res = await postStat("/api/calc/matrix/import", { raw_text: matRawText });
        } else if (toolId === "calc-matrix-constant") {
          res = await postStat("/api/calc/matrix/constant", {
            rows: Number(matRows),
            cols: Number(matCols),
            value: Number(matConstVal),
          });
        } else if (toolId === "calc-matrix-arithmetic") {
          if (selectedCols.length === 0) throw new Error("Select Matrix A columns.");
          const colsA = selectedCols.map((id) => trimTrailing(getCol(id)?.values ?? []));
          const colsB =
            matArithOp === "scalar_mul"
              ? null
              : selectedColsB.map((id) => trimTrailing(getCol(id)?.values ?? []));
          res = await postStat("/api/calc/matrix/arithmetic", {
            columns_a: colsA,
            op: matArithOp,
            columns_b: colsB,
            scalar: Number(matScalar),
          });
        } else {
          if (selectedCols.length === 0) throw new Error("Select matrix columns.");
          const colsData = selectedCols.map((id) => trimTrailing(getCol(id)?.values ?? []));
          const endpoint =
            toolId === "calc-matrix-transpose"
              ? "/api/calc/matrix/transpose"
              : toolId === "calc-matrix-invert"
                ? "/api/calc/matrix/invert"
                : toolId === "calc-matrix-diagonal"
                  ? "/api/calc/matrix/diagonal"
                  : "/api/calc/matrix/eigen";
          res = await postStat(endpoint, { columns: colsData });
        }

        if (matStoreCols && Array.isArray(res.columns) && res.columns.length > 0) {
          const isEigen = toolId === "calc-matrix-eigen";
          writeColumnsStartingAt(
            targetColId,
            res.columns.map((col, idx) => ({
              name: isEigen ? (idx === 0 ? "Eigenvalue" : `EigVec_${idx}`) : `M_${idx + 1}`,
              type: "numeric" as const,
              values: formatNumList(col, 8),
            }))
          );
        }
        if (matShowOut || !matStoreCols) {
          onAddOutput(
            typeof res.op === "string" ? `Matrix: ${res.op}` : "Matrix: Eigen Analysis",
            "calc-output",
            res
          );
        }
        onStatus("Matrix computation complete.");
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calculation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderTargetColSelect = (label: string, val: string, setVal: (v: string) => void, allowEmpty = false) => (
    <div className="field-row">
      <label>{label}</label>
      <select className="mt-select" value={val} onChange={(e) => setVal(e.target.value)}>
        {allowEmpty && <option value="">(Do not store in worksheet)</option>}
        {worksheet.columns.map((c) => (
          <option key={c.id} value={c.id}>
            {formatColumnDisplay(c)}
          </option>
        ))}
      </select>
    </div>
  );

  const renderSingleColSelect = (label: string, val: string, setVal: (v: string) => void) => (
    <div className="field-row">
      <label>{label}</label>
      <select className="mt-select" value={val} onChange={(e) => setVal(e.target.value)}>
        {nonEmptyCols.length === 0 && <option value="">(No populated columns)</option>}
        {nonEmptyCols.map((c) => (
          <option key={c.id} value={c.id}>
            {formatColumnDisplay(c)}
          </option>
        ))}
      </select>
    </div>
  );

  const renderMultiColListbox = (
    title: string,
    selected: string[],
    setSelected: React.Dispatch<React.SetStateAction<string[]>>
  ) => (
    <div>
      <div className="panel-title">{title}</div>
      <div className="col-listbox" style={{ maxHeight: 200 }}>
        {nonEmptyCols.length === 0 ? (
          <div style={{ padding: 10, fontSize: 12, color: "var(--mt-text-muted)" }}>
            Enter data in worksheet first.
          </div>
        ) : (
          nonEmptyCols.map((c) => (
            <div
              key={c.id}
              className={`col-listbox-item ${selected.includes(c.id) ? "active" : ""}`}
              onClick={() => toggleCol(selected, setSelected, c.id)}
            >
              <span>{formatColumnDisplay(c)}</span>
              <span>{c.type === "numeric" ? "#" : "T"}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const renderDistParamInputs = () => (
    <>
      {activeDistKey === "mvn" ? (
        <div style={{ display: "grid", gap: 8 }}>
          <div className="field-row">
            <label>Mean vector (comma-separated, k values):</label>
            <input className="mt-input" value={mvnMeans} onChange={(e) => setMvnMeans(e.target.value)} />
          </div>
          <div className="field-row">
            <label>Covariance matrix (k rows, symmetric positive semidefinite):</label>
            <textarea
              className="mt-input"
              rows={3}
              value={mvnCov}
              onChange={(e) => setMvnCov(e.target.value)}
              style={{ fontFamily: "monospace" }}
            />
          </div>
        </div>
      ) : activeDistKey === "discrete" ? (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", gap: 14, fontSize: 12 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
              <input
                type="radio"
                name="discSource"
                checked={discInputMode === "columns"}
                onChange={() => setDiscInputMode("columns")}
              />
              From worksheet columns (Values in / Probabilities in)
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
              <input
                type="radio"
                name="discSource"
                checked={discInputMode === "manual"}
                onChange={() => setDiscInputMode("manual")}
              />
              Enter values &amp; probabilities inline
            </label>
          </div>
          {discInputMode === "columns" ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {renderSingleColSelect("Values in:", discValCol, setDiscValCol)}
              {renderSingleColSelect("Probabilities in:", discProbCol, setDiscProbCol)}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div className="field-row">
                <label>Values (comma-separated):</label>
                <input className="mt-input" value={discVals} onChange={(e) => setDiscVals(e.target.value)} />
              </div>
              <div className="field-row">
                <label>Probabilities (sum = 1.0):</label>
                <input className="mt-input" value={discProbs} onChange={(e) => setDiscProbs(e.target.value)} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {activeDistMeta.params.map((p) => (
              <div key={p.key} className="field-row">
                <label>{p.label}:</label>
                <input
                  type="number"
                  step={p.step ?? "any"}
                  className="mt-input"
                  value={distParams[p.key] ?? String(p.defaultValue)}
                  onChange={(e) => setDistParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          {activeDistMeta.hasCountMode && (
            <div style={{ display: "flex", gap: 16, fontSize: 12, alignItems: "center", paddingTop: 2 }}>
              <span style={{ fontWeight: 600, color: "var(--mt-text-muted)" }}>Model:</span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input
                  type="radio"
                  name="countMode"
                  checked={countMode === "trials"}
                  onChange={() => setCountMode("trials")}
                />
                {activeDistKey === "geometric"
                  ? "Total number of trials (X ≥ 1)"
                  : "Total number of trials (X ≥ r)"}
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input
                  type="radio"
                  name="countMode"
                  checked={countMode === "nonevents"}
                  onChange={() => setCountMode("nonevents")}
                />
                Number of non-events / failures (X ≥ 0)
              </label>
            </div>
          )}
        </div>
      )}
    </>
  );

  const needsSeedInput =
    toolId === "calc-sample-columns" ||
    toolId === "calc-random" ||
    toolId.startsWith("calc-random-") ||
    toolId.startsWith("calc-resample-");

  const dialogInner = (
    <div
      className="mt-dialog"
      style={{ width: isPopoutWindow ? "100%" : 720, maxWidth: "96vw", ...(isPopoutWindow ? {} : dragStyle) }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className={`mt-dialog-header ${isPopoutWindow ? "" : "draggable-dialog-header"}`}
        onMouseDown={isPopoutWindow ? undefined : onHeaderMouseDown}
      >
        <span>{getDialogTitle(toolId)}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {calcSeed !== null && (
            <span className="pill" style={{ fontSize: 10 }}>
              Seed: {calcSeed}
            </span>
          )}
          {!isPopoutWindow && onPopoutWindow && (
            <button
              type="button"
              onClick={onPopoutWindow}
              title="Open in separate movable window"
              style={{
                background: "rgba(255,255,255,0.16)",
                border: "1px solid rgba(255,255,255,0.28)",
                color: "#fff",
                borderRadius: 4,
                padding: "2px 8px",
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Pop Out
            </button>
          )}
          {!isPopoutWindow && (
            <button
              type="button"
              onClick={onClose}
              style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 15 }}
            >
              ×
            </button>
          )}
        </span>
      </div>

      <form onSubmit={handleRun}>
        <div className="mt-dialog-body" style={{ gridTemplateColumns: "1fr", gap: 10 }}>
          {readOnly && !isReadOnlyCalcTool(toolId) && (
            <div style={{ padding: "8px 10px", background: "#FEF3C7", border: "1px solid #F59E0B", borderRadius: 6, fontSize: 12, color: "#92400E" }}>
              Study is finalized/locked: worksheet columns cannot be modified.
            </div>
          )}

          {/* CALCULATOR */}
          {toolId === "calc-expression" && (
            <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 12 }}>
              <div>
                <div className="panel-title">Columns (double-click)</div>
                <div className="col-listbox" style={{ maxHeight: 240 }}>
                  {worksheet.columns.map((c) => (
                    <div
                      key={c.id}
                      className="col-listbox-item"
                      onDoubleClick={() => {
                        const nm = c.name.trim();
                        const token = !nm
                          ? c.id
                          : /^[A-Za-z_][A-Za-z0-9_]*$/.test(nm)
                            ? nm
                            : `'${nm}'`;
                        setExpr((prev) => `${prev ? prev + " " : ""}${token}`);
                      }}
                    >
                      <span>{formatColumnDisplay(c)}</span>
                      <span>{c.type === "numeric" ? "#" : "T"}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {renderTargetColSelect("Store result in variable:", targetColId, setTargetColId)}
                <div className="field-row">
                  <label>Expression:</label>
                  <input className="mt-input" value={expr} onChange={(e) => setExpr(e.target.value)} />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <input type="checkbox" checked={assignFormula} onChange={(e) => setAssignFormula(e.target.checked)} />
                  Assign as a formula (auto-recalculates when source columns change)
                </label>
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                    <div className="panel-title" style={{ marginBottom: 0 }}>Functions Catalog (click to insert)</div>
                    <select
                      className="mt-select"
                      style={{ maxWidth: 160, fontSize: 11.5, padding: "2px 6px" }}
                      value={calcFnCategory}
                      onChange={(e) => setCalcFnCategory(e.target.value as any)}
                    >
                      <option value="All">All Categories</option>
                      <option value="Math & Stats">Math &amp; Stats</option>
                      <option value="Lag & Shift">Lag &amp; Shift</option>
                      <option value="Date / Time">Date / Time</option>
                      <option value="Text">Text</option>
                    </select>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxHeight: 140, overflowY: "auto" }}>
                    {CALC_CATALOG.filter((fn) => calcFnCategory === "All" || fn.category === calcFnCategory).map((fn) => (
                      <button
                        key={fn.name}
                        type="button"
                        className="tool-btn compact"
                        title={`${fn.category}: ${fn.template} — ${fn.hint}`}
                        onClick={() => setExpr((prev) => `${prev ? prev + " " : ""}${fn.template}`)}
                      >
                        {fn.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COLUMN STATISTICS */}
          {toolId === "calc-col-stats" && (
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field-row">
                  <label>Statistic:</label>
                  <select className="mt-select" value={statKind} onChange={(e) => setStatKind(e.target.value)}>
                    {STAT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                {renderSingleColSelect("Input variable:", singleCol, setSingleCol)}
              </div>
              {renderTargetColSelect("Store result in (optional):", storeInCol, setStoreInCol, true)}
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={showInOutput} onChange={(e) => setShowInOutput(e.target.checked)} />
                Display statistic card in Session Output
              </label>
            </div>
          )}

          {/* ROW STATISTICS */}
          {toolId === "calc-row-stats" && (
            <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 12 }}>
              {renderMultiColListbox("Input variables:", selectedCols, setSelectedCols)}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="field-row">
                  <label>Statistic:</label>
                  <select className="mt-select" value={statKind} onChange={(e) => setStatKind(e.target.value)}>
                    {STAT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                {renderTargetColSelect("Store result in:", targetColId, setTargetColId)}
              </div>
            </div>
          )}

          {/* STANDARDIZE */}
          {toolId === "calc-standardize" && (
            <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 12 }}>
              {renderMultiColListbox("Input column(s):", selectedCols, setSelectedCols)}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {renderTargetColSelect("Store standardized results starting at:", targetColId, setTargetColId)}
                <div className="field-row">
                  <label>Method:</label>
                  <select className="mt-select" value={stdMethod} onChange={(e) => setStdMethod(e.target.value as any)}>
                    <option value="zscore">Subtract mean and divide by StDev (Z-Score)</option>
                    <option value="subtract_mean">Subtract mean (Center)</option>
                    <option value="divide_sd">Divide by standard deviation</option>
                    <option value="specify">Subtract specified constant and divide by constant</option>
                    <option value="range_0_1">Make range [0, 1] (Min-Max scaling)</option>
                    <option value="range_pm1">Make range [-1, 1]</option>
                  </select>
                </div>
                {stdMethod === "specify" && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div className="field-row"><label>Subtract (a):</label><input className="mt-input" value={subVal} onChange={(e) => setSubVal(e.target.value)} /></div>
                    <div className="field-row"><label>Divide by (b):</label><input className="mt-input" value={divVal} onChange={(e) => setDivVal(e.target.value)} /></div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAKE PATTERNED DATA (5 SUB-TOOLS) */}
          {toolId.startsWith("calc-patterned") && (
            <div style={{ display: "grid", gap: 10 }}>
              {renderTargetColSelect("Store patterned data in:", targetColId, setTargetColId)}
              {toolId === "calc-patterned" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>From first value:</label><input className="mt-input" value={startVal} onChange={(e) => setStartVal(e.target.value)} /></div>
                  <div className="field-row"><label>To last value:</label><input className="mt-input" value={endVal} onChange={(e) => setEndVal(e.target.value)} /></div>
                  <div className="field-row"><label>In steps of:</label><input className="mt-input" value={stepVal} onChange={(e) => setStepVal(e.target.value)} /></div>
                </div>
              )}
              {toolId === "calc-patterned-arbitrary" && (
                <div className="field-row">
                  <label>Arbitrary set of numbers (space or comma separated):</label>
                  <input className="mt-input" value={arbNumsText} onChange={(e) => setArbNumsText(e.target.value)} />
                </div>
              )}
              {toolId === "calc-patterned-text" && (
                <div className="field-row">
                  <label>Text values (comma or newline separated):</label>
                  <textarea className="mt-input" rows={3} value={textValsText} onChange={(e) => setTextValsText(e.target.value)} />
                </div>
              )}
              {toolId === "calc-patterned-date-simple" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Start date/time (ISO):</label><input className="mt-input" value={dateStart} onChange={(e) => setDateStart(e.target.value)} placeholder="2026-01-01" /></div>
                  <div className="field-row"><label>End date/time (ISO):</label><input className="mt-input" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} placeholder="2026-01-15" /></div>
                  <div className="field-row"><label>Step:</label><input className="mt-input" value={dateStep} onChange={(e) => setDateStep(e.target.value)} /></div>
                  <div className="field-row">
                    <label>Unit:</label>
                    <select className="mt-select" value={dateUnit} onChange={(e) => setDateUnit(e.target.value as any)}>
                      <option value="days">Days</option>
                      <option value="weeks">Weeks</option>
                      <option value="months">Months</option>
                      <option value="hours">Hours</option>
                    </select>
                  </div>
                </div>
              )}
              {toolId === "calc-patterned-date-arbitrary" && (
                <div className="field-row">
                  <label>Arbitrary date/time values (ISO strings, comma/newline separated):</label>
                  <textarea className="mt-input" rows={3} value={dateArbText} onChange={(e) => setDateArbText(e.target.value)} />
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="field-row"><label>Number of times to list each value:</label><input className="mt-input" value={repeatEach} onChange={(e) => setRepeatEach(e.target.value)} /></div>
                <div className="field-row"><label>Number of times to list whole sequence:</label><input className="mt-input" value={repeatSeq} onChange={(e) => setRepeatSeq(e.target.value)} /></div>
              </div>
              <div style={{ fontSize: 11, color: "var(--mt-text-muted)" }}>
                Available Patterned Data modes: {PATTERNED_MENU_ITEMS.map((m) => m.label.replace("...", "")).join(" • ")}
              </div>
            </div>
          )}

          {/* MAKE MESH DATA */}
          {toolId === "calc-mesh" && (
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div style={{ padding: 8, border: "1px solid var(--mt-border)", borderRadius: 6, display: "grid", gap: 6 }}>
                  <div className="panel-title">X Axis Mesh Variable</div>
                  {renderTargetColSelect("Store X in:", targetColId, setTargetColId)}
                  <div className="field-row"><label>Low:</label><input className="mt-input" value={xLow} onChange={(e) => setXLow(e.target.value)} /></div>
                  <div className="field-row"><label>High:</label><input className="mt-input" value={xHigh} onChange={(e) => setXHigh(e.target.value)} /></div>
                  <div className="field-row"><label>Number of points:</label><input className="mt-input" value={nxPts} onChange={(e) => setNxPts(e.target.value)} /></div>
                </div>
                <div style={{ padding: 8, border: "1px solid var(--mt-border)", borderRadius: 6, display: "grid", gap: 6 }}>
                  <div className="panel-title">Y Axis Mesh Variable</div>
                  {renderTargetColSelect("Store Y in:", targetColId2, setTargetColId2)}
                  <div className="field-row"><label>Low:</label><input className="mt-input" value={yLow} onChange={(e) => setYLow(e.target.value)} /></div>
                  <div className="field-row"><label>High:</label><input className="mt-input" value={yHigh} onChange={(e) => setYHigh(e.target.value)} /></div>
                  <div className="field-row"><label>Number of points:</label><input className="mt-input" value={nyPts} onChange={(e) => setNyPts(e.target.value)} /></div>
                </div>
              </div>
            </div>
          )}

          {/* MAKE INDICATOR VARIABLES */}
          {toolId === "calc-indicator" && (
            <div style={{ display: "grid", gap: 10 }}>
              {renderSingleColSelect("Indicator variables for column:", singleCol, setSingleCol)}
              {renderTargetColSelect("Store indicator variables starting at column:", targetColId, setTargetColId)}
              <div style={{ fontSize: 11.5, color: "var(--mt-text-muted)" }}>
                Generates one binary (0/1) column per distinct non-missing category level in ascending order.
              </div>
            </div>
          )}

          {/* SET BASE */}
          {toolId === "calc-set-base" && (
            <div style={{ display: "grid", gap: 8 }}>
              <div className="field-row">
                <label>Base for random number generator (integer ≥ 0, or leave blank for random):</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="mt-input"
                  value={baseSeedInput}
                  onChange={(e) => setBaseSeedInput(e.target.value)}
                  placeholder="e.g. 42"
                />
              </div>
              <div style={{ fontSize: 11.5, color: "var(--mt-text-muted)", display: "grid", gap: 4 }}>
                <span>
                  Seeds Random Data, Sampling, and Resampling draws sequentially per worker session using spawned PCG64 child streams.
                </span>
                <span>
                  {rngMeta?.persistence_note ??
                    "Note: Set Base streams are session-scoped in memory on the active worker and reset on server restart or container sleep. Use an explicit Per-Run Seed for cross-worker or restart-proof reproducibility."}
                </span>
                {rngMeta && (
                  <span>
                    Active stream draws in session: <strong>{rngMeta.draw_count ?? 0}</strong> • Worker-shared: <strong>{rngMeta.worker_shared ? "Yes" : "No"}</strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* SAMPLE FROM COLUMNS */}
          {toolId === "calc-sample-columns" && (
            <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 12 }}>
              {renderMultiColListbox("Sample from columns:", selectedCols, setSelectedCols)}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="field-row"><label>Number of rows to sample:</label><input className="mt-input" value={sampleN} onChange={(e) => setSampleN(e.target.value)} /></div>
                {renderTargetColSelect("Store samples starting at:", targetColId, setTargetColId)}
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <input type="checkbox" checked={sampleReplace} onChange={(e) => setSampleReplace(e.target.checked)} />
                  Sample with replacement
                </label>
              </div>
            </div>
          )}

          {/* RANDOM DATA (ALL 26 DISTRIBUTIONS) */}
          {(toolId === "calc-random" || toolId.startsWith("calc-random-")) && (
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="field-row">
                  <label>Distribution:</label>
                  <select
                    className="mt-select"
                    value={randDist}
                    onChange={(e) => {
                      const next = e.target.value as CalcRandomDistKey;
                      setRandDist(next);
                      setDistParams(buildDefaultParams(next));
                    }}
                  >
                    {CALC_DISTRIBUTIONS.map((d) => (
                      <option key={d.key} value={d.key}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field-row">
                  <label>Number of rows to generate:</label>
                  <input type="number" min={1} max={100000} className="mt-input" value={randN} onChange={(e) => setRandN(e.target.value)} />
                </div>
              </div>
              {renderTargetColSelect("Store in column(s) starting at:", targetColId, setTargetColId)}
              {renderDistParamInputs()}
            </div>
          )}

          {/* RESAMPLING (5 SUB-TOOLS) */}
          {toolId.startsWith("calc-resample-") && (
            <div style={{ display: "grid", gap: 10 }}>
              {toolId === "calc-resample-boot-1sample" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {renderSingleColSelect("Sample variable:", singleCol, setSingleCol)}
                  <div className="field-row">
                    <label>Statistic / Function:</label>
                    <select className="mt-select" value={bootStat} onChange={(e) => setBootStat(e.target.value as any)}>
                      <option value="mean">Mean</option>
                      <option value="median">Median</option>
                      <option value="stdev">Standard deviation</option>
                      <option value="variance">Variance</option>
                      <option value="iqr">Interquartile range (IQR)</option>
                      <option value="sum">Sum</option>
                    </select>
                  </div>
                </div>
              )}
              {(toolId === "calc-resample-boot-2sample" || toolId === "calc-resample-rand-2means") && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {renderSingleColSelect("Sample 1:", singleCol, setSingleCol)}
                  {renderSingleColSelect("Sample 2:", secondCol, setSecondCol)}
                </div>
              )}
              {toolId === "calc-resample-rand-1mean" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {renderSingleColSelect("Sample variable:", singleCol, setSingleCol)}
                  <div className="field-row"><label>Hypothesized mean (μ₀):</label><input className="mt-input" value={nullMean} onChange={(e) => setNullMean(e.target.value)} /></div>
                </div>
              )}
              {toolId === "calc-resample-rand-1prop" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Events (X):</label><input className="mt-input" value={propEvents} onChange={(e) => setPropEvents(e.target.value)} /></div>
                  <div className="field-row"><label>Trials (n):</label><input className="mt-input" value={propTrials} onChange={(e) => setPropTrials(e.target.value)} /></div>
                  <div className="field-row"><label>Hypothesized p₀:</label><input className="mt-input" value={nullProp} onChange={(e) => setNullProp(e.target.value)} /></div>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="field-row">
                  <label>Number of resamples:</label>
                  <input type="number" min={100} max={20000} className="mt-input" value={nResamples} onChange={(e) => setNResamples(e.target.value)} />
                </div>
                {toolId.includes("boot") ? (
                  <div className="field-row">
                    <label>Confidence level (%):</label>
                    <input type="number" min={50} max={99.9} step="0.1" className="mt-input" value={confLevel} onChange={(e) => setConfLevel(e.target.value)} />
                  </div>
                ) : (
                  <div className="field-row">
                    <label>Alternative hypothesis:</label>
                    <select className="mt-select" value={altHyp} onChange={(e) => setAltHyp(e.target.value as any)}>
                      <option value="two-sided">Not equal (Two-sided)</option>
                      <option value="greater">Greater than (&gt;)</option>
                      <option value="less">Less than (&lt;)</option>
                    </select>
                  </div>
                )}
              </div>
              <div style={{ fontSize: 11, color: "var(--mt-text-muted)" }}>
                Resampling methods: {RESAMPLING_MENU_ITEMS.map((r) => r.label.replace("...", "")).join(" • ")}
              </div>
            </div>
          )}

          {/* PROBABILITY DISTRIBUTIONS (PDF / CDF / INVCDF) */}
          {(toolId === "calc-prob-dist" || toolId.startsWith("calc-prob-")) && (
            <div style={{ display: "grid", gap: 10 }}>
              <div className="field-row">
                <label>Distribution:</label>
                <select
                  className="mt-select"
                  value={probDist}
                  onChange={(e) => {
                    const next = e.target.value as CalcProbDistKey;
                    setProbDist(next);
                    setDistParams(buildDefaultParams(next));
                  }}
                >
                  {PROB_DISTRIBUTIONS.map((d) => (
                    <option key={d.key} value={d.key}>{d.label}</option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                  padding: "8px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--mt-border)",
                  background: "var(--mt-surface-alt)",
                  fontSize: 12,
                }}
              >
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="radio" name="probMode" checked={probMode === "pdf"} onChange={() => setProbMode("pdf")} />
                  <span>
                    {activeDistMeta.isDiscrete
                      ? "Probability — P(X = x)"
                      : "Probability density — f(x)"}
                  </span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="radio" name="probMode" checked={probMode === "cdf"} onChange={() => setProbMode("cdf")} />
                  <span>Cumulative probability — P(X ≤ x)</span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="radio" name="probMode" checked={probMode === "invcdf"} onChange={() => setProbMode("invcdf")} />
                  <span>Inverse cumulative probability — Quantile for P(X ≤ x)</span>
                </label>
              </div>

              {renderDistParamInputs()}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--mt-border)",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="probInputKind"
                      checked={probInputKind === "column"}
                      onChange={() => setProbInputKind("column")}
                    />
                    Input column
                  </label>
                  <select
                    className="mt-select"
                    disabled={probInputKind !== "column"}
                    value={singleCol}
                    onChange={(e) => setSingleCol(e.target.value)}
                  >
                    {nonEmptyCols.length === 0 && <option value="">(No populated columns)</option>}
                    {nonEmptyCols.map((c) => (
                      <option key={c.id} value={c.id}>
                        {formatColumnDisplay(c)}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="probInputKind"
                      checked={probInputKind === "constant"}
                      onChange={() => setProbInputKind("constant")}
                    />
                    {probMode === "invcdf" ? "Input constant (Probability 0..1)" : "Input constant"}
                  </label>
                  <input
                    className="mt-input"
                    disabled={probInputKind !== "constant"}
                    value={probConstant}
                    onChange={(e) => setProbConstant(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 10, alignItems: "end" }}>
                <div>{renderTargetColSelect("Optional storage:", storeInCol, setStoreInCol, true)}</div>
                <div className="field-row">
                  <label>Output precision:</label>
                  <select className="mt-select" value={probPrecision} onChange={(e) => setProbPrecision(e.target.value)}>
                    <option value="4">4 decimals</option>
                    <option value="6">6 decimals</option>
                    <option value="8">8 decimals</option>
                    <option value="10">10 decimals</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* MATRICES (7 SUB-TOOLS) */}
          {toolId.startsWith("calc-matrix-") && (
            <div style={{ display: "grid", gap: 10 }}>
              {toolId === "calc-matrix-import" && (
                <div className="field-row">
                  <label>Numeric grid (rows by line; cells separated by spaces, tabs, or commas):</label>
                  <textarea
                    className="mt-input"
                    rows={5}
                    style={{ fontFamily: "monospace" }}
                    value={matRawText}
                    onChange={(e) => setMatRawText(e.target.value)}
                  />
                </div>
              )}

              {toolId === "calc-matrix-constant" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Number of rows:</label><input className="mt-input" value={matRows} onChange={(e) => setMatRows(e.target.value)} /></div>
                  <div className="field-row"><label>Number of columns:</label><input className="mt-input" value={matCols} onChange={(e) => setMatCols(e.target.value)} /></div>
                  <div className="field-row"><label>Constant value:</label><input className="mt-input" value={matConstVal} onChange={(e) => setMatConstVal(e.target.value)} /></div>
                </div>
              )}

              {toolId === "calc-matrix-arithmetic" && (
                <div style={{ display: "grid", gap: 8 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div className="field-row">
                      <label>Operation:</label>
                      <select className="mt-select" value={matArithOp} onChange={(e) => setMatArithOp(e.target.value as any)}>
                        <option value="add">Add (A + B)</option>
                        <option value="sub">Subtract (A − B)</option>
                        <option value="mul">Multiply (A × B)</option>
                        <option value="scalar_mul">Scalar Multiply (k × A)</option>
                      </select>
                    </div>
                    {matArithOp === "scalar_mul" && (
                      <div className="field-row">
                        <label>Scalar multiplier (k):</label>
                        <input className="mt-input" value={matScalar} onChange={(e) => setMatScalar(e.target.value)} />
                      </div>
                    )}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: matArithOp === "scalar_mul" ? "1fr" : "1fr 1fr", gap: 10 }}>
                    {renderMultiColListbox("Matrix A columns:", selectedCols, setSelectedCols)}
                    {matArithOp !== "scalar_mul" && renderMultiColListbox("Matrix B columns:", selectedColsB, setSelectedColsB)}
                  </div>
                </div>
              )}

              {(toolId === "calc-matrix-transpose" ||
                toolId === "calc-matrix-invert" ||
                toolId === "calc-matrix-diagonal" ||
                toolId === "calc-matrix-eigen") &&
                renderMultiColListbox("Matrix columns (each worksheet column = matrix column):", selectedCols, setSelectedCols)}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "center" }}>
                {renderTargetColSelect("Store output matrix starting at:", targetColId, setTargetColId)}
                <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input type="checkbox" checked={matStoreCols} onChange={(e) => setMatStoreCols(e.target.checked)} />
                    Store result columns in worksheet
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input type="checkbox" checked={matShowOut} onChange={(e) => setMatShowOut(e.target.checked)} />
                    Display matrix table in Session Output
                  </label>
                </div>
              </div>
            </div>
          )}

          {needsSeedInput && (
            <div className="field-row">
              <label>Per-Run Seed Override (optional; blank = active Set Base stream):</label>
              <input
                type="number"
                min={0}
                step={1}
                className="mt-input"
                value={perRunSeedInput}
                onChange={(e) => setPerRunSeedInput(e.target.value)}
                placeholder={calcSeed !== null ? `Using PCG64 Stream (Base ${calcSeed})` : "Random (unseeded OS entropy)"}
              />
            </div>
          )}

          {error && <div className="err-banner">{error}</div>}
        </div>

        <div className="mt-dialog-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || (readOnly && !isReadOnlyCalcTool(toolId))}
          >
            {submitting ? "Running..." : toolId === "calc-set-base" ? "Save Base" : "OK"}
          </button>
        </div>
      </form>
    </div>
  );

  if (isPopoutWindow) {
    return <div className="popout-host-wrap">{dialogInner}</div>;
  }
  return (
    <div className="modal-backdrop floating-tool-backdrop" onClick={onClose}>
      {dialogInner}
    </div>
  );
};
