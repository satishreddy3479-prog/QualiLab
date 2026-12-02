"""Deterministic engines for Time Series, Multivariate, Reliability, Taguchi DOE, and Power."""

from __future__ import annotations

import math
from typing import Any, Literal, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError, is_missing, parse_numeric_series


def _require_complete_series(values: Sequence[Any], label: str, min_len: int = 4) -> np.ndarray:
    """Parse a sequential time series and forbid interior missing values that break uniform spacing."""
    arr, n_missing = parse_numeric_series(values, column_label=label, min_valid=min_len)
    if n_missing > 0:
        raise ValidationError(
            f"Time series '{label}' contains {n_missing} missing (*) observation(s); "
            "contiguous non-missing time points are required to preserve equal time intervals."
        )
    return arr


def _ts_accuracy(actual: np.ndarray, fitted: np.ndarray) -> dict[str, float | None]:
    mask = ~np.isnan(fitted)
    if not np.any(mask):
        return {"mape": None, "mad": 0.0, "msd": 0.0}
    err = actual[mask] - fitted[mask]
    mad = float(np.mean(np.abs(err)))
    msd = float(np.mean(err ** 2))
    nz = actual[mask] != 0.0
    mape = float(100.0 * np.mean(np.abs(err[nz] / actual[mask][nz]))) if np.any(nz) else None
    return {"mape": mape, "mad": mad, "msd": msd}


# ---------------------------------------------------------------------------
# 1. TIME SERIES
# ---------------------------------------------------------------------------


def trend_analysis(
    values: Sequence[Any],
    variable_name: str,
    model: Literal["linear", "quadratic", "exponential"] = "linear",
    forecast_horizon: int = 0,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Trend Analysis."""
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")
    min_pts = 4 if model == "quadratic" else 3
    y = _require_complete_series(values, variable_name, min_len=min_pts)
    n = int(y.size)
    t = np.arange(1, n + 1, dtype=np.float64)

    if model == "linear":
        X = np.column_stack([np.ones(n), t])
        beta, *_ = np.linalg.lstsq(X, y, rcond=None)
        fitted = X @ beta
        equation = f"{variable_name} = {beta[0]:.5g} + {beta[1]:.5g} * t"
        t_f = np.arange(n + 1, n + forecast_horizon + 1, dtype=np.float64)
        forecasts = beta[0] + beta[1] * t_f
        coeffs = {"b0": float(beta[0]), "b1": float(beta[1])}
    elif model == "quadratic":
        X = np.column_stack([np.ones(n), t, t ** 2])
        beta, *_ = np.linalg.lstsq(X, y, rcond=None)
        fitted = X @ beta
        equation = f"{variable_name} = {beta[0]:.5g} + {beta[1]:.5g} * t + {beta[2]:.5g} * t^2"
        t_f = np.arange(n + 1, n + forecast_horizon + 1, dtype=np.float64)
        forecasts = beta[0] + beta[1] * t_f + beta[2] * (t_f ** 2)
        coeffs = {"b0": float(beta[0]), "b1": float(beta[1]), "b2": float(beta[2])}
    elif model == "exponential":
        if np.any(y <= 0.0):
            raise ValidationError("Exponential growth trend model requires all observations > 0.")
        log_y = np.log(y)
        X = np.column_stack([np.ones(n), t])
        beta, *_ = np.linalg.lstsq(X, log_y, rcond=None)
        a0 = float(math.exp(beta[0]))
        a1 = float(math.exp(beta[1]))
        fitted = a0 * (a1 ** t)
        equation = f"{variable_name} = {a0:.5g} * ({a1:.5g}^t)"
        t_f = np.arange(n + 1, n + forecast_horizon + 1, dtype=np.float64)
        forecasts = a0 * (a1 ** t_f)
        coeffs = {"b0_exp": a0, "growth_factor": a1}
    else:
        raise ValidationError(f"Unsupported trend model '{model}'.")

    acc = _ts_accuracy(y, fitted)
    return {
        "test": "Trend Analysis",
        "variable": variable_name,
        "model": model,
        "n": n,
        "equation": equation,
        "coefficients": coeffs,
        "accuracy": acc,
        "time": t.tolist(),
        "actual": y.tolist(),
        "fitted": fitted.tolist(),
        "residuals": (y - fitted).tolist(),
        "forecast_time": [int(n + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": [float(v) for v in forecasts],
    }


def moving_average(
    values: Sequence[Any],
    variable_name: str,
    window: int = 3,
    centered: bool = False,
    forecast_horizon: int = 0,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Moving Average."""
    y = _require_complete_series(values, variable_name, min_len=4)
    n = int(y.size)
    if window < 2 or window >= n:
        raise ValidationError(f"Moving average length must be between 2 and {n - 1}.")
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")

    ma = np.full(n, np.nan, dtype=np.float64)
    fitted = np.full(n, np.nan, dtype=np.float64)

    for i in range(window - 1, n):
        ma_val = float(np.mean(y[i - window + 1 : i + 1]))
        if centered:
            pos = i - (window // 2)
            ma[pos] = ma_val
        else:
            ma[i] = ma_val
        # One-step-ahead forecast at i+1 is MA ending at i
        if i + 1 < n:
            fitted[i + 1] = ma_val

    last_ma = float(np.mean(y[-window:]))
    forecasts = [last_ma] * forecast_horizon
    acc = _ts_accuracy(y, fitted)
    return {
        "test": "Moving Average",
        "variable": variable_name,
        "n": n,
        "ma_length": window,
        "centered": centered,
        "accuracy": acc,
        "time": list(range(1, n + 1)),
        "actual": y.tolist(),
        "ma_series": [None if math.isnan(float(v)) else float(v) for v in ma],
        "fitted": [None if math.isnan(float(v)) else float(v) for v in fitted],
        "forecast_time": [int(n + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": forecasts,
    }


def single_exp_smoothing(
    values: Sequence[Any],
    variable_name: str,
    weight: float | None = None,
    forecast_horizon: int = 0,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Single Exponential Smoothing."""
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")
    if weight is not None and not (0.0 < weight < 1.0):
        raise ValidationError("Smoothing constant alpha must be strictly between 0 and 1.")

    from statsmodels.tsa.holtwinters import SimpleExpSmoothing

    y = _require_complete_series(values, variable_name, min_len=4)
    n = int(y.size)
    model = SimpleExpSmoothing(y, initialization_method="estimated")
    fit = (
        model.fit(smoothing_level=float(weight), optimized=False)
        if weight is not None
        else model.fit(optimized=True)
    )
    alpha_used = float(fit.params["smoothing_level"])
    fitted = np.asarray(fit.fittedvalues, dtype=np.float64)
    forecasts = np.asarray(fit.forecast(forecast_horizon), dtype=np.float64) if forecast_horizon > 0 else np.array([])
    acc = _ts_accuracy(y, fitted)

    return {
        "test": "Single Exponential Smoothing",
        "variable": variable_name,
        "n": n,
        "alpha": alpha_used,
        "alpha_source": "Specified" if weight is not None else "Optimal (Min MSD)",
        "accuracy": acc,
        "time": list(range(1, n + 1)),
        "actual": y.tolist(),
        "fitted": fitted.tolist(),
        "residuals": (y - fitted).tolist(),
        "forecast_time": [int(n + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": forecasts.tolist(),
    }


def double_exp_smoothing(
    values: Sequence[Any],
    variable_name: str,
    level_weight: float | None = None,
    trend_weight: float | None = None,
    forecast_horizon: int = 0,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Double Exponential Smoothing (Holt linear trend)."""
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")
    if level_weight is not None and not (0.0 < level_weight < 1.0):
        raise ValidationError("Level weight alpha must be strictly between 0 and 1.")
    if trend_weight is not None and not (0.0 < trend_weight < 1.0):
        raise ValidationError("Trend weight gamma must be strictly between 0 and 1.")

    from statsmodels.tsa.holtwinters import Holt

    y = _require_complete_series(values, variable_name, min_len=5)
    n = int(y.size)
    model = Holt(y, initialization_method="estimated")
    optimized = level_weight is None or trend_weight is None
    fit = model.fit(
        smoothing_level=float(level_weight) if level_weight is not None else None,
        smoothing_trend=float(trend_weight) if trend_weight is not None else None,
        optimized=optimized,
    )
    fitted = np.asarray(fit.fittedvalues, dtype=np.float64)
    forecasts = np.asarray(fit.forecast(forecast_horizon), dtype=np.float64) if forecast_horizon > 0 else np.array([])
    acc = _ts_accuracy(y, fitted)

    return {
        "test": "Double Exponential Smoothing",
        "variable": variable_name,
        "n": n,
        "level_weight": float(fit.params["smoothing_level"]),
        "trend_weight": float(fit.params["smoothing_trend"]),
        "accuracy": acc,
        "time": list(range(1, n + 1)),
        "actual": y.tolist(),
        "fitted": fitted.tolist(),
        "residuals": (y - fitted).tolist(),
        "forecast_time": [int(n + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": forecasts.tolist(),
    }


def acf_pacf(
    values: Sequence[Any],
    variable_name: str,
    max_lag: int | None = None,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Autocorrelation & Partial Autocorrelation."""
    y = _require_complete_series(values, variable_name, min_len=6)
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Time series '{variable_name}' has zero variance; ACF/PACF undefined.")
    n = int(y.size)
    default_lags = min(max(1, n // 4), 24)
    nlags = default_lags if max_lag is None else int(max_lag)
    if nlags < 1 or nlags >= n // 2:
        raise ValidationError(f"Number of lags must be between 1 and {max(1, n // 2 - 1)} for N = {n}.")

    from statsmodels.tsa.stattools import acf as sm_acf
    from statsmodels.tsa.stattools import pacf as sm_pacf

    acf_vals, q_stat, p_vals = sm_acf(y, nlags=nlags, qstat=True, fft=False, result_object=False)
    pacf_vals = sm_pacf(y, nlags=nlags, method="ywm")

    # Bartlett SE for ACF: sqrt((1 + 2 * sum_{j=1}^{k-1} r_j^2) / n)
    bartlett_bounds = []
    cum_sq = 0.0
    for lag in range(1, nlags + 1):
        se_k = math.sqrt((1.0 + 2.0 * cum_sq) / n)
        bartlett_bounds.append(1.96 * se_k)
        cum_sq += float(acf_vals[lag] ** 2)

    pacf_bound = 1.96 / math.sqrt(n)
    rows = []
    for lag in range(1, nlags + 1):
        rows.append(
            {
                "lag": lag,
                "acf": float(acf_vals[lag]),
                "acf_bound": float(bartlett_bounds[lag - 1]),
                "pacf": float(pacf_vals[lag]),
                "pacf_bound": float(pacf_bound),
                "ljung_box_q": float(q_stat[lag - 1]),
                "ljung_box_p": float(p_vals[lag - 1]),
            }
        )

    return {
        "test": "Autocorrelation & Partial Autocorrelation",
        "variable": variable_name,
        "n": n,
        "nlags": nlags,
        "pacf_bound": float(pacf_bound),
        "rows": rows,
    }


def adf_stationarity_test(
    values: Sequence[Any],
    variable_name: str,
    regression: Literal["c", "ct", "n"] = "c",
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Augmented Dickey-Fuller Test."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    y = _require_complete_series(values, variable_name, min_len=8)
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Time series '{variable_name}' has zero variance; ADF test undefined.")

    from statsmodels.tsa.stattools import adfuller

    stat_val, p_val, used_lag, nobs, crit_vals, _ = adfuller(
        y, regression=regression, autolag="AIC", result_object=False
    )
    stationary = float(p_val) < alpha
    return {
        "test": "Augmented Dickey-Fuller Test",
        "variable": variable_name,
        "regression": {"c": "Constant", "ct": "Constant + Trend", "n": "No Constant"}[regression],
        "n": int(y.size),
        "nobs_used": int(nobs),
        "lags_used": int(used_lag),
        "adf_statistic": float(stat_val),
        "p_value": float(p_val),
        "alpha": alpha,
        "critical_values": {k: float(v) for k, v in crit_vals.items()},
        "h0": f"Series '{variable_name}' has a unit root (non-stationary)",
        "h1": f"Series '{variable_name}' is stationary",
        "decision": "Reject H0 (Stationary)" if stationary else "Fail to reject H0 (Non-stationary)",
    }


def arima_sarima(
    values: Sequence[Any],
    variable_name: str,
    p: int = 1,
    d: int = 0,
    q: int = 0,
    P: int = 0,
    D: int = 0,
    Q: int = 0,
    s: int = 0,
    include_constant: bool = True,
    forecast_horizon: int = 0,
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > ARIMA / SARIMA via statsmodels SARIMAX."""
    for name, val in (("p", p), ("d", d), ("q", q), ("P", P), ("D", D), ("Q", Q)):
        if val < 0 or val > 6:
            raise ValidationError(f"ARIMA order '{name}' must be between 0 and 6.")
    if s != 0 and s < 2:
        raise ValidationError("Seasonal period S must be 0 (non-seasonal) or >= 2.")
    if (P > 0 or D > 0 or Q > 0) and s < 2:
        raise ValidationError("Seasonal period S >= 2 is required when seasonal orders (P, D, Q) > 0.")
    if p == 0 and d == 0 and q == 0 and P == 0 and D == 0 and Q == 0 and not include_constant:
        raise ValidationError("Specify at least one AR/MA order or include constant.")
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    min_len = max(10, p + d + q + (s * (P + D + Q) if s >= 2 else 0) + 4)
    y = _require_complete_series(values, variable_name, min_len=min_len)
    if float(np.ptp(y)) == 0.0:
        raise ValidationError(f"Time series '{variable_name}' has zero variance; ARIMA undefined.")

    n = int(y.size)
    seasonal_order = (P, D, Q, s) if s >= 2 else (0, 0, 0, 0)
    # In Minitab/statsmodels: constant on undifferenced series uses 'c'; on d+D==1 'c' adds drift
    trend = "c" if (include_constant and (d + D) <= 1) else "n"

    from statsmodels.stats.diagnostic import acorr_ljungbox
    from statsmodels.tsa.statespace.sarimax import SARIMAX

    try:
        model = SARIMAX(
            y,
            order=(p, d, q),
            seasonal_order=seasonal_order,
            trend=trend,
            enforce_stationarity=True,
            enforce_invertibility=True,
        )
        fit = model.fit(disp=False, maxiter=250)
    except Exception as exc:
        raise ValidationError(f"ARIMA/SARIMA estimation failed: {exc}") from exc

    params = np.asarray(fit.params, dtype=np.float64)
    bse = np.asarray(fit.bse, dtype=np.float64)
    tvals = np.asarray(fit.tvalues, dtype=np.float64)
    pvals = np.asarray(fit.pvalues, dtype=np.float64)
    if not np.all(np.isfinite(params)):
        raise ValidationError("ARIMA/SARIMA produced non-finite parameter estimates.")

    param_rows = []
    for idx, pname in enumerate(fit.param_names):
        if pname == "sigma2":
            continue
        se_v = float(bse[idx]) if math.isfinite(float(bse[idx])) else None
        t_v = float(tvals[idx]) if math.isfinite(float(tvals[idx])) else None
        p_v = float(pvals[idx]) if math.isfinite(float(pvals[idx])) else None
        param_rows.append(
            {
                "type": pname,
                "coef": float(params[idx]),
                "se_coef": se_v,
                "t_value": t_v,
                "p_value": p_v,
            }
        )

    resid = np.asarray(fit.resid, dtype=np.float64)
    n_arma = p + q + P + Q
    df_resid = max(1, n - d - (D * s if s >= 2 else 0) - n_arma - (1 if trend == "c" else 0))
    ms_resid = float(np.sum(resid ** 2) / df_resid)

    # Minitab Modified Box-Pierce (Ljung-Box) Chi-Square statistics at lags 12, 24, 36, 48
    cand_lags = [lag for lag in (12, 24, 36, 48) if n_arma < lag < n - 1]
    if not cand_lags:
        fallback_lag = max(n_arma + 1, min(6, n - 2))
        if fallback_lag < n - 1:
            cand_lags = [fallback_lag]

    lb_rows = []
    if cand_lags:
        lb_df = acorr_ljungbox(resid, lags=cand_lags, model_df=n_arma, return_df=True)
        for lag in cand_lags:
            row = lb_df.loc[lag]
            lb_rows.append(
                {
                    "lag": int(lag),
                    "chi_square": float(row["lb_stat"]),
                    "df": int(lag - n_arma),
                    "p_value": float(row["lb_pvalue"]),
                }
            )

    fitted = np.asarray(fit.fittedvalues, dtype=np.float64)
    if not (
        np.all(np.isfinite(fitted))
        and np.all(np.isfinite(resid))
        and math.isfinite(float(fit.aic))
        and math.isfinite(float(fit.bic))
        and math.isfinite(float(fit.llf))
    ):
        raise ValidationError("ARIMA/SARIMA fit produced non-finite likelihood or residuals.")

    forecasts: list[float] = []
    fc_low: list[float] = []
    fc_high: list[float] = []
    if forecast_horizon > 0:
        fc_obj = fit.get_forecast(steps=forecast_horizon)
        forecasts = [float(v) for v in np.asarray(fc_obj.predicted_mean, dtype=np.float64)]
        ci_arr = np.asarray(fc_obj.conf_int(alpha=1.0 - confidence), dtype=np.float64)
        fc_low = [float(v) for v in ci_arr[:, 0]]
        fc_high = [float(v) for v in ci_arr[:, 1]]
        if not all(math.isfinite(x) for x in forecasts + fc_low + fc_high):
            raise ValidationError("ARIMA/SARIMA forecasts became non-finite.")

    return {
        "test": f"ARIMA({p},{d},{q})" + (f"x({P},{D},{Q})[{s}]" if s >= 2 else ""),
        "variable": variable_name,
        "n": n,
        "order": [p, d, q],
        "seasonal_order": list(seasonal_order),
        "include_constant": trend == "c",
        "aic": float(fit.aic),
        "bic": float(fit.bic),
        "log_likelihood": float(fit.llf),
        "ms_resid": ms_resid,
        "df_resid": df_resid,
        "parameters": param_rows,
        "ljung_box": lb_rows,
        "time": list(range(1, n + 1)),
        "actual": y.tolist(),
        "fitted": fitted.tolist(),
        "residuals": resid.tolist(),
        "forecast_time": [int(n + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": forecasts,
        "forecast_ci_low": fc_low,
        "forecast_ci_high": fc_high,
        "confidence": confidence,
    }


def winters_smoothing(
    values: Sequence[Any],
    variable_name: str,
    seasonal_period: int,
    seasonal_type: Literal["add", "mul"] = "add",
    level_weight: float | None = None,
    trend_weight: float | None = None,
    seasonal_weight: float | None = None,
    forecast_horizon: int = 0,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Winters' Method (Triple Exponential Smoothing)."""
    if seasonal_period < 2:
        raise ValidationError("Seasonal length must be >= 2.")
    if forecast_horizon < 0 or forecast_horizon > 200:
        raise ValidationError("Forecast horizon must be between 0 and 200.")
    for lbl, w in (("Level", level_weight), ("Trend", trend_weight), ("Seasonal", seasonal_weight)):
        if w is not None and not (0.0 < w < 1.0):
            raise ValidationError(f"{lbl} smoothing constant must be strictly between 0 and 1.")

    y = _require_complete_series(values, variable_name, min_len=2 * seasonal_period)
    if seasonal_type == "mul" and np.any(y <= 0.0):
        raise ValidationError("Multiplicative Winters' Method requires all observations > 0.")

    from statsmodels.tsa.holtwinters import ExponentialSmoothing

    model = ExponentialSmoothing(
        y,
        trend="add",
        seasonal=seasonal_type,
        seasonal_periods=seasonal_period,
        initialization_method="estimated",
    )
    optimized = level_weight is None or trend_weight is None or seasonal_weight is None
    fit = model.fit(
        smoothing_level=float(level_weight) if level_weight is not None else None,
        smoothing_trend=float(trend_weight) if trend_weight is not None else None,
        smoothing_seasonal=float(seasonal_weight) if seasonal_weight is not None else None,
        optimized=optimized,
    )

    fitted = np.asarray(fit.fittedvalues, dtype=np.float64)
    forecasts = (
        np.asarray(fit.forecast(forecast_horizon), dtype=np.float64).tolist() if forecast_horizon > 0 else []
    )
    acc = _ts_accuracy(y, fitted)
    return {
        "test": f"Winters' Method ({'Multiplicative' if seasonal_type == 'mul' else 'Additive'})",
        "variable": variable_name,
        "n": int(y.size),
        "seasonal_period": seasonal_period,
        "seasonal_type": seasonal_type,
        "level_weight": float(fit.params["smoothing_level"]),
        "trend_weight": float(fit.params["smoothing_trend"]),
        "seasonal_weight": float(fit.params["smoothing_seasonal"]),
        "accuracy": acc,
        "time": list(range(1, int(y.size) + 1)),
        "actual": y.tolist(),
        "fitted": fitted.tolist(),
        "residuals": (y - fitted).tolist(),
        "forecast_time": [int(y.size + i) for i in range(1, forecast_horizon + 1)],
        "forecasts": forecasts,
    }


def seasonal_decomposition(
    values: Sequence[Any],
    variable_name: str,
    seasonal_period: int,
    model: Literal["additive", "multiplicative"] = "additive",
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Decomposition via statsmodels.tsa.seasonal.seasonal_decompose."""
    if seasonal_period < 2:
        raise ValidationError("Seasonal length must be >= 2.")
    y = _require_complete_series(values, variable_name, min_len=2 * seasonal_period)
    if model == "multiplicative" and np.any(y <= 0.0):
        raise ValidationError("Multiplicative decomposition requires all observations > 0.")

    from statsmodels.tsa.seasonal import seasonal_decompose

    res = seasonal_decompose(y, model=model, period=seasonal_period, two_sided=True)
    trend = np.asarray(res.trend, dtype=np.float64)
    seasonal = np.asarray(res.seasonal, dtype=np.float64)
    resid = np.asarray(res.resid, dtype=np.float64)

    seasonally_adjusted = (y - seasonal) if model == "additive" else (y / seasonal)
    fitted = (trend + seasonal) if model == "additive" else (trend * seasonal)
    acc = _ts_accuracy(y, fitted)

    seasonal_indices = [
        {"season": idx + 1, "index": float(seasonal[idx])}
        for idx in range(seasonal_period)
    ]

    return {
        "test": f"Classical Seasonal Decomposition ({model.title()})",
        "variable": variable_name,
        "n": int(y.size),
        "seasonal_period": seasonal_period,
        "model": model,
        "accuracy": acc,
        "seasonal_indices": seasonal_indices,
        "time": list(range(1, int(y.size) + 1)),
        "actual": y.tolist(),
        "trend": [None if math.isnan(float(v)) else float(v) for v in trend],
        "seasonal": seasonal.tolist(),
        "seasonally_adjusted": seasonally_adjusted.tolist(),
        "residual": [None if math.isnan(float(v)) else float(v) for v in resid],
        "fitted": [None if math.isnan(float(v)) else float(v) for v in fitted],
    }


def cross_correlation_ccf(
    x_values: Sequence[Any],
    y_values: Sequence[Any],
    x_name: str = "X",
    y_name: str = "Y",
    max_lag: int | None = None,
) -> dict[str, Any]:
    """Minitab Stat > Time Series > Cross Correlation: Corr(X_{t+k}, Y_t) for lags -L..+L."""
    if len(x_values) != len(y_values):
        raise ValidationError(f"Series '{x_name}' and '{y_name}' must have equal length.")
    x = _require_complete_series(x_values, x_name, min_len=6)
    y = _require_complete_series(y_values, y_name, min_len=6)
    if float(np.ptp(x)) == 0.0 or float(np.ptp(y)) == 0.0:
        raise ValidationError("Both series must have nonzero variance for Cross Correlation.")

    n = int(x.size)
    default_lags = min(max(1, n // 4), 24)
    nlags = default_lags if max_lag is None else int(max_lag)
    if nlags < 1 or nlags >= n // 2:
        raise ValidationError(f"Number of lags must be between 1 and {max(1, n // 2 - 1)} for N = {n}.")

    # statsmodels ccf(a, b)[k] = Corr(a_t, b_{t-k})
    # So Corr(X_{t+k}, Y_t) for k >= 0 is ccf(x, y)[k], and for k < 0 (X_{t-|k|}, Y_t) is ccf(y, x)[|k|]
    from statsmodels.tsa.stattools import ccf as sm_ccf

    ccf_pos = sm_ccf(x, y, adjusted=False, nlags=nlags + 1)
    ccf_neg = sm_ccf(y, x, adjusted=False, nlags=nlags + 1)
    bound = 1.96 / math.sqrt(n)

    rows = []
    for k in range(-nlags, nlags + 1):
        val = float(ccf_neg[-k]) if k < 0 else float(ccf_pos[k])
        rows.append({"lag": k, "ccf": val, "bound": float(bound)})

    return {
        "test": "Cross Correlation Function (CCF)",
        "x_name": x_name,
        "y_name": y_name,
        "n": n,
        "nlags": nlags,
        "bound_95": float(bound),
        "rows": rows,
    }


# ---------------------------------------------------------------------------
# 2. MULTIVARIATE
# ---------------------------------------------------------------------------


def _parse_complete_matrix(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    min_rows: int = 3,
) -> tuple[np.ndarray, int]:
    k = len(columns)
    if k == 0 or len(labels) != k:
        raise ValidationError("Columns and labels must match and be non-empty.")
    row_len = len(columns[0])
    if any(len(c) != row_len for c in columns):
        raise ValidationError("All multivariate columns must have equal row counts.")

    rows: list[list[float]] = []
    missing_rows = 0
    for r in range(row_len):
        raw_row = [columns[c][r] for c in range(k)]
        if any(is_missing(v) for v in raw_row):
            missing_rows += 1
            continue
        parsed: list[float] = []
        for c_idx, v in enumerate(raw_row):
            if isinstance(v, bool):
                raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} contains boolean.")
            try:
                fv = float(v)
            except (TypeError, ValueError) as exc:
                raise ValidationError(
                    f"Column '{labels[c_idx]}' row {r + 1} contains non-numeric '{v}'."
                ) from exc
            if not math.isfinite(fv):
                raise ValidationError(f"Column '{labels[c_idx]}' row {r + 1} is not finite.")
            parsed.append(fv)
        rows.append(parsed)

    if len(rows) < min_rows:
        raise ValidationError(f"Requires at least {min_rows} complete rows; found {len(rows)}.")

    mat = np.asarray(rows, dtype=np.float64)
    for c_idx in range(k):
        if float(np.ptp(mat[:, c_idx])) == 0.0:
            raise ValidationError(f"Column '{labels[c_idx]}' has zero variance.")
    return mat, missing_rows


def pca_analysis(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    standardize: bool = True,
) -> dict[str, Any]:
    """Minitab Stat > Multivariate > Principal Components."""
    if len(columns) < 2:
        raise ValidationError("Principal Components Analysis requires at least 2 variables.")
    mat, missing_rows = _parse_complete_matrix(columns, labels, min_rows=3)
    n_obs, p = mat.shape

    centered = mat - np.mean(mat, axis=0)
    if standardize:
        stds = np.std(mat, axis=0, ddof=1)
        data_for_pca = centered / stds
        matrix_type = "Correlation"
    else:
        data_for_pca = centered
        matrix_type = "Covariance"

    cov_mat = np.cov(data_for_pca, rowvar=False, ddof=1)
    eigvals, eigvecs = np.linalg.eigh(cov_mat)
    idx = np.argsort(eigvals)[::-1]
    eigvals = np.maximum(eigvals[idx], 0.0)
    eigvecs = eigvecs[:, idx]

    # Deterministic sign convention: largest magnitude element per eigenvector positive
    for j in range(p):
        col_vec = eigvecs[:, j]
        max_i = int(np.argmax(np.abs(col_vec)))
        if col_vec[max_i] < 0:
            eigvecs[:, j] = -col_vec

    total_var = float(np.sum(eigvals))
    proportions = eigvals / total_var if total_var > 0 else np.zeros(p)
    cum_props = np.cumsum(proportions)

    scores = data_for_pca @ eigvecs
    pc1 = scores[:, 0].tolist()
    pc2 = scores[:, 1].tolist() if p >= 2 else [0.0] * n_obs

    eigen_table = [
        {
            "component": f"PC{j + 1}",
            "eigenvalue": float(eigvals[j]),
            "proportion": float(proportions[j]),
            "cumulative": float(cum_props[j]),
        }
        for j in range(p)
    ]

    loadings_rows = []
    for i, lbl in enumerate(labels):
        loadings_rows.append(
            {
                "variable": lbl,
                "loadings": [float(eigvecs[i, j]) for j in range(p)],
            }
        )

    return {
        "test": "Principal Components Analysis",
        "matrix_type": matrix_type,
        "n": n_obs,
        "n_missing_rows": missing_rows,
        "p_variables": p,
        "variables": list(labels),
        "eigen_table": eigen_table,
        "loadings": loadings_rows,
        "scores_pc1": pc1,
        "scores_pc2": pc2,
    }


def kmeans_cluster(
    columns: Sequence[Sequence[Any]],
    labels: Sequence[str],
    n_clusters: int = 3,
    standardize: bool = True,
) -> dict[str, Any]:
    """Minitab Stat > Multivariate > Cluster K-Means."""
    if n_clusters < 2:
        raise ValidationError("Number of clusters must be >= 2.")
    mat, missing_rows = _parse_complete_matrix(columns, labels, min_rows=n_clusters + 1)
    n_obs, p = mat.shape
    if n_clusters >= n_obs:
        raise ValidationError(f"Number of clusters ({n_clusters}) must be < valid observations ({n_obs}).")

    means = np.mean(mat, axis=0)
    stds = np.std(mat, axis=0, ddof=1)
    work_mat = (mat - means) / stds if standardize else mat.copy()

    from scipy.cluster.vq import kmeans2

    # Deterministic K-Means initialization (k-means++) via scipy kmeans2
    centroids_work, assignments = kmeans2(work_mat, k=n_clusters, minit="++", iter=100, rng=np.random.default_rng(42))

    # Handle rare empty cluster edge case gracefully
    unique_clusters = np.unique(assignments)
    if unique_clusters.size < n_clusters:
        raise ValidationError(
            f"K-Means converged to only {unique_clusters.size} non-empty cluster(s); try fewer clusters."
        )

    centroids_orig = centroids_work * stds + means if standardize else centroids_work
    cluster_rows = []
    total_wss = 0.0
    for c_id in range(n_clusters):
        mask = assignments == c_id
        pts = work_mat[mask]
        dists = np.linalg.norm(pts - centroids_work[c_id], axis=1)
        wss = float(np.sum(dists ** 2))
        total_wss += wss
        cluster_rows.append(
            {
                "cluster": c_id + 1,
                "count": int(np.sum(mask)),
                "within_ss": wss,
                "avg_distance": float(np.mean(dists)),
                "max_distance": float(np.max(dists)),
                "centroid": {labels[j]: float(centroids_orig[c_id, j]) for j in range(p)},
            }
        )

    # 2D visualization coordinates: first two vars if p == 1 duplicate 0, or PC1/PC2 if p >= 2
    if p >= 2:
        centered = work_mat - np.mean(work_mat, axis=0)
        cov = np.cov(centered, rowvar=False, ddof=1)
        evals, evecs = np.linalg.eigh(cov)
        order = np.argsort(evals)[::-1]
        top_vecs = evecs[:, order[:2]]
        for j_pc in range(2):
            max_i = int(np.argmax(np.abs(top_vecs[:, j_pc])))
            if top_vecs[max_i, j_pc] < 0.0:
                top_vecs[:, j_pc] = -top_vecs[:, j_pc]
        proj = centered @ top_vecs
        x_coords = proj[:, 0].tolist()
        y_coords = proj[:, 1].tolist()
        plot_x_label, plot_y_label = "PC1", "PC2"
    else:
        x_coords = mat[:, 0].tolist()
        y_coords = [0.0] * n_obs
        plot_x_label, plot_y_label = labels[0], "Index"

    return {
        "test": "K-Means Cluster Analysis",
        "n": n_obs,
        "n_missing_rows": missing_rows,
        "standardized": standardize,
        "n_clusters": n_clusters,
        "variables": list(labels),
        "total_within_ss": total_wss,
        "clusters": cluster_rows,
        "assignments": [int(a + 1) for a in assignments],
        "plot_x_label": plot_x_label,
        "plot_y_label": plot_y_label,
        "plot_x": x_coords,
        "plot_y": y_coords,
    }


# ---------------------------------------------------------------------------
# 3. RELIABILITY / SURVIVAL (WEIBULL + KAPLAN-MEIER)
# ---------------------------------------------------------------------------


def weibull_life_analysis(
    times: Sequence[Any],
    censor: Sequence[Any] | None = None,
    variable_name: str = "Failure Time",
    confidence: float = 0.95,
) -> dict[str, Any]:
    """Minitab Stat > Reliability/Survival > Distribution Analysis (Right-Censored Weibull MLE)."""
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence must be in [0.5, 1.0).")

    valid_t: list[float] = []
    valid_e: list[int] = []  # 1 = failure, 0 = right-censored
    n_missing = 0

    if censor is not None and len(censor) != len(times):
        raise ValidationError("Time column and Censor column must have equal length.")

    for i, rt in enumerate(times, start=1):
        rc = 1 if censor is None else censor[i - 1]
        if is_missing(rt) or (censor is not None and is_missing(rc)):
            n_missing += 1
            continue
        try:
            ft = float(rt)
            fe = int(float(rc))
        except (TypeError, ValueError) as exc:
            raise ValidationError(f"Row {i} contains non-numeric time/censor value.") from exc
        if not math.isfinite(ft) or ft <= 0.0:
            raise ValidationError(f"Row {i}: life time must be strictly > 0 (got {rt}).")
        if fe not in (0, 1):
            raise ValidationError(f"Row {i}: censor indicator must be 1 (failed) or 0 (right-censored), got {rc}.")
        valid_t.append(ft)
        valid_e.append(fe)

    t_arr = np.asarray(valid_t, dtype=np.float64)
    e_arr = np.asarray(valid_e, dtype=np.int64)
    n_total = int(t_arr.size)
    n_fail = int(np.sum(e_arr == 1))
    n_cens = n_total - n_fail
    if n_total < 3 or n_fail < 2:
        raise ValidationError("Weibull analysis requires at least 3 total items and at least 2 observed failures.")

    log_t = np.log(t_arr)
    fail_mask = e_arr == 1

    # Negative log-likelihood parameterized in log_k (u) and log_scale (v)
    def neg_ll(params: np.ndarray) -> float:
        u, v = float(params[0]), float(params[1])
        k = math.exp(np.clip(u, -10.0, 10.0))
        z = np.clip(k * (log_t - v), -40.0, 40.0)
        ll_fail = np.sum(u - k * v + (k - 1.0) * log_t[fail_mask]) if n_fail > 0 else 0.0
        # Wait: exact log f(t) = u - v + (k-1)*(log_t - v) - exp(k*(log_t - v))
        ll = np.sum(u - v + (k - 1.0) * (log_t[fail_mask] - v)) - np.sum(np.exp(z))
        return float(-ll)

    from scipy import optimize, special

    failed_t = t_arr[fail_mask]
    if float(np.ptp(failed_t)) == 0.0:
        init_k, init_lam = 1.0, float(np.mean(t_arr))
    else:
        try:
            init_k, _, init_lam = stats.weibull_min.fit(failed_t, floc=0)
        except Exception:
            init_k, init_lam = 1.0, float(np.mean(failed_t))

    res = optimize.minimize(
        neg_ll,
        x0=np.array([math.log(max(init_k, 0.2)), math.log(max(init_lam, 1e-3))]),
        method="BFGS",
    )
    u_hat, v_hat = float(res.x[0]), float(res.x[1])
    if not (math.isfinite(u_hat) and math.isfinite(v_hat)) or abs(u_hat) >= 9.8:
        raise ValidationError(
            "Weibull MLE failed to converge cleanly (check identical failure times or heavy censoring)."
        )
    shape_hat = math.exp(u_hat)
    scale_hat = math.exp(v_hat)

    # Observed Fisher Information via central finite differences for accurate SEs & CIs
    z_crit = float(stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0))
    eps_h = 1e-5
    hess_w = np.zeros((2, 2), dtype=np.float64)
    p_hat_vec = np.array([u_hat, v_hat], dtype=np.float64)
    for i_h in range(2):
        for j_h in range(i_h, 2):
            ei = np.zeros(2); ei[i_h] = eps_h
            ej = np.zeros(2); ej[j_h] = eps_h
            hess_w[i_h, j_h] = hess_w[j_h, i_h] = (
                neg_ll(p_hat_vec + ei + ej)
                - neg_ll(p_hat_vec + ei - ej)
                - neg_ll(p_hat_vec - ei + ej)
                + neg_ll(p_hat_vec - ei - ej)
            ) / (4.0 * eps_h * eps_h)
    try:
        cov_w = np.linalg.inv(hess_w)
        if np.any(np.diag(cov_w) <= 0.0) or not np.all(np.isfinite(cov_w)):
            raise np.linalg.LinAlgError("Non-PSD Fisher Info")
    except np.linalg.LinAlgError:
        cov_w = np.asarray(res.hess_inv, dtype=np.float64)
    se_u = math.sqrt(max(float(cov_w[0, 0]), 1e-12))
    se_v = math.sqrt(max(float(cov_w[1, 1]), 1e-12))

    shape_ci = [shape_hat * math.exp(-z_crit * se_u), shape_hat * math.exp(z_crit * se_u)]
    scale_ci = [scale_hat * math.exp(-z_crit * se_v), scale_hat * math.exp(z_crit * se_v)]

    mttf = scale_hat * float(special.gamma(1.0 + 1.0 / shape_hat))
    var_t = (scale_hat ** 2) * (
        float(special.gamma(1.0 + 2.0 / shape_hat)) - float(special.gamma(1.0 + 1.0 / shape_hat)) ** 2
    )
    sd_t = math.sqrt(max(var_t, 0.0))

    percentiles = []
    for pct in (1, 5, 10, 25, 50, 75, 90, 99):
        p = pct / 100.0
        val = scale_hat * ((-math.log(1.0 - p)) ** (1.0 / shape_hat))
        percentiles.append({"percent": pct, "percentile_value": float(val)})

    # Kaplan-Meier nonparametric step curve
    order = np.argsort(t_arr)
    t_sorted = t_arr[order]
    e_sorted = e_arr[order]
    km_points = [{"time": 0.0, "survival": 1.0, "censored": False}]
    surv = 1.0
    at_risk = n_total
    i = 0
    while i < n_total:
        t_cur = float(t_sorted[i])
        d_i = 0
        c_i = 0
        while i < n_total and t_sorted[i] == t_cur:
            if e_sorted[i] == 1:
                d_i += 1
            else:
                c_i += 1
            i += 1
        if d_i > 0:
            surv *= (at_risk - d_i) / at_risk
        km_points.append({"time": t_cur, "survival": float(surv), "censored": d_i == 0 and c_i > 0})
        at_risk -= d_i + c_i

    t_max = float(np.max(t_arr)) * 1.1
    grid = np.linspace(1e-6 * t_max, t_max, 80)
    weibull_curve = [
        {"time": float(tv), "survival": float(math.exp(-((tv / scale_hat) ** shape_hat)))}
        for tv in grid
    ]

    return {
        "test": "Weibull Distribution Analysis",
        "variable": variable_name,
        "n_total": n_total,
        "n_failed": n_fail,
        "n_censored": n_cens,
        "n_missing": n_missing,
        "confidence": confidence,
        "log_likelihood": float(-res.fun),
        "shape": shape_hat,
        "shape_ci_low": shape_ci[0],
        "shape_ci_high": shape_ci[1],
        "scale": scale_hat,
        "scale_ci_low": scale_ci[0],
        "scale_ci_high": scale_ci[1],
        "mttf": float(mttf),
        "stdev": float(sd_t),
        "median_life": float(scale_hat * (math.log(2.0) ** (1.0 / shape_hat))),
        "b10_life": float(scale_hat * ((-math.log(0.9)) ** (1.0 / shape_hat))),
        "percentiles": percentiles,
        "km_curve": km_points,
        "weibull_curve": weibull_curve,
    }


# ---------------------------------------------------------------------------
# 4. TAGUCHI DOE (ORTHOGONAL ARRAYS & S/N RATIO)
# ---------------------------------------------------------------------------

_TAGUCHI_ARRAYS: dict[str, dict[str, Any]] = {
    "L4": {
        "levels": 2,
        "max_factors": 3,
        "matrix": [
            [1, 1, 1],
            [1, 2, 2],
            [2, 1, 2],
            [2, 2, 1],
        ],
    },
    "L8": {
        "levels": 2,
        "max_factors": 7,
        "matrix": [
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 2, 2, 2, 2],
            [1, 2, 2, 1, 1, 2, 2],
            [1, 2, 2, 2, 2, 1, 1],
            [2, 1, 2, 1, 2, 1, 2],
            [2, 1, 2, 2, 1, 2, 1],
            [2, 2, 1, 1, 2, 2, 1],
            [2, 2, 1, 2, 1, 1, 2],
        ],
    },
    "L9": {
        "levels": 3,
        "max_factors": 4,
        "matrix": [
            [1, 1, 1, 1],
            [1, 2, 2, 2],
            [1, 3, 3, 3],
            [2, 1, 2, 3],
            [2, 2, 3, 1],
            [2, 3, 1, 2],
            [3, 1, 3, 2],
            [3, 2, 1, 3],
            [3, 3, 2, 1],
        ],
    },
    "L12": {
        "levels": 2,
        "max_factors": 11,
        "matrix": [],
    },
    "L16": {
        "levels": 2,
        "max_factors": 15,
        "matrix": [],
    },
    "L18": {
        "levels": "mixed (2^1, 3^7)",
        "max_factors": 8,
        "matrix": [
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 2, 2, 2, 2, 2, 2],
            [1, 1, 3, 3, 3, 3, 3, 3],
            [1, 2, 1, 1, 2, 2, 3, 3],
            [1, 2, 2, 2, 3, 3, 1, 1],
            [1, 2, 3, 3, 1, 1, 2, 2],
            [1, 3, 1, 2, 1, 3, 2, 3],
            [1, 3, 2, 3, 2, 1, 3, 1],
            [1, 3, 3, 1, 3, 2, 1, 2],
            [2, 1, 1, 3, 3, 2, 2, 1],
            [2, 1, 2, 1, 1, 3, 3, 2],
            [2, 1, 3, 2, 2, 1, 1, 3],
            [2, 2, 1, 2, 3, 1, 3, 2],
            [2, 2, 2, 3, 1, 2, 1, 3],
            [2, 2, 3, 1, 2, 3, 2, 1],
            [2, 3, 1, 3, 2, 3, 1, 2],
            [2, 3, 2, 1, 3, 1, 2, 3],
            [2, 3, 3, 2, 1, 2, 3, 1],
        ],
    },
    "L27": {
        "levels": 3,
        "max_factors": 13,
        "matrix": [],
    },
    "L32": {
        "levels": 2,
        "max_factors": 31,
        "matrix": [],
    },
}

# Build exact Taguchi L12 (2^11) Plackett-Burman cyclic orthogonal array
def _build_l12_matrix() -> list[list[int]]:
    gen11 = [2, 2, 1, 2, 2, 2, 1, 1, 1, 2, 1]
    rows = [[gen11[(j - i) % 11] for j in range(11)] for i in range(11)]
    rows.append([1] * 11)
    return rows


# Build exact Taguchi L16 (2^15) orthogonal array using standard Yates / generator columns {1,2,4,8}
def _build_l16_matrix() -> list[list[int]]:
    # Generator columns 1,2,4,8 correspond to 4 binary digits a,b,c,d in {0,1}; levels {1,2}
    # Standard Taguchi L16 columns: 1..15 are all 15 non-empty subsets of {a,b,c,d} ordered in Taguchi L16 order
    subsets = [
        (0,),
        (1,),
        (0, 1),
        (2,),
        (0, 2),
        (1, 2),
        (0, 1, 2),
        (3,),
        (0, 3),
        (1, 3),
        (0, 1, 3),
        (2, 3),
        (0, 2, 3),
        (1, 2, 3),
        (0, 1, 2, 3),
    ]
    rows: list[list[int]] = []
    for idx in range(16):
        bits = [(idx >> 3) & 1, (idx >> 2) & 1, (idx >> 1) & 1, idx & 1]
        row = []
        for sub in subsets:
            parity = 0
            for b_idx in sub:
                parity ^= bits[b_idx]
            row.append(1 if parity == 0 else 2)
        rows.append(row)
    return rows


# Build exact Taguchi L27 (3^13) orthogonal array over GF(3)^3 projective directions PG(2,3)
def _build_l27_matrix() -> list[list[int]]:
    dirs = [
        (u, v, w)
        for u in range(3)
        for v in range(3)
        for w in range(3)
        if (u, v, w) != (0, 0, 0) and next(x for x in (u, v, w) if x != 0) == 1
    ]
    rows: list[list[int]] = []
    for a in range(3):
        for b in range(3):
            for c in range(3):
                rows.append([((u * a + v * b + w * c) % 3) + 1 for (u, v, w) in dirs])
    return rows


# Build exact Taguchi L32 (2^31) orthogonal array over GF(2)^5 non-empty XOR masks
def _build_l32_matrix() -> list[list[int]]:
    rows: list[list[int]] = []
    for row_idx in range(32):
        bits = [(row_idx >> shift) & 1 for shift in range(4, -1, -1)]
        row = []
        for mask in range(1, 32):
            val = 0
            for b_i in range(5):
                if (mask >> b_i) & 1:
                    val ^= bits[b_i]
            row.append(val + 1)
        rows.append(row)
    return rows


_TAGUCHI_ARRAYS["L12"]["matrix"] = _build_l12_matrix()
_TAGUCHI_ARRAYS["L16"]["matrix"] = _build_l16_matrix()
_TAGUCHI_ARRAYS["L27"]["matrix"] = _build_l27_matrix()
_TAGUCHI_ARRAYS["L32"]["matrix"] = _build_l32_matrix()


def create_taguchi_design(
    array_name: Literal["L4", "L8", "L9", "L12", "L16", "L18", "L27", "L32"],
    factor_names: Sequence[str] | None = None,
    n_factors: int | None = None,
) -> dict[str, Any]:
    """Generate a standard Taguchi Orthogonal Array (L4, L8, L9, L12, L16, L18, L27, or L32)."""
    if array_name not in _TAGUCHI_ARRAYS:
        raise ValidationError(
            f"Unsupported Taguchi array '{array_name}'. Choose from L4, L8, L9, L12, L16, L18, L27, L32."
        )
    spec = _TAGUCHI_ARRAYS[array_name]
    max_f = int(spec["max_factors"])
    k = len(factor_names) if factor_names else (n_factors or max_f)
    if k < 2 or k > max_f:
        raise ValidationError(f"Taguchi {array_name} supports 2 to {max_f} factors (requested {k}).")

    names = [factor_names[i] if factor_names and i < len(factor_names) else f"Factor_{chr(65 + i)}" for i in range(k)]
    full_matrix = spec["matrix"]
    columns = {names[j]: [full_matrix[r][j] for r in range(len(full_matrix))] for j in range(k)}
    factor_levels = [len(set(columns[name])) for name in names]
    return {
        "design_type": f"Taguchi {array_name}",
        "levels_per_factor": spec["levels"],
        "factor_levels": factor_levels,
        "n_runs": len(full_matrix),
        "n_factors": k,
        "factor_names": names,
        "columns": columns,
    }


def analyze_taguchi_snr(
    factor_columns: Sequence[Sequence[Any]],
    factor_names: Sequence[str],
    response_columns: Sequence[Sequence[Any]],
    goal: Literal["larger_is_better", "smaller_is_better", "nominal_is_best"] = "larger_is_better",
) -> dict[str, Any]:
    """Analyze Taguchi Design Signal-to-Noise Ratios and Response Table."""
    if not factor_columns or len(factor_columns) != len(factor_names):
        raise ValidationError("Factor columns and factor names must match.")
    if not response_columns:
        raise ValidationError("At least 1 response column is required.")

    n_runs = len(factor_columns[0])
    if n_runs < 4:
        raise ValidationError("Taguchi analysis requires at least 4 runs.")
    if any(len(col) != n_runs for col in factor_columns) or any(len(col) != n_runs for col in response_columns):
        raise ValidationError("All factor and response columns must have equal row count.")

    # Parse response matrix (n_runs x n_reps)
    resp_matrix = np.zeros((n_runs, len(response_columns)), dtype=np.float64)
    for j, r_col in enumerate(response_columns):
        arr, n_miss = parse_numeric_series(r_col, column_label=f"Response {j + 1}", min_valid=n_runs)
        if n_miss > 0:
            raise ValidationError("Response columns in Taguchi analysis cannot contain missing (*) entries.")
        resp_matrix[:, j] = arr

    snr_vals = np.zeros(n_runs, dtype=np.float64)
    mean_vals = np.mean(resp_matrix, axis=1)

    for i in range(n_runs):
        row = resp_matrix[i, :]
        if goal == "larger_is_better":
            if np.any(row <= 0.0):
                raise ValidationError(f"Run {i + 1}: Larger-is-better S/N requires all responses > 0.")
            snr_vals[i] = -10.0 * math.log10(float(np.mean(1.0 / (row ** 2))))
        elif goal == "smaller_is_better":
            msq = float(np.mean(row ** 2))
            if msq <= 0.0:
                raise ValidationError(f"Run {i + 1}: Mean squared response is zero; Smaller-is-better S/N undefined.")
            snr_vals[i] = -10.0 * math.log10(msq)
        elif goal == "nominal_is_best":
            if row.size < 2:
                raise ValidationError("Nominal-is-best S/N requires at least 2 replicate response columns per run.")
            var_r = float(np.var(row, ddof=1))
            if var_r <= 0.0:
                raise ValidationError(f"Run {i + 1} has zero variance across replicates; S/N undefined.")
            snr_vals[i] = 10.0 * math.log10((float(np.mean(row)) ** 2) / var_r)
        else:
            raise ValidationError(f"Unknown Taguchi goal '{goal}'.")

    factor_tables = []
    for f_idx, f_col in enumerate(factor_columns):
        levels_str = [str(v).strip() for v in f_col]
        if any(is_missing(v) for v in f_col):
            raise ValidationError(f"Factor '{factor_names[f_idx]}' cannot contain missing values.")
        uniq_levels = sorted(set(levels_str), key=lambda x: (0, float(x)) if x.replace(".", "", 1).lstrip("-").isdigit() else (1, x))
        if len(uniq_levels) < 2:
            raise ValidationError(f"Factor '{factor_names[f_idx]}' must have at least 2 distinct levels.")
        lvl_stats = []
        for lv in uniq_levels:
            mask = np.array([val == lv for val in levels_str])
            lvl_stats.append(
                {
                    "level": lv,
                    "mean_snr": float(np.mean(snr_vals[mask])),
                    "mean_response": float(np.mean(mean_vals[mask])),
                }
            )
        snr_range = max(x["mean_snr"] for x in lvl_stats) - min(x["mean_snr"] for x in lvl_stats)
        mean_range = max(x["mean_response"] for x in lvl_stats) - min(x["mean_response"] for x in lvl_stats)
        best_lvl = max(lvl_stats, key=lambda x: x["mean_snr"])["level"]
        factor_tables.append(
            {
                "factor": factor_names[f_idx],
                "levels": lvl_stats,
                "delta_snr": float(snr_range),
                "delta_mean": float(mean_range),
                "optimal_level": best_lvl,
            }
        )

    # Assign ranks by delta_snr descending and delta_mean descending
    ranked_snr = sorted(factor_tables, key=lambda x: x["delta_snr"], reverse=True)
    for r_i, item in enumerate(ranked_snr, start=1):
        item["rank_snr"] = r_i
    ranked_mean = sorted(factor_tables, key=lambda x: x["delta_mean"], reverse=True)
    for r_i, item in enumerate(ranked_mean, start=1):
        item["rank_mean"] = r_i

    # Additive Taguchi prediction at optimal S/N factor settings
    grand_mean_snr = float(np.mean(snr_vals))
    grand_mean_resp = float(np.mean(mean_vals))
    pred_snr = grand_mean_snr
    pred_mean = grand_mean_resp
    for ft in factor_tables:
        best_row = next(lv for lv in ft["levels"] if lv["level"] == ft["optimal_level"])
        pred_snr += float(best_row["mean_snr"]) - grand_mean_snr
        pred_mean += float(best_row["mean_response"]) - grand_mean_resp

    return {
        "test": "Taguchi Design Analysis",
        "goal": goal,
        "n_runs": n_runs,
        "n_replicates": len(response_columns),
        "grand_mean_snr": grand_mean_snr,
        "grand_mean_response": grand_mean_resp,
        "run_snr": snr_vals.tolist(),
        "run_means": mean_vals.tolist(),
        "response_table": factor_tables,
        "optimal_settings": {ft["factor"]: ft["optimal_level"] for ft in factor_tables},
        "optimal_prediction": {
            "predicted_snr": float(pred_snr),
            "predicted_mean": float(pred_mean),
        },
    }


# ---------------------------------------------------------------------------
# 5. POWER & SAMPLE SIZE
# ---------------------------------------------------------------------------


def sample_size_estimation(
    parameter: Literal["Mean", "Proportion"],
    margin_of_error: float,
    confidence: float = 0.95,
    planning_stdev: float | None = None,
    planning_proportion: float = 0.5,
) -> dict[str, Any]:
    """Minitab Stat > Power and Sample Size > Sample Size for Estimation."""
    if margin_of_error <= 0.0:
        raise ValidationError("Margin of error must be > 0.")
    if not (0.5 <= confidence < 1.0):
        raise ValidationError("Confidence level must be in [0.5, 1.0).")

    alpha = 1.0 - confidence
    z = float(stats.norm.ppf(1.0 - alpha / 2.0))

    if parameter == "Mean":
        if planning_stdev is None or planning_stdev <= 0.0:
            raise ValidationError("Planning standard deviation must be > 0 for Mean estimation.")
        n_approx = ((z * planning_stdev) / margin_of_error) ** 2
        n_req = max(2, int(math.ceil(n_approx)))
        # Minitab iterative refinement with t(n-1)
        for _ in range(20):
            t_val = float(stats.t.ppf(1.0 - alpha / 2.0, n_req - 1))
            n_new = max(2, int(math.ceil(((t_val * planning_stdev) / margin_of_error) ** 2)))
            if n_new == n_req:
                break
            n_req = n_new
        achieved_moe = float(stats.t.ppf(1.0 - alpha / 2.0, n_req - 1) * planning_stdev / math.sqrt(n_req))
        planning_info = f"StDev = {planning_stdev:g}"
    elif parameter == "Proportion":
        if not (0.0 < planning_proportion < 1.0):
            raise ValidationError("Planning proportion must be strictly between 0 and 1.")
        if margin_of_error >= 0.5:
            raise ValidationError("Margin of error for Proportion must be < 0.5.")
        n_req = max(1, int(math.ceil((z / margin_of_error) ** 2 * planning_proportion * (1.0 - planning_proportion))))
        achieved_moe = float(z * math.sqrt(planning_proportion * (1.0 - planning_proportion) / n_req))
        planning_info = f"Proportion = {planning_proportion:g}"
    else:
        raise ValidationError(f"Unsupported estimation parameter '{parameter}'.")

    return {
        "test": "Sample Size for Estimation",
        "parameter": parameter,
        "confidence": confidence,
        "requested_margin_of_error": float(margin_of_error),
        "achieved_margin_of_error": achieved_moe,
        "required_sample_size": n_req,
        "planning_assumption": planning_info,
    }


def _power_for_test(
    test_type: str,
    n: int,
    effect: float,
    alpha: float,
    sigma: float | None,
    p0: float | None,
    k_levels: int | None,
) -> float:
    if test_type == "1-Sample Z":
        assert sigma is not None and sigma > 0
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        nc = abs(effect) / (sigma / math.sqrt(n))
        return float(stats.norm.sf(z_crit - nc) + stats.norm.cdf(-z_crit - nc))
    if test_type in ("1-Sample t", "Paired t"):
        assert sigma is not None and sigma > 0
        df = max(1, n - 1)
        t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df))
        nc = abs(effect) / (sigma / math.sqrt(n))
        return float(stats.nct.sf(t_crit, df, nc) + stats.nct.cdf(-t_crit, df, nc))
    if test_type == "2-Sample t":
        assert sigma is not None and sigma > 0
        df = max(1, 2 * n - 2)
        t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df))
        nc = abs(effect) / (sigma * math.sqrt(2.0 / n))
        return float(stats.nct.sf(t_crit, df, nc) + stats.nct.cdf(-t_crit, df, nc))
    if test_type == "1-Proportion":
        assert p0 is not None
        p1 = effect  # Here effect represents comparison proportion p1
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        se0 = math.sqrt(p0 * (1.0 - p0) / n)
        se1 = math.sqrt(p1 * (1.0 - p1) / n)
        upper = (p0 + z_crit * se0 - p1) / se1
        lower = (p0 - z_crit * se0 - p1) / se1
        return float(stats.norm.sf(upper) + stats.norm.cdf(lower))
    if test_type == "2-Proportions":
        assert p0 is not None
        p1 = effect
        p_bar = 0.5 * (p0 + p1)
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        se_null = math.sqrt(2.0 * p_bar * (1.0 - p_bar) / n)
        se_alt = math.sqrt((p0 * (1.0 - p0) + p1 * (1.0 - p1)) / n)
        if se_alt <= 0.0:
            return alpha
        return float(
            stats.norm.sf((z_crit * se_null - abs(p1 - p0)) / se_alt)
            + stats.norm.cdf((-z_crit * se_null - abs(p1 - p0)) / se_alt)
        )
    if test_type == "One-Way ANOVA":
        assert sigma is not None and sigma > 0 and k_levels is not None and k_levels >= 2
        df1 = k_levels - 1
        df2 = k_levels * (n - 1)
        if df2 < 1:
            return alpha
        f_crit = float(stats.f.ppf(1.0 - alpha, df1, df2))
        # Maximum difference D across k groups -> minimum CSS occurs with two extreme groups at ±D/2, others at 0
        nc = (n * (effect ** 2)) / (2.0 * (sigma ** 2))
        return float(stats.ncf.sf(f_crit, df1, df2, nc))
    raise ValidationError(f"Unsupported power test '{test_type}'.")


def power_sample_size(
    test_type: Literal[
        "1-Sample Z",
        "1-Sample t",
        "2-Sample t",
        "Paired t",
        "1-Proportion",
        "2-Proportions",
        "One-Way ANOVA",
    ],
    effects: Sequence[float],
    alpha: float = 0.05,
    stdev: float | None = None,
    sample_sizes: Sequence[int] | None = None,
    target_powers: Sequence[float] | None = None,
    baseline_proportion: float | None = None,
    n_levels: int | None = None,
) -> dict[str, Any]:
    """Minitab Power and Sample Size calculator solving either Power or Sample Size."""
    if not (0.0 < alpha < 0.5):
        raise ValidationError("Alpha must be in (0, 0.5).")
    if not effects:
        raise ValidationError("At least one effect size / difference / comparison proportion is required.")
    if bool(sample_sizes) == bool(target_powers):
        raise ValidationError("Specify exactly ONE of sample_sizes or target_powers.")

    if test_type in ("1-Sample Z", "1-Sample t", "2-Sample t", "Paired t", "One-Way ANOVA"):
        if stdev is None or stdev <= 0.0:
            raise ValidationError(f"{test_type} requires StDev > 0.")
        if any(e == 0.0 for e in effects):
            raise ValidationError("Differences must be non-zero.")
    if test_type == "One-Way ANOVA" and (n_levels is None or n_levels < 2):
        raise ValidationError("One-Way ANOVA power requires number of levels >= 2.")
    if test_type in ("1-Proportion", "2-Proportions"):
        if baseline_proportion is None or not (0.0 < baseline_proportion < 1.0):
            raise ValidationError("Baseline proportion must be strictly between 0 and 1.")
        for p1 in effects:
            if not (0.0 < p1 < 1.0) or p1 == baseline_proportion:
                raise ValidationError("Comparison proportions must be in (0, 1) and distinct from baseline.")

    solving_for = "Sample Size" if target_powers else "Power"
    rows: list[dict[str, Any]] = []

    if solving_for == "Power":
        assert sample_sizes is not None
        for n_val in sample_sizes:
            if n_val < 2:
                raise ValidationError("Sample size must be >= 2.")
            for eff in effects:
                pwr = _power_for_test(test_type, n_val, float(eff), alpha, stdev, baseline_proportion, n_levels)
                rows.append({"effect": float(eff), "sample_size": int(n_val), "power": float(pwr)})
    else:
        assert target_powers is not None
        for tp in target_powers:
            if not (alpha < tp < 0.9999):
                raise ValidationError(f"Target power ({tp}) must be between alpha ({alpha}) and 0.9999.")
            for eff in effects:
                # Binary search for smallest n in [2, 100000] achieving target power
                lo, hi = 2, 100000
                max_pwr = _power_for_test(test_type, hi, float(eff), alpha, stdev, baseline_proportion, n_levels)
                if max_pwr < tp:
                    raise ValidationError(
                        f"Required sample size exceeds 100,000 for effect={eff}, target power={tp}."
                    )
                while lo < hi:
                    mid = (lo + hi) // 2
                    if _power_for_test(test_type, mid, float(eff), alpha, stdev, baseline_proportion, n_levels) >= tp:
                        hi = mid
                    else:
                        lo = mid + 1
                actual_pwr = _power_for_test(test_type, lo, float(eff), alpha, stdev, baseline_proportion, n_levels)
                rows.append(
                    {
                        "effect": float(eff),
                        "target_power": float(tp),
                        "sample_size": int(lo),
                        "actual_power": float(actual_pwr),
                    }
                )

    # Power curve points for the first sample size across an effect grid
    ref_n = rows[0]["sample_size"]
    if test_type in ("1-Proportion", "2-Proportions"):
        assert baseline_proportion is not None
        p_lo = max(0.02, min(baseline_proportion, min(effects)) - 0.15)
        p_hi = min(0.98, max(baseline_proportion, max(effects)) + 0.15)
        grid = np.linspace(p_lo, p_hi, 45)
        curve = [
            {
                "effect": float(v),
                "power": float(alpha if abs(v - baseline_proportion) < 1e-6 else _power_for_test(test_type, ref_n, float(v), alpha, stdev, baseline_proportion, n_levels)),
            }
            for v in grid
        ]
    else:
        max_e = max(abs(e) for e in effects) * 1.5
        grid = np.linspace(0.0, max_e, 45)
        curve = [
            {
                "effect": float(v),
                "power": float(alpha if v == 0.0 else _power_for_test(test_type, ref_n, float(v), alpha, stdev, baseline_proportion, n_levels)),
            }
            for v in grid
        ]

    return {
        "test": f"Power & Sample Size: {test_type}",
        "test_type": test_type,
        "solving_for": solving_for,
        "alpha": alpha,
        "stdev": stdev,
        "baseline_proportion": baseline_proportion,
        "n_levels": n_levels,
        "rows": rows,
        "curve_sample_size": ref_n,
        "curve": curve,
    }
