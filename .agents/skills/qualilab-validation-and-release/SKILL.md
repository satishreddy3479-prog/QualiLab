---
name: qualilab-validation-and-release
description: >-
  How QualiLab/Six Sigma's validation manifest and report validation stamp work, the wording rules
  for validation claims, and the web-first release procedure (tests, manifest, frontend build,
  web_dist sync, and rolling GitHub/Render deployment — zero .exe packaging). Activate before
  changing validation text, regenerating the manifest, or shipping an update.
---

# Validation manifest, claims and release

## How validation works
`generate_validation_manifest.py`:
1. deletes the stale manifest;
2. runs `test_reference_cases.py` (hand-calculated cases, tolerance 1e-3);
3. runs the NIST StRD datasets (`tests/nist_strd_runner.py`);
4. runs the full pytest suite;
5. hashes every `stat_engine/**/*.py` (SHA-256, CRLF normalised);
6. writes `backend/validation_manifest.json`.

It stops with an error if any check fails.

At run time `evaluate_validation_status()` (`stat_engine/core/validation_hash.py`) compares the live engine hash with the manifest and returns:
- `status`: `VALIDATED` / `MODIFIED` / `INCOMPLETE` / `NOT VALIDATED`;
- `status_label`: the human text;
- `benchmark_summary`: e.g. "NIST StRD 31/31 datasets · 73/73 hand-calculated reference cases · 150 automated tests";
- `standards`: the basis list.

Reports (`backend/export.py`) and the UI (`ChartVerificationBadge.tsx`, `ExportDialog.tsx`, `App.tsx`, `utils/exportReport.ts`) display **these fields only**. Do not build claim text anywhere else.

## Wording rules
- **State what ran:** dataset and check counts, the engine hash, and "engine unchanged since validation".
- **Do not claim** "certified", "validated to <standard>", "parity with <product>", "100% accurate", or "verified" without a qualifier.
- **Name standards only as the basis of a method** ("Methods follow AIAG MSA 4th Ed."). Do not call a standard a validation unless a test in this repo reproduces that standard's worked examples.
- **Hand-made reference cases are "hand-calculated reference cases".** They are never "<product> reference values".
- **A modified engine must show "MODIFIED SINCE VALIDATION".** Never hard-code `verified = True`, and never skip the hash check.

## When to regenerate
After **any** change under `stat_engine/`, including comments and formatting (they change the hash). Run it last, after the code is final:
```powershell
.\.venv\Scripts\python.exe generate_validation_manifest.py
```
If it fails, fix the cause. Do not edit the JSON by hand.

## Release procedure (Web-First, Zero EXE)
1. Make sure no other agent or editor is changing files: compare modification times, and ask the user if in doubt.
2. Run the tests:
   ```powershell
   .\.venv\Scripts\python.exe -m pytest tests test_edge_cases.py test_reference_cases.py -q
   ```
3. Build the frontend and sync `web_dist/`:
   ```powershell
   cd frontend; npm run build; cd ..
   Remove-Item -Recurse -Force web_dist; Copy-Item -Recurse frontend\dist web_dist
   ```
4. Regenerate the manifest (step above) after the final engine change (`.\.venv\Scripts\python.exe generate_validation_manifest.py`).
5. **Do NOT build PyInstaller `.exe` binaries** (`dist/` or `build/`).
6. Smoke test the web server (`uvicorn backend.api:app`) or local Edge wrapper:
   - Health endpoint `/api/health` returns OK and the status pill shows `VALIDATED`.
   - Analysis and charts run cleanly, and Word/PDF export shows the validation summary.
7. Write release notes that list user-visible changes, any changed defaults (with their source), and anything not verified.
8. Push `origin/main` (auto-deploys Render `sixsigma`) and, when refreshing bundles, run `.\.venv\Scripts\python.exe scripts\publish_release.py` so **only one rolling release** (`latest`) exists on GitHub with zero `.exe` files.

## Known environment facts
- **Zero-EXE deployment:** The app runs via Docker / Render (`render.yaml` + `Dockerfile`), Hugging Face Spaces (`app.py` + `web_dist/`), or local Python (`uvicorn` / `scripts/launch_edge_app.py`).
- **Python lives in `.venv`.** Do not upgrade packages during a release: SciPy and statsmodels updates can change results. Upgrade in a separate change and re-run validation.
