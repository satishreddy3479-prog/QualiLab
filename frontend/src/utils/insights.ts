import { AnalysisToolId, OutputItem } from "../types/minitab";

export type CategoryKey = "basic" | "quality" | "spc" | "doe-mv" | "ts-rel";

export interface ToolCategoryMeta {
  key: CategoryKey;
  label: string;
}

export interface KpiTile {
  label: string;
  value: string;
  sub?: string;
  tone: "good" | "warn" | "bad" | "info";
}

export interface InsightBanner {
  tone: "good" | "warn" | "bad" | "info";
  headline: string;
  detail?: string;
}

const SPC_TOOLS = new Set<string>([
  "imr-chart", "xbar-r-chart", "xbar-s-chart", "p-chart", "np-chart",
  "c-chart", "u-chart", "laney-attribute", "ewma-chart", "cusum-chart",
  "rare-event-chart", "hotelling-t2",
]);

const CAPABILITY_TOOLS = new Set<string>([
  "capability-normal", "capability-nonnormal", "capability-between-within", "capability-sixpack",
]);

const MSA_TOOLS = new Set<string>([
  "gage-rr", "gage-rr-nested", "type1-gage", "gage-linearity-bias", "attribute-agreement",
]);

const QUALITY_TOOLS = new Set<string>([
  "pareto-chart", "run-chart", "identify-dist", "tolerance-interval", "acceptance-sampling",
]);

export function getStatMenuCategoryKey(categoryName: string): CategoryKey {
  if (categoryName === "Control Charts") return "spc";
  if (categoryName === "Quality Tools") return "quality";
  if (categoryName === "DOE" || categoryName === "Multivariate" || categoryName === "Regression" || categoryName === "ANOVA") return "doe-mv";
  if (categoryName === "Time Series" || categoryName === "Reliability/Survival") return "ts-rel";
  return "basic";
}

export function getToolCategoryMeta(toolId: AnalysisToolId): ToolCategoryMeta {
  if (toolId === "calc-output") return { key: "basic", label: "CALC" };
  if (CAPABILITY_TOOLS.has(toolId)) return { key: "quality", label: "CAPABILITY ANALYSIS" };
  if (MSA_TOOLS.has(toolId)) return { key: "quality", label: "MEASUREMENT SYSTEMS (MSA)" };
  if (QUALITY_TOOLS.has(toolId)) return { key: "quality", label: "QUALITY TOOLS" };
  if (SPC_TOOLS.has(toolId)) return { key: "spc", label: "SPC Control" };
  if (
    toolId.startsWith("doe-") ||
    toolId.startsWith("taguchi-") ||
    toolId.startsWith("mv-") ||
    toolId === "regression" ||
    toolId === "fitted-line" ||
    toolId.includes("logistic") ||
    toolId.includes("regression") ||
    toolId.includes("anova") ||
    toolId === "glm" ||
    toolId === "manova" ||
    toolId === "equal-variances"
  ) {
    return { key: "doe-mv", label: "DOE / Modeling" };
  }
  if (toolId.startsWith("ts-") || toolId.startsWith("rel-")) {
    return { key: "ts-rel", label: "TS / Reliability" };
  }
  return { key: "basic", label: "Basic / Graph" };
}

function fmtNum(v: number, digits = 4): string {
  if (!Number.isFinite(v)) return "*";
  if (Math.abs(v) > 0 && Math.abs(v) < 0.0005) return v.toExponential(2);
  return Number(v.toFixed(digits)).toString();
}

function findFinitePValue(p: Record<string, any>): number | null {
  if (typeof p.p_value === "number" && Number.isFinite(p.p_value)) return p.p_value;
  if (Array.isArray(p.anova_table) && p.anova_table.length > 0) {
    const first = p.anova_table.find((r: any) => typeof r?.p_value === "number" && Number.isFinite(r.p_value));
    if (first) return first.p_value;
  }
  if (Array.isArray(p.terms) && p.terms.length > 0) {
    const first = p.terms.find((r: any) => typeof r?.p_value === "number" && Number.isFinite(r.p_value));
    if (first) return first.p_value;
  }
  return null;
}

export function computeInsightBanner(item: OutputItem): InsightBanner | null {
  const p = (item.payload ?? {}) as Record<string, any>;

  // 1. Process Capability
  if (
    item.toolId === "capability-normal" ||
    item.toolId === "capability-sixpack" ||
    item.toolId === "capability-nonnormal"
  ) {
    const cap = item.toolId === "capability-sixpack" ? p.capability : p;
    const cpkRaw = cap?.potential_within?.cpk ?? cap?.overall?.ppk;
    if (typeof cpkRaw === "number" && Number.isFinite(cpkRaw)) {
      const label = cap?.potential_within?.cpk != null ? "Cpk" : "Ppk";
      if (cpkRaw >= 1.33) {
        return {
          tone: "good",
          headline: `Process Capable: ${label} = ${cpkRaw.toFixed(2)} ≥ 1.33`,
          detail: "Short-term process spread fits comfortably within specification limits.",
        };
      }
      if (cpkRaw >= 1.0) {
        return {
          tone: "warn",
          headline: `Marginally Capable: 1.00 ≤ ${label} = ${cpkRaw.toFixed(2)} < 1.33`,
          detail: "Monitor process centering and variation to reach ≥ 1.33 target.",
        };
      }
      return {
        tone: "bad",
        headline: `Not Capable: ${label} = ${cpkRaw.toFixed(2)} < 1.00`,
        detail: "Process spread or centering exceeds specification limits.",
      };
    }
  }

  // 2. Gage R&R Study
  if (item.toolId === "gage-rr" || item.toolId === "gage-rr-nested") {
    const grrRow = Array.isArray(p.components)
      ? p.components.find((c: any) => String(c?.source ?? "").includes("Total Gage R&R"))
      : null;
    const pctSv = grrRow?.pct_study_var;
    if (typeof pctSv === "number" && Number.isFinite(pctSv)) {
      const ndc = typeof p.ndc === "number" ? ` • ndc = ${p.ndc}` : "";
      if (pctSv <= 10.0) {
        return {
          tone: "good",
          headline: `Measurement System Acceptable: %Study Var = ${pctSv.toFixed(2)}% ≤ 10%${ndc}`,
        };
      }
      if (pctSv <= 30.0) {
        return {
          tone: "warn",
          headline: `Measurement System Marginal: 10% < %Study Var = ${pctSv.toFixed(2)}% ≤ 30%${ndc}`,
        };
      }
      return {
        tone: "bad",
        headline: `Measurement System Unacceptable: %Study Var = ${pctSv.toFixed(2)}% > 30%${ndc}`,
      };
    }
  }

  // 3. Control Charts (I-MR, Xbar-R, Xbar-S, Attribute, EWMA, CUSUM, Hotelling T2)
  if (
    item.toolId === "imr-chart" ||
    item.toolId === "xbar-r-chart" ||
    item.toolId === "xbar-s-chart" ||
    item.toolId === "p-chart" ||
    item.toolId === "np-chart" ||
    item.toolId === "c-chart" ||
    item.toolId === "u-chart" ||
    item.toolId === "laney-attribute" ||
    item.toolId === "ewma-chart" ||
    item.toolId === "cusum-chart" ||
    item.toolId === "rare-event-chart" ||
    item.toolId === "hotelling-t2"
  ) {
    const v1 = Array.isArray(p.individuals?.violations) ? p.individuals.violations.length : 0;
    const v2 = Array.isArray(p.moving_range?.violations) ? p.moving_range.violations.length : 0;
    const v3 = Array.isArray(p.xbar?.violations) ? p.xbar.violations.length : 0;
    const v4 = Array.isArray(p.dispersion?.violations) ? p.dispersion.violations.length : 0;
    const vDirect = Array.isArray(p.violations) ? p.violations.length : 0;
    const totalViolations = v1 + v2 + v3 + v4 + vDirect;
    if (totalViolations === 0) {
      return {
        tone: "good",
        headline: "In Statistical Control: 0 out-of-control rule violations detected",
      };
    }
    return {
      tone: "bad",
      headline: `Out of Control: ${totalViolations} special-cause rule violation${totalViolations === 1 ? "" : "s"} detected`,
      detail: "Inspect red highlighted points and tooltips for specific Nelson/UCL signals.",
    };
  }

  // 4. Multi-Test Normality & Subtle Departure Diagnostics
  if (item.toolId === "probability-plot" && typeof p.anderson_darling?.p_value === "number") {
    const pv = p.anderson_darling.p_value;
    const subtle = p.subtle_diagnostics as Record<string, any> | undefined;
    if (subtle && subtle.consensus_normal === false && pv >= 0.05) {
      return {
        tone: "warn",
        headline: `Subtle Departure Flagged (${subtle.shape_classification || "Non-Normal"}): ${subtle.strictest_test} p = ${fmtNum(subtle.strictest_p_value, 4)} < 0.05 (AD p = ${fmtNum(pv, 3)})`,
        detail: "Inspect the Detrended Worm Plot view & Multi-Test Battery below for localized shifts or bimodality.",
      };
    }
    if (pv >= 0.05) {
      return {
        tone: "good",
        headline: `Consistent with Normal Distribution: AD p = ${fmtNum(pv, 3)} ≥ 0.05`,
        detail: subtle?.shape_classification ? `Classification: ${subtle.shape_classification} • Multi-test battery consensus normal.` : undefined,
      };
    }
    return {
      tone: "warn",
      headline: `Non-Normal Data Detected (${subtle?.shape_classification || "Reject H₀"}): AD p = ${fmtNum(pv, 4)} < 0.05`,
    };
  }

  // 5. Regression / DOE model summary + p-value
  if (p.model_summary && typeof p.model_summary?.r_sq === "number") {
    const pVal = findFinitePValue(p);
    const rSqStr = `R² = ${p.model_summary.r_sq.toFixed(2)}%`;
    if (pVal !== null) {
      return {
        tone: pVal < 0.05 ? "good" : "info",
        headline:
          pVal < 0.05
            ? `Statistically Significant Model: p = ${fmtNum(pVal)} < 0.05 (${rSqStr})`
            : `Model Term Not Significant at α=0.05: p = ${fmtNum(pVal)} (${rSqStr})`,
      };
    }
    return {
      tone: "info",
      headline: `Model Fit Summary: ${rSqStr}`,
    };
  }

  // 6. Reliability Weibull Summary
  if (item.toolId === "rel-weibull" && typeof p.shape === "number" && typeof p.b10_life === "number") {
    return {
      tone: "info",
      headline: `Weibull Fit: Shape β = ${p.shape.toFixed(3)} • Scale η = ${p.scale.toFixed(2)} • B10 Life = ${p.b10_life.toFixed(2)}`,
    };
  }

  // 7. Generic Hypothesis / ANOVA / Correlation / Chi-Square p-value
  const pVal = findFinitePValue(p);
  if (pVal !== null) {
    if (pVal < 0.05) {
      return {
        tone: "good",
        headline: `Statistically Significant: p = ${fmtNum(pVal)} < 0.05`,
        detail: typeof p.decision === "string" ? p.decision : undefined,
      };
    }
    return {
      tone: "info",
      headline: `Not Statistically Significant: p = ${fmtNum(pVal)} ≥ 0.05`,
      detail: typeof p.decision === "string" ? p.decision : undefined,
    };
  }

  return null;
}

export function computeKpiTiles(item: OutputItem): KpiTile[] {
  const p = (item.payload ?? {}) as Record<string, any>;
  const tiles: KpiTile[] = [];

  // Capability KPIs
  if (
    item.toolId === "capability-normal" ||
    item.toolId === "capability-sixpack" ||
    item.toolId === "capability-nonnormal"
  ) {
    const cap = item.toolId === "capability-sixpack" ? p.capability : p;
    const cpk = cap?.potential_within?.cpk;
    const cp = cap?.potential_within?.cp;
    const ppk = cap?.overall?.ppk;
    const ppm = cap?.performance_ppm?.observed?.ppm_total ?? cap?.performance_ppm?.expected_overall?.ppm_total;
    if (typeof cpk === "number" && Number.isFinite(cpk)) {
      tiles.push({
        label: "Cpk (Within)",
        value: cpk.toFixed(2),
        sub: cpk >= 1.33 ? "Target ≥ 1.33 Met" : cpk >= 1.0 ? "Marginal (1.0–1.33)" : "Below 1.00",
        tone: cpk >= 1.33 ? "good" : cpk >= 1.0 ? "warn" : "bad",
      });
    }
    if (typeof cp === "number" && Number.isFinite(cp)) {
      tiles.push({
        label: "Cp (Potential)",
        value: cp.toFixed(2),
        tone: cp >= 1.33 ? "good" : cp >= 1.0 ? "warn" : "bad",
      });
    }
    if (typeof ppk === "number" && Number.isFinite(ppk)) {
      tiles.push({
        label: "Ppk (Overall)",
        value: ppk.toFixed(2),
        tone: ppk >= 1.33 ? "good" : ppk >= 1.0 ? "warn" : "bad",
      });
    }
    if (typeof ppm === "number" && Number.isFinite(ppm)) {
      tiles.push({
        label: "PPM Total",
        value: ppm >= 100 ? Math.round(ppm).toLocaleString() : ppm.toFixed(2),
        tone: ppm <= 63 ? "good" : ppm <= 2700 ? "warn" : "bad",
      });
    }
    return tiles;
  }

  // Gage R&R KPIs
  if (item.toolId === "gage-rr" || item.toolId === "gage-rr-nested") {
    const grrRow = Array.isArray(p.components)
      ? p.components.find((c: any) => String(c?.source ?? "").includes("Total Gage R&R"))
      : null;
    if (typeof grrRow?.pct_study_var === "number" && Number.isFinite(grrRow.pct_study_var)) {
      const sv = grrRow.pct_study_var;
      tiles.push({
        label: "%Study Var (GRR)",
        value: `${sv.toFixed(2)}%`,
        sub: sv <= 10 ? "≤ 10% Acceptable" : sv <= 30 ? "10–30% Marginal" : "> 30% Unacceptable",
        tone: sv <= 10 ? "good" : sv <= 30 ? "warn" : "bad",
      });
    }
    if (typeof grrRow?.pct_contribution === "number" && Number.isFinite(grrRow.pct_contribution)) {
      tiles.push({
        label: "%Contribution",
        value: `${grrRow.pct_contribution.toFixed(2)}%`,
        tone: "info",
      });
    }
    if (typeof p.ndc === "number" && Number.isFinite(p.ndc)) {
      tiles.push({
        label: "ndc (Distinct Cat.)",
        value: String(p.ndc),
        sub: p.ndc >= 5 ? "≥ 5 Adequate" : "< 5 Low Discrimination",
        tone: p.ndc >= 5 ? "good" : "warn",
      });
    }
    return tiles;
  }

  // SPC Control Charts
  if (SPC_TOOLS.has(item.toolId)) {
    const vCount =
      (Array.isArray(p.individuals?.violations) ? p.individuals.violations.length : 0) +
      (Array.isArray(p.moving_range?.violations) ? p.moving_range.violations.length : 0) +
      (Array.isArray(p.xbar?.violations) ? p.xbar.violations.length : 0) +
      (Array.isArray(p.dispersion?.violations) ? p.dispersion.violations.length : 0) +
      (Array.isArray(p.violations) ? p.violations.length : 0);
    tiles.push({
      label: "Out-of-Control Signals",
      value: String(vCount),
      sub: vCount === 0 ? "Stable Process" : "Special Cause Detected",
      tone: vCount === 0 ? "good" : "bad",
    });
    const cl = p.individuals?.cl ?? p.xbar?.cl ?? p.cl;
    if (typeof cl === "number" && Number.isFinite(cl)) {
      tiles.push({ label: "Center Line (CL)", value: fmtNum(cl, 4), tone: "info" });
    }
    const ucl = p.individuals?.ucl ?? p.xbar?.ucl ?? p.ucl;
    if (typeof ucl === "number" && Number.isFinite(ucl)) {
      tiles.push({ label: "UCL", value: fmtNum(ucl, 4), tone: "info" });
    }
    const lcl = p.individuals?.lcl ?? p.xbar?.lcl ?? p.lcl;
    if (typeof lcl === "number" && Number.isFinite(lcl)) {
      tiles.push({ label: "LCL", value: fmtNum(lcl, 4), tone: "info" });
    }
    return tiles;
  }

  // Descriptive Stats (first row summary)
  if (item.toolId === "descriptive" && Array.isArray(p.rows) && p.rows.length > 0) {
    const r = p.rows[0];
    if (typeof r.mean === "number" && Number.isFinite(r.mean)) {
      tiles.push({ label: `${r.variable} Mean`, value: fmtNum(r.mean, 4), tone: "info" });
    }
    if (typeof r.stdev === "number" && Number.isFinite(r.stdev)) {
      tiles.push({ label: "StDev", value: fmtNum(r.stdev, 4), tone: "info" });
    }
    if (typeof r.median === "number" && Number.isFinite(r.median)) {
      tiles.push({ label: "Median", value: fmtNum(r.median, 4), tone: "info" });
    }
    if (typeof r.n === "number") {
      tiles.push({ label: "Sample Size (N)", value: String(r.n), sub: r.n_missing ? `${r.n_missing} missing` : "Complete", tone: "info" });
    }
    return tiles;
  }

  // Regression / DOE / ANOVA / Hypothesis generic KPIs
  const rSq = p.model_summary?.r_sq;
  if (typeof rSq === "number" && Number.isFinite(rSq)) {
    tiles.push({
      label: "R-Sq",
      value: `${rSq.toFixed(2)}%`,
      tone: rSq >= 75 ? "good" : rSq >= 40 ? "warn" : "info",
    });
  }
  const rSqAdj = p.model_summary?.r_sq_adj;
  if (typeof rSqAdj === "number" && Number.isFinite(rSqAdj)) {
    tiles.push({ label: "R-Sq(adj)", value: `${rSqAdj.toFixed(2)}%`, tone: "info" });
  }
  const pv = findFinitePValue(p);
  if (pv !== null) {
    tiles.push({
      label: "P-Value",
      value: fmtNum(pv, 4),
      sub: pv < 0.05 ? "Significant (α = 0.05)" : "Not Significant",
      tone: pv < 0.05 ? "good" : "info",
    });
  }
  if (typeof p.t_value === "number" && Number.isFinite(p.t_value)) {
    tiles.push({ label: "T-Value", value: fmtNum(p.t_value, 3), tone: "info" });
  }
  if (typeof p.shape === "number" && Number.isFinite(p.shape)) {
    tiles.push({ label: "Weibull Shape (β)", value: fmtNum(p.shape, 3), tone: "info" });
  }
  if (typeof p.b10_life === "number" && Number.isFinite(p.b10_life)) {
    tiles.push({ label: "B10 Life", value: fmtNum(p.b10_life, 2), tone: "info" });
  }

  return tiles.slice(0, 4);
}
