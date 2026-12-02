# QualiLab Statistical Validation & Parity Test Evidence

- **Execution Date:** `2026-12-02`
- **Validation Manifest Build ID:** `SIG-648313E3-20261202`
- **Engine SHA-256:** `648313e3308e2543c54b9c14b65a7d5758addcafc5850f4fa1abcab99a5dc459`

## Observed Live Verification Results (After Controlled Phase 3 — P2 Advanced Modeling)

| Suite / Command | Observed Result | Scope & Exact Counts |
|---|---|---|
| `.venv/Scripts/python.exe generate_validation_manifest.py` | **PASSED** (`294/294`) | `31/31` NIST StRD datasets + `73/73` hand-calculated reference cases + `190/190` pytest checks (`190 passed, 11 warnings in 54.42s`) |
| `.venv/Scripts/python.exe -m pytest tests/test_stat_menu_complete.py -q` | **PASSED** (`15 passed, 1 warning in 14.92s`) | Full menu parity suite across Phases 1–3 including `test_p1_secondary_plots`, `test_p3_probability_calc_rng_recode`, and `test_p2_advanced_modeling` |
| `cd frontend && npm run build` (`tsc && vite build`) | **PASSED** (`exit code 0`, `built in 11.91s`) | Full TypeScript typecheck + production bundle synced cleanly to `web_dist/` |

## Controlled Phase 3 (P2 Advanced Modeling) Summary

- **Interactive Regression Predict Modal (`STAT-18` — `frontend/src/components/RegressionPredictModal.tsx`, `AnalysisDialog.tsx`, `OutputCard.tsx`):** Connected interactive `Predict Response...` modal directly to `/api/regression/predict` using fitted model metadata (`_modelSpec` and `categorical_factors`), validating continuous inputs, fitted categorical factor levels, confidence bounds, CI/PI intervals, and Box-Cox inverse-scale fits.
- **GLM Random Factors & Internal Tukey (`STAT-27` — `stat_engine/advanced_models/models.py`, `backend/api.py`, `ExpandedToolPanels.tsx`, `ExpandedOutputViews.tsx`):** Added `random_factors` (Minitab Unrestricted Mixed-Model Expected Mean Squares, single & Satterthwaite synthetic error denominators, and Variance Components) and `tukey_factors` (marginal LSMeans, `cov_params()` pairwise SEs, Studentized Range simultaneous CIs & adjusted P-values matching One-Way ANOVA Tukey to `< 1e-8`, plus Tukey grouping letters).
- **MANOVA Custom Linear Contrasts (`STAT-29` — `stat_engine/advanced_models/models.py`, `backend/api.py`, `ExpandedToolPanels.tsx`, `ExpandedOutputViews.tsx`):** Added `contrasts` matrix validation (factor existence, rectangular dimensions, finite floats, algebraic row-space estimability, and full row-rank verification) evaluated via `MANOVA.mv_test` across Wilks' Lambda, Pillai's Trace, Lawley-Hotelling Trace, and Roy's Largest Root.
- **Final Parity Registry Standing:** **`154 VALIDATED`**, **`0 PARTIAL`**, **`0 NEEDS_CORRECTION`** across all **154** tracked features (`100%` validated).
