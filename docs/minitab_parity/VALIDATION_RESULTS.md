# QualiLab Statistical Validation & Parity Test Evidence

- **Execution Date:** `2026-12-02`
- **Validation Manifest Build ID:** `SIG-83E5809E-20261202`
- **Engine SHA-256:** `83e5809e708d178ac4d86103557233c685223cbf1008a60cb0fe00ae98d66c60`

## Observed Live Verification Results (After Controlled Phase 1 — P1 Secondary Graphs)

| Suite / Command | Observed Result | Scope & Exact Counts |
|---|---|---|
| `.venv/Scripts/python.exe generate_validation_manifest.py` | **PASSED** (`292/292`) | `31/31` NIST StRD datasets + `73/73` hand-calculated reference cases + `188/188` pytest checks (`188 passed, 11 warnings in 31.13s`) |
| `cd frontend && npm run build` (`tsc && vite build`) | **PASSED** (`exit code 0`, `built in 6.51s`) | Full TypeScript typecheck + production bundle synced cleanly to `web_dist/` |

## Controlled Phase 1 (P1 Secondary Graphs) Summary & Parity Standing

1. **Completed in P1 (`STAT-03`, `STAT-04`, `STAT-05`, `STAT-06`, `STAT-11`, `STAT-25`, `STAT-89`, `STAT-90`, `STAT-91`):**
   - **Shared Deterministic Plot Data Builders (`stat_engine/core/histogram.py`, `stat_engine/descriptive/stats.py`):** Added `build_boxplot_stats`, `build_histogram_stats`, `build_single_sample_plot_data`, and `build_grouped_plot_data` using Minitab Type-6 `(n+1)p` quartiles (`method="weibull"`), 1.5*IQR fences/whiskers/outliers, pretty midpoint-aligned histogram bins, and scaled normal density curves.
   - **Opt-In API & Calculation Support (`backend/api.py`, `stat_engine/hypothesis/tests.py`, `stat_engine/basic_extra/tests.py`, `stat_engine/nonparametrics_equiv_tables/extra.py`, `stat_engine/hypothesis/nonparametric.py`):** Added `include_plots: bool = False` (backward-compatible default) across all 9 tools. Verified `paired_t` plots reflect exact valid paired differences (`diffs = a1 - a2`), `two_sample_t(stacked=True)` and `mann_whitney_test(stacked=True)` preserve exact group labels/observations, and summarized `one_sample_t_summary` / `two_sample_t_summary` never fabricate raw sample plots.
   - **UI Subdialog Wiring & Reusable Plot Rendering (`frontend/src/components/SecondaryPlotsPanel.tsx`, `SvgCharts.tsx`, `SubDialogModal.tsx`, `AnalysisDialog.tsx`, `ExpandedToolPanels.tsx`, `OutputCard.tsx`, `ExpandedOutputViews.tsx`):** Added `MultiGroupBoxplotSvg` on a shared vertical scale alongside `IndividualValuePlotSvg`, `HistogramChartSvg`, and `BoxplotSvg`; wired `variance-1sample` toggles (`graphHistogram`, `graphIndividual`, `graphBoxplot`) in `SubDialogModal.tsx`; sent `include_plots` only when requested and rendered plots conditionally via `<SecondaryPlotsPanel>`.
   - **Updated Parity Registry Standing:** **`148 VALIDATED`**, **`6 PARTIAL`**, **`0 NEEDS_CORRECTION`** across all **154** tracked features (`96.1%` fully validated).

2. **Remaining 6 `PARTIAL` Items (Scheduled for Subsequent Approved Phases):**
   - `CALC-01` (Calculator lag/date/text expression catalog picker), `CALC-12` (client RNG base vs global server RNG stream), `DATA-06` (interval range recode rules UI), `STAT-18` (interactive UI Regression Predict dialog vs `/api/regression/predict`), `STAT-27` (GLM random factors & internal Tukey), and `STAT-29` (MANOVA custom linear contrast matrices), plus 4 Probability Plot (`GRAPH-10`) shifted-threshold variants (`3P Lognormal`, `3P Gamma`, `2P Exponential`, `3P Loglogistic`).
