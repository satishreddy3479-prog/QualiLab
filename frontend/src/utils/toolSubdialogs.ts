import { AnalysisToolId } from "../types/minitab";

export type SubDialogKey =
  | "statistics"
  | "options"
  | "estimate"
  | "transform"
  | "comparisons"
  | "terms"
  | "stepwise"
  | "graphs"
  | "tests"
  | "stages"
  | "storage"
  | "results"
  | "data_options"
  | "chart_options";

export interface SubDialogButtonDef {
  key: SubDialogKey;
  label: string;
  tabs?: SubDialogKey[]; // Used for Minitab Control Chart Options... multi-tab dialog
}

export interface StorageOptionDef {
  id: string;
  label: string;
  colPrefix: string;
}

export interface ToolSubDialogDef {
  buttons: SubDialogButtonDef[];
  storageOptions?: StorageOptionDef[];
  defaultSubValues: Record<string, any>;
}

const REG_RESIDUAL_STORAGE: StorageOptionDef[] = [
  { id: "fits", label: "Fits (Predicted values)", colPrefix: "FITS" },
  { id: "residuals", label: "Residuals", colPrefix: "RESI" },
  { id: "std_residuals", label: "Standardized residuals", colPrefix: "SRES" },
  { id: "leverage", label: "Leverages (Hi)", colPrefix: "HI" },
  { id: "cook_distance", label: "Cook's distance", colPrefix: "COOK" },
];

const BASIC_FIT_RES_STORAGE: StorageOptionDef[] = [
  { id: "fits", label: "Fits", colPrefix: "FITS" },
  { id: "residuals", label: "Residuals", colPrefix: "RESI" },
  { id: "std_residuals", label: "Standardized residuals", colPrefix: "SRES" },
];

const CAPABILITY_STORAGE: StorageOptionDef[] = [
  { id: "cp", label: "Cp (Potential capability)", colPrefix: "CP" },
  { id: "cpk", label: "Cpk (Within capability)", colPrefix: "CPK" },
  { id: "pp", label: "Pp (Overall capability)", colPrefix: "PP" },
  { id: "ppk", label: "Ppk (Overall Ppk)", colPrefix: "PPK" },
  { id: "cpm", label: "Cpm (Target capability)", colPrefix: "CPM" },
  { id: "mean", label: "Process mean", colPrefix: "MEAN" },
  { id: "sigma_within", label: "Within StDev", colPrefix: "STDEW" },
  { id: "sigma_overall", label: "Overall StDev", colPrefix: "STDEO" },
  { id: "ppm_total", label: "Expected Overall PPM", colPrefix: "PPM" },
  { id: "transformed", label: "Transformed data (Box-Cox / Johnson)", colPrefix: "TRANS" },
];

const SPC_VAR_STORAGE: StorageOptionDef[] = [
  { id: "ppoi", label: "Plotted values", colPrefix: "PPOI" },
  { id: "cenl", label: "Center line values", colPrefix: "CENL" },
  { id: "ucl", label: "Upper control limits (UCL)", colPrefix: "UCL" },
  { id: "lcl", label: "Lower control limits (LCL)", colPrefix: "LCL" },
  { id: "disp", label: "Moving range / Range / StDev", colPrefix: "DISP" },
  { id: "sigma", label: "Estimated sigma (within)", colPrefix: "STDE" },
  { id: "tfail", label: "Test results (1=Fail, 0=Pass)", colPrefix: "TFAIL" },
];

const SPC_ATTR_STORAGE: StorageOptionDef[] = [
  { id: "ppoi", label: "Plotted values", colPrefix: "PPOI" },
  { id: "cenl", label: "Center line values", colPrefix: "CENL" },
  { id: "ucl", label: "Upper control limits (UCL)", colPrefix: "UCL" },
  { id: "lcl", label: "Lower control limits (LCL)", colPrefix: "LCL" },
  { id: "tfail", label: "Test results (1=Fail, 0=Pass)", colPrefix: "TFAIL" },
];

export const NELSON_RULES_DEFAULT: number[] = [1, 2, 3, 4, 5, 6, 7, 8];
export const NELSON_K_DEFAULTS: Record<number, number> = {
  1: 3,
  2: 9,
  3: 6,
  4: 14,
  5: 2,
  6: 4,
  7: 15,
  8: 8,
};

export const DESCRIPTIVE_STATS_DEFAULT: string[] = [
  "n",
  "n_missing",
  "mean",
  "se_mean",
  "stdev",
  "minimum",
  "q1",
  "median",
  "q3",
  "maximum",
];

const HYPOTHESIS_OPTIONS_GRAPHS: ToolSubDialogDef = {
  buttons: [
    { key: "options", label: "Options..." },
    { key: "graphs", label: "Graphs..." },
  ],
  defaultSubValues: {
    confidence: "95",
    alternative: "two-sided",
    ciType: "two-sided",
    graphHistogram: false,
    graphIndividual: false,
    graphBoxplot: false,
  },
};

const PROPORTION_OPTIONS_ONLY: ToolSubDialogDef = {
  buttons: [{ key: "options", label: "Options..." }],
  defaultSubValues: {
    confidence: "95",
    alternative: "two-sided",
    propMethod: "exact",
    usePooledProp: true,
  },
};

export const TOOL_SUBDIALOG_MAP: Record<AnalysisToolId, ToolSubDialogDef> = {
  /* ==================== BASIC STATISTICS ==================== */
  descriptive: {
    buttons: [
      { key: "statistics", label: "Statistics..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: {
      descStats: [...DESCRIPTIVE_STATS_DEFAULT],
      graphHistogram: false,
      graphHistNormal: false,
      graphIndividual: false,
      graphBoxplot: false,
    },
  },
  "graphical-summary": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  "one-sample-z": HYPOTHESIS_OPTIONS_GRAPHS,
  "one-sample-t": HYPOTHESIS_OPTIONS_GRAPHS,
  "two-sample-t": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: {
      confidence: "95",
      alternative: "two-sided",
      hypDiff: "0",
      assumeEqualVar: false,
      graphIndividual: false,
      graphBoxplot: false,
    },
  },
  "paired-t": HYPOTHESIS_OPTIONS_GRAPHS,
  "one-proportion": PROPORTION_OPTIONS_ONLY,
  "two-proportion": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: {
      confidence: "95",
      alternative: "two-sided",
      usePooledProp: true,
    },
  },
  "poisson-rate-1sample": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95", alternative: "two-sided", rateMethod: "exact" },
  },
  "poisson-rate-2sample": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95", alternative: "two-sided", rateMethod: "exact" },
  },
  "variance-1sample": HYPOTHESIS_OPTIONS_GRAPHS,
  "variance-2sample": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: {
      confidence: "95",
      alternative: "two-sided",
      assumeNormal: false,
      graphSummary: true,
      graphBoxplot: false,
    },
  },
  correlation: {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "corr_matrix", label: "Correlation matrix", colPrefix: "CORR" }],
    defaultSubValues: {
      corrMethod: "pearson",
      missingMode: "listwise",
      showPValues: true,
      graphMatrix: true,
      storage: [],
    },
  },
  "probability-plot": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: {
      confidence: "95",
      normalityTest: "ad",
      showConfidenceBands: true,
    },
  },
  "grubbs-outlier": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { alpha: "0.05", grubbsAlt: "two-sided" },
  },
  "poisson-gof": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", graphBar: true },
  },

  /* ==================== REGRESSION ==================== */
  regression: {
    buttons: [
      { key: "terms", label: "Terms..." },
      { key: "stepwise", label: "Stepwise..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "results", label: "Results..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: REG_RESIDUAL_STORAGE,
    defaultSubValues: {
      includeInteractions: false,
      includeSquares: false,
      enforceHierarchy: true,
      stepwiseMethod: "none",
      alphaEnter: "0.15",
      alphaRemove: "0.15",
      stepwiseCriterion: "pvalue",
      weightsCol: "",
      confidence: "95",
      fitIntercept: true,
      boxcoxMode: "none",
      boxcoxLambda: "",
      residualType: "regular",
      residualPlotMode: "four_in_one",
      showResidualPlots: true,
      storage: [],
    },
  },
  "fitted-line": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: {
      degree: "1",
      confidence: "95",
      showCI: true,
      showPI: true,
      showResidualPlots: true,
      storage: [],
    },
  },
  "orthogonal-regression": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
    ],
    defaultSubValues: { errVarRatio: "1.0", confidence: "95", showPlots: true, storage: [] },
  },
  "pls-regression": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "x_scores", label: "X-Scores", colPrefix: "XSCR" },
    ],
    defaultSubValues: { standardize: "yes", plsComponents: "", showPlots: true, storage: [] },
  },
  "binary-logistic": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "event_prob", label: "Event probabilities", colPrefix: "EPRO" },
      { id: "deviance_res", label: "Deviance residuals", colPrefix: "DRES" },
    ],
    defaultSubValues: { binLink: "logit", eventLevel: "", confidence: "95", showPlots: true, storage: [] },
  },
  "ordinal-logistic": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "cum_prob", label: "Estimated probabilities", colPrefix: "EPRO" }],
    defaultSubValues: { ordLink: "logit", confidence: "95", storage: [] },
  },
  "nominal-logistic": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "pred_class", label: "Predicted category", colPrefix: "PCLA" }],
    defaultSubValues: { refLevel: "", confidence: "95", storage: [] },
  },
  "poisson-regression": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Fits (Predicted rate)", colPrefix: "FITS" },
      { id: "residuals", label: "Deviance residuals", colPrefix: "DRES" },
    ],
    defaultSubValues: { confidence: "95", showPlots: true, storage: [] },
  },

  /* ==================== ANOVA ==================== */
  "one-way-anova": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "comparisons", label: "Comparisons..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: {
      assumeEqualVar: true,
      confidence: "95",
      ciType: "two-sided",
      comparisons: ["tukey"],
      controlLevel: "",
      graphInterval: true,
      graphBoxplot: false,
      graphIndividual: false,
      residualPlotMode: "four_in_one",
      storage: [],
    },
  },
  "two-way-anova": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: { twoWayInter: true, confidence: "95", showPlots: true, storage: [] },
  },
  glm: {
    buttons: [
      { key: "terms", label: "Terms..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: {
      glmInter: "no",
      confidence: "95",
      showPlots: true,
      storage: [],
    },
  },
  "nested-anova": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: { confidence: "95", showPlots: true, storage: [] },
  },
  manova: {
    buttons: [
      { key: "terms", label: "Terms..." },
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "residuals", label: "Residuals (First Response)", colPrefix: "MRES" }],
    defaultSubValues: { glmInter: "no", confidence: "95", storage: [] },
  },
  "equal-variances": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "stdevs", label: "Standard deviations", colPrefix: "STDE" },
      { id: "variances", label: "Variances", colPrefix: "VARI" },
    ],
    defaultSubValues: { confidence: "95", showPlots: true, storage: [] },
  },

  /* ==================== DOE ==================== */
  "doe-analyze": {
    buttons: [
      { key: "terms", label: "Terms..." },
      { key: "stepwise", label: "Stepwise..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: REG_RESIDUAL_STORAGE,
    defaultSubValues: {
      doeInteractions: true,
      doeSquares: false,
      doe3Way: false,
      stepwiseMethod: "none",
      alphaEnter: "0.15",
      alphaRemove: "0.15",
      alpha: "0.05",
      confidence: "95",
      doeOptGoal: "maximize",
      doeOptTarget: "",
      showPareto: true,
      showMainEffects: true,
      showResidualPlots: true,
      storage: [],
    },
  },
  "taguchi-analyze": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "snr", label: "Signal-to-Noise Ratios", colPrefix: "SNRA" },
      { id: "means", label: "Response Means", colPrefix: "MEAN" },
    ],
    defaultSubValues: { taguchiGoal: "larger_is_better", showPlots: true, storage: [] },
  },
  "doe-analyze-mixture": {
    buttons: [
      { key: "terms", label: "Terms..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: BASIC_FIT_RES_STORAGE,
    defaultSubValues: {
      confidence: "95",
      mixModel: "quadratic",
      mixGoal: "maximize",
      mixTarget: "",
      showPlots: true,
      storage: [],
    },
  },

  /* ==================== CONTROL CHARTS ==================== */
  "imr-chart": {
    buttons: [
      { key: "chart_options", label: "I-MR Options...", tabs: ["options", "estimate", "transform", "tests", "stages", "storage"] },
      { key: "data_options", label: "Data Options..." },
    ],
    storageOptions: SPC_VAR_STORAGE,
    defaultSubValues: {
      historicalMean: "",
      historicalSigma: "",
      estimateMethod: "avg_mr",
      mrLength: "2",
      useUnbiasing: true,
      omitPoints: "",
      transform: "none",
      boxcoxMode: "optimal",
      boxcoxLambda: "",
      enabledTests: [...NELSON_RULES_DEFAULT],
      nelsonK: { ...NELSON_K_DEFAULTS },
      stageCol: "",
      storage: [],
    },
  },
  "xbar-r-chart": {
    buttons: [
      { key: "chart_options", label: "Xbar-R Options...", tabs: ["options", "estimate", "transform", "tests", "stages", "storage"] },
      { key: "data_options", label: "Data Options..." },
    ],
    storageOptions: SPC_VAR_STORAGE,
    defaultSubValues: {
      historicalMean: "",
      historicalSigma: "",
      estimateMethod: "rbar",
      useUnbiasing: true,
      omitPoints: "",
      transform: "none",
      boxcoxMode: "optimal",
      boxcoxLambda: "",
      enabledTests: [...NELSON_RULES_DEFAULT],
      nelsonK: { ...NELSON_K_DEFAULTS },
      stageCol: "",
      storage: [],
    },
  },
  "xbar-s-chart": {
    buttons: [{ key: "chart_options", label: "Xbar-S Options...", tabs: ["options", "estimate", "transform", "tests", "stages", "storage"] }],
    storageOptions: SPC_VAR_STORAGE,
    defaultSubValues: {
      historicalMean: "",
      historicalSigma: "",
      estimateMethod: "pooled",
      useUnbiasing: true,
      omitPoints: "",
      transform: "none",
      boxcoxMode: "optimal",
      boxcoxLambda: "",
      enabledTests: [...NELSON_RULES_DEFAULT],
      nelsonK: { ...NELSON_K_DEFAULTS },
      stageCol: "",
      storage: [],
    },
  },
  "p-chart": {
    buttons: [{ key: "chart_options", label: "P Chart Options...", tabs: ["options", "tests", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: {
      historicalParam: "",
      enabledTests: [1, 2, 3, 4],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "np-chart": {
    buttons: [{ key: "chart_options", label: "NP Chart Options...", tabs: ["options", "tests", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: {
      historicalParam: "",
      enabledTests: [1, 2, 3, 4],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "c-chart": {
    buttons: [{ key: "chart_options", label: "C Chart Options...", tabs: ["options", "tests", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: {
      historicalParam: "",
      enabledTests: [1, 2, 3, 4],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "u-chart": {
    buttons: [{ key: "chart_options", label: "U Chart Options...", tabs: ["options", "tests", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: {
      historicalParam: "",
      enabledTests: [1, 2, 3, 4],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "laney-attribute": {
    buttons: [{ key: "chart_options", label: "Laney Chart Options...", tabs: ["options", "tests", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: {
      laneyKind: "Laney-P",
      historicalParam: "",
      enabledTests: [1, 2, 3, 4],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "ewma-chart": {
    buttons: [{ key: "chart_options", label: "EWMA Options...", tabs: ["options", "estimate", "storage"] }],
    storageOptions: [
      { id: "ewma", label: "EWMA plotted values", colPrefix: "EWMA" },
      { id: "cenl", label: "Center line", colPrefix: "CENL" },
      { id: "ucl", label: "Upper control limits", colPrefix: "UCL" },
      { id: "lcl", label: "Lower control limits", colPrefix: "LCL" },
      { id: "tfail", label: "Out-of-control flags", colPrefix: "TFAIL" },
    ],
    defaultSubValues: {
      sigmaMultiplier: "3.0",
      historicalSigma: "",
      estimateMethod: "avg_mr",
      storage: [],
    },
  },
  "cusum-chart": {
    buttons: [{ key: "chart_options", label: "CUSUM Options...", tabs: ["options", "estimate", "storage"] }],
    storageOptions: [
      { id: "c_plus", label: "Upper CUSUM (C+)", colPrefix: "CUSUP" },
      { id: "c_minus", label: "Lower CUSUM (-C-)", colPrefix: "CUSLO" },
      { id: "tfail", label: "Out-of-control flags", colPrefix: "TFAIL" },
    ],
    defaultSubValues: {
      historicalSigma: "",
      estimateMethod: "avg_mr",
      twoSided: true,
      storage: [],
    },
  },
  "rare-event-chart": {
    buttons: [{ key: "chart_options", label: "G/T Chart Options...", tabs: ["options", "storage"] }],
    storageOptions: SPC_ATTR_STORAGE,
    defaultSubValues: { rareKind: "G", storage: [] },
  },
  "hotelling-t2": {
    buttons: [{ key: "chart_options", label: "Hotelling T² Options...", tabs: ["options", "storage"] }],
    storageOptions: [
      { id: "t2val", label: "T² values", colPrefix: "T2VAL" },
      { id: "ucl", label: "Upper control limit", colPrefix: "UCL" },
      { id: "tfail", label: "Out-of-control flags", colPrefix: "TFAIL" },
    ],
    defaultSubValues: { t2Alpha: "0.0027", storage: [] },
  },

  /* ==================== QUALITY TOOLS & CAPABILITY & MSA ==================== */
  "capability-normal": {
    buttons: [
      { key: "transform", label: "Transform..." },
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: CAPABILITY_STORAGE,
    defaultSubValues: {
      transform: "none",
      boxcoxMode: "optimal",
      boxcoxLambda: "",
      estimateMethod: "default",
      useUnbiasing: true,
      unbiasOverall: false,
      confidence: "95",
      ciType: "two-sided",
      benchmarkDisplay: "ppm",
      historicalMean: "",
      historicalStdev: "",
      storage: [],
    },
  },
  "capability-sixpack": {
    buttons: [
      { key: "transform", label: "Transform..." },
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "tests", label: "Tests..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: CAPABILITY_STORAGE,
    defaultSubValues: {
      transform: "none",
      boxcoxMode: "optimal",
      boxcoxLambda: "",
      estimateMethod: "default",
      useUnbiasing: true,
      unbiasOverall: false,
      confidence: "95",
      ciType: "two-sided",
      benchmarkDisplay: "ppm",
      historicalMean: "",
      historicalStdev: "",
      enabledTests: [...NELSON_RULES_DEFAULT],
      nelsonK: { ...NELSON_K_DEFAULTS },
      storage: [],
    },
  },
  "capability-nonnormal": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "pp", label: "Pp", colPrefix: "PP" },
      { id: "ppk", label: "Ppk", colPrefix: "PPK" },
      { id: "ppm_total", label: "Expected Overall PPM", colPrefix: "PPM" },
      { id: "transformed", label: "Transformed data (Box-Cox)", colPrefix: "TRANS" },
    ],
    defaultSubValues: {
      boxcoxLambda: "",
      benchmarkDisplay: "ppm",
      confidence: "95",
      storage: [],
    },
  },
  "identify-dist": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "boxcox_lambda", label: "Optimal Box-Cox Lambda", colPrefix: "LAMB" }],
    defaultSubValues: { showPlots: true, storage: [] },
  },
  "run-chart": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "run_vals", label: "Subgroup Medians / Means", colPrefix: "RUNV" }],
    defaultSubValues: { subgroupSize: "1", storage: [] },
  },
  "pareto-chart": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { combineAfterPct: "95", paretoCombineMode: "percent", paretoByLayout: "combined_same_order" },
  },
  "tolerance-interval": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { popPercent: "95", confidence: "95", tolSide: "two-sided", showPlots: true },
  },
  "acceptance-sampling": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { aqlPct: "1.0", rqlPct: "5.0", showPlots: true },
  },
  "gage-rr": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "study_var", label: "Total Gage R&R %StudyVar", colPrefix: "PGRR" },
      { id: "ndc", label: "Number of Distinct Categories", colPrefix: "NDC" },
    ],
    defaultSubValues: { studyVarMult: "6.0", alphaRemove: "0.05", showPlots: true, storage: [] },
  },
  "gage-rr-nested": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "study_var", label: "Total Gage R&R %StudyVar", colPrefix: "PGRR" },
    ],
    defaultSubValues: { studyVarMult: "6.0", storage: [] },
  },
  "type1-gage": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "cg", label: "Cg index", colPrefix: "CG" },
      { id: "cgk", label: "Cgk index", colPrefix: "CGK" },
    ],
    defaultSubValues: { kPercent: "20", studyVarMult: "6.0", storage: [] },
  },
  "gage-linearity-bias": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "bias_values", label: "Average Bias by Reference", colPrefix: "BIAS" }],
    defaultSubValues: { confidence: "95", storage: [] },
  },
  "attribute-agreement": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },

  /* ==================== TABLES & NONPARAMETRICS & EQUIVALENCE ==================== */
  tally: {
    buttons: [
      { key: "options", label: "Display..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "vals", label: "Distinct Values", colPrefix: "VALS" },
      { id: "counts", label: "Counts", colPrefix: "CNTS" },
      { id: "percents", label: "Percents", colPrefix: "PCTS" },
    ],
    defaultSubValues: {
      tallyCounts: true,
      tallyPercents: true,
      tallyCumCounts: true,
      tallyCumPercents: true,
      storage: [],
    },
  },
  "chi-square": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "chi2_stats", label: "Pearson Chi-Square & P-Value", colPrefix: "CHI2" }],
    defaultSubValues: { showExpected: true, storage: [] },
  },
  "chi-square-gof": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "expected", label: "Expected counts", colPrefix: "EXPE" },
      { id: "contrib", label: "Contribution to Chi-Sq", colPrefix: "CONT" },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true, storage: [] },
  },
  "sign-test": HYPOTHESIS_OPTIONS_GRAPHS,
  wilcoxon: HYPOTHESIS_OPTIONS_GRAPHS,
  "mann-whitney": HYPOTHESIS_OPTIONS_GRAPHS,
  "kruskal-wallis": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95", alpha: "0.05" },
  },
  "moods-median": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true },
  },
  friedman: {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { alpha: "0.05" },
  },
  "runs-test": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { alpha: "0.05", cutoff: "" },
  },
  "equiv-1sample": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true },
  },
  "equiv-2sample": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", equivEqualVar: false, showPlots: true },
  },
  "equiv-paired": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true },
  },
  "equiv-crossover-2x2": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true },
  },

  /* ==================== RELIABILITY / SURVIVAL ==================== */
  "rel-weibull": {
    buttons: [
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "surv_times", label: "Failure times (KM)", colPrefix: "STIM" },
      { id: "survival", label: "Survival probabilities", colPrefix: "SURV" },
    ],
    defaultSubValues: { confidence: "95", showPlots: true, storage: [] },
  },
  "rel-cox": {
    buttons: [
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "hazard_ratios", label: "Hazard Ratios", colPrefix: "HAZR" }],
    defaultSubValues: { coxTies: "breslow", confidence: "95", showPlots: true, storage: [] },
  },
  "rel-probit": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "event_prob", label: "Predicted probabilities", colPrefix: "EPRO" }],
    defaultSubValues: { confidence: "95", showPlots: true, storage: [] },
  },
  "rel-life-regression": {
    buttons: [
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "fits", label: "Fitted Median Life", colPrefix: "FITS" }],
    defaultSubValues: { lifeDist: "weibull", confidence: "95", showPlots: true, storage: [] },
  },
  "rel-alt": {
    buttons: [
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "fits", label: "Fitted Life at Stress", colPrefix: "FITS" }],
    defaultSubValues: { altRel: "arrhenius", lifeDist: "weibull", confidence: "95", showPlots: true, storage: [] },
  },
  "rel-warranty": {
    buttons: [
      { key: "estimate", label: "Estimate..." },
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "pred_fails", label: "Expected Failures per Period", colPrefix: "PFAIL" },
      { id: "cum_fails", label: "Cumulative Failures", colPrefix: "CFAIL" },
    ],
    defaultSubValues: { lifeDist: "weibull", confidence: "95", showPlots: true, storage: [] },
  },

  /* ==================== MULTIVARIATE ==================== */
  "mv-pca": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "scores", label: "Principal Component Scores (PC1, PC2...)", colPrefix: "SCOR" },
      { id: "eigenvalues", label: "Eigenvalues", colPrefix: "EIGV" },
    ],
    defaultSubValues: { standardize: "yes", showPlots: true, storage: [] },
  },
  "mv-factor": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "scores", label: "Factor Scores", colPrefix: "FSCOR" },
      { id: "communalities", label: "Communalities", colPrefix: "COMM" },
    ],
    defaultSubValues: { faMethod: "pc", faRot: "varimax", nFactors: "", showPlots: true, storage: [] },
  },
  "mv-kmeans": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "clusters", label: "Cluster membership", colPrefix: "CLUS" }],
    defaultSubValues: { nClusters: "3", standardize: "yes", showPlots: true, storage: [] },
  },
  "mv-var-cluster": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "var_clusters", label: "Variable Cluster ID", colPrefix: "VCLUS" }],
    defaultSubValues: { vcDist: "abs_corr", vcLink: "average", nClusters: "2", showPlots: true, storage: [] },
  },
  "mv-discriminant": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "pred_group", label: "Predicted groups", colPrefix: "PGRP" }],
    defaultSubValues: { daMethod: "linear", showPlots: true, storage: [] },
  },
  "mv-correspondence": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "row_coords", label: "Row Coordinates (Dim 1)", colPrefix: "RCOO" },
      { id: "col_coords", label: "Column Coordinates (Dim 1)", colPrefix: "CCOO" },
    ],
    defaultSubValues: { showPlots: true, storage: [] },
  },

  /* ==================== TIME SERIES ==================== */
  "ts-trend": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
    ],
    defaultSubValues: { trendModel: "linear", horizon: "0", showPlots: true, storage: [] },
  },
  "ts-moving-avg": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Moving averages (Fits)", colPrefix: "MAVG" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
    ],
    defaultSubValues: { maWindow: "3", maCentered: "no", horizon: "0", showPlots: true, storage: [] },
  },
  "ts-single-exp": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Smoothed Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
    ],
    defaultSubValues: { tsWeight: "", horizon: "0", showPlots: true, storage: [] },
  },
  "ts-double-exp": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Smoothed Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
    ],
    defaultSubValues: { tsWeight: "", tsTrendWeight: "", horizon: "0", showPlots: true, storage: [] },
  },
  "ts-winters": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Smoothed Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
    ],
    defaultSubValues: { wintersType: "add", horizon: "0", showPlots: true, storage: [] },
  },
  "ts-decomposition": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "trend", label: "Trend component", colPrefix: "TREN" },
      { id: "seasonal", label: "Seasonal indices", colPrefix: "SEAS" },
      { id: "sadj", label: "Seasonally adjusted", colPrefix: "SADJ" },
      { id: "residuals", label: "Irregular / Residuals", colPrefix: "RESI" },
    ],
    defaultSubValues: { decompModel: "additive", showPlots: true, storage: [] },
  },
  "ts-acf-pacf": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "acf", label: "ACF values", colPrefix: "ACF" },
      { id: "pacf", label: "PACF values", colPrefix: "PACF" },
    ],
    defaultSubValues: { maxLag: "", storage: [] },
  },
  "ts-ccf": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [{ id: "ccf", label: "Cross-correlations", colPrefix: "CCF" }],
    defaultSubValues: { maxLag: "", storage: [] },
  },
  "ts-adf": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { adfReg: "c", alpha: "0.05" },
  },
  "ts-arima": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
      { key: "storage", label: "Storage..." },
    ],
    storageOptions: [
      { id: "fits", label: "Fits", colPrefix: "FITS" },
      { id: "residuals", label: "Residuals", colPrefix: "RESI" },
      { id: "forecasts", label: "Forecasts", colPrefix: "FORC" },
      { id: "fclo", label: "Lower 95% Forecast Limits", colPrefix: "FCLO" },
      { id: "fchi", label: "Upper 95% Forecast Limits", colPrefix: "FCHI" },
    ],
    defaultSubValues: { arimaConst: "yes", confidence: "95", horizon: "0", showPlots: true, storage: [] },
  },

  /* ==================== POWER & SAMPLE SIZE ==================== */
  "power-estimation": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  "power-calculate": {
    buttons: [
      { key: "options", label: "Options..." },
      { key: "graphs", label: "Graphs..." },
    ],
    defaultSubValues: { alpha: "0.05", showPlots: true },
  },

  /* ==================== DIRECT GRAPH TOOLS (fallback if opened here) ==================== */
  histogram: {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  boxplot: {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  "graph-builder": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  "calc-output": {
    buttons: [{ key: "options", label: "Options..." }],
    defaultSubValues: { confidence: "95" },
  },
  covariance: { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "best-subsets": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  anom: { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: { alpha: "0.05" } },
  "item-analysis": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "cross-tab": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "best-arima": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: { horizon: "6" } },
  "pairwise-averages": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "pairwise-differences": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "pairwise-slopes": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "spc-diagnostic": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "johnson-transform": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "capability-bw": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "emp-crossed": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "variables-sampling": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "crow-amsaa": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "ml-cart": { buttons: [{ key: "options", label: "Options..." }, { key: "results", label: "Results..." }], defaultSubValues: {} },
  "ml-random-forest": { buttons: [{ key: "options", label: "Options..." }, { key: "results", label: "Results..." }], defaultSubValues: {} },
  "ml-gradient-boosting": { buttons: [{ key: "options", label: "Options..." }, { key: "results", label: "Results..." }], defaultSubValues: {} },
  "ml-automl": { buttons: [{ key: "options", label: "Options..." }, { key: "results", label: "Results..." }], defaultSubValues: {} },
  "mv-cluster-obs": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "mv-mca": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "ts-differences": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "ts-lag": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "ts-box-cox": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
  "tables-descriptive": { buttons: [{ key: "options", label: "Options..." }], defaultSubValues: {} },
};

export function getToolSubDialogDef(toolId: AnalysisToolId): ToolSubDialogDef {
  return (
    TOOL_SUBDIALOG_MAP[toolId] ?? {
      buttons: [{ key: "options", label: "Options..." }],
      defaultSubValues: { confidence: "95" },
    }
  );
}

export function cloneDefaults(toolId: AnalysisToolId): Record<string, any> {
  const def = getToolSubDialogDef(toolId);
  return JSON.parse(JSON.stringify(def.defaultSubValues));
}

function arrEq(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  const sa = [...a].map(String).sort();
  const sb = [...b].map(String).sort();
  return sa.every((v, i) => v === sb[i]);
}

function objEq(a: any, b: any): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return arrEq(a, b);
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of ks) {
      if (!objEq(a[k], b[k])) return false;
    }
    return true;
  }
  return String(a ?? "") === String(b ?? "");
}

const KEYS_BY_SUBDIALOG: Record<SubDialogKey, string[]> = {
  statistics: ["descStats"],
  transform: ["transform", "boxcoxMode", "boxcoxLambda"],
  estimate: ["estimateMethod", "useUnbiasing", "unbiasOverall", "omitPoints", "mrLength", "coxTies", "lifeDist", "altRel"],
  terms: ["includeInteractions", "includeSquares", "enforceHierarchy", "glmInter", "doeInteractions", "doeSquares", "doe3Way", "mixModel"],
  stepwise: ["stepwiseMethod", "alphaEnter", "alphaRemove", "stepwiseCriterion"],
  comparisons: ["comparisons", "controlLevel"],
  tests: ["enabledTests", "nelsonK"],
  stages: ["stageCol"],
  storage: ["storage"],
  results: ["resultsDetail", "showEquation", "showCoefficients", "showModelSummary", "showAnovaTable", "showDiagnostics"],
  data_options: ["dataRowMode", "dataRowRange"],
  graphs: [
    "graphHistogram",
    "graphHistNormal",
    "graphIndividual",
    "graphBoxplot",
    "graphSummary",
    "graphMatrix",
    "graphInterval",
    "graphBar",
    "showConfidenceBands",
    "residualType",
    "residualPlotMode",
    "showResidualPlots",
    "showPlots",
    "showPareto",
    "showMainEffects",
  ],
  options: [
    "confidence",
    "alternative",
    "ciType",
    "hypDiff",
    "assumeEqualVar",
    "propMethod",
    "usePooledProp",
    "rateMethod",
    "assumeNormal",
    "corrMethod",
    "showPValues",
    "normalityTest",
    "alpha",
    "weightsCol",
    "fitIntercept",
    "boxcoxMode",
    "boxcoxLambda",
    "degree",
    "showCI",
    "showPI",
    "errVarRatio",
    "standardize",
    "plsComponents",
    "ordLink",
    "refLevel",
    "historicalMean",
    "historicalSigma",
    "historicalStdev",
    "historicalParam",
    "sigmaMultiplier",
    "twoSided",
    "t2Alpha",
    "laneyKind",
    "rareKind",
    "benchmarkDisplay",
    "combineAfterPct",
    "popPercent",
    "tolSide",
    "aqlPct",
    "rqlPct",
    "studyVarMult",
    "alphaRemove",
    "kPercent",
    "tallyCounts",
    "tallyPercents",
    "tallyCumCounts",
    "tallyCumPercents",
    "showExpected",
    "cutoff",
    "faMethod",
    "faRot",
    "nFactors",
    "nClusters",
    "vcDist",
    "vcLink",
    "daMethod",
    "trendModel",
    "horizon",
    "maWindow",
    "maCentered",
    "tsWeight",
    "tsTrendWeight",
    "wintersType",
    "decompModel",
    "maxLag",
    "adfReg",
    "arimaConst",
    "doeOptGoal",
    "doeOptTarget",
    "taguchiGoal",
    "mixGoal",
    "mixTarget",
    "subgroupSize",
  ],
  chart_options: [],
};

export function isSubDialogCustomized(
  toolId: AnalysisToolId,
  btn: SubDialogButtonDef,
  current: Record<string, any>
): boolean {
  const def = cloneDefaults(toolId);
  if (btn.key === "chart_options" && btn.tabs) {
    return btn.tabs.some((tab) =>
      isSubDialogCustomized(toolId, { key: tab, label: "" }, current)
    );
  }
  const keys = KEYS_BY_SUBDIALOG[btn.key] ?? [];
  return keys.some((k) => {
    if (!(k in def) && !(k in current)) return false;
    return !objEq(current[k], def[k]);
  });
}

export function resetSubDialogSection(
  toolId: AnalysisToolId,
  btn: SubDialogButtonDef,
  current: Record<string, any>
): Record<string, any> {
  const def = cloneDefaults(toolId);
  const next = { ...current };
  const keysToReset =
    btn.key === "chart_options" && btn.tabs
      ? btn.tabs.flatMap((t) => KEYS_BY_SUBDIALOG[t] ?? [])
      : KEYS_BY_SUBDIALOG[btn.key] ?? [];
  for (const k of keysToReset) {
    if (k in def) next[k] = def[k];
    else delete next[k];
  }
  return next;
}
