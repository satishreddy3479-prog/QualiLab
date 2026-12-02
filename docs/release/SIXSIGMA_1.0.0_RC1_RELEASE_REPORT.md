# SixSigma `1.0.0-rc1` — Final Release Stabilization Report & Manifest

- **Release Candidate Tag / Target:** `SixSigma 1.0.0-rc1`
- **Report Date:** `2026-12-02`
- **Repository Path:** `C:\Users\Satishreddy Padala\Downloads\qualilab-desktop`
- **Git HEAD Commit SHA:** `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f`
- **Preserved Checkpoint Tag:** `checkpoint-pre-r1` -> commit `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f`
- **Runtime Integrity Manifest:** `SIG-98E23929-20261202` (`2026-12-02T12:40:33.736218+00:00`)
- **Engine SHA-256 (`54` Python files across `stat_engine/` + `backend/`):** `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad`

---

## 1. Phase 1 — Release-Critical Hardening Summary

| Item | Component / File | Change & Verified Behavior |
|---|---|---|
| Weibull 3P Identifiability (`GRAPH-10`) | [backend/graph_suite.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/graph_suite.py) (`_weibull_2p_profile`, `_optimize_identifiable_3p_threshold`, `_fit_threshold_distribution`) | Replaced unconstrained `stats.weibull_min.fit` with overflow-safe log-sum-exp softmax score + Newton-Raphson/`brentq` solver routed through the 56-point interior-maximum threshold scan; enforces regular `shape > 1.0 + 1e-4` so boundary collapses (`shape <= 1`), tied minima, extreme right outliers, and insufficient samples (`n < 4`) reject HTTP `422` while `45/45` synthetic 3P Weibull fits (`n=100, 500, 2000`) converge accurately. |
| Left-Skewed Loglogistic 3P & Negative Observations (`GRAPH-10`) | [backend/graph_suite.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/graph_suite.py) (`_loglogistic_2p_profile`), [STATISTICAL_METHOD_DIFFERENCES.md](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/docs/minitab_parity/STATISTICAL_METHOD_DIFFERENCES.md) | Fixed Newton-Raphson overshoots on strongly left-skewed `log(x - θ)` using median/IQR initialization, Armijo backtracking line search, and BFGS fallback. Statistical rule: 3-parameter Loglogistic has strictly positive excess right-skewness; symmetric/left-skewed data yield profile $\ell(\theta)$ increasing monotonically as $\theta \to -\infty$, making $\theta$ unidentifiable (reject `422`). Genuine right-skewed datasets with negative observations (`-150 + X`) across all 4 threshold models (`weibull_3p`, `lognormal_3p`, `gamma_3p`, `loglogistic_3p`) and `exponential_2p` succeed (`HTTP 200`). |
| RNG Idle TTL & LRU Cap (`CALC-12`) | [stat_engine/data_calc/rng_state.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/data_calc/rng_state.py), [backend/api.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py) | Added optional idle TTL expiration (`_DEFAULT_SESSION_TTL_SECONDS = 86400.0`, configurable via `SIXSIGMA_RNG_SESSION_TTL_SECONDS`; `<= 0` disables TTL) tracking `last_accessed` and pruning expired entries from the `OrderedDict` front while strictly preserving the `4,096` session maximum and LRU eviction order. Documented in API comments and `persistence_note` that `X-SixSigma-Session` / `X-Qualilab-Session` are unauthenticated RNG-stream isolation keys only, never authentication tokens. |
| Statsmodels Pin & MANOVA Guard (`STAT-29`) | [requirements.txt](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/requirements.txt), [pyproject.toml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/pyproject.toml), [stat_engine/advanced_models/models.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/stat_engine/advanced_models/models.py) | Pinned `statsmodels==0.15.0` across both manifests (verified `cp312` manylinux/Windows/macOS wheels on PyPI). Wrapped `statsmodels.multivariate.multivariate_ols._multivariate_test` in `_evaluate_sscp_manova(...)` with compatibility fallback `_manova_stats_from_sscp(...)` computing exact Wilks' Lambda, Pillai's Trace, Hotelling-Lawley Trace, and Roy's Greatest Root F-approximations (verified equivalent to `< 1e-12` when `_multivariate_test` is patched out). |
| RC1 Stabilization Tests | [tests/test_release_stabilization_rc1.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/tests/test_release_stabilization_rc1.py) | Added 3 dedicated RC1 tests without modifying or relaxing any pre-existing tests (`git diff checkpoint-pre-r1` across all pre-existing test files is empty). |

---

## 2. Git Working-Tree Status & Dependency Versions

### Git Working-Tree Status
- **Modified tracked source/config/doc files (`25`):** `backend/api.py`, `backend/graph_suite.py`, `backend/importer.py`, `backend/validation_manifest.json`, `docs/minitab_parity/{GRAPH_PARITY_SPECIFICATION,MINITAB_PARITY_REGISTRY,STATISTICAL_METHOD_DIFFERENCES,VALIDATION_RESULTS}.md`, `frontend/src/{App.tsx,utils/api.ts}`, `frontend/src/components/{AnalysisDialog,CalcToolDialog,ExpandedOutputViews,ExpandedToolPanels,RegressionPredictModal,WorksheetToolDialog}.tsx`, `generate_validation_manifest.py`, `pyproject.toml`, `requirements.txt`, `stat_engine/advanced_models/models.py`, `stat_engine/core/validation_hash.py`, `stat_engine/data_calc/{operations,rng_state}.py`, `stat_engine/doe/advanced_doe.py`, `stat_engine/regression/linear.py`.
- **Rebuilt frontend static bundle:** `web_dist/index.html` modified + legacy hashed chunks pruned (`18/18` bit-identical SHA-256 parity with `frontend/dist/`).
- **Untracked additions (`6`):** `audit_r1/`, `docs/audit/`, `docs/release/`, `docs/minitab_parity/PHASE2_PHASE3_INDEPENDENT_AUDIT.md`, `docs/minitab_parity/PRODUCTION_REMEDIATION_R1_REPORT.md`, `tests/test_production_remediation_r1.py`, `tests/test_release_stabilization_rc1.py`.

### Verified Dependency Versions
- **Local Python Runtime:** `3.14.8` *(Dockerfile runtime base is `python:3.12-slim`)*
- **Pinned / Installed Python Packages (`pip check`: `No broken requirements found.`):**
  - `statsmodels==0.15.0` (exact pin) | `numpy==2.5.5` (`>=1.26.0`) | `scipy==1.18.1` (`>=1.12.0`) | `pandas==3.1.1` (`>=2.2.0`)
  - `fastapi==0.165.0` | `uvicorn==0.55.0` | `pydantic==2.14.4` | `starlette==1.10.0` | `scikit-learn==1.9.1` | `openpyxl==3.1.5` | `python-docx==1.2.0` | `fpdf2==2.9.0` | `pillow==13.0.0` | `python-multipart==0.0.34`
- **Frontend Toolchain:** Node `v24.21.0`, TypeScript `5.9.3`, Vite `6.4.6` (`esbuild@0.25.12`), `0` npm audit vulnerabilities.

---

## 3. Phase 2 — Docker & Production Runtime Verification

| Check | Command / Scope | Observed Result | Classification |
|---|---|---|---|
| Linux `python:3.12-slim` Docker Build | `docker build --platform linux/amd64 -t sixsigma-rc1:test .` | Command failed: `'docker' is not recognized` (`where.exe docker` missing; `wsl --status` indicates WSL2 not installed on this Windows host). | **`NOT VERIFIED`** *(Blocked by host environment lacking Docker Engine)* |
| Python Dependency Resolution | `.venv\Scripts\python.exe -m pip check` & `pip install --dry-run -r requirements.txt` | `No broken requirements found.`; `statsmodels==0.15.0` PyPI metadata confirms `cp312-manylinux_2_27_x86_64` & `aarch64` wheels exist. | `VERIFIED` *(Native / PyPI metadata)* |
| Production Frontend Build & Asset Parity | `cd frontend && npm ci && npm run build` | `npm ci` (`75` packages, `0` vulnerabilities); `tsc && vite build` exited `0` in `11.68s`; `frontend/dist` (`18` files) == `web_dist` (`18` files) (`exact_parity: True`). | `VERIFIED` |
| Production Uvicorn Startup & Live HTTP Suite | `.venv\Scripts\python.exe audit_r1\verify_server_runtime.py` (`uvicorn backend.api:app --host 127.0.0.1 --port 8011`) | Zero stderr tracebacks/warnings; `/api/health` (`200 {"status": "ok"}`), `/api/system/validation-status` (`SIG-98E23929-20261202`, `VALIDATED`), `/` + `5/5` entry assets (`200`), `9/9` stat endpoints (`descriptive`, `one-sample-t`, `capability/normal`, `spc/imr`, `msa/gage-rr`, `regression`, `glm`, `manova`, `weibull_3p` -> `200`), RNG endpoints (`set-base`, `random-dist`, `rng-status` with `ttl=86400.0` -> `200`). | `VERIFIED` *(Native Windows host)* |

---

## 4. Phase 3 — Headless Chromium E2E Smoke Test Results

Executed live via [audit_r1/e2e_chromium.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/audit_r1/e2e_chromium.py) using Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe --headless=new`) against `uvicorn backend.api:app` serving built `frontend/dist` (`15/15 PASS`):

| Workflow | Status | Verified Runtime / DOM Evidence |
|---|---|---|
| 1. Application loads | `PASS` | Loaded `'Welcome to Six Sigma Studio'` + async validation status badge rendered |
| 2. Navigation works | `PASS` | Top menubar `Stat` flyout opened `Basic Statistics` cleanly |
| 3. Data import | `PASS` | CSV file uploaded through `ImportPreviewDialog` -> `8` columns, `24` rows loaded into grid |
| 4. Descriptive statistics | `PASS` | Result card & summary metrics rendered cleanly (`0` `NaN`/`undefined`) |
| 5. Hypothesis testing | `PASS` | `1-Sample t` card & P-value rendered |
| 6. Capability analysis | `PASS` | Normal `Cp/Cpk` card + `10` non-blank SVG/chart elements rendered |
| 7. SPC charts | `PASS` | `I-MR Chart` card + `2` chart SVG elements (`>= 100x80px`) rendered |
| 8. Gage R&R | `PASS` | Crossed `Gage R&R ANOVA` + `%Study Var` card rendered |
| 9. Regression | `PASS` | Fit OLS Model ANOVA, coefficients & 4-in-1 diagnostics rendered |
| 10. ANOVA / GLM | `PASS` | Mixed GLM Type-III EMS, `Raw Est` variance component & Tukey rendered |
| 11. MANOVA | `PASS` | General MANOVA (Wilks/Pillai/Hotelling/Roy) + custom contrast matrix rendered |
| 12. Probability plots | `PASS` | Graph Builder `Probability Plot` (`weibull_3p`) rendered live ECharts SVG (`96` elements, non-blank) and added card |
| 13. Report generation | `PASS` | Downloaded non-empty HTML (`sixsigma-report.html`) and PDF (`sixsigma-executive-report.pdf`) via `ExportDialog` |
| 14. Error handling | `PASS` | Submitting empty variable showed `.error-banner` cleanly without crash |
| 15. Session behavior | `PASS` | Tab `sessionStorage` key `sixsigma-session-id` sent on `/api/calc/set-base`, preserved across `Page.reload`, and verified on `/api/calc/rng-status` |

- **Browser Telemetry Totals:** `0` console errors, `0` uncaught JS exceptions, `0` failed network requests, `0` unexpected HTTP `>= 400` responses.

---

## 5. Statistical Regression & Integrity Summary

- **Hand-Calculated Reference Suite:** `.venv\Scripts\python.exe test_reference_cases.py` -> **`73/73 PASSED`** (`0` failed, tolerance `0.001`).
- **NIST StRD Benchmarks:** **`31/31 PASSED`** (`Linear regression`, `One-way ANOVA`, `Univariate`).
- **Full Pytest Suite:** `pytest tests/ test_edge_cases.py test_reference_cases.py -v` -> **`200 passed, 0 failed, 0 skipped`** (`168` unique tests + `31` NIST + `1` reference wrapper), including `+3` new tests in [tests/test_release_stabilization_rc1.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/tests/test_release_stabilization_rc1.py).
- **Weibull 3P Recovery Sanity Check (`th=100, shape=2.5, scale=10`, 15 reps/size):** `n=100` (`15/15`, `th=100.569 ± 0.887`), `n=500` (`15/15`, `th=100.207 ± 0.490`), `n=2000` (`15/15`, `th=100.050 ± 0.208`, `sh=2.476`, `sc=9.953`).
- **Manifest Summary:** `Build ID SIG-98E23929-20261202`, `275/275` unique checks verified, `307` total test executions, `54` hashed engine files (`SHA-256: 98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad`).

---

## 6. Remaining `PARTIAL` Items & Known Limitations

1. **`STAT-27` (`glm_anova` — Parity Registry `PARTIAL`):** Balanced/unbalanced 2-way Unrestricted Mixed EMS, Satterthwaite DF, raw+clamped VarComp, and mixed-sandwich fixed Tukey are validated; Restricted mixed models, 3+-way interaction terms (`unsupported_features_warning`), dedicated `Comparisons...` subdialog button, automatic VIF singularity cutoff on near-collinear covariates, and `nested_anova` `raw_var_comp` parity remain outside scope.
2. **Stateful RNG Scoping & TTL (`CALC-12` Operational Scope):** Session `Set Base` streams are single-worker in-memory (`_MAX_SESSIONS=4096` LRU + `24h` idle TTL), reset on worker restart or Render free-tier sleep, and are not shared across multiple workers (`--workers > 1`) or replicas; users needing cross-worker/restart reproducibility must specify explicit Per-Run Seeds. `X-SixSigma-Session` is unauthenticated stream partitioning only.
3. **Host Containerization Gap:** Actual `docker build` & `docker run` verification on `python:3.12-slim` could not be executed locally because Docker Engine / WSL2 is absent on the auditing Windows machine.
4. **Probability Plot Scope (`GRAPH-10`):** AD p-values for `gamma` and 3P threshold models omit numeric p-values (`*` per Minitab convention); `3P Weibull` rejects non-regular fits with `shape <= 1.0`.

---

## 7. Render Deployment Configuration & Rollback Instructions

### Render Production Configuration
- **[render.yaml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/render.yaml):** `type: web`, `name: sixsigma`, `runtime: docker`, `plan: free`, `healthCheckPath: /api/health`, `autoDeploy: true`.
- **[Dockerfile](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/Dockerfile):** Stage 1 (`node:20-alpine`, `npm ci && npm run build`); Stage 2 (`python:3.12-slim`, `pip install -r requirements.txt` with `statsmodels==0.15.0`, `CMD ["sh", "-c", "uvicorn backend.api:app --host 0.0.0.0 --port ${PORT:-8000}"]` — single worker, ephemeral container filesystem).

### Rollback Instructions
1. **Render Live Rollback:** In Render Dashboard -> `sixsigma` Web Service -> **Events / Deploys**, click **Rollback to this deploy** on the last healthy pre-RC1 deploy, OR redeploy commit tag `checkpoint-pre-r1` (`f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f`). Client worksheets remain preserved in user browser storage/downloads.
2. **Local Git Rollback (Non-Destructive):**
   - Inspect tag target: `git rev-parse checkpoint-pre-r1` -> `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f`.
   - To discard uncommitted changes and restore exact pre-R1 state cleanly: `git checkout -- .` (and remove temporary `audit_r1/` only if clean tree is desired).

---

## 8. Phase 5 — Final Release Decision

**Recommendation: `B. CONDITIONAL — FIXES REQUIRED`** *(Single remaining gate: run `docker build` + container smoke check in a Linux Docker/CI environment before production Render traffic)*

- **Rationale:** All code-level release gaps from R1 (`Weibull 3P` identifiability, left-skewed `Loglogistic 3P` convergence + valid negative-observation acceptance, `24h` idle RNG session TTL + `4,096` LRU cap, `statsmodels==0.15.0` pin + private MANOVA fallback), all `200` pytest tests, all `73/73` reference cases, all `31/31` NIST StRD benchmarks, all `15/15` headless Chromium E2E workflows, and the `54`-file runtime SHA-256 manifest (`SIG-98E23929-20261202`) **passed with `0` failures and `0` browser errors**. However, **Phase 2 (`docker build` on `python:3.12-slim`) is `NOT VERIFIED` on this Windows host because Docker CLI/Engine and WSL2 are not installed**, so live Linux `python:3.12-slim` image build & container smoke verification remain a mandatory pre-deploy gate (via CI or Render staging build) before promoting `SixSigma 1.0.0-rc1` to live production.
