"""Phase 4 Minitab Quality, SPC Diagnostic, EMP MSA, Variables Sampling & Reliability Growth parity."""

from __future__ import annotations

import math
from typing import Any, Sequence

import numpy as np
from scipy import stats

from stat_engine.core.validation import ValidationError


def _clean_nums(vals: Sequence[Any], name: str) -> list[float]:
    out: list[float] = []
    for raw in vals:
        s = "" if raw is None else str(raw).strip()
        if not s or s in ("*", "NA", "N/A"):
            continue
        v = float(s)
        if math.isfinite(v):
            out.append(v)
    if not out:
        raise ValidationError(f"Column '{name}' has no valid numeric observations.")
    return out


def compute_p_u_diagnostic(defects: Sequence[Any], sizes: Sequence[Any], mode: str = "p") -> dict[str, Any]:
    d = np.asarray(_clean_nums(defects, "Defects"), dtype=np.float64)
    n = np.asarray(_clean_nums(sizes, "Sizes"), dtype=np.float64)
    m = min(len(d), len(n))
    if m < 3:
        raise ValidationError("Diagnostic requires at least 3 subgroups.")
    d, n = d[:m], n[:m]
    if np.any(n <= 0) or np.any(d < 0):
        raise ValidationError("Subgroup sizes must be > 0 and defect counts >= 0.")

    if mode.lower() == "p":
        if np.any(d > n):
            raise ValidationError("Binomial defectives cannot exceed subgroup size.")
        p_bar = float(np.sum(d) / np.sum(n))
        p_i = d / n
        expected_sd = np.sqrt(np.maximum(p_bar * (1.0 - p_bar), 1e-12) / n)
        z_i = (p_i - p_bar) / expected_sd
    else:
        u_bar = float(np.sum(d) / np.sum(n))
        u_i = d / n
        expected_sd = np.sqrt(np.maximum(u_bar, 1e-12) / n)
        z_i = (u_i - u_bar) / expected_sd

    sigma_z = float(np.std(z_i, ddof=1))
    recommendation = "Use Laney P'/U' Chart (overdispersion detected)" if sigma_z > 1.25 else "Standard P/U Chart assumptions satisfied"
    return {
        "mode": mode.upper(),
        "subgroups": int(m),
        "observed_to_expected_ratio": round(sigma_z, 4),
        "overdispersed": bool(sigma_z > 1.25),
        "recommendation": recommendation,
    }


def compute_johnson_transform(values: Sequence[Any]) -> dict[str, Any]:
    x = np.asarray(_clean_nums(values, "Data"), dtype=np.float64)
    if len(x) < 8:
        raise ValidationError("Johnson Transformation requires at least 8 observations.")
    candidates: list[tuple[str, np.ndarray, dict[str, float]]] = []

    # SU family
    try:
        a, b, loc, scale = stats.johnsonsu.fit(x)
        z_su = a + b * np.arcsinh((x - loc) / max(scale, 1e-12))
        if np.all(np.isfinite(z_su)):
            candidates.append(("SU", z_su, {"gamma": float(a), "eta": float(b), "epsilon": float(loc), "lambda": float(scale)}))
    except Exception:
        pass

    # SB family
    try:
        a, b, loc, scale = stats.johnsonsb.fit(x)
        u = np.clip((x - loc) / max(scale, 1e-12), 1e-9, 1.0 - 1e-9)
        z_sb = a + b * np.log(u / (1.0 - u))
        if np.all(np.isfinite(z_sb)):
            candidates.append(("SB", z_sb, {"gamma": float(a), "eta": float(b), "epsilon": float(loc), "lambda": float(scale)}))
    except Exception:
        pass

    # SL (lognormal) if strictly positive after shift
    if np.min(x) > 0:
        z_sl = np.log(x)
        candidates.append(("SL", z_sl, {"epsilon": 0.0}))

    if not candidates:
        raise ValidationError("Could not fit a valid Johnson SU/SB/SL transformation.")

    best = None
    best_ad = float("inf")
    for fam, z, params in candidates:
        ad_res = stats.anderson(z, dist="norm")
        if float(ad_res.statistic) < best_ad:
            best_ad = float(ad_res.statistic)
            best = (fam, z, params, ad_res)

    fam, z_best, params, ad_res = best  # type: ignore[misc]
    return {
        "family": fam,
        "ad_statistic": round(float(ad_res.statistic), 4),
        "transformed_values": [round(float(v), 5) for v in z_best],
        "params": {k: round(v, 5) for k, v in params.items()},
    }


def compute_between_within_capability(
    subgroups: Sequence[Sequence[float]],
    lsl: float | None = None,
    usl: float | None = None,
) -> dict[str, Any]:
    if len(subgroups) < 2:
        raise ValidationError("Between/Within Capability requires at least 2 subgroups.")
    if lsl is None and usl is None:
        raise ValidationError("Provide at least one specification limit (LSL or USL).")
    arrs = [np.asarray(g, dtype=np.float64) for g in subgroups if len(g) >= 2]
    if len(arrs) < 2:
        raise ValidationError("Each subgroup needs at least 2 observations.")
    means = np.array([float(np.mean(g)) for g in arrs])
    mr_bar = float(np.mean(np.abs(np.diff(means))))
    sigma_between = mr_bar / 1.128  # d2 for m=2 consecutive subgroup means
    within_vars = [float(np.var(g, ddof=1)) for g in arrs]
    sigma_within = math.sqrt(max(0.0, float(np.mean(within_vars))))
    sigma_bw = math.sqrt(sigma_between ** 2 + sigma_within ** 2)
    all_vals = np.concatenate(arrs)
    mu = float(np.mean(all_vals))
    sigma_overall = float(np.std(all_vals, ddof=1))

    cp = (usl - lsl) / (6.0 * sigma_bw) if (lsl is not None and usl is not None and sigma_bw > 0) else None
    cpu = (usl - mu) / (3.0 * sigma_bw) if (usl is not None and sigma_bw > 0) else None
    cpl = (mu - lsl) / (3.0 * sigma_bw) if (lsl is not None and sigma_bw > 0) else None
    cpk = min([v for v in (cpu, cpl) if v is not None], default=None)
    pp = (usl - lsl) / (6.0 * sigma_overall) if (lsl is not None and usl is not None and sigma_overall > 0) else None
    ppu = (usl - mu) / (3.0 * sigma_overall) if (usl is not None and sigma_overall > 0) else None
    ppl = (mu - lsl) / (3.0 * sigma_overall) if (lsl is not None and sigma_overall > 0) else None
    ppk = min([v for v in (ppu, ppl) if v is not None], default=None)

    return {
        "n": int(len(all_vals)),
        "mean": round(mu, 5),
        "sigma_within": round(sigma_within, 5),
        "sigma_between": round(sigma_between, 5),
        "sigma_combined_bw": round(sigma_bw, 5),
        "sigma_overall": round(sigma_overall, 5),
        "cp": round(cp, 4) if cp is not None else None,
        "cpk": round(cpk, 4) if cpk is not None else None,
        "pp": round(pp, 4) if pp is not None else None,
        "ppk": round(ppk, 4) if ppk is not None else None,
    }


def compute_emp_crossed(
    parts: Sequence[Any],
    operators: Sequence[Any],
    measurements: Sequence[Any],
) -> dict[str, Any]:
    from stat_engine.msa.gage_rr import gage_rr_crossed_anova

    res = gage_rr_crossed_anova(
        _clean_nums(measurements, "Measurements"),
        [str(p) for p in parts],
        [str(o) for o in operators],
    )
    comp_map = {str(row.get("source", "")): float(row.get("var_comp", 0.0)) for row in res.get("components", [])}
    var_gage = comp_map.get("Total Gage R&R", 0.0)
    var_part = comp_map.get("Part-To-Part", 0.0)
    var_total = max(var_gage + var_part, 1e-12)
    icc = var_part / var_total
    attenuation = math.sqrt(max(0.0, icc))
    if icc >= 0.80:
        monitor_class = "First Class Monitor (ICC >= 0.80)"
    elif icc >= 0.50:
        monitor_class = "Second Class Monitor (0.50 <= ICC < 0.80)"
    elif icc >= 0.20:
        monitor_class = "Third Class Monitor (0.20 <= ICC < 0.50)"
    else:
        monitor_class = "Fourth Class Monitor (ICC < 0.20)"
    probable_error = 0.6745 * math.sqrt(max(0.0, var_gage))
    return {
        "icc": round(icc, 4),
        "attenuation_factor": round(attenuation, 4),
        "monitor_class": monitor_class,
        "probable_error": round(probable_error, 5),
        "var_gage": round(var_gage, 6),
        "var_part": round(var_part, 6),
    }


def compute_variables_sampling_plan(
    aql: float = 0.01,
    ltpd: float = 0.05,
    alpha: float = 0.05,
    beta: float = 0.10,
) -> dict[str, Any]:
    if not (0 < aql < ltpd < 0.5):
        raise ValidationError("Require 0 < AQL < LTPD < 0.5 (proportions).")
    z_aql = float(stats.norm.ppf(1.0 - aql))
    z_ltpd = float(stats.norm.ppf(1.0 - ltpd))
    z_alpha = float(stats.norm.ppf(1.0 - alpha))
    z_beta = float(stats.norm.ppf(1.0 - beta))
    k = (z_alpha * z_ltpd + z_beta * z_aql) / max(z_alpha + z_beta, 1e-12)
    n = math.ceil(((z_alpha + z_beta) / max(z_aql - z_ltpd, 1e-12)) ** 2 * (1.0 + (k ** 2) / 2.0))
    return {"sample_size_n": int(n), "k_critical": round(k, 4), "aql": aql, "ltpd": ltpd, "alpha": alpha, "beta": beta}


def compute_crow_amsaa(failure_times: Sequence[Any], end_time: float | None = None) -> dict[str, Any]:
    t = sorted(_clean_nums(failure_times, "Failure Times"))
    if len(t) < 2 or any(v <= 0 for v in t):
        raise ValidationError("Crow-AMSAA requires at least 2 positive failure times.")
    T = float(end_time) if end_time and end_time >= t[-1] else float(t[-1])
    n = len(t)
    denom = sum(math.log(T / ti) for ti in t)
    if denom <= 0:
        raise ValidationError("Invalid failure time span for Crow-AMSAA.")
    beta_hat = n / denom
    lam_hat = n / (T ** beta_hat)
    mtbf_cum = T / n
    mtbf_inst = 1.0 / (lam_hat * beta_hat * (T ** (beta_hat - 1.0)))
    return {
        "n_failures": n,
        "end_time": round(T, 4),
        "beta_shape": round(beta_hat, 4),
        "lambda_scale": round(lam_hat, 6),
        "mtbf_cumulative": round(mtbf_cum, 4),
        "mtbf_instantaneous": round(mtbf_inst, 4),
        "trend": "Improving (Reliability Growth)" if beta_hat < 1.0 else "Deteriorating (Wearout)" if beta_hat > 1.0 else "Constant Failure Rate",
    }
