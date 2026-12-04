import React, { useState } from "react";
import { AnalysisToolId, WorksheetColumn, formatColumnDisplay } from "../types/minitab";
import {
  NELSON_K_DEFAULTS,
  NELSON_RULES_DEFAULT,
  SubDialogButtonDef,
  SubDialogKey,
  getToolSubDialogDef,
  resetSubDialogSection,
} from "../utils/toolSubdialogs";

interface Props {
  toolId: AnalysisToolId;
  toolTitle: string;
  activeBtn: SubDialogButtonDef;
  subState: Record<string, any>;
  populatedCols: WorksheetColumn[];
  onApply: (nextState: Record<string, any>) => void;
  onClose: () => void;
}

const DESC_STAT_OPTIONS: { id: string; label: string }[] = [
  { id: "n", label: "N nonmissing" },
  { id: "n_missing", label: "N missing" },
  { id: "mean", label: "Mean" },
  { id: "se_mean", label: "SE of mean" },
  { id: "stdev", label: "Standard deviation" },
  { id: "variance", label: "Variance" },
  { id: "coef_var", label: "Coefficient of variation" },
  { id: "minimum", label: "Minimum" },
  { id: "q1", label: "First quartile (Q1)" },
  { id: "median", label: "Median" },
  { id: "q3", label: "Third quartile (Q3)" },
  { id: "maximum", label: "Maximum" },
  { id: "iqr", label: "Interquartile range (IQR)" },
  { id: "total_sum", label: "Sum" },
  { id: "skewness", label: "Skewness" },
  { id: "kurtosis", label: "Kurtosis" },
];

const NELSON_RULE_LABELS: { id: number; desc: string; unit: string }[] = [
  { id: 1, desc: "1 point > K standard deviations from center line", unit: "σ" },
  { id: 2, desc: "K points in a row on same side of center line", unit: "pts" },
  { id: 3, desc: "K points in a row, all increasing or decreasing", unit: "pts" },
  { id: 4, desc: "K points in a row, alternating up and down", unit: "pts" },
  { id: 5, desc: "K out of K+1 points > 2σ from center line (same side)", unit: "pts" },
  { id: 6, desc: "K out of K+1 points > 1σ from center line (same side)", unit: "pts" },
  { id: 7, desc: "K points in a row within 1σ of center line (either side)", unit: "pts" },
  { id: 8, desc: "K points in a row > 1σ from center line (either side)", unit: "pts" },
];

const TAB_LABELS: Record<SubDialogKey, string> = {
  statistics: "Statistics",
  options: "Parameters / Options",
  estimate: "Estimate",
  transform: "Transform",
  comparisons: "Comparisons",
  terms: "Terms",
  stepwise: "Stepwise",
  graphs: "Graphs",
  tests: "Tests",
  stages: "Stages",
  storage: "Storage",
  results: "Results",
  data_options: "Data Options",
  chart_options: "Options",
};

export const SubDialogModal: React.FC<Props> = ({
  toolId,
  toolTitle,
  activeBtn,
  subState,
  populatedCols,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<Record<string, any>>(() =>
    JSON.parse(JSON.stringify(subState))
  );
  const [activeTab, setActiveTab] = useState<SubDialogKey>(
    activeBtn.tabs && activeBtn.tabs.length > 0 ? activeBtn.tabs[0] : activeBtn.key
  );

  const def = getToolSubDialogDef(toolId);

  const setField = (key: string, val: any) =>
    setDraft((prev) => ({ ...prev, [key]: val }));

  const toggleArrItem = (key: string, item: string | number) => {
    setDraft((prev) => {
      const cur: any[] = Array.isArray(prev[key]) ? prev[key] : [];
      const exists = cur.includes(item);
      return {
        ...prev,
        [key]: exists ? cur.filter((x) => x !== item) : [...cur, item],
      };
    });
  };

  const handleReset = () => {
    setDraft((prev) => resetSubDialogSection(toolId, activeBtn, prev));
  };

  const renderStatisticsTab = () => {
    const selected: string[] = Array.isArray(draft.descStats) ? draft.descStats : [];
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Select Statistics to Display in Session Output:</div>
        <div className="subdialog-check-grid">
          {DESC_STAT_OPTIONS.map((opt) => (
            <label key={opt.id} className="subdialog-check">
              <input
                type="checkbox"
                checked={selected.includes(opt.id)}
                onChange={() => toggleArrItem("descStats", opt.id)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </div>
    );
  };

  const renderTransformTab = () => {
    const tx = draft.transform ?? "none";
    const bcMode = draft.boxcoxMode ?? "optimal";
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Data Transformation Method</div>
        <div className="subdialog-radio-stack">
          <label className="subdialog-check">
            <input
              type="radio"
              name="tx-mode"
              checked={tx === "none"}
              onChange={() => setField("transform", "none")}
            />
            <span>No transformation (Use original data)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="radio"
              name="tx-mode"
              checked={tx === "boxcox"}
              onChange={() => setField("transform", "boxcox")}
            />
            <span>Box-Cox power transformation (requires values &gt; 0)</span>
          </label>
          {tx === "boxcox" && (
            <div className="subdialog-indent">
              <label className="subdialog-check">
                <input
                  type="radio"
                  name="bc-mode"
                  checked={bcMode === "optimal"}
                  onChange={() => setField("boxcoxMode", "optimal")}
                />
                <span>Use optimal λ (MLE estimate)</span>
              </label>
              <label className="subdialog-check">
                <input
                  type="radio"
                  name="bc-mode"
                  checked={bcMode === "lambda_0"}
                  onChange={() => setField("boxcoxMode", "lambda_0")}
                />
                <span>λ = 0 (Natural log)</span>
              </label>
              <label className="subdialog-check">
                <input
                  type="radio"
                  name="bc-mode"
                  checked={bcMode === "lambda_0.5"}
                  onChange={() => setField("boxcoxMode", "lambda_0.5")}
                />
                <span>λ = 0.5 (Square root)</span>
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <label className="subdialog-check">
                  <input
                    type="radio"
                    name="bc-mode"
                    checked={bcMode === "custom"}
                    onChange={() => setField("boxcoxMode", "custom")}
                  />
                  <span>Other λ:</span>
                </label>
                <input
                  className="mt-input"
                  style={{ width: 90 }}
                  disabled={bcMode !== "custom"}
                  value={draft.boxcoxLambda ?? ""}
                  placeholder="e.g. 0.05"
                  onChange={(e) => setField("boxcoxLambda", e.target.value)}
                />
              </div>
            </div>
          )}
          {!toolId.endsWith("-chart") && (
            <label className="subdialog-check">
              <input
                type="radio"
                name="tx-mode"
                checked={tx === "johnson"}
                onChange={() => setField("transform", "johnson")}
              />
              <span>Johnson transformation (SB / SL / SU — handles zero &amp; negative values)</span>
            </label>
          )}
        </div>
      </div>
    );
  };

  const renderEstimateTab = () => {
    if (toolId.startsWith("rel-")) {
      return (
        <div className="subdialog-section">
          <div className="subdialog-subtitle">Reliability / Survival Parameter Estimation</div>
          {toolId === "rel-cox" && (
            <div className="field-row">
              <label>Method for Tied Event Times:</label>
              <select
                className="mt-select"
                value={draft.coxTies ?? "breslow"}
                onChange={(e) => setField("coxTies", e.target.value)}
              >
                <option value="breslow">Breslow (default)</option>
                <option value="efron">Efron</option>
              </select>
            </div>
          )}
          {(toolId === "rel-life-regression" || toolId === "rel-alt" || toolId === "rel-warranty") && (
            <div className="field-row">
              <label>Assumed Life Distribution:</label>
              <select
                className="mt-select"
                value={draft.lifeDist ?? "weibull"}
                onChange={(e) => setField("lifeDist", e.target.value)}
              >
                <option value="weibull">Weibull</option>
                <option value="lognormal">Lognormal</option>
                <option value="exponential">Exponential</option>
              </select>
            </div>
          )}
          {toolId === "rel-alt" && (
            <div className="field-row">
              <label>Acceleration Stress Relationship:</label>
              <select
                className="mt-select"
                value={draft.altRel ?? "arrhenius"}
                onChange={(e) => setField("altRel", e.target.value)}
              >
                <option value="arrhenius">Arrhenius (°C)</option>
                <option value="power">Inverse Power (ln Stress)</option>
                <option value="linear">Linear</option>
              </select>
            </div>
          )}
          {toolId === "rel-weibull" && (
            <div style={{ fontSize: 12, color: "var(--mt-muted)" }}>
              Maximum Likelihood Estimation (MLE) with right-censoring and Anderson-Darling goodness-of-fit.
            </div>
          )}
        </div>
      );
    }

    const isImrOrTw = toolId === "imr-chart" || toolId === "ewma-chart" || toolId === "cusum-chart";
    const isCap = toolId === "capability-normal" || toolId === "capability-sixpack";
    const estVal = draft.estimateMethod ?? (isCap ? "default" : isImrOrTw ? "avg_mr" : "rbar");

    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Method for Estimating Within-Subgroup Standard Deviation (σ)</div>
        {isCap ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="subdialog-box">
              <div style={{ fontWeight: 600, fontSize: 11.5, marginBottom: 6 }}>Subgroup Size &gt; 1:</div>
              {[
                ["default", "Default (Pooled standard deviation)"],
                ["rbar", "Rbar (Average Range / d2)"],
                ["sbar", "Sbar (Average StDev / c4)"],
                ["pooled", "Pooled standard deviation"],
              ].map(([val, lbl]) => (
                <label key={val} className="subdialog-check">
                  <input
                    type="radio"
                    name="cap-est"
                    checked={estVal === val}
                    onChange={() => setField("estimateMethod", val)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <div className="subdialog-box">
              <div style={{ fontWeight: 600, fontSize: 11.5, marginBottom: 6 }}>Subgroup Size = 1 (Individuals):</div>
              {[
                ["avg_mr", "Average moving range (MRbar / d2)"],
                ["med_mr", "Median moving range (Med MR / 0.954)"],
                ["mssd", "Square root of MSSD"],
              ].map(([val, lbl]) => (
                <label key={val} className="subdialog-check">
                  <input
                    type="radio"
                    name="cap-est"
                    checked={estVal === val}
                    onChange={() => setField("estimateMethod", val)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className="subdialog-radio-stack">
            {(isImrOrTw
              ? [
                  ["avg_mr", "Average moving range (MRbar / d2) — default"],
                  ["med_mr", "Median moving range"],
                  ...(toolId === "imr-chart" ? [["mssd", "Square root of MSSD"]] : [["stdev", "Sample standard deviation (S)"]]),
                ]
              : [
                  ["rbar", "Rbar (Average Range / d2)"],
                  ["sbar", "Sbar (Average StDev / c4)"],
                  ["pooled", "Pooled standard deviation (Xbar-S default)"],
                ]
            ).map(([val, lbl]) => (
              <label key={val} className="subdialog-check">
                <input
                  type="radio"
                  name="spc-est"
                  checked={estVal === val}
                  onChange={() => setField("estimateMethod", val)}
                />
                <span>{lbl}</span>
              </label>
            ))}
          </div>
        )}

        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {toolId === "imr-chart" && (
            <div className="field-row">
              <label>Length of Moving Range:</label>
              <input
                className="mt-input"
                value={draft.mrLength ?? "2"}
                onChange={(e) => setField("mrLength", e.target.value)}
              />
            </div>
          )}
          {(toolId === "imr-chart" || toolId === "xbar-r-chart" || toolId === "xbar-s-chart") && (
            <div className="field-row">
              <label>Omit points/subgroups (e.g. 1, 5):</label>
              <input
                className="mt-input"
                value={draft.omitPoints ?? ""}
                placeholder="1-based indices"
                onChange={(e) => setField("omitPoints", e.target.value)}
              />
            </div>
          )}
        </div>

        {!toolId.startsWith("rel-") && toolId !== "ewma-chart" && toolId !== "cusum-chart" && (
          <label className="subdialog-check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={draft.useUnbiasing !== false}
              onChange={(e) => setField("useUnbiasing", e.target.checked)}
            />
            <span>Use unbiasing constants for Within StDev (c4, d2, d4)</span>
          </label>
        )}
        {isCap && (
          <label className="subdialog-check" style={{ marginTop: 6 }}>
            <input
              type="checkbox"
              checked={Boolean(draft.unbiasOverall)}
              onChange={(e) => setField("unbiasOverall", e.target.checked)}
            />
            <span>Apply c4(N) unbiasing to Overall StDev (default: off, sample ddof=1)</span>
          </label>
        )}
      </div>
    );
  };

  const renderTermsTab = () => (
    <div className="subdialog-section">
      <div className="subdialog-subtitle">Model Terms Specification</div>
      {toolId === "regression" && (
        <div className="subdialog-radio-stack">
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={Boolean(draft.includeInteractions)}
              onChange={(e) => setField("includeInteractions", e.target.checked)}
            />
            <span>Include 2-way interaction terms (Xi * Xj)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={Boolean(draft.includeSquares)}
              onChange={(e) => setField("includeSquares", e.target.checked)}
            />
            <span>Include quadratic / squared terms (Xi * Xi)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={draft.enforceHierarchy !== false}
              onChange={(e) => setField("enforceHierarchy", e.target.checked)}
            />
            <span>Enforce model hierarchy for stepwise &amp; interactions</span>
          </label>
        </div>
      )}
      {(toolId === "glm" || toolId === "manova") && (
        <label className="subdialog-check">
          <input
            type="checkbox"
            checked={draft.glmInter === "yes"}
            onChange={(e) => setField("glmInter", e.target.checked ? "yes" : "no")}
          />
          <span>Include 2-Way Factor Interactions (Type III Adjusted SS)</span>
        </label>
      )}
      {toolId === "doe-analyze" && (
        <div className="subdialog-radio-stack">
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={draft.doeInteractions !== false}
              onChange={(e) => setField("doeInteractions", e.target.checked)}
            />
            <span>2-Way Interactions (AB, AC, BC...)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={Boolean(draft.doeSquares)}
              onChange={(e) => setField("doeSquares", e.target.checked)}
            />
            <span>Quadratic / Squared Terms (RSM: AA, BB...)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={Boolean(draft.doe3Way)}
              onChange={(e) => setField("doe3Way", e.target.checked)}
            />
            <span>3-Way Interactions (ABC...)</span>
          </label>
        </div>
      )}
      {toolId === "doe-analyze-mixture" && (
        <div className="field-row">
          <label>Scheffé Canonical Model Order:</label>
          <select
            className="mt-select"
            value={draft.mixModel ?? "quadratic"}
            onChange={(e) => setField("mixModel", e.target.value)}
          >
            <option value="linear">Linear</option>
            <option value="quadratic">Quadratic</option>
            <option value="special-cubic">Special Cubic</option>
            <option value="full-cubic">Full Cubic</option>
          </select>
        </div>
      )}
    </div>
  );

  const renderStepwiseTab = () => {
    const method = draft.stepwiseMethod ?? "none";
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Automated Model Selection</div>
        <div className="field-row">
          <label>Method:</label>
          <select
            className="mt-select"
            value={method}
            onChange={(e) => setField("stepwiseMethod", e.target.value)}
          >
            <option value="none">None (Fit all selected terms)</option>
            <option value="stepwise">Stepwise (Forward &amp; Backward)</option>
            <option value="forward">Forward Selection</option>
            <option value="backward">Backward Elimination</option>
          </select>
        </div>
        {method !== "none" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
            <div className="field-row">
              <label>Alpha to enter:</label>
              <input
                className="mt-input"
                value={draft.alphaEnter ?? "0.15"}
                onChange={(e) => setField("alphaEnter", e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Alpha to remove:</label>
              <input
                className="mt-input"
                value={draft.alphaRemove ?? "0.15"}
                onChange={(e) => setField("alphaRemove", e.target.value)}
              />
            </div>
            {toolId === "regression" && (
              <div className="field-row">
                <label>Selection Criterion:</label>
                <select
                  className="mt-select"
                  value={draft.stepwiseCriterion ?? "pvalue"}
                  onChange={(e) => setField("stepwiseCriterion", e.target.value)}
                >
                  <option value="pvalue">P-value (default)</option>
                  <option value="aicc">Corrected AIC (AICc)</option>
                  <option value="bic">Bayesian Information Criterion (BIC)</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderComparisonsTab = () => {
    const comps: string[] = Array.isArray(draft.comparisons) ? draft.comparisons : ["tukey"];
    const eqVar = draft.assumeEqualVar !== false;
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Multiple Comparison Procedures (Post-Hoc Tests)</div>
        <div className="subdialog-radio-stack">
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={comps.includes("tukey")}
              onChange={() => toggleArrItem("comparisons", "tukey")}
            />
            <span>Tukey (Simultaneous 95% CIs — controls family error rate)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={comps.includes("fisher")}
              onChange={() => toggleArrItem("comparisons", "fisher")}
            />
            <span>Fisher (Individual LSD pairwise comparisons)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={comps.includes("dunnett")}
              onChange={() => toggleArrItem("comparisons", "dunnett")}
            />
            <span>Dunnett (Compare treatment levels against a Control group)</span>
          </label>
          {comps.includes("dunnett") && (
            <div className="subdialog-indent">
              <div className="field-row">
                <label>Control group level (blank = first level):</label>
                <input
                  className="mt-input"
                  value={draft.controlLevel ?? ""}
                  placeholder="Exact factor level label"
                  onChange={(e) => setField("controlLevel", e.target.value)}
                />
              </div>
            </div>
          )}
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={comps.includes("hsu")}
              onChange={() => toggleArrItem("comparisons", "hsu")}
            />
            <span>Hsu&apos;s MCB (Multiple Comparisons with the Best)</span>
          </label>
          <label className="subdialog-check">
            <input
              type="checkbox"
              checked={comps.includes("games_howell")}
              onChange={() => toggleArrItem("comparisons", "games_howell")}
            />
            <span>
              Games-Howell (Does not assume equal variances{!eqVar ? " — Recommended for Welch" : ""})
            </span>
          </label>
        </div>
      </div>
    );
  };

  const renderTestsTab = () => {
    const enabled: number[] = Array.isArray(draft.enabledTests) ? draft.enabledTests : [...NELSON_RULES_DEFAULT];
    const kMap: Record<number, number> = { ...NELSON_K_DEFAULTS, ...(draft.nelsonK ?? {}) };
    const isAttr =
      toolId === "p-chart" ||
      toolId === "np-chart" ||
      toolId === "c-chart" ||
      toolId === "u-chart" ||
      toolId === "laney-attribute";
    const visibleRules = isAttr ? NELSON_RULE_LABELS.slice(0, 4) : NELSON_RULE_LABELS;

    return (
      <div className="subdialog-section">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span className="subdialog-subtitle" style={{ marginBottom: 0 }}>
            Tests for Special Causes (Nelson Rules)
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "2px 8px", fontSize: 11 }}
              onClick={() => setField("enabledTests", visibleRules.map((r) => r.id))}
            >
              Enable All
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "2px 8px", fontSize: 11 }}
              onClick={() => setField("enabledTests", [1])}
            >
              Test 1 Only
            </button>
          </div>
        </div>
        <div className="subdialog-tests-list">
          {visibleRules.map((r) => (
            <div key={r.id} className="subdialog-test-row">
              <label className="subdialog-check" style={{ flex: 1 }}>
                <input
                  type="checkbox"
                  checked={enabled.includes(r.id)}
                  onChange={() => toggleArrItem("enabledTests", r.id)}
                />
                <span>
                  <strong>Test {r.id}:</strong> {r.desc}
                </span>
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ fontSize: 11, color: "var(--mt-muted)" }}>K =</span>
                <input
                  className="mt-input"
                  style={{ width: 54, padding: "2px 6px" }}
                  value={kMap[r.id]}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setField("nelsonK", {
                      ...kMap,
                      [r.id]: Number.isFinite(num) && e.target.value.trim() !== "" ? num : NELSON_K_DEFAULTS[r.id],
                    });
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderStagesTab = () => (
    <div className="subdialog-section">
      <div className="subdialog-subtitle">Control Chart Stages (Phase / Historical Boundaries)</div>
      <div className="field-row">
        <label>Define stages with this categorical/date column (blank = single stage):</label>
        <select
          className="mt-select"
          value={draft.stageCol ?? ""}
          onChange={(e) => setField("stageCol", e.target.value)}
        >
          <option value="">-- None (Single Stage) --</option>
          {populatedCols.map((c) => (
            <option key={c.id} value={c.id}>
              {formatColumnDisplay(c)}
            </option>
          ))}
        </select>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--mt-muted)", marginTop: 6 }}>
        When a stage column is specified, Six Sigma calculates separate Center Lines (CL), Control Limits (UCL/LCL),
        and Nelson rule violations for each contiguous stage period.
      </div>
    </div>
  );

  const renderStorageTab = () => {
    const opts = def.storageOptions ?? [];
    const chosen: string[] = Array.isArray(draft.storage) ? draft.storage : [];
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Store Output Columns into Active Worksheet</div>
        {opts.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--mt-muted)" }}>
            No worksheet storage variables apply to this analysis.
          </div>
        ) : (
          <div className="subdialog-check-grid">
            {opts.map((opt) => (
              <label key={opt.id} className="subdialog-check">
                <input
                  type="checkbox"
                  checked={chosen.includes(opt.id)}
                  onChange={() => toggleArrItem("storage", opt.id)}
                />
                <span>
                  {opt.label}{" "}
                  <code style={{ fontSize: 10.5, opacity: 0.75 }}>({opt.colPrefix})</code>
                </span>
              </label>
            ))}
          </div>
        )}
        <div style={{ fontSize: 11, color: "var(--mt-muted)", marginTop: 10 }}>
          Selected vectors are written directly into the next empty columns of the active worksheet when you click OK.
        </div>
      </div>
    );
  };

  const renderGraphsTab = () => {
    const toggles: { key: string; label: string }[] = [];
    if (toolId === "descriptive") {
      toggles.push(
        { key: "graphHistogram", label: "Histogram of data" },
        { key: "graphHistNormal", label: "Histogram with normal curve" },
        { key: "graphIndividual", label: "Individual value plot" },
        { key: "graphBoxplot", label: "Boxplot of data" }
      );
    } else if (
      toolId === "one-sample-z" ||
      toolId === "one-sample-t" ||
      toolId === "paired-t" ||
      toolId === "variance-1sample" ||
      toolId === "wilcoxon" ||
      toolId === "sign-test"
    ) {
      toggles.push(
        { key: "graphHistogram", label: "Histogram of data" },
        { key: "graphIndividual", label: "Individual value plot" },
        { key: "graphBoxplot", label: "Boxplot of data" }
      );
    } else if (toolId === "two-sample-t" || toolId === "mann-whitney") {
      toggles.push(
        { key: "graphIndividual", label: "Individual value plot" },
        { key: "graphBoxplot", label: "Boxplot of data" }
      );
    } else if (toolId === "one-way-anova") {
      toggles.push(
        { key: "graphInterval", label: "Interval plot of group means" },
        { key: "graphBoxplot", label: "Boxplot of data" },
        { key: "graphIndividual", label: "Individual value plot" }
      );
    } else if (toolId === "regression") {
      toggles.push({ key: "showResidualPlots", label: "Display Residual Diagnostic Plots (4-in-1)" });
    } else if (toolId === "fitted-line") {
      toggles.push(
        { key: "showCI", label: "Display confidence interval" },
        { key: "showPI", label: "Display prediction interval" },
        { key: "showResidualPlots", label: "Display Residual Diagnostic Plots (4-in-1)" }
      );
    } else if (toolId === "doe-analyze") {
      toggles.push(
        { key: "showPareto", label: "Pareto Chart of Standardized Effects" },
        { key: "showMainEffects", label: "Main Effects Plot" },
        { key: "showResidualPlots", label: "Residual Diagnostic Plots" }
      );
    } else if (toolId === "probability-plot") {
      toggles.push({ key: "showConfidenceBands", label: "Show 95% Pointwise Confidence Interval Bands" });
    } else if (toolId === "correlation") {
      toggles.push({ key: "graphMatrix", label: "Correlation Matrix Heatmap" });
    } else if (toolId === "variance-2sample") {
      toggles.push(
        { key: "graphSummary", label: "Test Comparison Plot" },
        { key: "graphBoxplot", label: "Boxplot" }
      );
    } else {
      toggles.push({ key: "showPlots", label: "Display Analytical & Diagnostic Graphs" });
    }

    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">Graphical Output Selection</div>
        <div className="subdialog-radio-stack">
          {toggles.map((t) => (
            <label key={t.key} className="subdialog-check">
              <input
                type="checkbox"
                checked={Boolean(draft[t.key])}
                onChange={(e) => setField(t.key, e.target.checked)}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
        {(toolId === "regression" || toolId === "one-way-anova") && (
          <div style={{ marginTop: 10 }}>
            <div className="field-row">
              <label>Residual Plot Layout:</label>
              <select
                className="mt-select"
                value={draft.residualPlotMode ?? "four_in_one"}
                onChange={(e) => setField("residualPlotMode", e.target.value)}
              >
                <option value="four_in_one">Four in one (standard)</option>
                <option value="hist_norm">Normal Probability &amp; Histogram only</option>
                <option value="fits_order">Residuals vs Fits &amp; Order only</option>
              </select>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderOptionsTab = () => {
    return (
      <div className="subdialog-section">
        <div className="subdialog-subtitle">{toolTitle} — Analysis Options</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {"confidence" in draft && (
            <div className="field-row">
              <label>Confidence level (%):</label>
              <input
                className="mt-input"
                value={draft.confidence ?? "95"}
                onChange={(e) => setField("confidence", e.target.value)}
              />
            </div>
          )}
          {"alpha" in draft && (
            <div className="field-row">
              <label>Significance level (α):</label>
              <input
                className="mt-input"
                value={draft.alpha ?? "0.05"}
                onChange={(e) => setField("alpha", e.target.value)}
              />
            </div>
          )}
          {"alternative" in draft && (
            <div className="field-row">
              <label>Alternative hypothesis:</label>
              <select
                className="mt-select"
                value={draft.alternative ?? "two-sided"}
                onChange={(e) => setField("alternative", e.target.value)}
              >
                <option value="two-sided">≠ (Not equal)</option>
                <option value="less">&lt; (Less than)</option>
                <option value="greater">&gt; (Greater than)</option>
              </select>
            </div>
          )}
          {"ciType" in draft && (
            <div className="field-row">
              <label>Confidence interval type:</label>
              <select
                className="mt-select"
                value={draft.ciType ?? "two-sided"}
                onChange={(e) => setField("ciType", e.target.value)}
              >
                <option value="two-sided">Two-sided</option>
                <option value="lower">Lower bound</option>
                <option value="upper">Upper bound</option>
              </select>
            </div>
          )}
        </div>

        {toolId === "two-sample-t" && (
          <label className="subdialog-check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={Boolean(draft.assumeEqualVar)}
              onChange={(e) => setField("assumeEqualVar", e.target.checked)}
            />
            <span>Assume equal variances (Pooled t-test)</span>
          </label>
        )}

        {toolId === "one-way-anova" && (
          <label className="subdialog-check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={draft.assumeEqualVar !== false}
              onChange={(e) => setField("assumeEqualVar", e.target.checked)}
            />
            <span>Assume equal variances (Uncheck to run Welch&apos;s ANOVA)</span>
          </label>
        )}

        {toolId === "one-proportion" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Method:</label>
            <select
              className="mt-select"
              value={draft.propMethod ?? "exact"}
              onChange={(e) => setField("propMethod", e.target.value)}
            >
              <option value="exact">Exact Binomial / Clopper-Pearson (default)</option>
              <option value="normal">Normal approximation</option>
            </select>
          </div>
        )}

        {toolId === "two-proportion" && (
          <label className="subdialog-check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={draft.usePooledProp !== false}
              onChange={(e) => setField("usePooledProp", e.target.checked)}
            />
            <span>Use pooled estimate of proportion for hypothesis test</span>
          </label>
        )}

        {toolId === "probability-plot" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Primary Normality Test (Full Battery Always Computed):</label>
            <select
              className="mt-select"
              value={draft.normalityTest ?? "ad"}
              onChange={(e) => setField("normalityTest", e.target.value)}
            >
              <option value="ad">Anderson-Darling (default, tail-weighted)</option>
              <option value="sw">Shapiro-Wilk (highest overall omnibus power)</option>
              <option value="rj">Ryan-Joiner (normal-score correlation)</option>
              <option value="dagostino">D'Agostino-Pearson K² (skewness &amp; kurtosis)</option>
              <option value="lilliefors">Lilliefors (corrected Kolmogorov-Smirnov)</option>
              <option value="ks">Kolmogorov-Smirnov</option>
            </select>
          </div>
        )}

        {toolId === "correlation" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Method:</label>
              <select
                className="mt-select"
                value={draft.corrMethod ?? "pearson"}
                onChange={(e) => setField("corrMethod", e.target.value)}
              >
                <option value="pearson">Pearson product moment</option>
                <option value="spearman">Spearman rank correlation</option>
                <option value="covariance">Covariance matrix (unstandardized)</option>
              </select>
            </div>
            <div className="field-row">
              <label>Missing Values:</label>
              <select
                className="mt-select"
                value={draft.missingMode ?? "listwise"}
                onChange={(e) => setField("missingMode", e.target.value)}
              >
                <option value="listwise">Listwise exclusion (all cols complete)</option>
                <option value="pairwise">Pairwise exclusion (per variable pair)</option>
              </select>
            </div>
          </div>
        )}

        {(toolId === "poisson-rate-1sample" || toolId === "poisson-rate-2sample") && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Test &amp; CI Method:</label>
            <select
              className="mt-select"
              value={draft.rateMethod ?? "exact"}
              onChange={(e) => setField("rateMethod", e.target.value)}
            >
              <option value="exact">Exact Poisson / Conditional Binomial (default)</option>
              <option value="normal">Normal approximation</option>
            </select>
          </div>
        )}

        {toolId === "grubbs-outlier" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>What do you want to determine?</label>
            <select
              className="mt-select"
              value={draft.grubbsAlt ?? "two-sided"}
              onChange={(e) => setField("grubbsAlt", e.target.value)}
            >
              <option value="two-sided">Whether smallest or largest value is an outlier</option>
              <option value="min">Whether smallest data value is an outlier</option>
              <option value="max">Whether largest data value is an outlier</option>
            </select>
          </div>
        )}

        {toolId === "fitted-line" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Type of Regression Model:</label>
            <select
              className="mt-select"
              value={draft.degree ?? "1"}
              onChange={(e) => setField("degree", e.target.value)}
            >
              <option value="1">Linear</option>
              <option value="2">Quadratic</option>
              <option value="3">Cubic</option>
            </select>
          </div>
        )}

        {toolId === "binary-logistic" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Link Function:</label>
              <select
                className="mt-select"
                value={draft.binLink ?? "logit"}
                onChange={(e) => setField("binLink", e.target.value)}
              >
                <option value="logit">Logit (default)</option>
                <option value="probit">Normit / Probit</option>
                <option value="cloglog">Gompit / Complementary Log-Log</option>
              </select>
            </div>
            <div className="field-row">
              <label>Response Event Level (optional):</label>
              <input
                className="mt-input"
                value={draft.eventLevel ?? ""}
                placeholder="Blank = auto (1 / 2nd level)"
                onChange={(e) => setField("eventLevel", e.target.value)}
              />
            </div>
          </div>
        )}

        {toolId === "ordinal-logistic" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Link Function:</label>
            <select
              className="mt-select"
              value={draft.ordLink ?? "logit"}
              onChange={(e) => setField("ordLink", e.target.value)}
            >
              <option value="logit">Logit (default)</option>
              <option value="probit">Normit / Probit</option>
              <option value="cloglog">Gompit / Complementary Log-Log</option>
            </select>
          </div>
        )}

        {toolId === "nominal-logistic" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Reference Event Level (blank = first level):</label>
            <input
              className="mt-input"
              value={draft.refLevel ?? ""}
              placeholder="Blank = lowest/first level"
              onChange={(e) => setField("refLevel", e.target.value)}
            />
          </div>
        )}

        {toolId === "orthogonal-regression" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Error Variance Ratio (Var(Y) / Var(X)):</label>
            <input
              className="mt-input"
              value={draft.errVarRatio ?? "1.0"}
              onChange={(e) => setField("errVarRatio", e.target.value)}
            />
          </div>
        )}

        {toolId === "pls-regression" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Components to Extract (blank = CV optimal):</label>
              <input
                className="mt-input"
                value={draft.plsComponents ?? ""}
                placeholder="Blank = CV optimal"
                onChange={(e) => setField("plsComponents", e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Standardize Predictors:</label>
              <select
                className="mt-select"
                value={draft.standardize ?? "yes"}
                onChange={(e) => setField("standardize", e.target.value)}
              >
                <option value="yes">Yes (Scale to unit variance)</option>
                <option value="no">No (Raw scale)</option>
              </select>
            </div>
          </div>
        )}

        {toolId === "two-way-anova" && (
          <label className="subdialog-check" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={draft.twoWayInter !== false}
              onChange={(e) => setField("twoWayInter", e.target.checked)}
            />
            <span>Fit interaction term (Factor A * Factor B) — uncheck for additive model</span>
          </label>
        )}

        {toolId === "regression" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Weights Column (WLS, optional):</label>
              <select
                className="mt-select"
                value={draft.weightsCol ?? ""}
                onChange={(e) => setField("weightsCol", e.target.value)}
              >
                <option value="">-- Unweighted OLS --</option>
                {populatedCols.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatColumnDisplay(c)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <label>Box-Cox Y Transformation:</label>
              <select
                className="mt-select"
                value={draft.boxcoxMode ?? "none"}
                onChange={(e) => setField("boxcoxMode", e.target.value)}
              >
                <option value="none">No transformation</option>
                <option value="optimal">Optimal λ</option>
                <option value="lambda_0">λ = 0 (ln Y)</option>
                <option value="lambda_0.5">λ = 0.5 (√Y)</option>
                <option value="custom">Custom λ</option>
              </select>
            </div>
            {draft.boxcoxMode === "custom" && (
              <div className="field-row">
                <label>Custom λ value:</label>
                <input
                  className="mt-input"
                  value={draft.boxcoxLambda ?? ""}
                  onChange={(e) => setField("boxcoxLambda", e.target.value)}
                />
              </div>
            )}
            <label className="subdialog-check">
              <input
                type="checkbox"
                checked={draft.fitIntercept !== false}
                onChange={(e) => setField("fitIntercept", e.target.checked)}
              />
              <span>Include constant (intercept) in model</span>
            </label>
          </div>
        )}

        {(toolId === "capability-normal" || toolId === "capability-sixpack" || toolId === "capability-nonnormal") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Display Benchmark Statistics as:</label>
              <select
                className="mt-select"
                value={draft.benchmarkDisplay ?? "ppm"}
                onChange={(e) => setField("benchmarkDisplay", e.target.value)}
              >
                <option value="ppm">PPM (Parts Per Million)</option>
                <option value="percent">% Nonconforming</option>
                <option value="z_bench">Benchmark Z (Sigma Level)</option>
              </select>
            </div>
            {toolId !== "capability-nonnormal" && (
              <>
                <div className="field-row">
                  <label>Historical Mean (optional):</label>
                  <input
                    className="mt-input"
                    value={draft.historicalMean ?? ""}
                    placeholder="Blank = sample mean"
                    onChange={(e) => setField("historicalMean", e.target.value)}
                  />
                </div>
                <div className="field-row">
                  <label>Historical StDev (optional):</label>
                  <input
                    className="mt-input"
                    value={draft.historicalStdev ?? ""}
                    placeholder="Blank = estimated"
                    onChange={(e) => setField("historicalStdev", e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {(toolId === "imr-chart" || toolId === "xbar-r-chart" || toolId === "xbar-s-chart") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Historical Mean (μ₀, optional):</label>
              <input
                className="mt-input"
                value={draft.historicalMean ?? ""}
                placeholder="Blank = sample mean"
                onChange={(e) => setField("historicalMean", e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Historical StDev (σ₀, optional):</label>
              <input
                className="mt-input"
                value={draft.historicalSigma ?? ""}
                placeholder="Blank = estimated"
                onChange={(e) => setField("historicalSigma", e.target.value)}
              />
            </div>
          </div>
        )}

        {(toolId === "p-chart" || toolId === "np-chart" || toolId === "c-chart" || toolId === "u-chart") && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>
              Historical {toolId === "c-chart" ? "Mean defects (c₀)" : toolId === "u-chart" ? "Rate (u₀)" : "Proportion (p₀)"} (optional):
            </label>
            <input
              className="mt-input"
              value={draft.historicalParam ?? ""}
              placeholder="Blank = estimate from data"
              onChange={(e) => setField("historicalParam", e.target.value)}
            />
          </div>
        )}

        {(toolId === "ewma-chart" || toolId === "cusum-chart") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Historical StDev (σ₀, optional):</label>
              <input
                className="mt-input"
                value={draft.historicalSigma ?? ""}
                placeholder="Blank = estimate from data"
                onChange={(e) => setField("historicalSigma", e.target.value)}
              />
            </div>
            {toolId === "ewma-chart" ? (
              <div className="field-row">
                <label>Control limit multiplier (L):</label>
                <input
                  className="mt-input"
                  value={draft.sigmaMultiplier ?? "3.0"}
                  onChange={(e) => setField("sigmaMultiplier", e.target.value)}
                />
              </div>
            ) : (
              <label className="subdialog-check">
                <input
                  type="checkbox"
                  checked={draft.twoSided !== false}
                  onChange={(e) => setField("twoSided", e.target.checked)}
                />
                <span>Two-sided CUSUM (C+ and -C-)</span>
              </label>
            )}
          </div>
        )}

        {toolId === "pareto-chart" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
            <div className="field-row">
              <label>Multi-Chart BY Layout (when BY variable is set):</label>
              <select
                className="mt-select"
                value={draft.paretoByLayout ?? "combined_same_order"}
                onChange={(e) => setField("paretoByLayout", e.target.value)}
              >
                <option value="combined_same_order">All BY charts on one graph (same category order)</option>
                <option value="separate_same_order">Separate graphs (overall category order)</option>
                <option value="separate_independent_order">Separate graphs (independent descending order)</option>
              </select>
            </div>
            <div className="field-row">
              <label>Combine Remaining Defects:</label>
              <select
                className="mt-select"
                value={draft.paretoCombineMode ?? (draft.combineAfterPct ? "percent" : "none")}
                onChange={(e) => {
                  const m = e.target.value;
                  setField("paretoCombineMode", m);
                  if (m === "none") setField("combineAfterPct", "");
                  else if (!draft.combineAfterPct) setField("combineAfterPct", "95");
                }}
              >
                <option value="percent">Combine remaining defects into Other after %</option>
                <option value="none">Do not combine</option>
              </select>
            </div>
            {(draft.paretoCombineMode ?? (draft.combineAfterPct ? "percent" : "none")) === "percent" && (
              <div className="field-row">
                <label>Combine after cumulative % (default 95):</label>
                <input
                  className="mt-input"
                  value={draft.combineAfterPct ?? "95"}
                  placeholder="95"
                  onChange={(e) => setField("combineAfterPct", e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {(toolId === "gage-rr" || toolId === "gage-rr-nested" || toolId === "type1-gage") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: toolId === "type1-gage" ? "1fr 1fr" : "1fr", gap: 10 }}>
            <div className="field-row">
              <label>Study Variation Multiplier (Number of σ):</label>
              <input
                className="mt-input"
                value={draft.studyVarMult ?? "6.0"}
                onChange={(e) => setField("studyVarMult", e.target.value)}
              />
            </div>
            {toolId === "type1-gage" && (
              <div className="field-row">
                <label>% of Tolerance (k):</label>
                <input
                  className="mt-input"
                  value={draft.kPercent ?? "20"}
                  onChange={(e) => setField("kPercent", e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {toolId === "laney-attribute" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Chart Type:</label>
              <select
                className="mt-select"
                value={draft.laneyKind ?? "Laney-P"}
                onChange={(e) => setField("laneyKind", e.target.value)}
              >
                <option value="Laney-P">Laney P&apos; (Proportion)</option>
                <option value="Laney-U">Laney U&apos; (Rate/unit)</option>
              </select>
            </div>
            <div className="field-row">
              <label>Historical P / U (optional):</label>
              <input
                className="mt-input"
                value={draft.historicalParam ?? ""}
                placeholder="Blank = estimate from data"
                onChange={(e) => setField("historicalParam", e.target.value)}
              />
            </div>
          </div>
        )}

        {toolId === "rare-event-chart" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Chart Type:</label>
              <select
                className="mt-select"
                value={draft.rareKind ?? "G"}
                onChange={(e) => setField("rareKind", e.target.value)}
              >
                <option value="G">G Chart (Opportunities between events)</option>
                <option value="T">T Chart (Time between events)</option>
              </select>
            </div>
            <div className="field-row">
              <label>Historical Mean / Benchmark (optional):</label>
              <input
                className="mt-input"
                value={draft.historicalParam ?? ""}
                placeholder="Blank = estimate from data"
                onChange={(e) => setField("historicalParam", e.target.value)}
              />
            </div>
          </div>
        )}

        {toolId === "hotelling-t2" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Phase I Alpha (False Alarm Probability):</label>
            <input
              className="mt-input"
              value={draft.t2Alpha ?? "0.0027"}
              onChange={(e) => setField("t2Alpha", e.target.value)}
            />
          </div>
        )}

        {toolId === "run-chart" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Subgroup size (1 = individual):</label>
            <input
              className="mt-input"
              value={draft.subgroupSize ?? "1"}
              onChange={(e) => setField("subgroupSize", e.target.value)}
            />
          </div>
        )}

        {toolId === "tolerance-interval" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Minimum % of Population to Cover:</label>
              <input
                className="mt-input"
                value={draft.popPercent ?? "95"}
                onChange={(e) => setField("popPercent", e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Interval Type:</label>
              <select
                className="mt-select"
                value={draft.tolSide ?? "two-sided"}
                onChange={(e) => setField("tolSide", e.target.value)}
              >
                <option value="two-sided">Two-sided</option>
                <option value="lower">Lower bound</option>
                <option value="upper">Upper bound</option>
              </select>
            </div>
          </div>
        )}

        {toolId === "acceptance-sampling" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Acceptable Quality Level (AQL %):</label>
              <input
                className="mt-input"
                value={draft.aqlPct ?? "1.0"}
                onChange={(e) => setField("aqlPct", e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Rejectable Quality Level (RQL %):</label>
              <input
                className="mt-input"
                value={draft.rqlPct ?? "5.0"}
                onChange={(e) => setField("rqlPct", e.target.value)}
              />
            </div>
          </div>
        )}

        {toolId === "taguchi-analyze" && (
          <div className="field-row" style={{ marginTop: 8 }}>
            <label>Signal-to-Noise Formula:</label>
            <select
              className="mt-select"
              value={draft.taguchiGoal ?? "larger_is_better"}
              onChange={(e) => setField("taguchiGoal", e.target.value)}
            >
              <option value="larger_is_better">Larger is better (-10*log10(mean(1/y^2)))</option>
              <option value="smaller_is_better">Smaller is better (-10*log10(mean(y^2)))</option>
              <option value="nominal_is_best">Nominal is best (requires 2+ replicate responses)</option>
            </select>
          </div>
        )}

        {toolId === "doe-analyze-mixture" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Simplex Response Optimizer Goal:</label>
              <select
                className="mt-select"
                value={draft.mixGoal ?? "maximize"}
                onChange={(e) => setField("mixGoal", e.target.value)}
              >
                <option value="maximize">Maximize Response</option>
                <option value="minimize">Minimize Response</option>
                <option value="target">Match Target Response</option>
                <option value="none">None (Fit Model Only)</option>
              </select>
            </div>
            {(draft.mixGoal ?? "maximize") === "target" && (
              <div className="field-row">
                <label>Target Response Value:</label>
                <input
                  className="mt-input"
                  value={draft.mixTarget ?? ""}
                  placeholder="Required for target"
                  onChange={(e) => setField("mixTarget", e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {toolId === "equiv-2sample" && (
          <div style={{ marginTop: 8 }}>
            <label className="subdialog-check">
              <input
                type="checkbox"
                checked={Boolean(draft.equivEqualVar)}
                onChange={(e) => setField("equivEqualVar", e.target.checked)}
              />
              <span>Assume equal variances (pooled variance TOST)</span>
            </label>
          </div>
        )}

        {toolId === "chi-square-gof" && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="field-row">
              <label>Data Input Format:</label>
              <select
                className="mt-select"
                value={draft.gofRaw ?? "counts"}
                onChange={(e) => setField("gofRaw", e.target.value)}
              >
                <option value="counts">Observed counts column</option>
                <option value="raw">Raw categorical column</option>
              </select>
            </div>
            <div className="field-row">
              <label>Test Proportions (csv, blank=equal):</label>
              <input
                className="mt-input"
                value={draft.expectedProps ?? ""}
                placeholder="e.g. 0.25, 0.25, 0.5"
                onChange={(e) => setField("expectedProps", e.target.value)}
              />
            </div>
          </div>
        )}

        {(toolId === "ts-trend" || toolId === "ts-moving-avg" || toolId === "ts-single-exp" || toolId === "ts-double-exp" || toolId === "ts-winters" || toolId === "ts-decomposition" || toolId === "ts-acf-pacf" || toolId === "ts-ccf" || toolId === "ts-adf" || toolId === "ts-arima") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {toolId === "ts-trend" && (
              <div className="field-row">
                <label>Trend Model Type:</label>
                <select className="mt-select" value={draft.trendModel ?? "linear"} onChange={(e) => setField("trendModel", e.target.value)}>
                  <option value="linear">Linear</option>
                  <option value="quadratic">Quadratic</option>
                  <option value="exponential">Exponential Growth</option>
                </select>
              </div>
            )}
            {toolId === "ts-moving-avg" && (
              <>
                <div className="field-row">
                  <label>MA Length:</label>
                  <input className="mt-input" value={draft.maWindow ?? "3"} onChange={(e) => setField("maWindow", e.target.value)} />
                </div>
                <div className="field-row">
                  <label>Center Moving Averages:</label>
                  <select className="mt-select" value={draft.maCentered ?? "no"} onChange={(e) => setField("maCentered", e.target.value)}>
                    <option value="no">No (trailing)</option>
                    <option value="yes">Yes (centered)</option>
                  </select>
                </div>
              </>
            )}
            {(toolId === "ts-single-exp" || toolId === "ts-double-exp" || toolId === "ts-winters") && (
              <div className="field-row">
                <label>Level Weight (α, blank=Optimal):</label>
                <input className="mt-input" value={draft.tsWeight ?? ""} placeholder="ARIMA/Opt" onChange={(e) => setField("tsWeight", e.target.value)} />
              </div>
            )}
            {(toolId === "ts-double-exp" || toolId === "ts-winters") && (
              <div className="field-row">
                <label>Trend Weight (γ, blank=Optimal):</label>
                <input className="mt-input" value={draft.tsTrendWeight ?? ""} placeholder="Opt" onChange={(e) => setField("tsTrendWeight", e.target.value)} />
              </div>
            )}
            {toolId === "ts-winters" && (
              <>
                <div className="field-row">
                  <label>Seasonal Type:</label>
                  <select className="mt-select" value={draft.wintersType ?? "add"} onChange={(e) => setField("wintersType", e.target.value)}>
                    <option value="add">Additive</option>
                    <option value="mul">Multiplicative</option>
                  </select>
                </div>
                <div className="field-row">
                  <label>Seasonal Weight (δ, blank=Opt):</label>
                  <input className="mt-input" value={draft.tsSeasWeight ?? ""} placeholder="Opt" onChange={(e) => setField("tsSeasWeight", e.target.value)} />
                </div>
              </>
            )}
            {toolId === "ts-decomposition" && (
              <div className="field-row">
                <label>Decomposition Model:</label>
                <select className="mt-select" value={draft.decompModel ?? "additive"} onChange={(e) => setField("decompModel", e.target.value)}>
                  <option value="additive">Additive</option>
                  <option value="multiplicative">Multiplicative</option>
                </select>
              </div>
            )}
            {(toolId === "ts-acf-pacf" || toolId === "ts-ccf") && (
              <div className="field-row">
                <label>Maximum Lags (blank=Default):</label>
                <input className="mt-input" value={draft.maxLag ?? ""} placeholder="Auto" onChange={(e) => setField("maxLag", e.target.value)} />
              </div>
            )}
            {toolId === "ts-adf" && (
              <div className="field-row">
                <label>ADF Regression Terms:</label>
                <select className="mt-select" value={draft.adfReg ?? "c"} onChange={(e) => setField("adfReg", e.target.value)}>
                  <option value="c">Constant</option>
                  <option value="ct">Constant + Trend</option>
                  <option value="n">No Constant</option>
                </select>
              </div>
            )}
            {toolId === "ts-arima" && (
              <div className="field-row">
                <label>Constant Term:</label>
                <select className="mt-select" value={draft.arimaConst ?? "yes"} onChange={(e) => setField("arimaConst", e.target.value)}>
                  <option value="yes">Include Constant</option>
                  <option value="no">No Constant</option>
                </select>
              </div>
            )}
            {(toolId === "ts-trend" || toolId === "ts-moving-avg" || toolId === "ts-single-exp" || toolId === "ts-double-exp" || toolId === "ts-winters" || toolId === "ts-arima") && (
              <div className="field-row">
                <label>Forecast Horizon (Periods):</label>
                <input className="mt-input" value={draft.horizon ?? "0"} onChange={(e) => setField("horizon", e.target.value)} />
              </div>
            )}
          </div>
        )}

        {(toolId === "mv-pca" || toolId === "mv-kmeans" || toolId === "mv-factor" || toolId === "mv-var-cluster" || toolId === "mv-discriminant") && (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {(toolId === "mv-pca" || toolId === "mv-kmeans") && (
              <div className="field-row">
                <label>Matrix / Scaling:</label>
                <select className="mt-select" value={draft.standardize ?? "yes"} onChange={(e) => setField("standardize", e.target.value)}>
                  <option value="yes">Correlation (Standardized)</option>
                  <option value="no">Covariance (Unstandardized)</option>
                </select>
              </div>
            )}
            {(toolId === "mv-kmeans" || toolId === "mv-var-cluster") && (
              <div className="field-row">
                <label>Number of Clusters:</label>
                <input className="mt-input" value={draft.nClusters ?? (toolId === "mv-kmeans" ? "3" : "2")} onChange={(e) => setField("nClusters", e.target.value)} />
              </div>
            )}
            {toolId === "mv-factor" && (
              <>
                <div className="field-row">
                  <label>Extraction Method:</label>
                  <select className="mt-select" value={draft.faMethod ?? "pc"} onChange={(e) => setField("faMethod", e.target.value)}>
                    <option value="pc">Principal Components (PC)</option>
                    <option value="ml">Maximum Likelihood (ML)</option>
                  </select>
                </div>
                <div className="field-row">
                  <label>Factor Rotation:</label>
                  <select className="mt-select" value={draft.faRot ?? "varimax"} onChange={(e) => setField("faRot", e.target.value)}>
                    <option value="varimax">Varimax</option>
                    <option value="quartimax">Quartimax</option>
                    <option value="none">None</option>
                  </select>
                </div>
                <div className="field-row">
                  <label>Factors to Extract (blank=Kaiser):</label>
                  <input className="mt-input" value={draft.nFactors ?? ""} placeholder="Auto" onChange={(e) => setField("nFactors", e.target.value)} />
                </div>
              </>
            )}
            {toolId === "mv-var-cluster" && (
              <>
                <div className="field-row">
                  <label>Similarity / Distance:</label>
                  <select className="mt-select" value={draft.vcDist ?? "abs_corr"} onChange={(e) => setField("vcDist", e.target.value)}>
                    <option value="abs_corr">Absolute Correlation</option>
                    <option value="corr">Correlation (Signed)</option>
                  </select>
                </div>
                <div className="field-row">
                  <label>Linkage Method:</label>
                  <select className="mt-select" value={draft.vcLink ?? "average"} onChange={(e) => setField("vcLink", e.target.value)}>
                    <option value="average">Average</option>
                    <option value="complete">Complete</option>
                    <option value="single">Single</option>
                    <option value="ward">Ward</option>
                  </select>
                </div>
              </>
            )}
            {toolId === "mv-discriminant" && (
              <div className="field-row">
                <label>Discriminant Function:</label>
                <select className="mt-select" value={draft.daMethod ?? "linear"} onChange={(e) => setField("daMethod", e.target.value)}>
                  <option value="linear">Linear (LDA)</option>
                  <option value="quadratic">Quadratic (QDA)</option>
                </select>
              </div>
            )}
          </div>
        )}

        {toolId === "tally" && (
          <div className="subdialog-check-grid" style={{ marginTop: 8 }}>
            {[
              ["tallyCounts", "Counts"],
              ["tallyPercents", "Percents"],
              ["tallyCumCounts", "Cumulative counts"],
              ["tallyCumPercents", "Cumulative percents"],
            ].map(([k, lbl]) => (
              <label key={k} className="subdialog-check">
                <input
                  type="checkbox"
                  checked={draft[k] !== false}
                  onChange={(e) => setField(k, e.target.checked)}
                />
                <span>{lbl}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderResultsTab = () => (
    <div className="subdialog-body-stack">
      <div className="field-row">
        <label>Display of Results:</label>
        <select
          className="mt-select"
          value={draft.resultsDetail ?? "basic"}
          onChange={(e) => setField("resultsDetail", e.target.value)}
        >
          <option value="simple">Simple tables</option>
          <option value="basic">Basic tables (Minitab default)</option>
          <option value="expanded">Expanded tables</option>
        </select>
      </div>
      <div className="subdialog-check-grid" style={{ marginTop: 8 }}>
        {[
          ["showEquation", "Regression / Model equation"],
          ["showCoefficients", "Coefficients table"],
          ["showModelSummary", "Model summary (S, R-sq, Adj, Pred)"],
          ["showAnovaTable", "Analysis of Variance table"],
          ["showDiagnostics", "Fits and diagnostics for unusual obs"],
        ].map(([k, lbl]) => (
          <label key={k} className="subdialog-check">
            <input
              type="checkbox"
              checked={draft[k] !== false}
              onChange={(e) => setField(k, e.target.checked)}
            />
            <span>{lbl}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const renderDataOptionsTab = () => (
    <div className="subdialog-body-stack">
      <div className="field-row">
        <label>Include or Exclude Rows:</label>
        <select
          className="mt-select"
          value={draft.dataRowMode ?? "all"}
          onChange={(e) => setField("dataRowMode", e.target.value)}
        >
          <option value="all">All rows</option>
          <option value="include">Specify which rows to include</option>
          <option value="exclude">Specify which rows to exclude</option>
        </select>
      </div>
      {(draft.dataRowMode === "include" || draft.dataRowMode === "exclude") && (
        <div className="field-row" style={{ marginTop: 8 }}>
          <label>Row Numbers (e.g. 1:20, 25):</label>
          <input
            className="mt-input"
            value={draft.dataRowRange ?? ""}
            onChange={(e) => setField("dataRowRange", e.target.value)}
            placeholder="e.g. 1:25 or 3, 7, 12"
          />
        </div>
      )}
    </div>
  );

  const renderTabContent = (tab: SubDialogKey) => {
    switch (tab) {
      case "statistics":
        return renderStatisticsTab();
      case "transform":
        return renderTransformTab();
      case "estimate":
        return renderEstimateTab();
      case "terms":
        return renderTermsTab();
      case "stepwise":
        return renderStepwiseTab();
      case "comparisons":
        return renderComparisonsTab();
      case "tests":
        return renderTestsTab();
      case "stages":
        return renderStagesTab();
      case "storage":
        return renderStorageTab();
      case "results":
        return renderResultsTab();
      case "data_options":
        return renderDataOptionsTab();
      case "graphs":
        return renderGraphsTab();
      case "options":
      default:
        return renderOptionsTab();
    }
  };

  return (
    <div className="modal-backdrop subdialog-backdrop">
      <div className="mt-dialog subdialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mt-dialog-header">
          <span>
            {toolTitle} — {activeBtn.label.replace(/\.\.\.$/, "")}
          </span>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "2px 8px" }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {activeBtn.tabs && activeBtn.tabs.length > 0 && (
          <div className="subdialog-tabs">
            {activeBtn.tabs.map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                className={`subdialog-tab ${activeTab === tabKey ? "active" : ""}`}
                onClick={() => setActiveTab(tabKey)}
              >
                {TAB_LABELS[tabKey] ?? tabKey}
              </button>
            ))}
          </div>
        )}

        <div className="subdialog-body">{renderTabContent(activeTab)}</div>

        <div className="mt-dialog-footer" style={{ justifyContent: "space-between" }}>
          <button type="button" className="btn-secondary" onClick={handleReset}>
            Reset Defaults
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
