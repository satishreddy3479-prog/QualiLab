import { AnalysisToolId, Worksheet, WorksheetColumn } from "../types/minitab";
import { getToolSubDialogDef } from "./toolSubdialogs";

export interface StoredColumnEntry {
  name: string;
  type: "numeric" | "text";
  values: string[];
}

function formatCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return String(Number(v.toFixed(6)));
  }
  return String(v);
}

function nextUniqueName(prefix: string, usedNames: Set<string>): string {
  let idx = 1;
  while (usedNames.has(`${prefix}${idx}`)) {
    idx += 1;
  }
  const chosen = `${prefix}${idx}`;
  usedNames.add(chosen);
  return chosen;
}

function extractVectorForStorage(
  toolId: AnalysisToolId,
  storageId: string,
  payload: Record<string, any>
): { type: "numeric" | "text"; values: unknown[]; subName?: string } | null {
  // Handle Sixpack wrapped capability
  const cap = toolId === "capability-sixpack" ? payload.capability ?? {} : payload;

  switch (storageId) {
    /* ---- Residuals & Fits ---- */
    case "fits": {
      if (payload.diagnostics?.raw_fitted) return { type: "numeric", values: payload.diagnostics.raw_fitted };
      if (payload.diagnostics?.fitted) return { type: "numeric", values: payload.diagnostics.fitted };
      if (Array.isArray(payload.fitted)) return { type: "numeric", values: payload.fitted };
      if (Array.isArray(payload.points) && payload.points.length && payload.points[0]?.fit !== undefined) {
        return { type: "numeric", values: payload.points.map((pt: any) => pt.fit) };
      }
      if (Array.isArray(payload.rows) && payload.rows[0]?.predicted_time !== undefined) {
        return { type: "numeric", values: payload.rows.map((r: any) => r.predicted_time) };
      }
      return null;
    }
    case "residuals": {
      if (payload.diagnostics?.raw_residuals) return { type: "numeric", values: payload.diagnostics.raw_residuals };
      if (payload.diagnostics?.residuals) return { type: "numeric", values: payload.diagnostics.residuals };
      if (Array.isArray(payload.residuals)) return { type: "numeric", values: payload.residuals };
      if (Array.isArray(payload.residual)) return { type: "numeric", values: payload.residual };
      if (Array.isArray(payload.points) && payload.points.length && payload.points[0]?.residual !== undefined) {
        return { type: "numeric", values: payload.points.map((pt: any) => pt.residual) };
      }
      return null;
    }
    case "std_residuals": {
      if (payload.diagnostics?.raw_std_residuals) return { type: "numeric", values: payload.diagnostics.raw_std_residuals };
      if (payload.diagnostics?.std_residuals) return { type: "numeric", values: payload.diagnostics.std_residuals };
      return null;
    }
    case "leverage": {
      if (payload.diagnostics?.raw_leverage) return { type: "numeric", values: payload.diagnostics.raw_leverage };
      if (payload.diagnostics?.leverage) return { type: "numeric", values: payload.diagnostics.leverage };
      return null;
    }
    case "cook_distance": {
      if (payload.diagnostics?.raw_cook_distance) return { type: "numeric", values: payload.diagnostics.raw_cook_distance };
      if (payload.diagnostics?.cook_distance) return { type: "numeric", values: payload.diagnostics.cook_distance };
      return null;
    }
    case "x_scores": {
      if (Array.isArray(payload.raw_x_scores)) return { type: "numeric", values: payload.raw_x_scores };
      if (Array.isArray(payload.scores_t1)) return { type: "numeric", values: payload.scores_t1 };
      if (Array.isArray(payload.scores_y) || Array.isArray(payload.x_scores)) {
        return { type: "numeric", values: payload.x_scores ?? payload.scores_y };
      }
      return null;
    }
    case "event_prob": {
      if (Array.isArray(payload.raw_event_prob)) return { type: "numeric", values: payload.raw_event_prob };
      if (Array.isArray(payload.event_prob)) return { type: "numeric", values: payload.event_prob };
      return null;
    }
    case "deviance_res": {
      if (Array.isArray(payload.raw_deviance_res)) return { type: "numeric", values: payload.raw_deviance_res };
      if (Array.isArray(payload.deviance_res)) return { type: "numeric", values: payload.deviance_res };
      return null;
    }
    case "cum_prob": {
      if (Array.isArray(payload.raw_cum_prob)) return { type: "numeric", values: payload.raw_cum_prob };
      if (Array.isArray(payload.cum_prob)) return { type: "numeric", values: payload.cum_prob };
      return null;
    }
    case "pred_class": {
      if (Array.isArray(payload.raw_pred_class)) return { type: "text", values: payload.raw_pred_class };
      if (Array.isArray(payload.pred_class)) return { type: "text", values: payload.pred_class };
      return null;
    }

    /* ---- Capability & Distribution ID ---- */
    case "cp":
      return cap.potential_within?.cp != null ? { type: "numeric", values: [cap.potential_within.cp] } : null;
    case "cpk":
      return cap.potential_within?.cpk != null ? { type: "numeric", values: [cap.potential_within.cpk] } : null;
    case "pp":
      return cap.overall?.pp != null ? { type: "numeric", values: [cap.overall.pp] } : null;
    case "ppk":
      return cap.overall?.ppk != null ? { type: "numeric", values: [cap.overall.ppk] } : null;
    case "cpm":
      return cap.overall?.cpm != null ? { type: "numeric", values: [cap.overall.cpm] } : null;
    case "mean":
      return cap.mean != null ? { type: "numeric", values: [cap.mean] } : null;
    case "sigma_within":
      return cap.sigma_within != null ? { type: "numeric", values: [cap.sigma_within] } : null;
    case "sigma_overall":
      return cap.sigma_overall != null ? { type: "numeric", values: [cap.sigma_overall] } : null;
    case "ppm_total":
      return cap.performance?.expected_overall?.ppm_total != null
        ? { type: "numeric", values: [cap.performance.expected_overall.ppm_total] }
        : null;
    case "transformed":
      return Array.isArray(cap.transformed_values)
        ? { type: "numeric", values: cap.transformed_values }
        : null;
    case "boxcox_lambda":
      return payload.boxcox_optimal_lambda != null
        ? { type: "numeric", values: [payload.boxcox_optimal_lambda] }
        : null;

    /* ---- SPC Control Charts ---- */
    case "ppoi": {
      const series =
        payload.individuals?.values ?? payload.xbar?.values ?? payload.values ?? payload.points_y;
      return Array.isArray(series) ? { type: "numeric", values: series } : null;
    }
    case "ewma":
      return Array.isArray(payload.values) ? { type: "numeric", values: payload.values } : null;
    case "c_plus":
      return Array.isArray(payload.c_plus) ? { type: "numeric", values: payload.c_plus } : null;
    case "c_minus":
      return Array.isArray(payload.c_minus_neg) ? { type: "numeric", values: payload.c_minus_neg } : null;
    case "t2val":
      return Array.isArray(payload.values) ? { type: "numeric", values: payload.values } : null;
    case "cenl": {
      const vals = payload.individuals?.values ?? payload.xbar?.values ?? payload.values ?? [];
      const len = Array.isArray(vals) ? vals.length : 1;
      const clRaw = payload.individuals?.cl_series ?? payload.xbar?.cl_series ?? payload.individuals?.cl ?? payload.xbar?.cl ?? payload.cl;
      if (Array.isArray(clRaw)) return { type: "numeric", values: clRaw };
      if (typeof clRaw === "number") return { type: "numeric", values: Array(len).fill(clRaw) };
      return null;
    }
    case "ucl": {
      const vals = payload.individuals?.values ?? payload.xbar?.values ?? payload.values ?? [];
      const len = Array.isArray(vals) ? vals.length : 1;
      const uclRaw = payload.individuals?.ucl_series ?? payload.individuals?.ucl ?? payload.xbar?.ucl ?? payload.ucl;
      if (Array.isArray(uclRaw)) return { type: "numeric", values: uclRaw };
      if (typeof uclRaw === "number") return { type: "numeric", values: Array(len).fill(uclRaw) };
      return null;
    }
    case "lcl": {
      const vals = payload.individuals?.values ?? payload.xbar?.values ?? payload.values ?? [];
      const len = Array.isArray(vals) ? vals.length : 1;
      const lclRaw = payload.individuals?.lcl_series ?? payload.individuals?.lcl ?? payload.xbar?.lcl ?? payload.lcl;
      if (Array.isArray(lclRaw)) return { type: "numeric", values: lclRaw };
      if (typeof lclRaw === "number") return { type: "numeric", values: Array(len).fill(lclRaw) };
      return null;
    }
    case "disp": {
      const disp = payload.moving_range?.values ?? payload.dispersion?.values;
      return Array.isArray(disp) ? { type: "numeric", values: disp } : null;
    }
    case "sigma":
      return payload.sigma_within != null ? { type: "numeric", values: [payload.sigma_within] } : null;
    case "tfail": {
      const vals = payload.individuals?.values ?? payload.xbar?.values ?? payload.values ?? payload.c_plus ?? [];
      const len = Array.isArray(vals) ? vals.length : 0;
      const flags = Array(len).fill(0);
      const viols = [
        ...(payload.individuals?.violations ?? []),
        ...(payload.xbar?.violations ?? []),
        ...(payload.violations ?? []),
      ];
      viols.forEach((v: any) => {
        if (typeof v?.index === "number" && v.index >= 0 && v.index < len) {
          flags[v.index] = 1;
        }
      });
      return len > 0 ? { type: "numeric", values: flags } : null;
    }

    /* ---- Time Series ---- */
    case "forecasts":
      return Array.isArray(payload.forecasts) && payload.forecasts.length > 0
        ? { type: "numeric", values: payload.forecasts }
        : null;
    case "fclo":
      return Array.isArray(payload.forecast_ci_low) && payload.forecast_ci_low.length > 0
        ? { type: "numeric", values: payload.forecast_ci_low }
        : null;
    case "fchi":
      return Array.isArray(payload.forecast_ci_high) && payload.forecast_ci_high.length > 0
        ? { type: "numeric", values: payload.forecast_ci_high }
        : null;
    case "trend":
      return Array.isArray(payload.trend) ? { type: "numeric", values: payload.trend } : null;
    case "seasonal":
      return Array.isArray(payload.seasonal) ? { type: "numeric", values: payload.seasonal } : null;
    case "sadj":
      return Array.isArray(payload.seasonally_adjusted) ? { type: "numeric", values: payload.seasonally_adjusted } : null;
    case "acf":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.acf) } : null;
    case "pacf":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.pacf) } : null;
    case "ccf":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.ccf) } : null;

    /* ---- Multivariate ---- */
    case "scores":
      return Array.isArray(payload.scores_pc1)
        ? { type: "numeric", values: payload.scores_pc1 }
        : Array.isArray(payload.factor_scores_1)
          ? { type: "numeric", values: payload.factor_scores_1 }
          : null;
    case "eigenvalues":
      return Array.isArray(payload.eigen_table)
        ? { type: "numeric", values: payload.eigen_table.map((r: any) => r.eigenvalue) }
        : null;
    case "communalities":
      return Array.isArray(payload.loadings)
        ? { type: "numeric", values: payload.loadings.map((r: any) => r.communality) }
        : null;
    case "clusters":
      return Array.isArray(payload.assignments) ? { type: "numeric", values: payload.assignments } : null;
    case "var_clusters":
      return Array.isArray(payload.clusters) ? { type: "numeric", values: payload.clusters.map((r: any) => r.cluster) } : null;
    case "pred_group":
      return Array.isArray(payload.predicted_groups) ? { type: "text", values: payload.predicted_groups } : null;
    case "row_coords":
      return Array.isArray(payload.row_coords) ? { type: "numeric", values: payload.row_coords.map((r: any) => r.dim1) } : null;
    case "col_coords":
      return Array.isArray(payload.col_coords) ? { type: "numeric", values: payload.col_coords.map((r: any) => r.dim1) } : null;

    /* ---- Reliability ---- */
    case "surv_times":
      return Array.isArray(payload.km_curve) ? { type: "numeric", values: payload.km_curve.map((r: any) => r.time) } : null;
    case "survival":
      return Array.isArray(payload.km_curve) ? { type: "numeric", values: payload.km_curve.map((r: any) => r.survival) } : null;
    case "hazard_ratios":
      return Array.isArray(payload.coefficients) ? { type: "numeric", values: payload.coefficients.map((c: any) => c.hazard_ratio) } : null;
    case "pred_fails":
      return Array.isArray(payload.forecast_table)
        ? { type: "numeric", values: payload.forecast_table.map((r: any) => r.expected_failures) }
        : null;
    case "cum_fails":
      return Array.isArray(payload.forecast_table)
        ? { type: "numeric", values: payload.forecast_table.map((r: any) => r.cumulative_failures) }
        : null;

    /* ---- MSA / DOE / Tables ---- */
    case "study_var": {
      const sv = payload.gage_rr?.pct_study_var ?? payload.components?.[0]?.pct_study_var;
      return sv != null ? { type: "numeric", values: [sv] } : null;
    }
    case "ndc":
      return payload.ndc != null ? { type: "numeric", values: [payload.ndc] } : null;
    case "cg":
      return payload.cg != null ? { type: "numeric", values: [payload.cg] } : null;
    case "cgk":
      return payload.cgk != null ? { type: "numeric", values: [payload.cgk] } : null;
    case "bias_values":
      return Array.isArray(payload.bias_by_reference)
        ? { type: "numeric", values: payload.bias_by_reference.map((r: any) => r.bias) }
        : null;
    case "snr":
      return Array.isArray(payload.run_snr) ? { type: "numeric", values: payload.run_snr } : null;
    case "means":
      return Array.isArray(payload.run_means) ? { type: "numeric", values: payload.run_means } : null;
    case "run_vals":
      return Array.isArray(payload.values) ? { type: "numeric", values: payload.values } : null;
    case "vals":
      return Array.isArray(payload.rows) ? { type: "text", values: payload.rows.map((r: any) => r.value) } : null;
    case "counts":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.count) } : null;
    case "percents":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.percent) } : null;
    case "expected":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.expected) } : null;
    case "contrib":
      return Array.isArray(payload.rows) ? { type: "numeric", values: payload.rows.map((r: any) => r.contribution) } : null;
    case "chi2_stats":
      return payload.pearson_chi2 != null
        ? { type: "numeric", values: [payload.pearson_chi2, payload.pearson_p_value] }
        : null;
    case "corr_matrix":
      return Array.isArray(payload.matrix) && payload.matrix.length > 0
        ? { type: "numeric", values: payload.matrix[0] }
        : null;
    case "stdevs":
      return Array.isArray(payload.groups) ? { type: "numeric", values: payload.groups.map((g: any) => g.stdev) } : null;
    case "variances":
      return Array.isArray(payload.groups) ? { type: "numeric", values: payload.groups.map((g: any) => g.variance) } : null;
    default:
      return null;
  }
}

export function extractStorageColumns(
  toolId: AnalysisToolId,
  payload: Record<string, any>,
  selectedStorageIds: string[],
  existingWorksheet: Worksheet
): StoredColumnEntry[] {
  if (!selectedStorageIds || selectedStorageIds.length === 0) return [];
  const def = getToolSubDialogDef(toolId);
  const optMap = new Map((def.storageOptions ?? []).map((o) => [o.id, o]));
  const usedNames = new Set(
    existingWorksheet.columns.map((c) => c.name.trim()).filter(Boolean)
  );

  const out: StoredColumnEntry[] = [];
  for (const sid of selectedStorageIds) {
    const opt = optMap.get(sid);
    if (!opt) continue;

    // Special multi-column extraction for PCA PC1 + PC2
    if (toolId === "mv-pca" && sid === "scores" && Array.isArray(payload.scores_pc1)) {
      out.push({
        name: nextUniqueName("PC1_", usedNames),
        type: "numeric",
        values: payload.scores_pc1.map(formatCell),
      });
      if (Array.isArray(payload.scores_pc2)) {
        out.push({
          name: nextUniqueName("PC2_", usedNames),
          type: "numeric",
          values: payload.scores_pc2.map(formatCell),
        });
      }
      continue;
    }

    // Special multi-column extraction for Correlation matrix rows
    if (toolId === "correlation" && sid === "corr_matrix" && Array.isArray(payload.matrix)) {
      const labels: string[] = payload.labels ?? [];
      payload.matrix.forEach((row: unknown[], idx: number) => {
        const prefix = labels[idx] ? `CORR_${labels[idx].replace(/\s+/g, "_")}_` : "CORR";
        out.push({
          name: nextUniqueName(prefix, usedNames),
          type: "numeric",
          values: row.map(formatCell),
        });
      });
      continue;
    }

    const extracted = extractVectorForStorage(toolId, sid, payload);
    if (!extracted || extracted.values.length === 0) continue;
    out.push({
      name: nextUniqueName(opt.colPrefix, usedNames),
      type: extracted.type,
      values: extracted.values.map(formatCell),
    });
  }
  return out;
}

function isColEmpty(col: WorksheetColumn): boolean {
  if (col.name.trim() !== "") return false;
  return col.values.every((v) => v.trim() === "");
}

export function applyStoredColumnsToWorksheet(
  worksheet: Worksheet,
  entries: StoredColumnEntry[]
): { nextWorksheet: Worksheet; storedNames: string[] } {
  if (entries.length === 0) {
    return { nextWorksheet: worksheet, storedNames: [] };
  }
  const cols: WorksheetColumn[] = worksheet.columns.map((c) => ({
    ...c,
    values: [...c.values],
  }));
  const maxRows = Math.max(
    cols[0]?.values.length ?? 25,
    ...entries.map((e) => e.values.length)
  );
  cols.forEach((c) => {
    while (c.values.length < maxRows) c.values.push("");
  });

  const storedNames: string[] = [];
  for (const entry of entries) {
    const padded = [...entry.values];
    while (padded.length < maxRows) padded.push("");
    const emptySlot = cols.find((c) => isColEmpty(c));
    if (emptySlot) {
      emptySlot.name = entry.name;
      emptySlot.type = entry.type;
      emptySlot.values = padded;
    } else {
      cols.push({
        id: `C${cols.length + 1}`,
        name: entry.name,
        type: entry.type,
        values: padded,
      });
    }
    storedNames.push(entry.name);
  }

  return {
    nextWorksheet: { ...worksheet, columns: cols },
    storedNames,
  };
}
