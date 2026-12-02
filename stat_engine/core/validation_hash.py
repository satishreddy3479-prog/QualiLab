"""Deterministic SHA-256 fingerprinting and runtime integrity verification for SixSigma runtime modules."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

HASH_SCOPE_DIRS: tuple[str, ...] = ("stat_engine", "backend")
HASH_SCOPE_DESCRIPTION: str = (
    "All runtime Python modules under stat_engine/**/*.py (core, descriptive, hypothesis, "
    "capability, spc, doe, regression, advanced_models, data_calc incl. rng_state) and "
    "backend/*.py (api.py, graph_suite.py, importer.py, export.py)."
)

METHOD_SPECS: dict[str, str] = {
    "descriptive": "Sample Variance ddof=1; Quartiles: Weibull (n+1)p; Skewness & Excess Kurtosis: unbiased G1/G2",
    "probability-plot": "Benard Median Ranks; 95% Beta Order-Statistic Bands; Anderson-Darling (Stephens 1986), Shapiro-Wilk, Ryan-Joiner (1976), D'Agostino K2, Lilliefors, Hartigan Dip & Detrended Worm Coordinates",
    "graphical-summary": "Unbiased Sample StDev (ddof=1); Anderson-Darling Normality (Stephens 1974); CI for Mean/StDev/Median",
    "one-sample-t": "Exact Student's t Quantiles & CDF; ddof=1 StDev; Two-Sided & One-Sided t-Intervals",
    "two-sample-t": "Welch-Satterthwaite Unequal-Variance t (default) & Pooled Equal-Variance t",
    "paired-t": "Paired Difference 1-Sample t on (X1 - X2) with ddof=1",
    "variance-2sample": "Bonett (2006) Distribution-Free Test + Levene (Median) + Exact F Variance Ratio",
    "one-way-anova": "Balanced/Unbalanced OLS SS; Welch ANOVA; Tukey-Kramer / Fisher LSD / Dunnett / Games-Howell / Hsu",
    "glm": "Type III Adjusted SS (Sum-Zero Contrasts); Exact Leverage h_ii & PRESS / R-sq(pred)",
    "nested-anova": "Type III Nested SS with Expected Mean Squares & max(0, VarComp) Clamping",
    "manova": "Wilks' Lambda, Pillai's Trace, Lawley-Hotelling Trace & Roy's Largest Root via QR/Eigen",
    "regression": "Column-Scaled QR Decomposition; Exact PRESS = Sum(e_i/(1-h_ii))^2; VIF; Profile Box-Cox",
    "fitted-line": "Column-Scaled QR Polynomial Fit (Deg 1-3); Exact t Confidence & Prediction Bands",
    "binary-logistic": "IRLS Maximum Likelihood; Exact Mann-Whitney ROC AUC; Complete-Separation Guard",
    "ordinal-logistic": "Cumulative Link MLE (Logit/Probit/CLogLog); Somers' D Concordance; Separation Guard",
    "nominal-logistic": "Multinomial Logit MLE; Reference-Level Odds Ratios & LRT; Separation Guard",
    "orthogonal-regression": "Deming / Total Least Squares via scipy.odr with Error Variance Ratio Delta = Var(Y)/Var(X)",
    "pls-regression": "NIPALS Partial Least Squares with LOO / 10-Fold Cross-Validated PRESS Component Selection",
    "imr-chart": "Within-StDev: MR-bar / d2 (d2 = 1.128) or Med-MR/d4 or MSSD; 8 Western Electric / Nelson Rules",
    "xbar-r-chart": "Subgroup Within-StDev: R-bar / d2(n); Exact Gamma c4 & Tippett-Integral d2/d3 (ASTM E2587)",
    "xbar-s-chart": "Subgroup Within-StDev: S-bar / c4(n) or Pooled S / c4(df+1); Exact B3/B4/A3 Limits",
    "capability-normal": "Within StDev: Pooled S / c4(df+1) for subgroups (Rbar/Sbar optional), MR-bar/d2 for individuals; Overall StDev (ddof=1); Cp, Cpk, Pp, Ppk, Cpm, Z.bench; Bissell/Chi2 CIs; Box-Cox & Johnson",
    "capability-nonnormal": "MLE Parametric Fit (Weibull/Lognormal/Gamma/Logistic); ISO 22514 0.135%/50%/99.865% percentile Cpk/Ppk",
    "capability-sixpack": "Integrated Xbar/I-MR, R/S, Last 25 Subgroups, Histogram + Normal Curves, AD Probability & Capability Plot",
    "gage-rr": "AIAG MSA 4th Ed. Crossed ANOVA; Interaction Pruning (alpha=0.05); max(0, VarComp); %SV = 6*sigma",
    "gage-rr-nested": "AIAG Nested Destructive Gage R&R ANOVA: Part(Operator) + Repeatability with max(0, VarComp)",
    "gage-linearity-bias": "OLS Bias Regression vs Reference Value; Individual-Level Bias t-Tests",
    "rel-weibull": "Right-Censored Weibull MLE (BFGS) + Fisher Information CIs + Kaplan-Meier Survival Step Curve",
    "rel-cox": "Cox Proportional Hazards Partial Likelihood (Breslow / Efron Ties) & Harrell's C-Index",
    "rel-probit": "Binomial Probit MLE with Exact Fieller Fiducial Percentile Confidence Intervals",
    "doe-analyze": "Coded [-1,+1] Factorial/RSM OLS; PRESS R-sq(pred); Lenth's PSE for Saturated Designs; Desirability Optimizer",
    "doe-analyze-mixture": "No-Intercept Scheffe Canonical Polynomial Regression + SLSQP Simplex Optimizer",
    "ts-arima": "State-Space SARIMAX Exact MLE (Enforced Stationarity/Invertibility) + Modified Ljung-Box Q",
    "mv-pca": "Spectral Eigen-Decomposition (Correlation/Covariance) with Deterministic Largest-Magnitude Sign Orientation",
    "mv-factor": "PC / Joreskog ML Factor Extraction with Kaiser-Normalized Varimax/Quartimax Rotation",
    "mv-correspondence": "Contingency Pearson Residual SVD with Deterministic Left-Singular Sign Orientation",
    "calc-col-stats": "Exact Sample Statistics (ddof=1 Variance/StDev) Ignoring Missing Values",
    "calc-prob-dist": "Exact SciPy PDF/PMF, Cumulative CDF P(X<=x), and Inverse CDF Quantiles",
    "calc-resampling": "PCG64 Nonparametric Bootstrap (Percentile CI) & Sign-Flip / Shuffle Permutation Tests",
    "calc-matrices": "IEEE-754 NumPy Linear Algebra (Invert/Determinant Check, Eigen Decomposition, Matrix Arithmetic)",
    "default": "Deterministic IEEE-754 numerical engine (SciPy / statsmodels / NumPy)",
}


_STATUS_CACHE: dict[Path, tuple[tuple[tuple[str, int], ...], int | None, dict[str, Any]]] = {}


def _engine_py_files(base_dir: Path) -> list[Path]:
    """Collect all runtime-critical Python source files across HASH_SCOPE_DIRS."""
    collected: list[Path] = []
    for sub in HASH_SCOPE_DIRS:
        sub_dir = base_dir / sub
        if not sub_dir.is_dir():
            continue
        collected.extend(p for p in sub_dir.rglob("*.py") if "__pycache__" not in p.parts)
    return sorted(collected, key=lambda p: p.relative_to(base_dir).as_posix())


def compute_engine_sha256(base_dir: Path, py_files: list[Path] | None = None) -> tuple[str, int]:
    """Compute a deterministic SHA-256 fingerprint across all Python files in HASH_SCOPE_DIRS."""
    files = py_files if py_files is not None else _engine_py_files(base_dir)
    if not files:
        return "", 0

    hasher = hashlib.sha256()
    for path in files:
        rel = path.relative_to(base_dir).as_posix()
        normalized = path.read_bytes().replace(b"\r\n", b"\n")
        hasher.update(rel.encode("utf-8"))
        hasher.update(b"\n")
        hasher.update(normalized)
        hasher.update(b"\n")
    return hasher.hexdigest(), len(files)


def evaluate_validation_status(base_dir: Path) -> dict[str, Any]:
    """Compare the live runtime engine+backend SHA-256 with backend/validation_manifest.json.

    "verified" means: the manifest exists, every check recorded in it passed when it was built,
    and no file in HASH_SCOPE_DIRS has changed since. The text fields state exactly what was checked.
    """
    resolved_base = base_dir.resolve()
    manifest_path = resolved_base / "backend" / "validation_manifest.json"
    py_files = _engine_py_files(resolved_base)
    mtimes = tuple((p.relative_to(resolved_base).as_posix(), p.stat().st_mtime_ns) for p in py_files)
    manifest_mtime = manifest_path.stat().st_mtime_ns if manifest_path.is_file() else None
    cached = _STATUS_CACHE.get(resolved_base)
    if cached is not None and cached[0] == mtimes and cached[1] == manifest_mtime:
        return cached[2]

    live_hash, live_file_count = compute_engine_sha256(resolved_base, py_files)

    if not manifest_path.is_file():
        return {
            "verified": False,
            "status": "NOT VALIDATED",
            "status_label": "NOT VALIDATED (no validation manifest in this build)",
            "benchmark_summary": "No validation results recorded for this build.",
            "engine_hash": live_hash,
            "runtime_hash": live_hash,
            "short_hash": live_hash[:8] if live_hash else "00000000",
            "build_id": "DEV-UNMANIFESTED",
            "app_version": "0.1.0",
            "build_timestamp": None,
            "tolerance": 1e-3,
            "passed_checks": 0,
            "total_checks": 0,
            "reference_passed": 0,
            "reference_total": 0,
            "nist_passed": 0,
            "nist_total": 0,
            "pytest_passed": 0,
            "engine_file_count": live_file_count,
            "standards": [],
            "method_specs": METHOD_SPECS,
        }

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected_hash = str(manifest.get("engine_sha256") or "")
    ref = manifest.get("reference_cases") or {}
    nist = manifest.get("nist_strd") or {}
    pytest_info = manifest.get("pytest_suite") or {}
    nist_passed, nist_total = int(nist.get("datasets_passed", 0)), int(nist.get("datasets_total", 0))
    all_passed = nist_total > 0 and nist_passed == nist_total and int(ref.get("total", 0)) > 0
    unchanged = bool(expected_hash and live_hash and expected_hash == live_hash)
    verified = unchanged and all_passed
    if verified:
        status, label = "VALIDATED", "VALIDATED BUILD (engine unchanged since validation)"
    elif not unchanged:
        status, label = "MODIFIED", "MODIFIED SINCE VALIDATION (re-run generate_validation_manifest.py)"
    else:
        status, label = "INCOMPLETE", "VALIDATION INCOMPLETE"
    unique_pytest = int(pytest_info.get("unique_tests", pytest_info.get("passed", 0)))
    total_execs = int(manifest.get("total_test_executions", pytest_info.get("total_executions", manifest.get("total_checks", 0))))
    summary = (
        f"NIST StRD {nist_passed}/{nist_total} datasets · "
        f"{int(ref.get('passed', 0))}/{int(ref.get('total', 0))} hand-calculated reference cases · "
        f"{unique_pytest} unique pytest tests ({total_execs} total executions)"
    )

    result = {
        "verified": verified,
        "status": status,
        "status_label": label,
        "benchmark_summary": summary,
        "engine_hash": expected_hash or live_hash,
        "runtime_hash": live_hash,
        "short_hash": (expected_hash or live_hash)[:8],
        "hash_scope": manifest.get("hash_scope") or {
            "directories": list(HASH_SCOPE_DIRS),
            "description": HASH_SCOPE_DESCRIPTION,
            "file_count": live_file_count,
        },
        "build_id": str(manifest.get("build_id") or "SIG-UNKNOWN"),
        "app_version": str(manifest.get("app_version") or "0.1.0"),
        "build_timestamp": manifest.get("build_timestamp"),
        "tolerance": float(manifest.get("tolerance", 1e-3)),
        "passed_checks": int(manifest.get("passed_checks", 0)),
        "total_checks": int(manifest.get("total_checks", 0)),
        "unique_checks_passed": int(manifest.get("unique_checks_passed", manifest.get("passed_checks", 0))),
        "unique_checks_total": int(manifest.get("unique_checks_total", manifest.get("total_checks", 0))),
        "total_test_executions": total_execs,
        "reference_passed": int(ref.get("passed", 0)),
        "reference_total": int(ref.get("total", 0)),
        "nist_passed": nist_passed,
        "nist_total": nist_total,
        "pytest_passed": int(pytest_info.get("passed", 0)),
        "pytest_unique": unique_pytest,
        "engine_file_count": live_file_count or int(manifest.get("engine_file_count", 0)),
        "standards": list(manifest.get("standards") or []),
        "method_specs": manifest.get("method_specs") or METHOD_SPECS,
    }
    _STATUS_CACHE[resolved_base] = (mtimes, manifest_mtime, result)
    return result
