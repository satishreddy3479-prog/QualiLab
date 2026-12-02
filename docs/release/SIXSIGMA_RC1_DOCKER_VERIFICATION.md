# SixSigma RC1 — GitHub Actions Docker Verification Report

- **Report Date:** `2026-12-02`
- **Target Workflow:** [.github/workflows/docker-verify-rc1.yml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/.github/workflows/docker-verify-rc1.yml) (`workflow_dispatch` on `ubuntu-latest`)
- **Production Dockerfile:** [Dockerfile](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/Dockerfile) (`node:20-alpine` frontend stage -> `python:3.12-slim` runtime stage, single-worker `uvicorn backend.api:app`)
- **Docker Ignore Rules:** [.dockerignore](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/.dockerignore)
- **GitHub Remote (`origin`):** `https://github.com/satishreddy3479-prog/QualiLab.git`
- **Current Local HEAD Commit SHA:** `f0ecc014f814e273e37f4d2ba1dd7c9d1ff1fd3f` *(preserved tag `checkpoint-pre-r1`)*
- **Expected Runtime Build ID:** `SIG-98E23929-20261202`
- **Expected Engine SHA-256 (`54` files):** `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad`

---

## 1. Current Verification Status

> **PENDING REMOTE EXECUTION (`NOT EXECUTED YET`)**
> Per release-governance rules (*do not commit, push, tag, or deploy to Render without explicit approval*), [.github/workflows/docker-verify-rc1.yml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/.github/workflows/docker-verify-rc1.yml) and RC1 working-tree changes remain staged locally only and have **not** been pushed to GitHub. No workflow run has executed on GitHub Actions yet.

### Pre-Push Local Checks Completed (`VERIFIED`)
1. **Zero Application Code Changes:** No Python, TypeScript, React, `Dockerfile`, or `render.yaml` files were altered while authoring the workflow.
2. **Runtime Hash Integrity Check:** Live `compute_engine_sha256` on disk returned `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad` across `54` files, matching [backend/validation_manifest.json](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/validation_manifest.json) (`SIG-98E23929-20261202`).
3. **Dockerfile Base & Context Verification:** `Dockerfile` targets `FROM python:3.12-slim`; `_BASE_DIR` resolves cleanly to `/app` when running `uvicorn backend.api:app`; `.dockerignore` excludes `.venv/`, `.git/`, `tests/`, `frontend/dist/`, and `web_dist/` so the Docker image builds cleanly from source inside `node:20-alpine` and `python:3.12-slim`.
4. **Embedded Smoke Script Dry-Run (`uvicorn backend.api:app` on `127.0.0.1:18000`):** Extracted the exact Python verification heredoc from `.github/workflows/docker-verify-rc1.yml` via `ast.parse` and executed it live against production `uvicorn`, passing all 7 checks with exit code `0`:
   - `/api/health`: HTTP `200` -> `{'status': 'ok'}`
   - `/api/system/validation-status`: HTTP `200`, `status=VALIDATED`, `verified=True`, `build_id=SIG-98E23929-20261202`, `runtime_hash=98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad`, `engine_file_count=54`
   - Frontend `/` & static assets: HTTP `200`, `5/5` entry assets HTTP `200`
   - `/api/stat/descriptive`: HTTP `200`, `n=8`, `mean=12.150000000000002`, `stdev=0.244949`
   - `/api/graph/probability-plot-suite` (`weibull_3p`): HTTP `200`, `threshold=12.1530`, `shape=1.1692`, `ad=0.1657`
   - `/api/spc/imr`: HTTP `200`, `CL=50.1000`, `UCL=50.9359`, `LCL=49.2641`
   - RNG status / Set Base / Explicit Seed: HTTP `200` & `200`, `Set Base` replay=`EXACT`, explicit seed replay=`EXACT`, `draw_count=1`, `ttl=86400.0`

---

## 2. GitHub Actions Run Evidence Ledger (Populate Upon Remote Execution)

| Evidence Field | Expected / Recorded Value | Status |
|---|---|---|
| Workflow Run ID | *Populate from `$GITHUB_RUN_ID` / Actions UI URL* | `PENDING` |
| Checked-Out Commit SHA | *Must match pushed RC1 branch SHA* | `PENDING` |
| Docker Version | *Recorded via `docker --version` + `docker buildx version` on `ubuntu-latest`* | `PENDING` |
| Build Command | `docker buildx build --load --progress=plain -t sixsigma-rc1:verify -f Dockerfile .` | Configured in workflow |
| Image Build Exit Status | *Must be `0`* | `PENDING` |
| Image ID | *Recorded via `docker image inspect --format '{{.Id}}'`* | `PENDING` |
| Image Size | *Recorded via `docker images` / `docker image inspect --format '{{.Size}}'`* | `PENDING` |
| Container Startup Result | *Bounded 30s readiness poll on `GET /api/health`, `State.Running == true`* | `PENDING` |
| Health & Validation Endpoints | `/api/health` (`200`), `/api/system/validation-status` (`VALIDATED`, `verified=True`) | `PENDING` *(Container)* |
| Runtime Integrity Hash | Must report `build_id=SIG-98E23929-20261202` and `runtime_hash=98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad` | `PENDING` *(Container)* |
| Asset Serving Results | `/` (`text/html`, HTTP `200`) + all referenced `/assets/*` bundles (`200`) | `PENDING` *(Container)* |
| API Smoke-Test Results | `/api/stat/descriptive`, `/api/graph/probability-plot-suite` (`weibull_3p`), `/api/spc/imr`, `/api/calc/rng-status`, `/api/calc/set-base`, `/api/calc/random-dist` | `PENDING` *(Container)* |
| Container Logs & Failures | Captured via `docker logs` -> `container.log` artifact + traceback gate | `PENDING` *(Container)* |

---

## 3. Exact GitHub Actions Execution Instructions (After User Approval)

> Do **not** run any Git push, tag, or Render deploy without explicit user approval.

1. **Review working tree & stage RC1 + verification workflow changes** *(keeping `checkpoint-pre-r1` intact)*:
   ```powershell
   git status
   ```
2. **Push to a verification/release branch (without deploying Render if auto-deploy watches `main`):**
   - Check which branch Render `autoDeploy` watches before pushing (Render [render.yaml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/render.yaml) sets `autoDeploy: true`, typically tracking the default branch). Push to a non-default verification branch (e.g. `rc1-docker-verify`) if you want GitHub Actions verification without triggering Render auto-deploy:
   ```powershell
   git checkout -b rc1-docker-verify
   git add <approved RC1 files + .github/workflows/docker-verify-rc1.yml>
   git commit -m "SixSigma 1.0.0-rc1 stabilization and manual Docker verification workflow"
   git push -u origin rc1-docker-verify
   ```
3. **Trigger manual workflow on GitHub (`workflow_dispatch`):**
   - Open `https://github.com/satishreddy3479-prog/QualiLab/actions`
   - Select **SixSigma RC1 — Docker Build & Container Verification**
   - Click **Run workflow**, select branch `rc1-docker-verify` (keep default tag `sixsigma-rc1:verify`), and click **Run workflow**.
4. **Collect & inspect release evidence after completion:**
   - Open the workflow summary to inspect Workflow Run ID, Commit SHA, Docker version, Image ID, Image size, and endpoint verification rows.
   - Confirm `Build ID` = `SIG-98E23929-20261202` and `runtime_hash` = `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad`.
   - Download artifact `sixsigma-rc1-docker-verification-<run_id>` (`docker-build.log`, `container.log`, `smoke_summary.md`, `health_ready.json`) and attach/copy results into Section 2 above before approving production merge/Render deployment.
