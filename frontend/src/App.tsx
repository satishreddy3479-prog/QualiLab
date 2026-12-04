import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  Pin,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Unlock,
} from "lucide-react";
import { useValidationStatus } from "./utils/chartVerification";
import { getStat, postStat } from "./utils/api";
import { CommandPalette, PaletteAction } from "./components/CommandPalette";
import { GRAPH_MENU_GROUPS, GraphBuilderType, getVariationsForChart } from "./utils/graphMenu";
import { SAMPLE_DATASETS } from "./utils/sampleDatasets";
import { OutputCard } from "./components/OutputCard";
import { WorksheetGrid } from "./components/WorksheetGrid";
import { FlyoutAnchorRect, ViewportFlyout } from "./components/ViewportFlyout";
import { GraphVariationPickerModal } from "./components/GraphVariationPickerModal";
import { MtbCommandPane, MtbHistoryEntry } from "./components/MtbCommandPane";

const AnalysisDialog = lazy(() =>
  import("./components/AnalysisDialog").then((m) => ({ default: m.AnalysisDialog }))
);
const ExportDialog = lazy(() =>
  import("./components/ExportDialog").then((m) => ({ default: m.ExportDialog }))
);
const GraphBuilderDialog = lazy(() =>
  import("./components/GraphBuilderDialog").then((m) => ({ default: m.GraphBuilderDialog }))
);
const ImportPreviewDialog = lazy(() =>
  import("./components/ImportPreviewDialog").then((m) => ({ default: m.ImportPreviewDialog }))
);
const WorksheetToolDialog = lazy(() =>
  import("./components/WorksheetToolDialog").then((m) => ({ default: m.WorksheetToolDialog }))
);
const CalcToolDialog = lazy(() =>
  import("./components/CalcToolDialog").then((m) => ({ default: m.CalcToolDialog }))
);
const WorkspaceApp = lazy(() => import("./workspace/WorkspaceApp"));
import { AppWorkspaceMode, WorkspaceCatalogResponse, WorkspaceProjectState } from "./workspace/types";
import { createBlankWorkspaceProject, createEmptyWorkspaceProject } from "./workspace/templates/diagramStarters";
import { fetchWorkspaceCatalog } from "./workspace/workspaceApi";
import type { WorkspaceMenuCommand } from "./workspace/WorkspaceApp";
import {
  ActiveWorkspaceToolContext,
  getWorkspaceMenuKeys,
  WorkspaceMenuDropdown,
  WorkspaceMenuKey,
} from "./workspace/WorkspaceMenuItems";
import {
  AnalysisToolId,
  CalcToolId,
  OutputItem,
  StudyLockMetadata,
  Worksheet,
  WorksheetColumn,
  WorksheetToolId,
} from "./types/minitab";
import {
  CALC_DISTRIBUTIONS,
  MATRIX_MENU_ITEMS,
  PATTERNED_MENU_ITEMS,
  PROB_DISTRIBUTIONS,
  RESAMPLING_MENU_ITEMS,
  isReadOnlyCalcTool,
} from "./utils/calcMenu";
import { ImportedColSpec } from "./utils/api";
import type { ChartVariation } from "./utils/chartStatsHelper";
import { buildRawAuditSnapshot, downloadBackendFile, downloadBlob } from "./utils/exportReport";
import { StoredColumnEntry, applyStoredColumnsToWorksheet } from "./utils/worksheetStorage";
import { CategoryMiniIcon, ToolMiniIcon } from "./components/MenuIcons";
import {
  makeBridgeMsgId,
  openToolInSeparateWindow,
  postBridgeMessage,
  saveBridgeSnapshot,
  subscribeBridgeMessages,
  WorkspaceBridgeSnapshot,
} from "./utils/windowBridge";

type ThemeMode = "light" | "dark" | "system";
type AccentPreset = "indigo" | "emerald" | "cyan" | "coral";

const ACCENT_PRESETS: { id: AccentPreset; label: string; lightHex: string; darkHex: string }[] = [
  { id: "indigo", label: "Royal Indigo", lightHex: "#4F46E5", darkHex: "#818CF8" },
  { id: "emerald", label: "Emerald Lab", lightHex: "#059669", darkHex: "#34D399" },
  { id: "cyan", label: "Ocean Cyan", lightHex: "#0284C7", darkHex: "#38BDF8" },
  { id: "coral", label: "Sunset Coral", lightHex: "#E11D48", darkHex: "#FB7185" },
];

function rectOf(el: HTMLElement): FlyoutAnchorRect {
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
}

function createEmptyWorksheet(index: number): Worksheet {
  const columns: WorksheetColumn[] = Array.from({ length: 12 }).map((_, i) => ({
    id: `C${i + 1}`,
    name: "",
    type: "numeric",
    values: Array(25).fill(""),
  }));
  return {
    id: `ws-${Date.now()}-${index}`,
    name: `Worksheet ${index}`,
    columns,
  };
}

type StatMenuItem =
  | { label: string; kind: "tool"; id: AnalysisToolId }
  | { label: string; kind: "ws"; id: WorksheetToolId }
  | { kind: "divider" };

const STAT_CATEGORIES: { name: string; items: StatMenuItem[] }[] = [
  {
    name: "Basic Statistics",
    items: [
      { label: "Display Descriptive Statistics...", kind: "tool", id: "descriptive" },
      { label: "Graphical Summary...", kind: "tool", id: "graphical-summary" },
      { kind: "divider" },
      { label: "1-Sample Z...", kind: "tool", id: "one-sample-z" },
      { label: "1-Sample t...", kind: "tool", id: "one-sample-t" },
      { label: "2-Sample t...", kind: "tool", id: "two-sample-t" },
      { label: "Paired t...", kind: "tool", id: "paired-t" },
      { label: "1-Proportion...", kind: "tool", id: "one-proportion" },
      { label: "2-Proportions...", kind: "tool", id: "two-proportion" },
      { label: "1-Sample Poisson Rate...", kind: "tool", id: "poisson-rate-1sample" },
      { label: "2-Sample Poisson Rate...", kind: "tool", id: "poisson-rate-2sample" },
      { label: "1 Variance...", kind: "tool", id: "variance-1sample" },
      { label: "2 Variances...", kind: "tool", id: "variance-2sample" },
      { kind: "divider" },
      { label: "Correlation...", kind: "tool", id: "correlation" },
      { label: "Covariance...", kind: "tool", id: "covariance" },
      { label: "Normality Test (Probability Plot)...", kind: "tool", id: "probability-plot" },
      { label: "Outlier Test (Grubbs')...", kind: "tool", id: "grubbs-outlier" },
      { label: "Goodness-of-Fit Test for Poisson...", kind: "tool", id: "poisson-gof" },
    ],
  },
  {
    name: "Regression",
    items: [
      { label: "Fitted Line Plot...", kind: "tool", id: "fitted-line" },
      { label: "Regression (Fit OLS Model / VIF)...", kind: "tool", id: "regression" },
      { label: "Best Subsets Regression...", kind: "tool", id: "best-subsets" },
      { label: "Orthogonal Regression (Deming / TLS)...", kind: "tool", id: "orthogonal-regression" },
      { label: "Partial Least Squares (PLS)...", kind: "tool", id: "pls-regression" },
      { kind: "divider" },
      { label: "Binary Logistic Regression...", kind: "tool", id: "binary-logistic" },
      { label: "Ordinal Logistic Regression...", kind: "tool", id: "ordinal-logistic" },
      { label: "Nominal Logistic Regression...", kind: "tool", id: "nominal-logistic" },
      { label: "Poisson Regression...", kind: "tool", id: "poisson-regression" },
    ],
  },
  {
    name: "ANOVA",
    items: [
      { label: "One-Way ANOVA (Tukey)...", kind: "tool", id: "one-way-anova" },
      { label: "Analysis of Means (ANOM)...", kind: "tool", id: "anom" },
      { label: "Two-Way ANOVA (Balanced)...", kind: "tool", id: "two-way-anova" },
      { label: "General Linear Model (GLM Type III)...", kind: "tool", id: "glm" },
      { label: "Fully Nested ANOVA...", kind: "tool", id: "nested-anova" },
      { label: "General MANOVA (Wilks / Pillai)...", kind: "tool", id: "manova" },
      { label: "Test for Equal Variances...", kind: "tool", id: "equal-variances" },
    ],
  },
  {
    name: "DOE",
    items: [
      { label: "Create 2-Level Factorial / Fractional Design...", kind: "ws", id: "doe-create-factorial" },
      { label: "Create Response Surface Design (CCD/BB)...", kind: "ws", id: "doe-create-rsm" },
      { label: "Analyze Factorial / RSM & Optimizer...", kind: "tool", id: "doe-analyze" },
      { kind: "divider" },
      { label: "Create Taguchi Orthogonal Array...", kind: "ws", id: "doe-create-taguchi" },
      { label: "Analyze Taguchi Design (S/N Ratio)...", kind: "tool", id: "taguchi-analyze" },
      { kind: "divider" },
      { label: "Create Mixture Design (Simplex)...", kind: "ws", id: "doe-create-mixture" },
      { label: "Analyze Mixture Design (Scheffé)...", kind: "tool", id: "doe-analyze-mixture" },
      { label: "Create Constrained D-Optimal Design...", kind: "ws", id: "doe-create-optimal" },
    ],
  },
  {
    name: "Control Charts",
    items: [
      { label: "Xbar-R Chart...", kind: "tool", id: "xbar-r-chart" },
      { label: "Xbar-S Chart...", kind: "tool", id: "xbar-s-chart" },
      { label: "I-MR Chart...", kind: "tool", id: "imr-chart" },
      { kind: "divider" },
      { label: "P Chart...", kind: "tool", id: "p-chart" },
      { label: "NP Chart...", kind: "tool", id: "np-chart" },
      { label: "C Chart...", kind: "tool", id: "c-chart" },
      { label: "U Chart...", kind: "tool", id: "u-chart" },
      { label: "Laney P' / U' Chart...", kind: "tool", id: "laney-attribute" },
      { label: "P / U Chart Diagnostic...", kind: "tool", id: "spc-diagnostic" },
      { kind: "divider" },
      { label: "EWMA Chart...", kind: "tool", id: "ewma-chart" },
      { label: "CUSUM Chart...", kind: "tool", id: "cusum-chart" },
      { label: "Rare Event Chart (G / T)...", kind: "tool", id: "rare-event-chart" },
      { kind: "divider" },
      { label: "Hotelling T² Multivariate Chart...", kind: "tool", id: "hotelling-t2" },
    ],
  },
  {
    name: "Quality Tools",
    items: [
      { label: "Run Chart...", kind: "tool", id: "run-chart" },
      { label: "Pareto Chart...", kind: "tool", id: "pareto-chart" },
      { label: "Individual Distribution Identification...", kind: "tool", id: "identify-dist" },
      { label: "Johnson Transformation...", kind: "tool", id: "johnson-transform" },
      { kind: "divider" },
      { label: "Capability Analysis (Normal)...", kind: "tool", id: "capability-normal" },
      { label: "Capability Analysis (Between/Within)...", kind: "tool", id: "capability-bw" },
      { label: "Capability Analysis (Nonnormal)...", kind: "tool", id: "capability-nonnormal" },
      { label: "Capability Sixpack (Normal)...", kind: "tool", id: "capability-sixpack" },
      { label: "Tolerance Intervals (Normal/Nonnormal)...", kind: "tool", id: "tolerance-interval" },
      { kind: "divider" },
      { label: "Type 1 Gage Study...", kind: "tool", id: "type1-gage" },
      { label: "Gage Linearity and Bias Study...", kind: "tool", id: "gage-linearity-bias" },
      { label: "Gage R&R Study (Crossed ANOVA)...", kind: "tool", id: "gage-rr" },
      { label: "Evaluate Measurement Process (EMP)...", kind: "tool", id: "emp-crossed" },
      { label: "Gage R&R Study (Nested ANOVA)...", kind: "tool", id: "gage-rr-nested" },
      { label: "Attribute Agreement Analysis...", kind: "tool", id: "attribute-agreement" },
      { label: "Acceptance Sampling by Attributes...", kind: "tool", id: "acceptance-sampling" },
      { label: "Acceptance Sampling by Variables...", kind: "tool", id: "variables-sampling" },
    ],
  },
  {
    name: "Reliability/Survival",
    items: [
      { label: "Distribution Analysis (Weibull Right-Censored)...", kind: "tool", id: "rel-weibull" },
      { label: "Warranty Analysis...", kind: "tool", id: "rel-warranty" },
      { kind: "divider" },
      { label: "Accelerated Life Testing...", kind: "tool", id: "rel-alt" },
      { label: "Regression with Life Data...", kind: "tool", id: "rel-life-regression" },
      { label: "Cox Regression...", kind: "tool", id: "rel-cox" },
      { label: "Probit Analysis...", kind: "tool", id: "rel-probit" },
      { label: "Repairable System Growth (Crow-AMSAA)...", kind: "tool", id: "crow-amsaa" },
    ],
  },
  {
    name: "Multivariate",
    items: [
      { label: "Principal Components...", kind: "tool", id: "mv-pca" },
      { label: "Factor Analysis (PC / ML)...", kind: "tool", id: "mv-factor" },
      { label: "Item Analysis (Cronbach's Alpha)...", kind: "tool", id: "item-analysis" },
      { label: "Cluster Observations...", kind: "tool", id: "mv-cluster-obs" },
      { label: "Cluster Variables (Hierarchical)...", kind: "tool", id: "mv-var-cluster" },
      { label: "Cluster K-Means...", kind: "tool", id: "mv-kmeans" },
      { label: "Discriminant Analysis (LDA / QDA)...", kind: "tool", id: "mv-discriminant" },
      { label: "Simple Correspondence Analysis...", kind: "tool", id: "mv-correspondence" },
      { label: "Multiple Correspondence Analysis...", kind: "tool", id: "mv-mca" },
    ],
  },
  {
    name: "Time Series",
    items: [
      { label: "Trend Analysis...", kind: "tool", id: "ts-trend" },
      { label: "Decomposition...", kind: "tool", id: "ts-decomposition" },
      { label: "Moving Average...", kind: "tool", id: "ts-moving-avg" },
      { label: "Single Exp Smoothing...", kind: "tool", id: "ts-single-exp" },
      { label: "Double Exp Smoothing...", kind: "tool", id: "ts-double-exp" },
      { label: "Winters' Method...", kind: "tool", id: "ts-winters" },
      { kind: "divider" },
      { label: "Differences...", kind: "tool", id: "ts-differences" },
      { label: "Lag...", kind: "tool", id: "ts-lag" },
      { label: "Box-Cox Transformation...", kind: "tool", id: "ts-box-cox" },
      { label: "Autocorrelation & Partial Autocorrelation...", kind: "tool", id: "ts-acf-pacf" },
      { label: "Cross Correlation (CCF)...", kind: "tool", id: "ts-ccf" },
      { label: "Augmented Dickey-Fuller Test...", kind: "tool", id: "ts-adf" },
      { label: "Forecast with Best ARIMA Model...", kind: "tool", id: "best-arima" },
      { label: "ARIMA / SARIMA...", kind: "tool", id: "ts-arima" },
    ],
  },
  {
    name: "Tables",
    items: [
      { label: "Tally Individual Variables...", kind: "tool", id: "tally" },
      { label: "Chi-Square Test for Association...", kind: "tool", id: "chi-square" },
      { label: "Cross Tabulation and Chi-Square...", kind: "tool", id: "cross-tab" },
      { label: "Chi-Square Goodness-of-Fit (One Variable)...", kind: "tool", id: "chi-square-gof" },
      { label: "Descriptive Statistics (Tables)...", kind: "tool", id: "tables-descriptive" },
    ],
  },
  {
    name: "Nonparametrics",
    items: [
      { label: "1-Sample Sign...", kind: "tool", id: "sign-test" },
      { label: "1-Sample Wilcoxon...", kind: "tool", id: "wilcoxon" },
      { label: "Mann-Whitney...", kind: "tool", id: "mann-whitney" },
      { label: "Kruskal-Wallis...", kind: "tool", id: "kruskal-wallis" },
      { label: "Mood's Median Test...", kind: "tool", id: "moods-median" },
      { label: "Friedman...", kind: "tool", id: "friedman" },
      { label: "Runs Test...", kind: "tool", id: "runs-test" },
      { kind: "divider" },
      { label: "Pairwise Averages (Walsh)...", kind: "tool", id: "pairwise-averages" },
      { label: "Pairwise Differences...", kind: "tool", id: "pairwise-differences" },
      { label: "Pairwise Slopes (Theil-Sen)...", kind: "tool", id: "pairwise-slopes" },
    ],
  },
  {
    name: "Equivalence Tests",
    items: [
      { label: "1-Sample...", kind: "tool", id: "equiv-1sample" },
      { label: "2-Sample...", kind: "tool", id: "equiv-2sample" },
      { label: "Paired...", kind: "tool", id: "equiv-paired" },
      { label: "2x2 Crossover Design...", kind: "tool", id: "equiv-crossover-2x2" },
    ],
  },
  {
    name: "Power and Sample Size",
    items: [
      { label: "Sample Size for Estimation...", kind: "tool", id: "power-estimation" },
      { label: "Power & Sample Size (Z, t, Prop, ANOVA)...", kind: "tool", id: "power-calculate" },
    ],
  },
  {
    name: "Predictive Analytics (Deterministic ML)",
    items: [
      { label: "CART® Decision Tree (Reg / Class)...", kind: "tool", id: "ml-cart" },
      { label: "Random Forests® (OOB & CV)...", kind: "tool", id: "ml-random-forest" },
      { label: "TreeNet® Gradient Boosting...", kind: "tool", id: "ml-gradient-boosting" },
      { label: "Automated Model Comparison (CV)...", kind: "tool", id: "ml-automl" },
    ],
  },
];

type MenuKey = "File" | "Data" | "Calc" | "Stat" | "Graph" | "View" | "Help" | null;

export const App: React.FC = () => {
  const [worksheets, setWorksheets] = useState<Worksheet[]>(() => [createEmptyWorksheet(1)]);
  const [activeWsId, setActiveWsId] = useState<string>("");
  const [outputs, setOutputs] = useState<OutputItem[]>([]);
  const [activeOutputId, setActiveOutputId] = useState<string | null>(null);
  const [appMode, setAppMode] = useState<AppWorkspaceMode>("stat");
  const [workspaceProject, setWorkspaceProject] = useState<WorkspaceProjectState>(() =>
    createBlankWorkspaceProject()
  );
  const activeWorkspaceItem = useMemo(
    () =>
      workspaceProject.items.find((i) => i.id === workspaceProject.activeItemId) ||
      workspaceProject.items[0] ||
      null,
    [workspaceProject.activeItemId, workspaceProject.items]
  );
  const activeWorkspaceTool: ActiveWorkspaceToolContext = useMemo(() => {
    if (!activeWorkspaceItem) return { kind: "blank" };
    if (activeWorkspaceItem.kind === "diagram") {
      return {
        kind: "diagram",
        diagramKind: activeWorkspaceItem.diagramKind,
        title: activeWorkspaceItem.title,
      };
    }
    if (activeWorkspaceItem.kind === "form") {
      return {
        kind: "form",
        templateId: activeWorkspaceItem.templateId,
        title: activeWorkspaceItem.title,
      };
    }
    return { kind: "monte_carlo", title: activeWorkspaceItem.title };
  }, [activeWorkspaceItem]);
  const activeWorkspaceMenuKeys = useMemo(
    () => getWorkspaceMenuKeys(activeWorkspaceTool),
    [activeWorkspaceTool]
  );
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [openWsMenu, setOpenWsMenu] = useState<WorkspaceMenuKey | null>(null);
  const [wsMenuCommand, setWsMenuCommand] = useState<WorkspaceMenuCommand | null>(null);
  const wsCmdSeqRef = useRef(0);
  const [wsCatalog, setWsCatalog] = useState<WorkspaceCatalogResponse | null>(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState<FlyoutAnchorRect | null>(null);

  const sendWorkspaceCmd = useCallback((type: WorkspaceMenuCommand["type"], payload?: string) => {
    wsCmdSeqRef.current += 1;
    setWsMenuCommand({ id: wsCmdSeqRef.current, type, payload });
  }, []);

  useEffect(() => {
    if (appMode === "workspace" && !wsCatalog) {
      void fetchWorkspaceCatalog().then(setWsCatalog).catch(() => {});
    }
  }, [appMode, wsCatalog]);
  const [calcSubmenu, setCalcSubmenu] = useState<{
    key: "patterned" | "random" | "resampling" | "prob" | "matrices";
    rect: FlyoutAnchorRect;
  } | null>(null);
  const [statSubmenu, setStatSubmenu] = useState<{
    name: string;
    rect: FlyoutAnchorRect;
  } | null>(null);
  const [calcSeed, setCalcSeed] = useState<number | null>(null);
  const calcSeedRef = useRef<number | null>(null);
  calcSeedRef.current = calcSeed;

  const syncRngStatus = useCallback(() => {
    getStat<{ base_seed: number | null }>("/api/calc/rng-status")
      .then((st) => {
        if (calcSeedRef.current !== null && st.base_seed === null) {
          setStatusMsg("Server RNG session stream reset after restart/sleep; RNG Base cleared.");
        }
        setCalcSeed(st.base_seed);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    syncRngStatus();
    window.addEventListener("focus", syncRngStatus);
    return () => window.removeEventListener("focus", syncRngStatus);
  }, [syncRngStatus]);
  const [activeTool, setActiveTool] = useState<AnalysisToolId | null>(null);
  const [activeWsTool, setActiveWsTool] = useState<WorksheetToolId | null>(null);
  const [showExportDialog, setShowExportDialog] = useState<boolean>(false);
  const [showGraphBuilder, setShowGraphBuilder] = useState<boolean>(false);
  const [graphInitialType, setGraphInitialType] = useState<GraphBuilderType | null>(null);
  const [graphInitialVariation, setGraphInitialVariation] = useState<ChartVariation | null>(null);
  const [graphFlyout, setGraphFlyout] = useState<{
    id: GraphBuilderType;
    rect: FlyoutAnchorRect;
  } | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [wsHistory, setWsHistory] = useState<
    Record<string, { past: Worksheet[]; future: Worksheet[] }>
  >({});
  const [showClosePrompt, setShowClosePrompt] = useState<boolean>(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [reportMeta, setReportMeta] = useState<{
    reportTitle: string;
    author: string;
    projectNotes: string;
  }>({
    reportTitle: "Quality & Statistical Process Analysis Report",
    author: "",
    projectNotes: "",
  });
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [showNavigator, setShowNavigator] = useState<boolean>(true);
  const [showCmdPane, setShowCmdPane] = useState<boolean>(false);
  const [mtbHistory, setMtbHistory] = useState<MtbHistoryEntry[]>([]);
  const [pendingGraphPicker, setPendingGraphPicker] = useState<GraphBuilderType | null>(null);
  const [navOutputSort, setNavOutputSort] = useState<"oldest" | "newest" | "name">("oldest");
  const [navCollapsed, setNavCollapsed] = useState<{
    datasets: boolean;
    analyses: boolean;
    basket: boolean;
  }>({ datasets: false, analyses: false, basket: false });
  const [navWidth, setNavWidth] = useState<number>(240);
  const [outputPct, setOutputPct] = useState<number>(56);
  const [popoutTools, setPopoutTools] = useState<boolean>(() => {
    const saved = localStorage.getItem("sixsigma-popout-tools") ?? localStorage.getItem("qualilab-popout-tools");
    if (saved !== null) return saved === "true";
    return Boolean(typeof window !== "undefined" && window.pywebview);
  });
  const [lastToolAction, setLastToolAction] = useState<{
    kind: "analysis" | "worksheet-tool" | "graph-builder";
    toolId?: AnalysisToolId;
    wsToolId?: WorksheetToolId;
    graphType?: GraphBuilderType | null;
  } | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved =
      localStorage.getItem("sixsigma-theme-mode") ??
      localStorage.getItem("sixsigma-theme") ??
      localStorage.getItem("qualilab-theme-mode") ??
      localStorage.getItem("qualilab-theme");
    return saved === "dark" || saved === "system" ? saved : "light";
  });
  const [accentPreset, setAccentPreset] = useState<AccentPreset>(() => {
    const saved = localStorage.getItem("sixsigma-accent") ?? localStorage.getItem("qualilab-accent");
    return saved === "emerald" || saved === "cyan" || saved === "coral" ? saved : "indigo";
  });
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches
  );
  const [showThemePicker, setShowThemePicker] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>(
    "Ready — Enter, paste, or import CSV/Excel data."
  );
  const [deletedWsUndo, setDeletedWsUndo] = useState<{ ws: Worksheet; idx: number } | null>(null);
  const [engineReady, setEngineReady] = useState<boolean>(true);
  const [showEngineCert, setShowEngineCert] = useState<boolean>(false);
  const [validationExporting, setValidationExporting] = useState<boolean>(false);
  const [studyLock, setStudyLock] = useState<StudyLockMetadata>({
    locked: false,
    analystName: "",
    partNumber: "",
    lockedAtUtc: "",
  });
  const [showStudyLockModal, setShowStudyLockModal] = useState<boolean>(false);
  const [lockAnalystDraft, setLockAnalystDraft] = useState<string>("");
  const [lockPartDraft, setLockPartDraft] = useState<string>("");
  const validationStatus = useValidationStatus();

  const guardStudyLock = (actionDesc = "modify this study"): boolean => {
    if (!studyLock.locked) return false;
    setStatusMsg(
      `Study is locked (Read-Only) for ${studyLock.partNumber || "sign-off"}. Unlock via File > Finalize / Lock Study to ${actionDesc}.`
    );
    return true;
  };

  const openStudyLockDialog = () => {
    setOpenMenu(null);
    setLockAnalystDraft(studyLock.analystName || reportMeta.author || "");
    setLockPartDraft(studyLock.partNumber || "");
    setShowStudyLockModal(true);
  };

  const handleExportValidationPackage = async (format: "pdf" | "json") => {
    setOpenMenu(null);
    setValidationExporting(true);
    setStatusMsg(`Generating IATF/QMS Validation Certificate (${format.toUpperCase()})...`);
    try {
      const res = await downloadBackendFile(
        "/api/export/validation-package",
        { format },
        `sixsigma-iatf-validation-certificate.${format}`
      );
      setStatusMsg(
        res.saved
          ? `Saved IATF/QMS Validation Package to ${res.path}`
          : "Validation Package export cancelled."
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to export Validation Package.");
    } finally {
      setValidationExporting(false);
    }
  };

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      try {
        const res = await fetch("/api/health");
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (data?.status === "ok") {
          setEngineReady(true);
        } else {
          setEngineReady(false);
          timer = setTimeout(poll, 220);
        }
      } catch {
        if (!active) return;
        setEngineReady(false);
        timer = setTimeout(poll, 250);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const theme: "light" | "dark" =
    themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-accent", accentPreset);
    localStorage.setItem("sixsigma-theme-mode", themeMode);
    localStorage.setItem("sixsigma-theme", theme);
    localStorage.setItem("sixsigma-accent", accentPreset);
    void window.pywebview?.api?.set_theme_dark?.(theme === "dark");
  }, [theme, themeMode, accentPreset]);

  useEffect(() => {
    localStorage.setItem("sixsigma-popout-tools", String(popoutTools));
  }, [popoutTools]);

  useEffect(() => {
    const onPyWebViewReady = () => {
      if (localStorage.getItem("sixsigma-popout-tools") === null && localStorage.getItem("qualilab-popout-tools") === null) {
        setPopoutTools(true);
      }
      void window.pywebview?.api?.set_theme_dark?.(theme === "dark");
    };
    window.addEventListener("pywebviewready", onPyWebViewReady);
    return () => window.removeEventListener("pywebviewready", onPyWebViewReady);
  }, [theme]);

  const rightStackRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const activeWs = worksheets.find((w) => w.id === activeWsId) ?? worksheets[0];

  const activeOutputs = useMemo(
    () =>
      outputs.filter(
        (o) =>
          o.worksheetId === activeWs.id ||
          (!o.worksheetId && o.worksheetName === activeWs.name)
      ),
    [outputs, activeWs.id, activeWs.name]
  );

  const bridgeSnapshot: WorkspaceBridgeSnapshot = useMemo(
    () => ({
      worksheets,
      activeWsId: activeWs.id,
      outputs,
      pinnedIds,
      reportMeta,
      studyLock,
      theme,
      accentPreset,
      calcSeed,
    }),
    [worksheets, activeWs.id, outputs, pinnedIds, reportMeta, studyLock, theme, accentPreset, calcSeed]
  );

  useEffect(() => {
    saveBridgeSnapshot(bridgeSnapshot);
    postBridgeMessage(
      { id: makeBridgeMsgId(), type: "SYNC_STATE", snapshot: bridgeSnapshot },
      "to-children"
    );
  }, [bridgeSnapshot]);

  useEffect(() => {
    if (!activeWsId && worksheets.length > 0) {
      setActiveWsId(worksheets[0].id);
    }
  }, [activeWsId, worksheets]);

  useEffect(() => {
    const close = () => {
      setOpenMenu(null);
      setOpenWsMenu(null);
      setMenuAnchorRect(null);
      setCalcSubmenu(null);
      setStatSubmenu(null);
      setGraphFlyout(null);
      setShowThemePicker(false);
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const reopenLastToolRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpenMenu(null);
        setOpenWsMenu(null);
        setMenuAnchorRect(null);
        setCalcSubmenu(null);
        setStatSubmenu(null);
        setGraphFlyout(null);
        setShowCommandPalette((cur) => !cur);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        reopenLastToolRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    window.pywebview?.api?.set_dirty?.(isDirty);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && !window.pywebview) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    window.__sixsigmaOnCloseRequest = () => {
      setShowClosePrompt(true);
    };
    return () => {
      delete window.__sixsigmaOnCloseRequest;
    };
  }, []);

  const recalcBusyRef = React.useRef<boolean>(false);

  const handleUpdateWorksheet = (updated: Worksheet, recordHistory = true) => {
    if (guardStudyLock("edit worksheet data")) return;
    setWorksheets((prev) => {
      const current = prev.find((w) => w.id === updated.id);
      if (recordHistory && current) {
        setWsHistory((hPrev) => {
          const entry = hPrev[updated.id] ?? { past: [], future: [] };
          const nextPast = [...entry.past, current].slice(-40);
          return { ...hPrev, [updated.id]: { past: nextPast, future: [] } };
        });
      }
      return prev.map((w) => (w.id === updated.id ? updated : w));
    });
    setIsDirty(true);

    const formulaCols = updated.columns.filter((c) => Boolean(c.formula?.trim()));
    if (formulaCols.length > 0 && !recalcBusyRef.current) {
      recalcBusyRef.current = true;
      void (async () => {
        try {
          const envCols = updated.columns.map((c) => ({
            id: c.id,
            name: c.name,
            values: c.values,
          }));
          let changed = false;
          const nextCols = [...updated.columns];
          for (const fc of formulaCols) {
            const res = await postStat<{ values: string[] }>("/api/calc/evaluate", {
              expression: fc.formula,
              columns: envCols,
            });
            const idx = nextCols.findIndex((c) => c.id === fc.id);
            if (idx >= 0 && Array.isArray(res.values)) {
              const oldJoined = nextCols[idx].values.join("\u0000");
              const newJoined = res.values.join("\u0000");
              if (oldJoined !== newJoined) {
                nextCols[idx] = { ...nextCols[idx], type: "numeric", values: res.values };
                changed = true;
              }
            }
          }
          if (changed) {
            setWorksheets((prev) =>
              prev.map((w) => (w.id === updated.id ? { ...w, columns: nextCols } : w))
            );
          }
        } catch {
          // Formula evaluation errors on incomplete edits are non-blocking
        } finally {
          recalcBusyRef.current = false;
        }
      })();
    }
  };

  const handleUndoWs = () => {
    if (guardStudyLock("undo worksheet edits")) return;
    const entry = wsHistory[activeWs.id];
    if (!entry || entry.past.length === 0) return;
    const prevSnapshot = entry.past[entry.past.length - 1];
    const nextPast = entry.past.slice(0, -1);
    setWsHistory((hPrev) => ({
      ...hPrev,
      [activeWs.id]: { past: nextPast, future: [activeWs, ...entry.future].slice(0, 40) },
    }));
    setWorksheets((prev) => prev.map((w) => (w.id === activeWs.id ? prevSnapshot : w)));
    setStatusMsg(`Undid change on ${activeWs.name}.`);
  };

  const handleRedoWs = () => {
    if (guardStudyLock("redo worksheet edits")) return;
    const entry = wsHistory[activeWs.id];
    if (!entry || entry.future.length === 0) return;
    const nextSnapshot = entry.future[0];
    const nextFuture = entry.future.slice(1);
    setWsHistory((hPrev) => ({
      ...hPrev,
      [activeWs.id]: { past: [...entry.past, activeWs].slice(-40), future: nextFuture },
    }));
    setWorksheets((prev) => prev.map((w) => (w.id === activeWs.id ? nextSnapshot : w)));
    setStatusMsg(`Redid change on ${activeWs.name}.`);
  };

  const handleAddWorksheet = () => {
    if (guardStudyLock("add worksheets")) return;
    const used = new Set(worksheets.map((w) => w.name.trim()));
    let num = 1;
    while (used.has(`Worksheet ${num}`)) num += 1;
    const ws = createEmptyWorksheet(num);
    setWorksheets((prev) => [...prev, ws]);
    setActiveWsId(ws.id);
    setIsDirty(true);
    setStatusMsg(`Added ${ws.name}.`);
  };

  const handleRenameWorksheet = (id: string, name: string) => {
    if (guardStudyLock("rename worksheets")) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    setWorksheets((prev) => prev.map((w) => (w.id === id ? { ...w, name: trimmed } : w)));
    setIsDirty(true);
    setStatusMsg(`Renamed worksheet to "${trimmed}".`);
  };

  const handleDuplicateWorksheet = (id: string) => {
    if (guardStudyLock("duplicate worksheets")) return;
    const idx = worksheets.findIndex((w) => w.id === id);
    if (idx < 0) return;
    const src = worksheets[idx];
    const used = new Set(worksheets.map((w) => w.name.trim()));
    let copyName = `${src.name} (Copy)`;
    let cNum = 2;
    while (used.has(copyName)) {
      copyName = `${src.name} (Copy ${cNum})`;
      cNum += 1;
    }
    const dup: Worksheet = {
      ...src,
      id: `ws-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      name: copyName,
      columns: src.columns.map((c) => ({ ...c, values: [...c.values] })),
      colWidths: src.colWidths ? { ...src.colWidths } : undefined,
      colDecimals: src.colDecimals ? { ...src.colDecimals } : undefined,
    };
    setWorksheets((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, dup);
      return next;
    });
    setActiveWsId(dup.id);
    setIsDirty(true);
    setStatusMsg(`Duplicated "${src.name}" as "${copyName}".`);
  };

  const handleMoveWorksheet = (id: string, direction: "left" | "right") => {
    if (guardStudyLock("reorder worksheets")) return;
    setWorksheets((prev) => {
      const idx = prev.findIndex((w) => w.id === id);
      if (idx < 0) return prev;
      const targetIdx = direction === "left" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
    setIsDirty(true);
  };

  const handleDeleteWorksheet = (id: string) => {
    if (guardStudyLock("delete worksheets")) return;
    if (worksheets.length <= 1) {
      setStatusMsg("At least one worksheet must remain open — use Clear Active Worksheet instead.");
      return;
    }
    const idx = worksheets.findIndex((w) => w.id === id);
    if (idx < 0) return;
    const target = worksheets[idx];
    const remaining = worksheets.filter((w) => w.id !== id);
    setWorksheets(remaining);
    if (activeWs.id === id) {
      const fallback = remaining[Math.min(idx, remaining.length - 1)];
      setActiveWsId(fallback.id);
    }
    setWsHistory((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setDeletedWsUndo({ ws: target, idx });
    setIsDirty(true);
    setStatusMsg(`Deleted "${target.name}".`);
  };

  const handleUndoDeleteWorksheet = () => {
    if (!deletedWsUndo) return;
    const { ws, idx } = deletedWsUndo;
    setWorksheets((prev) => {
      const next = [...prev];
      next.splice(Math.min(idx, next.length), 0, ws);
      return next;
    });
    setActiveWsId(ws.id);
    setDeletedWsUndo(null);
    setIsDirty(true);
    setStatusMsg(`Restored "${ws.name}".`);
  };

  const handleAddPopulatedWorksheet = (
    name: string,
    cols: { name: string; type: "numeric" | "text"; values: unknown[] }[]
  ) => {
    if (guardStudyLock("add datasets")) return;
    const ws: Worksheet = {
      id: `ws-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      name,
      columns: cols.map((c, idx) => ({
        id: `C${idx + 1}`,
        name: c.name,
        type: c.type,
        values: c.values.map((v) => String(v ?? "")),
      })),
    };
    setWorksheets((prev) => [...prev, ws]);
    setActiveWsId(ws.id);
    setIsDirty(true);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (guardStudyLock("import external data")) return;
    setPendingImportFile(file);
  };

  const handleConfirmImportSheets = (sheets: { name: string; cols: ImportedColSpec[] }[]) => {
    if (guardStudyLock("import external sheets")) return;
    const created: Worksheet[] = sheets.map((s) => ({
      id: `ws-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      name: s.name,
      columns: s.cols.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        values: c.values.map((v) => String(v ?? "")),
      })),
    }));
    if (created.length > 0) {
      setWorksheets((prev) => [...prev, ...created]);
      setActiveWsId(created[0].id);
      setIsDirty(true);
    }
  };

  const handleSaveProject = async (): Promise<boolean> => {
    try {
      const payload = {
        version: 2,
        worksheets,
        activeWsId: activeWs.id,
        outputs,
        pinnedIds,
        reportMeta,
        studyLock,
        themeMode,
        accentPreset,
        workspace: workspaceProject,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const res = await downloadBlob(blob, "sixsigma-project.qlab");
      if (res.saved) {
        setIsDirty(false);
        setStatusMsg(`Saved portable project to ${res.path}`);
        return true;
      }
      setStatusMsg("Project save cancelled.");
      return false;
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save project.");
      return false;
    }
  };

  const handleOpenProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.worksheets) || parsed.worksheets.length === 0) {
        throw new Error("Invalid project file: missing worksheets.");
      }
      setWorksheets(parsed.worksheets);
      const nextWsId =
        typeof parsed.activeWsId === "string" &&
        parsed.worksheets.some((w: Worksheet) => w.id === parsed.activeWsId)
          ? parsed.activeWsId
          : parsed.worksheets[0].id;
      setActiveWsId(nextWsId);
      setOutputs(Array.isArray(parsed.outputs) ? parsed.outputs : []);
      setPinnedIds(Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : []);
      if (parsed.reportMeta && typeof parsed.reportMeta === "object") {
        setReportMeta({
          reportTitle: String(parsed.reportMeta.reportTitle ?? "Quality & Statistical Process Analysis Report"),
          author: String(parsed.reportMeta.author ?? ""),
          projectNotes: String(parsed.reportMeta.projectNotes ?? ""),
        });
      }
      if (parsed.studyLock && typeof parsed.studyLock === "object") {
        setStudyLock({
          locked: Boolean(parsed.studyLock.locked),
          analystName: String(parsed.studyLock.analystName ?? ""),
          partNumber: String(parsed.studyLock.partNumber ?? ""),
          lockedAtUtc: String(parsed.studyLock.lockedAtUtc ?? ""),
        });
      } else {
        setStudyLock({ locked: false, analystName: "", partNumber: "", lockedAtUtc: "" });
      }
      if (parsed.themeMode === "light" || parsed.themeMode === "dark" || parsed.themeMode === "system") {
        setThemeMode(parsed.themeMode);
      }
      if (
        parsed.accentPreset === "indigo" ||
        parsed.accentPreset === "emerald" ||
        parsed.accentPreset === "cyan" ||
        parsed.accentPreset === "coral"
      ) {
        setAccentPreset(parsed.accentPreset);
      }
      if (parsed.workspace && typeof parsed.workspace === "object" && Array.isArray(parsed.workspace.items)) {
        setWorkspaceProject(parsed.workspace as WorkspaceProjectState);
      } else {
        setWorkspaceProject(createEmptyWorkspaceProject("dmaic", false));
      }
      setIsDirty(false);
      setStatusMsg(
        parsed.studyLock?.locked
          ? `Opened finalized (Read-Only) project ${file.name} — locked by ${parsed.studyLock.analystName || "Analyst"}.`
          : `Opened project ${file.name}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to open project.");
    }
  };

  const handleStoreColumns = (entries: StoredColumnEntry[], targetWorksheetId?: string) => {
    if (guardStudyLock("store calculated columns")) return;
    const targetWs = worksheets.find((w) => w.id === targetWorksheetId) ?? activeWs;
    const { nextWorksheet, storedNames } = applyStoredColumnsToWorksheet(targetWs, entries);
    if (storedNames.length > 0) {
      handleUpdateWorksheet(nextWorksheet);
      setStatusMsg(`Stored ${storedNames.length} column(s) in ${targetWs.name}: ${storedNames.join(", ")}`);
    }
  };

  const handleResult = (
    title: string,
    toolId: AnalysisToolId,
    payload: Record<string, unknown>,
    targetWorksheetId?: string
  ) => {
    const targetWs = worksheets.find((w) => w.id === targetWorksheetId) ?? activeWs;
    const rawAudit = buildRawAuditSnapshot(targetWs, payload);
    const item: OutputItem = {
      id: `out-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      title,
      toolId,
      worksheetId: targetWs.id,
      worksheetName: targetWs.name,
      timestamp: new Date().toLocaleTimeString(),
      payload,
      rawAudit,
    };
    setOutputs((prev) => [...prev, item]);
    setMtbHistory((prev) => [
      ...prev,
      {
        id: `mtb-${Date.now()}-${Math.random().toString(16).slice(2, 5)}`,
        timestamp: item.timestamp,
        command: `${toolId.toUpperCase().replace(/-/g, "")} '${targetWs.name}'; # ${title}`,
        status: "ok",
        note: title,
      },
    ]);
    if (targetWs.id !== activeWs.id) {
      setActiveWsId(targetWs.id);
    }
    setActiveOutputId(item.id);
    setIsDirty(true);
    setStatusMsg(`Completed (${targetWs.name}): ${title}`);
    setTimeout(() => {
      document.getElementById(`output-${item.id}`)?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  };

  const popoutToolWindow = async (
    kind: "analysis" | "worksheet-tool" | "graph-builder" | "export",
    opts?: {
      toolId?: AnalysisToolId;
      wsToolId?: WorksheetToolId;
      chartType?: GraphBuilderType | null;
      chartVariation?: ChartVariation | null;
    }
  ): Promise<boolean> => {
    saveBridgeSnapshot(bridgeSnapshot);
    const sp = new URLSearchParams();
    sp.set("popout", kind);
    let wkey: string = kind;
    let title = "Tool";
    let width = 760;
    let height = 620;
    if (kind === "analysis" && opts?.toolId) {
      sp.set("tool", opts.toolId);
      wkey = `analysis:${opts.toolId}`;
      title = opts.toolId.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      width = 760;
      height = 610;
    } else if (kind === "worksheet-tool" && opts?.wsToolId) {
      sp.set("tool", opts.wsToolId);
      wkey = `worksheet-tool:${opts.wsToolId}`;
      title = opts.wsToolId.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      width = 720;
      height = 580;
    } else if (kind === "graph-builder") {
      if (opts?.chartType) sp.set("chart", opts.chartType);
      if (opts?.chartVariation) sp.set("var", opts.chartVariation);
      wkey = "graph-builder";
      title = "Graph Suite & Interactive Builder";
      width = 1140;
      height = 760;
    } else if (kind === "export") {
      wkey = "export-studio";
      title = "Executive Report Studio";
      width = 780;
      height = 650;
    }
    sp.set("wkey", wkey);
    const res = await openToolInSeparateWindow({
      windowKey: wkey,
      queryParams: sp.toString(),
      title,
      width,
      height,
    });
    return res.opened;
  };

  const openTool = (id: AnalysisToolId, forceInline = false) => {
    setOpenMenu(null);
    setMenuAnchorRect(null);
    setCalcSubmenu(null);
    setStatSubmenu(null);
    setGraphFlyout(null);
    setLastToolAction({ kind: "analysis", toolId: id });
    if (popoutTools && !forceInline) {
      void popoutToolWindow("analysis", { toolId: id }).then((opened) => {
        if (!opened) {
          setActiveTool(id);
          setStatusMsg("Popup blocked by browser — opened floating tool dialog instead.");
        }
      });
      return;
    }
    setActiveTool(id);
  };

  const openWsTool = (id: WorksheetToolId, forceInline = false) => {
    setOpenMenu(null);
    setMenuAnchorRect(null);
    setCalcSubmenu(null);
    setStatSubmenu(null);
    setGraphFlyout(null);
    const readOnlyCalc = id.startsWith("calc-") && isReadOnlyCalcTool(id as CalcToolId);
    if (!readOnlyCalc && guardStudyLock("modify worksheet data")) return;
    setLastToolAction({ kind: "worksheet-tool", wsToolId: id });
    if (popoutTools && !forceInline) {
      void popoutToolWindow("worksheet-tool", { wsToolId: id }).then((opened) => {
        if (!opened) {
          setActiveWsTool(id);
          setStatusMsg("Popup blocked by browser — opened floating tool dialog instead.");
        }
      });
      return;
    }
    setActiveWsTool(id);
  };

  const openExportStudio = (forceInline = false) => {
    setOpenMenu(null);
    if (popoutTools && !forceInline) {
      void popoutToolWindow("export").then((opened) => {
        if (!opened) {
          setShowExportDialog(true);
        }
      });
      return;
    }
    setShowExportDialog(true);
  };

  const startResizeNav = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = navWidth;
    const onMove = (ev: MouseEvent) => {
      setNavWidth(Math.min(420, Math.max(170, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startResizeOutput = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = rightStackRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      setOutputPct(Math.min(88, Math.max(14, pct)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const openGraph = (
    type?: GraphBuilderType,
    forceInline = false,
    initialVar: ChartVariation | null = null
  ) => {
    setOpenMenu(null);
    setMenuAnchorRect(null);
    setCalcSubmenu(null);
    setStatSubmenu(null);
    setGraphFlyout(null);
    const nextType = type ?? null;
    setLastToolAction({ kind: "graph-builder", graphType: nextType });
    if (popoutTools && !forceInline) {
      void popoutToolWindow("graph-builder", {
        chartType: nextType,
        chartVariation: initialVar,
      }).then((opened) => {
        if (!opened) {
          setGraphInitialType(nextType);
          setGraphInitialVariation(initialVar);
          setShowGraphBuilder(true);
          setStatusMsg("Popup blocked by browser — opened floating Graph Builder instead.");
        }
      });
      return;
    }
    setGraphInitialType(nextType);
    setGraphInitialVariation(initialVar);
    setShowGraphBuilder(true);
  };

  reopenLastToolRef.current = () => {
    if (!lastToolAction) return;
    if (lastToolAction.kind === "analysis" && lastToolAction.toolId) {
      openTool(lastToolAction.toolId);
    } else if (lastToolAction.kind === "worksheet-tool" && lastToolAction.wsToolId) {
      openWsTool(lastToolAction.wsToolId);
    } else if (lastToolAction.kind === "graph-builder") {
      openGraph(lastToolAction.graphType ?? undefined);
    }
  };

  const guardStudyLockRef = useRef(guardStudyLock);
  guardStudyLockRef.current = guardStudyLock;

  const handleUpdateOutputNotes = useCallback((id: string, notes: string) => {
    if (guardStudyLockRef.current("edit analyst notes")) return;
    setOutputs((prev) => prev.map((o) => (o.id === id ? { ...o, notes } : o)));
    setIsDirty(true);
  }, []);

  const handleLoadSampleDataset = (datasetId = "six-sigma") => {
    if (guardStudyLock("load a sample dataset")) return;
    const ds = SAMPLE_DATASETS.find((d) => d.id === datasetId) ?? SAMPLE_DATASETS[0];
    handleAddPopulatedWorksheet(ds.worksheetName, ds.columns);
    setStatusMsg(`Loaded ${ds.worksheetName} (${ds.columns[0]?.values.length ?? 0} rows × ${ds.columns.length} columns) — ${ds.subtitle}`);
  };

  const handleTogglePin = useCallback((id: string) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setIsDirty(true);
  }, []);

  const executeMtbCommand = async (rawCommand: string): Promise<{ ok: boolean; message: string }> => {
    const clean = rawCommand.trim().replace(/^MTB\s*>\s*/i, "").replace(/\.$/, "").trim();
    const parts = clean.split(";").map((s) => s.trim()).filter(Boolean);
    const mainTokens = (parts[0] || "").split(/\s+/).filter(Boolean);
    const verb = (mainTokens[0] || "").toUpperCase();
    const findCol = (tok: string) => {
      const t = tok.replace(/^['"]|['"]$/g, "");
      return activeWs.columns.find((c) => c.id.toUpperCase() === t.toUpperCase() || c.name.toLowerCase() === t.toLowerCase());
    };
    const logCmd = (status: "ok" | "error", note: string) =>
      setMtbHistory((prev) => [
        ...prev,
        { id: `mtb-${Date.now()}`, timestamp: new Date().toLocaleTimeString(), command: rawCommand.trim(), status, note },
      ]);

    if (verb === "HELP") {
      const msg = "Commands: DESCRIBE C1 | CORRELATE C1 C2 | REGRESS Y X | ONEWAY Y Factor | IMR C1 | HISTOGRAM | BOXPLOT | SCATTER | RANDOM 30 C1; NORMAL 50 5 | FORMULA C3 = C1 * 2 | ERASE C3";
      logCmd("ok", msg);
      return { ok: true, message: msg };
    }
    if (verb === "HISTOGRAM" || verb === "BOXPLOT" || verb === "SCATTER") {
      const ct = verb === "HISTOGRAM" ? "histogram" : verb === "BOXPLOT" ? "boxplot" : "scatter";
      openGraph(ct, false, null);
      logCmd("ok", `Opened ${ct}`);
      return { ok: true, message: `Opened ${ct} Builder` };
    }
    if (verb === "ERASE") {
      if (guardStudyLock("erase columns")) return { ok: false, message: "Study is locked." };
      const targets = mainTokens.slice(1).map(findCol).filter((c): c is NonNullable<typeof c> => Boolean(c));
      if (targets.length === 0) {
        logCmd("error", "No matching columns");
        return { ok: false, message: "Specify valid columns to erase (e.g. ERASE C3)." };
      }
      const ids = new Set(targets.map((c) => c.id));
      handleUpdateWorksheet({
        ...activeWs,
        columns: activeWs.columns.map((c) => (ids.has(c.id) ? { ...c, values: c.values.map(() => "") } : c)),
      });
      logCmd("ok", `Erased ${targets.map((c) => c.id).join(", ")}`);
      return { ok: true, message: `Erased ${targets.map((c) => c.id).join(", ")}` };
    }
    if (verb === "FORMULA") {
      if (guardStudyLock("assign formula")) return { ok: false, message: "Study is locked." };
      const eqMatch = clean.slice(verb.length).match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
      if (!eqMatch) {
        logCmd("error", "Invalid FORMULA syntax");
        return { ok: false, message: "Syntax: FORMULA C3 = C1 * 2" };
      }
      const targetCol = findCol(eqMatch[1]);
      if (!targetCol) {
        logCmd("error", `Column ${eqMatch[1]} not found`);
        return { ok: false, message: `Column ${eqMatch[1]} not found.` };
      }
      const colMap: Record<string, (string | number | null)[]> = {};
      activeWs.columns.forEach((c) => {
        colMap[c.id] = c.values;
        if (c.name.trim()) colMap[c.name.trim()] = c.values;
      });
      const res = await postStat<{ values: (string | number | null)[] }>("/api/calc/evaluate", {
        expression: eqMatch[2],
        columns: colMap,
        row_count: activeWs.columns[0]?.values.length ?? 25,
      });
      handleUpdateWorksheet({
        ...activeWs,
        columns: activeWs.columns.map((c) =>
          c.id === targetCol.id
            ? { ...c, formula: eqMatch[2].trim(), values: res.values.map((v) => (v === null || v === undefined ? "" : String(v))) }
            : c
        ),
      });
      logCmd("ok", `Assigned formula to ${targetCol.id}`);
      return { ok: true, message: `Assigned formula to ${targetCol.id} (${eqMatch[2].trim()})` };
    }
    if (verb === "RANDOM") {
      if (guardStudyLock("generate random data")) return { ok: false, message: "Study is locked." };
      const nRows = Math.max(2, Math.min(5000, Number(mainTokens[1]) || 30));
      const targetCol = findCol(mainTokens[2] || "C1");
      if (!targetCol) {
        logCmd("error", "Target column not found");
        return { ok: false, message: "Syntax: RANDOM 30 C1; NORMAL 50 5" };
      }
      const sub = (parts[1] || "NORMAL 0 1").split(/\s+/);
      const dist = (sub[0] || "NORMAL").toLowerCase();
      const p1 = Number(sub[1] ?? 0);
      const p2 = Number(sub[2] ?? 1);
      const res = await postStat<{ columns: (number | string)[][] }>("/api/calc/random-dist", {
        distribution: dist === "uniform" ? "uniform" : "normal",
        n_rows: nRows,
        n_cols: 1,
        params: dist === "uniform" ? { low: p1, high: p2 } : { mean: p1, stdev: p2 },
      });
      const vals = res.columns[0] || [];
      handleUpdateWorksheet({
        ...activeWs,
        columns: activeWs.columns.map((c) =>
          c.id === targetCol.id
            ? { ...c, type: "numeric", values: Array.from({ length: Math.max(c.values.length, nRows) }, (_, i) => (vals[i] !== undefined ? String(vals[i]) : "")) }
            : c
        ),
      });
      logCmd("ok", `Generated ${nRows} rows in ${targetCol.id}`);
      return { ok: true, message: `Generated ${nRows} ${dist} values in ${targetCol.id}` };
    }
    if (verb === "DESCRIBE" || verb === "IMR" || verb === "CORRELATE" || verb === "REGRESS" || verb === "ONEWAY") {
      const cols = mainTokens.slice(1).map(findCol).filter((c): c is NonNullable<typeof c> => Boolean(c));
      if (cols.length === 0) {
        logCmd("error", "No valid columns specified");
        return { ok: false, message: `Specify column IDs/names after ${verb}.` };
      }
      if (verb === "DESCRIBE") {
        const res = await postStat<Record<string, unknown>>("/api/stat/descriptive", {
          columns: cols.map((c) => ({ name: c.name || c.id, values: c.values })),
        });
        handleResult(`Descriptive Statistics: ${cols.map((c) => c.name || c.id).join(", ")}`, "descriptive", res);
        return { ok: true, message: `Ran DESCRIBE on ${cols.map((c) => c.id).join(", ")}` };
      }
      if (verb === "IMR") {
        const res = await postStat<Record<string, unknown>>("/api/spc/imr", {
          name: cols[0].name || cols[0].id,
          values: cols[0].values,
        });
        handleResult(`I-MR Chart of ${cols[0].name || cols[0].id}`, "imr-chart", res);
        return { ok: true, message: `Ran I-MR on ${cols[0].id}` };
      }
      if (verb === "CORRELATE" && cols.length >= 2) {
        const res = await postStat<Record<string, unknown>>("/api/stats/correlation", {
          columns: cols.map((c) => ({ name: c.name || c.id, values: c.values })),
        });
        handleResult(`Correlation: ${cols.map((c) => c.name || c.id).join(", ")}`, "correlation", res);
        return { ok: true, message: `Ran CORRELATE on ${cols.map((c) => c.id).join(", ")}` };
      }
      if (verb === "REGRESS" && cols.length >= 2) {
        const res = await postStat<Record<string, unknown>>("/api/stat/regression", {
          y: cols[0].values,
          y_name: cols[0].name || cols[0].id,
          xs: cols.slice(1).map((c) => ({ name: c.name || c.id, values: c.values })),
        });
        handleResult(`Regression: ${cols[0].name || cols[0].id} vs ${cols.slice(1).map((c) => c.name || c.id).join(", ")}`, "regression", res);
        return { ok: true, message: `Ran REGRESS ${cols[0].id} ~ ${cols.slice(1).map((c) => c.id).join("+")}` };
      }
      if (verb === "ONEWAY" && cols.length >= 2) {
        const res = await postStat<Record<string, unknown>>("/api/stat/one-way-anova", {
          response: cols[0].values,
          response_name: cols[0].name || cols[0].id,
          factor: cols[1].values,
          factor_name: cols[1].name || cols[1].id,
        });
        handleResult(`One-Way ANOVA: ${cols[0].name || cols[0].id} by ${cols[1].name || cols[1].id}`, "one-way-anova", res);
        return { ok: true, message: `Ran ONEWAY ${cols[0].id} by ${cols[1].id}` };
      }
    }

    logCmd("error", `Unsupported command: ${verb}`);
    return { ok: false, message: `Unrecognized or incomplete command "${verb}". Type HELP for supported commands.` };
  };

  const handleDeleteOutput = useCallback((id: string) => {
    if (guardStudyLockRef.current("delete output cards")) return;
    setOutputs((prev) => prev.filter((x) => x.id !== id));
    setPinnedIds((prev) => prev.filter((x) => x !== id));
  }, []);

  const bridgeHandlersRef = useRef({
    snapshot: bridgeSnapshot,
    handleResult,
    handleStoreColumns,
    handleUpdateWorksheet,
    handleAddPopulatedWorksheet,
    handleTogglePin,
    setReportMeta,
    setIsDirty,
    setStatusMsg,
    setCalcSeed,
    openTool,
    openWsTool,
    openGraph,
    openExportStudio,
  });
  bridgeHandlersRef.current = {
    snapshot: bridgeSnapshot,
    handleResult,
    handleStoreColumns,
    handleUpdateWorksheet,
    handleAddPopulatedWorksheet,
    handleTogglePin,
    setReportMeta,
    setIsDirty,
    setStatusMsg,
    setCalcSeed,
    openTool,
    openWsTool,
    openGraph,
    openExportStudio,
  };

  useEffect(() => {
    return subscribeBridgeMessages((msg) => {
      const h = bridgeHandlersRef.current;
      switch (msg.type) {
        case "REQUEST_SYNC":
          saveBridgeSnapshot(h.snapshot);
          postBridgeMessage(
            { id: makeBridgeMsgId(), type: "SYNC_STATE", snapshot: h.snapshot },
            "to-children"
          );
          break;
        case "TOOL_RESULT":
          h.handleResult(msg.title, msg.toolId, msg.payload, msg.worksheetId);
          break;
        case "STORE_COLUMNS":
          h.handleStoreColumns(msg.entries, msg.worksheetId);
          break;
        case "UPDATE_WORKSHEET":
          h.handleUpdateWorksheet(msg.worksheet);
          break;
        case "ADD_WORKSHEET":
          h.handleAddPopulatedWorksheet(msg.name, msg.cols);
          break;
        case "TOGGLE_PIN":
          h.handleTogglePin(msg.outputId);
          break;
        case "REPORT_META_CHANGE":
          h.setReportMeta(msg.meta);
          h.setIsDirty(true);
          break;
        case "SET_CALC_SEED":
          h.setCalcSeed(msg.seed);
          break;
        case "STATUS_MSG":
          h.setStatusMsg(msg.msg);
          break;
        case "DOCK_TO_MAIN":
          if (msg.kind === "analysis" && msg.toolId) {
            h.openTool(msg.toolId, true);
          } else if (msg.kind === "worksheet-tool" && msg.wsToolId) {
            h.openWsTool(msg.wsToolId, true);
          } else if (msg.kind === "graph-builder") {
            h.openGraph(msg.chartType ?? undefined, true, msg.chartVariation ?? null);
          } else if (msg.kind === "export") {
            h.openExportStudio(true);
          }
          break;
        default:
          break;
      }
    });
  }, []);

  const paletteActions: PaletteAction[] = useMemo(() => {
    if (appMode === "workspace") {
      const wsList: PaletteAction[] = [
        {
          id: "ws-gallery",
          label: "New Tool / Template Gallery...",
          category: "Workspace • File",
          iconKey: "graph-builder",
          keywords: "new template gallery tools workspace 136",
          run: () => sendWorkspaceCmd("open_gallery"),
        },
        {
          id: "ws-monte-carlo",
          label: "Monte Carlo Simulation Workbench",
          category: "Workspace • Simulation",
          iconKey: "capability-normal",
          keywords: "monte carlo simulation distribution sensitivity cpk ppk",
          run: () => sendWorkspaceCmd("insert_mc"),
        },
        {
          id: "ws-data-defs",
          label: "Data Definitions (Project Fields & Tables)",
          category: "Workspace • Project",
          iconKey: "data-stack",
          keywords: "data definitions global variables linked fields",
          run: () => sendWorkspaceCmd("open_data_defs"),
        },
        {
          id: "ws-cascade-fmea",
          label: "Cascade FMEA High Risks → Control Plan",
          category: "Workspace • Quality",
          iconKey: "pareto-chart",
          keywords: "fmea pfmea dfmea control plan cascade ap rpn",
          run: () => sendWorkspaceCmd("cascade_fmea"),
        },
        {
          id: "ws-clone-vsm",
          label: "Clone Current VSM → Future State",
          category: "Workspace • Lean",
          iconKey: "pareto-chart",
          keywords: "vsm value stream future state clone",
          run: () => sendWorkspaceCmd("clone_vsm"),
        },
        ...(wsCatalog?.diagrams ?? []).map((d) => ({
          id: `ws-diag-${d.id}`,
          label: d.name,
          category: `Diagram • ${d.category}`,
          iconKey: "graph-builder",
          keywords: `${d.category} ${d.description} diagram flowchart vsm fishbone rca`,
          run: () => sendWorkspaceCmd("insert_diagram", d.id),
        })),
        ...(wsCatalog?.forms ?? []).map((f) => ({
          id: `ws-form-${f.id}`,
          label: f.name,
          category: `Template • ${f.category}`,
          iconKey: "file-ws",
          keywords: `${f.category} ${f.description} form template`,
          run: () => sendWorkspaceCmd("insert_form", f.id),
        })),
        { id: "ws-export-pdf", label: "Export Workspace Report (PDF)", category: "Workspace • Export", iconKey: "file-export", keywords: "pdf export workspace report", run: () => sendWorkspaceCmd("export", "pdf") },
        { id: "ws-export-docx", label: "Export Workspace Report (Word DOCX)", category: "Workspace • Export", iconKey: "file-export", keywords: "docx word export workspace report", run: () => sendWorkspaceCmd("export", "docx") },
        { id: "ws-export-xlsx", label: "Export Workspace Report (Excel XLSX)", category: "Workspace • Export", iconKey: "file-export", keywords: "xlsx excel export workspace report", run: () => sendWorkspaceCmd("export", "xlsx") },
        { id: "ws-open", label: "Open Project (.qlab / .qprj)...", category: "Workspace • File", iconKey: "file-open", keywords: "open load project qlab", run: () => projectInputRef.current?.click() },
        { id: "ws-save", label: "Save Portable Project (.qlab)", category: "Workspace • File", iconKey: "file-save", keywords: "save project qprj qlab", run: () => void handleSaveProject() },
        { id: "ws-lock", label: studyLock.locked ? "Manage Study Lock (Read-Only)..." : "Finalize / Lock Study (Read-Only)...", category: "Workspace • File", iconKey: "file-save", keywords: "lock finalize ppap iatf read only sign off", run: () => openStudyLockDialog() },
        { id: "ws-theme", label: `Switch to ${theme === "light" ? "Night (Midnight Observatory)" : "Day (Daylight Studio)"} Theme`, category: "Workspace • View", iconKey: "view-theme", keywords: "theme mode dark light day night", run: () => setThemeMode(theme === "light" ? "dark" : "light") },
      ];
      return wsList;
    }

    const list: PaletteAction[] = [];
    for (const cat of STAT_CATEGORIES) {
      for (const item of cat.items) {
        if (item.kind === "divider") continue;
        list.push({
          id: `${cat.name}-${item.id}`,
          label: item.label.replace(/\.\.\.$/, ""),
          category: `Stat • ${cat.name}`,
          iconKey: item.id,
          keywords: `${cat.name} ${item.id}`,
          run: () => (item.kind === "tool" ? openTool(item.id) : openWsTool(item.id)),
        });
      }
    }
    const extra: PaletteAction[] = [
      { id: "graph-builder", label: "Graph Builder (Interactive)...", category: "Graph", iconKey: "graph-builder", keywords: "graph builder scatter bubble boxplot histogram pareto line bar heatmap facet", run: () => openGraph("scatter") },
      ...GRAPH_MENU_GROUPS.flatMap((grp) =>
        grp.items.map((it) => ({
          id: `graph-${it.id}`,
          label: `${it.label}...`,
          category: `Graph • ${grp.group}`,
          iconKey: it.id,
          keywords: `${grp.group} ${it.hint} ${it.id}`,
          run: () => openGraph(it.id),
        }))
      ),
      { id: "graph-pareto", label: "Pareto Chart (Quality)", category: "Graph • Quality", iconKey: "pareto-chart", keywords: "pareto defects cumulative", run: () => openTool("pareto-chart") },
      { id: "data-stack", label: "Stack Columns", category: "Data", iconKey: "data-stack", run: () => openWsTool("data-stack") },
      { id: "data-unstack", label: "Unstack Columns", category: "Data", iconKey: "data-unstack", run: () => openWsTool("data-unstack") },
      { id: "data-sort", label: "Sort Worksheet (Multi-Level)", category: "Data", iconKey: "data-sort", keywords: "sort asc desc", run: () => openWsTool("data-sort") },
      { id: "data-subset", label: "Subset / Filter Worksheet", category: "Data", iconKey: "data-subset", keywords: "filter where condition", run: () => openWsTool("data-subset") },
      { id: "data-split", label: "Split Worksheet by Group", category: "Data", iconKey: "data-split", keywords: "group tabs", run: () => openWsTool("data-split") },
      { id: "data-recode", label: "Recode Values", category: "Data", iconKey: "data-recode", keywords: "replace map text numeric", run: () => openWsTool("data-recode") },
      { id: "calc-expr", label: "Calculator (Column Expression)", category: "Calc", iconKey: "calc-expression", keywords: "formula expression math", run: () => openWsTool("calc-expression") },
      { id: "calc-col-stats", label: "Column Statistics...", category: "Calc", iconKey: "calc-col-stats", keywords: "mean stdev sum median min max", run: () => openWsTool("calc-col-stats") },
      { id: "calc-row-stats", label: "Row Statistics...", category: "Calc", iconKey: "calc-row-stats", keywords: "row mean sum stdev across columns", run: () => openWsTool("calc-row-stats") },
      { id: "calc-standardize", label: "Standardize...", category: "Calc", iconKey: "calc-standardize", keywords: "zscore normalize center scale min max", run: () => openWsTool("calc-standardize") },
      ...PATTERNED_MENU_ITEMS.map((it) => ({
        id: it.id,
        label: `Make Patterned Data • ${it.label}`,
        category: "Calc • Patterned Data",
        iconKey: it.id,
        keywords: "patterned sequence date text numbers",
        run: () => openWsTool(it.id),
      })),
      { id: "calc-mesh", label: "Make Mesh Data...", category: "Calc", iconKey: "calc-mesh", keywords: "mesh grid surface coordinates", run: () => openWsTool("calc-mesh") },
      { id: "calc-indicator", label: "Make Indicator Variables...", category: "Calc", iconKey: "calc-indicator", keywords: "dummy variables one hot encoding", run: () => openWsTool("calc-indicator") },
      { id: "calc-set-base", label: "Set Base (RNG Seed)...", category: "Calc", iconKey: "calc-set-base", keywords: "seed rng random base", run: () => openWsTool("calc-set-base") },
      { id: "calc-sample-cols", label: "Random Data • Sample From Columns...", category: "Calc • Random Data", iconKey: "calc-sample-columns", keywords: "sample columns without replacement", run: () => openWsTool("calc-sample-columns") },
      ...CALC_DISTRIBUTIONS.map((d) => ({
        id: `calc-random-${d.key}`,
        label: `Random Data • ${d.label}...`,
        category: "Calc • Random Data",
        iconKey: `calc-random-${d.key}`,
        keywords: `random distribution generate ${d.label} ${d.key}`,
        run: () => openWsTool(`calc-random-${d.key}` as CalcToolId),
      })),
      ...RESAMPLING_MENU_ITEMS.map((it) => ({
        id: it.id,
        label: `Resampling • ${it.label}`,
        category: "Calc • Resampling",
        iconKey: it.id,
        keywords: "bootstrap permutation randomization test resampling",
        run: () => openWsTool(it.id),
      })),
      ...PROB_DISTRIBUTIONS.map((d) => ({
        id: `calc-prob-${d.key}`,
        label: `Probability Distributions • ${d.label}...`,
        category: "Calc • Probability",
        iconKey: `calc-prob-${d.key}`,
        keywords: `pdf pmf cdf inverse quantile probability ${d.label}`,
        run: () => openWsTool(`calc-prob-${d.key}` as CalcToolId),
      })),
      ...MATRIX_MENU_ITEMS.map((it) => ({
        id: it.id,
        label: `Matrices • ${it.label}`,
        category: "Calc • Matrices",
        iconKey: it.id,
        keywords: "matrix transpose invert eigen diagonal arithmetic",
        run: () => openWsTool(it.id),
      })),
      { id: "ws-import", label: "Import CSV / Excel File", category: "File", iconKey: "file-ws", keywords: "xlsx xls csv tsv txt excel open data", run: () => { if (!guardStudyLock("import external data")) fileInputRef.current?.click(); } },
      { id: "ws-save", label: "Save Portable Project (.qlab)", category: "File", iconKey: "file-save", keywords: "save project qprj", run: () => void handleSaveProject() },
      { id: "ws-lock", label: studyLock.locked ? "Manage Study Lock (Read-Only)..." : "Finalize / Lock Study (Read-Only)...", category: "File", iconKey: "file-save", keywords: "lock finalize ppap iatf read only sign off", run: () => openStudyLockDialog() },
      { id: "ws-report", label: "Open Executive Report Studio (PDF / Excel / Word)", category: "File", iconKey: "file-export", keywords: "pdf export docx xlsx report", run: () => openExportStudio() },
      { id: "help-iatf-pdf", label: "Export IATF/QMS Validation Package (PDF)...", category: "Help", iconKey: "file-export", keywords: "iatf 16949 qms validation certificate nist pdf", run: () => void handleExportValidationPackage("pdf") },
      { id: "help-iatf-json", label: "Export IATF/QMS Validation Package (JSON)...", category: "Help", iconKey: "file-export", keywords: "iatf 16949 qms validation certificate nist json", run: () => void handleExportValidationPackage("json") },
      { id: "ws-popout-mode", label: `Tool Windows Mode: ${popoutTools ? "Separate Windows (Click to Dock)" : "Floating Inline (Click to Pop-Out)"}`, category: "View", iconKey: "view-navigator", keywords: "window popout separate multi window dialog", run: () => setPopoutTools((v) => !v) },
      { id: "ws-theme", label: `Switch to ${theme === "light" ? "Night (Midnight Observatory)" : "Day (Daylight Studio)"} Theme`, category: "View", iconKey: "view-theme", keywords: "theme mode dark light day night", run: () => setThemeMode(theme === "light" ? "dark" : "light") },
    ];
    return [...list, ...extra];
  }, [appMode, wsCatalog, sendWorkspaceCmd, theme, worksheets, outputs, pinnedIds, reportMeta, studyLock]);

  const populatedRowCount = Math.max(
    0,
    ...activeWs.columns.map((c) => {
      let end = c.values.length;
      while (end > 0 && c.values[end - 1].trim() === "") end -= 1;
      return end;
    })
  );

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls"
        style={{ display: "none" }}
        onChange={handleImportData}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".qlab,.qprj,.json"
        style={{ display: "none" }}
        onChange={handleOpenProject}
      />

      {/* Row 1: Studio Menu Bar & Global Chrome */}
      <div className="menu-bar no-print" onClick={(e) => e.stopPropagation()}>
        {appMode === "workspace"
          ? activeWorkspaceMenuKeys.map((wsMenu) => (
              <div className="menu-item-wrap" key={`ws-${wsMenu}`}>
                <button
                  className={`menu-trigger ${openWsMenu === wsMenu ? "active" : ""}`}
                  onClick={(e) => {
                    setOpenMenu(null);
                    setShowThemePicker(false);
                    const r = rectOf(e.currentTarget);
                    setOpenWsMenu((cur) => {
                      if (cur === wsMenu) {
                        setMenuAnchorRect(null);
                        return null;
                      }
                      setMenuAnchorRect(r);
                      return wsMenu;
                    });
                  }}
                >
                  {wsMenu}
                </button>
                {openWsMenu === wsMenu && menuAnchorRect && (
                  <WorkspaceMenuDropdown
                    menu={wsMenu}
                    anchorRect={menuAnchorRect}
                    theme={theme}
                    studyLock={studyLock}
                    activeTool={activeWorkspaceTool}
                    onClose={() => {
                      setOpenWsMenu(null);
                      setMenuAnchorRect(null);
                    }}
                    onSendCommand={sendWorkspaceCmd}
                    onOpenProjectFile={() => projectInputRef.current?.click()}
                    onSaveProjectFile={() => void handleSaveProject()}
                    onOpenStudyLock={openStudyLockDialog}
                    onToggleTheme={() => setThemeMode(theme === "light" ? "dark" : "light")}
                    onOpenCommandPalette={() => setShowCommandPalette(true)}
                    onOpenEngineCert={() => setShowEngineCert(true)}
                  />
                )}
              </div>
            ))
          : (["File", "Data", "Calc", "Stat", "Graph", "View", "Help"] as const).map((menu) => (
          <div className="menu-item-wrap" key={menu}>
            <button
              className={`menu-trigger ${openMenu === menu ? "active" : ""}`}
              onClick={(e) => {
                setCalcSubmenu(null);
                setStatSubmenu(null);
                setGraphFlyout(null);
                const r = rectOf(e.currentTarget);
                setOpenMenu((cur) => {
                  if (cur === menu) {
                    setMenuAnchorRect(null);
                    return null;
                  }
                  setMenuAnchorRect(r);
                  return menu;
                });
              }}
            >
              {menu}
            </button>

            {openMenu === menu && menu === "File" && menuAnchorRect && (
              <ViewportFlyout
                align="below"
                anchorRect={menuAnchorRect}
                minWidth={245}
                zIndex={100}
                className="menu-dropdown"
              >
                <button
                  className="menu-entry"
                  onClick={() => {
                    const ws = createEmptyWorksheet(1);
                    setWorksheets([ws]);
                    setActiveWsId(ws.id);
                    setOutputs([]);
                    setPinnedIds([]);
                    setStudyLock({ locked: false, analystName: "", partNumber: "", lockedAtUtc: "" });
                    setWorkspaceProject(createBlankWorkspaceProject());
                    setIsDirty(false);
                    setOpenMenu(null);
                    setStatusMsg("Created new blank project.");
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="file-new" category="File" /></span>
                    <span>New Project</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    projectInputRef.current?.click();
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="file-open" category="File" /></span>
                    <span>Open Project (.qlab / .qprj)...</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    handleSaveProject();
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="file-save" category="File" /></span>
                    <span>Save Project (.qlab)</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    if (guardStudyLock("import a worksheet")) return;
                    fileInputRef.current?.click();
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="file-ws" category="File" /></span>
                    <span>Open Worksheet (CSV / Excel)...</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={openStudyLockDialog}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot">
                      {studyLock.locked ? <Lock size={13} /> : <Unlock size={13} />}
                    </span>
                    <span>
                      {studyLock.locked
                        ? "Study Lock / Sign-Off (Locked)..."
                        : "Finalize / Lock Study (Read-Only)..."}
                    </span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    openExportStudio();
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="file-export" category="File" /></span>
                    <span>Export Report (Word / Excel / HTML / PDF)...</span>
                  </span>
                </button>
              </ViewportFlyout>
            )}

            {openMenu === menu && menu === "Data" && menuAnchorRect && (
              <ViewportFlyout
                align="below"
                anchorRect={menuAnchorRect}
                minWidth={245}
                zIndex={100}
                className="menu-dropdown"
              >
                <button className="menu-entry" onClick={() => openWsTool("data-stack")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-stack" category="Data" /></span>
                    <span>Stack Columns...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-unstack")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-unstack" category="Data" /></span>
                    <span>Unstack Columns...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-sort")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-sort" category="Data" /></span>
                    <span>Sort Worksheet (Multi-Level)...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-subset")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-subset" category="Data" /></span>
                    <span>Subset / Filter Worksheet...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-split")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-split" category="Data" /></span>
                    <span>Split Worksheet by Group...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-recode")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-recode" category="Data" /></span>
                    <span>Recode Values...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-transpose")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-stack" category="Data" /></span>
                    <span>Transpose Columns...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-rank")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-sort" category="Data" /></span>
                    <span>Rank...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-concat")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-stack" category="Data" /></span>
                    <span>Concatenate...</span>
                  </span>
                </button>
                <button className="menu-entry" onClick={() => openWsTool("data-datetime-extract")}>
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-recode" category="Data" /></span>
                    <span>Date/Time Extract...</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    handleAddWorksheet();
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-new-ws" category="Data" /></span>
                    <span>New Blank Worksheet</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    const cleared = createEmptyWorksheet(1);
                    cleared.id = activeWs.id;
                    cleared.name = activeWs.name;
                    handleUpdateWorksheet(cleared);
                    setOpenMenu(null);
                    setStatusMsg(`Cleared ${activeWs.name}.`);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-clear-ws" category="Data" /></span>
                    <span>Clear Active Worksheet</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  disabled={worksheets.length <= 1}
                  onClick={() => {
                    handleDeleteWorksheet(activeWs.id);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="data-delete-ws" category="Data" /></span>
                    <span>Delete Active Worksheet</span>
                  </span>
                </button>
              </ViewportFlyout>
            )}

            {openMenu === menu && menu === "Calc" && menuAnchorRect && (
              <>
                <ViewportFlyout
                  align="below"
                  anchorRect={menuAnchorRect}
                  minWidth={235}
                  zIndex={100}
                  className="menu-dropdown"
                  onScroll={() => setCalcSubmenu(null)}
                >
                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-expression")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-expression" category="Calc" /></span>
                      <span>Calculator...</span>
                    </span>
                  </button>
                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-col-stats")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-col-stats" category="Calc" /></span>
                      <span>Column Statistics...</span>
                    </span>
                  </button>
                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-row-stats")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-row-stats" category="Calc" /></span>
                      <span>Row Statistics...</span>
                    </span>
                  </button>
                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-standardize")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-standardize" category="Calc" /></span>
                      <span>Standardize...</span>
                    </span>
                  </button>
                  <div className="menu-divider" />

                  <button
                    className={`menu-entry ${calcSubmenu?.key === "patterned" ? "active" : ""}`}
                    onMouseEnter={(e) => setCalcSubmenu({ key: "patterned", rect: rectOf(e.currentTarget) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalcSubmenu({ key: "patterned", rect: rectOf(e.currentTarget) });
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-patterned" category="Calc" /></span>
                      <span>Make Patterned Data</span>
                    </span>
                    <span className="menu-arrow">▶</span>
                  </button>

                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-mesh")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-mesh" category="Calc" /></span>
                      <span>Make Mesh Data...</span>
                    </span>
                  </button>
                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-indicator")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-indicator" category="Calc" /></span>
                      <span>Make Indicator Variables...</span>
                    </span>
                  </button>
                  <div className="menu-divider" />

                  <button
                    className="menu-entry"
                    onMouseEnter={() => setCalcSubmenu(null)}
                    onClick={() => openWsTool("calc-set-base")}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-set-base" category="Calc" /></span>
                      <span>Set Base...{calcSeed !== null ? ` (${calcSeed})` : ""}</span>
                    </span>
                  </button>

                  <button
                    className={`menu-entry ${calcSubmenu?.key === "random" ? "active" : ""}`}
                    onMouseEnter={(e) => setCalcSubmenu({ key: "random", rect: rectOf(e.currentTarget) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalcSubmenu({ key: "random", rect: rectOf(e.currentTarget) });
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-random" category="Calc" /></span>
                      <span>Random Data</span>
                    </span>
                    <span className="menu-arrow">▶</span>
                  </button>

                  <button
                    className={`menu-entry ${calcSubmenu?.key === "resampling" ? "active" : ""}`}
                    onMouseEnter={(e) => setCalcSubmenu({ key: "resampling", rect: rectOf(e.currentTarget) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalcSubmenu({ key: "resampling", rect: rectOf(e.currentTarget) });
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-resampling" category="Calc" /></span>
                      <span>Resampling</span>
                    </span>
                    <span className="menu-arrow">▶</span>
                  </button>

                  <button
                    className={`menu-entry ${calcSubmenu?.key === "prob" ? "active" : ""}`}
                    onMouseEnter={(e) => setCalcSubmenu({ key: "prob", rect: rectOf(e.currentTarget) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalcSubmenu({ key: "prob", rect: rectOf(e.currentTarget) });
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-prob-dist" category="Calc" /></span>
                      <span>Probability Distributions</span>
                    </span>
                    <span className="menu-arrow">▶</span>
                  </button>

                  <div className="menu-divider" />

                  <button
                    className={`menu-entry ${calcSubmenu?.key === "matrices" ? "active" : ""}`}
                    onMouseEnter={(e) => setCalcSubmenu({ key: "matrices", rect: rectOf(e.currentTarget) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCalcSubmenu({ key: "matrices", rect: rectOf(e.currentTarget) });
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ToolMiniIcon id="calc-matrices" category="Calc" /></span>
                      <span>Matrices</span>
                    </span>
                    <span className="menu-arrow">▶</span>
                  </button>
                </ViewportFlyout>

                {calcSubmenu && (
                  <ViewportFlyout
                    anchorRect={calcSubmenu.rect}
                    minWidth={calcSubmenu.key === "resampling" ? 280 : 265}
                    zIndex={140}
                  >
                    {calcSubmenu.key === "patterned" &&
                      PATTERNED_MENU_ITEMS.map((it, idx) => (
                        <React.Fragment key={it.id}>
                          {idx === 3 && <div className="menu-divider" />}
                          <button className="menu-entry" onClick={() => openWsTool(it.id)}>
                            <span className="menu-item-content">
                              <span className="menu-icon-slot"><ToolMiniIcon id={it.id} category="Calc" /></span>
                              <span>{it.label}</span>
                            </span>
                          </button>
                        </React.Fragment>
                      ))}
                    {calcSubmenu.key === "random" && (
                      <>
                        <button className="menu-entry" onClick={() => openWsTool("calc-sample-columns")}>
                          <span className="menu-item-content">
                            <span className="menu-icon-slot"><ToolMiniIcon id="calc-sample-columns" category="Calc" /></span>
                            <span>Sample From Columns...</span>
                          </span>
                        </button>
                        <div className="menu-divider" />
                        {CALC_DISTRIBUTIONS.map((d, idx) => {
                          const prev = CALC_DISTRIBUTIONS[idx - 1];
                          const needDiv = prev && prev.group !== d.group;
                          return (
                            <React.Fragment key={d.key}>
                              {needDiv && <div className="menu-divider" />}
                              <button
                                className="menu-entry"
                                onClick={() => openWsTool(`calc-random-${d.key}` as CalcToolId)}
                              >
                                <span className="menu-item-content">
                                  <span className="menu-icon-slot"><ToolMiniIcon id={`calc-random-${d.key}`} category="Calc" /></span>
                                  <span>{d.label}...</span>
                                </span>
                              </button>
                            </React.Fragment>
                          );
                        })}
                      </>
                    )}
                    {calcSubmenu.key === "resampling" &&
                      RESAMPLING_MENU_ITEMS.map((it, idx) => (
                        <React.Fragment key={it.id}>
                          {idx === 2 && <div className="menu-divider" />}
                          <button className="menu-entry" onClick={() => openWsTool(it.id)}>
                            <span className="menu-item-content">
                              <span className="menu-icon-slot"><ToolMiniIcon id={it.id} category="Calc" /></span>
                              <span>{it.label}</span>
                            </span>
                          </button>
                        </React.Fragment>
                      ))}
                    {calcSubmenu.key === "prob" && (
                      <>
                        <button
                          className="menu-entry"
                          onClick={() => openGraph("prob-dist", false, "prob-single")}
                        >
                          <span className="menu-item-content">
                            <span className="menu-icon-slot"><ToolMiniIcon id="prob-dist" category="Graph" /></span>
                            <span>Distribution Plot (View Single)...</span>
                          </span>
                        </button>
                        <div className="menu-divider" />
                        {PROB_DISTRIBUTIONS.map((d, idx) => {
                          const prev = PROB_DISTRIBUTIONS[idx - 1];
                          const needDiv = prev && prev.group !== d.group;
                          return (
                            <React.Fragment key={d.key}>
                              {needDiv && <div className="menu-divider" />}
                              <button
                                className="menu-entry"
                                onClick={() => openWsTool(`calc-prob-${d.key}` as CalcToolId)}
                              >
                                <span className="menu-item-content">
                                  <span className="menu-icon-slot"><ToolMiniIcon id={`calc-prob-${d.key}`} category="Calc" /></span>
                                  <span>{d.label}...</span>
                                </span>
                              </button>
                            </React.Fragment>
                          );
                        })}
                      </>
                    )}
                    {calcSubmenu.key === "matrices" &&
                      MATRIX_MENU_ITEMS.map((it) => (
                        <button key={it.id} className="menu-entry" onClick={() => openWsTool(it.id)}>
                          <span className="menu-item-content">
                            <span className="menu-icon-slot"><ToolMiniIcon id={it.id} category="Calc" /></span>
                            <span>{it.label}</span>
                          </span>
                        </button>
                      ))}
                  </ViewportFlyout>
                )}
              </>
            )}

            {openMenu === menu && menu === "Stat" && menuAnchorRect && (() => {
              const activeStatCat = statSubmenu
                ? STAT_CATEGORIES.find((c) => c.name === statSubmenu.name) ?? null
                : null;
              return (
                <>
                  <ViewportFlyout
                    align="below"
                    anchorRect={menuAnchorRect}
                    minWidth={228}
                    zIndex={100}
                    className="menu-dropdown"
                    onScroll={() => setStatSubmenu(null)}
                  >
                    {STAT_CATEGORIES.map((cat) => (
                      <button
                        key={cat.name}
                        className={`menu-entry ${statSubmenu?.name === cat.name ? "active" : ""}`}
                        onMouseEnter={(e) => setStatSubmenu({ name: cat.name, rect: rectOf(e.currentTarget) })}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStatSubmenu({ name: cat.name, rect: rectOf(e.currentTarget) });
                        }}
                      >
                        <span className="menu-item-content">
                          <span className="menu-icon-slot">
                            <CategoryMiniIcon category={cat.name} />
                          </span>
                          <span>{cat.name}</span>
                        </span>
                        <span className="menu-arrow">▶</span>
                      </button>
                    ))}
                  </ViewportFlyout>
                  {statSubmenu && activeStatCat && (
                    <ViewportFlyout anchorRect={statSubmenu.rect} minWidth={265} zIndex={140}>
                      {activeStatCat.items.map((item, idx) =>
                        item.kind === "divider" ? (
                          <div key={idx} className="menu-divider" />
                        ) : (
                          <button
                            key={item.id}
                            className="menu-entry"
                            onClick={() =>
                              item.kind === "tool" ? openTool(item.id) : openWsTool(item.id)
                            }
                          >
                            <span className="menu-item-content">
                              <span className="menu-icon-slot">
                                <ToolMiniIcon id={item.id} category={activeStatCat.name} />
                              </span>
                              <span>{item.label}</span>
                            </span>
                          </button>
                        )
                      )}
                    </ViewportFlyout>
                  )}
                </>
              );
            })()}

            {openMenu === menu && menu === "Graph" && menuAnchorRect && (() => {
              const flyoutItem = graphFlyout
                ? GRAPH_MENU_GROUPS.flatMap((g) => g.items).find((x) => x.id === graphFlyout.id) ?? null
                : null;
              const flyoutVariations = flyoutItem ? getVariationsForChart(flyoutItem.id) : [];
              return (
                <>
                  <ViewportFlyout
                    align="below"
                    anchorRect={menuAnchorRect}
                    minWidth={270}
                    zIndex={100}
                    className="menu-dropdown graph-menu-dropdown"
                    onScroll={() => setGraphFlyout(null)}
                  >
                    <button
                      className="menu-entry"
                      onMouseEnter={() => setGraphFlyout(null)}
                      onClick={() => openGraph("scatter")}
                    >
                      <span className="menu-item-content" style={{ fontWeight: 600 }}>
                        <span className="menu-icon-slot">
                          <ToolMiniIcon id="graph-builder" category="Graph" />
                        </span>
                        <span>Graph Builder (Interactive)...</span>
                      </span>
                    </button>
                    {GRAPH_MENU_GROUPS.map((grp) => (
                      <React.Fragment key={grp.group}>
                        <div className="menu-divider" />
                        <div className="graph-menu-section-hdr">
                          <span className="menu-icon-slot">
                            <CategoryMiniIcon category={grp.group} />
                          </span>
                          <span>{grp.group}</span>
                        </div>
                        {grp.items.map((it) => {
                          const vars = getVariationsForChart(it.id);
                          const hasSub = vars.length > 0;
                          return (
                            <button
                              key={it.id}
                              className={`menu-entry ${graphFlyout?.id === it.id ? "active" : ""}`}
                              onMouseEnter={(e) => {
                                if (hasSub) {
                                  setGraphFlyout({ id: it.id, rect: rectOf(e.currentTarget) });
                                } else {
                                  setGraphFlyout(null);
                                }
                              }}
                              onClick={() => {
                                if (hasSub) {
                                  setOpenMenu(null);
                                  setMenuAnchorRect(null);
                                  setGraphFlyout(null);
                                  setPendingGraphPicker(it.id);
                                } else {
                                  openGraph(it.id);
                                }
                              }}
                            >
                              <span className="menu-item-content">
                                <span className="menu-icon-slot">
                                  <ToolMiniIcon id={it.id} category={grp.group} />
                                </span>
                                <span>{it.label}...</span>
                              </span>
                              {hasSub && <span className="menu-arrow">▶</span>}
                            </button>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </ViewportFlyout>
                  {graphFlyout && flyoutItem && flyoutVariations.length > 0 && (
                    <ViewportFlyout anchorRect={graphFlyout.rect} minWidth={255} zIndex={140}>
                      {flyoutVariations.map((v) => (
                        <button
                          key={v.id}
                          className="menu-entry"
                          onClick={() => openGraph(flyoutItem.id, false, v.id)}
                          title={v.sub}
                        >
                          <span className="menu-item-content">
                            <span className="menu-icon-slot">
                              <ToolMiniIcon id={flyoutItem.id} category="Graph" />
                            </span>
                            <span>{v.title}...</span>
                          </span>
                        </button>
                      ))}
                    </ViewportFlyout>
                  )}
                </>
              );
            })()}

            {openMenu === menu && menu === "View" && menuAnchorRect && (
              <ViewportFlyout
                align="below"
                anchorRect={menuAnchorRect}
                minWidth={245}
                zIndex={100}
                className="menu-dropdown"
              >
                <button
                  className="menu-entry"
                  onClick={() => {
                    setThemeMode(theme === "light" ? "dark" : "light");
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="view-theme" category="View" /></span>
                    <span>Switch to {theme === "light" ? "Dark" : "Light"} Theme</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOutputPct(56);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="view-split" category="View" /></span>
                    <span>Split View (56 / 44)</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOutputPct(84);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="view-expand-charts" category="View" /></span>
                    <span>Expand Chart / Output Area</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOutputPct(20);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="view-expand-data" category="View" /></span>
                    <span>Expand Bottom Worksheet</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setShowNavigator((s) => !s);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="view-navigator" category="View" /></span>
                    <span>{showNavigator ? "Hide Navigator Pane" : "Show Navigator Pane"}</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  onClick={() => {
                    setShowCmdPane((s) => !s);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ToolMiniIcon id="calc-expression" category="Calc" /></span>
                    <span>{showCmdPane ? "✓ Command Line and History" : "Command Line and History"}</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setPopoutTools((v) => !v);
                    setOpenMenu(null);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ExternalLink size={13} /></span>
                    <span>{popoutTools ? "✓ Open Tools in Separate Windows" : "Open Tools in Separate Windows"}</span>
                  </span>
                </button>
                {window.pywebview?.api?.cascade_windows && (
                  <button
                    className="menu-entry"
                    onClick={() => {
                      setOpenMenu(null);
                      void window.pywebview?.api?.cascade_windows?.();
                    }}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><ExternalLink size={13} /></span>
                      <span>Cascade Open Tool Windows</span>
                    </span>
                  </button>
                )}
              </ViewportFlyout>
            )}

            {openMenu === menu && menu === "Help" && menuAnchorRect && (
              <ViewportFlyout
                align="below"
                anchorRect={menuAnchorRect}
                minWidth={245}
                zIndex={100}
                className="menu-dropdown"
              >
                <div className="menu-section-hdr" style={{ padding: "4px 10px", fontSize: 10.5, fontWeight: 700, color: "var(--mt-muted)", textTransform: "uppercase" }}>
                  Sample Datasets
                </div>
                {SAMPLE_DATASETS.map((ds) => (
                  <button
                    key={ds.id}
                    className="menu-entry"
                    onClick={() => {
                      setOpenMenu(null);
                      handleLoadSampleDataset(ds.id);
                    }}
                    title={ds.subtitle}
                  >
                    <span className="menu-item-content">
                      <span className="menu-icon-slot"><FlaskConical size={13} /></span>
                      <span>{ds.label}</span>
                    </span>
                  </button>
                ))}
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    setShowCommandPalette(true);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><Search size={13} /></span>
                    <span>Command Palette (Ctrl+K)</span>
                  </span>
                </button>
                <div className="menu-divider" />
                <button
                  className="menu-entry"
                  onClick={() => {
                    setOpenMenu(null);
                    setShowEngineCert(true);
                  }}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><ShieldCheck size={13} /></span>
                    <span>Statistical Engine Validation Certificate...</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  disabled={validationExporting}
                  onClick={() => void handleExportValidationPackage("pdf")}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><FileText size={13} /></span>
                    <span>Export IATF/QMS Validation Package (PDF)...</span>
                  </span>
                </button>
                <button
                  className="menu-entry"
                  disabled={validationExporting}
                  onClick={() => void handleExportValidationPackage("json")}
                >
                  <span className="menu-item-content">
                    <span className="menu-icon-slot"><Database size={13} /></span>
                    <span>Export IATF/QMS Validation Package (JSON)...</span>
                  </span>
                </button>
              </ViewportFlyout>
            )}
          </div>
        ))}

        <div className="menu-bar-right">
          <div className="ws-mode-switch" role="tablist" aria-label="Studio Mode Switch">
            <button
              type="button"
              role="tab"
              aria-selected={appMode === "stat"}
              className={appMode === "stat" ? "active" : ""}
              onClick={() => {
                setAppMode("stat");
                setOpenMenu(null);
                setOpenWsMenu(null);
                setMenuAnchorRect(null);
                setStatusMsg("Stat Studio ready — Enter, paste, or import CSV/Excel data.");
              }}
            >
              Stat Studio
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={appMode === "workspace"}
              className={appMode === "workspace" ? "active" : ""}
              onClick={() => {
                setAppMode("workspace");
                setOpenMenu(null);
                setOpenWsMenu(null);
                setMenuAnchorRect(null);
                setStatusMsg("Workspace ready — Interactive Flowcharts, VSM, RCA & 136 Templates.");
              }}
            >
              Workspace
            </button>
          </div>
          {appMode === "stat" && (
            <button
              type="button"
              className={`tool-btn compact chrome-pill-btn ${showNavigator ? "active-subtle" : ""}`}
              onClick={() => setShowNavigator((s) => !s)}
              title={showNavigator ? "Hide Project Navigator" : "Show Project Navigator"}
            >
              <PanelLeft size={12} />
              <span>Navigator</span>
            </button>
          )}

          <button
            className="tool-btn cmdk-trigger"
            onClick={() => setShowCommandPalette(true)}
            title="Quick Search Any Tool (Ctrl+K)"
          >
            <Search size={13} />
            <span>Search tools...</span>
            <kbd>Ctrl+K</kbd>
          </button>

          <div className="theme-picker-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              className="tool-btn compact chrome-pill-btn"
              title="Theme & Accent Picker (Daylight Studio / Midnight Observatory)"
              onClick={() => {
                setOpenMenu(null);
                setShowThemePicker((s) => !s);
              }}
            >
              {theme === "light" ? <Sun size={13} /> : <Moon size={13} />}
              <span>{theme === "light" ? "Day" : "Night"}</span>
              <span className="theme-accent-dot" />
              <Palette size={12} />
            </button>
            {showThemePicker && (
              <div className="theme-picker-popover">
                <div className="theme-picker-title">Appearance Mode</div>
                <div className="theme-mode-seg">
                  <button
                    type="button"
                    className={`theme-mode-btn ${themeMode === "light" ? "active" : ""}`}
                    onClick={() => setThemeMode("light")}
                  >
                    <Sun size={12} /> Day
                  </button>
                  <button
                    type="button"
                    className={`theme-mode-btn ${themeMode === "dark" ? "active" : ""}`}
                    onClick={() => setThemeMode("dark")}
                  >
                    <Moon size={12} /> Night
                  </button>
                  <button
                    type="button"
                    className={`theme-mode-btn ${themeMode === "system" ? "active" : ""}`}
                    onClick={() => setThemeMode("system")}
                  >
                    <Monitor size={12} /> System
                  </button>
                </div>
                <div className="theme-picker-title">Accent Personality</div>
                <div className="accent-swatch-grid">
                  {ACCENT_PRESETS.map((ac) => (
                    <button
                      key={ac.id}
                      type="button"
                      className={`accent-swatch-btn ${accentPreset === ac.id ? "active" : ""}`}
                      onClick={() => setAccentPreset(ac.id)}
                    >
                      <span
                        className="accent-swatch-circle"
                        style={{ background: theme === "dark" ? ac.darkHex : ac.lightHex }}
                      />
                      <span>{ac.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {appMode === "stat" && (
            <button
              className={`tool-btn compact chrome-pill-btn ${pinnedIds.length > 0 ? "basket-has-items" : ""}`}
              onClick={() => openExportStudio()}
              title="Report Basket — Export PDF / Word / Excel"
            >
              <Pin size={12} />
              <span>Basket</span>
              <span className="toolbar-badge">{pinnedIds.length}</span>
            </button>
          )}

          <button
            type="button"
            className="tool-btn compact chrome-pill-btn"
            style={
              studyLock.locked
                ? {
                    background: "rgba(245, 158, 11, 0.16)",
                    borderColor: "rgba(217, 119, 6, 0.55)",
                    color: "#b45309",
                    fontWeight: 600,
                  }
                : undefined
            }
            onClick={openStudyLockDialog}
            title={
              studyLock.locked
                ? `Study Locked (Read-Only) • Part: ${studyLock.partNumber} • Analyst: ${studyLock.analystName} • UTC: ${studyLock.lockedAtUtc}`
                : "Finalize & Lock Study (Read-Only) for PPAP / IATF 16949"
            }
          >
            {studyLock.locked ? <Lock size={12} /> : <Unlock size={12} />}
            <span>{studyLock.locked ? "Locked" : "Lock Study"}</span>
          </button>

          <button
            type="button"
            className={`engine-shield-pill ${validationStatus.verified && engineReady ? "verified" : "pending"}`}
            onClick={() => setShowEngineCert(true)}
            title={
              validationStatus.verified
                ? `Validated build ${validationStatus.build_id} • SHA256 ${validationStatus.short_hash}`
                : "Inspect Statistical Engine Validation Status"
            }
          >
            <ShieldCheck size={13} />
            <span>{engineReady ? (validationStatus.verified ? "VALIDATED" : "ENGINE") : "BOOTING"}</span>
          </button>
        </div>
      </div>

      {/* 3-Pane Workspace or Minitab Workspace Suite */}
      {appMode === "workspace" ? (
        <div className="workspace">
          <Suspense fallback={<div style={{ padding: 28, fontSize: 13 }}>Loading SixSigma Workspace Studio...</div>}>
            <WorkspaceApp
              project={workspaceProject}
              onChange={(nextProj) => {
                setWorkspaceProject(nextProj);
                setIsDirty(true);
              }}
              worksheets={worksheets}
              statOutputs={outputs}
              studyLock={studyLock}
              theme={theme}
              menuCommand={wsMenuCommand}
              onCatalogLoaded={setWsCatalog}
              onStatus={setStatusMsg}
              onLaunchStatStudioTool={(toolId) => {
                setAppMode("stat");
                openTool(toolId as AnalysisToolId);
              }}
            />
          </Suspense>
        </div>
      ) : (
      <div className="workspace">
        {showNavigator && (
          <>
            <div className="navigator-pane no-print" style={{ width: navWidth }}>
              <div className="pane-header">
                <span>Project Navigator</span>
                <span style={{ fontSize: 11, fontWeight: 500 }}>{worksheets.length} ws • {outputs.length} out</span>
              </div>
              <div className="nav-tree">
                {/* Datasets */}
                <div className="nav-section">
                  <button
                    type="button"
                    className="nav-group-title"
                    aria-expanded={!navCollapsed.datasets}
                    onClick={() => setNavCollapsed((p) => ({ ...p, datasets: !p.datasets }))}
                    title={navCollapsed.datasets ? "Expand Datasets" : "Minimize Datasets"}
                  >
                    <span>{navCollapsed.datasets ? "▸" : "▾"} DATASETS</span>
                    <span className="nav-group-count">({worksheets.length})</span>
                  </button>
                  {!navCollapsed.datasets &&
                    worksheets.map((ws) => (
                      <div
                        key={ws.id}
                        className={`nav-node nav-node-row ${activeWs.id === ws.id ? "active" : ""}`}
                        onClick={() => setActiveWsId(ws.id)}
                      >
                        <Database size={12} style={{ flexShrink: 0, opacity: 0.75 }} />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                          {ws.name}
                        </span>
                        {worksheets.length > 1 && (
                          <button
                            type="button"
                            className="nav-del-btn"
                            title={`Delete ${ws.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteWorksheet(ws.id);
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                </div>

                {/* Recent Analyses */}
                <div className="nav-section">
                  <button
                    type="button"
                    className="nav-group-title"
                    aria-expanded={!navCollapsed.analyses}
                    onClick={() => setNavCollapsed((p) => ({ ...p, analyses: !p.analyses }))}
                    title={navCollapsed.analyses ? "Expand Recent Analyses" : "Minimize Recent Analyses"}
                  >
                    <span>{navCollapsed.analyses ? "▸" : "▾"} RECENT ANALYSES</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <span
                        role="button"
                        tabIndex={0}
                        title="Sort Outputs (Oldest / Newest / Name)"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNavOutputSort((s) => (s === "oldest" ? "newest" : s === "newest" ? "name" : "oldest"));
                        }}
                        style={{ fontSize: 10, padding: "1px 5px", borderRadius: 4, border: "1px solid var(--mt-border)", background: "var(--mt-surface)" }}
                      >
                        {navOutputSort === "oldest" ? "↑" : navOutputSort === "newest" ? "↓" : "A-Z"}
                      </span>
                      <span className="nav-group-count">({outputs.length})</span>
                    </span>
                  </button>
                  {!navCollapsed.analyses && (
                    outputs.length === 0 ? (
                      <div style={{ padding: "5px 14px", fontSize: 11.5, color: "var(--mt-muted)" }}>
                        No analyses run yet. Press Ctrl+K to launch any tool.
                      </div>
                    ) : (
                      Array.from(new Set(outputs.map((o) => o.worksheetName))).map((wsName) => (
                        <div key={wsName} style={{ marginBottom: 4 }}>
                          <div className="nav-sub-ws">{wsName}</div>
                          {[...outputs]
                            .filter((o) => o.worksheetName === wsName)
                            .sort((a, b) =>
                              navOutputSort === "newest"
                                ? -1
                                : navOutputSort === "name"
                                  ? a.title.localeCompare(b.title)
                                  : 0
                            )
                            .map((o) => (
                              <button
                                key={o.id}
                                title={o.title}
                                className={`nav-node ${activeOutputId === o.id ? "active" : ""}`}
                                onClick={() => {
                                  if (o.worksheetId && o.worksheetId !== activeWs.id) {
                                    setActiveWsId(o.worksheetId);
                                  }
                                  setActiveOutputId(o.id);
                                  setTimeout(() => {
                                    document
                                      .getElementById(`output-${o.id}`)
                                      ?.scrollIntoView({ behavior: "smooth" });
                                  }, 50);
                                }}
                              >
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                                  {o.title}
                                </span>
                                {pinnedIds.includes(o.id) && <Pin size={10} style={{ color: "var(--mt-accent)", flexShrink: 0 }} />}
                              </button>
                            ))}
                        </div>
                      ))
                    )
                  )}
                </div>

                {/* Saved Report Basket */}
                <div className="nav-section">
                  <button
                    type="button"
                    className="nav-group-title"
                    aria-expanded={!navCollapsed.basket}
                    onClick={() => setNavCollapsed((p) => ({ ...p, basket: !p.basket }))}
                    title={navCollapsed.basket ? "Expand Report Basket" : "Minimize Report Basket"}
                  >
                    <span>{navCollapsed.basket ? "▸" : "▾"} REPORT BASKET</span>
                    <span className="nav-group-count">({pinnedIds.length})</span>
                  </button>
                  {!navCollapsed.basket && (
                    pinnedIds.length === 0 ? (
                      <div style={{ padding: "5px 14px", fontSize: 11.5, color: "var(--mt-muted)" }}>
                        Click "Pin to Report" on cards to build a report.
                      </div>
                    ) : (
                      <>
                        {pinnedIds
                          .map((id) => outputs.find((o) => o.id === id))
                          .filter((o): o is OutputItem => Boolean(o))
                          .map((o) => (
                            <button
                              key={`pin-${o.id}`}
                              className="nav-node"
                              onClick={() => {
                                if (o.worksheetId && o.worksheetId !== activeWs.id) {
                                  setActiveWsId(o.worksheetId);
                                }
                                setActiveOutputId(o.id);
                                setTimeout(() => {
                                  document.getElementById(`output-${o.id}`)?.scrollIntoView({ behavior: "smooth" });
                                }, 50);
                              }}
                            >
                              <Pin size={11} style={{ color: "var(--mt-accent)", flexShrink: 0 }} />
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {o.title}
                              </span>
                            </button>
                          ))}
                        <div style={{ padding: "6px 12px" }}>
                          <button
                            className="btn-primary"
                            style={{ width: "100%", padding: "5px 8px", fontSize: 11.5 }}
                            onClick={() => openExportStudio()}
                          >
                            Open Report Studio ({pinnedIds.length})
                          </button>
                        </div>
                      </>
                    )
                  )}
                </div>
              </div>
            </div>
            <div
              className="splitter-v no-print"
              onMouseDown={startResizeNav}
              onDoubleClick={() => setNavWidth(240)}
              title="Drag to resize Navigator (double-click to reset)"
            >
              <div className="splitter-grip-v" />
            </div>
          </>
        )}

        <div className="right-stack" ref={rightStackRef}>
          <div
            className="output-pane"
            style={{ flex: `0 0 ${outputPct}%` }}
          >
            <div className="pane-header no-print">
              <span>
                Output — {activeWs.name} ({activeOutputs.length}
                {outputs.length > activeOutputs.length ? ` / ${outputs.length} total` : ""} • {Math.round(outputPct)}%)
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  className="tool-btn compact"
                  onClick={() => setOutputPct(84)}
                  title="Expand Chart / Output Area"
                >
                  <Maximize2 size={11} /> Expand Charts
                </button>
                <button
                  className="tool-btn compact"
                  onClick={() => setOutputPct(56)}
                  title="Balanced 56 / 44 Split"
                >
                  Split
                </button>
                <button
                  className="tool-btn compact"
                  onClick={() => setOutputPct(22)}
                  title="Expand Bottom Worksheet Area"
                >
                  <Minimize2 size={11} /> Expand Data
                </button>
                {activeOutputs.length > 0 && (
                  <button
                    className="tool-btn compact"
                    disabled={studyLock.locked}
                    title={studyLock.locked ? "Study is locked (Read-Only)" : `Clear outputs for ${activeWs.name}`}
                    onClick={() => {
                      if (guardStudyLock("clear session output")) return;
                      const removedIds = new Set(activeOutputs.map((o) => o.id));
                      setOutputs((prev) => prev.filter((o) => !removedIds.has(o.id)));
                      setPinnedIds((prev) => prev.filter((id) => !removedIds.has(id)));
                      setStatusMsg(`Cleared ${removedIds.size} output(s) for ${activeWs.name}.`);
                    }}
                  >
                    Clear Sheet Output
                  </button>
                )}
              </div>
            </div>
            <div className="output-scroll session-scroll-area">
              {studyLock.locked && (
                <div
                  className="report-cert-banner"
                  style={{
                    background: "rgba(245, 158, 11, 0.12)",
                    borderColor: "rgba(217, 119, 6, 0.45)",
                    color: "#92400e",
                    justifyContent: "space-between",
                    marginBottom: 12,
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Lock size={14} />
                    <strong>STUDY FINALIZED (READ-ONLY)</strong>
                    <span>• Part / Char ID: <b>{studyLock.partNumber || "—"}</b></span>
                    <span>• Analyst: <b>{studyLock.analystName || "—"}</b></span>
                    <span>• Signed UTC: <code>{studyLock.lockedAtUtc || "—"}</code></span>
                  </span>
                  <button type="button" className="tool-btn compact" onClick={openStudyLockDialog}>
                    Manage Lock...
                  </button>
                </div>
              )}
              {activeOutputs.length === 0 ? (
                <div className="welcome-launchpad">
                  <div className="welcome-hero">
                    <img src="/logo.svg" alt="Six Sigma" className="welcome-hero-logo" />
                    <div className="welcome-hero-copy">
                      <div className="welcome-eyebrow">
                        <Sparkles size={12} /> Statistical Quality &amp; Six Sigma Workspace
                      </div>
                      <h2 className="welcome-title">Welcome to Six Sigma Studio</h2>
                      <p className="welcome-sub">
                        Import Excel or CSV data, paste directly into the worksheet grid below, or launch any validated analysis tool.
                      </p>
                    </div>
                  </div>
                  <div className="launchpad-grid">
                    <button type="button" className="launchpad-card" onClick={() => fileInputRef.current?.click()}>
                      <span className="launchpad-icon badge-emerald"><FileSpreadsheet size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Import Excel / CSV Data</strong>
                        <span>Multi-sheet Excel preview &amp; type auto-detection</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                    <button type="button" className="launchpad-card" onClick={() => handleLoadSampleDataset("six-sigma")}>
                      <span className="launchpad-icon badge-indigo"><FlaskConical size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Load Sample Dataset Library (5 Studies)</strong>
                        <span>Six Sigma, Gage R&amp;R, Multi-Pareto, 2³ DOE &amp; Weibull (via Help menu)</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                    <button type="button" className="launchpad-card" onClick={() => openTool("capability-normal")}>
                      <span className="launchpad-icon badge-teal"><CheckCircle2 size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Run Process Capability (Cpk)</strong>
                        <span>Normal &amp; Box-Cox histograms, Cp/Cpk/Pp/Ppk &amp; PPM</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                    <button type="button" className="launchpad-card" onClick={() => openGraph("scatter")}>
                      <span className="launchpad-icon badge-sky"><BarChart2 size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Build Interactive Chart</strong>
                        <span>{GRAPH_MENU_GROUPS.reduce((s, g) => s + g.items.length, 0)} publication graphs with 300/600 DPI HD export</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                    <button type="button" className="launchpad-card" onClick={() => openTool("gage-rr")}>
                      <span className="launchpad-icon badge-violet"><Target size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Gage R&amp;R Study</strong>
                        <span>AIAG Crossed ANOVA, %Study Var &amp; 6-panel diagnostics</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                    <button type="button" className="launchpad-card" onClick={() => setShowCommandPalette(true)}>
                      <span className="launchpad-icon badge-amber"><BookOpen size={18} /></span>
                      <div className="launchpad-text">
                        <strong>Open Command Palette (Ctrl+K)</strong>
                        <span>Instant keyboard jump to 60+ tools &amp; graphs</span>
                      </div>
                      <ArrowRight size={14} className="launchpad-arrow" />
                    </button>
                  </div>
                </div>
              ) : (
                activeOutputs.map((item) => (
                  <OutputCard
                    key={item.id}
                    item={item}
                    readOnly={studyLock.locked}
                    isPinned={pinnedIds.includes(item.id)}
                    onTogglePin={handleTogglePin}
                    onDelete={handleDeleteOutput}
                    onUpdateNotes={handleUpdateOutputNotes}
                    onStatus={setStatusMsg}
                  />
                ))
              )}
            </div>
          </div>

          <div
            className="splitter-h no-print"
            onMouseDown={startResizeOutput}
            onDoubleClick={() => setOutputPct(56)}
            title="Drag to resize Chart Area / Bottom Worksheet (double-click to reset)"
          >
            <div className="splitter-grip-h" />
          </div>

          <div
            className="bottom-ws-wrap no-print"
            style={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}
          >
            <WorksheetGrid
              worksheets={worksheets}
              activeWorksheetId={activeWs.id}
              canUndo={(wsHistory[activeWs.id]?.past.length ?? 0) > 0}
              canRedo={(wsHistory[activeWs.id]?.future.length ?? 0) > 0}
              readOnly={studyLock.locked}
              onUndo={handleUndoWs}
              onRedo={handleRedoWs}
              onSelectWorksheet={setActiveWsId}
              onAddWorksheet={handleAddWorksheet}
              onUpdateWorksheet={handleUpdateWorksheet}
              onRenameWorksheet={handleRenameWorksheet}
              onDuplicateWorksheet={handleDuplicateWorksheet}
              onMoveWorksheet={handleMoveWorksheet}
              onDeleteWorksheet={handleDeleteWorksheet}
              onStatus={setStatusMsg}
            />
          </div>
          <MtbCommandPane
            isOpen={showCmdPane}
            history={mtbHistory}
            onExecute={executeMtbCommand}
            onClearHistory={() => setMtbHistory([])}
            onClose={() => setShowCmdPane(false)}
          />
        </div>
      </div>
      )}

      <div className="status-bar no-print">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {!engineReady && (
            <span className="engine-init-pill">
              <span className="engine-init-dot" />
              Initializing statistical engine...
            </span>
          )}
          <span>{statusMsg}</span>
          {appMode === "stat" && deletedWsUndo && (
            <button
              type="button"
              className="tool-btn compact"
              onClick={handleUndoDeleteWorksheet}
              style={{ padding: "1px 7px", fontSize: 11 }}
            >
              Undo Delete ({deletedWsUndo.ws.name})
            </button>
          )}
        </span>
        {appMode === "workspace" ? (
          <span>
            {isDirty ? "Unsaved • " : ""}
            {workspaceProject.projectName} • {workspaceProject.toolsOnly ? "TOOLS-ONLY" : workspaceProject.roadmapId.toUpperCase()} • {workspaceProject.items.length} workspace {workspaceProject.items.length === 1 ? "tool" : "tools"}
          </span>
        ) : (
          <span>
            {calcSeed !== null ? `RNG Base: ${calcSeed} (Session) • ` : ""}
            {isDirty ? "Unsaved • " : ""}
            {activeWs.name} • {populatedRowCount} populated rows × {activeWs.columns.length} cols
          </span>
        )}
      </div>

      <Suspense fallback={null}>
        {activeTool && (
          <AnalysisDialog
            toolId={activeTool}
            worksheet={activeWs}
            onClose={() => setActiveTool(null)}
            onResult={handleResult}
            onStoreColumns={handleStoreColumns}
            onPopoutWindow={() => {
              const id = activeTool;
              void popoutToolWindow("analysis", { toolId: id }).then((ok) => {
                if (ok) setActiveTool(null);
              });
            }}
          />
        )}

        {activeWsTool && (
          activeWsTool.startsWith("calc-") ? (
            <CalcToolDialog
              toolId={activeWsTool as CalcToolId}
              worksheet={activeWs}
              calcSeed={calcSeed}
              readOnly={studyLock.locked}
              onSetCalcSeed={setCalcSeed}
              onClose={() => setActiveWsTool(null)}
              onUpdateWorksheet={handleUpdateWorksheet}
              onAddOutput={handleResult}
              onStatus={setStatusMsg}
              onPopoutWindow={() => {
                const id = activeWsTool;
                void popoutToolWindow("worksheet-tool", { wsToolId: id }).then((ok) => {
                  if (ok) setActiveWsTool(null);
                });
              }}
            />
          ) : (
            <WorksheetToolDialog
              toolId={activeWsTool}
              worksheet={activeWs}
              onClose={() => setActiveWsTool(null)}
              onUpdateWorksheet={handleUpdateWorksheet}
              onAddPopulatedWorksheet={handleAddPopulatedWorksheet}
              onStatus={setStatusMsg}
              onPopoutWindow={() => {
                const id = activeWsTool;
                void popoutToolWindow("worksheet-tool", { wsToolId: id }).then((ok) => {
                  if (ok) setActiveWsTool(null);
                });
              }}
            />
          )
        )}

        {showExportDialog && (
          <ExportDialog
            outputs={outputs}
            pinnedIds={pinnedIds}
            worksheets={worksheets}
            studyLock={studyLock}
            reportTitle={reportMeta.reportTitle}
            author={reportMeta.author}
            projectNotes={reportMeta.projectNotes}
            onChangeMetadata={(meta) => {
              setReportMeta(meta);
              setIsDirty(true);
            }}
            onTogglePin={handleTogglePin}
            onClose={() => setShowExportDialog(false)}
            onStatus={setStatusMsg}
            onPopoutWindow={() => {
              void popoutToolWindow("export").then((ok) => {
                if (ok) setShowExportDialog(false);
              });
            }}
          />
        )}

        {pendingGraphPicker && (
          <GraphVariationPickerModal
            chartType={pendingGraphPicker}
            onSelect={(ct, v) => {
              setPendingGraphPicker(null);
              openGraph(ct, false, v);
            }}
            onClose={() => setPendingGraphPicker(null)}
          />
        )}

        {showGraphBuilder && (
          <GraphBuilderDialog
            isOpen={showGraphBuilder}
            initialType={graphInitialType}
            initialVariation={graphInitialVariation}
            onClose={() => setShowGraphBuilder(false)}
            columns={activeWs.columns}
            onAddOutput={(title, spec) =>
              handleResult(title, "graph-builder", spec as unknown as Record<string, unknown>)
            }
            onPopoutWindow={() => {
              const ct = graphInitialType;
              const cv = graphInitialVariation;
              void popoutToolWindow("graph-builder", { chartType: ct, chartVariation: cv }).then((ok) => {
                if (ok) setShowGraphBuilder(false);
              });
            }}
          />
        )}

        {pendingImportFile && (
          <ImportPreviewDialog
            file={pendingImportFile}
            onClose={() => setPendingImportFile(null)}
            onImportSheets={handleConfirmImportSheets}
            onStatus={setStatusMsg}
          />
        )}
      </Suspense>

      {showCommandPalette && (
        <CommandPalette
          actions={paletteActions}
          onClose={() => setShowCommandPalette(false)}
        />
      )}

      {showEngineCert && (
        <div className="modal-backdrop" onClick={() => setShowEngineCert(false)}>
          <div className="mt-dialog" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="mt-dialog-header">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <ShieldCheck size={16} style={{ color: "var(--mt-accent)" }} />
                Statistical Engine Validation Certificate
              </span>
              <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={() => setShowEngineCert(false)}>
                ✕
              </button>
            </div>
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div className={`report-cert-banner ${validationStatus.verified ? "ok" : "warn"}`} style={{ margin: 0 }}>
                <ShieldCheck size={16} />
                <span>
                  {validationStatus.verified
                    ? "Validated build: the engine code is unchanged since the checks below passed."
                    : validationStatus.status_label ?? "Validation manifest missing or engine modified."}
                </span>
              </div>
              <table className="mt-table" style={{ minWidth: "100%", margin: 0 }}>
                <tbody>
                  <tr><td>Build ID</td><td><code>{validationStatus.build_id}</code></td></tr>
                  <tr><td>Engine SHA-256</td><td><code>{validationStatus.short_hash}</code></td></tr>
                  <tr><td>NIST StRD accuracy</td><td>{validationStatus.nist_passed} / {validationStatus.nist_total} datasets passed (LRE thresholds by difficulty)</td></tr>
                  <tr><td>Hand-calculated reference cases</td><td>{validationStatus.reference_passed} / {validationStatus.reference_total} passed (tolerance {validationStatus.tolerance})</td></tr>
                  <tr><td>Automated tests</td><td>{validationStatus.pytest_passed} passed</td></tr>
                </tbody>
              </table>
            </div>
            <div className="mt-dialog-footer" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn-secondary"
                  disabled={validationExporting}
                  onClick={() => void handleExportValidationPackage("json")}
                >
                  Export JSON
                </button>
                <button
                  className="btn-secondary"
                  disabled={validationExporting}
                  onClick={() => void handleExportValidationPackage("pdf")}
                >
                  Export IATF PDF Certificate
                </button>
              </div>
              <button className="btn-primary" onClick={() => setShowEngineCert(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {showStudyLockModal && (
        <div className="modal-backdrop" onClick={() => setShowStudyLockModal(false)}>
          <div className="mt-dialog" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="mt-dialog-header">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                {studyLock.locked ? (
                  <Lock size={16} style={{ color: "#d97706" }} />
                ) : (
                  <Unlock size={16} style={{ color: "var(--mt-accent)" }} />
                )}
                {studyLock.locked ? "Study Finalized (Read-Only)" : "Finalize & Lock Study (Read-Only)"}
              </span>
              <button
                className="btn-secondary"
                style={{ padding: "2px 8px" }}
                onClick={() => setShowStudyLockModal(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: 12.5, color: "var(--mt-muted)", lineHeight: 1.5 }}>
                {studyLock.locked
                  ? "This .qlab study is currently locked against worksheet edits, note changes, or card deletion for PPAP / IATF 16949 traceability."
                  : "Sign off and lock all worksheets and output cards as Read-Only inside this .qlab project so completed PPAP Capability or Gage R&R studies cannot be accidentally altered."}
              </div>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600 }}>
                <span>Analyst Name *</span>
                <input
                  type="text"
                  value={lockAnalystDraft}
                  readOnly={studyLock.locked}
                  placeholder="e.g., Jane Doe (Lead SQE)"
                  onChange={(e) => setLockAnalystDraft(e.target.value)}
                  style={{
                    padding: "7px 10px",
                    borderRadius: 6,
                    border: "1px solid var(--mt-border)",
                    background: "var(--mt-bg)",
                    color: "var(--mt-text)",
                    fontSize: 13,
                  }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600 }}>
                <span>Part Number / Characteristic ID *</span>
                <input
                  type="text"
                  value={lockPartDraft}
                  readOnly={studyLock.locked}
                  placeholder="e.g., PN-44201-REV-C / Bore Diameter Cpk"
                  onChange={(e) => setLockPartDraft(e.target.value)}
                  style={{
                    padding: "7px 10px",
                    borderRadius: 6,
                    border: "1px solid var(--mt-border)",
                    background: "var(--mt-bg)",
                    color: "var(--mt-text)",
                    fontSize: 13,
                  }}
                />
              </label>
              <div style={{ fontSize: 12, color: "var(--mt-muted)" }}>
                <strong>UTC Sign-Off Timestamp:</strong>{" "}
                <code>
                  {studyLock.locked && studyLock.lockedAtUtc
                    ? studyLock.lockedAtUtc
                    : "Stamped automatically on Lock (UTC ISO-8601)"}
                </code>
              </div>
            </div>
            <div className="mt-dialog-footer" style={{ justifyContent: "space-between" }}>
              <button className="btn-secondary" onClick={() => setShowStudyLockModal(false)}>
                Cancel
              </button>
              {studyLock.locked ? (
                <button
                  className="btn-primary"
                  style={{ background: "#d97706", borderColor: "#b45309" }}
                  onClick={() => {
                    setStudyLock((prev) => ({ ...prev, locked: false }));
                    setIsDirty(true);
                    setShowStudyLockModal(false);
                    setStatusMsg("Study unlocked for editing. Save .qlab to persist unlock state.");
                  }}
                >
                  Unlock Study for Editing
                </button>
              ) : (
                <button
                  className="btn-primary"
                  disabled={!lockAnalystDraft.trim() || !lockPartDraft.trim()}
                  onClick={() => {
                    const analyst = lockAnalystDraft.trim();
                    const part = lockPartDraft.trim();
                    if (!analyst || !part) return;
                    const utc = new Date().toISOString();
                    setStudyLock({
                      locked: true,
                      analystName: analyst,
                      partNumber: part,
                      lockedAtUtc: utc,
                    });
                    setIsDirty(true);
                    setShowStudyLockModal(false);
                    setStatusMsg(`Study finalized & locked (Read-Only) for ${part} by ${analyst} at ${utc}.`);
                  }}
                >
                  Lock Study (Read-Only)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showClosePrompt && (
        <div className="modal-backdrop" onClick={() => setShowClosePrompt(false)}>
          <div className="mt-dialog" style={{ width: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="mt-dialog-header">
              <span>Save Changes Before Closing?</span>
              <button
                className="btn-secondary"
                style={{ padding: "2px 8px" }}
                onClick={() => setShowClosePrompt(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: "16px 18px", fontSize: 13, lineHeight: 1.5 }}>
              You have unsaved worksheet data, analysis outputs, or notes in the current project.
              Would you like to save your project (<code>.qprj</code>) before exiting?
            </div>
            <div className="mt-dialog-footer" style={{ justifyContent: "space-between" }}>
              <button className="btn-secondary" onClick={() => setShowClosePrompt(false)}>
                Cancel
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn-secondary"
                  onClick={async () => {
                    setShowClosePrompt(false);
                    await window.pywebview?.api?.force_close?.();
                  }}
                >
                  Don&apos;t Save
                </button>
                <button
                  className="btn-primary"
                  onClick={async () => {
                    const saved = await handleSaveProject();
                    if (saved) {
                      setShowClosePrompt(false);
                      await window.pywebview?.api?.force_close?.();
                    }
                  }}
                >
                  Save &amp; Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
