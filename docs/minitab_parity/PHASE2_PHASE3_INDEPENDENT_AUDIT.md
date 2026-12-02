# SixSigma — Independent Phase 2 & Phase 3 Statistical and Production Audit

- **Audit Date:** `2026-12-02`
- **Audited Checkpoints:**
  - **Phase 2 (P3):** `e4f71c8` (`SIG-98DFB416-20261202`)
  - **Phase 3 (P2):** `f0ecc01` (`SIG-648313E3-20261202`)
- **Working Tree State at Audit Start:** Clean (`git status --short` returned zero uncommitted changes).
- **Constraint Compliance:** Read-only code audit + in-memory verification scripts only; zero existing files, tests, configs, manifests, assets, or git commits were modified.

---

## 1. Executive Verdict

**Verdict: `CONDITIONAL PASS`**

- **Desktop / Single-User Runtime:** **Pass with documented caveats** — all 185 `tests/` pytest cases, 190 manifest pytest invocations, 31 NIST StRD datasets, and 73 hand-calculated reference checks pass; all Phase 2 and Phase 3 endpoints are wired cleanly to the compiled React/ECharts bundle.
- **Hosted Multi-User Render Deployment & Strict Minitab Parity:** **Conditional** — Phase 2 and Phase 3 introduced **2 HIGH** issues (`CALC-12` unlocked shared `PCG64` `Generator` across concurrent worker threads + single process-global seed across tenants/restarts, and `GRAPH-10` boundary-pinned / slow `loglogistic_3p` threshold optimization) and **4 MEDIUM** issues (mixed unbalanced GLM EMS approximations + raw negative VC opacity, `_modelSpec` raw-data payload bloat in Regression Predict, MANOVA empty-cell rank rejection before partial contrast estimability, and double-counted / unhashed validation manifest coverage) that should be remediated before claiming unrestricted production hardening or `154/154` unconditional Minitab equivalence.

---

## 2. Prioritized Findings (CRITICAL / HIGH / MEDIUM / LOW)

### CRITICAL
- **None observed** producing silent statistical miscalculation on standard balanced inputs or bypassing request validation on tested workflows.

### HIGH

1. **[HIGH-01] `CALC-12`: Thread-Safety Race & Cross-Tenant State Leakage in Global `PCG64` Stream**
   - **Location:** `stat_engine/data_calc/rng_state.py` (`set_rng_base` L18–35, `get_rng` L49–65); callers in `stat_engine/data_calc/operations.py` L157, `random_gen.py` L69/L100, `resampling.py` L49/L94/L149/L185/L220, `stat_engine/doe/designs.py` L89/L187, `stat_engine/doe/advanced_doe.py` L87.
   - **Defect:** `get_rng(None)` acquires `_LOCK` solely to increment `_DRAW_COUNT` and return `_STREAM_GEN`, releasing `_LOCK` **before** calling `rng.normal()`, `rng.permutation()`, or `rng.shuffle()`. Sync FastAPI handlers execute concurrently on AnyIO worker threads, so concurrent unseeded draws mutate the same unlocked NumPy `PCG64` `Generator` instance.
   - **Production Impact (Render):** In addition to the thread race, `_BASE_SEED` is a process-wide singleton across all HTTP sessions (cross-user seed interference), does not propagate across multiple workers or Render instances, and resets silently to `None` when Render's free container sleeps/restarts while the client UI (`App.tsx` `calcSeed` state) still displays the stale `RNG Base` value.

2. **[HIGH-02] `GRAPH-10`: Boundary-Pinned 3P Threshold Fits, Unidentified Normal/Left-Skewed Solutions, and `loglogistic_3p` Timeout Risk**
   - **Location:** `backend/graph_suite.py` (`_fit_threshold_distribution` L204–314, `compute_multi_probability_plot` L374–379).
   - **Mathematical / Statistical Defects:**
     - **Lower-bound runaway on symmetric/left-skewed data:** On `[-2, -1, 0, 1, 2, 0.5, -0.5, 1.5]` and `[-20, -10, -5, -2, -1, -0.5, -0.2, 0]`, the profile log-likelihood for `lognormal_3p`, `gamma_3p`, and `loglogistic_3p` increases monotonically as $\theta \to -\infty$, slamming `opt.x` into the heuristic bound `lo_bound = x_min - max(50 * span, 1.0)` (observed `threshold = -202.0`, `gamma_3p shape = 26202.2`, `loglogistic_3p shape = 270.67`). Optimization reports `opt.success = True` despite threshold non-identifiability.
     - **Upper-bound `min(x)` spike:** On tied minima (`[10, 10, 10, 12, 15, 22, 30]`), extreme right-skewed outliers (`[1, 1.1, 1.2, 1.3, 1.4, 500]`), or `n = 4` small samples, all three bounded 3P optimizers hit `hi_bound = x_min - 1e-6 * span` (`shape = 0.14–0.23` likelihood singularity in Gamma/Loglogistic, `sigma = 6.77` in Lognormal).
     - **MLE `ddof` inconsistency:** `lognormal_3p` optimizes profile likelihood with `np.std(ly, ddof=0)` (`L230`), then reports `sigma = np.std(ly, ddof=1)` (`L242`).
     - **Anti-conservative KS p-value:** `p_val = stats.kstest(x_sorted, dist.cdf)` (`L258/L265/L272/L376`) evaluates known-parameter Kolmogorov-Smirnov p-values rather than Minitab's estimated-parameter Anderson-Darling Monte Carlo / adjusted p-values.
   - **Render Performance Impact:** Because `gamma_3p` and `loglogistic_3p` nest `stats.gamma.fit` / `stats.fisk.fit` inside `optimize.minimize_scalar`, observed single-request desktop runtime for `loglogistic_3p` reached **`1.974s` at `n = 5,000`** and **`8.723s` at `n = 20,000`**. On Render `plan: free` throttled CPU and larger worksheets (`n = 50,000–100,000`), this risks >30s HTTP gateway timeouts and event-loop worker saturation.

### MEDIUM

3. **[MEDIUM-01] `STAT-27`: Mixed-Model GLM Assumes Balanced/Unrestricted EMS Formulae Without Exact Type-III Matrix Weights or Negative-VC Disclosure**
   - **Location:** `stat_engine/advanced_models/models.py` (`glm_anova` L176–556); `frontend/src/components/ExpandedToolPanels.tsx` L1545–1586.
   - **Mathematical Defects:**
     - **Unbalanced mixed design approximation:** On unbalanced 2-way mixed data (`A=[7, 5]` across `B1,B2,B3`), `glm_anova` still assigns pure `MS(A * B)` as `A`'s denominator rather than deriving exact Type-III EMS coefficients from `(L (X'X)^-1 L')^-1`, and computes main-effect `n_eff` using one-way `grp_sizes` of factor `B` alone (`L408–410`) ignoring cell cross-counts with `A` (`VC(B)` uses `n_eff = 3.818` instead of cell-weighted EMS).
     - **Unrestricted-only model:** Hardcodes Minitab's Unrestricted mixed model (both Fixed `A` and Random `B` tested against `MS(A*B)`); Restricted mixed model is not selectable.
     - **3+ factor interactions & tiny Satterthwaite DF:** Only pairwise 2-way interactions are generated (`L147–151`). In 3-random-factor models (`A, B, C`), synthetic Satterthwaite DF (`MS_1 + MS_2 - MS_err`) produced extreme low `denominator_df = 0.1–0.95` and drops `f_value`/`p_value` to `None` if `MS_synth <= 0`.
     - **Negative VC clamping disclosure:** `vc = max(0.0, ...)` (`L392, L414`) matches Minitab's non-negative VC clamping and does *not* alter ANOVA `F`/`p_value` directly, but gives no indicator (`*` / note) when raw variance component estimates were negative (`MS_term < MS_denom`), while `Total VarComp` sums clamped positives instead of total sample variance.
     - **Subdialog parity:** `toolSubdialogs.ts` L378–384 lacks a `Comparisons...` subdialog button on `glm`; Tukey and Random Factor controls are inline checkboxes inside `ExpandedToolPanels.tsx`.

4. **[MEDIUM-02] `Audit Manifest`: Test Double-Counting (`294/294`) & Unhashed `backend/` Calculation Modules**
   - **Location:** `generate_validation_manifest.py` L64–120, `stat_engine/core/validation_hash.py` (invoked at L111), `pyproject.toml` L40.
   - **Defect:**
     - `total_checks = 294` adds `73` (`test_reference_cases.py`) + `31` (`nist_strd_runner`) + `190` (`pytest tests/ test_edge_cases.py test_reference_cases.py`), double-counting both the **31** parameterized tests in `tests/test_nist_strd.py` and the **1** pytest wrapper in `test_reference_cases.py`. Unique test/assertion units executed = **262** (`73` ref assertions + `31` NIST + `154` non-NIST tests in `tests/` + `4` tests in `test_edge_cases.py`).
     - `compute_engine_sha256` hashes only `stat_engine/` (`49` files), excluding `backend/graph_suite.py` (`GRAPH-10`) and `backend/importer.py` (`DATA-06`), meaning modifications to threshold probability plots or interval recoding do **not** invalidate the runtime integrity hash `/api/system/validation-status`.

5. **[MEDIUM-03] `STAT-18`: Regression Prediction Re-Transmits Full Raw Dataset, Lacks UI Reference-Level Selector & Original-Scale CI/PI**
   - **Location:** `frontend/src/components/AnalysisDialog.tsx` L531–554, `frontend/src/components/RegressionPredictModal.tsx`, `stat_engine/regression/linear.py` L736–754.
   - **Defect:** `AnalysisDialog.tsx` embeds complete raw worksheet arrays (`response`, `predictors`, `categorical_predictors`, `weights`) inside `data._modelSpec` in React state and persisted output payloads, re-uploading and re-fitting full OLS/stepwise on every `Compute Prediction` request (memory bloat and Render latency on large worksheets). Additionally: (a) `AnalysisDialog.tsx` never sends `reference_levels` (factor reference coding is always first alphabetical level in UI), and (b) Box-Cox predictions back-transform `original_scale_fit` only, omitting back-transformed prediction/confidence intervals.

6. **[MEDIUM-04] `STAT-29`: MANOVA Rejects Rank-Deficient Designs Before Checking Contrast Estimability; Single-Factor Contrast UI**
   - **Location:** `stat_engine/advanced_models/models.py` L904–958, `frontend/src/components/ExpandedToolPanels.tsx` L1588–1623.
   - **Defect:** `manova_analysis` raises `ValidationError` upfront whenever `rank_x < q_cols` (`L905`) or when initial `MANOVA.from_formula` fails (`L866`), making `P_row = I_q` tautologically satisfied for every design reaching line 957 while blocking partially estimable contrasts on designs with empty cells. Also, the UI panel allows entering one contrast block for one factor per run, whereas `/api/anova/manova` accepts `contrasts: list[ManovaContrastRule]`.

### LOW

7. **[LOW-01] `DATA-06`: Missing-Token Alias Normalization & Text Rejection with `default_to`**
   - **Location:** `backend/importer.py` (`recode_values` L432–450), `stat_engine/core/validation.py` (`MISSING_TOKENS` L18).
   - **Defect:** Because `"na"`, `"n/a"`, `"nan"`, `"null"`, `"none"` are classified as missing (`is_missing`), interval recoding without `missing_to` normalizes literal `"N/A"` to `""` while preserving `"*"` as `"*"`. Conversely, non-missing text (e.g., `"Unknown"`) mixed into an interval-recoded column raises `ValidationError` even when `default_to` is provided.

8. **[LOW-02] `CALC-01`: Trailing Blank-String Trimming & Scalar/Spaced Column Names**
   - **Location:** `stat_engine/data_calc/operations.py` L284–289, `frontend/src/components/CalcToolDialog.tsx` L450–454.
   - **Defect:** Trailing empty cells `""` are stripped (`FIND("a", ["cat", "*", ""])` returns 2 items `["2.0", "*"]` rather than 3), scalar-only expressions (`UPPER("hello")`) are rejected without a column reference, and column headers with spaces are only addressable via ID (`C1`, `C2`, ...).

9. **[LOW-03] `web_dist/` Orphaned Bundle Artifacts**
   - **Location:** `web_dist/assets/`.
   - **Detail:** All 18 current files in `frontend/dist/` match `web_dist/` by SHA-256 (`0` missing, `0` mismatched), but `web_dist/` carries 65 stale hashed `.js` files from earlier builds because files were copied with overwrite without pruning obsolete hashes. (`Dockerfile` builds `frontend/dist/` cleanly inside Docker.)

---

## 3. Code & Architecture Trace Across All 7 Audited Features

| Feature | Exact Implementation Functions & Lines | API Route & Schema | UI Components | Existing Test Cases |
|---|---|---|---|---|
| `GRAPH-10` | `_fit_threshold_distribution` ([graph_suite.py:204](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/graph_suite.py#L204)), `compute_multi_probability_plot` (`:316`) | `POST /api/graph/probability-plot-suite` (`ProbPlotSuiteRequest`, [api.py:3212](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L3212)) | [GraphBuilderDialog.tsx:1272](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/GraphBuilderDialog.tsx#L1272), [api.ts:127](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/utils/api.ts#L127), [chartStatsHelper.ts:103](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/utils/chartStatsHelper.ts#L103) | `test_p3_probability_calc_rng_recode` ([test_stat_menu_complete.py:1025](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/tests/test_stat_menu_complete.py#L1025)), `test_phase8_finish_and_graph_parity`, `test_graph_suite.py` |
| `CALC-01` | `_parse_datetime_cell`, `evaluate_column_expression_with_type`, `evaluate_column_expression` ([operations.py:239-578](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/data_calc/operations.py#L239)) | `POST /api/calc/evaluate` (`CalcExprRequest`, [api.py:1376](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L1376)) | `CALC_CATALOG`, `calcFnCategory` ([CalcToolDialog.tsx:51](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/CalcToolDialog.tsx#L51), `:1067`) | `test_p3_probability_calc_rng_recode`, `test_calculator_extended_functions` (`test_calc_complete.py`), `test_phase2_modules.py` |
| `CALC-12` | `set_rng_base`, `get_rng_status`, `get_rng` ([rng_state.py:1-65](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/data_calc/rng_state.py#L1)); wired in `operations.py`, `random_gen.py`, `resampling.py`, `doe/designs.py`, `doe/advanced_doe.py` | `POST /api/calc/set-base`, `GET /api/calc/rng-status` (`SetBaseRequest`, [api.py:1366-1373](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L1366)) | [CalcToolDialog.tsx:257](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/CalcToolDialog.tsx#L257), `:429-447`, `:1580`; [App.tsx:316](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/App.tsx#L316), `:1190`; [WorksheetToolDialog.tsx:373-442](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/WorksheetToolDialog.tsx#L373) | `test_p3_probability_calc_rng_recode`, `test_every_post_endpoint_covered_and_finite` (`test_full_engine_audit.py`) |
| `DATA-06` | `recode_values` ([importer.py:394-473](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/importer.py#L394)) | `POST /api/data/recode` (`RecodeRequest`, `RecodeIntervalRule`, [api.py:1593-1645](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L1593)) | `recodeMode`, `recodeIntervals`, `recodeMissingTo`, `recodeDefaultTo` ([WorksheetToolDialog.tsx:76](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/WorksheetToolDialog.tsx#L76), `:261`, `:656`) | `test_p3_probability_calc_rng_recode`, `test_full_engine_audit.py` |
| `STAT-18` | `fit_linear_regression`, `predict_linear_regression` ([linear.py:200-762](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/regression/linear.py#L200)) | `POST /api/stat/regression`, `POST /api/regression/predict` (`RegressionPredictRequest`, [api.py:1089](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L1089)) | [RegressionPredictModal.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/RegressionPredictModal.tsx), [AnalysisDialog.tsx:531](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/AnalysisDialog.tsx#L531), [OutputCard.tsx:983](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/OutputCard.tsx#L983), `:2081` | `test_p2_advanced_modeling`, `test_regression_terms_stepwise_wls_boxcox_storage` (`test_all_tool_subdialogs.py`) |
| `STAT-27` | `_build_marginal_factor_vectors`, `_tukey_grouping_letters`, `glm_anova` ([models.py:91-556](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/advanced_models/models.py#L91)) | `POST /api/anova/glm` (`GlmRequest`, [api.py:2642](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L2642)) | [ExpandedToolPanels.tsx:813](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedToolPanels.tsx#L813), `:1545`; [ExpandedOutputViews.tsx:1194](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedOutputViews.tsx#L1194) | `test_p2_advanced_modeling`, `test_glm_type3_ss_and_validation` (`test_advanced_models.py`) |
| `STAT-29` | `manova_analysis` ([models.py:787-1023](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/advanced_models/models.py#L787)) | `POST /api/anova/manova` (`ManovaRequest`, `ManovaContrastRule`, [api.py:2685](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py#L2685)) | [ExpandedToolPanels.tsx:851](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedToolPanels.tsx#L851), `:1588`; [ExpandedOutputViews.tsx:1373](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedOutputViews.tsx#L1373) | `test_p2_advanced_modeling`, `test_manova_all_four_criteria` (`test_advanced_models.py`) |

---

## 4. Independent Mathematical & Statistical Verification (Observed Execution Results)

### 4.1 `GRAPH-10` Probability Distributions (Shifted-Threshold MLE Verification)
Tested with 6 adversarial samples (`normal_sym`, `left_skewed`, `tied_min`, `extreme_outlier`, `tiny_n4`, `huge_offset`):
- **Plotting positions & bands:** Exact Benard median ranks $(i - 0.3)/(n + 0.4)$ and pointwise Beta quantile bands $B^{-1}(\alpha/2; i, n - i + 1)$ (`graph_suite.py:337-343`) match Minitab standard defaults.
- **2-Parameter Exponential (`exponential_2p`):** Exact UMVUE/adjusted threshold $\hat{\beta} = \frac{n}{n-1}(\bar{x} - x_{(1)})$, $\hat{\theta} = x_{(1)} - \hat{\beta}/n < x_{(1)}$ verified numerically on `huge_offset` (`scale = 6.500000`, `threshold = 999999999.7`). Note: differs slightly from unshifted MLE $\hat{\theta}=x_{(1)}$ specifically to preserve finite $F(x_{(1)}) > 0$ for probability plotting.
- **3-Parameter Lognormal/Gamma/Loglogistic:** All threshold constraints $\theta < \min(x)$ and `fit_line` finiteness held across all 24 distribution $\times$ case pairs, **however**:
  - Normal (`skew ≈ 0`) and left-skewed datasets drove $\theta \to \text{lo\_bound} = x_{(1)} - 50\cdot\text{span}$ (`-202.0`, `-1020.0`) with inflated shape parameters (`gamma_3p shape = 26202.2`, `loglogistic_3p shape = 270.7`).
  - Tied minima and heavy right skew (`n=4`, outlier `500.0`) pinned $\theta \to \text{hi\_bound} = x_{(1)} - 10^{-6}\cdot\text{span}$.
  - Constant (`[5,5,5,5,5]`) and small (`[1,2,3]`) arrays returned HTTP `422` cleanly.

### 4.2 `CALC-01` & `DATA-06` Expression & Interval Recode Verification
- **AST Security:** Rejects non-whitelisted constructs (`__import__`), non-integer lag counts (`LAG(C1, 0)`, `LAG(C1, -1)`), invalid dates (`2025-02-30`), and type mismatches (`YEAR(T1)` on non-date strings).
- **Name Resolution:** Verified column names identical to function tokens (e.g., `LAG(LAG, 1)`, `SUM + 1`) resolve properly via `col_lookup` inside `ast.Name` without masking `ast.Call.func`.
- **Recode Boundaries:** Verified top-to-bottom first-match priority on overlaps (`[0, 50]` vs `[25, 75]`), degenerate point equality `[50, 50]` (`EXACT`), open intervals `(-inf, 0)`, explicit `missing_to`, and `422` rejection on `lower > upper` or empty `(10, 10)` / `[10, 10)`.

### 4.3 `STAT-18` Regression Prediction Verification
- **Independent OLS Verification (`y = 2x + e`, `x0 = 3.5`):** Exact agreement with `np.polyfit` + closed-form leverage $h_0 = \frac{1}{n} + \frac{(x_0 - \bar{x})^2}{\sum (x_i - \bar{x})^2}$: `diff_fit = 1.78e-15`, `diff_se = 2.78e-17`, `diff_pi_half = 5.55e-16`.
- **Stepwise + Box-Cox (`lambda = 0.5`) + Custom Reference Level:** Verified active subset selection drops excluded terms cleanly before computing leverage $x_0' (X'X)^{-1} x_0$, and `original_scale_fit = (0.5 * fit + 1)^2 = 14.7360` matches original-scale group magnitude cleanly.
- **Seen/Unseen Factor Levels:** Unseen level `"L99"` fails cleanly with HTTP `422`.

### 4.4 `STAT-27` Random-Factor GLM & Tukey LSMeans Verification
- **Balanced 2-Way Mixed (`Machine` Fixed, `Batch` Random, `Machine * Batch`):**
  - Exact Minitab Unrestricted EMS denominator `Machine * Batch` assigned to `Machine` and `Batch` ($F = 65.8601 / MS_{AB}$ exact to `< 1e-9`; variance components sum to `100.00%`).
- **One-Factor & ANCOVA Tukey LSMeans:**
  - 1-factor balanced GLM Tukey vs `one_way_anova`: `diff`, `ci_low`, `ci_high`, `adjusted_p` matched to `< 1e-8`; GLM reports true `SE(Diff) = s * sqrt(1/ni + 1/nj)` (`0.2248456`), whereas pre-existing `one_way_anova` (`stat_engine/hypothesis/tests.py:457`) reports Tukey q-denominator `s * sqrt(0.5*(1/ni + 1/nj))` (`0.1589899`, ratio $\sqrt{2}$).
  - Unbalanced ANCOVA (`Grp` + continuous `Cov`): verified adjusted LSMeans shift cleanly (`G1=15.487`, `G2=19.513`, `G3=24.500` at $\bar{x}_{cov} = 2.667$), exact `cov_params()` SEs, Studentized Range CIs/p-values, and non-overlapping grouping letters `A / B / C`.
- **Unbalanced Mixed & Negative-VC Cases:**
  - Unbalanced (`[7, 5]` cells) uses balanced-style interaction denominator rather than Type-III weighted EMS.
  - `MS_B < MS_AB` clamps `VarComp(B) = 0.0` while leaving ANOVA $F = 0.0612, p = 0.9423$ unaffected.

### 4.5 `STAT-29` MANOVA Custom Contrasts Verification
- **Full-Subspace 2-DF & 1-DF Partial Contrasts:** Verified both `[[1, -1, 0], [1, 1, -2]]` against built-in `Method` term (`Wilks' Lambda`, `Pillai's Trace`, `Lawley-Hotelling Trace`, `Roy's Largest Root` identical to `< 1e-6`), and tested non-orthogonal contrasts (`[1, -1, 0]` and `[1, 0, -1]`) on **unbalanced** `n = (4, 3, 5)` 1-way MANOVA (`Wilks = 0.00499`, `p = 6.18e-10`; `Wilks = 0.00325`, `p = 1.12e-10`) and **2-way MANOVA with interaction** (`[1, -1]` on `X` matched Type-III main `X` effect `Wilks = 0.187266`, `F = 15.1900`, `df1=2, df2=7`, `p = 0.002842` to 15 digits).

---

## 5. Exact Test-Count Reconciliation

| Invocation | Exact Count | Breakdown & Explanation |
|---|---|---|
| Phase 2 selected pytest (`test_stat_menu_complete.py`, `test_calc_complete.py`, `test_phase2_modules.py`) | **60 passed** | `14` (`test_stat_menu_complete.py` incl. `test_p3_*`) + `38` (`test_calc_complete.py` incl. 25 parametrized distributions) + `8` (`test_phase2_modules.py`) = **60**. (After Phase 3 added `test_p2_advanced_modeling`, these 3 files contain **61** tests.) |
| Phase 2 `generate_validation_manifest.py` pytest step `[3/4]` | **189 passed** | `184` tests in `tests/` (`pyproject.toml` `testpaths=["tests"]` at `e4f71c8`) + `4` tests in root `test_edge_cases.py` + `1` test wrapper in root `test_reference_cases.py` = **189**. |
| Phase 3 bare `pytest -q` | **185 passed** | `pyproject.toml` sets `testpaths = ["tests"]` (`L40`), so bare `pytest` collects only `tests/`: `184 + 1` (`test_p2_advanced_modeling`) = **185**. Root `test_edge_cases.py` and `test_reference_cases.py` are not collected by bare `pytest`. |
| Phase 3 `generate_validation_manifest.py` pytest step `[3/4]` | **190 passed** | Explicitly runs `pytest tests/ test_edge_cases.py test_reference_cases.py -q`: `185 + 4 + 1` = **190**. |
| Validation Manifest total (`293/293` -> `294/294`) | **+1 exact delta** | Formula (`generate_validation_manifest.py:118`): `ref_total (73) + nist_datasets (31) + pytest_passed (189 -> 190)` -> `293 -> 294`. |
| Duplication / Skip Audit | **0 skipped, overlap noted** | All collected tests actually executed with zero skipped/xfailed cases. However, step `[3/4]` runs both `tests/test_nist_strd.py` (`31` tests) and `test_reference_cases.py` (`1` wrapper), so the headline `294` total double-counts those `31 + 1` items alongside steps `[1/4]` and `[2/4]` (`262` distinct check/test assertions). |

---

## 6. API & UI Compatibility Findings

- **API Backward Compatibility:** Preserved across all modified endpoints:
  - `/api/graph/probability-plot-suite`: Strictly additive `Literal` distribution keys (`lognormal_3p`, `exponential_2p`, `gamma_3p`, `loglogistic_3p`).
  - `/api/calc/evaluate`: Preserves `"values"` and adds optional `"type"`; `evaluate_column_expression()` signature unchanged.
  - `/api/data/recode`: New fields (`interval_rules`, `missing_to`, `default_to`) all default empty/`None`; `mappings` remains supported (with default `[]`).
  - `/api/anova/glm` & `/api/anova/manova`: New fields (`random_factors`, `tukey_factors`, `contrasts`) default to `[]`, preserving fixed-model output identical to pre-Phase 3 responses when omitted.
  - `/api/calc/set-base` & `/api/calc/rng-status`: New additive endpoints.
- **UI Asset Synchronization:** `/api/system/validation-status` returns `verified: True` (`SIG-648313E3-20261202`), and all 18 files in `frontend/dist/` match `web_dist/` by SHA-256 (`0` mismatched), aside from 65 unpruned older chunk files in `web_dist/assets/`. Legacy cards without `p._modelSpec` cleanly omit the `Predict Response...` button without crashing.

---

## 7. Render Production Risks (`render.yaml` / `Dockerfile`)

| Risk Area | Observed Behavior | Severity |
|---|---|---|
| **Multi-worker / Multi-instance RNG isolation** | `render.yaml` deploys single-container `plan: free` Docker (`uvicorn ... --port $PORT`). Adding `--workers > 1` or scaling replicas breaks `POST /api/calc/set-base` across workers; single-worker deployments share one mutable global RNG stream across all concurrent web users and reset silently on free-tier spin-down. | **HIGH** |
| **RNG thread concurrency** | `get_rng(None)` shares one unprotected `np.random.Generator` across FastAPI threadpool threads after releasing `_LOCK`. | **HIGH** |
| **Probability fit CPU blocking** | `loglogistic_3p` nested `stats.fisk.fit` inside `minimize_scalar` takes `8.72s` for `n=20,000` on desktop hardware; can exceed Render HTTP request timeouts or freeze CPU on `0.1 vCPU` free plan for larger sheets. | **HIGH** |
| **Memory bloat in Regression Predict** | `AnalysisDialog.tsx` duplicates full raw input arrays inside `data._modelSpec` in React state & saved projects, re-sending training data on each predict request. | **MEDIUM** |
| **Container static asset path** | `Dockerfile` builds `frontend/dist/` cleanly inside container (`app.mount` prefers `frontend/dist` over `web_dist`), avoiding the stale files in local `web_dist/`. Ephemeral Docker filesystem requires no server DB persistence for worksheets (state is client-owned), except `/api/calc/set-base` loses server state on sleep/restart. | **LOW** |

---

## 8. Exact Tests Needed to Close Each Gap

1. **`test_rng_thread_safety_and_lock` (`tests/test_stat_menu_complete.py`):** Spawn 8+ concurrent threads calling `/api/calc/random-dist` after `POST /api/calc/set-base` (`seed=42`) and verify draws remain reproducible as a multiset/locked sequence without raising `ValueError`/corruption, plus verify session-scoped or documented per-request seed behavior.
2. **`test_prob_plot_3p_boundary_identification` (`tests/test_graph_suite.py`):** Test normal (`[-2..2]`), left-skewed (`skew < 0`), heavy-tie minima, and `n = 20,000` timing budget (`< 2.0s` once `loglogistic_3p` closed-form/direct 3P objective replaces nested `fisk.fit`), verifying explicit warnings/convergence flags when profile MLE hits search boundaries and matching `ddof=0` MLE consistency on `lognormal_3p`.
3. **`test_glm_unbalanced_mixed_and_neg_vc_flag` (`tests/test_advanced_models.py`):** Verify exact Type-III EMS denominators on unbalanced mixed designs, Restricted vs Unrestricted mode toggle if added, `raw_var_comp` / negative-estimate indicator, and 3-way factor interaction support.
4. **`test_manova_rank_deficient_estimability` (`tests/test_advanced_models.py`):** Test partial-cell MANOVA design checking truly estimable vs non-estimable contrasts using general rank-deficient projector `X^+ X` rather than rejecting all rank-deficient designs upfront, plus multiple contrast objects spanning different factors in one API call.
5. **`test_recode_mixed_text_with_default_to` (`tests/test_stat_menu_complete.py`):** Verify behavior of literal `"N/A"` vs arbitrary text (`"Unknown"`) when `interval_rules` + `default_to` are supplied.
6. **`test_regression_predict_compact_spec` (`tests/test_all_tool_subdialogs.py`):** Verify fitted-coefficient prediction or size bounds without duplicating 50k raw worksheet rows in UI state, plus Box-Cox inverse CIs/PIs and UI `reference_levels`.
7. **Manifest Hash & Count Hygiene:** Extend `compute_engine_sha256` to include `backend/graph_suite.py` and `backend/importer.py`, and deduplicate NIST StRD / Reference Case counts cleanly in `generate_validation_manifest.py`.

---

## 9. Independent Feature-by-Feature Minitab Parity Status

> **Note:** Classifications below reflect strict independent verification against Minitab conventions rather than self-reported internal consistency.

| Feature ID | Feature Name | Reported Registry Status | Independent Audit Classification | Justification |
|---|---|---|---|---|
| `GRAPH-10` | Probability Plot (`lognormal_3p`, `gamma_3p`, `exponential_2p`, `loglogistic_3p`) | `VALIDATED` | **`PARTIAL`** *(10 original `VALIDATED`; 4 new 3P/2P have boundary-unidentified behavior, `ddof=1` sigma mismatch on `lognormal_3p`, unweighted KS p-values, and slow `loglogistic_3p`)* | Core plotting ranks/bands work; 3P threshold optimization needs identifiability guards, MLE `ddof=0` consistency, AD p-value parity, and performance optimization. |
| `CALC-01` | Calculator (Lag/Date/Text Catalog) | `VALIDATED` | **`VALIDATED`** *(with `LOW-02` documented edge notes)* | AST safety, 21 Lag/Date/Text functions, type inference (`numeric`/`text`), and UI categorized picker work accurately and safely reject invalid syntax/dates. |
| `CALC-12` | Set Base / RNG Stream Policy | `VALIDATED` | **`NEEDS_CORRECTION`** *(on server concurrency & hosted multi-user isolation)* | Client `perRunSeedInput` override separation fixed repetition bug cleanly, **but** shared `_STREAM_GEN` is not lock-held during NumPy draws (`HIGH-01`) and breaks multi-user/restart Render parity. |
| `DATA-06` | Interval-Range Recode UI & Backend | `VALIDATED` | **`VALIDATED`** *(with `LOW-01` missing-token edge note)* | Boundaries (`<=`, `<`, open endpoints), overlaps, gaps, missing preservation, UI validation, and HTTP `422` guards verified cleanly. |
| `STAT-18` | Regression Predict Modal | `VALIDATED` | **`VALIDATED`** *(for fitted CI/PI/categorical prediction; `MEDIUM-03` payload/UI reference-level/BC-interval caveats)* | Exact OLS prediction fit, `se_fit`, CI/PI match closed-form derivations (`< 1e-14`), categorical level validation works; recommend optimizing state footprint and exposing `reference_levels` + back-transformed CIs. |
| `STAT-27` | GLM Random Factors & Tukey LSMeans | `VALIDATED` | **`PARTIAL`** | Exact Unrestricted EMS on **balanced** 2-way mixed designs and exact Tukey-Kramer LSMeans on fixed/ANCOVA/single-error mixed designs verified; unbalanced Type-III mixed EMS coefficients (`n_eff`), Restricted model option, negative-VC disclosure, and subdialog placement remain partial. |
| `STAT-29` | MANOVA Custom Linear Contrasts | `VALIDATED` | **`PARTIAL`** | Multi-df full-subspace, partial-subspace, non-orthogonal, and 2-way interaction contrasts agree with SAS/statsmodels criteria (`< 1e-6`), **but** rank-deficient designs with empty cells are rejected upfront before testing estimable contrasts and UI handles one contrast block at a time. |

---

## 10. Deployment Readiness Conclusion

- **Safe for single-user / desktop distribution?** **YES**, with low operational risk when running locally (`app.py` / `desktop_app.py`) under single-user sequential workflows.
- **Safe for public multi-user Render deployment as-is?** **CONDITIONAL (Recommend 2 targeted hotfixes first):**
  1. Hold `rng_state._LOCK` around actual Generator consumption (e.g., `draw_from_rng(seed, fn)`) or use explicit client-passed/per-session streams so concurrent Render requests cannot race `_STREAM_GEN` or leak seeds across tenants.
  2. Optimize `loglogistic_3p` threshold fitting (closed-form log-logistic log-PDF objective instead of nested `stats.fisk.fit` — eliminating the `8.7s` latency at `n=20,000`) and return an explicit warning/flag on boundary-pinned 3P MLE fits.
