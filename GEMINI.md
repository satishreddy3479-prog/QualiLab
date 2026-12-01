# GEMINI.md: Development Rules for Six Sigma Desktop

These rules are for **AI coding agents** (Gemini or any other) that change this codebase.
They work alongside [AGENTS.md](AGENTS.md) (in-app statistics assistant behavior) and the mandatory project governance suite in [`docs/governance/`](docs/governance/README.md):
- [`docs/governance/QUALILAB_MASTER_RULES.md`](docs/governance/QUALILAB_MASTER_RULES.md) — authority hierarchy, data provenance, non-fabrication, offline-first/privacy, prompt-injection defense, Study Lock & sign-off controls, and release/skill lifecycle
- [`docs/governance/QUALILAB_MASTER_SKILLS.md`](docs/governance/QUALILAB_MASTER_SKILLS.md) — skill routing, metadata schema, registry conventions, dependencies, execution contract, and status lifecycle (`DRAFT -> REVIEW -> TESTING -> VALIDATED -> PRODUCTION`)
- [`docs/governance/QUALILAB_VALIDATION_STANDARD.md`](docs/governance/QUALILAB_VALIDATION_STANDARD.md) — layers A–F (software, numerical, statistical, data integrity, visualization, AI), cross-software comparison rules, release gates, and change control
- [`docs/governance/QUALILAB_AI_TOOL_CONTRACT.md`](docs/governance/QUALILAB_AI_TOOL_CONTRACT.md) — schema validation, error handling categories, confirmation gates, prompt context minimization, and audit logging
- [`docs/governance/QUALILAB_MODULE_REGISTRY.md`](docs/governance/QUALILAB_MODULE_REGISTRY.md) & [`docs/governance/QUALILAB_SKILL_TEST_PLAN.md`](docs/governance/QUALILAB_SKILL_TEST_PLAN.md) — module audit inventory & skill test matrix
- [`docs/governance/SKILL_TEMPLATE.md`](docs/governance/SKILL_TEMPLATE.md) & [`docs/governance/SKILLS/SKILL_INDEX.md`](docs/governance/SKILLS/SKILL_INDEX.md) — skill authoring template and domain skill index

Follow all of them strictly. If they conflict, the order is: data integrity and security, then statistical correctness, then these rules, then user preference.

Six Sigma is used for **quality-system records**: control charts, capability, MSA and DOE results that end up in audits and customer submissions. A wrong number that looks right is the worst possible bug. Optimise for correctness, then honesty, then features.

---

## 1. Project map

| Layer | Path | Notes |
|---|---|---|
| Statistics engine | `stat_engine/` | Pure Python (NumPy/SciPy/statsmodels). All numbers come from here. No I/O, no UI text decisions. |
| Constants | `stat_engine/minitab_constants.py`, re-exported by `stat_engine/core/constants.py` | d2, d3, d4, c4, c5 and subgroup constants. Import through `core.constants`. |
| Input parsing | `stat_engine/core/validation.py` | `parse_numeric_series`, `parse_numeric_rows`, `consecutive_moving_ranges`, `is_missing`, `ValidationError` |
| API | `backend/api.py` | FastAPI. One Pydantic request model and one `@app.post("/api/...")` per tool. Lazy import map near the top. |
| Export | `backend/export.py` | DOCX / XLSX / PDF reports, including the validation summary |
| UI | `frontend/src/` | React + TypeScript + Vite. Menus in `App.tsx`; tool ids in `types/minitab.ts`; dialogs in `components/ExpandedToolPanels.tsx`, `SubDialogModal.tsx`, `utils/toolSubdialogs.ts`; output rendering in `components/OutputCard.tsx` and `ExpandedOutputViews.tsx` |
| Desktop shell | `desktop_app.py` | pywebview + uvicorn on 127.0.0.1 with a per-launch API token |
| Tests | `tests/`, `test_edge_cases.py`, `test_reference_cases.py` | pytest. NIST data in `tests/data/strd/`, runner `tests/nist_strd_runner.py` |
| Validation manifest | `generate_validation_manifest.py` writes `backend/validation_manifest.json` | Engine SHA-256 plus recorded test results; shown on every report |
| Web Deployment | `Dockerfile`, `render.yaml`, `app.py`, `web_dist/` | Auto-deployed directly from `origin/main` (zero `.exe` binaries built or shipped) |

## 2. Commands (run from the project root, Windows)

```powershell
.\.venv\Scripts\python.exe -m pytest tests test_edge_cases.py test_reference_cases.py -q
```
```powershell
.\.venv\Scripts\python.exe tests\nist_strd_runner.py
```
```powershell
.\.venv\Scripts\python.exe generate_validation_manifest.py
```
```powershell
cd frontend; npm run build; cd ..
```

`npm run build` runs `tsc` first, so a type error fails the build. After `npm run build`, sync `frontend/dist/` into `web_dist/` before pushing to `origin/main`. **Do not build `.exe` / PyInstaller binaries.**

## 3. Non-negotiable statistical rules

1. **Never delete a value and then use position.** Anything time-ordered (moving ranges, subgroups by size, run charts, EWMA, CUSUM, T charts, autocorrelation) must keep worksheet row positions:
   - Use `parse_numeric_rows`.
   - Use `consecutive_moving_ranges(arr, rows, span, exclude=...)`. Never use `np.diff` on a compacted array.
   - A blank cell shrinks only its own subgroup.
   - Read and follow the skill `qualilab-time-ordered-data`.
2. **Point numbers shown to the user are worksheet rows (I-MR) or subgroup numbers (Xbar charts).** A violation's `index` addresses the plotted array; its `point` is what the user sees.
3. **Defaults match the reference conventions** in the skill `qualilab-default-conventions`. Examples:
   - Capability with subgroups uses pooled SD / c4. Overall σ is the plain sample SD.
   - Gage R&R removes the interaction term at α = 0.05.
   - Changing a default needs a cited source in the method notes and a test.
4. **No silent fallbacks.**
   - If a method cannot run, raise `ValidationError` with a message that tells the user what to do.
   - Never substitute zeros, fill in missing data, or quietly switch method.
   - Skipped data (e.g. subgroups with fewer than 2 values) must be reported in the result (`skipped_subgroups`, `n_missing`).
5. **Numerical care.**
   - Shift or centre data before forming sums of squares.
   - Use column-scaled QR for least squares, with one refinement step.
   - Never use the normal equations solved by plain inversion.
   - The NIST StRD suite must keep passing at its thresholds. See the skill `qualilab-numerical-accuracy`.
6. **One-sided specifications, unequal subgroup sizes, stages, historical parameters and omitted points** are first-class cases. Test them whenever you touch the code involved.
7. **Probability plots & normality diagnostics** must follow skill `qualilab-normality-and-subtle-diagnostics` and skill `qualilab-chart-parity-and-layout`:
   - Default probability plots must display the non-linear **Percent Probability Scale (`0.1–99.9%`)**, extend the reference line across the full `[0.1%, 99.9%]` frame, and render pointwise 95% confidence bands paired by matching array (`confidence_bands.z`, never `fit_line.z`).
   - Normality diagnostics must expose the full multi-test subtle-departure battery (Anderson-Darling, Shapiro-Wilk, Ryan-Joiner with 1976 criticals, D'Agostino-Pearson `K²`, Lilliefors corrected KS, Jarque-Bera, Hartigan's Dip / Bimodality Coefficient, discretization ties check, and Detrended Worm Plot coordinates).
   - Never claim `"95% CI"` in a chart subtitle or legend unless the CI bands actually render, and prohibit duplicate boundary ticks or overlapping legends/titles.

## 4. Honesty rules (validation claims)

Reports and the UI show a validation stamp. It must only state what was **actually run and passed**.

- **Allowed:** "NIST StRD 31/31 datasets", "73/73 hand-calculated reference cases", "N automated tests", "engine unchanged since validation". These numbers come from `backend/validation_manifest.json`, which `generate_validation_manifest.py` writes.
- **Forbidden:**
  - Claiming parity with, certification by, or validation against any commercial product or standard unless a test in this repo compares against that reference's published output.
  - Writing expected test values by running our own engine and pasting the result ("self-validation").
  - Calling hand-made cases "Minitab reference values".
- **After any change under `stat_engine/`, re-run `generate_validation_manifest.py`.** Otherwise the app correctly shows "MODIFIED SINCE VALIDATION".
- **Never weaken a test or threshold to make it pass.** Fix the code. If the test itself is wrong, explain why in the commit or summary and cite the correct reference value.

## 5. Security rules

- **The local server stays private.**
  - The server binds to `127.0.0.1` only.
  - No CORS middleware.
  - Every `/api/*` call except `/api/health` must carry the per-launch `X-SixSigma-Token` and a loopback `Host`. This is enforced by `_local_access_guard` in `backend/api.py`.
  - Do not add endpoints that bypass it.
- **No unsafe code paths.**
  - No `eval`, `exec`, `pickle`, `subprocess` or `shell=True` on user data.
  - The calculator uses the AST whitelist in `stat_engine/data_calc/operations.py`. Extend the whitelist; never replace it with `eval`.
  - No endpoint takes a file-system path from the request. Imports receive uploaded bytes; saves go through the native dialog in `desktop_app.py`.
- **Untrusted text.**
  - Sanitise any user text that reaches an HTTP header, such as a file name in `Content-Disposition`.
  - In the frontend, never use `dangerouslySetInnerHTML` with worksheet or user text. Escape it, as `escapeHtml` does in `utils/exportReport.ts`.

## 6. Naming and branding

- Do not use other companies' product names or trademarks in **user-visible text**: labels, hints, menu items, messages, report text, window titles. Write "default", "standard" or describe the method instead (e.g. "Pooled standard deviation (default)").
- Internal identifiers that already exist (`types/minitab.ts`, `minitab_constants.py`) may stay. Don't add new ones.

## 7. Working method

1. **Before editing:**
   - Read the files you will change, and the tests that cover them.
   - Check for uncommitted or concurrent changes. This folder is not a git repo: compare file modification times, and ask the user before overwriting work you did not make.
   - Another agent may be working here at the same time. Never revert someone else's change silently.
2. **Keep the layers separate:**
   - Calculations go in `stat_engine/`.
   - Request/response plumbing goes in `backend/api.py`.
   - Display goes in `frontend/`.
   - Do not compute statistics in TypeScript, except purely for display (axis ticks, label placement).
3. **Every behaviour change gets a test** that fails before the fix and passes after it. Put regression tests for bug fixes in `tests/test_audit_fixes.py` or a topic test file. Expected values come from:
   - a published reference (NIST, a textbook example, a standard's worked example), or
   - an independent hand calculation written out in the test.
4. **Definition of done:**
   - The full pytest command passes.
   - `npm run build` passes (when the frontend was touched).
   - The manifest has been regenerated (when `stat_engine/` was touched).
   - When shipping updates to GitHub Releases, update the **single rolling GitHub Release** (`.\.venv\Scripts\python.exe scripts\publish_release.py` — zero-EXE web/source bundles only) and verify **only one release** (`latest`) exists on GitHub. Do not build `.exe` / PyInstaller artifacts.
   - Your summary states plainly what was **not** verified (e.g. "not clicked through in the UI").
5. **Report facts, not adjectives.** No "100% verified" or "exact parity" unless a test shows it.

## 8. Skills (read the matching one before you start)

| Skill | Use when |
|---|---|
| `.agents/skills/qualilab-add-statistical-tool/SKILL.md` | Adding or changing an analysis, end to end |
| `.agents/skills/qualilab-time-ordered-data/SKILL.md` | Control charts, capability, run charts, anything with row order, subgroups or missing values |
| `.agents/skills/qualilab-default-conventions/SKILL.md` | Choosing or changing defaults, estimators and formulas |
| `.agents/skills/qualilab-numerical-accuracy/SKILL.md` | Regression, ANOVA, sums of squares, NIST tests, precision problems |
| `.agents/skills/qualilab-validation-and-release/SKILL.md` | Validation manifest, report stamp wording, web-first release & Render/GitHub shipping |
| `.agents/skills/qualilab-security/SKILL.md` | Server, desktop bridge, file import/export, calculator, anything touching user input |
| `.agents/skills/qualilab-normality-and-subtle-diagnostics/SKILL.md` | Normality tests, probability plots, Capability Sixpack probability panels, subtle-departure / worm plots |
| `.agents/skills/qualilab-chart-parity-and-layout/SKILL.md` | Chart visualization parity, Percent probability scale axes, CI band rendering, ECharts layout checks |
| `.agents/skills/quality-statistics-ai/SKILL.md` | Behaviour of the in-app statistics assistant (existing) |

## 9. Known history (do not reintroduce)

The 2026-11-29 audit found these bugs; all are fixed and covered by `tests/test_audit_fixes.py` and `tests/test_nist_strd.py`:

- Blank cells shifted later readings into the wrong subgroups (Xbar charts, capability, Sixpack).
- I-MR moving ranges bridged blank and omitted rows (limits 2.6× too wide in a test case).
- Capability within σ defaulted to R̄/d2 instead of pooled SD.
- Gage R&R interaction removal used α = 0.25.
- R² for regressions without a constant used the centred total SS (reported 0.000 instead of 0.9994).
- One-way ANOVA lost digits on data with large offsets.
- An open-CORS, token-less local server.
- Reports claimed NIST / commercial-software validation that no test performed.
