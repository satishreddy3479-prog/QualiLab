# QualiLab Statistical Validation & Parity Test Evidence

- **Execution Date:** `2026-12-02`
- **Validation Manifest Build ID:** `SIG-98DFB416-20261202`
- **Engine SHA-256:** `98dfb41611e5710f015d2f0966a4de07010f82c81d8086f7dbcb81eb1204497c`

## Observed Live Verification Results (After Controlled Phase 2 — P3 Probability, Calc & Data)

| Suite / Command | Observed Result | Scope & Exact Counts |
|---|---|---|
| `.venv/Scripts/python.exe generate_validation_manifest.py` | **PASSED** (`293/293`) | `31/31` NIST StRD datasets + `73/73` hand-calculated reference cases + `189/189` pytest checks (`189 passed, 11 warnings in 52.28s`) |
| `.venv/Scripts/python.exe -m pytest tests/test_stat_menu_complete.py tests/test_calc_complete.py tests/test_phase2_modules.py -q` | **PASSED** (`60 passed, 1 warning in 15.70s`) | Includes `test_p3_probability_calc_rng_recode` |
| `cd frontend && npm run build` (`tsc && vite build`) | **PASSED** (`exit code 0`, `built in 11.47s`) | Full TypeScript typecheck + production bundle synced cleanly to `web_dist/` |

## Controlled Phase 2 (P3 Probability, Calc & Data) Summary

- **4 Threshold Probability Plot Distributions (`GRAPH-10` — `backend/graph_suite.py`, `backend/api.py`, `GraphBuilderDialog.tsx`, `api.ts`, `chartStatsHelper.ts`):** Added bounded profile-likelihood / adjusted MLE fitting (`lognormal_3p`, `gamma_3p`, `exponential_2p`, `loglogistic_3p`) with explicit convergence & parameter validation, raising `ProbPlotDist` parity to **14/14**.
- **Calculator Lag/Date/Text Catalog (`CALC-01` — `stat_engine/data_calc/operations.py`, `backend/api.py`, `CalcToolDialog.tsx`):** Added `LAG`, `LEAD`, `DIFF`, `YEAR`, `MONTH`, `DAY`, `WEEKDAY`, `HOUR`, `MINUTE`, `DATEDIFF`, `DATEADD`, `UPPER`, `LOWER`, `TRIM`, `LEN`, `LEFT`, `RIGHT`, `MID`, `CONCAT`, `REPLACE`, `FIND` plus categorized function catalog picker and column type inference (`numeric` vs `text`).
- **PCG64 RNG Stream Policy (`CALC-12` — `stat_engine/data_calc/rng_state.py`, `operations.py`, `random_gen.py`, `resampling.py`, `doe/designs.py`, `doe/advanced_doe.py`, `backend/api.py`, `CalcToolDialog.tsx`):** Implemented thread-safe server PCG64 stream (`POST /api/calc/set-base`, `GET /api/calc/rng-status`) synchronized with `Set Base` UI while keeping explicit per-run seed overrides isolated.
- **Data Interval-Range Recode (`DATA-06` — `backend/importer.py`, `backend/api.py`, `WorksheetToolDialog.tsx`):** Added Individual vs Range of Values UI with inclusive/exclusive interval endpoint rules, open bounds, `missing_to`, and `default_to` validation.
- **Updated Parity Registry Standing:** **`151 VALIDATED`**, **`3 PARTIAL`** (`STAT-18`, `STAT-27`, `STAT-29`), **`0 NEEDS_CORRECTION`** across `154` features (`98.1%` validated).
