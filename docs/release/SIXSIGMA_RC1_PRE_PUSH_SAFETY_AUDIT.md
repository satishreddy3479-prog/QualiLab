# SixSigma RC1 — Pre-Push Safety Audit Report

- **Audit Date:** `2026-12-02`
- **Repository:** `C:\Users\Satishreddy Padala\Downloads\qualilab-desktop`
- **Remote (`origin`):** `https://github.com/satishreddy3479-prog/QualiLab.git`
- **Current Local Branch & HEAD:** `main` @ `f0ecc01` *(ahead `4` of `origin/main`; tag `checkpoint-pre-r1` intact at `f0ecc01`)*
- **Expected RC1 Runtime Manifest / Hash:** `SIG-98E23929-20261202` | `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad` (`54` files)

---

## 1. Safety & Configuration Verification Ledger

| # | Audited Area | Evidence Inspected | Status | Findings / Conditions |
|---|---|---|---|---|
| 1 | Workflow YAML syntax & GitHub Actions compatibility | [.github/workflows/docker-verify-rc1.yml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/.github/workflows/docker-verify-rc1.yml) (`L1-313`) | `VERIFIED` | Valid `workflow_dispatch`, `ubuntu-latest`, `actions/checkout@v4`, `docker/setup-buildx-action@v3`, `actions/upload-artifact@v4`, valid `$GITHUB_OUTPUT` & `$GITHUB_STEP_SUMMARY` usage, `ast.parse` passed on `120`-line embedded Python script. *(Minor hygiene note: `inputs.image_tag` is interpolated directly in bash; safe for trusted maintainer `workflow_dispatch`, though passing via `env:` is stricter.)* |
| 2 | `ubuntu-latest` command portability & logic | `docker-verify-rc1.yml` (`L36-301`) + live local Python smoke dry-run | `PARTIAL` | Standard Linux `bash`, `docker`, `curl`, `python3`, `grep`, `tee`, `seq`. Embedded Python HTTP smoke suite (`7/7` checks) executed live against `uvicorn` cleanly (exit `0`). Live `ubuntu-latest` runner execution awaits push & manual dispatch. |
| 3 | Docker Buildx & image loading | `docker-verify-rc1.yml` (`L30-88`), [Dockerfile](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/Dockerfile) (`L1-28`), [.dockerignore](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/.dockerignore), [requirements.txt](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/requirements.txt), [pyproject.toml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/pyproject.toml) | `VERIFIED` *(Config)* | `setup-buildx-action@v3` + `docker buildx build --load --progress=plain -f Dockerfile .` loads into local daemon for `inspect` and `run`. Uses `node:20-alpine` -> `python:3.12-slim`, `statsmodels==0.15.0` pinned (`cp312-manylinux_2_27_x86_64` wheel verified on PyPI). `.dockerignore` excludes `.venv/`, `.git/`, `tests/`, `frontend/dist/`, `web_dist/`. |
| 4 | Container readiness & failure-path cleanup | `docker-verify-rc1.yml` (`L89-125, L256-277`) | `VERIFIED` | 60×0.5s (`30s`) bounded loop checks `State.Running == true` (fails fast on crash) and `curl -sf /api/health`. Cleanup step (`if: always()`) captures `docker logs`, executes `docker stop --time 10` & `docker rm -f` **before** failing on traceback scan. |
| 5 | Smoke-test payloads vs actual API schemas | `docker-verify-rc1.yml` (`L159-250`) vs [backend/api.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/api.py) (`DescriptiveRequest`, `ProbPlotSuiteRequest`, `IMRRequest`, `SetBaseRequest`, `RandomDistRequest`) | `VERIFIED` | All payloads and response assertions (`desc['rows'][0]`, `spc['individuals']`, `prob['params']`, `validation-status`, RNG replay) match exact backend Pydantic schemas and passed live HTTP execution. |
| 6 | Runtime SHA-256 verification | `Dockerfile` (`L21-25`), `backend/api.py` (`L3330`), `validation_hash.py`, `docker-verify-rc1.yml` (`L165-177`) | `VERIFIED` | `_BASE_DIR` resolves to `/app` inside container; `stat_engine/` (`49`) + `backend/` (`5` incl. `validation_manifest.json`) are copied cleanly; checks both `runtime_hash` and `engine_hash` == `98e23929dbe2481f95980994dab50646d76ed5f50bcc0f70c9c1d35704fa1dad` and `build_id == SIG-98E23929-20261202`. |
| 7 | Artifact upload on failure paths | `docker-verify-rc1.yml` (`L303-313`) | `VERIFIED` | `actions/upload-artifact@v4` runs with `if: always()` and `if-no-files-found: ignore`, capturing available logs even if build/start/smoke fails. |
| 8 | Secrets hygiene & Render isolation | `docker-verify-rc1.yml` (`L11-18`), secret scan | `VERIFIED` | `permissions: contents: read`; zero `secrets.*`, API keys, tokens, webhooks, `git push`, `git tag`, or Render deployment actions present. |
| 9 | Render production branch identifiability & push safety | [render.yaml](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/render.yaml) (`L1-7`) | `NOT VERIFIED` | `render.yaml` declares `autoDeploy: true` with **no `branch:` key**. The configured production branch lives in Render Dashboard and cannot be established from repo files. **Manual Render Dashboard confirmation is required before pushing**, and pushes must target a dedicated new branch (`rc1-docker-verify`), **not `main`**. |
| 10 | Exact RC1 application revision in Docker build | `git branch -vv`, `git status --short`, `git log -n 3` | `PARTIAL` | `HEAD` is still `f0ecc01` (`checkpoint-pre-r1`); all R1+RC1 changes, `backend/validation_manifest.json` (`SIG-98E23929-20261202`), and `docker-verify-rc1.yml` sit **uncommitted** in the working tree. Before pushing `rc1-docker-verify`, the user must stage and commit all intended RC1 files (`backend/`, `stat_engine/`, `frontend/`, `requirements.txt`, `pyproject.toml`, `generate_validation_manifest.py`, `tests/`, `docs/`, `web_dist/`, `.github/`)—while keeping temporary `audit_r1/` excluded—otherwise CI checks out `f0ecc01` and fails the hash check. |

---

## 2. Statistical Audit — Weibull Shape Restriction (`shape > 1.0001`)

- **Does `beta > 1.0001` in `weibull_3p` exclude valid infant-mortality Weibull reliability datasets (`beta < 1`)?**
  - **2-Parameter Weibull (`weibull` in `GRAPH-10`) & Right-Censored Reliability Weibull (`weibull_life_analysis` / `rel-weibull`):** **`NO` — unaffected.** Verified live on infant-mortality data generated with $\beta = 0.7$: both `weibull_life_analysis` (`shape=0.6425, scale=10.377`) and `compute_multi_probability_plot(..., distribution="weibull")` (`shape=0.6425, scale=10.377`) fit cleanly without any $\beta > 1$ restriction.
  - **3-Parameter Weibull Probability Plot (`weibull_3p` in [backend/graph_suite.py](file:///C:/Users/Satishreddy%20Padala/Downloads/qualilab-desktop/backend/graph_suite.py)):** **`YES` for shifted 3-parameter datasets with $\beta < 1$**, by **mathematical necessity of unconstrained MLE**:
    - For 3P Weibull $f(x;\beta,\eta,\theta) \propto (x-\theta)^{\beta-1}$, whenever $\beta < 1$, the density diverges ($+\infty$) as $\theta \to x_{(1)}^-$, making the log-likelihood unbounded above at the boundary $\min(x)$ with no regular interior MLE (Smith 1985; Lockhart & Stephens 1994). At $\beta = 1$, 3P Weibull reduces to `exponential_2p` (already supported).
    - Verified live: `50 + 10 * Weibull(0.7)` rejects with `422` (`boundary likelihood singularity from tied minimum observations, extreme right outlier, or shape <= 1`), preventing invalid threshold collapse while guiding users to 2-Parameter Weibull or 2P Exponential.
- **Pre-Release Conclusion:** **No correction required before RC1 release.** The guard protects statistical validity on 3P threshold estimation without impacting standard $\beta < 1$ 2P/right-censored reliability analysis. *(Post-1.0 enhancement option: add an explicit Rank-Regression / Modified MLE mode if shifted $\beta \le 1$ 3P Weibull fitting is requested later.)*

---

## 3. Final Pre-Push Recommendation

**Recommendation: `A. SAFE TO PUSH VERIFICATION BRANCH`**

**Mandatory Pre-Push Conditions (Before Running Git Commands):**
1. **Confirm Render Branch:** Verify in Render Dashboard (`sixsigma` -> Settings) that Render `autoDeploy` watches `main` (and NOT `rc1-docker-verify`).
2. **Preserve `checkpoint-pre-r1` & Exclude Scratch:** Branch `git checkout -b rc1-docker-verify` from `main` (`f0ecc01` / `checkpoint-pre-r1` stays untouched), stage all modified tracked RC1 files + new `tests/` + `docs/` + `.github/workflows/docker-verify-rc1.yml` (excluding temporary `audit_r1/`), commit, and push ONLY `rc1-docker-verify` for manual `workflow_dispatch` verification.
