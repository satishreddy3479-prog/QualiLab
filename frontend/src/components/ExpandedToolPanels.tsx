import React from "react";
import { AnalysisToolId } from "../types/minitab";
import { postStat } from "../utils/api";

export const EXPANDED_TOOL_TITLES: Partial<Record<AnalysisToolId, string>> = {
  "one-sample-z": "1-Sample Z",
  "poisson-rate-1sample": "1-Sample Poisson Rate",
  "poisson-rate-2sample": "2-Sample Poisson Rate",
  "variance-1sample": "1 Variance Test",
  "variance-2sample": "2 Variances Test",
  correlation: "Correlation Matrix",
  "grubbs-outlier": "Outlier Test (Grubbs')",
  "poisson-gof": "Goodness-of-Fit Test for Poisson",
  "fitted-line": "Fitted Line Plot",
  "binary-logistic": "Fit Binary Logistic Model",
  "poisson-regression": "Fit Poisson Regression Model",
  "two-way-anova": "Two-Way ANOVA (Balanced)",
  "equal-variances": "Test for Equal Variances",
  "rare-event-chart": "Rare Event Control Chart (G / T)",
  "laney-attribute": "Laney Attribute Chart (P' / U')",
  "run-chart": "Run Chart",
  "tolerance-interval": "Tolerance Intervals (Normal & Nonparametric)",
  "acceptance-sampling": "Acceptance Sampling by Attributes",
  "type1-gage": "Type 1 Gage Study",
  "gage-linearity-bias": "Gage Linearity and Bias Study",
  "attribute-agreement": "Attribute Agreement Analysis",
  "gage-rr-nested": "Gage R&R Study (Nested — ANOVA)",
  "taguchi-analyze": "Analyze Taguchi Design (S/N Ratio)",
  "sign-test": "1-Sample Sign Test",
  "moods-median": "Mood's Median Test",
  friedman: "Friedman Test",
  "runs-test": "Runs Test for Randomness",
  tally: "Tally Individual Variables",
  "chi-square-gof": "Chi-Square Goodness-of-Fit (One Variable)",
  "equiv-1sample": "1-Sample Equivalence Test (TOST)",
  "equiv-2sample": "2-Sample Equivalence Test (TOST)",
  "equiv-paired": "Paired Equivalence Test (TOST)",
  "ts-trend": "Trend Analysis",
  "ts-moving-avg": "Moving Average",
  "ts-single-exp": "Single Exponential Smoothing",
  "ts-double-exp": "Double Exponential Smoothing",
  "ts-acf-pacf": "Autocorrelation & Partial Autocorrelation (ACF/PACF)",
  "ts-adf": "Augmented Dickey-Fuller Test (Stationarity)",
  "mv-pca": "Principal Components Analysis (PCA)",
  "mv-kmeans": "K-Means Cluster Analysis",
  "rel-weibull": "Distribution Analysis (Weibull Right-Censored)",
  "power-estimation": "Sample Size for Estimation",
  "power-calculate": "Power and Sample Size Calculator",
  glm: "General Linear Model (Type III SS)",
  "nested-anova": "Fully Nested ANOVA",
  manova: "General MANOVA (Wilks / Pillai / Hotelling / Roy)",
  "ordinal-logistic": "Ordinal Logistic Regression",
  "nominal-logistic": "Nominal Logistic Regression",
  "orthogonal-regression": "Orthogonal Regression (Deming / TLS)",
  "pls-regression": "Partial Least Squares (PLS) Regression",
  "ts-arima": "ARIMA / SARIMA Model",
  "ts-winters": "Winters' Method (Triple Exponential Smoothing)",
  "ts-decomposition": "Seasonal Decomposition",
  "ts-ccf": "Cross Correlation Function (CCF)",
  "hotelling-t2": "Hotelling's T² Multivariate Control Chart",
  "equiv-crossover-2x2": "2x2 Crossover Equivalence Test (TOST)",
  "mv-factor": "Factor Analysis (PC / Maximum Likelihood)",
  "mv-discriminant": "Discriminant Analysis (LDA / QDA)",
  "mv-correspondence": "Simple Correspondence Analysis",
  "mv-var-cluster": "Hierarchical Variable Clustering",
  "rel-cox": "Cox Proportional Hazards Regression",
  "rel-probit": "Probit Analysis (Fiducial CIs)",
  "rel-life-regression": "Regression with Life Data (Right-Censored MLE)",
  "rel-alt": "Accelerated Life Testing (ALT)",
  "rel-warranty": "Warranty Analysis (Pre/Post-Process Prediction)",
  "doe-analyze-mixture": "Analyze Mixture Design (Scheffé Canonical)",
  covariance: "Covariance Matrix",
  "best-subsets": "Best Subsets Regression",
  anom: "Analysis of Means (ANOM)",
  "item-analysis": "Item Analysis (Cronbach's Alpha)",
  "cross-tab": "Cross Tabulation & Chi-Square / Fisher",
  "best-arima": "Best ARIMA (Automated AIC Selection)",
  "pairwise-averages": "Pairwise Averages (Walsh)",
  "pairwise-differences": "Pairwise Differences",
  "pairwise-slopes": "Pairwise Slopes (Theil-Sen)",
  "spc-diagnostic": "P / U Chart Diagnostic (Overdispersion)",
  "johnson-transform": "Johnson Transformation",
  "capability-bw": "Between / Within Capability Analysis",
  "emp-crossed": "EMP Study (Wheeler Intraclass Correlation)",
  "variables-sampling": "Variables Acceptance Sampling Plan",
  "crow-amsaa": "Crow-AMSAA Reliability Growth (NHPP)",
  "ml-cart": "CART Classification / Regression Tree",
  "ml-random-forest": "Random Forest (Bagged Ensemble)",
  "ml-gradient-boosting": "Gradient Boosting Machine",
  "ml-automl": "AutoML Cross-Validated Model Tournament",
  "mv-cluster-obs": "Cluster Observations (Hierarchical)",
  "mv-mca": "Multiple Correspondence Analysis (MCA)",
  "ts-differences": "Time Series Differences",
  "ts-lag": "Time Series Lag",
  "ts-box-cox": "Box-Cox Transformation",
  "tables-descriptive": "Table of Descriptive Statistics",
};

export function isExpandedTool(toolId: AnalysisToolId): boolean {
  return toolId in EXPANDED_TOOL_TITLES;
}

export const EXPANDED_NO_PRIMARY_COL: ReadonlySet<AnalysisToolId> = new Set([
  "poisson-rate-1sample",
  "poisson-rate-2sample",
  "acceptance-sampling",
  "power-estimation",
  "power-calculate",
  "correlation",
  "moods-median",
  "friedman",
  "mv-pca",
  "mv-kmeans",
  "manova",
  "hotelling-t2",
  "mv-factor",
  "mv-var-cluster",
  "covariance",
  "item-analysis",
  "variables-sampling",
  "mv-cluster-obs",
  "mv-mca",
]);

export interface ExpandedPanelContext {
  toolId: AnalysisToolId;
  primaryCol: string;
  secondaryCol: string;
  thirdCol: string;
  multiCols: string[];
  multiCols2: string[];
  focusedField: string;
  setFocusedField: (f: string) => void;
  setPrimaryCol: (c: string) => void;
  setSecondaryCol: (c: string) => void;
  setThirdCol: (c: string) => void;
  setMultiCols: React.Dispatch<React.SetStateAction<string[]>>;
  setMultiCols2: React.Dispatch<React.SetStateAction<string[]>>;
  colLabel: (id: string) => string;
  getSlice: (id: string, len?: number) => string[];
  extra: Record<string, string>;
  subState?: Record<string, any>;
  setExtraVal: (key: string, val: string) => void;
}

function reqNum(val: string | undefined, label: string): number {
  if (!val || !val.trim()) throw new Error(`Please enter ${label}.`);
  const n = Number(val);
  if (!Number.isFinite(n)) throw new Error(`${label} must be a valid finite number.`);
  return n;
}

export async function runExpandedTool(
  ctx: ExpandedPanelContext,
  onResult: (title: string, toolId: AnalysisToolId, payload: Record<string, unknown>) => void
): Promise<void> {
  const { toolId, primaryCol, secondaryCol, thirdCol, multiCols, colLabel, getSlice, extra } = ctx;
  const opts: Record<string, any> = { ...extra, ...(ctx.subState ?? {}) };
  const conf = (Number(opts.confidence ?? "95") || 95) / 100.0;
  const alpha = Number(opts.alpha ?? "0.05") || 0.05;
  const alt = (opts.alternative ?? "two-sided") as "two-sided" | "less" | "greater";

  switch (toolId) {
    case "one-sample-z": {
      const sigma = reqNum(extra.knownSigma, "Known standard deviation (σ)");
      const hMean = Number(extra.hypMean ?? "0") || 0;
      const data = await postStat<Record<string, unknown>>("/api/stats/one-sample-z", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        known_sigma: sigma,
        hypothesized_mean: hMean,
        alternative: alt,
        confidence: conf,
        include_plots: Boolean(opts.graphHistogram || opts.graphIndividual || opts.graphBoxplot),
      });
      onResult(`1-Sample Z: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "poisson-rate-1sample": {
      let occ: number;
      let len: number;
      if (extra.poissonMode === "raw") {
        if (!primaryCol) throw new Error("Select a numeric count column.");
        const nums = getSlice(primaryCol)
          .map((s) => Number(s.trim()))
          .filter((v) => Number.isFinite(v) && v >= 0);
        if (nums.length === 0) throw new Error("Selected column has no valid count values.");
        occ = Math.round(nums.reduce((a, b) => a + b, 0));
        const unitLen = extra.poissonUnitLen?.trim() ? reqNum(extra.poissonUnitLen, "Observation length per row") : 1;
        len = nums.length * unitLen;
      } else {
        occ = reqNum(extra.occ1, "Occurrences");
        len = reqNum(extra.len1, "Length of observation");
      }
      const hyp = reqNum(extra.hypRate ?? "1", "Hypothesized rate");
      const rateMethod = opts.rateMethod === "normal" ? "normal" : "exact";
      const data = await postStat<Record<string, unknown>>("/api/stats/poisson-rate-1sample", {
        occurrences: occ,
        length_of_observation: len,
        hypothesized_rate: hyp,
        alternative: alt,
        confidence: conf,
        method: rateMethod,
      });
      onResult(`1-Sample Poisson Rate (${occ} / ${len})`, toolId, data);
      return;
    }
    case "poisson-rate-2sample": {
      let occ1: number, len1: number, occ2: number, len2: number;
      if (extra.poissonMode === "raw") {
        if (!primaryCol || !secondaryCol) throw new Error("Select Sample 1 and Sample 2 count columns.");
        const n1 = getSlice(primaryCol).map((s) => Number(s.trim())).filter((v) => Number.isFinite(v) && v >= 0);
        const n2 = getSlice(secondaryCol).map((s) => Number(s.trim())).filter((v) => Number.isFinite(v) && v >= 0);
        if (n1.length === 0 || n2.length === 0) throw new Error("Both count columns need valid values.");
        const unitLen = extra.poissonUnitLen?.trim() ? reqNum(extra.poissonUnitLen, "Observation length per row") : 1;
        occ1 = Math.round(n1.reduce((a, b) => a + b, 0));
        len1 = n1.length * unitLen;
        occ2 = Math.round(n2.reduce((a, b) => a + b, 0));
        len2 = n2.length * unitLen;
      } else {
        occ1 = reqNum(extra.occ1, "Sample 1 Occurrences");
        len1 = reqNum(extra.len1, "Sample 1 Length");
        occ2 = reqNum(extra.occ2, "Sample 2 Occurrences");
        len2 = reqNum(extra.len2, "Sample 2 Length");
      }
      const rateMethod = opts.rateMethod === "normal" ? "normal" : "exact";
      const data = await postStat<Record<string, unknown>>("/api/stats/poisson-rate-2sample", {
        occ1,
        len1,
        occ2,
        len2,
        alternative: alt,
        confidence: conf,
        method: rateMethod,
      });
      onResult(`2-Sample Poisson Rate`, toolId, data);
      return;
    }
    case "variance-1sample": {
      const hypSd = reqNum(extra.hypStdev, "Hypothesized standard deviation");
      const data = await postStat<Record<string, unknown>>("/api/stats/variance-1sample", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        hypothesized_stdev: hypSd,
        alternative: alt,
        confidence: conf,
        include_plots: Boolean(opts.graphHistogram || opts.graphIndividual || opts.graphBoxplot),
      });
      onResult(`1 Variance: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "variance-2sample": {
      const isStacked = extra.var2Mode === "stacked";
      if (!secondaryCol) throw new Error(isStacked ? "Select Sample IDs / Factor column." : "Select Sample 2 column.");
      const data = await postStat<Record<string, unknown>>("/api/stats/variance-2sample", {
        sample1: getSlice(primaryCol),
        sample2: getSlice(secondaryCol),
        label1: colLabel(primaryCol),
        label2: colLabel(secondaryCol),
        confidence: conf,
        alternative: alt,
        stacked: isStacked,
      });
      onResult(`2 Variances: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "correlation": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric columns.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const cMethod =
        opts.corrMethod === "spearman"
          ? "spearman"
          : opts.corrMethod === "covariance"
            ? "covariance"
            : "pearson";
      const missingMode = opts.missingMode === "pairwise" ? "pairwise" : "listwise";
      const data = await postStat<Record<string, unknown>>("/api/stats/correlation", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        method: cMethod,
        missing_mode: missingMode,
      });
      const lbl = cMethod === "spearman" ? "Spearman" : cMethod === "covariance" ? "Covariance" : "Pearson";
      onResult(`${cMethod === "covariance" ? "Covariance" : "Correlation"} (${lbl})`, toolId, data);
      return;
    }
    case "grubbs-outlier": {
      const grubbsAlt =
        opts.grubbsAlt === "min" || opts.grubbsAlt === "max" ? opts.grubbsAlt : "two-sided";
      const data = await postStat<Record<string, unknown>>("/api/stats/grubbs-outlier", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        alpha,
        alternative: grubbsAlt,
      });
      onResult(`Outlier Test (Grubbs'): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "poisson-gof": {
      const data = await postStat<Record<string, unknown>>("/api/stats/poisson-gof", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
      });
      onResult(`Poisson Goodness-of-Fit: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "fitted-line": {
      if (!secondaryCol) throw new Error("Select Predictor (X) column.");
      const yVals = getSlice(primaryCol);
      const deg = Number(opts.degree ?? "1") as 1 | 2 | 3;
      const data = await postStat<Record<string, unknown>>("/api/regression/fitted-line", {
        y_name: colLabel(primaryCol),
        x_name: colLabel(secondaryCol),
        y_values: yVals,
        x_values: getSlice(secondaryCol, yVals.length),
        degree: deg,
        confidence: conf,
      });
      onResult(`Fitted Line Plot: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "binary-logistic": {
      if (multiCols.length < 1) throw new Error("Select at least 1 Predictor column.");
      const resp = getSlice(primaryCol);
      const binLink = (opts.binLink === "probit" || opts.binLink === "cloglog" ? opts.binLink : "logit") as
        | "logit"
        | "probit"
        | "cloglog";
      const data = await postStat<Record<string, unknown>>("/api/regression/binary-logistic", {
        response_name: colLabel(primaryCol),
        response: resp,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, resp.length)),
        link: binLink,
        event_level: opts.eventLevel?.trim() ? opts.eventLevel.trim() : null,
        confidence: conf,
      });
      onResult(`${EXPANDED_TOOL_TITLES[toolId]}: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "poisson-regression": {
      if (multiCols.length < 1) throw new Error("Select at least 1 Predictor column.");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/regression/poisson", {
        response_name: colLabel(primaryCol),
        response: resp,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, resp.length)),
        confidence: conf,
      });
      onResult(`${EXPANDED_TOOL_TITLES[toolId]}: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "two-way-anova": {
      if (!secondaryCol || !thirdCol) throw new Error("Select Factor A and Factor B columns.");
      const resp = getSlice(primaryCol);
      const includeInter = opts.twoWayInter !== false && opts.twoWayInter !== "false";
      const data = await postStat<Record<string, unknown>>("/api/anova/two-way", {
        response_name: colLabel(primaryCol),
        a_name: colLabel(secondaryCol),
        b_name: colLabel(thirdCol),
        response: resp,
        factor_a: getSlice(secondaryCol, resp.length),
        factor_b: getSlice(thirdCol, resp.length),
        include_interaction: includeInter,
        confidence: conf,
      });
      onResult(`Two-Way ANOVA: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "equal-variances": {
      if (opts.evMode === "separate") {
        if (multiCols.length < 2) throw new Error("Select 2 or more sample columns.");
        const data = await postStat<Record<string, unknown>>("/api/anova/equal-variances", {
          response_name: "Response",
          factor_name: "Factor",
          sample_columns: multiCols.map((id) => getSlice(id)),
          sample_names: multiCols.map(colLabel),
          confidence: conf,
        });
        onResult(`Test for Equal Variances: ${multiCols.map(colLabel).join(", ")}`, toolId, data);
        return;
      }
      if (!secondaryCol) throw new Error("Select Factor column.");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/anova/equal-variances", {
        response_name: colLabel(primaryCol),
        factor_name: colLabel(secondaryCol),
        response: resp,
        factor: getSlice(secondaryCol, resp.length),
        confidence: conf,
      });
      onResult(`Test for Equal Variances: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "rare-event-chart": {
      const kind = opts.rareKind === "T" ? "T" : "G";
      const histParam = opts.historicalParam?.toString().trim() ? Number(opts.historicalParam) : null;
      const data = await postStat<Record<string, unknown>>("/api/spc/rare-event", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        chart_kind: kind,
        historical_param: histParam,
      });
      onResult(`${kind} Chart of ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "laney-attribute": {
      const kind = opts.laneyKind === "Laney-U" ? "Laney-U" : "Laney-P";
      const counts = getSlice(primaryCol);
      const szCol = secondaryCol ? getSlice(secondaryCol, counts.length) : null;
      if (!szCol && !opts.attrSampleSize?.toString().trim()) {
        throw new Error("Enter a constant sample size or select a Sample Sizes column.");
      }
      const histParam = opts.historicalParam?.toString().trim() ? Number(opts.historicalParam) : null;
      const data = await postStat<Record<string, unknown>>("/api/spc/laney-attribute", {
        variable_name: colLabel(primaryCol),
        counts,
        chart_kind: kind,
        sample_size: szCol ? null : Number(opts.attrSampleSize),
        sample_sizes_col: szCol,
        historical_param: histParam,
        enabled_tests: Array.isArray(opts.enabledTests) ? opts.enabledTests : [1, 2, 3, 4],
        nelson_k: opts.nelsonK ?? null,
      });
      onResult(`${kind} Chart of ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "run-chart": {
      const ssz = Math.max(1, Number(opts.subgroupSize ?? "1") || 1);
      const data = await postStat<Record<string, unknown>>("/api/quality/run-chart", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        subgroup_size: ssz,
      });
      onResult(`Run Chart of ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "tolerance-interval": {
      const pct = reqNum(opts.popPercent ?? "95", "Minimum % of population");
      const side = (opts.tolSide ?? "two-sided") as "two-sided" | "lower" | "upper";
      const data = await postStat<Record<string, unknown>>("/api/quality/tolerance-interval", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        percent_in_population: pct,
        confidence: conf,
        side,
      });
      onResult(`Tolerance Interval: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "acceptance-sampling": {
      const data = await postStat<Record<string, unknown>>("/api/quality/acceptance-sampling", {
        lot_size: reqNum(opts.lotSize, "Lot size (N)"),
        sample_size: reqNum(opts.sampleSize, "Sample size (n)"),
        acceptance_number: reqNum(opts.acceptC, "Acceptance number (c)"),
        aql_pct: reqNum(opts.aqlPct ?? "1", "AQL (%)"),
        rql_pct: reqNum(opts.rqlPct ?? "5", "RQL (%)"),
      });
      onResult(`Acceptance Sampling (N=${opts.lotSize}, n=${opts.sampleSize}, c=${opts.acceptC})`, toolId, data);
      return;
    }
    case "type1-gage": {
      const refVal = reqNum(opts.referenceValue, "Reference value");
      const tol = reqNum(opts.tolerance, "Tolerance (USL - LSL)");
      const kPct = reqNum(opts.kPercent ?? "20", "Benchmark % (k)");
      const svMult = Number(opts.studyVarMult ?? "6.0") || 6.0;
      const data = await postStat<Record<string, unknown>>("/api/msa/type1-gage", {
        variable_name: colLabel(primaryCol),
        measurements: getSlice(primaryCol),
        reference_value: refVal,
        tolerance: tol,
        k_percent: kPct,
        study_var_multiplier: svMult,
      });
      onResult(`Type 1 Gage Study: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "gage-linearity-bias": {
      if (!secondaryCol) throw new Error("Select Measurement column.");
      const refs = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/msa/linearity-bias", {
        references: refs,
        measurements: getSlice(secondaryCol, refs.length),
        tolerance: opts.tolerance?.toString().trim() ? Number(opts.tolerance) : null,
        confidence: conf,
      });
      onResult(`Gage Linearity & Bias Study`, toolId, data);
      return;
    }
    case "attribute-agreement": {
      if (!secondaryCol || !thirdCol) throw new Error("Select Samples and Appraisers columns.");
      const assess = getSlice(primaryCol);
      const stdCol = multiCols[0] ? getSlice(multiCols[0], assess.length) : null;
      const data = await postStat<Record<string, unknown>>("/api/msa/attribute-agreement", {
        assessments: assess,
        samples: getSlice(secondaryCol, assess.length),
        appraisers: getSlice(thirdCol, assess.length),
        standards: stdCol,
        confidence: conf,
      });
      onResult(`Attribute Agreement Analysis`, toolId, data);
      return;
    }
    case "gage-rr-nested": {
      if (!secondaryCol || !thirdCol) throw new Error("Select Operators and Measurement columns.");
      const parts = getSlice(primaryCol);
      const svMult = Number(opts.studyVarMult ?? "6.0") || 6.0;
      const data = await postStat<Record<string, unknown>>("/api/msa/gage-rr-nested", {
        parts,
        operators: getSlice(secondaryCol, parts.length),
        measurements: getSlice(thirdCol, parts.length),
        tolerance: opts.tolerance?.toString().trim() ? Number(opts.tolerance) : null,
        study_var_multiplier: svMult,
      });
      onResult(`Gage R&R (Nested): ${colLabel(thirdCol)}`, toolId, data);
      return;
    }
    case "taguchi-analyze": {
      if (multiCols.length < 2) throw new Error("Select 2+ Taguchi Factor columns.");
      const resp = getSlice(primaryCol);
      const respCols = secondaryCol ? [resp, getSlice(secondaryCol, resp.length)] : [resp];
      const goal = (opts.taguchiGoal ?? extra.taguchiGoal ?? "larger_is_better") as "larger_is_better" | "smaller_is_better" | "nominal_is_best";
      const data = await postStat<Record<string, unknown>>("/api/doe/taguchi-analyze", {
        factor_columns: multiCols.map((id) => getSlice(id, resp.length)),
        factor_names: multiCols.map(colLabel),
        response_columns: respCols,
        goal,
      });
      onResult(`Taguchi S/N Analysis: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "sign-test": {
      const hMed = Number(extra.hypMean ?? "0") || 0;
      const data = await postStat<Record<string, unknown>>("/api/nonparam/sign-test", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        hypothesized_median: hMed,
        alternative: alt,
        confidence: conf,
        include_plots: Boolean(opts.graphHistogram || opts.graphIndividual || opts.graphBoxplot),
      });
      onResult(`1-Sample Sign Test: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "moods-median": {
      if (extra.moodsMode === "stacked") {
        if (!primaryCol || !secondaryCol) throw new Error("Select Response and Factor columns.");
        const resp = getSlice(primaryCol);
        const data = await postStat<Record<string, unknown>>("/api/nonparam/moods-median", {
          response: resp,
          factor: getSlice(secondaryCol, resp.length),
          response_name: colLabel(primaryCol),
          factor_name: colLabel(secondaryCol),
          alpha,
        });
        onResult(`Mood's Median Test: ${colLabel(primaryCol)} by ${colLabel(secondaryCol)}`, toolId, data);
        return;
      }
      if (multiCols.length < 2) throw new Error("Select at least 2 group columns.");
      const data = await postStat<Record<string, unknown>>("/api/nonparam/moods-median", {
        samples: multiCols.map((id) => getSlice(id)),
        labels: multiCols.map(colLabel),
        alpha,
      });
      onResult(`Mood's Median Test`, toolId, data);
      return;
    }
    case "friedman": {
      if (extra.friedmanMode === "stacked") {
        if (!primaryCol || !secondaryCol || !thirdCol) {
          throw new Error("Select Response, Treatment, and Block columns.");
        }
        const resp = getSlice(primaryCol);
        const data = await postStat<Record<string, unknown>>("/api/nonparam/friedman", {
          response: resp,
          treatment: getSlice(secondaryCol, resp.length),
          block: getSlice(thirdCol, resp.length),
          response_name: colLabel(primaryCol),
          treatment_name: colLabel(secondaryCol),
          block_name: colLabel(thirdCol),
          alpha,
        });
        onResult(`Friedman Test: ${colLabel(primaryCol)} by ${colLabel(secondaryCol)} | ${colLabel(thirdCol)}`, toolId, data);
        return;
      }
      if (multiCols.length < 3) throw new Error("Select at least 3 treatment columns (equal rows = blocks).");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const data = await postStat<Record<string, unknown>>("/api/nonparam/friedman", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        treatment_labels: multiCols.map(colLabel),
        alpha,
      });
      onResult(`Friedman Test`, toolId, data);
      return;
    }
    case "runs-test": {
      const cutoff = extra.cutoff?.trim() ? Number(extra.cutoff) : null;
      const data = await postStat<Record<string, unknown>>("/api/nonparam/runs-test", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        cutoff,
        alpha,
      });
      onResult(`Runs Test: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "tally": {
      const data = await postStat<Record<string, unknown>>("/api/tables/tally", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
      });
      onResult(`Tally: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "chi-square-gof": {
      const vals = getSlice(primaryCol);
      const cats = secondaryCol ? getSlice(secondaryCol, vals.length) : null;
      const rawProps = opts.expectedProps ?? extra.expectedProps;
      const props = rawProps?.trim()
        ? String(rawProps).split(",").map((s) => Number(s.trim()))
        : null;
      const gofRaw = opts.gofRaw ?? extra.gofRaw;
      const data = await postStat<Record<string, unknown>>("/api/tables/chi-square-gof", {
        variable_name: colLabel(primaryCol),
        values: vals,
        categories: cats,
        expected_proportions: props,
        is_raw: gofRaw === "raw",
        alpha,
      });
      onResult(`Chi-Square Goodness-of-Fit: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "equiv-1sample": {
      const lb = reqNum(opts.lowerBound ?? extra.lowerBound, "Lower equivalence limit");
      const ub = reqNum(opts.upperBound ?? extra.upperBound, "Upper equivalence limit");
      const targ = Number(opts.hypMean ?? extra.hypMean ?? "0") || 0;
      const data = await postStat<Record<string, unknown>>("/api/equivalence/one-sample", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        lower_bound: lb,
        upper_bound: ub,
        target: targ,
        alpha,
      });
      onResult(`1-Sample Equivalence (TOST): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "equiv-2sample": {
      if (!secondaryCol) throw new Error("Select Sample 2 column.");
      const lb = reqNum(opts.lowerBound ?? extra.lowerBound, "Lower equivalence limit");
      const ub = reqNum(opts.upperBound ?? extra.upperBound, "Upper equivalence limit");
      const eqVar = opts.equivEqualVar === true || opts.equivEqualVar === "true" || opts.equivEqualVar === "yes";
      const data = await postStat<Record<string, unknown>>("/api/equivalence/two-sample", {
        sample1: getSlice(primaryCol),
        sample2: getSlice(secondaryCol),
        label1: colLabel(primaryCol),
        label2: colLabel(secondaryCol),
        lower_bound: lb,
        upper_bound: ub,
        alpha,
        equal_var: eqVar,
      });
      onResult(`2-Sample Equivalence (TOST)`, toolId, data);
      return;
    }
    case "equiv-paired": {
      if (!secondaryCol) throw new Error("Select Sample 2 column.");
      const lb = reqNum(opts.lowerBound ?? extra.lowerBound, "Lower equivalence limit");
      const ub = reqNum(opts.upperBound ?? extra.upperBound, "Upper equivalence limit");
      const data = await postStat<Record<string, unknown>>("/api/equivalence/paired", {
        sample1: getSlice(primaryCol),
        sample2: getSlice(secondaryCol),
        label1: colLabel(primaryCol),
        label2: colLabel(secondaryCol),
        lower_bound: lb,
        upper_bound: ub,
        alpha,
      });
      onResult(`Paired Equivalence (TOST)`, toolId, data);
      return;
    }
    case "ts-trend": {
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const model = (opts.trendModel ?? extra.trendModel ?? "linear") as "linear" | "quadratic" | "exponential";
      const data = await postStat<Record<string, unknown>>("/api/timeseries/trend", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        model,
        forecast_horizon: horizon,
      });
      onResult(`Trend Analysis (${model}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-moving-avg": {
      const win = Math.max(2, Number(opts.maWindow ?? extra.maWindow ?? "3") || 3);
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const centered = (opts.maCentered ?? extra.maCentered) === "yes";
      const data = await postStat<Record<string, unknown>>("/api/timeseries/moving-average", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        window: win,
        centered,
        forecast_horizon: horizon,
      });
      onResult(`Moving Average (${win}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-single-exp": {
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const rawWt = opts.tsWeight ?? extra.tsWeight;
      const wt = rawWt !== undefined && String(rawWt).trim() !== "" ? Number(rawWt) : null;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/single-exp", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        weight: wt,
        forecast_horizon: horizon,
      });
      onResult(`Single Exp Smoothing: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-double-exp": {
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const rawLw = opts.tsWeight ?? extra.tsWeight;
      const rawTw = opts.tsTrendWeight ?? extra.tsTrendWeight;
      const lw = rawLw !== undefined && String(rawLw).trim() !== "" ? Number(rawLw) : null;
      const tw = rawTw !== undefined && String(rawTw).trim() !== "" ? Number(rawTw) : null;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/double-exp", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        level_weight: lw,
        trend_weight: tw,
        forecast_horizon: horizon,
      });
      onResult(`Double Exp Smoothing: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-acf-pacf": {
      const rawMl = opts.maxLag ?? extra.maxLag;
      const ml = rawMl !== undefined && String(rawMl).trim() !== "" ? Number(rawMl) : null;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/acf-pacf", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        max_lag: ml,
      });
      onResult(`ACF & PACF: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-adf": {
      const reg = (opts.adfReg ?? extra.adfReg ?? "c") as "c" | "ct" | "n";
      const data = await postStat<Record<string, unknown>>("/api/timeseries/adf", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        regression: reg,
        alpha,
      });
      onResult(`ADF Stationarity Test: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "mv-pca": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric variables for PCA.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const stdChoice = opts.standardize ?? extra.standardize;
      const data = await postStat<Record<string, unknown>>("/api/multivariate/pca", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        standardize: stdChoice !== "no" && stdChoice !== false && stdChoice !== "false",
      });
      onResult(`Principal Components Analysis`, toolId, data);
      return;
    }
    case "mv-kmeans": {
      if (multiCols.length < 1) throw new Error("Select at least 1 variable for K-Means.");
      const k = Math.max(2, reqNum(String(opts.nClusters ?? extra.nClusters ?? "3"), "Number of clusters"));
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const stdChoice = opts.standardize ?? extra.standardize;
      const data = await postStat<Record<string, unknown>>("/api/multivariate/kmeans", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        n_clusters: k,
        standardize: stdChoice !== "no" && stdChoice !== false && stdChoice !== "false",
      });
      onResult(`K-Means Clustering (k=${k})`, toolId, data);
      return;
    }
    case "rel-weibull": {
      const times = getSlice(primaryCol);
      const censor = secondaryCol ? getSlice(secondaryCol, times.length) : null;
      const data = await postStat<Record<string, unknown>>("/api/reliability/weibull", {
        variable_name: colLabel(primaryCol),
        times,
        censor,
        confidence: conf,
      });
      onResult(`Weibull Distribution Analysis: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "power-estimation": {
      const param = (opts.estParam ?? extra.estParam) === "Proportion" ? "Proportion" : "Mean";
      const moe = reqNum(opts.moe ?? extra.moe, "Margin of error");
      const data = await postStat<Record<string, unknown>>("/api/power/estimation", {
        parameter: param,
        margin_of_error: moe,
        confidence: conf,
        planning_stdev: param === "Mean" ? reqNum(opts.planStdev ?? extra.planStdev, "Planning StDev") : null,
        planning_proportion: param === "Proportion" ? reqNum(opts.planProp ?? extra.planProp ?? "0.5", "Planning Proportion") : 0.5,
      });
      onResult(`Sample Size for Estimation (${param})`, toolId, data);
      return;
    }
    case "power-calculate": {
      const testType = (opts.pwrTest ?? extra.pwrTest ?? "2-Sample t") as any;
      const effList = String(opts.effects ?? extra.effects ?? "")
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((v) => Number.isFinite(v));
      if (effList.length === 0) throw new Error("Enter at least one Difference / Comparison Proportion.");
      const rawSs = opts.sampleSizes ?? extra.sampleSizes;
      const rawPw = opts.targetPowers ?? extra.targetPowers;
      const ssList = rawSs && String(rawSs).trim()
        ? String(rawSs).split(",").map((s) => Number(s.trim())).filter((v) => Number.isFinite(v))
        : null;
      const pwList = rawPw && String(rawPw).trim()
        ? String(rawPw).split(",").map((s) => Number(s.trim())).filter((v) => Number.isFinite(v))
        : null;
      const rawStdev = opts.planStdev ?? extra.planStdev;
      const rawBaseP = opts.baseProp ?? extra.baseProp;
      const rawK = opts.nLevels ?? extra.nLevels;
      const data = await postStat<Record<string, unknown>>("/api/power/calculate", {
        test_type: testType,
        effects: effList,
        alpha,
        stdev: rawStdev !== undefined && String(rawStdev).trim() !== "" ? Number(rawStdev) : null,
        sample_sizes: ssList,
        target_powers: pwList,
        baseline_proportion: rawBaseP !== undefined && String(rawBaseP).trim() !== "" ? Number(rawBaseP) : null,
        n_levels: rawK !== undefined && String(rawK).trim() !== "" ? Number(rawK) : null,
      });
      onResult(`Power & Sample Size: ${testType}`, toolId, data);
      return;
    }
    case "glm": {
      if (multiCols.length < 1) throw new Error("Select at least 1 categorical Factor column.");
      const resp = getSlice(primaryCol);
      const factorNames = multiCols.map(colLabel);
      const parseCommaList = (s: string | undefined) =>
        (s ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter((x) => x && factorNames.includes(x));
      const randFactors = parseCommaList(extra.glmRandomFactors);
      const tukFactors = parseCommaList(extra.glmTukeyFactors);
      const data = await postStat<Record<string, unknown>>("/api/anova/glm", {
        response_name: colLabel(primaryCol),
        response: resp,
        factor_names: factorNames,
        factor_columns: multiCols.map((id) => getSlice(id, resp.length)),
        covariate_names: ctx.multiCols2.map(colLabel),
        covariate_columns: ctx.multiCols2.map((id) => getSlice(id, resp.length)),
        include_interactions: opts.glmInter === "yes" || opts.glmInter === true,
        confidence: conf,
        random_factors: randFactors,
        tukey_factors: tukFactors,
      });
      onResult(`General Linear Model: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "nested-anova": {
      if (multiCols.length < 2) throw new Error("Select at least 2 nested factor columns in hierarchical order (A, B...).");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/anova/nested", {
        response_name: colLabel(primaryCol),
        response: resp,
        factor_names: multiCols.map(colLabel),
        factor_columns: multiCols.map((id) => getSlice(id, resp.length)),
      });
      onResult(`Fully Nested ANOVA: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "manova": {
      if (multiCols.length < 2) throw new Error("Select at least 2 continuous Response columns.");
      if (ctx.multiCols2.length < 1) throw new Error("Select at least 1 Factor column.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const factorNames = ctx.multiCols2.map(colLabel);
      const rawContrastList = (() => {
        try {
          if (extra.manovaContrastsJson) {
            const parsed = JSON.parse(extra.manovaContrastsJson);
            if (Array.isArray(parsed)) return parsed as Array<{ factor: string; name: string; matrixText: string }>;
          }
        } catch {
          // fall back to single contrast fields
        }
        return [
          {
            factor: (extra.manovaContrastFactor ?? "").trim() || factorNames[0],
            name: (extra.manovaContrastName ?? "").trim(),
            matrixText: extra.manovaContrastMatrix ?? "",
          },
        ];
      })();
      const contrastsPayload: { name: string; factor: string; matrix: number[][] }[] = [];
      for (let cIdx = 0; cIdx < rawContrastList.length; cIdx++) {
        const block = rawContrastList[cIdx];
        const rawMatrix = (block.matrixText ?? "").trim();
        if (!rawMatrix) continue;
        const targetFac = (block.factor ?? "").trim() || factorNames[0];
        const rows = rawMatrix
          .split(/\r?\n|;/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line, rIdx) => {
            const nums = line
              .split(/[\s,]+/)
              .filter(Boolean)
              .map((tok) => {
                const n = Number(tok);
                if (!Number.isFinite(n)) {
                  throw new Error(`MANOVA Contrast ${cIdx + 1} Row ${rIdx + 1}: invalid number '${tok}'.`);
                }
                return n;
              });
            if (nums.length === 0) throw new Error(`MANOVA Contrast ${cIdx + 1} Row ${rIdx + 1} cannot be empty.`);
            return nums;
          });
        if (rows.length > 0) {
          contrastsPayload.push({
            name: (block.name ?? "").trim() || `Contrast ${cIdx + 1} on ${targetFac}`,
            factor: targetFac,
            matrix: rows,
          });
        }
      }
      const data = await postStat<Record<string, unknown>>("/api/anova/manova", {
        response_names: multiCols.map(colLabel),
        response_columns: multiCols.map((id) => getSlice(id, maxLen)),
        factor_names: factorNames,
        factor_columns: ctx.multiCols2.map((id) => getSlice(id, maxLen)),
        include_interactions: opts.glmInter === "yes" || opts.glmInter === true,
        contrasts: contrastsPayload,
      });
      onResult(`General MANOVA (${multiCols.map(colLabel).join(", ")})`, toolId, data);
      return;
    }
    case "ordinal-logistic": {
      if (multiCols.length < 1) throw new Error("Select at least 1 Predictor column.");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/regression/ordinal-logistic", {
        response_name: colLabel(primaryCol),
        response: resp,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, resp.length)),
        link: (opts.ordLink ?? "logit") as "logit" | "probit" | "cloglog",
        confidence: conf,
      });
      onResult(`Ordinal Logistic Regression: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "nominal-logistic": {
      if (multiCols.length < 1) throw new Error("Select at least 1 Predictor column.");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/regression/nominal-logistic", {
        response_name: colLabel(primaryCol),
        response: resp,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, resp.length)),
        reference_level: opts.refLevel?.trim() ? opts.refLevel.trim() : null,
        confidence: conf,
      });
      onResult(`Nominal Logistic Regression: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "orthogonal-regression": {
      if (!secondaryCol) throw new Error("Select Predictor (X) column.");
      const yVals = getSlice(primaryCol);
      const ratio = reqNum(opts.errVarRatio ?? "1.0", "Error variance ratio (Var(Y)/Var(X))");
      const data = await postStat<Record<string, unknown>>("/api/regression/orthogonal", {
        y_name: colLabel(primaryCol),
        x_name: colLabel(secondaryCol),
        y_values: yVals,
        x_values: getSlice(secondaryCol, yVals.length),
        error_variance_ratio: ratio,
        confidence: conf,
      });
      onResult(`Orthogonal Regression: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "pls-regression": {
      if (multiCols.length < 1) throw new Error("Select at least 1 Predictor column.");
      const resp = getSlice(primaryCol);
      const nComp = opts.plsComponents?.trim() ? Number(opts.plsComponents) : null;
      const data = await postStat<Record<string, unknown>>("/api/regression/pls", {
        response_name: colLabel(primaryCol),
        response: resp,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, resp.length)),
        n_components: nComp,
        standardize: opts.standardize !== "no",
      });
      onResult(`PLS Regression: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-arima": {
      const pVal = Number(opts.arimaP ?? extra.arimaP ?? "1") || 0;
      const dVal = Number(opts.arimaD ?? extra.arimaD ?? "0") || 0;
      const qVal = Number(opts.arimaQ ?? extra.arimaQ ?? "0") || 0;
      const spVal = Number(opts.sarimaP ?? extra.sarimaP ?? "0") || 0;
      const sdVal = Number(opts.sarimaD ?? extra.sarimaD ?? "0") || 0;
      const sqVal = Number(opts.sarimaQ ?? extra.sarimaQ ?? "0") || 0;
      const sPer = Number(opts.sarimaS ?? extra.sarimaS ?? "0") || 0;
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const incConst = (opts.arimaConst ?? extra.arimaConst) !== "no";
      const data = await postStat<Record<string, unknown>>("/api/timeseries/arima", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        p: pVal,
        d: dVal,
        q: qVal,
        P: spVal,
        D: sdVal,
        Q: sqVal,
        s: sPer,
        include_constant: incConst,
        forecast_horizon: horizon,
        confidence: conf,
      });
      onResult(`ARIMA(${pVal},${dVal},${qVal}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-winters": {
      const per = reqNum(opts.seasonalPeriod ?? extra.seasonalPeriod, "Seasonal length (period)");
      const horizon = Math.max(0, Number(opts.horizon ?? extra.horizon ?? "0") || 0);
      const wType = (opts.wintersType ?? extra.wintersType) === "mul" ? "mul" : "add";
      const rawLw = opts.tsWeight ?? extra.tsWeight;
      const rawTw = opts.tsTrendWeight ?? extra.tsTrendWeight;
      const rawSw = opts.tsSeasWeight ?? extra.tsSeasWeight;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/winters", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        seasonal_period: per,
        seasonal_type: wType,
        level_weight: rawLw !== undefined && String(rawLw).trim() !== "" ? Number(rawLw) : null,
        trend_weight: rawTw !== undefined && String(rawTw).trim() !== "" ? Number(rawTw) : null,
        seasonal_weight: rawSw !== undefined && String(rawSw).trim() !== "" ? Number(rawSw) : null,
        forecast_horizon: horizon,
      });
      onResult(`Winters' Method: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-decomposition": {
      const per = reqNum(opts.seasonalPeriod ?? extra.seasonalPeriod, "Seasonal length (period)");
      const dModel = (opts.decompModel ?? extra.decompModel) === "multiplicative" ? "multiplicative" : "additive";
      const data = await postStat<Record<string, unknown>>("/api/timeseries/decomposition", {
        variable_name: colLabel(primaryCol),
        values: getSlice(primaryCol),
        seasonal_period: per,
        model: dModel,
      });
      onResult(`Decomposition: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-ccf": {
      if (!secondaryCol) throw new Error("Select Second Series (Y) column.");
      const xVals = getSlice(primaryCol);
      const rawMl = opts.maxLag ?? extra.maxLag;
      const ml = rawMl !== undefined && String(rawMl).trim() !== "" ? Number(rawMl) : null;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/ccf", {
        x_name: colLabel(primaryCol),
        y_name: colLabel(secondaryCol),
        x_values: xVals,
        y_values: getSlice(secondaryCol, xVals.length),
        max_lag: ml,
      });
      onResult(`Cross Correlation: ${colLabel(primaryCol)} & ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "hotelling-t2": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric Variables.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const sgCol = secondaryCol ? getSlice(secondaryCol, maxLen) : null;
      const t2Alpha = Number(opts.t2Alpha ?? "0.0027") || 0.0027;
      const data = await postStat<Record<string, unknown>>("/api/spc/hotelling-t2", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        subgroup_col: sgCol,
        alpha: t2Alpha,
      });
      onResult(`Hotelling T² Chart (${multiCols.map(colLabel).join(", ")})`, toolId, data);
      return;
    }
    case "equiv-crossover-2x2": {
      const seqCol = multiCols[0];
      const trtCol = ctx.multiCols2[0];
      if (!secondaryCol || !thirdCol || !seqCol || !trtCol) {
        throw new Error("Select Response, Subject, Period, Sequence, and Treatment columns.");
      }
      const resp = getSlice(primaryCol);
      const lb = reqNum(opts.lowerBound ?? extra.lowerBound, "Lower equivalence limit");
      const ub = reqNum(opts.upperBound ?? extra.upperBound, "Upper equivalence limit");
      const data = await postStat<Record<string, unknown>>("/api/equivalence/crossover-2x2", {
        response_name: colLabel(primaryCol),
        response: resp,
        subject: getSlice(secondaryCol, resp.length),
        period: getSlice(thirdCol, resp.length),
        sequence: getSlice(seqCol, resp.length),
        treatment: getSlice(trtCol, resp.length),
        lower_bound: lb,
        upper_bound: ub,
        alpha,
      });
      onResult(`2x2 Crossover Equivalence: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "mv-factor": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric variables for Factor Analysis.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const rawNf = opts.nFactors ?? extra.nFactors;
      const nf = rawNf !== undefined && String(rawNf).trim() !== "" ? Number(rawNf) : null;
      const method = (opts.faMethod ?? extra.faMethod) === "ml" ? "ml" : "pc";
      const rotation = (opts.faRot ?? extra.faRot ?? "varimax") as "none" | "varimax" | "quartimax";
      const data = await postStat<Record<string, unknown>>("/api/multivariate/factor", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        n_factors: nf,
        method,
        rotation,
      });
      onResult(`Factor Analysis (${method === "ml" ? "ML" : "PC"})`, toolId, data);
      return;
    }
    case "mv-discriminant": {
      if (multiCols.length < 1) throw new Error("Select at least 1 continuous predictor.");
      const grp = getSlice(primaryCol);
      const daMethod = (opts.daMethod ?? extra.daMethod) === "quadratic" ? "quadratic" : "linear";
      const data = await postStat<Record<string, unknown>>("/api/multivariate/discriminant", {
        group_name: colLabel(primaryCol),
        group_col: grp,
        predictor_names: multiCols.map(colLabel),
        predictor_columns: multiCols.map((id) => getSlice(id, grp.length)),
        method: daMethod,
      });
      onResult(`Discriminant Analysis (${daMethod === "quadratic" ? "Quadratic" : "Linear"})`, toolId, data);
      return;
    }
    case "mv-correspondence": {
      if (!secondaryCol) throw new Error("Select Columns category variable.");
      const rows = getSlice(primaryCol);
      const cnts = thirdCol ? getSlice(thirdCol, rows.length) : null;
      const data = await postStat<Record<string, unknown>>("/api/multivariate/correspondence", {
        rows_name: colLabel(primaryCol),
        cols_name: colLabel(secondaryCol),
        rows_col: rows,
        cols_col: getSlice(secondaryCol, rows.length),
        counts_col: cnts,
      });
      onResult(`Correspondence Analysis: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "mv-var-cluster": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric variables to cluster.");
      const maxLen = Math.max(...multiCols.map((id) => getSlice(id).length));
      const k = Math.max(1, reqNum(String(opts.nClusters ?? extra.nClusters ?? "2"), "Number of clusters"));
      const dist = (opts.vcDist ?? extra.vcDist) === "corr" ? "corr" : "abs_corr";
      const linkage = (opts.vcLink ?? extra.vcLink ?? "average") as "average" | "complete" | "single" | "ward";
      const data = await postStat<Record<string, unknown>>("/api/multivariate/variable-cluster", {
        columns: multiCols.map((id) => getSlice(id, maxLen)),
        labels: multiCols.map(colLabel),
        distance: dist,
        linkage_method: linkage,
        n_clusters: k,
      });
      onResult(`Variable Clustering (${k} clusters)`, toolId, data);
      return;
    }
    case "rel-cox": {
      if (multiCols.length < 1) throw new Error("Select at least 1 predictor column.");
      const times = getSlice(primaryCol);
      const censor = secondaryCol ? getSlice(secondaryCol, times.length) : null;
      const ties = (opts.coxTies ?? extra.coxTies) === "efron" ? "efron" : "breslow";
      const data = await postStat<Record<string, unknown>>("/api/reliability/cox", {
        time_name: colLabel(primaryCol),
        times,
        censor,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, times.length)),
        ties,
        confidence: conf,
      });
      onResult(`Cox PH Regression: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "rel-probit": {
      if (!secondaryCol) throw new Error("Select Events column.");
      const st = getSlice(primaryCol);
      const tr = thirdCol ? getSlice(thirdCol, st.length) : null;
      const data = await postStat<Record<string, unknown>>("/api/reliability/probit", {
        stress_name: colLabel(primaryCol),
        stress: st,
        events: getSlice(secondaryCol, st.length),
        trials: tr,
        confidence: conf,
      });
      onResult(`Probit Analysis: ${colLabel(secondaryCol)} vs ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "rel-life-regression": {
      if (multiCols.length < 1) throw new Error("Select at least 1 predictor column.");
      const times = getSlice(primaryCol);
      const censor = secondaryCol ? getSlice(secondaryCol, times.length) : null;
      const dist = (opts.lifeDist ?? extra.lifeDist ?? "weibull") as "weibull" | "lognormal" | "exponential";
      const data = await postStat<Record<string, unknown>>("/api/reliability/life-regression", {
        time_name: colLabel(primaryCol),
        times,
        censor,
        predictor_names: multiCols.map(colLabel),
        predictors: multiCols.map((id) => getSlice(id, times.length)),
        distribution: dist,
        confidence: conf,
      });
      onResult(`Regression with Life Data (${dist}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "rel-alt": {
      if (!secondaryCol) throw new Error("Select Accelerating Stress column.");
      const times = getSlice(primaryCol);
      const censor = thirdCol ? getSlice(thirdCol, times.length) : null;
      const useS = reqNum(opts.useStress ?? extra.useStress, "Design / Use Stress level");
      const rel = (opts.altRel ?? extra.altRel ?? "arrhenius") as "arrhenius" | "power" | "linear";
      const dist = (opts.lifeDist ?? extra.lifeDist ?? "weibull") as "weibull" | "lognormal" | "exponential";
      const data = await postStat<Record<string, unknown>>("/api/reliability/alt", {
        time_name: colLabel(primaryCol),
        stress_name: colLabel(secondaryCol),
        times,
        stress: getSlice(secondaryCol, times.length),
        use_stress: useS,
        censor,
        relationship: rel,
        distribution: dist,
        confidence: conf,
      });
      onResult(`ALT (${rel} / ${dist}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "rel-warranty": {
      const times = getSlice(primaryCol);
      const censor = secondaryCol ? getSlice(secondaryCol, times.length) : null;
      const units = reqNum(opts.unitsAtRisk ?? extra.unitsAtRisk, "Units at risk in fleet");
      const horizon = reqNum(opts.warrantyPeriods ?? extra.warrantyPeriods, "Warranty periods horizon");
      const dist = (opts.lifeDist ?? extra.lifeDist ?? "weibull") as "weibull" | "lognormal" | "exponential";
      const rawCpf = opts.costPerFail ?? extra.costPerFail;
      const cpf = rawCpf !== undefined && String(rawCpf).trim() !== "" ? Number(rawCpf) : null;
      const data = await postStat<Record<string, unknown>>("/api/reliability/warranty", {
        time_name: colLabel(primaryCol),
        times,
        censor,
        units_at_risk: units,
        warranty_periods: horizon,
        distribution: dist,
        cost_per_failure: cpf,
        confidence: conf,
      });
      onResult(`Warranty Analysis (${dist}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "doe-analyze-mixture": {
      if (multiCols.length < 2) throw new Error("Select at least 2 Mixture Component columns.");
      const resp = getSlice(primaryCol);
      const mdl = (opts.mixModel ?? extra.mixModel ?? "quadratic") as "linear" | "quadratic" | "special-cubic" | "full-cubic";
      const goal = (opts.mixGoal ?? extra.mixGoal ?? "maximize") as "none" | "maximize" | "minimize" | "target";
      const rawTarget = opts.mixTarget ?? extra.mixTarget;
      const targ = rawTarget !== undefined && String(rawTarget).trim() !== "" ? Number(rawTarget) : null;
      const data = await postStat<Record<string, unknown>>("/api/doe/analyze-mixture", {
        response_name: colLabel(primaryCol),
        response: resp,
        component_names: multiCols.map(colLabel),
        components: multiCols.map((id) => getSlice(id, resp.length)),
        model: mdl,
        optimize_goal: goal,
        optimize_target: targ,
        confidence: conf,
      });
      onResult(`Mixture Design Analysis (${mdl}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "covariance": {
      if (multiCols.length < 2) throw new Error("Select at least 2 numeric columns.");
      const data = await postStat<Record<string, unknown>>("/api/stats/covariance", {
        columns: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id) })),
      });
      onResult(`Covariance Matrix (${multiCols.length} variables)`, toolId, data);
      return;
    }
    case "best-subsets": {
      if (multiCols.length < 1) throw new Error("Select at least 1 candidate predictor column.");
      const y = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/regression/best-subsets", {
        y,
        y_name: colLabel(primaryCol),
        xs: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id, y.length) })),
      });
      onResult(`Best Subsets Regression: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "anom": {
      if (!secondaryCol) throw new Error("Select the Factor column.");
      const resp = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/anova/anom", {
        response: resp,
        factor: getSlice(secondaryCol, resp.length),
        alpha: Number(opts.alpha ?? extra.alpha ?? "0.05") || 0.05,
      });
      onResult(`ANOM: ${colLabel(primaryCol)} by ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "item-analysis": {
      if (multiCols.length < 2) throw new Error("Select at least 2 item columns.");
      const data = await postStat<Record<string, unknown>>("/api/multivariate/item-analysis", {
        columns: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id) })),
      });
      onResult(`Item Analysis (${multiCols.length} items)`, toolId, data);
      return;
    }
    case "pairwise-averages":
    case "pairwise-differences":
    case "pairwise-slopes": {
      const mode = toolId === "pairwise-averages" ? "averages" : toolId === "pairwise-differences" ? "differences" : "slopes";
      if (mode !== "averages" && !secondaryCol) throw new Error("Select the second numeric column.");
      const x = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/nonparam/pairwise", {
        x,
        y: secondaryCol ? getSlice(secondaryCol, x.length) : null,
        mode,
      });
      onResult(`${EXPANDED_TOOL_TITLES[toolId]}: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "cross-tab": {
      if (!secondaryCol) throw new Error("Select the Column variable.");
      const rows = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/tables/cross-tab", {
        rows,
        cols: getSlice(secondaryCol, rows.length),
      });
      onResult(`Cross Tabulation: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
    case "best-arima": {
      const data = await postStat<Record<string, unknown>>("/api/timeseries/best-arima", {
        values: getSlice(primaryCol),
        horizon: Math.max(1, Number(opts.horizon ?? extra.horizon ?? "6") || 6),
      });
      onResult(`Best ARIMA: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "spc-diagnostic": {
      if (!secondaryCol) throw new Error("Select the Subgroup Sizes column.");
      const defects = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/spc/diagnostic", {
        defects,
        sizes: getSlice(secondaryCol, defects.length),
        mode: extra.diagMode ?? "p",
      });
      onResult(`${(extra.diagMode ?? "p").toUpperCase()} Chart Diagnostic: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "johnson-transform": {
      const data = await postStat<Record<string, unknown>>("/api/quality/johnson", {
        values: getSlice(primaryCol),
      });
      onResult(`Johnson Transformation: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "capability-bw": {
      if (!secondaryCol) throw new Error("Select the Subgroup ID column.");
      const vals = getSlice(primaryCol);
      const sgCol = getSlice(secondaryCol, vals.length);
      const grouped = new Map<string, number[]>();
      vals.forEach((raw, idx) => {
        const num = Number(raw);
        const key = String(sgCol[idx] ?? "").trim();
        if (Number.isFinite(num) && key) {
          const arr = grouped.get(key) ?? [];
          arr.push(num);
          grouped.set(key, arr);
        }
      });
      const subgroups = Array.from(grouped.values()).filter((g) => g.length > 0);
      if (subgroups.length < 2) throw new Error("Need at least 2 subgroups with numeric values.");
      const lsl = extra.lsl?.trim() ? Number(extra.lsl) : null;
      const usl = extra.usl?.trim() ? Number(extra.usl) : null;
      const data = await postStat<Record<string, unknown>>("/api/capability/between-within", {
        subgroups,
        lsl: lsl !== null && Number.isFinite(lsl) ? lsl : null,
        usl: usl !== null && Number.isFinite(usl) ? usl : null,
      });
      onResult(`Between/Within Capability: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "emp-crossed": {
      if (!secondaryCol || !thirdCol) throw new Error("Select Part, Operator, and Measurement columns.");
      const parts = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/msa/emp", {
        parts,
        operators: getSlice(secondaryCol, parts.length),
        measurements: getSlice(thirdCol, parts.length),
      });
      onResult(`EMP Study: ${colLabel(thirdCol)}`, toolId, data);
      return;
    }
    case "variables-sampling": {
      const aql = reqNum(extra.aqlPct ?? "0.01", "AQL (proportion, e.g. 0.01)");
      const ltpd = reqNum(extra.rqlPct ?? "0.05", "LTPD/RQL (proportion, e.g. 0.05)");
      const alpha = Number(extra.alpha ?? "0.05") || 0.05;
      const beta = Number(extra.beta ?? "0.10") || 0.10;
      const data = await postStat<Record<string, unknown>>("/api/quality/variables-sampling", {
        aql,
        ltpd,
        alpha,
        beta,
      });
      onResult(`Variables Acceptance Sampling (AQL=${aql}, LTPD=${ltpd})`, toolId, data);
      return;
    }
    case "crow-amsaa": {
      const endTime = extra.endTime?.trim() ? Number(extra.endTime) : null;
      const data = await postStat<Record<string, unknown>>("/api/reliability/crow-amsaa", {
        failure_times: getSlice(primaryCol),
        end_time: endTime !== null && Number.isFinite(endTime) ? endTime : null,
      });
      onResult(`Crow-AMSAA Reliability Growth: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ml-cart":
    case "ml-random-forest":
    case "ml-gradient-boosting":
    case "ml-automl": {
      if (multiCols.length < 1) throw new Error("Select at least 1 predictor column.");
      const modelKind =
        toolId === "ml-cart"
          ? "cart"
          : toolId === "ml-random-forest"
            ? "random_forest"
            : toolId === "ml-gradient-boosting"
              ? "gradient_boosting"
              : "automl";
      const y = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/predictive/run", {
        model_kind: modelKind,
        task: extra.mlTask ?? "regression",
        y,
        xs: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id, y.length) })),
        seed: Number(extra.seed ?? "42") || 42,
        n_estimators: Math.max(10, Number(extra.nEstimators ?? "100") || 100),
        max_depth: Math.max(1, Number(extra.maxDepth ?? "4") || 4),
        criterion: extra.cartCriterion || null,
      });
      onResult(`${EXPANDED_TOOL_TITLES[toolId]}: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "mv-cluster-obs": {
      if (multiCols.length < 1) throw new Error("Select at least 1 numeric column.");
      const data = await postStat<Record<string, unknown>>("/api/multivariate/cluster-observations", {
        columns: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id) })),
        linkage_method: extra.linkageMethod ?? "complete",
        distance_metric: extra.distMetric ?? "euclidean",
        n_clusters: Math.max(1, Number(extra.nClusters ?? "3") || 3),
        standardize: extra.standardize === "true",
      });
      onResult(`Cluster Observations (${multiCols.length} vars)`, toolId, data);
      return;
    }
    case "mv-mca": {
      if (multiCols.length < 2) throw new Error("Select at least 2 categorical columns.");
      const data = await postStat<Record<string, unknown>>("/api/multivariate/mca", {
        columns: multiCols.map((id) => ({ name: colLabel(id), values: getSlice(id) })),
        n_components: Math.max(1, Number(extra.nFactors ?? "2") || 2),
      });
      onResult(`Multiple Correspondence Analysis (${multiCols.length} vars)`, toolId, data);
      return;
    }
    case "ts-differences": {
      const lag = Math.max(1, Number(extra.tsLag ?? "1") || 1);
      const data = await postStat<Record<string, unknown>>("/api/timeseries/differences", {
        values: getSlice(primaryCol),
        lag,
      });
      onResult(`Differences (Lag=${lag}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-lag": {
      const lag = Math.max(1, Number(extra.tsLag ?? "1") || 1);
      const data = await postStat<Record<string, unknown>>("/api/timeseries/lag", {
        values: getSlice(primaryCol),
        lag,
      });
      onResult(`Lag (k=${lag}): ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "ts-box-cox": {
      const rawLam = extra.boxCoxLam?.trim();
      const lam = rawLam ? Number(rawLam) : null;
      const data = await postStat<Record<string, unknown>>("/api/timeseries/box-cox", {
        values: getSlice(primaryCol),
        lam: lam !== null && Number.isFinite(lam) ? lam : null,
      });
      onResult(`Box-Cox Transformation: ${colLabel(primaryCol)}`, toolId, data);
      return;
    }
    case "tables-descriptive": {
      if (!secondaryCol) throw new Error("Select the Columns variable.");
      const rows = getSlice(primaryCol);
      const data = await postStat<Record<string, unknown>>("/api/tables/descriptive", {
        rows,
        cols: getSlice(secondaryCol, rows.length),
        assoc_vals: thirdCol ? getSlice(thirdCol, rows.length) : null,
        assoc_name: thirdCol ? colLabel(thirdCol) : "Value",
      });
      onResult(`Table of Descriptive Statistics: ${colLabel(primaryCol)} vs ${colLabel(secondaryCol)}`, toolId, data);
      return;
    }
  }
}

export const ExpandedToolFields: React.FC<{ ctx: ExpandedPanelContext }> = ({ ctx }) => {
  const { toolId, primaryCol, secondaryCol, thirdCol, multiCols, multiCols2, setFocusedField, setSecondaryCol, setMultiCols, setMultiCols2, colLabel, extra, setExtraVal } = ctx;

  const colSlot = (label: string, val: string, fieldKey: string, clearFn?: () => void) => (
    <div className="field-row">
      <label>{label}</label>
      <div className="field-assign-wrap">
        <input
          className="mt-input"
          readOnly
          value={val}
          placeholder="Click & select column from left"
          onFocus={() => setFocusedField(fieldKey)}
          onClick={() => setFocusedField(fieldKey)}
        />
        {clearFn && val && (
          <button type="button" className="btn-secondary" onClick={clearFn}>
            Clear
          </button>
        )}
      </div>
    </div>
  );

  const numInput = (label: string, key: string, defaultVal = "", placeholder = "") => (
    <div className="field-row">
      <label>{label}</label>
      <input
        className="mt-input"
        value={extra[key] ?? defaultVal}
        placeholder={placeholder}
        onChange={(e) => setExtraVal(key, e.target.value)}
      />
    </div>
  );

  return (
    <>
      {toolId === "equal-variances" && (
        <div className="field-row">
          <label>Data Input Format:</label>
          <select
            className="mt-select"
            value={extra.evMode ?? "stacked"}
            onChange={(e) => {
              setExtraVal("evMode", e.target.value);
              setFocusedField(e.target.value === "separate" ? "multi" : "primary");
            }}
          >
            <option value="stacked">Response data are in one column (Response + Factor)</option>
            <option value="separate">Response data are in a separate column for each factor level</option>
          </select>
        </div>
      )}

      {toolId === "variance-2sample" && (
        <div className="field-row">
          <label>Data Arrangement:</label>
          <select
            className="mt-select"
            value={extra.var2Mode ?? "separate"}
            onChange={(e) => {
              setExtraVal("var2Mode", e.target.value);
              setFocusedField("primary");
            }}
          >
            <option value="separate">Samples in different columns</option>
            <option value="stacked">Both samples in one column (Response + Sample IDs)</option>
          </select>
        </div>
      )}

      {toolId === "moods-median" && (
        <div className="field-row">
          <label>Data Arrangement:</label>
          <select
            className="mt-select"
            value={extra.moodsMode ?? "separate"}
            onChange={(e) => {
              setExtraVal("moodsMode", e.target.value);
              setFocusedField(e.target.value === "stacked" ? "primary" : "multi");
            }}
          >
            <option value="separate">Separate sample columns (2+)</option>
            <option value="stacked">Stacked response column (Response + Factor)</option>
          </select>
        </div>
      )}

      {toolId === "friedman" && (
        <div className="field-row">
          <label>Study Design Input Format:</label>
          <select
            className="mt-select"
            value={extra.friedmanMode ?? "wide"}
            onChange={(e) => {
              setExtraVal("friedmanMode", e.target.value);
              setFocusedField(e.target.value === "stacked" ? "primary" : "multi");
            }}
          >
            <option value="wide">Wide columns (Columns = Treatments, Rows = Blocks)</option>
            <option value="stacked">Stacked columns (Response + Treatment + Block)</option>
          </select>
        </div>
      )}

      {toolId === "equal-variances" && extra.evMode === "separate" ? (
        colSlot(
          "Responses (in separate columns, 2+):",
          multiCols.map(colLabel).join(", "),
          "multi",
          () => setMultiCols([])
        )
      ) : (
        <>
      {((!EXPANDED_NO_PRIMARY_COL.has(toolId) ||
        ((toolId === "poisson-rate-1sample" || toolId === "poisson-rate-2sample") && extra.poissonMode === "raw") ||
        (toolId === "moods-median" && extra.moodsMode === "stacked") ||
        (toolId === "friedman" && extra.friedmanMode === "stacked"))) &&
        colSlot(
          toolId === "fitted-line" || toolId === "binary-logistic" || toolId === "poisson-regression" || toolId === "two-way-anova" || toolId === "equal-variances" || toolId === "taguchi-analyze" || toolId === "glm" || toolId === "nested-anova" || toolId === "ordinal-logistic" || toolId === "nominal-logistic" || toolId === "orthogonal-regression" || toolId === "pls-regression" || toolId === "equiv-crossover-2x2" || toolId === "doe-analyze-mixture" || (toolId === "moods-median" && extra.moodsMode === "stacked") || (toolId === "friedman" && extra.friedmanMode === "stacked")
            ? "Response (Y):"
            : toolId === "variance-2sample" && extra.var2Mode === "stacked"
              ? "Samples (stacked column):"
            : toolId === "poisson-rate-1sample"
              ? "Counts column:"
              : toolId === "poisson-rate-2sample"
                ? "Sample 1 counts column:"
                : toolId === "mv-discriminant"
              ? "Groups:"
              : toolId === "mv-correspondence"
                ? "Rows variable:"
                : toolId === "ts-ccf"
                  ? "First Series (X):"
                  : toolId === "gage-linearity-bias"
                    ? "Reference values:"
                    : toolId === "attribute-agreement"
                      ? "Assessments:"
                      : toolId === "gage-rr-nested"
                        ? "Part numbers:"
                        : toolId === "rel-weibull" || toolId === "rel-cox" || toolId === "rel-life-regression" || toolId === "rel-alt" || toolId === "rel-warranty"
                          ? "Failure / Censor Time:"
                          : toolId === "rel-probit"
                            ? "Stress / Stimulus:"
                            : "Variables:",
          primaryCol ? colLabel(primaryCol) : "",
          "primary"
        )}

      {(toolId === "variance-2sample" ||
        (toolId === "moods-median" && extra.moodsMode === "stacked") ||
        (toolId === "friedman" && extra.friedmanMode === "stacked") ||
        toolId === "equiv-2sample" ||
        toolId === "equiv-paired" ||
        toolId === "equiv-crossover-2x2" ||
        toolId === "fitted-line" ||
        toolId === "orthogonal-regression" ||
        toolId === "ts-ccf" ||
        toolId === "hotelling-t2" ||
        toolId === "mv-correspondence" ||
        toolId === "two-way-anova" ||
        (toolId === "equal-variances" && extra.evMode !== "separate") ||
        (toolId === "poisson-rate-2sample" && extra.poissonMode === "raw") ||
        toolId === "laney-attribute" ||
        toolId === "gage-linearity-bias" ||
        toolId === "attribute-agreement" ||
        toolId === "gage-rr-nested" ||
        toolId === "taguchi-analyze" ||
        toolId === "chi-square-gof" ||
        toolId === "rel-weibull" ||
        toolId === "rel-cox" ||
        toolId === "rel-probit" ||
        toolId === "rel-life-regression" ||
        toolId === "rel-alt" ||
        toolId === "rel-warranty" ||
        toolId === "anom" ||
        toolId === "pairwise-differences" ||
        toolId === "pairwise-slopes" ||
        toolId === "cross-tab" ||
        toolId === "spc-diagnostic" ||
        toolId === "capability-bw" ||
        toolId === "emp-crossed" ||
        toolId === "tables-descriptive") &&
        colSlot(
          toolId === "tables-descriptive"
            ? "Columns variable:"
            : toolId === "anom"
            ? "Factor:"
            : toolId === "pairwise-differences" || toolId === "pairwise-slopes"
              ? "Second Variable (Y):"
              : toolId === "cross-tab"
                ? "Columns variable:"
                : toolId === "spc-diagnostic"
                  ? "Subgroup sizes column:"
                  : toolId === "capability-bw"
                    ? "Subgroup ID column:"
                    : toolId === "emp-crossed"
                      ? "Operators:"
                      : toolId === "fitted-line" || toolId === "orthogonal-regression"
            ? "Predictor (X):"
            : toolId === "ts-ccf"
              ? "Second Series (Y):"
              : toolId === "rel-probit"
                ? "Number of Events (or 0/1):"
                : toolId === "rel-alt"
                  ? "Accelerating Stress column:"
                  : toolId === "hotelling-t2"
                    ? "Subgroup ID column (optional, blank=Indiv):"
                    : toolId === "equiv-crossover-2x2"
                      ? "Subject ID:"
                      : toolId === "mv-correspondence"
                        ? "Columns variable:"
                        : toolId === "two-way-anova"
                          ? "Factor A:"
                          : toolId === "equal-variances"
                            ? "Factor:"
                            : toolId === "poisson-rate-2sample"
                              ? "Sample 2 counts column:"
                              : toolId === "laney-attribute"
                                ? "Subgroup sizes column (optional):"
                                : toolId === "gage-linearity-bias"
                                  ? "Measurements:"
                                  : toolId === "attribute-agreement"
                                    ? "Samples:"
                                    : toolId === "gage-rr-nested"
                                      ? "Operators:"
                                      : toolId === "taguchi-analyze"
                                        ? "Replicate Response 2 (optional):"
                                        : toolId === "chi-square-gof"
                                          ? "Category names column (optional):"
                                          : toolId === "rel-weibull" || toolId === "rel-cox" || toolId === "rel-life-regression" || toolId === "rel-warranty"
                                            ? "Censor column (1=Fail, 0=Censored, opt.):"
                                            : toolId === "moods-median" && extra.moodsMode === "stacked"
                                              ? "Factor:"
                                              : toolId === "friedman" && extra.friedmanMode === "stacked"
                                                ? "Treatment:"
                                                : toolId === "variance-2sample" && extra.var2Mode === "stacked"
                                                  ? "Sample IDs column:"
                                                  : "Sample 2:",
          secondaryCol ? colLabel(secondaryCol) : "",
          "secondary",
          () => setSecondaryCol("")
        )}
        </>
      )}

      {(toolId === "two-way-anova" || (toolId === "friedman" && extra.friedmanMode === "stacked") || toolId === "attribute-agreement" || toolId === "gage-rr-nested" || toolId === "equiv-crossover-2x2" || toolId === "mv-correspondence" || toolId === "rel-probit" || toolId === "rel-alt" || toolId === "emp-crossed" || toolId === "tables-descriptive") &&
        colSlot(
          toolId === "tables-descriptive"
            ? "Associated variable (optional):"
            : toolId === "two-way-anova"
            ? "Factor B:"
            : toolId === "friedman"
              ? "Block:"
            : toolId === "rel-probit"
              ? "Number of Trials column (opt., blank=1):"
              : toolId === "rel-alt"
                ? "Censor column (1=Fail, 0=Censored, opt.):"
                : toolId === "equiv-crossover-2x2"
                  ? "Period:"
                  : toolId === "mv-correspondence"
                    ? "Counts column (optional):"
                    : toolId === "attribute-agreement"
                      ? "Appraisers:"
                      : "Measurements:",
          thirdCol ? colLabel(thirdCol) : "",
          "third"
        )}

      {(toolId === "correlation" ||
        toolId === "binary-logistic" ||
        toolId === "poisson-regression" ||
        toolId === "ordinal-logistic" ||
        toolId === "nominal-logistic" ||
        toolId === "pls-regression" ||
        toolId === "rel-cox" ||
        toolId === "rel-life-regression" ||
        toolId === "glm" ||
        toolId === "nested-anova" ||
        toolId === "manova" ||
        toolId === "hotelling-t2" ||
        toolId === "equiv-crossover-2x2" ||
        toolId === "mv-factor" ||
        toolId === "mv-discriminant" ||
        toolId === "mv-var-cluster" ||
        toolId === "taguchi-analyze" ||
        toolId === "doe-analyze-mixture" ||
        (toolId === "moods-median" && extra.moodsMode !== "stacked") ||
        (toolId === "friedman" && extra.friedmanMode !== "stacked") ||
        toolId === "mv-pca" ||
        toolId === "mv-kmeans" ||
        toolId === "attribute-agreement" ||
        toolId === "covariance" ||
        toolId === "item-analysis" ||
        toolId === "best-subsets" ||
        toolId === "ml-cart" ||
        toolId === "ml-random-forest" ||
        toolId === "ml-gradient-boosting" ||
        toolId === "ml-automl" ||
        toolId === "mv-cluster-obs" ||
        toolId === "mv-mca") &&
        colSlot(
          toolId === "attribute-agreement"
            ? "Known Standard column (optional):"
            : toolId === "equiv-crossover-2x2"
              ? "Sequence column:"
              : toolId === "binary-logistic" || toolId === "poisson-regression" || toolId === "ordinal-logistic" || toolId === "nominal-logistic" || toolId === "pls-regression" || toolId === "mv-discriminant" || toolId === "rel-cox" || toolId === "rel-life-regression" || toolId === "best-subsets" || toolId === "ml-cart" || toolId === "ml-random-forest" || toolId === "ml-gradient-boosting" || toolId === "ml-automl"
                ? "Predictors:"
                : toolId === "glm"
                  ? "Factors (categorical):"
                  : toolId === "nested-anova"
                    ? "Nested Factors (in order: A, B(A), ...):"
                    : toolId === "manova"
                      ? "Responses (2+ continuous):"
                      : toolId === "taguchi-analyze"
                        ? "Factor columns:"
                        : toolId === "doe-analyze-mixture"
                          ? "Component columns:"
                          : "Variables / Group Columns:",
          multiCols.map(colLabel).join(", "),
          "multi",
          () => setMultiCols([])
        )}

      {(toolId === "glm" || toolId === "manova" || toolId === "equiv-crossover-2x2") &&
        colSlot(
          toolId === "glm"
            ? "Covariates (optional continuous):"
            : toolId === "equiv-crossover-2x2"
              ? "Treatment column:"
              : "Factors (1+ categorical):",
          multiCols2.map(colLabel).join(", "),
          "multi2",
          () => setMultiCols2([])
        )}

      {(toolId === "glm" || toolId === "manova") && (
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={extra.glmInter === "yes"}
            onChange={(e) => setExtraVal("glmInter", e.target.checked ? "yes" : "no")}
          />
          Include 2-Way Factor Interactions (Type III SS)
        </label>
      )}

      {toolId === "glm" && multiCols.length > 0 && (
        <div style={{ display: "grid", gap: 6, padding: "6px 8px", background: "var(--surface-sub, rgba(148,163,184,0.08))", borderRadius: 4, fontSize: 12 }}>
          <div style={{ fontWeight: 600 }}>GLM Random Factors &amp; Tukey Pairwise Comparisons:</div>
          {multiCols.map((id) => {
            const fname = colLabel(id);
            const randList = (extra.glmRandomFactors ?? "").split(",").map((x) => x.trim()).filter(Boolean);
            const tukList = (extra.glmTukeyFactors ?? "").split(",").map((x) => x.trim()).filter(Boolean);
            const isRand = randList.includes(fname);
            const isTuk = tukList.includes(fname);
            const toggleIn = (key: string, curr: string[], active: boolean) => {
              const next = active ? curr.filter((x) => x !== fname) : [...curr, fname];
              setExtraVal(key, next.join(", "));
            };
            return (
              <div key={id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span>{fname}</span>
                <div style={{ display: "flex", gap: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="checkbox"
                      checked={isRand}
                      onChange={() => {
                        toggleIn("glmRandomFactors", randList, isRand);
                        if (!isRand && isTuk) toggleIn("glmTukeyFactors", tukList, true);
                      }}
                    />
                    Random Factor (EMS)
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 4, opacity: isRand ? 0.5 : 1 }}>
                    <input
                      type="checkbox"
                      disabled={isRand}
                      checked={isTuk && !isRand}
                      onChange={() => toggleIn("glmTukeyFactors", tukList, isTuk)}
                    />
                    Tukey Comparisons
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toolId === "manova" && multiCols2.length > 0 && (() => {
        const blocks: Array<{ factor: string; name: string; matrixText: string }> = (() => {
          try {
            if (extra.manovaContrastsJson) {
              const p = JSON.parse(extra.manovaContrastsJson);
              if (Array.isArray(p) && p.length > 0) return p;
            }
          } catch {
            // fallback
          }
          return [
            {
              factor: extra.manovaContrastFactor ?? colLabel(multiCols2[0]),
              name: extra.manovaContrastName ?? "",
              matrixText: extra.manovaContrastMatrix ?? "",
            },
          ];
        })();
        const saveBlocks = (next: Array<{ factor: string; name: string; matrixText: string }>) => {
          setExtraVal("manovaContrastsJson", JSON.stringify(next));
          setExtraVal("manovaContrastFactor", next[0]?.factor ?? colLabel(multiCols2[0]));
          setExtraVal("manovaContrastName", next[0]?.name ?? "");
          setExtraVal("manovaContrastMatrix", next[0]?.matrixText ?? "");
        };
        return (
          <div style={{ display: "grid", gap: 8, padding: "6px 8px", background: "var(--surface-sub, rgba(148,163,184,0.08))", borderRadius: 4, fontSize: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>Optional Custom Linear Contrast Matrices (L):</span>
              <button
                type="button"
                className="tool-btn compact"
                onClick={() => saveBlocks([...blocks, { factor: colLabel(multiCols2[0]), name: "", matrixText: "" }])}
              >
                + Add Contrast
              </button>
            </div>
            {blocks.map((blk, bIdx) => (
              <div key={bIdx} style={{ display: "grid", gap: 6, padding: "6px", border: "1px solid var(--border-color, rgba(148,163,184,0.25))", borderRadius: 4 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end" }}>
                  <div className="field-row" style={{ margin: 0 }}>
                    <label>Factor for Contrast #{bIdx + 1}:</label>
                    <select
                      className="mt-select"
                      value={blk.factor || colLabel(multiCols2[0])}
                      onChange={(e) => saveBlocks(blocks.map((it, i) => (i === bIdx ? { ...it, factor: e.target.value } : it)))}
                    >
                      {multiCols2.map((id) => (
                        <option key={id} value={colLabel(id)}>{colLabel(id)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field-row" style={{ margin: 0 }}>
                    <label>Contrast Label:</label>
                    <input
                      className="mt-input"
                      placeholder="e.g. Level 1 vs Rest"
                      value={blk.name}
                      onChange={(e) => saveBlocks(blocks.map((it, i) => (i === bIdx ? { ...it, name: e.target.value } : it)))}
                    />
                  </div>
                  {blocks.length > 1 && (
                    <button
                      type="button"
                      className="tool-btn compact"
                      onClick={() => saveBlocks(blocks.filter((_, i) => i !== bIdx))}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="field-row" style={{ margin: 0 }}>
                  <label>Contrast Row(s) across sorted factor levels (comma-separated, one row per line):</label>
                  <textarea
                    className="mt-input"
                    rows={2}
                    placeholder="e.g. 1, -0.5, -0.5"
                    value={blk.matrixText}
                    onChange={(e) => saveBlocks(blocks.map((it, i) => (i === bIdx ? { ...it, matrixText: e.target.value } : it)))}
                  />
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {toolId === "ordinal-logistic" && (
        <div className="field-row">
          <label>Link Function:</label>
          <select className="mt-select" value={extra.ordLink ?? "logit"} onChange={(e) => setExtraVal("ordLink", e.target.value)}>
            <option value="logit">Logit (default)</option>
            <option value="probit">Normit / Probit</option>
            <option value="cloglog">Gompit / Complementary Log-Log</option>
          </select>
        </div>
      )}

      {toolId === "nominal-logistic" && numInput("Reference Event Level (blank = first level):", "refLevel")}

      {toolId === "orthogonal-regression" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Error Variance Ratio (σ_y² / σ_x²):", "errVarRatio", "1.0")}
          {numInput("Confidence level (%):", "confidence", "95")}
        </div>
      )}

      {toolId === "pls-regression" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Components to extract (blank = CV Optimal):", "plsComponents")}
          <div className="field-row">
            <label>Standardize Predictors:</label>
            <select className="mt-select" value={extra.standardize ?? "yes"} onChange={(e) => setExtraVal("standardize", e.target.value)}>
              <option value="yes">Yes (Scale to unit variance)</option>
              <option value="no">No (Raw scale)</option>
            </select>
          </div>
        </div>
      )}

      {toolId === "one-sample-z" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Known standard deviation (σ):", "knownSigma", "", "Required > 0")}
          {numInput("Hypothesized mean:", "hypMean", "0")}
        </div>
      )}

      {(toolId === "poisson-rate-1sample" || toolId === "poisson-rate-2sample") && (
        <div className="field-row">
          <label>Data Input Format:</label>
          <select className="mt-select" value={extra.poissonMode ?? "summarized"} onChange={(e) => setExtraVal("poissonMode", e.target.value)}>
            <option value="summarized">Summarized data (Occurrences &amp; Length)</option>
            <option value="raw">Each column contains counts (Raw worksheet data)</option>
          </select>
        </div>
      )}

      {toolId === "poisson-rate-1sample" && (
        extra.poissonMode === "raw" ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {numInput("Length per observation (default 1):", "poissonUnitLen", "1", "1")}
            {numInput("Hypothesized rate:", "hypRate", "1")}
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            {numInput("Occurrences:", "occ1", "", "Integer >= 0")}
            {numInput("Length of observation:", "len1", "", "> 0")}
            {numInput("Hypothesized rate:", "hypRate", "1")}
          </div>
        )
      )}

      {toolId === "poisson-rate-2sample" && (
        extra.poissonMode === "raw" ? (
          numInput("Length per observation row (default 1):", "poissonUnitLen", "1", "1")
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {numInput("Sample 1 Occurrences:", "occ1")}
            {numInput("Sample 1 Length:", "len1")}
            {numInput("Sample 2 Occurrences:", "occ2")}
            {numInput("Sample 2 Length:", "len2")}
          </div>
        )
      )}

      {toolId === "variance-1sample" && numInput("Hypothesized StDev:", "hypStdev", "", "Required > 0")}

      {toolId === "correlation" && (
        <div className="field-row">
          <label>Method:</label>
          <select className="mt-select" value={extra.corrMethod ?? "pearson"} onChange={(e) => setExtraVal("corrMethod", e.target.value)}>
            <option value="pearson">Pearson product moment</option>
            <option value="spearman">Spearman rank correlation</option>
            <option value="covariance">Covariance matrix (unstandardized)</option>
          </select>
        </div>
      )}

      {toolId === "fitted-line" && (
        <div className="field-row">
          <label>Regression Model:</label>
          <select className="mt-select" value={extra.degree ?? "1"} onChange={(e) => setExtraVal("degree", e.target.value)}>
            <option value="1">Linear</option>
            <option value="2">Quadratic</option>
            <option value="3">Cubic</option>
          </select>
        </div>
      )}

      {toolId === "rare-event-chart" && (
        <div className="field-row">
          <label>Chart Type:</label>
          <select className="mt-select" value={extra.rareKind ?? "G"} onChange={(e) => setExtraVal("rareKind", e.target.value)}>
            <option value="G">G Chart (Opportunities between events)</option>
            <option value="T">T Chart (Time between events)</option>
          </select>
        </div>
      )}

      {toolId === "laney-attribute" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Chart Type:</label>
            <select className="mt-select" value={extra.laneyKind ?? "Laney-P"} onChange={(e) => setExtraVal("laneyKind", e.target.value)}>
              <option value="Laney-P">Laney P' (Proportion)</option>
              <option value="Laney-U">Laney U' (Rate/unit)</option>
            </select>
          </div>
          {numInput("Constant subgroup size:", "attrSampleSize", "", "Required if no size col")}
        </div>
      )}

      {toolId === "run-chart" && numInput("Subgroup size (1 = individual):", "subgroupSize", "1")}

      {toolId === "tolerance-interval" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {numInput("Minimum % in population:", "popPercent", "95")}
          {numInput("Confidence level (%):", "confidence", "95")}
          <div className="field-row">
            <label>Interval Type:</label>
            <select className="mt-select" value={extra.tolSide ?? "two-sided"} onChange={(e) => setExtraVal("tolSide", e.target.value)}>
              <option value="two-sided">Two-sided</option>
              <option value="lower">Lower bound</option>
              <option value="upper">Upper bound</option>
            </select>
          </div>
        </div>
      )}

      {toolId === "acceptance-sampling" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {numInput("Lot Size (N):", "lotSize")}
          {numInput("Sample Size (n):", "sampleSize")}
          {numInput("Acceptance # (c):", "acceptC")}
          {numInput("AQL (%):", "aqlPct", "1.0")}
          {numInput("RQL (%):", "rqlPct", "5.0")}
        </div>
      )}

      {toolId === "type1-gage" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {numInput("Reference Value:", "referenceValue")}
          {numInput("Tolerance (USL - LSL):", "tolerance")}
          {numInput("% of Tolerance (k):", "kPercent", "20")}
        </div>
      )}

      {(toolId === "gage-linearity-bias" || toolId === "gage-rr-nested") &&
        numInput("Process Tolerance (USL - LSL, optional):", "tolerance")}

      {toolId === "taguchi-analyze" && (
        <div className="field-row">
          <label>Signal-to-Noise Formula:</label>
          <select className="mt-select" value={extra.taguchiGoal ?? "larger_is_better"} onChange={(e) => setExtraVal("taguchiGoal", e.target.value)}>
            <option value="larger_is_better">Larger is better</option>
            <option value="smaller_is_better">Smaller is better</option>
            <option value="nominal_is_best">Nominal is best (requires 2 responses)</option>
          </select>
        </div>
      )}

      {toolId === "sign-test" && numInput("Hypothesized median:", "hypMean", "0")}
      {toolId === "runs-test" && numInput("Custom Cutoff K (blank = Sample Mean):", "cutoff")}

      {toolId === "chi-square-gof" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Input Format:</label>
            <select className="mt-select" value={extra.gofRaw ?? "counts"} onChange={(e) => setExtraVal("gofRaw", e.target.value)}>
              <option value="counts">Observed counts column</option>
              <option value="raw">Raw categorical column</option>
            </select>
          </div>
          {numInput("Expected proportions (csv, opt.=equal):", "expectedProps", "", "e.g. 0.25, 0.25, 0.5")}
        </div>
      )}

      {(toolId === "equiv-1sample" || toolId === "equiv-2sample" || toolId === "equiv-paired" || toolId === "equiv-crossover-2x2") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {numInput("Lower Equivalence Limit:", "lowerBound")}
          {numInput("Upper Equivalence Limit:", "upperBound")}
          {numInput("Alpha (α):", "alpha", "0.05")}
        </div>
      )}

      {toolId === "hotelling-t2" && numInput("Alpha for UCL (default = 0.0027):", "t2Alpha", "0.0027")}

      {toolId === "mv-factor" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {numInput("Number of Factors (blank = Auto):", "nFactors")}
          <div className="field-row">
            <label>Extraction:</label>
            <select className="mt-select" value={extra.faMethod ?? "pc"} onChange={(e) => setExtraVal("faMethod", e.target.value)}>
              <option value="pc">Principal Components</option>
              <option value="ml">Maximum Likelihood</option>
            </select>
          </div>
          <div className="field-row">
            <label>Rotation:</label>
            <select className="mt-select" value={extra.faRot ?? "varimax"} onChange={(e) => setExtraVal("faRot", e.target.value)}>
              <option value="varimax">Varimax</option>
              <option value="quartimax">Quartimax</option>
              <option value="none">None</option>
            </select>
          </div>
        </div>
      )}

      {toolId === "mv-discriminant" && (
        <div className="field-row">
          <label>Discriminant Function:</label>
          <select className="mt-select" value={extra.daMethod ?? "linear"} onChange={(e) => setExtraVal("daMethod", e.target.value)}>
            <option value="linear">Linear (Pooled Covariance)</option>
            <option value="quadratic">Quadratic (Separate Covariance)</option>
          </select>
        </div>
      )}

      {toolId === "mv-var-cluster" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Distance Measure:</label>
            <select className="mt-select" value={extra.vcDist ?? "abs_corr"} onChange={(e) => setExtraVal("vcDist", e.target.value)}>
              <option value="abs_corr">Absolute Correlation (1 - |r|)</option>
              <option value="corr">Correlation (1 - r)</option>
            </select>
          </div>
          <div className="field-row">
            <label>Linkage Method:</label>
            <select className="mt-select" value={extra.vcLink ?? "average"} onChange={(e) => setExtraVal("vcLink", e.target.value)}>
              <option value="average">Average</option>
              <option value="complete">Complete</option>
              <option value="single">Single</option>
              <option value="ward">Ward</option>
            </select>
          </div>
          {numInput("Number of Clusters:", "nClusters", "2")}
        </div>
      )}

      {(toolId === "ts-trend" || toolId === "ts-moving-avg" || toolId === "ts-single-exp" || toolId === "ts-double-exp") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {toolId === "ts-trend" && (
            <div className="field-row">
              <label>Model Type:</label>
              <select className="mt-select" value={extra.trendModel ?? "linear"} onChange={(e) => setExtraVal("trendModel", e.target.value)}>
                <option value="linear">Linear</option>
                <option value="quadratic">Quadratic</option>
                <option value="exponential">Exponential growth</option>
              </select>
            </div>
          )}
          {toolId === "ts-moving-avg" && numInput("MA Length (window):", "maWindow", "3")}
          {(toolId === "ts-single-exp" || toolId === "ts-double-exp") &&
            numInput("Level Weight α (blank = Optimal):", "tsWeight")}
          {toolId === "ts-double-exp" && numInput("Trend Weight γ (blank = Optimal):", "tsTrendWeight")}
          {numInput("Number of Forecasts:", "horizon", "0")}
        </div>
      )}

      {(toolId === "ts-acf-pacf" || toolId === "ts-ccf") && numInput("Number of Lags (blank = Default):", "maxLag")}

      {toolId === "ts-arima" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {numInput("Nonseasonal AR (p):", "arimaP", "1")}
            {numInput("Diff (d):", "arimaD", "0")}
            {numInput("MA (q):", "arimaQ", "0")}
            {numInput("Forecasts:", "horizon", "0")}
            {numInput("Seasonal AR (P):", "sarimaP", "0")}
            {numInput("Seas. Diff (D):", "sarimaD", "0")}
            {numInput("Seas. MA (Q):", "sarimaQ", "0")}
            {numInput("Period (S):", "sarimaS", "0")}
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={extra.arimaConst !== "no"}
              onChange={(e) => setExtraVal("arimaConst", e.target.checked ? "yes" : "no")}
            />
            Include constant term in model
          </label>
        </>
      )}

      {toolId === "ts-winters" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Seasonal length (S >= 2):", "seasonalPeriod", "", "e.g. 4 or 12")}
          <div className="field-row">
            <label>Model Type:</label>
            <select className="mt-select" value={extra.wintersType ?? "add"} onChange={(e) => setExtraVal("wintersType", e.target.value)}>
              <option value="add">Additive</option>
              <option value="mul">Multiplicative</option>
            </select>
          </div>
          {numInput("Level Weight α (blank = Opt.):", "tsWeight")}
          {numInput("Trend Weight γ (blank = Opt.):", "tsTrendWeight")}
          {numInput("Seasonal Weight δ (blank = Opt.):", "tsSeasWeight")}
          {numInput("Number of Forecasts:", "horizon", "0")}
        </div>
      )}

      {toolId === "ts-decomposition" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Seasonal length (S >= 2):", "seasonalPeriod", "", "e.g. 4 or 12")}
          <div className="field-row">
            <label>Model Type:</label>
            <select className="mt-select" value={extra.decompModel ?? "additive"} onChange={(e) => setExtraVal("decompModel", e.target.value)}>
              <option value="additive">Additive</option>
              <option value="multiplicative">Multiplicative</option>
            </select>
          </div>
        </div>
      )}
      {toolId === "ts-adf" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Regression Terms:</label>
            <select className="mt-select" value={extra.adfReg ?? "c"} onChange={(e) => setExtraVal("adfReg", e.target.value)}>
              <option value="c">Constant</option>
              <option value="ct">Constant + Trend</option>
              <option value="n">No Constant</option>
            </select>
          </div>
          {numInput("Alpha (α):", "alpha", "0.05")}
        </div>
      )}

      {(toolId === "mv-pca" || toolId === "mv-kmeans") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {toolId === "mv-kmeans" && numInput("Number of Clusters:", "nClusters", "3")}
          <div className="field-row">
            <label>Standardize variables:</label>
            <select className="mt-select" value={extra.standardize ?? "yes"} onChange={(e) => setExtraVal("standardize", e.target.value)}>
              <option value="yes">Yes (Correlation / Z-score)</option>
              <option value="no">No (Raw Covariance / Scale)</option>
            </select>
          </div>
        </div>
      )}

      {toolId === "rel-cox" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Tied Event Times:</label>
            <select className="mt-select" value={extra.coxTies ?? "breslow"} onChange={(e) => setExtraVal("coxTies", e.target.value)}>
              <option value="breslow">Breslow</option>
              <option value="efron">Efron</option>
            </select>
          </div>
          {numInput("Confidence level (%):", "confidence", "95")}
        </div>
      )}

      {(toolId === "rel-life-regression" || toolId === "rel-alt" || toolId === "rel-warranty") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Life Distribution:</label>
            <select className="mt-select" value={extra.lifeDist ?? "weibull"} onChange={(e) => setExtraVal("lifeDist", e.target.value)}>
              <option value="weibull">Weibull</option>
              <option value="lognormal">Lognormal</option>
              <option value="exponential">Exponential</option>
            </select>
          </div>
          {toolId === "rel-alt" && (
            <div className="field-row">
              <label>Stress Relationship:</label>
              <select className="mt-select" value={extra.altRel ?? "arrhenius"} onChange={(e) => setExtraVal("altRel", e.target.value)}>
                <option value="arrhenius">Arrhenius (°C)</option>
                <option value="power">Inverse Power (ln Stress)</option>
                <option value="linear">Linear</option>
              </select>
            </div>
          )}
          {toolId === "rel-alt" && numInput("Design / Use Stress:", "useStress", "", "Required")}
          {toolId === "rel-warranty" && numInput("Units at Risk (Fleet Size):", "unitsAtRisk", "", "Required >= 1")}
          {toolId === "rel-warranty" && numInput("Warranty Periods Horizon:", "warrantyPeriods", "", "e.g. 12")}
          {toolId === "rel-warranty" && numInput("Cost per Failure (optional):", "costPerFail")}
          {(toolId === "rel-life-regression" || toolId === "rel-alt") && numInput("Confidence level (%):", "confidence", "95")}
        </div>
      )}

      {toolId === "doe-analyze-mixture" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Scheffé Model:</label>
            <select className="mt-select" value={extra.mixModel ?? "quadratic"} onChange={(e) => setExtraVal("mixModel", e.target.value)}>
              <option value="linear">Linear</option>
              <option value="quadratic">Quadratic</option>
              <option value="special-cubic">Special Cubic</option>
              <option value="full-cubic">Full Cubic</option>
            </select>
          </div>
          <div className="field-row">
            <label>Optimizer Goal:</label>
            <select className="mt-select" value={extra.mixGoal ?? "maximize"} onChange={(e) => setExtraVal("mixGoal", e.target.value)}>
              <option value="maximize">Maximize</option>
              <option value="minimize">Minimize</option>
              <option value="target">Target</option>
              <option value="none">None</option>
            </select>
          </div>
          {(extra.mixGoal ?? "maximize") === "target" && numInput("Target Response:", "mixTarget")}
        </div>
      )}

      {toolId === "power-estimation" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Parameter:</label>
            <select className="mt-select" value={extra.estParam ?? "Mean"} onChange={(e) => setExtraVal("estParam", e.target.value)}>
              <option value="Mean">Mean (Normal)</option>
              <option value="Proportion">Proportion (Binomial)</option>
            </select>
          </div>
          {numInput("Margin of Error:", "moe")}
          {(extra.estParam ?? "Mean") === "Mean"
            ? numInput("Planning StDev:", "planStdev")
            : numInput("Planning Proportion:", "planProp", "0.5")}
          {numInput("Confidence (%):", "confidence", "95")}
        </div>
      )}

      {toolId === "power-calculate" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Test Type:</label>
            <select className="mt-select" value={extra.pwrTest ?? "2-Sample t"} onChange={(e) => setExtraVal("pwrTest", e.target.value)}>
              <option value="1-Sample Z">1-Sample Z</option>
              <option value="1-Sample t">1-Sample t</option>
              <option value="2-Sample t">2-Sample t</option>
              <option value="Paired t">Paired t</option>
              <option value="1-Proportion">1-Proportion</option>
              <option value="2-Proportions">2-Proportions</option>
              <option value="One-Way ANOVA">One-Way ANOVA</option>
            </select>
          </div>
          {numInput("Alpha (α):", "alpha", "0.05")}
          {numInput(
            (extra.pwrTest ?? "").includes("Proportion") ? "Comparison proportions (csv):" : "Differences / Max Δ (csv):",
            "effects",
            "",
            "e.g. 1.5, 2.0"
          )}
          {(extra.pwrTest ?? "").includes("Proportion")
            ? numInput("Baseline / Hypothesized p0:", "baseProp")
            : numInput("Assumed StDev (σ):", "planStdev")}
          {numInput("Sample sizes (csv, OR leave blank):", "sampleSizes")}
          {numInput("Target powers (csv, e.g. 0.8, 0.9):", "targetPowers")}
          {(extra.pwrTest ?? "") === "One-Way ANOVA" && numInput("Number of Levels (k):", "nLevels", "3")}
        </div>
      )}

      {(toolId === "one-sample-z" ||
        toolId === "poisson-rate-1sample" ||
        toolId === "poisson-rate-2sample" ||
        toolId === "variance-1sample" ||
        toolId === "sign-test") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Alternative hypothesis:</label>
            <select className="mt-select" value={extra.alternative ?? "two-sided"} onChange={(e) => setExtraVal("alternative", e.target.value)}>
              <option value="two-sided">≠ (Not equal)</option>
              <option value="less">&lt; (Less than)</option>
              <option value="greater">&gt; (Greater than)</option>
            </select>
          </div>
          {numInput("Confidence level (%):", "confidence", "95")}
        </div>
      )}

      {toolId === "anom" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Significance Level (α):", "alpha", "0.05")}
        </div>
      )}

      {toolId === "best-arima" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Forecast Horizon:", "horizon", "6")}
        </div>
      )}

      {toolId === "spc-diagnostic" && (
        <div className="field-row">
          <label>Chart Diagnostic Type:</label>
          <select className="mt-select" value={extra.diagMode ?? "p"} onChange={(e) => setExtraVal("diagMode", e.target.value)}>
            <option value="p">P Chart Diagnostic (Binomial Overdispersion)</option>
            <option value="u">U Chart Diagnostic (Poisson Overdispersion)</option>
          </select>
        </div>
      )}

      {toolId === "capability-bw" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Lower Spec (LSL):", "lsl")}
          {numInput("Upper Spec (USL):", "usl")}
        </div>
      )}

      {toolId === "variables-sampling" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("AQL (proportion):", "aqlPct", "0.01")}
          {numInput("LTPD / RQL (proportion):", "rqlPct", "0.05")}
          {numInput("Producer's Risk (α):", "alpha", "0.05")}
          {numInput("Consumer's Risk (β):", "beta", "0.10")}
        </div>
      )}

      {toolId === "crow-amsaa" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("End Time T (optional):", "endTime")}
        </div>
      )}

      {(toolId === "ml-cart" || toolId === "ml-random-forest" || toolId === "ml-gradient-boosting" || toolId === "ml-automl") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Task Type:</label>
            <select className="mt-select" value={extra.mlTask ?? "regression"} onChange={(e) => setExtraVal("mlTask", e.target.value)}>
              <option value="regression">Regression (Numeric Target)</option>
              <option value="classification">Classification (Categorical Target)</option>
            </select>
          </div>
          {numInput("Random Seed:", "seed", "42")}
          {toolId !== "ml-cart" && numInput("Number of Trees:", "nEstimators", "100")}
          {numInput("Max Tree Depth:", "maxDepth", "4")}
          {toolId === "ml-cart" && (
            <div className="field-row">
              <label>Node Splitting Method:</label>
              <select className="mt-select" value={extra.cartCriterion ?? ""} onChange={(e) => setExtraVal("cartCriterion", e.target.value)}>
                <option value="">Default (Gini / Squared Error)</option>
                {(extra.mlTask ?? "regression") === "classification" ? (
                  <>
                    <option value="gini">Gini</option>
                    <option value="entropy">Entropy</option>
                  </>
                ) : (
                  <>
                    <option value="squared_error">Least Squared Error</option>
                    <option value="absolute_error">Least Absolute Deviation</option>
                  </>
                )}
              </select>
            </div>
          )}
        </div>
      )}

      {toolId === "mv-cluster-obs" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div className="field-row">
            <label>Linkage Method:</label>
            <select className="mt-select" value={extra.linkageMethod ?? "complete"} onChange={(e) => setExtraVal("linkageMethod", e.target.value)}>
              <option value="complete">Complete</option>
              <option value="ward">Ward</option>
              <option value="average">Average</option>
              <option value="single">Single</option>
              <option value="centroid">Centroid</option>
              <option value="median">Median</option>
            </select>
          </div>
          <div className="field-row">
            <label>Distance Measure:</label>
            <select className="mt-select" value={extra.distMetric ?? "euclidean"} onChange={(e) => setExtraVal("distMetric", e.target.value)}>
              <option value="euclidean">Euclidean</option>
              <option value="manhattan">Manhattan</option>
            </select>
          </div>
          {numInput("Number of Clusters:", "nClusters", "3")}
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <input type="checkbox" checked={extra.standardize === "true"} onChange={(e) => setExtraVal("standardize", e.target.checked ? "true" : "false")} />
            Standardize variables
          </label>
        </div>
      )}

      {toolId === "mv-mca" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Number of Components:", "nFactors", "2")}
        </div>
      )}

      {(toolId === "ts-differences" || toolId === "ts-lag") && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("Lag:", "tsLag", "1")}
        </div>
      )}

      {toolId === "ts-box-cox" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {numInput("λ (blank = Optimal λ):", "boxCoxLam", "", "Auto (Optimal λ)")}
        </div>
      )}
    </>
  );
};
