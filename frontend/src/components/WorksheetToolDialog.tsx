import React, { useMemo, useState } from "react";
import {
  Worksheet,
  WorksheetColumn,
  WorksheetToolId,
  formatColumnDisplay,
} from "../types/minitab";
import { postStat } from "../utils/api";
import { useDraggableDialog, useEscapeToClose } from "../utils/useDraggableDialog";

interface Props {
  toolId: WorksheetToolId;
  worksheet: Worksheet;
  onClose: () => void;
  onUpdateWorksheet: (ws: Worksheet) => void;
  onAddPopulatedWorksheet: (name: string, cols: { name: string; type: "numeric" | "text"; values: unknown[] }[]) => void;
  onStatus: (msg: string) => void;
  isPopoutWindow?: boolean;
  onPopoutWindow?: () => void;
}

const TITLES: Record<string, string> = {
  "data-stack": "Data — Stack Columns",
  "data-unstack": "Data — Unstack Columns",
  "data-sort": "Data — Multi-Level Sort Worksheet",
  "data-subset": "Data — Subset / Filter Worksheet",
  "data-split": "Data — Split Worksheet by Group",
  "data-recode": "Data — Recode Values",
  "data-transpose": "Data — Transpose Columns",
  "data-rank": "Data — Rank Values",
  "data-concat": "Data — Concatenate Columns",
  "data-merge": "Data — Merge Worksheets",
  "data-stack-ws": "Data — Stack Worksheets",
  "data-datetime-extract": "Data — Extract Date/Time Component",
  "calc-patterned": "Calc — Make Patterned Data",
  "calc-random": "Calc — Random Data",
  "calc-expression": "Calc — Calculator",
  "doe-create-factorial": "DOE — Create 2-Level Factorial / Fractional Design",
  "doe-create-rsm": "DOE — Create Response Surface Design",
  "doe-create-taguchi": "DOE — Create Taguchi Orthogonal Array",
  "doe-create-mixture": "DOE — Create Simplex Mixture Design",
  "doe-create-optimal": "DOE — Create Constrained D-Optimal Design",
};

function trimTrailing(values: string[]): string[] {
  let end = values.length;
  while (end > 0 && values[end - 1].trim() === "") end -= 1;
  return values.slice(0, end);
}

export const WorksheetToolDialog: React.FC<Props> = ({
  toolId,
  worksheet,
  onClose,
  onUpdateWorksheet,
  onAddPopulatedWorksheet,
  onStatus,
  isPopoutWindow = false,
  onPopoutWindow,
}) => {
  const { dragStyle, onHeaderMouseDown } = useDraggableDialog(isPopoutWindow);
  useEscapeToClose(onClose, !isPopoutWindow);
  const populatedCols = useMemo(
    () => worksheet.columns.filter((c) => trimTrailing(c.values).length > 0),
    [worksheet]
  );

  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const [primaryCol, setPrimaryCol] = useState<string>(populatedCols[0]?.id ?? "");
  const [secondaryCol, setSecondaryCol] = useState<string>("");
  const [targetColId, setTargetColId] = useState<string>("C1");
  const [descending, setDescending] = useState<boolean>(false);

  // Multi-level sort, subset, split, recode
  const [sortKey2, setSortKey2] = useState<string>("");
  const [sortDesc2, setSortDesc2] = useState<boolean>(false);
  const [sortKey3, setSortKey3] = useState<string>("");
  const [sortDesc3, setSortDesc3] = useState<boolean>(false);
  const [sortAllCols, setSortAllCols] = useState<boolean>(true);
  const [subsetOp, setSubsetOp] = useState<"gt" | "lt" | "eq" | "neq" | "contains" | "not_missing">("gt");
  const [subsetVal, setSubsetVal] = useState<string>("0");
  const [recodeMode, setRecodeMode] = useState<"individual" | "interval">("individual");
  const [recodeRulesText, setRecodeRulesText] = useState<string>("Pass -> 1\nFail -> 0");
  const [recodeIntervals, setRecodeIntervals] = useState<
    Array<{ lower: string; upper: string; lower_inclusive: boolean; upper_inclusive: boolean; to_val: string }>
  >([
    { lower: "0", upper: "50", lower_inclusive: true, upper_inclusive: false, to_val: "Low" },
    { lower: "50", upper: "100", lower_inclusive: true, upper_inclusive: true, to_val: "High" },
  ]);
  const [recodeMissingTo, setRecodeMissingTo] = useState<string>("");
  const [recodeDefaultTo, setRecodeDefaultTo] = useState<string>("");

  // Calc Patterned / Random / Expression
  const [startVal, setStartVal] = useState("1");
  const [endVal, setEndVal] = useState("10");
  const [stepVal, setStepVal] = useState("1");
  const [repeatEach, setRepeatEach] = useState("1");
  const [repeatSeq, setRepeatSeq] = useState("1");

  const [randN, setRandN] = useState("30");
  const [randDist, setRandDist] = useState<"normal" | "uniform" | "weibull" | "exponential" | "binomial" | "poisson">("normal");
  const [param1, setParam1] = useState("10");
  const [param2, setParam2] = useState("1");
  const [seed, setSeed] = useState("");
  const [expr, setExpr] = useState("C1 * 2");

  // DOE Create
  const [factorCount, setFactorCount] = useState("3");
  const [factorNames, setFactorNames] = useState("Temp, Press, Time, Speed, Catalyst, Feed, pH");
  const [factorLows, setFactorLows] = useState("100, 10, 1, 50, 0.5, 5, 6");
  const [factorHighs, setFactorHighs] = useState("200, 20, 5, 100, 1.5, 15, 8");
  const [fractionP, setFractionP] = useState("0");
  const [replicates, setReplicates] = useState("1");
  const [centerPoints, setCenterPoints] = useState("2");
  const [rsmKind, setRsmKind] = useState<"CCD" | "Box-Behnken">("CCD");
  const [alphaMode, setAlphaMode] = useState<"rotatable" | "face-centered">("rotatable");
  const [randomize, setRandomize] = useState(true);
  const [taguchiArray, setTaguchiArray] = useState<"L4" | "L8" | "L9" | "L12" | "L16" | "L18" | "L27" | "L32">("L9");
  const [mixKind, setMixKind] = useState<"simplex-centroid" | "simplex-lattice">("simplex-centroid");
  const [mixDegree, setMixDegree] = useState("2");
  const [mixTotal, setMixTotal] = useState("1.0");
  const [mixAxial, setMixAxial] = useState(false);
  const [optModel, setOptModel] = useState<"linear" | "interactions" | "quadratic">("interactions");
  const [optRuns, setOptRuns] = useState("10");
  const [optConstraints, setOptConstraints] = useState("");
  const [doeSeed, setDoeSeed] = useState<string>(() => (toolId === "doe-create-optimal" ? "42" : ""));

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const writeColumnsToActive = (newCols: { name: string; type: "numeric" | "text"; values: string[] }[]) => {
    const existing = worksheet.columns.map((c) => ({ ...c, values: [...c.values] }));
    newCols.forEach((nc) => {
      const emptySlot = existing.find((c) => trimTrailing(c.values).length === 0 && !c.name.trim());
      if (emptySlot) {
        emptySlot.name = nc.name;
        emptySlot.type = nc.type;
        emptySlot.values = nc.values;
      } else {
        existing.push({
          id: `C${existing.length + 1}`,
          name: nc.name,
          type: nc.type,
          values: nc.values,
        });
      }
    });
    onUpdateWorksheet({ ...worksheet, columns: existing });
  };

  const writeSingleCol = (colId: string, name: string, values: string[], type: "numeric" | "text" = "numeric") => {
    const existing: WorksheetColumn[] = worksheet.columns.map((c) =>
      c.id === colId ? { ...c, name: c.name || name, type, values } : c
    );
    onUpdateWorksheet({ ...worksheet, columns: existing });
  };

  const handleApply = async () => {
    setError(null);
    setLoading(true);
    try {
      if (toolId === "data-stack") {
        if (selectedCols.length < 2) throw new Error("Select at least 2 columns to stack.");
        const colsData = selectedCols.map((id) => {
          const c = worksheet.columns.find((x) => x.id === id);
          return c ? trimTrailing(c.values) : [];
        });
        const labels = selectedCols.map((id) => {
          const c = worksheet.columns.find((x) => x.id === id);
          return c?.name.trim() || id;
        });
        const res = await postStat<{ values: string[]; subscripts: string[] }>("/api/data/stack", {
          columns: colsData,
          column_labels: labels,
        });
        writeColumnsToActive([
          { name: "Stacked", type: "numeric", values: res.values },
          { name: "Subscript", type: "text", values: res.subscripts },
        ]);
        onStatus("Stacked columns into active worksheet.");
      } else if (toolId === "data-unstack") {
        if (!primaryCol || !secondaryCol) throw new Error("Select data column and subscript column.");
        const dCol = worksheet.columns.find((c) => c.id === primaryCol)!;
        const sCol = worksheet.columns.find((c) => c.id === secondaryCol)!;
        const vals = trimTrailing(dCol.values);
        const subs = sCol.values.slice(0, vals.length);
        const res = await postStat<{ groups: Record<string, string[]> }>("/api/data/unstack", {
          values: vals,
          subscripts: subs,
        });
        const outCols = Object.entries(res.groups).map(([k, v]) => ({
          name: k,
          type: "numeric" as const,
          values: v,
        }));
        writeColumnsToActive(outCols);
        onStatus(`Unstacked into ${outCols.length} columns.`);
      } else if (toolId === "data-sort") {
        const idx1 = worksheet.columns.findIndex((c) => c.id === primaryCol);
        if (idx1 < 0) throw new Error("Select a primary sort column.");
        const sortKeys: { col_index: number; descending: boolean }[] = [
          { col_index: idx1, descending },
        ];
        if (sortKey2) {
          const idx2 = worksheet.columns.findIndex((c) => c.id === sortKey2);
          if (idx2 >= 0) sortKeys.push({ col_index: idx2, descending: sortDesc2 });
        }
        if (sortKey3) {
          const idx3 = worksheet.columns.findIndex((c) => c.id === sortKey3);
          if (idx3 >= 0) sortKeys.push({ col_index: idx3, descending: sortDesc3 });
        }
        const subsetIdx =
          !sortAllCols && selectedCols.length > 0
            ? selectedCols
                .map((id) => worksheet.columns.findIndex((c) => c.id === id))
                .filter((i) => i >= 0)
            : null;
        const maxLen = Math.max(0, ...worksheet.columns.map((c) => trimTrailing(c.values).length));
        const res = await postStat<{ columns: string[][] }>("/api/data/multi-sort", {
          columns: worksheet.columns.map((c) => c.values.slice(0, maxLen)),
          sort_keys: sortKeys,
          subset_col_indices: subsetIdx,
        });
        const updated = worksheet.columns.map((c, idx) => ({ ...c, values: res.columns[idx] ?? [] }));
        onUpdateWorksheet({ ...worksheet, columns: updated });
        onStatus(`Sorted worksheet by ${sortKeys.length} key(s).`);
      } else if (toolId === "data-subset") {
        const condIdx = worksheet.columns.findIndex((c) => c.id === primaryCol);
        if (condIdx < 0) throw new Error("Select a condition column.");
        const maxLen = Math.max(0, ...worksheet.columns.map((c) => trimTrailing(c.values).length));
        const res = await postStat<{ columns: string[][] }>("/api/data/subset", {
          columns: worksheet.columns.map((c) => c.values.slice(0, maxLen)),
          condition_col_index: condIdx,
          operator: subsetOp,
          value: subsetVal,
        });
        const activeCols = populatedCols.map((c) => {
          const idx = worksheet.columns.findIndex((x) => x.id === c.id);
          return {
            name: c.name.trim() || c.id,
            type: (c.type === "text" ? "text" : "numeric") as "numeric" | "text",
            values: res.columns[idx] ?? [],
          };
        });
        onAddPopulatedWorksheet(`${worksheet.name} (Filtered)`, activeCols);
        onStatus(`Created filtered worksheet (${res.columns[condIdx]?.length ?? 0} rows).`);
      } else if (toolId === "data-split") {
        const grpIdx = worksheet.columns.findIndex((c) => c.id === primaryCol);
        if (grpIdx < 0) throw new Error("Select a categorical grouping column.");
        const maxLen = Math.max(0, ...worksheet.columns.map((c) => trimTrailing(c.values).length));
        const res = await postStat<{ groups: Record<string, string[][]> }>("/api/data/split", {
          columns: worksheet.columns.map((c) => c.values.slice(0, maxLen)),
          group_col_index: grpIdx,
        });
        const entries = Object.entries(res.groups);
        entries.forEach(([grpVal, colsData]) => {
          const newCols = populatedCols.map((c) => {
            const idx = worksheet.columns.findIndex((x) => x.id === c.id);
            return {
              name: c.name.trim() || c.id,
              type: (c.type === "text" ? "text" : "numeric") as "numeric" | "text",
              values: colsData[idx] ?? [],
            };
          });
          onAddPopulatedWorksheet(`${worksheet.name} - ${grpVal}`, newCols);
        });
        onStatus(`Split worksheet into ${entries.length} group tab(s).`);
      } else if (toolId === "data-recode") {
        const srcCol = worksheet.columns.find((c) => c.id === primaryCol);
        if (!srcCol) throw new Error("Select a source column to recode.");
        if (recodeMode === "interval") {
          if (recodeIntervals.length === 0) {
            throw new Error("Add at least one numeric interval rule.");
          }
          const interval_rules = recodeIntervals.map((r, idx) => {
            const hasLo = r.lower.trim() !== "";
            const hasHi = r.upper.trim() !== "";
            if (!hasLo && !hasHi) {
              throw new Error(`Interval row ${idx + 1} needs at least a lower or upper endpoint.`);
            }
            const lo = hasLo ? Number(r.lower) : null;
            const hi = hasHi ? Number(r.upper) : null;
            if ((lo !== null && !Number.isFinite(lo)) || (hi !== null && !Number.isFinite(hi))) {
              throw new Error(`Interval row ${idx + 1} endpoints must be finite numbers.`);
            }
            if (lo !== null && hi !== null && lo > hi) {
              throw new Error(`Interval row ${idx + 1}: lower (${lo}) cannot exceed upper (${hi}).`);
            }
            if (lo !== null && hi !== null && lo === hi && !(r.lower_inclusive && r.upper_inclusive)) {
              throw new Error(`Interval row ${idx + 1}: equal endpoints (${lo}) require inclusive bounds on both sides.`);
            }
            if (!r.to_val.trim()) {
              throw new Error(`Interval row ${idx + 1} requires a recoded target value.`);
            }
            return {
              lower: lo,
              upper: hi,
              lower_inclusive: r.lower_inclusive,
              upper_inclusive: r.upper_inclusive,
              to_val: r.to_val.trim(),
            };
          });
          const res = await postStat<{ values: string[]; type: "numeric" | "text"; warnings?: string[] }>("/api/data/recode", {
            values: trimTrailing(srcCol.values),
            mappings: [],
            interval_rules,
            missing_to: recodeMissingTo.trim() || null,
            default_to: recodeDefaultTo.trim() || null,
          });
          writeSingleCol(targetColId, `${srcCol.name || srcCol.id}_Recoded`, res.values, res.type === "text" ? "text" : "numeric");
          onStatus(
            res.warnings && res.warnings.length > 0
              ? `Recoded ${srcCol.id} into ${targetColId} (${res.warnings[0]})`
              : `Recoded ${srcCol.id} into ${targetColId} by interval range.`
          );
        } else {
          const mappings = recodeRulesText
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line) => {
              const sep = line.includes("->") ? "->" : line.includes("=") ? "=" : null;
              if (!sep) throw new Error(`Rule "${line}" must use "->" or "=" (e.g. Pass -> 1).`);
              const [from_val, to_val] = line.split(sep, 2);
              return { from_val: from_val.trim(), to_val: to_val.trim() };
            });
          if (mappings.length === 0) throw new Error("Specify at least one recode mapping rule.");
          const res = await postStat<{ values: string[]; type: "numeric" | "text" }>("/api/data/recode", {
            values: trimTrailing(srcCol.values),
            mappings,
            missing_to: recodeMissingTo.trim() || null,
            default_to: recodeDefaultTo.trim() || null,
          });
          writeSingleCol(targetColId, `${srcCol.name || srcCol.id}_Recoded`, res.values, res.type === "text" ? "text" : "numeric");
          onStatus(`Recoded ${srcCol.id} into ${targetColId}.`);
        }
      } else if (toolId === "data-transpose") {
        const cols = worksheet.columns.filter((c) => selectedCols.includes(c.id));
        if (cols.length === 0) throw new Error("Select at least one column to transpose.");
        const res = await postStat<{ columns: string[][]; names: string[] }>("/api/data/transpose", {
          columns: cols.map((c) => trimTrailing(c.values)),
          names: cols.map((c) => c.name || c.id),
        });
        const newCols = res.columns.map((vals, i) => ({
          name: res.names[i] || `T${i + 1}`,
          type: (i === 0 ? "text" : "numeric") as "text" | "numeric",
          values: vals,
        }));
        onAddPopulatedWorksheet(`${worksheet.name} (Transposed)`, newCols);
        onStatus(`Transposed ${cols.length} column(s) into a new worksheet.`);
      } else if (toolId === "data-rank") {
        const srcCol = worksheet.columns.find((c) => c.id === primaryCol);
        if (!srcCol) throw new Error("Select a numeric column to rank.");
        const res = await postStat<{ values: string[] }>("/api/data/rank", {
          values: trimTrailing(srcCol.values),
          descending: false,
        });
        writeSingleCol(targetColId, `Rank_${srcCol.name || srcCol.id}`, res.values, "numeric");
        onStatus(`Stored ranks of ${srcCol.id} in ${targetColId}.`);
      } else if (toolId === "data-concat") {
        const cols = worksheet.columns.filter((c) => selectedCols.includes(c.id));
        if (cols.length < 2) throw new Error("Select 2 or more columns to concatenate.");
        const res = await postStat<{ values: string[] }>("/api/data/concatenate", {
          columns: cols.map((c) => trimTrailing(c.values)),
          separator: recodeDefaultTo || "-",
        });
        writeSingleCol(targetColId, "Concatenated", res.values, "text");
        onStatus(`Concatenated ${cols.length} columns into ${targetColId}.`);
      } else if (toolId === "data-datetime-extract") {
        const srcCol = worksheet.columns.find((c) => c.id === primaryCol);
        if (!srcCol) throw new Error("Select a Date/Time column.");
        const res = await postStat<{ values: string[] }>("/api/data/datetime-extract", {
          values: trimTrailing(srcCol.values),
          component: recodeDefaultTo || "year",
        });
        writeSingleCol(targetColId, `${srcCol.name || srcCol.id}_${recodeDefaultTo || "year"}`, res.values, (recodeDefaultTo || "year") === "weekday" ? "text" : "numeric");
        onStatus(`Extracted ${recodeDefaultTo || "year"} from ${srcCol.id} into ${targetColId}.`);
      } else if (toolId === "calc-patterned") {
        const res = await postStat<{ values: number[] }>("/api/calc/patterned", {
          start: Number(startVal),
          end: Number(endVal),
          step: Number(stepVal),
          repeat_each: Number(repeatEach),
          repeat_sequence: Number(repeatSeq),
        });
        writeSingleCol(targetColId, "Pattern", res.values.map(String), "numeric");
        onStatus(`Generated ${res.values.length} patterned values into ${targetColId}.`);
      } else if (toolId === "calc-random") {
        const res = await postStat<{ values: number[] }>("/api/calc/random", {
          n: Number(randN),
          distribution: randDist,
          param1: Number(param1),
          param2: Number(param2),
          seed: seed.trim() === "" ? null : Number(seed),
        });
        writeSingleCol(targetColId, randDist, res.values.map((v) => String(Number(v.toFixed(6)))), "numeric");
        onStatus(`Generated ${res.values.length} ${randDist} values into ${targetColId}.`);
      } else if (toolId === "calc-expression") {
        const colMap: Record<string, string[]> = {};
        worksheet.columns.forEach((c) => {
          colMap[c.id] = c.values;
        });
        worksheet.columns.forEach((c) => {
          const trimmed = c.name.trim();
          if (trimmed && /^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed) && !(trimmed in colMap)) {
            colMap[trimmed] = c.values;
          }
        });
        const res = await postStat<{ values: string[] }>("/api/calc/evaluate", {
          expression: expr,
          columns: colMap,
        });
        writeSingleCol(targetColId, expr.slice(0, 14), res.values, "numeric");
        onStatus(`Stored expression result in ${targetColId}.`);
      } else if (toolId === "doe-create-factorial" || toolId === "doe-create-rsm") {
        const k = Number(factorCount);
        const names = factorNames.split(",").map((s) => s.trim()).filter(Boolean).slice(0, k);
        const lows = factorLows.split(",").map((s) => Number(s.trim())).slice(0, k);
        const highs = factorHighs.split(",").map((s) => Number(s.trim())).slice(0, k);
        if (names.length !== k || lows.length !== k || highs.length !== k) {
          throw new Error(`Provide exactly ${k} comma-separated factor names, lows, and highs.`);
        }
        const parsedDoeSeed = (() => {
          const trimmed = doeSeed.trim();
          if (trimmed === "") return null;
          const n = Number(trimmed);
          if (!Number.isInteger(n) || n < 0) {
            throw new Error("Randomization seed must be a non-negative integer.");
          }
          return n;
        })();
        const endpoint = toolId === "doe-create-factorial" ? "/api/doe/create-factorial" : "/api/doe/create-rsm";
        const body =
          toolId === "doe-create-factorial"
            ? {
                factor_names: names,
                lows,
                highs,
                fraction_p: Number(fractionP),
                replicates: Number(replicates),
                center_points: Number(centerPoints),
                randomize,
                seed: parsedDoeSeed,
              }
            : {
                design_kind: rsmKind,
                factor_names: names,
                lows,
                highs,
                alpha_mode: alphaMode,
                center_points: Number(centerPoints),
                randomize,
                seed: parsedDoeSeed,
              };
        const res = await postStat<{
          design_type: string;
          n_runs: number;
          columns: { name: string; type: "numeric" | "text"; values: unknown[] }[];
        }>(endpoint, body);

        onAddPopulatedWorksheet(`DOE ${res.design_type}`, [
          ...res.columns,
          { name: "Response", type: "numeric", values: Array(res.n_runs).fill("") },
        ]);
        onStatus(`Created ${res.design_type} design (${res.n_runs} runs) in new worksheet.`);
      } else if (toolId === "doe-create-taguchi") {
        const k = Number(factorCount);
        const names = factorNames.split(",").map((s) => s.trim()).filter(Boolean).slice(0, k);
        const res = await postStat<{
          design_type: string;
          n_runs: number;
          columns: Record<string, number[]>;
        }>("/api/doe/taguchi-create", {
          array_name: taguchiArray,
          factor_names: names.length === k ? names : null,
          n_factors: k,
        });
        const cols = Object.entries(res.columns).map(([name, values]) => ({
          name,
          type: "numeric" as const,
          values,
        }));
        onAddPopulatedWorksheet(`DOE ${res.design_type}`, [
          ...cols,
          { name: "Response 1", type: "numeric", values: Array(res.n_runs).fill("") },
        ]);
        onStatus(`Created ${res.design_type} orthogonal array (${res.n_runs} runs) in new worksheet.`);
      } else if (toolId === "doe-create-mixture") {
        const k = Number(factorCount);
        const names = factorNames.split(",").map((s) => s.trim()).filter(Boolean).slice(0, k);
        if (names.length !== k) throw new Error(`Provide ${k} comma-separated component names.`);
        const parsedMixSeed = (() => {
          const trimmed = doeSeed.trim();
          if (trimmed === "") return null;
          const n = Number(trimmed);
          if (!Number.isInteger(n) || n < 0) {
            throw new Error("Randomization seed must be a non-negative integer.");
          }
          return n;
        })();
        const res = await postStat<{
          design_type: string;
          n_runs: number;
          columns: { name: string; type: "numeric" | "text"; values: unknown[] }[];
        }>("/api/doe/create-mixture", {
          component_names: names,
          design_kind: mixKind,
          lattice_degree: Number(mixDegree),
          total_amount: Number(mixTotal),
          replicates: Number(replicates),
          augment_axial: mixAxial,
          center_points: Number(centerPoints),
          randomize,
          seed: parsedMixSeed,
        });
        onAddPopulatedWorksheet(`DOE ${res.design_type}`, [
          ...res.columns,
          { name: "Response", type: "numeric", values: Array(res.n_runs).fill("") },
        ]);
        onStatus(`Created ${res.design_type} (${res.n_runs} runs) in new worksheet.`);
      } else if (toolId === "doe-create-optimal") {
        const k = Number(factorCount);
        const names = factorNames.split(",").map((s) => s.trim()).filter(Boolean).slice(0, k);
        const lows = factorLows.split(",").map((s) => Number(s.trim())).slice(0, k);
        const highs = factorHighs.split(",").map((s) => Number(s.trim())).slice(0, k);
        if (names.length !== k || lows.length !== k || highs.length !== k) {
          throw new Error(`Provide exactly ${k} comma-separated factor names, lows, and highs.`);
        }
        const parsedCons = optConstraints
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const op = line.includes("<=") ? "<=" : line.includes(">=") ? ">=" : null;
            if (!op) throw new Error(`Constraint "${line}" must contain '<=' or '>=' (e.g. "1, 1 <= 150").`);
            const [lhsStr, rhsStr] = line.split(op);
            const coefs = lhsStr.split(",").map((s) => Number(s.trim()));
            const rhs = Number(rhsStr.trim());
            if (coefs.length !== k || coefs.some((v) => !Number.isFinite(v)) || !Number.isFinite(rhs)) {
              throw new Error(`Constraint "${line}" must have ${k} numeric coefficients and numeric RHS.`);
            }
            return { coefs, sense: op, rhs };
          });
        const parsedOptSeed = (() => {
          const trimmed = doeSeed.trim();
          if (trimmed === "") return null;
          const n = Number(trimmed);
          if (!Number.isInteger(n) || n < 0) {
            throw new Error("Optimal DOE seed must be a non-negative integer.");
          }
          return n;
        })();
        const res = await postStat<{
          design_type: string;
          n_runs: number;
          g_efficiency_pct: number;
          columns: { name: string; type: "numeric" | "text"; values: unknown[] }[];
        }>("/api/doe/create-optimal", {
          factor_names: names,
          lows,
          highs,
          n_runs: Number(optRuns),
          model: optModel,
          constraints: parsedCons,
          seed: parsedOptSeed,
        });
        onAddPopulatedWorksheet(`DOE ${res.design_type}`, [
          ...res.columns,
          { name: "Response", type: "numeric", values: Array(res.n_runs).fill("") },
        ]);
        onStatus(`Created ${res.design_type} (${res.n_runs} runs, G-eff=${res.g_efficiency_pct.toFixed(1)}%) in new worksheet.`);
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
          <span>{TITLES[toolId]}</span>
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
            <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>✕</button>
          </div>
        </div>

        <div className="mt-dialog-body" style={{ gridTemplateColumns: toolId.startsWith("doe-create") || toolId === "calc-patterned" || toolId === "calc-random" ? "1fr" : "215px 1fr" }}>
          {(toolId === "data-stack" || toolId === "data-unstack" || toolId === "data-sort" || toolId === "data-subset" || toolId === "data-split" || toolId === "data-recode" || toolId === "data-transpose" || toolId === "data-rank" || toolId === "data-concat" || toolId === "data-datetime-extract" || toolId === "calc-expression") && (
            <div className="col-listbox">
              {populatedCols.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`col-list-item ${
                    toolId === "data-stack"
                      ? selectedCols.includes(c.id) ? "selected" : ""
                      : primaryCol === c.id ? "selected" : ""
                  }`}
                  onClick={() => {
                    if (toolId === "data-stack") {
                      setSelectedCols((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                      );
                    } else if (toolId === "data-unstack" && primaryCol && !secondaryCol) {
                      setSecondaryCol(c.id);
                    } else if (toolId === "calc-expression") {
                      setExpr((e) => `${e} ${c.id}`.trim());
                    } else {
                      setPrimaryCol(c.id);
                    }
                  }}
                >
                  {formatColumnDisplay(c)}
                </button>
              ))}
            </div>
          )}

          <div className="dialog-fields">
            {toolId === "data-stack" && (
              <div className="field-row">
                <label>Columns to stack (click multiple on left):</label>
                <input className="mt-input" readOnly value={selectedCols.join(", ")} />
              </div>
            )}

            {toolId === "data-unstack" && (
              <>
                <div className="field-row">
                  <label>Unstack data in:</label>
                  <input className="mt-input" readOnly value={primaryCol} />
                </div>
                <div className="field-row">
                  <label>Using subscripts in:</label>
                  <div className="field-assign-wrap">
                    <input className="mt-input" readOnly value={secondaryCol} />
                    <button className="btn-secondary" onClick={() => setSecondaryCol("")}>Clear</button>
                  </div>
                </div>
              </>
            )}

            {toolId === "data-sort" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                  <div className="field-row">
                    <label>Sort Key 1 (Primary):</label>
                    <select className="mt-select" value={primaryCol} onChange={(e) => setPrimaryCol(e.target.value)}>
                      {populatedCols.map((c) => <option key={c.id} value={c.id}>{formatColumnDisplay(c)}</option>)}
                    </select>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, marginTop: 14 }}>
                    <input type="checkbox" checked={descending} onChange={(e) => setDescending(e.target.checked)} /> Desc
                  </label>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                  <div className="field-row">
                    <label>Sort Key 2 (optional):</label>
                    <select className="mt-select" value={sortKey2} onChange={(e) => setSortKey2(e.target.value)}>
                      <option value="">(None)</option>
                      {populatedCols.map((c) => <option key={c.id} value={c.id}>{formatColumnDisplay(c)}</option>)}
                    </select>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, marginTop: 14 }}>
                    <input type="checkbox" checked={sortDesc2} onChange={(e) => setSortDesc2(e.target.checked)} /> Desc
                  </label>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                  <div className="field-row">
                    <label>Sort Key 3 (optional):</label>
                    <select className="mt-select" value={sortKey3} onChange={(e) => setSortKey3(e.target.value)}>
                      <option value="">(None)</option>
                      {populatedCols.map((c) => <option key={c.id} value={c.id}>{formatColumnDisplay(c)}</option>)}
                    </select>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, marginTop: 14 }}>
                    <input type="checkbox" checked={sortDesc3} onChange={(e) => setSortDesc3(e.target.checked)} /> Desc
                  </label>
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <input type="checkbox" checked={sortAllCols} onChange={(e) => setSortAllCols(e.target.checked)} />
                  Sort all worksheet columns together
                </label>
              </>
            )}

            {toolId === "data-subset" && (
              <>
                <div className="field-row">
                  <label>Condition Column:</label>
                  <input className="mt-input" readOnly value={primaryCol} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Condition:</label>
                    <select className="mt-select" value={subsetOp} onChange={(e) => setSubsetOp(e.target.value as any)}>
                      <option value="gt">&gt; (Greater than)</option>
                      <option value="lt">&lt; (Less than)</option>
                      <option value="eq">== (Equals)</option>
                      <option value="neq">!= (Not equal)</option>
                      <option value="contains">Contains text</option>
                      <option value="not_missing">Not missing (exclude * / empty)</option>
                    </select>
                  </div>
                  {subsetOp !== "not_missing" && (
                    <div className="field-row">
                      <label>Value:</label>
                      <input className="mt-input" value={subsetVal} onChange={(e) => setSubsetVal(e.target.value)} />
                    </div>
                  )}
                </div>
              </>
            )}

            {toolId === "data-split" && (
              <div className="field-row">
                <label>Split worksheet into tabs by grouping column:</label>
                <input className="mt-input" readOnly value={primaryCol} />
              </div>
            )}

            {(toolId === "data-transpose" || toolId === "data-concat") && (
              <>
                <div className="field-row">
                  <label>Selected Columns ({selectedCols.length}):</label>
                  <input className="mt-input" readOnly value={selectedCols.join(", ") || "Click columns on the left"} />
                </div>
                {toolId === "data-concat" && (
                  <div className="field-row">
                    <label>Separator (default &quot;-&quot;):</label>
                    <input className="mt-input" value={recodeDefaultTo} onChange={(e) => setRecodeDefaultTo(e.target.value)} placeholder="- or space" />
                  </div>
                )}
              </>
            )}

            {toolId === "data-rank" && (
              <div className="field-row">
                <label>Column to Rank:</label>
                <input className="mt-input" readOnly value={primaryCol} />
              </div>
            )}

            {toolId === "data-datetime-extract" && (
              <>
                <div className="field-row">
                  <label>Date/Time Column:</label>
                  <input className="mt-input" readOnly value={primaryCol} />
                </div>
                <div className="field-row">
                  <label>Component to Extract:</label>
                  <select className="mt-select" value={recodeDefaultTo || "year"} onChange={(e) => setRecodeDefaultTo(e.target.value)}>
                    <option value="year">Year</option>
                    <option value="month">Month</option>
                    <option value="day">Day</option>
                    <option value="weekday">Weekday</option>
                    <option value="hour">Hour</option>
                    <option value="minute">Minute</option>
                  </select>
                </div>
              </>
            )}

            {toolId === "data-recode" && (
              <>
                <div className="field-row">
                  <label>Source Column:</label>
                  <input className="mt-input" readOnly value={primaryCol} />
                </div>
                <div className="field-row">
                  <label>Recode Method:</label>
                  <div style={{ display: "flex", gap: 12, fontSize: 12 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="radio"
                        name="recodeMode"
                        checked={recodeMode === "individual"}
                        onChange={() => setRecodeMode("individual")}
                      />
                      Individual Values
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="radio"
                        name="recodeMode"
                        checked={recodeMode === "interval"}
                        onChange={() => setRecodeMode("interval")}
                      />
                      Range of Values (Intervals)
                    </label>
                  </div>
                </div>
                {recodeMode === "individual" ? (
                  <div className="field-row">
                    <label>Mapping Rules (one per line: <code>Old -&gt; New</code>):</label>
                    <textarea className="mt-input" rows={4} value={recodeRulesText} onChange={(e) => setRecodeRulesText(e.target.value)} />
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>Numeric Interval Rules (evaluated top-to-bottom):</span>
                      <button
                        type="button"
                        className="tool-btn compact"
                        onClick={() =>
                          setRecodeIntervals((prev) => [
                            ...prev,
                            { lower: "", upper: "", lower_inclusive: true, upper_inclusive: true, to_val: "" },
                          ])
                        }
                      >
                        + Add Interval
                      </button>
                    </div>
                    {recodeIntervals.map((r, idx) => (
                      <div key={idx} style={{ display: "grid", gridTemplateColumns: "82px 58px 82px 58px 1fr 28px", gap: 4, alignItems: "center" }}>
                        <input
                          className="mt-input"
                          placeholder="-∞"
                          value={r.lower}
                          onChange={(e) =>
                            setRecodeIntervals((prev) => prev.map((it, i) => (i === idx ? { ...it, lower: e.target.value } : it)))
                          }
                        />
                        <select
                          className="mt-select"
                          value={r.lower_inclusive ? "ge" : "gt"}
                          onChange={(e) =>
                            setRecodeIntervals((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, lower_inclusive: e.target.value === "ge" } : it))
                            )
                          }
                        >
                          <option value="ge">&le; x</option>
                          <option value="gt">&lt; x</option>
                        </select>
                        <input
                          className="mt-input"
                          placeholder="+∞"
                          value={r.upper}
                          onChange={(e) =>
                            setRecodeIntervals((prev) => prev.map((it, i) => (i === idx ? { ...it, upper: e.target.value } : it)))
                          }
                        />
                        <select
                          className="mt-select"
                          value={r.upper_inclusive ? "le" : "lt"}
                          onChange={(e) =>
                            setRecodeIntervals((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, upper_inclusive: e.target.value === "le" } : it))
                            )
                          }
                        >
                          <option value="le">&le; hi</option>
                          <option value="lt">&lt; hi</option>
                        </select>
                        <input
                          className="mt-input"
                          placeholder="Recoded value"
                          value={r.to_val}
                          onChange={(e) =>
                            setRecodeIntervals((prev) => prev.map((it, i) => (i === idx ? { ...it, to_val: e.target.value } : it)))
                          }
                        />
                        <button
                          type="button"
                          className="tool-btn compact"
                          title="Remove interval"
                          onClick={() => setRecodeIntervals((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Missing (* / blank) recode as (optional):</label>
                    <input className="mt-input" placeholder="Leave blank to preserve *" value={recodeMissingTo} onChange={(e) => setRecodeMissingTo(e.target.value)} />
                  </div>
                  <div className="field-row">
                    <label>Unmatched values recode as (optional):</label>
                    <input className="mt-input" placeholder="Leave blank to preserve original" value={recodeDefaultTo} onChange={(e) => setRecodeDefaultTo(e.target.value)} />
                  </div>
                </div>
              </>
            )}

            {(toolId === "data-recode" || toolId === "data-rank" || toolId === "data-concat" || toolId === "data-datetime-extract" || toolId === "calc-patterned" || toolId === "calc-random" || toolId === "calc-expression") && (
              <div className="field-row">
                <label>Store result in column:</label>
                <select className="mt-select" value={targetColId} onChange={(e) => setTargetColId(e.target.value)}>
                  {worksheet.columns.map((c) => (
                    <option key={c.id} value={c.id}>{formatColumnDisplay(c)}</option>
                  ))}
                </select>
              </div>
            )}

            {toolId === "calc-patterned" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <div className="field-row"><label>From first value:</label><input className="mt-input" value={startVal} onChange={(e) => setStartVal(e.target.value)} /></div>
                <div className="field-row"><label>To last value:</label><input className="mt-input" value={endVal} onChange={(e) => setEndVal(e.target.value)} /></div>
                <div className="field-row"><label>In steps of:</label><input className="mt-input" value={stepVal} onChange={(e) => setStepVal(e.target.value)} /></div>
                <div className="field-row"><label>Repeat each value:</label><input className="mt-input" value={repeatEach} onChange={(e) => setRepeatEach(e.target.value)} /></div>
                <div className="field-row"><label>Repeat sequence:</label><input className="mt-input" value={repeatSeq} onChange={(e) => setRepeatSeq(e.target.value)} /></div>
              </div>
            )}

            {toolId === "calc-random" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className="field-row"><label>Number of rows:</label><input className="mt-input" value={randN} onChange={(e) => setRandN(e.target.value)} /></div>
                <div className="field-row">
                  <label>Distribution:</label>
                  <select className="mt-select" value={randDist} onChange={(e) => setRandDist(e.target.value as any)}>
                    <option value="normal">Normal (Mean, StDev)</option>
                    <option value="uniform">Uniform (Lower, Upper)</option>
                    <option value="weibull">Weibull (Shape, Scale)</option>
                    <option value="exponential">Exponential (Scale/Mean)</option>
                    <option value="binomial">Binomial (Trials, p)</option>
                    <option value="poisson">Poisson (Mean)</option>
                  </select>
                </div>
                <div className="field-row"><label>Param 1:</label><input className="mt-input" value={param1} onChange={(e) => setParam1(e.target.value)} /></div>
                <div className="field-row"><label>Param 2:</label><input className="mt-input" value={param2} onChange={(e) => setParam2(e.target.value)} /></div>
                <div className="field-row"><label>RNG Seed (optional):</label><input className="mt-input" value={seed} onChange={(e) => setSeed(e.target.value)} /></div>
              </div>
            )}

            {toolId === "calc-expression" && (
              <div className="field-row">
                <label>Expression (supports + - * / **, ABS, SQRT, LOG, EXP, MEAN, STDEV, MIN, MAX):</label>
                <input className="mt-input" value={expr} onChange={(e) => setExpr(e.target.value)} />
              </div>
            )}

            {(toolId === "doe-create-factorial" || toolId === "doe-create-rsm") && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Number of factors:</label>
                    <input className="mt-input" value={factorCount} onChange={(e) => setFactorCount(e.target.value)} />
                  </div>
                  {toolId === "doe-create-factorial" ? (
                    <>
                      <div className="field-row"><label>Fraction p (0=Full):</label><input className="mt-input" value={fractionP} onChange={(e) => setFractionP(e.target.value)} /></div>
                      <div className="field-row"><label>Replicates:</label><input className="mt-input" value={replicates} onChange={(e) => setReplicates(e.target.value)} /></div>
                    </>
                  ) : (
                    <>
                      <div className="field-row">
                        <label>RSM Design:</label>
                        <select className="mt-select" value={rsmKind} onChange={(e) => setRsmKind(e.target.value as any)}>
                          <option value="CCD">Central Composite (CCD)</option>
                          <option value="Box-Behnken">Box-Behnken</option>
                        </select>
                      </div>
                      <div className="field-row">
                        <label>Alpha (CCD):</label>
                        <select className="mt-select" value={alphaMode} onChange={(e) => setAlphaMode(e.target.value as any)}>
                          <option value="rotatable">Rotatable</option>
                          <option value="face-centered">Face-Centered (α=1)</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>
                <div className="field-row"><label>Factor Names (comma-separated):</label><input className="mt-input" value={factorNames} onChange={(e) => setFactorNames(e.target.value)} /></div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Low Levels:</label><input className="mt-input" value={factorLows} onChange={(e) => setFactorLows(e.target.value)} /></div>
                  <div className="field-row"><label>High Levels:</label><input className="mt-input" value={factorHighs} onChange={(e) => setFactorHighs(e.target.value)} /></div>
                </div>
                <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                  <div className="field-row" style={{ width: 140 }}><label>Center points:</label><input className="mt-input" value={centerPoints} onChange={(e) => setCenterPoints(e.target.value)} /></div>
                  <div className="field-row" style={{ width: 185 }}><label>RNG Seed (blank = Set Base):</label><input className="mt-input" placeholder="e.g. 42" value={doeSeed} onChange={(e) => setDoeSeed(e.target.value)} /></div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 14 }}>
                    <input type="checkbox" checked={randomize} onChange={(e) => setRandomize(e.target.checked)} />
                    Randomize run order
                  </label>
                </div>
              </>
            )}

            {toolId === "doe-create-taguchi" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Orthogonal Array:</label>
                    <select className="mt-select" value={taguchiArray} onChange={(e) => setTaguchiArray(e.target.value as "L4" | "L8" | "L9" | "L12" | "L16" | "L18" | "L27" | "L32")}>
                      <option value="L4">L4 (2-level, up to 3 factors)</option>
                      <option value="L8">L8 (2-level, up to 7 factors)</option>
                      <option value="L9">L9 (3-level, up to 4 factors)</option>
                      <option value="L12">L12 (2-level Plackett-Burman, up to 11 factors)</option>
                      <option value="L16">L16 (2-level, up to 15 factors)</option>
                      <option value="L18">L18 (Mixed 2^1 x 3^7, up to 8 factors)</option>
                      <option value="L27">L27 (3-level, up to 13 factors)</option>
                      <option value="L32">L32 (2-level, up to 31 factors)</option>
                    </select>
                  </div>
                  <div className="field-row">
                    <label>Number of Factors:</label>
                    <input className="mt-input" value={factorCount} onChange={(e) => setFactorCount(e.target.value)} />
                  </div>
                </div>
                <div className="field-row"><label>Factor Names (comma-separated):</label><input className="mt-input" value={factorNames} onChange={(e) => setFactorNames(e.target.value)} /></div>
              </>
            )}

            {toolId === "doe-create-mixture" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Design Type:</label>
                    <select className="mt-select" value={mixKind} onChange={(e) => setMixKind(e.target.value as any)}>
                      <option value="simplex-centroid">Simplex Centroid</option>
                      <option value="simplex-lattice">Simplex Lattice</option>
                    </select>
                  </div>
                  <div className="field-row"><label>Components (2-8):</label><input className="mt-input" value={factorCount} onChange={(e) => setFactorCount(e.target.value)} /></div>
                  {mixKind === "simplex-lattice" && (
                    <div className="field-row"><label>Lattice Degree (1-4):</label><input className="mt-input" value={mixDegree} onChange={(e) => setMixDegree(e.target.value)} /></div>
                  )}
                  <div className="field-row"><label>Total Mixture Amount:</label><input className="mt-input" value={mixTotal} onChange={(e) => setMixTotal(e.target.value)} /></div>
                  <div className="field-row"><label>Replicates:</label><input className="mt-input" value={replicates} onChange={(e) => setReplicates(e.target.value)} /></div>
                  <div className="field-row"><label>Center points:</label><input className="mt-input" value={centerPoints} onChange={(e) => setCenterPoints(e.target.value)} /></div>
                </div>
                <div className="field-row"><label>Component Names (comma-separated):</label><input className="mt-input" value={factorNames} onChange={(e) => setFactorNames(e.target.value)} /></div>
                <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                  <div className="field-row" style={{ width: 185 }}><label>RNG Seed (blank = Set Base):</label><input className="mt-input" placeholder="e.g. 42" value={doeSeed} onChange={(e) => setDoeSeed(e.target.value)} /></div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 14 }}>
                    <input type="checkbox" checked={mixAxial} onChange={(e) => setMixAxial(e.target.checked)} />
                    Augment with axial blends
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 14 }}>
                    <input type="checkbox" checked={randomize} onChange={(e) => setRandomize(e.target.checked)} />
                    Randomize run order
                  </label>
                </div>
              </>
            )}

            {toolId === "doe-create-optimal" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Factors (2-6):</label><input className="mt-input" value={factorCount} onChange={(e) => setFactorCount(e.target.value)} /></div>
                  <div className="field-row">
                    <label>Model Terms:</label>
                    <select className="mt-select" value={optModel} onChange={(e) => setOptModel(e.target.value as any)}>
                      <option value="linear">Linear</option>
                      <option value="interactions">Linear + Interactions</option>
                      <option value="quadratic">Quadratic (RSM)</option>
                    </select>
                  </div>
                  <div className="field-row"><label>Number of Runs:</label><input className="mt-input" value={optRuns} onChange={(e) => setOptRuns(e.target.value)} /></div>
                </div>
                <div className="field-row"><label>Factor Names (comma-separated):</label><input className="mt-input" value={factorNames} onChange={(e) => setFactorNames(e.target.value)} /></div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row"><label>Low Bounds:</label><input className="mt-input" value={factorLows} onChange={(e) => setFactorLows(e.target.value)} /></div>
                  <div className="field-row"><label>High Bounds:</label><input className="mt-input" value={factorHighs} onChange={(e) => setFactorHighs(e.target.value)} /></div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field-row">
                    <label>Linear Constraints (one per line, e.g. <code>1, 1, 0 &lt;= 150</code>):</label>
                    <textarea className="mt-input" rows={2} value={optConstraints} onChange={(e) => setOptConstraints(e.target.value)} placeholder="Optional linear constraints: c1, c2, ... <= rhs" />
                  </div>
                  <div className="field-row">
                    <label>RNG Seed (blank = Set Base stream):</label>
                    <input className="mt-input" placeholder="e.g. 42" value={doeSeed} onChange={(e) => setDoeSeed(e.target.value)} />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="mt-dialog-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={loading} onClick={handleApply}>
            {loading ? "Applying..." : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
};
