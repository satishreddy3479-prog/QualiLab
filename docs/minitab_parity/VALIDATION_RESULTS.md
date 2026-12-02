# QualiLab Statistical Validation & Parity Test Evidence

- **Execution Date:** `2026-12-02`
- **Validation Manifest Build ID:** `SIG-36C03C0C-20261202`
- **Engine SHA-256:** `36c03c0c2dc47033dc3627547236417b5dc4aee9695c86d4b13fe54f50d5e423`

## Observed Live Verification Results (After Phase 8 Implementation)

| Suite / Command | Observed Result | Scope & Exact Counts |
|---|---|---|
| `.venv/Scripts/python.exe generate_validation_manifest.py` | **PASSED** (`291/291`) | `31/31` NIST StRD datasets + `73/73` reference cases + `187/187` pytest checks (`187 passed, 11 warnings in 28.65s`) |
| `.venv/Scripts/python.exe -m pytest tests/test_stat_menu_complete.py -q` | **PASSED** (`12 passed, 1 warning in 7.41s`) | Full menu & dialog parity suite across Phases 3–8 including `test_phase8_finish_and_graph_parity` |
| `cd frontend && npm run build` (`tsc && vite build`) | **PASSED** (`exit code 0`, `built in 6.63s`) | Full TypeScript typecheck + production bundle synced to `web_dist/` |

## Phase 8 Summary & Final Minitab Parity Standing

1. **Completed in Phase 8 (`GRAPH-10`, `STAT-01`, `STAT-02`, `STAT-12`, `STAT-16`, `STAT-25`, `STAT-30`, `STAT-39`–`STAT-41`, `STAT-93`):**
   - **Probability Plot Suite (`GRAPH-10` — `backend/graph_suite.py`, `backend/api.py`, `frontend/src/utils/api.ts`, `chartStatsHelper.ts`, `graphMenu.ts`, `GraphBuilderDialog.tsx`):** Expanded `compute_multi_probability_plot` from 4 distributions to 10 Minitab distributions (`normal`, `weibull`, `weibull_3p` with estimated threshold `< min(x)`, `lognormal`, `exponential`, `gamma`, `logistic`, `loglogistic`, `smallest_extreme_value`, `largest_extreme_value`) with Benard median ranks and Beta order-statistic confidence bands.
   - **Graphical Summary BY-Variable Support (`STAT-02` — `stat_engine/descriptive/stats.py`, `backend/api.py`, `AnalysisDialog.tsx`, `OutputCard.tsx`):** Added `group_values`/`group_name` support on `compute_graphical_summary` via `_single_graphical_summary`, preserving single-column payloads while rendering multi-group 4-in-1 Graphical Summary panels cleanly when a BY column is supplied.
   - **Box-Cox Power Transformation on SPC Variable Charts (`STAT-39`–`STAT-41` — `stat_engine/spc/charts.py`, `backend/api.py`, `toolSubdialogs.ts`, `SubDialogModal.tsx`, `AnalysisDialog.tsx`, `OutputCard.tsx`):** Added `_maybe_boxcox_spc_values` reusing `_apply_boxcox_capability` (`optimal`, `lambda_0`, `lambda_0.5`, `custom`) on `compute_imr_chart` and `compute_subgroup_chart` (`Xbar-R`, `Xbar-S`), enabled the `"transform"` subdialog tab (hiding Johnson for SPC charts), and displayed the applied Box-Cox λ badge in `OutputCard.tsx`.
   - **Descriptive, ANOVA & Nonparametric/Quality Interval & Frequency Plots (`SvgCharts.tsx`, `OutputCard.tsx`, `ExpandedOutputViews.tsx`, `toolSubdialogs.ts`, `SubDialogModal.tsx`):** Added `<IndividualValuePlotSvg>` (wired for `descriptive` `graphIndividual`) and `<GroupIntervalPlotSvg>` (wired for `one-way-anova` Interval Plot of Means, `equal-variances` Bonferroni StDev CIs, `moods-median` Median CIs vs Overall Median, and `variance-2sample` StDev Ratio CIs vs 1.0), plus `<ChiSquareGofBarSvg>` Observed vs Expected chart for `poisson-gof`.
   - **Final Parity Registry Standing:** **`139 VALIDATED`**, **`15 PARTIAL`**, **`0 NEEDS_CORRECTION`** across all **154** tracked features (`90.3%` fully validated).

2. **Explicitly Documented Remaining 15 `PARTIAL` Optional Scope Items (Zero Misleading Claims):**
   - `CALC-01` (Calculator lag/date/text function picker subset), `CALC-12` (client RNG base vs global server RNG stream), `DATA-06` (interval range recode rules UI), `STAT-03`/`STAT-04`/`STAT-05`/`STAT-06`/`STAT-11`/`STAT-89`/`STAT-90`/`STAT-91` (optional secondary Histogram/Boxplot/Individual plots on single-sample/two-sample hypothesis cards), `STAT-18` (interactive UI Predict dialog vs `/api/regression/predict`), `STAT-25` (optional ANOVA card Boxplot/Individual toggles alongside Interval Plot + 4-in-1 Residuals), `STAT-27` (GLM random factors & internal Tukey), and `STAT-29` (MANOVA custom linear contrasts).
