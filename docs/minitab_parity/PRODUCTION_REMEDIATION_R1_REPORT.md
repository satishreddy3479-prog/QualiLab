# SixSigma — Production Remediation R1 Report

- **Remediation Date:** `2026-12-02`
- **Pre-Remediation Git Checkpoint Tag:** `checkpoint-pre-r1` (`f0ecc01`)
- **Historical Audit Baseline:** `e4f71c8` (Phase 2) & `f0ecc01` (Phase 3), documented in [PHASE2_PHASE3_INDEPENDENT_AUDIT.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/PHASE2_PHASE3_INDEPENDENT_AUDIT.md)
- **Post-Remediation Validation Build ID:** `SIG-A270FF48-20261202`
- **Runtime SHA-256 (`54` files in `stat_engine/` + `backend/`):** `a270ff48eb9056cbecafab695f440f0e63d531b9b8e695fc316aa6c6b84d10e2`

---

## 1. Executive Verdict

**Verdict: `PASS`** *(for Single-Instance / Desktop & Docker Render Free-Tier Deployment; Cross-Worker Shared Mutable State Intentionally Unsupported — Use Explicit Per-Run Seeds Across Multi-Worker Replicas)*

All **2 HIGH**, **4 MEDIUM**, and **3 LOW** audit findings raised against checkpoints `e4f71c8` and `f0ecc01` have been resolved without relaxing tests, fabricating outputs, or breaking backward API/project compatibility. Every verification suite (`31/31` NIST StRD, `73/73` hand-calculated reference checks, `165` unique non-overlapping pytest tests / `197` pytest executions including wrappers, TypeScript `tsc --noEmit`, and `18/18` bit-identical frontend/backend asset parity) passed cleanly after all edits.

---

## 2. Finding-by-Finding Remediation Summary (R1-A through R1-H)

### R1-A (`HIGH-01`): `CALC-12` — RNG Isolation & Ownership
- **Original Finding:** `get_rng(None)` released `_LOCK` before executing NumPy generator draws on a single shared `_STREAM_GEN`, creating a thread-safety race on concurrent AnyIO threads, cross-user Set Base leakage, stale UI `calcSeed` after Render sleep/restart, and omitted DOE seed inputs in UI.
- **Root Cause:** Mutable `PCG64` generator instance shared across requests and sessions without thread ownership, combined with static UI state never re-syncing against server state.
- **Exact Fix:**
  - Redesigned `stat_engine/data_calc/rng_state.py` around per-session `_SessionRngState` entries (`OrderedDict` capped at `4096` sessions) keyed by sanitized `X-SixSigma-Session` header (via `ContextVar`, defaulting to `"default"` for direct callers).
  - Under `state.lock`, `get_rng(None)` atomically spawns a dedicated child stream via `state.root_seq.spawn(1)[0]` and increments `draw_count`, returning an exclusively owned, unshared `np.random.Generator(PCG64(child_seq))`. Explicit seeds return isolated `Generator(PCG64(explicit_seed))` without touching session state.
  - Added FastAPI HTTP middleware (`backend/api.py`) binding `X-SixSigma-Session` per request and updated `create_optimal_doe` (`stat_engine/doe/advanced_doe.py`, `OptimalDoeRequest`) to follow the unified `get_rng(seed)` policy when `seed=None`.
  - Updated `/api/calc/set-base` and `/api/calc/rng-status` payloads to report `session_id`, `process_pid`, `scope: "session-in-memory"`, `worker_shared: False`, and explicit restart/container-sleep documentation (`persistence_note`).
  - Updated `frontend/src/utils/api.ts` (persistent per-tab `X-SixSigma-Session` UUID), `App.tsx` (mount & focus `GET /api/calc/rng-status` resync clearing stale `calcSeed` after server restart/sleep), `CalcToolDialog.tsx`, and `WorksheetToolDialog.tsx` (exposed optional randomization `seed` inputs across Factorial, RSM, Mixture, and Optimal DOE generators).
- **Concurrent / Multi-Worker Semantics:** Parallel requests in one session safely draw from disjoint spawned child `PCG64` streams without internal state corruption; cross-worker/restart determinism requires explicit per-run seeds (documented in API & UI; no false claim of global multi-worker memory sharing).

### R1-B (`HIGH-02`): `GRAPH-10` — Probability Fitting, Identifiability, GOF & Performance
- **Original Finding:** Bounded 3P MLE accepted boundary-pinned solutions on symmetric/left-skewed (`lo_bound`) and tied-minima/outlier (`hi_bound`) inputs with `opt.success=True`; `lognormal_3p` mixed `ddof=0` optimization with `ddof=1` sigma reporting; known-parameter `stats.kstest` p-values were reported under `"anderson_darling"`; nested `stats.fisk.fit` caused `8,723 ms` latency at `n=20,000`.
- **Exact Fix (`backend/graph_suite.py`):**
  - Replaced `stats.fisk.fit` inside `_fit_threshold_distribution("loglogistic_3p")` with a vectorized 2D damped Newton-Raphson logistic MLE on $\ln(x - \theta)$ (`_loglogistic_2p_profile`), and replaced nested `stats.gamma.fit` with an $O(n)$ sufficient-statistic digamma/trigamma Newton solver (`_gamma_2p_profile`).
  - Added `_optimize_identifiable_3p_threshold`: scans a 56-point geometric profile grid across `[lo_bound, hi_bound]`, brackets an interior local maximum before running `minimize_scalar`, and rejects monotone lower-bound ($\theta \to -\infty$) or upper-bound ($\theta \to x_{(1)}^-$) collapses with explicit `ValidationError` diagnostics (no silent distribution substitution).
  - Aligned `lognormal_3p` reported `scale_sigma` to `ddof=0` MLE consistency matching its log-likelihood.
  - Replaced ordinary `stats.kstest` p-values in `compute_multi_probability_plot` with `_estimated_ad_pvalue`: Stephens (1986) Normal/Lognormal (`a2_adjusted`), Exponential 1P (`Table 4.11`), Sukhatme-reduced Exponential 2P (`spacings` -> `Table 4.11`), Weibull/SEV/LEV (`Table 4.17`), and Logistic/Loglogistic (`Table 4.22`), while returning `p_value: None` (`*` in Minitab UI) with explicit `p_value_method` for 2P Gamma and 3P threshold models.

### R1-C (`MEDIUM-01`): `STAT-27` — Mixed-Model GLM Exact Type-III EMS & Diagnostics
- **Original Finding:** Unbalanced mixed GLM used unweighted `MS(A * B)` and 1-way `grp_sizes` instead of exact Type-III EMS weights, silently clamped negative variance components without raw disclosure, lacked explicit 3+-way interaction scope notices, and scaled all Tukey variances uniformly by `d_ms / ms_err`.
- **Exact Fix (`stat_engine/advanced_models/models.py`, `ExpandedOutputViews.tsx`):**
  - Derived exact Type-III EMS coefficients directly from orthonormal residual-projection matrices: $c_{t,u} = \|Q_t^T Z_u\|_F^2 / \nu_t$ where $Q_t = \text{orth}(X (X^T X)^{-1} L_t^T)$.
  - Solved exact denominator linear systems $C_{\mathcal{E}_t, \mathcal{E}_t} w = c_{t, \mathcal{E}_t}$ to obtain exact Satterthwaite synthetic MS, DF, and weighted denominator labels (preserving `1.0 * MS(A*B)` on balanced 2-way models).
  - Solved $C_{\mathcal{R}, \mathcal{R}} \hat{\sigma}_{\text{raw}}^2 = \text{MS}_{\mathcal{R}} - \text{MS}_e \mathbf{1}$ for Type-III variance components and reported both `raw_var_comp` and clamped `var_comp = max(0, raw)`, plus `clamped` flag and `diagnostic` strings in UI and JSON.
  - Used mixed covariance sandwich $(X^T X)^{-1} X^T \hat{V} X (X^T X)^{-1}$ (`se_basis: "mixed_sandwich"`) for fixed-factor Tukey LSMeans on unbalanced/covariate mixed models, while keeping random factors explicitly rejected for Tukey.
  - Surfaced `model_assumptions` and explicit `unsupported_features_warning` for omitted 3+-way factor interactions and Unrestricted-only mixed modeling (`STAT-27` remains accurately classified `PARTIAL`).

### R1-D (`MEDIUM-03`): `STAT-18` — Compact Regression Predict Spec, Reference Levels & Box-Cox Intervals
- **Original Finding:** `AnalysisDialog.tsx` duplicated full training columns in `_modelSpec`, ignored UI categorical `reference_levels`, and Box-Cox predictions lacked original-scale intervals and retransformation bias documentation.
- **Exact Fix (`stat_engine/regression/linear.py`, `backend/api.py`, `AnalysisDialog.tsx`, `RegressionPredictModal.tsx`):**
  - Emitted lightweight `fitted_spec` (<2 KB sufficient statistics: `beta`, `xtx_inv`, `s`, `df_err`, `active_specs`, `categorical_meta`, `predictor_means`, `boxcox_info`) from `fit_linear_regression`; updated `predict_linear_regression` & `RegressionPredictRequest` to accept `fitted_spec` cleanly while retaining full backward compatibility for raw payloads.
  - Added UI categorical `referenceLevels` selector in `AnalysisDialog.tsx` and validated `reference_levels` against `fitted_spec` in backend.
  - Added `original_scale_median_ci_low/high`, `original_scale_pi_low/high`, domain checks ($\lambda v + 1 > 0$), and explicit `original_scale_note` explaining Jensen's inequality (conditional median vs arithmetic mean).

### R1-E (`MEDIUM-04`): `STAT-29` — MANOVA Custom Contrast Estimability
- **Original Finding:** `manova_analysis` crashed in `MANOVA.from_formula` and rejected `rank_x < q_cols` upfront, blocking truly estimable contrasts on rank-deficient empty-cell designs; UI supported only one contrast block.
- **Exact Fix (`stat_engine/advanced_models/models.py`, `ExpandedToolPanels.tsx`):**
  - Computed thin-SVD row-space projector $P_{\text{row}} = V_r V_r^T$ and $(X^T X)^+$ from `fit_y0.model.exog` without requiring full column rank upfront (guiding residual DF $\ge p$ and non-singular $E_{\text{sscp}}$).
  - Checked per-row contrast estimability ($\| \ell_i (I - P_{\text{row}}) \|_\infty \le 10^{-6} \max(1, \|\ell_i\|_2)$) separately from contrast-collection rank (`matrix_rank(L) < rows(L)`), evaluating valid contrasts via `statsmodels.multivariate.multivariate_ols._multivariate_test`.
  - Updated `ExpandedToolPanels.tsx` to support adding multiple MANOVA contrast blocks per run (`+ Add Contrast`).

### R1-F (`LOW-01`, `LOW-02`): `DATA-06` & `CALC-01`
- **`DATA-06` (`backend/importer.py`, `backend/api.py`, `WorksheetToolDialog.tsx`):** Added `recode_values_with_meta`, consistent `"*"` normalization across non-empty missing tokens (`NA`, `N/A`, `NaN`, `null`, `none`, `*`) while preserving trailing blank trims, checked explicit mappings prior to generic missing normalization, preserved mixed text source values by default (`default_to` when set), and added interval overlap detection returning `warnings`.
- **`CALC-01` (`stat_engine/data_calc/operations.py`, `CalcToolDialog.tsx`):** Preserved trailing empty cells inside active column evaluation ranges, trimmed only grid padding beyond populated worksheet rows in UI, supported column headers with spaces via safe `_` aliases and Minitab `'Col Name'` / `[Col Name]` rewrite (`_prepare_calc_columns`), and enabled safe length-1 pure scalar expressions (`UPPER("hello")`, `SQRT(16) + 2`).

### R1-G (`MEDIUM-02`) & R1-H (`LOW-03`): Validation Manifest & Asset Hygiene
- **`stat_engine/core/validation_hash.py` & `generate_validation_manifest.py`:** Expanded `HASH_SCOPE_DIRS` to hash all **`54`** `.py` files across both `stat_engine/**/*.py` AND `backend/*.py` (including `graph_suite.py`, `importer.py`, `export.py`, `api.py`, `rng_state.py`, `models.py`). Deduplicated aggregate manifest reporting into explicit non-overlapping `unique_checks_passed / unique_checks_total` (`272/272`) vs `total_test_executions` (`304`) across separated NIST (`31`), Reference (`73`), Pytest (`165` unique / `197` executions), Frontend (`2`), and Integrity (`1`) categories.
- **Asset Hygiene (`frontend/dist/` & `web_dist/`):** Built production bundle via `tsc && vite build`, verified all `18` active files in `frontend/dist/`, confirmed zero references to `73` orphaned legacy files in `web_dist/assets/`, pruned those `73` unused files, and verified `18/18` exact SHA-256 bit parity.

---

## 3. Changed & Added Files

| File Path | Reason for Change |
|---|---|
| [stat_engine/data_calc/rng_state.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/data_calc/rng_state.py) | R1-A: Session-isolated, lock-guarded `SeedSequence.spawn` PCG64 ownership & restart/worker status metadata |
| [stat_engine/doe/advanced_doe.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/doe/advanced_doe.py) | R1-A: Align `create_optimal_doe` (`seed: int \| None = 42`) with `get_rng` policy |
| [backend/graph_suite.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/graph_suite.py) | R1-B: Interior-maximum 3P identifiability guards, vectorized Newton MLE (`gamma_3p`, `loglogistic_3p`), `ddof=0` lognormal MLE, Stephens/Sukhatme AD p-values (or `*`) |
| [stat_engine/advanced_models/models.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/advanced_models/models.py) | R1-C & R1-E: Exact Type-III EMS matrix weights, raw VC disclosure, mixed Tukey sandwich, 3-way scope warnings; rank-deficient MANOVA contrast estimability |
| [stat_engine/regression/linear.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/regression/linear.py) | R1-D: Compact sufficient-statistic `fitted_spec`, `reference_levels` validation on `fitted_spec`, Box-Cox conditional-median CI & quantile PI + note |
| [backend/importer.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/importer.py) | R1-F: Consistent missing token normalization, mixed-text policy, overlap detection (`recode_values_with_meta`) |
| [stat_engine/data_calc/operations.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/data_calc/operations.py) | R1-F: Trailing blank preservation, spaced header `'Col Name'` / `_` / `[Col]` identifiers, scalar Calc expressions |
| [backend/api.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py) | R1-A/D/F: `X-SixSigma-Session` RNG middleware, `OptimalDoeRequest` optional seed, `RegressionPredictRequest.fitted_spec`, `recode` warnings |
| [stat_engine/core/validation_hash.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/core/validation_hash.py) | R1-G: Include `backend/*.py` + `stat_engine/**/*.py` (`54` files) in `HASH_SCOPE_DIRS`; expose deduplicated status counts |
| [generate_validation_manifest.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/generate_validation_manifest.py) | R1-G: Eliminate double counting (`272` unique vs `304` executions), run separate frontend & integrity checks, update `backend/validation_manifest.json` |
| [frontend/src/utils/api.ts](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/utils/api.ts) | R1-A: Per-tab `X-SixSigma-Session` UUID header and `getStat` helper |
| [frontend/src/App.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/App.tsx) | R1-A: Live `GET /api/calc/rng-status` resync on mount/focus & accurate session status indicator |
| [frontend/src/components/CalcToolDialog.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/CalcToolDialog.tsx) | R1-A & R1-F: Sync Set Base status/persistence note, active-row slicing, spaced header double-click insertion |
| [frontend/src/components/WorksheetToolDialog.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/WorksheetToolDialog.tsx) | R1-A & R1-F: Optional DOE randomization seed inputs & interval recode overlap status notice |
| [frontend/src/components/AnalysisDialog.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/AnalysisDialog.tsx) | R1-D: Store compact `_modelSpec.fitted_spec` without raw arrays + UI categorical reference-level selector |
| [frontend/src/components/RegressionPredictModal.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/RegressionPredictModal.tsx) | R1-D: Use `fitted_spec` + display Box-Cox `Orig Fit (Med)`, `Orig Med CI`, `Orig PI`, and methodology note |
| [frontend/src/components/ExpandedToolPanels.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedToolPanels.tsx) | R1-E: Multi-contrast builder UI (`+ Add Contrast`) for MANOVA |
| [frontend/src/components/ExpandedOutputViews.tsx](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/frontend/src/components/ExpandedOutputViews.tsx) | R1-C: Display GLM `Raw Est` variance component column, clamping markers, `model_assumptions`, and `unsupported_features_warning` |
| `frontend/dist/` & `web_dist/` | R1-H: Rebuilt production assets (`18/18` bit-identical SHA-256 match) & pruned `73` unreferenced stale chunks |
| [backend/validation_manifest.json](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/validation_manifest.json) | R1-G: Regenerated manifest `SIG-A270FF48-20261202` |
| [tests/test_production_remediation_r1.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/tests/test_production_remediation_r1.py) | New R1 regression suite (`7` tests) verifying every remediation requirement |
| [docs/minitab_parity/MINITAB_PARITY_REGISTRY.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/MINITAB_PARITY_REGISTRY.md), [VALIDATION_RESULTS.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/VALIDATION_RESULTS.md), [STATISTICAL_METHOD_DIFFERENCES.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/STATISTICAL_METHOD_DIFFERENCES.md), [GRAPH_PARITY_SPECIFICATION.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/GRAPH_PARITY_SPECIFICATION.md) | SixSigma naming alignment & accurate post-R1 verification statuses |

---

## 4. Before / After Test & Validation Verification

| Verification Layer | Pre-R1 (`f0ecc01`) | Post-R1 (`SIG-A270FF48-20261202`) | Observed Notes |
|---|---|---|---|
| Hand-Calculated Reference Cases | `73/73` passed | **`73/73` passed** | Tolerance `< 0.001` (`test_reference_cases.py`) |
| NIST StRD Reference Datasets | `31/31` passed | **`31/31` passed** | Exact LRE thresholds satisfied (`tests/data/strd`) |
| Full Pytest Suite (`tests/ + test_edge_cases.py + test_reference_cases.py`) | `190` passed (`185` in `tests/`) | **`197` passed (`192` in `tests/`, `165` unique non-overlapping, `0` skipped, `0` failed)** | Includes `+7` tests in `tests/test_production_remediation_r1.py`; `31` NIST + `1` ref wrapper excluded from unique count |
| Frontend Build & Typecheck | Clean | **`tsc --noEmit` + `vite build` passed (`11.33s`)** | `frontend_checks: 2/2` |
| Runtime Integrity Hash | `49` files (`stat_engine/` only) | **`54` files (`stat_engine/` + `backend/`)** | Live `/api/system/validation-status` returns `verified: True`, `VALIDATED` |
| Unique Checks vs Total Executions | Misreported `294/294` (double-counted `32` items) | **`272/272` unique** \| **`304` total executions** | Zero double-counting |

---

## 5. Probability Fitting Latency Benchmarks & Adversarial Matrix (`GRAPH-10`)

Measured live via `compute_multi_probability_plot` over **5 repeated trials per `(n, distribution)`**:

| Sample Size (`n`) | `lognormal_3p` Med / Worst | `gamma_3p` Med / Worst | `exponential_2p` Med / Worst | `loglogistic_3p` Med / Worst |
|---|---|---|---|---|
| `100` | `3.37 ms` / `3.54 ms` | `4.97 ms` / `8.54 ms` | `1.91 ms` / `3.42 ms` | `10.95 ms` / `12.34 ms` |
| `1,000` | `5.80 ms` / `6.94 ms` | `9.37 ms` / `11.50 ms` | `3.97 ms` / `6.10 ms` | `21.14 ms` / `25.94 ms` |
| `5,000` | `18.81 ms` / `18.91 ms` | `24.94 ms` / `29.43 ms` | `13.49 ms` / `13.62 ms` | `64.25 ms` / `68.03 ms` (`-96.7%` vs `1,974 ms`) |
| `20,000` | `104.11 ms` / `113.84 ms` | `122.17 ms` / `129.63 ms` | `86.73 ms` / `94.04 ms` | **`289.27 ms` / `299.40 ms`** (`-96.7%` vs `8,723 ms`) |

**Adversarial & Boundary Matrix:**
- `normal_sym` (`[-2..2]`): `lognormal_3p`, `gamma_3p`, `loglogistic_3p` -> **REJECTED (`422`, 1.7–8.6 ms)**; `exponential_2p` -> `OK` (`th=-2.312`)
- `left_skewed`: `lognormal_3p`, `gamma_3p`, `loglogistic_3p` -> **REJECTED (`422`, 1.4–14.2 ms)**
- `tied_min` (`[10,10,10,12,15,22,30]`): `lognormal_3p`, `gamma_3p`, `loglogistic_3p` -> **REJECTED (`422`, 1.5–7.7 ms)**
- `extreme_outlier` (`[1,1.1,1.2,1.3,1.4,500]`): `lognormal_3p`, `gamma_3p`, `loglogistic_3p` -> **REJECTED (`422`, 1.6–10.2 ms)**
- `constant` (`[5,5,5,5,5]`) & `too_small_n3` (`[1,2,3]`): All 4 distributions -> **REJECTED (`422`, <= 0.1 ms)**

---

## 6. RNG Concurrency & Isolation Results (`CALC-12`)

Verified via `test_r1_a_rng_isolation_concurrency_and_restart`:
- **8-thread stress test (`12` concurrent `POST /api/calc/random-dist` draws on an active `Set Base=555` session):** `12/12` HTTP `200`, `12` unique independent child `PCG64` draws, exact `draw_count == 12`, zero BitGenerator exceptions or corruption.
- **Multi-user session isolation (`X-SixSigma-Session: user_alpha` vs `user_beta`):** Clearing `user_beta` preserved `user_alpha` `base_seed == 42` and `draw_count == 1`.
- **Restart & container-sleep behavior:** `reset_all_rng_sessions()` cleared in-memory streams cleanly (`base_seed: None`, `stream_active: False`), matching documented `worker_shared: False` semantics and `App.tsx` live resync.

---

## 7. Remaining Limitations & Updated Parity Classifications

- **Remaining Documented Scope Limits (No Silent Approximations):**
  1. **Multi-worker / sticky-less cloud scaling:** In-memory session `Set Base` streams do not span separate OS worker processes (`render.yaml` deploys 1 single-process `uvicorn` container); multi-worker deployments must use explicit per-run seeds for deterministic replay across workers.
  2. **GLM Mixed Model (`STAT-27`):** SixSigma fits the Unrestricted mixed model with main factors, covariates, and pairwise 2-way interactions only; 3-way+ interaction terms and Minitab's Restricted mixed model toggle remain unsupported and are explicitly flagged when relevant.
  3. **Estimated-shape/threshold AD P-values (`GRAPH-10`):** `gamma`, `weibull_3p`, `lognormal_3p`, `gamma_3p`, and `loglogistic_3p` omit analytical p-values (`None` / `*`, matching Minitab) because parameter-free null tables do not exist when unknown shape/threshold parameters are estimated.

| Feature ID | Audit Pre-R1 Classification | Post-R1 Classification | Basis |
|---|---|---|---|
| `CALC-01` | `VALIDATED` (low caveat) | **`VALIDATED`** | Trailing empties, spaced headers (`_`, `'Col Name'`, `[Col]`), scalar expressions verified |
| `CALC-12` | `NEEDS_CORRECTION` | **`VALIDATED`** | Session isolation + atomic `SeedSequence.spawn` thread safety + UI resync + DOE alignment verified (`worker_shared=False` documented) |
| `DATA-06` | `VALIDATED` (low caveat) | **`VALIDATED`** | Consistent `*` missing normalization, mixed-text policy, overlap detection verified |
| `STAT-18` | `VALIDATED` (medium caveat) | **`VALIDATED`** | Compact `fitted_spec`, UI `reference_levels`, documented Box-Cox conditional-median CI & quantile PI verified |
| `STAT-27` | `PARTIAL` | **`PARTIAL`** | Balanced & unbalanced 2-way Unrestricted Type-III EMS, raw+clamped VC, mixed Tukey LSMeans verified; Restricted & 3+-way interactions explicitly scoped as unsupported |
| `STAT-29` | `PARTIAL` | **`VALIDATED`** | Empty-cell rank-deficient estimable contrasts (`< 1e-6`), distinct non-estimable vs rank-deficient errors, non-orthogonal/unbalanced contrasts & multi-contrast UI verified |
| `GRAPH-10` | `PARTIAL` | **`VALIDATED`** | Identifiable 3P MLE guards, `ddof=0` lognormal consistency, fast vectorized Newton solvers (`289.27 ms` median at `n=20k`), Stephens/Sukhatme estimated AD p-values (or Minitab `*`) verified |
