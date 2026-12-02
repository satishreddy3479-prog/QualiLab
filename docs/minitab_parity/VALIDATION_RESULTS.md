# SixSigma Statistical Validation & Parity Test Evidence

- **Execution Date:** `2026-12-02`
- **Validation Manifest Build ID:** `SIG-A270FF48-20261202`
- **Runtime SHA-256 (`54` files across `stat_engine/` + `backend/`):** `a270ff48eb9056cbecafab695f440f0e63d531b9b8e695fc316aa6c6b84d10e2`

## Observed Live Verification Results (After Production Remediation R1)

| Suite / Command | Observed Result | Scope & Exact Counts |
|---|---|---|
| `.venv/Scripts/python.exe generate_validation_manifest.py` | **PASSED** (`272/272` unique; `304` total executions) | `31/31` NIST StRD datasets + `73/73` hand-calculated reference checks + `165` unique non-overlapping pytest tests (`197` total pytest executions incl. `31` NIST + `1` reference wrappers) + `2/2` frontend checks (`tsc --noEmit` & `18/18` asset parity) + `1/1` SHA-256 runtime integrity check |
| `.venv/Scripts/python.exe -m pytest tests/test_production_remediation_r1.py -v` | **PASSED** (`7 passed`) | RNG session/thread isolation & restart semantics, 3P boundary identifiability & estimated-AD GOF, unbalanced GLM Type-III EMS & negative-VC disclosure, compact Regression `fitted_spec` + Box-Cox intervals, MANOVA rank-deficient contrast estimability, interval recode & Calc scalar/header edge cases, and manifest hash scope |
| `npm --prefix frontend run build` (`tsc && vite build`) | **PASSED** (`exit code 0`, `built in 11.33s`) | Full TypeScript typecheck + production bundle synced (`18/18` SHA-256 match, `73` unused legacy `web_dist/assets/` chunks pruned) |

## Production Remediation R1 Summary (Resolving Phase 2 `e4f71c8` & Phase 3 `f0ecc01` Audit Findings)

*(Historical note: Originally initiated under the Phase 1 QualiLab Minitab Parity Audit; runtime naming, manifests, and governance align with SixSigma.)*

- **`R1-A` (`CALC-12` — RNG Isolation):** Replaced single shared unlocked `Generator` with per-session isolated `SeedSequence.spawn` child `PCG64` streams under `threading.Lock`, request-bound `X-SixSigma-Session` header, DOE seed UI exposure, explicit cross-worker/restart documentation (`worker_shared=False`), and live frontend `GET /api/calc/rng-status` sync.
- **`R1-B` (`GRAPH-10` — 3P/2P Probability Plots):** Added profile-grid + bracketed interior-local-maximum detection to reject boundary-collapsed / unidentifiable 3P threshold solutions (`422` without distribution substitution), unified `lognormal_3p` sigma (`ddof=0`), replaced known-parameter KS p-values with Stephens (1986) / Sukhatme estimated-parameter AD p-values (or Minitab `*` where shape/threshold are estimated), and replaced nested `stats.fisk.fit` / `stats.gamma.fit` with vectorized Newton-Raphson solvers (`loglogistic_3p` at `n=20,000` dropped from `8,723 ms` to `289.27 ms` median).
- **`R1-C` (`STAT-27` — Mixed GLM):** Derived exact Type-III EMS projection coefficients $c_{t,u} = \|Q_t^T Z_u\|_F^2 / \nu_t$ and matrix-solved Satterthwaite synthetic denominators/variance components, added `raw_var_comp` + clamping diagnostics, implemented mixed sandwich Tukey SEs for unbalanced/covariate mixed models, and surfaced explicit scope warnings for 3+-way interactions and Unrestricted-only mode (`PARTIAL`).
- **`R1-D` (`STAT-18` — Regression Predict):** Introduced compact sufficient-statistic `fitted_spec` (eliminating raw dataset duplication), UI categorical `reference_levels` selection & validation, and documented Box-Cox conditional-median CI & quantile-inverted PI handling.
- **`R1-E` (`STAT-29` — MANOVA Contrasts):** Removed premature `rank_x < q_cols` blocker and computed SVD row-space projection $P_{\text{row}}$ + generalized inverse directly via `_multivariate_test`, allowing truly estimable contrasts on empty-cell designs while distinguishing non-estimable rows from rank-deficient contrast matrices, plus multi-contrast UI support.
- **`R1-F` (`DATA-06` & `CALC-01`):** Normalized non-empty missing tokens consistently (`*`), documented mixed-text preservation (`default_to` override), added interval overlap detection warnings, preserved trailing empty cells inside Calc evaluation ranges, supported spaced column headers via safe `_` / `'Col Name'` / `[Col Name]` identifiers, and enabled pure scalar Calc expressions.
- **`R1-G` & `R1-H`:** Eliminated manifest count double-counting (`272` unique vs `304` executions), expanded runtime SHA-256 scope to include `stat_engine/**/*.py` + `backend/*.py` (`54` files), and pruned `73` unused legacy chunks from `web_dist/assets/` for `18/18` bit-identical parity.
