"""Deterministic Reliability & Survival Analysis engines via statsmodels and scipy.optimize MLE."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing


def _parse_survival_data(
    times: Sequence[Any],
    censor: Sequence[Any] | None,
    predictors: Sequence[Sequence[Any]] = (),
    predictor_names: Sequence[str] = (),
) -> tuple[np.ndarray, np.ndarray, np.ndarray | None, int]:
    n_raw = len(times)
    if censor is not None and len(censor) != n_raw:
        raise ValidationError("Time and Censor columns must have equal length.")
    if any(len(col) != n_raw for col in predictors):
        raise ValidationError("All predictor columns must match Time column length.")

    t_list: list[float] = []
    e_list: list[int] = []
    x_rows: list[list[float]] = []
    n_missing = 0

    for i in range(n_raw):
        rt = times[i]
        rc = 1 if censor is None else censor[i]
        rxs = [col[i] for col in predictors]
        if is_missing(rt) or (censor is not None and is_missing(rc)) or any(is_missing(v) for v in rxs):
            n_missing += 1
            continue
        try:
            ft = float(rt)
            fe = int(float(rc))
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {i + 1} contains non-numeric time or censor value.") from exc
        if not math.isfinite(ft) or ft <= 0.0:
            raise ValidationError(f"Row {i + 1}: failure/censor time must be strictly > 0.")
        if fe not in (0, 1):
            raise ValidationError(f"Row {i + 1}: censor indicator must be 1 (failed) or 0 (right-censored).")

        row_x: list[float] = []
        for idx_p, v in enumerate(rxs):
            pname = predictor_names[idx_p] if idx_p < len(predictor_names) else f"X{idx_p + 1}"
            try:
                fx = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"Predictor '{pname}' row {i + 1} is non-numeric.") from exc
            if not math.isfinite(fx):
                raise ValidationError(f"Predictor '{pname}' row {i + 1} is not finite.")
            row_x.append(fx)

        t_list.append(ft)
        e_list.append(fe)
        if predictors:
            x_rows.append(row_x)

    t_arr = np.asarray(t_list, dtype=np.float64)
    e_arr = np.asarray(e_list, dtype=np.int64)
    x_mat = np.asarray(x_rows, dtype=np.float64) if predictors else None
    if x_mat is not None:
        for j in range(x_mat.shape[1]):
            if float(np.ptp(x_mat[:, j])) == 0.0:
                pname = predictor_names[j] if j < len(predictor_names) else f"X{j + 1}"
                raise ValidationError(f"Predictor '{pname}' has zero variance.")

    return t_arr, e_arr, x_mat, n_missing


# ---------------------------------------------------------------------------
# 1. COX PROPORTIONAL HAZARDS REGRESSION
# ---------------------------------------------------------------------------


def cox_ph_regression(
    times: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    censor: Sequence[Any] | None = None,
    time_name: str = "Time",
    predictor_names: Sequence[str] | None = None,
    ties: Literal["breslow", "efron"] = "breslow",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Cox Proportional Hazards Regression via statsmodels PHReg."""
    k = len(predictors)
    if k < 1:
        raise ValidationError("Select at least 1 predictor variable for Cox Regression.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    t_arr, e_arr, x_mat, n_missing = _parse_survival_data(times, censor, predictors, predictor_names)
    assert x_mat is not None
    n_total = int(t_arr.size)
    n_events = int(np.sum(e_arr == 1))
    if n_events < k + 2:
        raise ValidationError(f"Cox Regression requires at least {k + 2} observed events; found {n_events}.")

    from statsmodels.duration.hazard_regression import PHReg

    try:
        model = PHReg(t_arr, x_mat, status=e_arr, ties=ties)
        fit = model.fit(maxiter=200)
    except Exception as exc:
        raise ValidationError(f"Cox PH Regression failed to converge: {exc}") from exc

    params = np.asarray(fit.params, dtype=np.float64)
    bse = np.asarray(fit.bse, dtype=np.float64)
    zvals = np.asarray(fit.tvalues, dtype=np.float64)
    pvals = np.asarray(fit.pvalues, dtype=np.float64)
    mle_ret = getattr(fit, "mle_retvals", None)
    if (
        (isinstance(mle_ret, dict) and not bool(mle_ret.get("converged", True)))
        or not np.all(np.isfinite(params))
        or not np.all(np.isfinite(bse))
        or np.any(bse > 1e3)
    ):
        raise ValidationError(
            "Cox PH model failed to converge (check monotone likelihood / complete separation)."
        )

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    coef_rows = []
    for j, pname in enumerate(predictor_names):
        b = float(params[j])
        se = float(bse[j])
        hr = math.exp(b) if abs(b) < 700 else None
        ci_l = math.exp(b - z_crit * se) if abs(b - z_crit * se) < 700 else None
        ci_h = math.exp(b + z_crit * se) if abs(b + z_crit * se) < 700 else None
        coef_rows.append(
            {
                "term": pname,
                "coef": b,
                "se_coef": se,
                "hazard_ratio": hr,
                "hr_ci_low": ci_l,
                "hr_ci_high": ci_h,
                "z_score": float(zvals[j]),
                "p_value": float(pvals[j]),
            }
        )

    # Likelihood ratio test vs beta = 0
    ll_full = float(fit.llf)
    ll_null = float(model.loglike(np.zeros(k)))
    lr_chi2 = max(0.0, 2.0 * (ll_full - ll_null))
    lr_p = float(stats.chi2.sf(lr_chi2, k))

    # Harrell's C-index on risk score = X @ beta
    risk = x_mat @ params
    concordant = 0.0
    permissible = 0.0
    for i in range(n_total):
        for j in range(i + 1, n_total):
            if e_arr[i] == 0 and e_arr[j] == 0:
                continue
            if t_arr[i] == t_arr[j] and e_arr[i] == 1 and e_arr[j] == 1:
                continue
            # Identify shorter time event
            if (t_arr[i] < t_arr[j] and e_arr[i] == 1) or (t_arr[j] < t_arr[i] and e_arr[j] == 1):
                permissible += 1.0
                if t_arr[i] < t_arr[j]:
                    concordant += 1.0 if risk[i] > risk[j] else (0.5 if risk[i] == risk[j] else 0.0)
                else:
                    concordant += 1.0 if risk[j] > risk[i] else (0.5 if risk[i] == risk[j] else 0.0)
    c_index = concordant / permissible if permissible > 0 else 0.5

    return {
        "model": f"Cox Proportional Hazards Regression ({ties.title()} ties)",
        "time_name": time_name,
        "n_total": n_total,
        "n_events": n_events,
        "n_censored": n_total - n_events,
        "n_missing": n_missing,
        "log_likelihood": ll_full,
        "lr_chi2": lr_chi2,
        "lr_df": k,
        "lr_p_value": lr_p,
        "c_index": c_index,
        "confidence": confidence,
        "coefficients": coef_rows,
    }


# ---------------------------------------------------------------------------
# 2. PROBIT ANALYSIS (statsmodels Probit + Fieller Fiducial CIs)
# ---------------------------------------------------------------------------


def probit_analysis(
    stress: Sequence[Any],
    events: Sequence[Any],
    trials: Sequence[Any] | None = None,
    stress_name: str = "Stress",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Probit Analysis via statsmodels.discrete.discrete_model.Probit with Fieller Fiducial CIs."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    n_raw = len(stress)
    if len(events) != n_raw or (trials is not None and len(trials) != n_raw):
        raise ValidationError("Stress, Events, and optional Trials columns must have equal length.")

    s_vals: list[float] = []
    e_vals: list[int] = []
    n_vals: list[int] = []
    n_missing = 0

    for i in range(n_raw):
        rs, re = stress[i], events[i]
        rt = 1 if trials is None else trials[i]
        if is_missing(rs) or is_missing(re) or (trials is not None and is_missing(rt)):
            n_missing += 1
            continue
        try:
            fs = float(rs)
            fe = int(round(float(re)))
            ft = int(round(float(rt)))
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {i + 1} contains non-numeric stress/event/trial value.") from exc
        if not math.isfinite(fs):
            raise ValidationError(f"Row {i + 1}: stress is not finite.")
        if ft < 1 or fe < 0 or fe > ft:
            raise ValidationError(f"Row {i + 1}: require 0 <= events <= trials and trials >= 1 (got {fe}/{ft}).")
        s_vals.append(fs)
        e_vals.append(fe)
        n_vals.append(ft)

    if len(s_vals) < 3 or len(set(s_vals)) < 2:
        raise ValidationError("Probit Analysis requires at least 3 valid rows and >= 2 distinct stress levels.")
    if sum(e_vals) == 0 or sum(e_vals) == sum(n_vals):
        raise ValidationError("Probit requires both events and non-events across observations.")

    # Expand binomial trials into Bernoulli observations for exact statsmodels Probit MLE
    x_exp = np.repeat(np.asarray(s_vals, dtype=np.float64), n_vals)
    y_exp = np.concatenate(
        [
            np.concatenate([np.ones(e), np.zeros(t - e)])
            for e, t in zip(e_vals, n_vals)
        ]
    )
    if float(np.ptp(x_exp)) == 0.0:
        raise ValidationError("Stress predictor has zero variance.")

    import statsmodels.api as sm
    from statsmodels.discrete.discrete_model import Probit

    X_des = sm.add_constant(x_exp, has_constant="add")
    try:
        fit = Probit(y_exp, X_des).fit(disp=False, maxiter=200)
    except Exception as exc:
        raise ValidationError(f"Probit MLE failed to converge: {exc}") from exc

    b0 = float(fit.params[0])
    b1 = float(fit.params[1])
    se0 = float(fit.bse[0])
    se1 = float(fit.bse[1])
    if not all(math.isfinite(v) for v in (b0, b1, se0, se1)) or abs(b1) < 1e-12:
        raise ValidationError("Probit slope is zero or non-finite; tolerance distribution undefined.")

    cov = np.asarray(fit.cov_params(), dtype=np.float64)
    v00, v01, v11 = float(cov[0, 0]), float(cov[0, 1]), float(cov[1, 1])
    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))

    # Fieller's Fiducial Confidence Interval for x_p where b0 + b1 * x_p = z_p
    def _fieller_ci(z_p: float) -> tuple[float, float | None, float | None]:
        xp = (z_p - b0) / b1
        a = b0 - z_p
        b = b1
        A = (b ** 2) - (z_crit ** 2) * v11
        B = 2.0 * (a * b - (z_crit ** 2) * v01)
        C = (a ** 2) - (z_crit ** 2) * v00
        disc = B * B - 4.0 * A * C
        if A <= 0.0 or disc < 0.0:
            return float(xp), None, None
        root = math.sqrt(disc)
        r1 = (-B - root) / (2.0 * A)
        r2 = (-B + root) / (2.0 * A)
        return float(xp), float(min(r1, r2)), float(max(r1, r2))

    percentiles = []
    for pct in (1, 5, 10, 25, 50, 75, 90, 95, 99):
        zp = float(stats.norm.ppf(pct / 100.0))
        xp, ci_l, ci_h = _fieller_ci(zp)
        percentiles.append({"percent": pct, "stress_estimate": xp, "fiducial_ci_low": ci_l, "fiducial_ci_high": ci_h})

    # Pearson Chi-Square GoF across grouped stress levels
    grp_obs: dict[float, list[int]] = {}
    for sv, ev, tv in zip(s_vals, e_vals, n_vals):
        cur = grp_obs.setdefault(sv, [0, 0])
        cur[0] += ev
        cur[1] += tv

    pearson_chi2 = 0.0
    curve_pts = []
    for sv in sorted(grp_obs):
        ev, tv = grp_obs[sv]
        p_hat = float(stats.norm.cdf(b0 + b1 * sv))
        p_hat = min(max(p_hat, 1e-9), 1.0 - 1e-9)
        exp_e = tv * p_hat
        pearson_chi2 += ((ev - exp_e) ** 2) / (tv * p_hat * (1.0 - p_hat))
        curve_pts.append({"stress": sv, "observed_pct": 100.0 * ev / tv, "fitted_pct": 100.0 * p_hat, "events": ev, "trials": tv})

    df_gof = max(1, len(grp_obs) - 2)
    p_gof = float(stats.chi2.sf(pearson_chi2, df_gof)) if len(grp_obs) >= 3 else None

    return {
        "model": "Probit Analysis (Normal Distribution)",
        "stress_name": stress_name,
        "n_total_trials": int(sum(n_vals)),
        "n_events": int(sum(e_vals)),
        "n_missing": n_missing,
        "confidence": confidence,
        "log_likelihood": float(fit.llf),
        "mean_tolerance": float(-b0 / b1),
        "stdev_tolerance": float(abs(1.0 / b1)),
        "pearson_chi2": float(pearson_chi2),
        "gof_df": df_gof if len(grp_obs) >= 3 else None,
        "gof_p_value": p_gof,
        "coefficients": [
            {"term": "Constant", "coef": b0, "se_coef": se0, "z_value": float(fit.tvalues[0]), "p_value": float(fit.pvalues[0])},
            {"term": stress_name, "coef": b1, "se_coef": se1, "z_value": float(fit.tvalues[1]), "p_value": float(fit.pvalues[1])},
        ],
        "percentiles": percentiles,
        "dose_response": curve_pts,
    }


# ---------------------------------------------------------------------------
# 3. REGRESSION WITH LIFE DATA & ACCELERATED LIFE TESTING (ALT)
# ---------------------------------------------------------------------------


def _parametric_life_mle(
    t_arr: np.ndarray,
    e_arr: np.ndarray,
    x_mat: np.ndarray | None,
    distribution: Literal["weibull", "lognormal", "exponential"],
    predictor_names: Sequence[str],
    confidence: float,
) -> dict[str, Any]:
    """Exact right-censored parametric AFT MLE via scipy.optimize."""
    from scipy import optimize, special

    n = int(t_arr.size)
    y_log = np.log(t_arr)
    fail = e_arr == 1
    k = x_mat.shape[1] if x_mat is not None else 0
    X_des = np.column_stack([np.ones(n), x_mat]) if x_mat is not None else np.ones((n, 1))

    # OLS initial beta on log(T)
    beta0, *_ = np.linalg.lstsq(X_des, y_log, rcond=None)
    resid0 = y_log - (X_des @ beta0)
    sd0 = max(float(np.std(resid0, ddof=1)), 0.1)

    fixed_sigma = distribution == "exponential"
    theta0 = beta0 if fixed_sigma else np.append(beta0, math.log(sd0))

    def _neg_ll(theta: np.ndarray) -> float:
        beta = theta[: k + 1]
        sigma = 1.0 if fixed_sigma else math.exp(np.clip(float(theta[k + 1]), -8.0, 8.0))
        mu = X_des @ beta
        z = np.clip((y_log - mu) / sigma, -35.0, 35.0)

        if distribution in ("weibull", "exponential"):
            # SEV log f(t) = -log(sigma) - log(t) + z - exp(z) -> in log T scale: -log(sigma) + z - exp(z)
            # Note: constant -sum(log(t)) on failures cancels for optimization, keep exact log-likelihood in T!
            ll_fail = np.sum(-math.log(sigma) - y_log[fail] + z[fail] - np.exp(z[fail]))
            ll_cens = np.sum(-np.exp(z[~fail]))
        elif distribution == "lognormal":
            # Normal on log(T): log f(t) = -log(sigma) - y_log + log phi(z); log S(t) = log_ndtr(-z)
            ll_fail = np.sum(-math.log(sigma) - y_log[fail] - 0.5 * math.log(2.0 * math.pi) - 0.5 * (z[fail] ** 2))
            ll_cens = float(np.sum(special.log_ndtr(-z[~fail])))
        else:
            raise ValidationError(f"Unsupported life distribution '{distribution}'.")
        return float(-(ll_fail + ll_cens))

    res = optimize.minimize(_neg_ll, theta0, method="BFGS")
    theta_hat = np.asarray(res.x, dtype=np.float64)
    if not np.all(np.isfinite(theta_hat)):
        raise ValidationError("Parametric Life MLE failed to converge cleanly.")
    if not fixed_sigma and abs(float(theta_hat[k + 1])) >= 7.8:
        raise ValidationError(
            "Parametric Life MLE scale parameter degenerated (check identical failure times or predictor separation)."
        )

    # Numerical Hessian for accurate standard errors
    eps = 1e-5
    dim = theta_hat.size
    hess = np.zeros((dim, dim), dtype=np.float64)
    for i in range(dim):
        for j in range(i, dim):
            ei = np.zeros(dim); ei[i] = eps
            ej = np.zeros(dim); ej[j] = eps
            fpp = _neg_ll(theta_hat + ei + ej)
            fpm = _neg_ll(theta_hat + ei - ej)
            fmp = _neg_ll(theta_hat - ei + ej)
            fmm = _neg_ll(theta_hat - ei - ej)
            hess[i, j] = hess[j, i] = (fpp - fpm - fmp + fmm) / (4.0 * eps * eps)

    try:
        cov = np.linalg.inv(hess)
        diag_cov = np.diag(cov)
        if not np.all(np.isfinite(diag_cov)) or np.any(diag_cov <= 0.0):
            raise np.linalg.LinAlgError("Non-positive-definite observed information matrix.")
        ses = np.sqrt(diag_cov)
    except np.linalg.LinAlgError:
        cov = np.asarray(res.hess_inv, dtype=np.float64)
        diag_cov = np.diag(cov)
        if not np.all(np.isfinite(diag_cov)):
            raise ValidationError("Observed information matrix is singular or non-finite.")
        ses = np.sqrt(np.maximum(diag_cov, 1e-12))

    beta_hat = theta_hat[: k + 1]
    sigma_hat = 1.0 if fixed_sigma else math.exp(float(theta_hat[k + 1]))
    se_log_sig = 0.0 if fixed_sigma else float(ses[k + 1])
    if not math.isfinite(sigma_hat) or sigma_hat <= 1e-6:
        raise ValidationError("Estimated scale parameter sigma degenerated to zero.")
    shape_hat = 1.0 / sigma_hat if distribution == "weibull" else None

    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    terms = ["Intercept", *predictor_names]
    coef_rows = []
    for idx, tname in enumerate(terms):
        b = float(beta_hat[idx])
        se = float(ses[idx])
        z_v = b / se if se > 0 else 0.0
        p_v = float(2.0 * stats.norm.sf(abs(z_v)))
        coef_rows.append(
            {
                "term": tname,
                "coef": b,
                "se_coef": se,
                "z_value": z_v,
                "p_value": p_v,
                "ci_low": b - z_crit * se,
                "ci_high": b + z_crit * se,
            }
        )

    return {
        "distribution": distribution,
        "log_likelihood": float(-res.fun),
        "beta": beta_hat,
        "sigma": sigma_hat,
        "se_sigma": sigma_hat * se_log_sig,
        "shape": shape_hat,
        "coefficients": coef_rows,
        "cov": cov,
    }


def regression_life_data(
    times: Sequence[Any],
    predictors: Sequence[Sequence[Any]],
    censor: Sequence[Any] | None = None,
    time_name: str = "Failure Time",
    predictor_names: Sequence[str] | None = None,
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Stat > Reliability/Survival > Regression with Life Data (Right-Censored MLE)."""
    k = len(predictors)
    if k < 1:
        raise ValidationError("Select at least 1 predictor variable.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    if predictor_names is None or len(predictor_names) != k:
        predictor_names = [f"X{i + 1}" for i in range(k)]

    t_arr, e_arr, x_mat, n_missing = _parse_survival_data(times, censor, predictors, predictor_names)
    assert x_mat is not None
    n_fail = int(np.sum(e_arr == 1))
    if n_fail < k + 2:
        raise ValidationError(f"Regression with Life Data requires at least {k + 2} observed failures; found {n_fail}.")

    mle = _parametric_life_mle(t_arr, e_arr, x_mat, distribution, predictor_names, confidence)
    return {
        "model": f"Regression with Life Data ({distribution.title()})",
        "time_name": time_name,
        "distribution": distribution,
        "n_total": int(t_arr.size),
        "n_failed": n_fail,
        "n_censored": int(t_arr.size - n_fail),
        "n_missing": n_missing,
        "log_likelihood": mle["log_likelihood"],
        "scale_sigma": mle["sigma"],
        "weibull_shape": mle["shape"],
        "coefficients": mle["coefficients"],
    }


def accelerated_life_testing(
    times: Sequence[Any],
    stress: Sequence[Any],
    use_stress: float,
    censor: Sequence[Any] | None = None,
    time_name: str = "Failure Time",
    stress_name: str = "Stress",
    relationship: Literal["arrhenius", "power", "linear"] = "arrhenius",
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Accelerated Life Testing (Arrhenius, Inverse Power, Linear) extrapolating to Use Stress."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")
    t_arr, e_arr, s_mat, n_missing = _parse_survival_data(times, censor, [stress], [stress_name])
    assert s_mat is not None
    s_raw = s_mat[:, 0]
    n_fail = int(np.sum(e_arr == 1))
    if n_fail < 3:
        raise ValidationError(f"Accelerated Life Testing requires at least 3 observed failures; found {n_fail}.")

    if relationship == "arrhenius":
        # Stress in Celsius -> convert to Kelvin (Boltzmann constant k_B = 8.617333262e-5 eV/K -> 11604.518 / T_K)
        if np.any(s_raw <= -273.15) or use_stress <= -273.15:
            raise ValidationError("Arrhenius temperatures (°C) must be strictly > -273.15 °C.")
        s_trans = 11604.518 / (s_raw + 273.15)
        use_trans = 11604.518 / (use_stress + 273.15)
        x_label = f"11604.5 / ({stress_name} + 273.15)"
    elif relationship == "power":
        if np.any(s_raw <= 0.0) or use_stress <= 0.0:
            raise ValidationError("Inverse Power relationship requires all stress values and use stress > 0.")
        s_trans = np.log(s_raw)
        use_trans = math.log(use_stress)
        x_label = f"ln({stress_name})"
    else:
        s_trans = s_raw
        use_trans = float(use_stress)
        x_label = stress_name

    mle = _parametric_life_mle(t_arr, e_arr, s_trans[:, None], distribution, [x_label], confidence)
    mu_use = float(mle["beta"][0] + mle["beta"][1] * use_trans)
    sigma_hat = float(mle["sigma"])

    # Extrapolate life percentiles at Design/Use Stress
    percentiles = []
    for pct in (1, 5, 10, 50, 90):
        p = pct / 100.0
        if distribution in ("weibull", "exponential"):
            z_p = math.log(-math.log(1.0 - p))
        else:
            z_p = float(stats.norm.ppf(p))
        t_p = math.exp(min(mu_use + sigma_hat * z_p, 700.0))
        percentiles.append({"percent": pct, "life_at_use_stress": t_p})

    return {
        "model": f"Accelerated Life Testing ({relationship.title()} / {distribution.title()})",
        "time_name": time_name,
        "stress_name": stress_name,
        "use_stress": use_stress,
        "relationship": relationship,
        "distribution": distribution,
        "n_total": int(t_arr.size),
        "n_failed": n_fail,
        "n_censored": int(t_arr.size - n_fail),
        "n_missing": n_missing,
        "log_likelihood": mle["log_likelihood"],
        "scale_sigma": sigma_hat,
        "weibull_shape": mle["shape"],
        "coefficients": mle["coefficients"],
        "use_stress_percentiles": percentiles,
    }


# ---------------------------------------------------------------------------
# 4. WARRANTY ANALYSIS (PRE-PROCESS & POST-PROCESS PREDICTION)
# ---------------------------------------------------------------------------


def warranty_analysis(
    times: Sequence[Any],
    units_at_risk: int,
    warranty_periods: int,
    censor: Sequence[Any] | None = None,
    distribution: Literal["weibull", "lognormal", "exponential"] = "weibull",
    cost_per_failure: float | None = None,
    time_name: str = "Age / Cycles",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Warranty Analysis: Pre-Process fit + Post-Process failure & cost forecast table."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.50, 1.0).")
    if units_at_risk < 1:
        raise ValidationError("Units at risk must be >= 1.")
    if not (1 <= warranty_periods <= 120):
        raise ValidationError("Warranty forecast horizon must be between 1 and 120 periods.")
    if cost_per_failure is not None and cost_per_failure < 0.0:
        raise ValidationError("Cost per failure cannot be negative.")

    t_arr, e_arr, _, n_missing = _parse_survival_data(times, censor)
    n_fail = int(np.sum(e_arr == 1))
    if t_arr.size < 3 or n_fail < 2:
        raise ValidationError("Warranty Analysis requires at least 3 total units and 2 observed failures.")

    mle = _parametric_life_mle(t_arr, e_arr, None, distribution, [], confidence)
    mu = float(mle["beta"][0])
    sigma = float(mle["sigma"])
    z_crit = float(stats.norm.ppf(0.5 + confidence / 2.0))

    def _cdf(t: float) -> float:
        z = (math.log(t) - mu) / sigma
        if distribution in ("weibull", "exponential"):
            return float(1.0 - math.exp(-math.exp(np.clip(z, -40.0, 40.0))))
        return float(stats.norm.cdf(z))

    pred_rows = []
    prev_cum = 0.0
    for per in range(1, warranty_periods + 1):
        cdf_val = _cdf(float(per))
        exp_cum = units_at_risk * cdf_val
        exp_inc = max(0.0, exp_cum - prev_cum)
        # Approximate Poisson/Binomial prediction interval sqrt(N * p * (1-p))
        sd_cum = math.sqrt(max(0.0, units_at_risk * cdf_val * (1.0 - cdf_val)))
        pred_rows.append(
            {
                "period": per,
                "cum_fail_pct": cdf_val * 100.0,
                "expected_incremental_failures": exp_inc,
                "expected_cumulative_failures": exp_cum,
                "ci_low": max(0.0, exp_cum - z_crit * sd_cum),
                "ci_high": min(float(units_at_risk), exp_cum + z_crit * sd_cum),
                "expected_cumulative_cost": (exp_cum * cost_per_failure) if cost_per_failure is not None else None,
            }
        )
        prev_cum = exp_cum

    b10 = math.exp(mu + sigma * (math.log(-math.log(0.9)) if distribution != "lognormal" else float(stats.norm.ppf(0.1))))
    b50 = math.exp(mu + sigma * (math.log(-math.log(0.5)) if distribution != "lognormal" else 0.0))

    return {
        "model": f"Warranty Analysis ({distribution.title()})",
        "time_name": time_name,
        "distribution": distribution,
        "confidence": confidence,
        "n_total_input": int(t_arr.size),
        "n_failed_input": n_fail,
        "n_censored_input": int(t_arr.size - n_fail),
        "n_missing": n_missing,
        "units_at_risk": units_at_risk,
        "warranty_periods": warranty_periods,
        "cost_per_failure": cost_per_failure,
        "log_likelihood": mle["log_likelihood"],
        "location_mu": mu,
        "scale_sigma": sigma,
        "weibull_shape": mle["shape"],
        "weibull_scale_eta": math.exp(mu) if distribution in ("weibull", "exponential") else None,
        "b10_life": b10,
        "median_life": b50,
        "predictions": pred_rows,
    }
