---
name: qualilab-add-statistical-tool
description: >-
  Step-by-step procedure for adding or changing an analysis in QualiLab end to end: engine function,
  API endpoint, menu entry, dialog, output rendering, report export, and tests with independent
  expected values. Activate whenever a new statistical tool, option or output field is requested.
---

# Adding or changing a statistical tool

Follow the layers in order. Calculations live **only** in `stat_engine/`.

## 1. Engine (`stat_engine/<area>/<module>.py`)
- **Inputs:** one function, typed. Raw worksheet columns come in as `Sequence[Any]`; parse them with `stat_engine.core.validation`:
  - `parse_numeric_series`: order does not matter.
  - `parse_numeric_rows`: order matters. See skill `qualilab-time-ordered-data`.
  - `parse_paired_series`: listwise deletion of pairs.
  - `parse_grouped_series`: response by group.
- **Bad input:** raise `ValidationError` with an actionable message, e.g. "Need at least 2 subgroups with 2 or more values". No silent fallbacks.
- **Return a plain `dict`**: JSON-safe floats, lists, `None` for "not applicable". Include:
  - `n`, `n_missing` and anything skipped;
  - the parameters actually used (estimation method, α, confidence);
  - arrays the charts need (`points`, `values`, `cl`, `ucl`, `lcl`, `violations`).
- **Defaults** come from skill `qualilab-default-conventions`. Constants come from `stat_engine.core.constants`.
- **Numerical patterns** come from skill `qualilab-numerical-accuracy`.
- **Method text:** add a one-line spec to `METHOD_SPECS` in `stat_engine/core/validation_hash.py`.

## 2. API (`backend/api.py`)
- Add the function to the lazy-import map near the top: `"name": ("stat_engine.x.y", "name")`.
- Add a Pydantic request model. Its defaults must equal the engine defaults. Use `Literal[...]` for choices.
- Add `@app.post("/api/<area>/<tool>")`. It calls the engine and returns the dict.
- Errors: `ValidationError` → HTTP 400 with `detail`. Do not catch and hide other exceptions.
- The token guard applies automatically to `/api/*`. Do not add unauthenticated routes.

## 3. Frontend
| What | Where |
|---|---|
| Tool id (kebab-case) | `frontend/src/types/minitab.ts` (`AnalysisToolId` union; worksheet tools use `WorksheetToolId`) |
| Menu entry | `frontend/src/App.tsx`: `{ label: "…", kind: "tool", id: "…" }` |
| Title and main dialog fields | `components/ExpandedToolPanels.tsx` (title map, fields, `postStat(...)` call) or `components/AnalysisDialog.tsx` for core tools |
| Option sub-dialogs (Options…, Graphs…, Storage…) | `utils/toolSubdialogs.ts` (defaults) plus `components/SubDialogModal.tsx` (controls) |
| Output | `components/ExpandedOutputViews.tsx` or `components/OutputCard.tsx` (tables and charts; charts in `SvgCharts.tsx` / `EChartBox.tsx`) |
| Menu icon | `components/MenuIcons.tsx` |

Rules:
- **Dialog defaults must equal the API and engine defaults.**
- Labels describe the method ("Pooled standard deviation (default)"). No third-party product names in visible text.
- Display what the engine returned. Do not recompute statistics in TypeScript.
- Show `n_missing` and skipped data in the output so users can see it.
- Escape any user or worksheet text you put into HTML.
- `npm run build` must pass (it runs `tsc`).

## 4. Report export
If the tool has a special layout, extend `backend/export.py` (DOCX/XLSX/PDF) and `frontend/src/utils/exportReport.ts`. Otherwise the generic table export applies.

## 5. Tests (required)
Put them in `tests/test_<area>.py`:
1. **Correctness** against an *independent* expected value:
   - a NIST dataset,
   - a worked example from a textbook or standard (cite it in a comment), or
   - a hand calculation written out in the test with NumPy/SciPy primitives.
   Never paste numbers produced by the function under test.
2. **Edge cases:**
   - missing values in different positions;
   - minimum n (just enough and one too few → `ValidationError`);
   - constant data;
   - one-sided options;
   - unequal group sizes, where relevant.
3. **API round trip** with `fastapi.testclient.TestClient(backend.api.app)`.
4. If it is a new general reference value, add it to `test_reference_cases.py` (hand-calculated, tolerance 1e-3).

## 6. Finish
```powershell
.\.venv\Scripts\python.exe -m pytest tests test_edge_cases.py test_reference_cases.py -q
```
```powershell
.\.venv\Scripts\python.exe generate_validation_manifest.py
```
```powershell
cd frontend; npm run build; cd ..
```

In your summary, list what you verified and what you did not (e.g. "dialog not clicked through").
