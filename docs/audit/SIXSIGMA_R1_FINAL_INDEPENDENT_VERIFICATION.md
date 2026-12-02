# SixSigma R1 — Independent Final Verification & Release Evidence

- **Audit Date:** `2026-12-02`
- **Audited Repository:** `C:\Users\Satishreddy Padala\Downloads\qualilab-desktop`
- **Git HEAD Commit SHA:** `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f`
- **Preserved Checkpoint Tag:** `checkpoint-pre-r1` -> commit `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f` (tag object `b92e6de0da30a8f9f7e980041654ac05d1a2a135`)
- **Existing Tests Diff vs `checkpoint-pre-r1`:** `git diff checkpoint-pre-r1 -- tests/test_*.py test_edge_cases.py test_reference_cases.py --stat` -> **empty (0 modifications to existing tests)**
- **Runtime Manifest Checked:** `SIG-A270FF48-20261202` (`engine_sha256: a270ff48eb9056cbecafab695f440f0e63d531b9b8e695fc316aa6c6b84d10e2`, `54` files across `stat_engine/` + `backend/`)
- **Temporary Independent Audit Scripts Directory:** `audit_r1/` (`verify_graph10.py`, `verify_calc12.py`, `verify_stat27.py`, `verify_stat29.py` — zero production files touched during this audit)

---

## 1. Working-Tree Status & Environment Versions

### Git Working Tree Status at Audit Completion
- Uncommitted R1 remediation edits (`M`/`D`/`??`): `backend/api.py`, `backend/graph_suite.py`, `backend/importer.py`, `backend/validation_manifest.json`, `docs/minitab_parity/*`, `frontend/src/*`, `generate_validation_manifest.py`, `stat_engine/advanced_models/models.py`, `stat_engine/core/validation_hash.py`, `stat_engine/data_calc/operations.py`, `stat_engine/data_calc/rng_state.py`, `stat_engine/doe/advanced_doe.py`, `stat_engine/regression/linear.py`, `tests/test_production_remediation_r1.py`, rebuilt `web_dist/` (`73` deleted legacy chunks, `8` new chunk hashes, modified `index.html`).
- New audit artifacts created in this turn only: `audit_r1/*.py` and `docs/audit/SIXSIGMA_R1_FINAL_INDEPENDENT_VERIFICATION.md`.

### Executed Environment & Dependency Versions
Command: `.venv\Scripts\python.exe -c "import sys, numpy, scipy, statsmodels, pandas, fastapi, pydantic, starlette; ..."` + `node -v`, `tsc -v`, `vite --version`
- **Python:** `3.14.8` *(Note: `Dockerfile` targets `python:3.12-slim`)*
- **NumPy:** `2.5.5` | **SciPy:** `1.18.1` | **Statsmodels:** `0.15.0` | **Pandas:** `3.1.1`
- **FastAPI:** `0.165.0` | **Pydantic:** `2.14.4` | **Starlette:** `1.10.0`
- **Node:** `v24.21.0` | **TypeScript:** `5.9.3` | **Vite:** `6.4.6`

---

## 2. Verification Summary Matrix (22 Audited Checks)

| # | Area | Check Description | Classification |
|---|---|---|---|
| 1 | Repo & Tests | `checkpoint-pre-r1` intact; zero modifications to pre-existing tests | `VERIFIED` |
| 2 | `GRAPH-10` | Parameter recovery across `320` synthetic datasets (`n=100,500,2000,10000`) | `VERIFIED` |
| 3 | `GRAPH-10` | Adversarial / boundary rejection consistency (`weibull_3p` & `strong_neg_skew` `loglogistic_3p` nuance) | `PARTIAL` |
| 4 | `GRAPH-10` | AD statistic exactness (`0.00e+00`), 9,000-run null calibration & non-KS UI labeling | `VERIFIED` |
| 5 | `GRAPH-10` | Latency (`n=100..20,000`, 5 trials/case) & `tracemalloc` peak memory | `VERIFIED` |
| 6 | `CALC-12` | Explicit seed replay, independence & zero session stream side effect | `VERIFIED` |
| 7 | `CALC-12` | Concurrency stress (`120` parallel same-session HTTP calls, `0` errors, `120/120` unique child streams) | `VERIFIED` |
| 8 | `CALC-12` | Session isolation across users, missing header default & hostile header sanitization | `VERIFIED` |
| 9 | `CALC-12` | Session LRU cap (`4,096`) eviction vs missing idle TTL expiration | `PARTIAL` |
| 10 | `CALC-12` | Worker restart / 2-process isolation (`worker_shared=False`) & DOE seed parity | `VERIFIED` |
| 11 | `STAT-27` | Balanced & unbalanced Type-III mixed EMS, Satterthwaite DF & raw+clamped VarComp | `VERIFIED` |
| 12 | `STAT-27` | Missing cells, 3-random crossed, near-singular VIF tolerance & `nested_anova` raw VC gap | `PARTIAL` |
| 13 | `STAT-27` | Tukey LSMeans (`0.00e+00` diff vs reference mixed sandwich) & `422` random rejection | `VERIFIED` |
| 14 | `STAT-29` | Estimable empty-cell contrasts & multi-block non-orthogonal criteria (`<= 1.91e-09` match) | `VERIFIED` |
| 15 | `STAT-29` | Non-estimable vs rank-deficient/redundant/bad-dim/missing/collinear rejection | `VERIFIED` |
| 16 | `STAT-29` | Private Statsmodels `_multivariate_test` API & unpinned `statsmodels>=0.14.0` dependency | `PARTIAL` |
| 17 | `Render` | Static configuration & single-worker topology audit (`Dockerfile`, `render.yaml`, `/api/health`) | `VERIFIED` |
| 18 | `Render` | Live Docker container (`python:3.12-slim`) build & browser DOM E2E click-through | `NOT VERIFIED` |
| 19 | Regression | Standalone hand-calculated reference suite (`73/73` passed, tol `0.001`) | `VERIFIED` |
| 20 | Regression | Standalone NIST StRD suite (`31/31` datasets passed) | `VERIFIED` |
| 21 | Regression | Full pytest suite (`197/197` passed, `0` failed, `0` skipped) | `VERIFIED` |
| 22 | Build/Hash | Frontend `tsc --noEmit`, `18/18` asset parity, 54-file hash & deduplicated manifest (`272/272` unique) | `VERIFIED` |

---

## 3. Probability Fitting (`GRAPH-10`) Independent Evidence
Command: `.venv\Scripts\python.exe audit_r1\verify_graph10.py`

### 3.1 Parameter Recovery (20 Independent PCG64 Datasets per `(dist, n)`, Seeds `20261200..20264219`)

| Distribution | `n` | Seed Range | Converged | Threshold Mean / Bias / SD / MAE | Scale or Mu Mean / Bias / SD / MAE | Shape or Sigma Mean / Bias / SD / MAE |
|---|---|---|---|---|---|---|
| `lognormal_3p` (`th=100, mu=0.5, sig=0.4`) | `100` | `20261200..19` | `20/20` | `100.1305` / `+0.1305` / `0.2209` / `0.2346` | `0.4145` / `-0.0855` / `0.1710` / `0.1380` | `0.4440` / `+0.0440` / `0.0713` / `0.0438` |
| `lognormal_3p` | `500` | `20262200..19` | `20/20` | `100.0307` / `+0.0307` / `0.1069` / `0.0822` | `0.4777` / `-0.0223` / `0.0796` / `0.0598` | `0.4088` / `+0.0088` / `0.0269` / `0.0228` |
| `lognormal_3p` | `2,000` | `20263200..19` | `20/20` | `100.0149` / `+0.0149` / `0.0481` / `0.0279` | `0.4889` / `-0.0111` / `0.0318` / `0.0168` | `0.4063` / `+0.0063` / `0.0112` / `0.0087` |
| `lognormal_3p` | `10,000` | `20264200..19` | `20/20` | `100.0051` / `+0.0051` / `0.0290` / `0.0220` | `0.4963` / `-0.0037` / `0.0203` / `0.0143` | `0.4021` / `+0.0021` / `0.0081` / `0.0039` |
| `gamma_3p` (`th=100, shape=3, scale=4`) | `100` | `20261200..19` | `20/20` | `100.3371` / `+0.3371` / `0.8622` / `0.6719` | `4.2338` / `+0.2338` / `0.7944` / `0.5776` | `2.9264` / `-0.0736` / `0.7392` / `0.5045` |
| `gamma_3p` | `500` | `20262200..19` | `20/20` | `100.0531` / `+0.0531` / `0.4120` / `0.2419` | `3.9893` / `-0.0107` / `0.3170` / `0.2315` | `3.0226` / `+0.0226` / `0.2920` / `0.2371` |
| `gamma_3p` | `2,000` | `20263200..19` | `20/20` | `100.0215` / `+0.0215` / `0.2201` / `0.1435` | `4.0360` / `+0.0360` / `0.2039` / `0.1335` | `2.9673` / `-0.0327` / `0.1853` / `0.1418` |
| `gamma_3p` | `10,000` | `20264200..19` | `20/20` | `100.0129` / `+0.0129` / `0.1090` / `0.0725` | `4.0189` / `+0.0189` / `0.0715` / `0.0578` | `2.9848` / `-0.0152` / `0.0806` / `0.0725` |
| `loglogistic_3p` (`th=100, sh=3, sc=10`) | `100` | `20261200..19` | `20/20` | `100.7434` / `+0.7434` / `1.0371` / `1.1412` | `8.9839` / `-1.0161` / `1.1782` / `1.3514` | `2.7770` / `-0.2230` / `0.3744` / `0.3623` |
| `loglogistic_3p` | `500` | `20262200..19` | `20/20` | `100.1051` / `+0.1051` / `0.4485` / `0.2464` | `9.8429` / `-0.1571` / `0.6044` / `0.4422` | `2.9660` / `-0.0340` / `0.2571` / `0.1395` |
| `loglogistic_3p` | `2,000` | `20263200..19` | `20/20` | `100.0548` / `+0.0548` / `0.2428` / `0.1422` | `9.8960` / `-0.1040` / `0.2940` / `0.2353` | `2.9853` / `-0.0147` / `0.0872` / `0.0628` |
| `loglogistic_3p` | `10,000` | `20264200..19` | `20/20` | `100.0484` / `+0.0484` / `0.1136` / `0.0984` | `9.9488` / `-0.0512` / `0.1217` / `0.0895` | `2.9849` / `-0.0151` / `0.0575` / `0.0476` |
| `exponential_2p` (`th=100, scale=5`) | `100` | `20261200..19` | `20/20` | `100.0130` / `+0.0130` / `0.0514` / `0.0333` | `4.6597` / `-0.3403` / `0.3582` / `0.3219` | — |
| `exponential_2p` | `500` | `20262200..19` | `20/20` | `99.9986` / `-0.0014` / `0.0080` / `0.0057` | `4.9839` / `-0.0161` / `0.2777` / `0.2238` | — |
| `exponential_2p` | `2,000` | `20263200..19` | `20/20` | `100.0000` / `+0.0000` / `0.0019` / `0.0013` | `4.9558` / `-0.0442` / `0.1037` / `0.1020` | — |
| `exponential_2p` | `10,000` | `20264200..19` | `20/20` | `100.0002` / `+0.0002` / `0.0009` / `0.0002` | `5.0029` / `+0.0029` / `0.0401` / `0.0217` | — |

### 3.2 Adversarial Cases (`POST /api/graph/probability-plot-suite`)
- `constant` (`[5]*6`) & `tiny_n3` (`[1,2,3]`): All tested distributions -> **HTTP `422`** (statistically justified zero-variance / `n < 4` guard).
- `tied_min`, `small_n4_skew`, `extreme_outlier`, `strong_pos_skew`, `near_boundary_3p`, `concentrated`: `lognormal_3p`, `gamma_3p`, `loglogistic_3p` -> **HTTP `422`** (`collapsed to the upper support boundary min(data) without an interior maximum`), `exponential_2p` -> **HTTP `200`** (closed-form BLUE threshold `x_min - scale/n`, mathematically well-defined for non-constant data).
- `zero_neg_2p` (`[-2,0,1,2,3,4]`): `weibull`, `lognormal`, `gamma`, `exponential`, `loglogistic` -> **HTTP `422`** (`requires strictly positive values (> 0)`).
- `strong_neg_skew` (`[-90,-25,-8,-2.5,-1,-0.5,-0.3,-0.2,-0.1]`): `lognormal_3p` & `gamma_3p` -> **HTTP `422`** (`unidentifiable ... threshold -> -infinity`); **`loglogistic_3p` returned HTTP `200`** (`shape=2.74079, scale=80.78103, threshold=-93.69433`) because a finite interior local peak existed on that left-tail outlier. Also note `weibull_3p` (`backend/graph_suite.py:559-574`) does not use `_optimize_identifiable_3p_threshold`.

### 3.3 Anderson-Darling Independent Check & Null Calibration
- **Statistic exactness:** Across all `14` distributions (`normal` adjusted AD + 13 EDF AD stats), difference vs independent SciPy CDF formula = **`0.00e+00`**.
- **Null Type-I Error Calibration (`1,000` MC trials at `n=40`, $\alpha=0.05$):** `normal` = `0.050`, `lognormal` = `0.052`, `exponential` = `0.054`, `exponential_2p` = `0.055`, `weibull` = `0.056`, `smallest_extreme_value` = `0.056`, `largest_extreme_value` = `0.062`, `logistic` = `0.042`, `loglogistic` = `0.055`.
- **Omitted P-Values:** `gamma`, `weibull_3p`, `lognormal_3p`, `gamma_3p`, and `loglogistic_3p` return `p_value = None` (`*` in `chartStatsHelper.ts:1587` & omitted in `graphChartOptionBuilder.ts:785`), `method = omitted_estimated_threshold_or_shape`. Pre-existing `identify-dist` (`OutputCard.tsx:1640`) explicitly labels its table column `"KS P-Value"` (not AD P-Value).

### 3.4 Performance & Memory (`tracemalloc`, 5 Trials/Case)
- `n=100`: `exponential_2p` `2.61ms` med (`16.00ms` max, `69.2KB`) | `lognormal_3p` `4.73ms` (`21.50ms`, `72.7KB`) | `gamma_3p` `7.29ms` (`29.37ms`, `70.9KB`) | `loglogistic_3p` `16.49ms` (`85.65ms`, `70.9KB`).
- `n=1,000`: `5.12ms` / `8.39ms` / `14.13ms` / `29.66ms` med (`peak ~315KB`).
- `n=5,000`: `17.69ms` / `22.48ms` / `33.45ms` / `87.75ms` med (`peak ~1,472KB`).
- `n=20,000`: `exponential_2p` `113.68ms` (`798.94ms` max) | `lognormal_3p` `133.28ms` (`809.30ms` max) | `gamma_3p` `155.56ms` (`835.13ms` max) | `loglogistic_3p` **`337.49ms` med (`1040.47ms` max, `5807.9KB` peak, `0` failures)**.

---

## 4. RNG Verification (`CALC-12`) Independent Evidence
Command: `.venv\Scripts\python.exe audit_r1\verify_calc12.py`
- **Explicit seed replay & isolation:** `seed=123` reproduced identically (`True`), `seed=456` differed (`True`), explicit seed call left session `draw_count` at `0 -> 0`.
- **120-request concurrency test (`24` threads, session `audit_conc_120`, `Set Base=777`):** `120/120` HTTP `200`, `0` exceptions, **`120/120` unique child streams** (`SeedSequence.spawn`), final `draw_count = 120`. Concurrent requests receive disjoint streams without state corruption; execution order among parallel threads depends on lock arrival order.
- **Session isolation & hostile headers:** `user_two` clearing Base left `user_one` (`base=11, draws=1`) intact. Missing header defaults cleanly to `'default'`. Hostile inputs truncated/stripped safely (`'A'*500 -> 64`, `'<script>alert(1)</script>' -> 'scriptalert1script'`, `'!!!@@@###$$$' -> 'default'`). Session headers gate only in-memory RNG state; no user worksheet/project data is stored or accessible server-side.
- **Eviction & Expiry:** Pushing `4,150` sessions strictly capped `_SESSIONS` at `4,096` (`oldest_0_present=False`, `newest_4149_present=True`). **No idle TTL expiry exists** (`Session TTL/expiry mechanism present: False`).
- **Multi-worker / Restart & DOE:** Separate worker PID `22900` could not see `Set Base=888` stored in PID `23156` (`base_seed: null`, matching documented `worker_shared: false`). DOE `Factorial`, `RSM`, `Mixture`, and `Optimal(seed=None)` replayed identically under session `Set Base=314`.

---

## 5. Mixed GLM (`STAT-27`) Independent Evidence
Command: `.venv\Scripts\python.exe audit_r1\verify_stat27.py`
- **Balanced 2-way Mixed (`Machine` fixed, `Batch` random):** Exact `MS_A / MS_AB` F-ratio (`diff = 4.55e-13`), raw `Batch = 4.395`, `Machine * Batch = -0.025 (clamped -> 0.0)`, `Error = 0.113333`.
- **Unbalanced 2-way Mixed + Covariate (`Temp`):** Exact matrix-derived Type-III EMS gave `F_engine = 277.20976571` vs independent `F_ref = 277.20976571` (`diff = 0.00e+00`), Satterthwaite `Denom DF = 10.98`, denominator `"0.305*Machine * Batch + 0.695*Error"`.
- **Unbalanced ANCOVA Tukey LSMeans:** Pairwise `Diff`, `SE_diff`, and `p_adj` matched independent mixed sandwich $(X^T X)^{-1} X^T \hat{V} X (X^T X)^{-1}$ + `studentized_range.sf` to **`0.00e+00`**. Random-factor Tukey rejected with **HTTP `422`**.
- **Edge cases:** Missing cell with interaction rejected (`ValidationError`), 3 crossed random factors produced `A * B + A * C - Error` + `unsupported_features_warning: True`, negative VC showed `(raw=-0.16667, clamped=0.0)`. **Caveats:** Near-singular covariates (`r ~ 0.999999`, cond `6.10e+08`) yielded huge VIF (`~1.0e15`) without singularity cutoff; `nested_anova` is separate from `glm_anova` and does not report `raw_var_comp`; Restricted mixed model and 3+-way interactions are unsupported in `glm_anova`.

---

## 6. MANOVA (`STAT-29`) & Private Statsmodels API Audit
Command: `.venv\Scripts\python.exe audit_r1\verify_stat29.py`
- **Rank-deficient empty-cell `(A2, B3)` estimability:** Valid connected contrast `B1 vs B2` succeeded with **HTTP `200`** (`Wilks' Lambda = 0.019421, F = 403.92, p = 2.02e-14`), while non-estimable row 2 (`B1 vs B3`) rejected with **HTTP `422`** (`row(s) [2] are non-estimable`).
- **Multi-block unbalanced non-orthogonal contrasts (`[[1,-1]]` on A, `[[1,-1,0],[1,0,-1]]` on B):** Matched full Type-III MANOVA criteria across Wilks/Pillai (`2.11e-15..1.80e-13`) and Lawley-Hotelling/Roy (`3.15e-12..1.91e-09`).
- **Negative & invalid checks:** `rank_deficient`, `redundant_estimable`, `all_zero`, `wrong_dims`, and `collinear_factors` all returned **HTTP `422`** with distinct diagnostics; listwise missing values filtered cleanly (`n=24, n_missing=2`).
- **Private Statsmodels API Risk:** `manova_analysis` directly imports `statsmodels.multivariate.multivariate_ols._multivariate_test` (tested on installed `statsmodels 0.15.0`). Both `pyproject.toml` and `requirements.txt` specify `statsmodels>=0.14.0` without an upper version pin; upstream refactoring of `_multivariate_test` could break future unpinned Docker builds (though CI tests fail immediately if broken).

---

## 7. Render Production Configuration Audit (`render.yaml` / `Dockerfile`)

- **Render Service (`render.yaml`):** `type: web`, `runtime: docker`, `plan: free`, `healthCheckPath: /api/health` (`{"status": "ok"}`), `autoDeploy: true`.
- **Docker Container (`Dockerfile`):** Multi-stage (`node:20-alpine` with `npm ci` + `frontend/package-lock.json` -> builds `frontend/dist`; runtime `python:3.12-slim`, `pip install -r requirements.txt` unpinned `>=` ranges, `CMD ["sh", "-c", "uvicorn backend.api:app --host 0.0.0.0 --port ${PORT:-8000}"]` — single worker, no `--workers` flag, ephemeral filesystem, no persistent disk).
- **Topology Suitability:**
  - **Single-worker controlled deployment:** **SUPPORTED** (`app.py` / `Dockerfile` runs 1 `uvicorn` worker; `/api/health` active; client owns worksheet/project state; `54`-file integrity check active).
  - **Multi-worker (`--workers > 1`) / multi-instance:** **NOT SUPPORTED** for stateful `Set Base` (in-memory `_SESSIONS` is per-PID; cross-worker determinism requires explicit per-run seeds).
  - **Process restart / free-tier container sleep:** Ephemeral container resets in-memory `_SESSIONS` (`base_seed -> None`); frontend `App.tsx` focus/mount `GET /api/calc/rng-status` resyncs accurately and notifies user.

---

## 8. Full Regression, Build & Integrity Evidence

| Check | Exact Command Executed | Observed Output | Status |
|---|---|---|---|
| Reference Cases | `.venv\Scripts\python.exe test_reference_cases.py` | `Total: 73 checks, 73 PASSED, 0 FAILED (tol=0.001)` | `VERIFIED` |
| NIST StRD Benchmarks | `.venv\Scripts\python.exe -c "from tests import nist_strd_runner; ..."` | `NIST StRD: 31 / 31 groups: ['Linear regression', 'One-way ANOVA', 'Univariate']` | `VERIFIED` |
| Complete Pytest Suite | `.venv\Scripts\python.exe -m pytest tests/ test_edge_cases.py test_reference_cases.py -q` | `197 passed, 14 warnings in 54.60s` (`0` failed, `0` skipped, `0` xfailed) | `VERIFIED` |
| Frontend TypeScript | `.\frontend\node_modules\.bin\tsc.cmd -p .\frontend\tsconfig.json --noEmit` | Exit code `0` (zero errors) | `VERIFIED` |
| Asset & Hash Manifest | Compare `frontend/dist` vs `web_dist` + inspect `backend/validation_manifest.json` + call `/api/system/validation-status` | `asset_parity: True files: 18 / 18`; `unique_checks: 272/272`, `total_executions: 304`; `hash_files: 54` (`stat_engine`, `backend`); `verified: True, status: 'VALIDATED', build_id: 'SIG-A270FF48-20261202'` | `VERIFIED` |

---

## 9. Release Recommendation

**Recommendation: `A. APPROVE FOR CONTROLLED SINGLE-INSTANCE RELEASE`**

*(Scoped strictly to single-worker Docker/Render deployment or local Desktop distribution for controlled users who use explicit per-run seeds when cross-restart/cross-worker reproducibility is required; **NOT approved** for scaled `--workers > 1` or multi-instance public multi-tenant hosting until Python dependencies are locked, idle session TTL / external RNG state is added if needed, and Docker image build is CI-verified.)*

### Remaining Hardening Actions (Recommended Post-R1 Maintenance)
1. Pin Python dependencies via `requirements.txt` lock/upper bounds (`statsmodels<0.16`, `scipy`, `numpy`) and replace or guard private `statsmodels.multivariate.multivariate_ols._multivariate_test`.
2. Add optional idle TTL cleanup for inactive `_SESSIONS` entries (e.g., 24h) and apply `_optimize_identifiable_3p_threshold` boundary checks to `weibull_3p` (plus review left-skew behavior on `loglogistic_3p`).
3. Run a `docker build` smoke test on `python:3.12-slim` and headless Chromium E2E click-through in CI prior to public multi-tenant scaling.
