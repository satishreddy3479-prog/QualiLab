# Six Sigma — Quality & Statistical Analytics Suite

**Six Sigma** is a standalone, offline-first statistical quality, Six Sigma, and industrial analytics desktop application built with **FastAPI**, **NumPy/SciPy/Statsmodels**, **React/TypeScript**, **Apache ECharts**, and **PyWebView**.

---

## Core Capabilities

### 1. Statistical Analysis Suite (40+ Validated Modules)
- **Basic Statistics & Hypothesis Tests:** Descriptive Statistics, Graphical Summary, 1-Sample / Paired / 2-Sample t-Tests, 1-Proportion / 2-Proportion Tests, Poisson Rate, Anderson-Darling Normality, Grubbs' Outlier Test, Chi-Square Cross-Tabulation, Mood's Median, Mann-Whitney, Kruskal-Wallis, Friedman.
- **Process Capability & SPC:** Normal Capability ($C_p, C_{pk}, P_p, P_{pk}, \text{PPM}$), Box-Cox & Johnson Transformations, Non-Normal (Weibull / Lognormal / Gamma / Exponential) Capability, I-MR, Xbar-R, Xbar-S, P, NP, C, U, EWMA, CUSUM, and Hotelling's $T^2$.
- **Measurement Systems Analysis (MSA):** AIAG Crossed & Nested Gage R&R (%Study Var, %Tolerance, %Contribution, ndc + 6-panel diagnostics), Gage Linearity & Bias, Attribute Agreement Analysis.
- **Regression, ANOVA & Multivariate:** Simple/Multiple OLS, Polynomial, Stepwise, Binary / Ordinal / Nominal Logistic Regression, Orthogonal (Deming) Regression, Partial Least Squares (PLS), General Linear Model (Type III SS), Gage-balanced Main Effects & Interactions, PCA, Factor Analysis, K-Means & Hierarchical Clustering.
- **Design of Experiments (DOE) & Reliability:** $2^k$ Factorial Designs, Response Surface Methodology (CCD/Box-Behnken + Contour/Surface Optimization), Mixture Designs, Weibull/Lognormal MLE with Right Censoring, Kaplan-Meier Survival, ACF/PACF, ADF Stationarity, ARIMA, Power & Sample Size.

### 2. Interactive Graph Suite (26 Chart Types + Multi-Y & Facets)
- **Scatter & Multivariate:** Scatterplot (Simple / Groups / OLS-Quad-Cubic-LOESS Fit), Binned Scatterplot, $N \times N$ Matrix Plot, Correlogram, Bubble Plot, Marginal Plot.
- **Distributions:** Histogram (Frequency / Percent / Density + Distribution Fits + Spec Lines), Dotplot (1–4 group hierarchy), Stem-and-Leaf, Probability Plot (AD test + 95% CI), Empirical CDF, Probability Distribution Plot.
- **Group Comparison:** Boxplot, Interval Plot (95% CI), Individual Value Plot (Beeswarm + 1–4 nested groups + Mean/Median bars + Connect line), Summary Line Plot, Parallel Coordinates.
- **Categorical, Time Series & 3D:** Bar Chart (Counts/Values/Clustered/Stacked/100%), **Single & Multi-Pareto (BY Variable)** with Minitab-style bottom summary matrix & configurable "Other" % combining, Heatmap, Pie Chart, Time Series Plot, Area Graph, Contour Plot, interactive 3D Scatter & 3D Surface.

### 3. Data Import, Project Workspace & Executive Reporting
- **File Import:** CSV, TSV, Excel (`.xlsx`/`.xls` multi-sheet preview & column type auto-detection), JSON, and Minitab XML worksheets (`.mtp`/`.mpx`, plus batch COM converter in [scripts/convert_minitab_to_mtp.ps1](scripts/convert_minitab_to_mtp.ps1) for binary `.mtw`/`.mpj`).
- **Sample Dataset Library:** 5 built-in industry datasets accessible from **Help → Sample Datasets** (Six Sigma Capability, Crossed Gage R&R, Multi-Pareto Defects, $2^3$ DOE Factorial, Censored Reliability).
- **Reporting:** Study Lock / Electronic Sign-off, Report Basket pinning, **Report Studio** export to **PDF**, **DOCX**, **HTML**, and **XLSX** + IATF/QMS Validation Certificate.

---

## Quick Start (Development)

### Backend + API
```powershell
python -m venv .venv
.\.venv\Scripts\activate
pip install -e ".[dev,desktop]"
python -u generate_validation_manifest.py
pytest tests/ test_edge_cases.py test_reference_cases.py -v
uvicorn backend.main:app --reload
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

### Portable Windows EXE Build
```powershell
.\build_portable.ps1
```
Output binary is generated at `dist/SixSigmaDesktop.exe` (or pass `-OneDir` for folder distribution).

### Hosted Web App (Hugging Face Gradio / Render / Docker — No Local Python or `.exe` Needed)
If target PCs block unsigned `.exe` files via SmartScreen/AppLocker **and** do not have Python installed, deploy Six Sigma once as a web app and open its HTTPS URL in Microsoft Edge or Chrome:
- **Hugging Face Spaces (`Gradio → Blank`, Free 16 GB RAM):** Download and unzip `SixSigma-HF-GradioSpace.zip` from the latest GitHub Release and upload its extracted contents (`app.py`, `requirements.txt`, `pyproject.toml`, `backend/`, `stat_engine/`, `web_dist/`, `assets/`) to your Blank Gradio Space (**Files → Add file → Upload files**). `app.py` serves FastAPI + `web_dist/` on `0.0.0.0:7860`.
- **Docker:** `Dockerfile` builds `frontend/` with Node 20 and runs `uvicorn backend.api:app --host 0.0.0.0 --port ${PORT:-8000}` on Python 3.12-slim.
- **Render Blueprint:** Connect the repository in Render using `render.yaml` (`name: sixsigma`, free tier web service, `healthCheckPath: /api/health`).
- **Locked-Down Windows PCs With Store Access:** Install Microsoft-signed Python (`winget install Python.Python.3.12`), extract `SixSigma-NoEXE-SourceBundle.zip` from the latest GitHub Release, and run `launch_edge_app.py`.

---

## Numerical & QA Validation
Six Sigma continuously validates against:
- **NIST StRD** benchmarks (`31/31` ANOVA & Linear Regression datasets checked by Log Relative Error `LRE`)
- **Hand-calculated reference suite** (`73/73` deterministic Minitab-parity checks across SPC, Capability, MSA, ANOVA, Mixture, GLM, Hotelling $T^2$, and Weibull MLE)
- **End-to-end API, graph geometry, and edge-case tests** in [tests/](tests/), [test_reference_cases.py](test_reference_cases.py), and [test_edge_cases.py](test_edge_cases.py).
