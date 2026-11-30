"""NIST Statistical Reference Datasets (StRD) runner for stat_engine.

Each certified value is scored by the log relative error (LRE), roughly the number of correct
significant digits (capped at 15). A dataset passes when its worst LRE reaches the threshold for
its NIST difficulty level. Data files: tests/data/strd (copied unchanged from
https://www.itl.nist.gov/div898/strd/).

SmLs07-09 hold values such as 1000000000000.4 that cannot be stored exactly in binary floating
point; any double-precision program is limited to about 4 correct digits against their certified
values, so their threshold is 3.5.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from pathlib import Path

from stat_engine.descriptive.stats import compute_descriptive_stats
from stat_engine.hypothesis.tests import one_way_anova
from stat_engine.regression.linear import fit_linear_regression

DATA_DIR = Path(__file__).resolve().parent / "data" / "strd"

UNIVARIATE = ["PiDigits", "Lottery", "Lew", "Mavro", "Michelso", "NumAcc1", "NumAcc2", "NumAcc3", "NumAcc4"]
ANOVA = ["SiRstv", "SmLs01", "SmLs02", "SmLs03", "AtmWtAg", "SmLs04", "SmLs05", "SmLs06", "SmLs07", "SmLs08", "SmLs09"]
# dataset -> (polynomial degree or None for all columns, model has a constant)
LINEAR = {
    "Norris": (1, True), "Pontius": (2, True), "NoInt1": (1, False), "NoInt2": (1, False), "Filip": (10, True),
    "Longley": (None, True), "Wampler1": (5, True), "Wampler2": (5, True), "Wampler3": (5, True),
    "Wampler4": (5, True), "Wampler5": (5, True),
}
THRESHOLD = {"Lower": 9.0, "Average": 8.0, "Higher": 6.0}
REPRESENTATION_LIMITED = {"SmLs07": 3.5, "SmLs08": 3.5, "SmLs09": 3.5}


@dataclass
class DatasetResult:
    name: str
    group: str
    difficulty: str
    threshold: float
    values: dict[str, float] = field(default_factory=dict)  # metric -> LRE
    error: str | None = None

    @property
    def min_lre(self) -> float:
        return min(self.values.values()) if self.values else 0.0

    @property
    def passed(self) -> bool:
        return self.error is None and bool(self.values) and self.min_lre >= self.threshold


def lre(est: float | None, cert: float) -> float:
    if est is None or not math.isfinite(est):
        return 0.0
    if est == cert:
        return 15.0
    rel = abs(est - cert) / (abs(cert) if cert != 0 else 1.0)
    return max(0.0, min(15.0, -math.log10(rel)))


def _lines(name: str) -> list[str]:
    return (DATA_DIR / f"{name}.dat").read_text(encoding="utf-8", errors="replace").splitlines()


def _difficulty(lines: list[str]) -> str:
    m = re.search(r"(Lower|Average|Higher) Level of Difficulty", "\n".join(lines))
    return m.group(1) if m else "Lower"


def _data_rows(lines: list[str]) -> list[list[float]]:
    start = max(k for k, line in enumerate(lines) if line.strip().startswith("Data:"))
    rows = []
    for line in lines[start + 1:]:
        parts = line.split()
        if not parts:
            continue
        try:
            rows.append([float(x) for x in parts])
        except ValueError:
            continue
    return rows


def _result(name: str, group: str, lines: list[str]) -> DatasetResult:
    diff = _difficulty(lines)
    thr = REPRESENTATION_LIMITED.get(name, THRESHOLD[diff])
    return DatasetResult(name, group, diff, thr)


def run_univariate(name: str) -> DatasetResult:
    lines = _lines(name)
    res = _result(name, "Univariate", lines)
    txt = "\n".join(lines)
    mean_c = float(re.search(r"ybar:\s*([-0-9.E+]+)", txt).group(1))
    sd_c = float(re.search(r"\bs:\s*([-0-9.E+]+)", txt).group(1))
    y = [r[0] for r in _data_rows(lines)]
    try:
        d = compute_descriptive_stats(y, "y")
        res.values = {"mean": lre(d.mean, mean_c), "standard deviation": lre(d.stdev, sd_c)}
    except Exception as exc:  # pragma: no cover - reported as a failure
        res.error = repr(exc)
    return res


def run_anova(name: str) -> DatasetResult:
    lines = _lines(name)
    res = _result(name, "One-way ANOVA", lines)
    btw = next(line for line in lines if line.strip().startswith("Between")).split()
    wit = next(line for line in lines if line.strip().startswith("Within")).split()
    rows = _data_rows(lines)
    try:
        a = one_way_anova([r[1] for r in rows], [str(int(r[0])) for r in rows])
        t = {r["source"]: r for r in a["anova_table"]}
        f, e = t["Factor"], t["Error"]
        res.values = {
            "SS between": lre(f["ss"], float(btw[-3])), "MS between": lre(f["ms"], float(btw[-2])),
            "F": lre(f["f_value"], float(btw[-1])),
            "SS within": lre(e["ss"], float(wit[-2])), "MS within": lre(e["ms"], float(wit[-1])),
        }
    except Exception as exc:  # pragma: no cover
        res.error = repr(exc)
    return res


def run_linear(name: str) -> DatasetResult:
    lines = _lines(name)
    res = _result(name, "Linear regression", lines)
    deg, const = LINEAR[name]
    cert = []
    for line in lines:
        m = re.match(r"\s*B(\d+)\s+([-0-9.E+e]+)\s+([-0-9.E+e]+)", line)
        if m:
            cert.append((float(m.group(2)), float(m.group(3))))
    txt = "\n".join(lines)
    rsd_c = float(re.search(r"Standard Deviation\s+([-0-9.E+e]+)", txt.split("Residual")[1]).group(1))
    r2_c = float(re.search(r"R-Squared\s+([-0-9.E+e]+)", txt).group(1))
    rows = _data_rows(lines)
    y = [r[0] for r in rows]
    if deg is None:
        x = [[r[k] for r in rows] for k in range(1, len(rows[0]))]
    else:
        x = [[r[1] ** p for r in rows] for p in range(1, deg + 1)]
    try:
        fit = fit_linear_regression(y, x, predictor_names=[f"x{k + 1}" for k in range(len(x))], fit_intercept=const)
        co = fit["coefficients"]
        res.values = {
            "coefficients": min(lre(c["coef"], b) for c, (b, _) in zip(co, cert)),
            "SE of coefficients": min(lre(c["se_coef"], s) for c, (_, s) in zip(co, cert)),
            "residual SD": lre(fit["model_summary"]["s"], rsd_c),
            "R-squared": lre(fit["model_summary"]["r_sq"] / 100.0, r2_c),
        }
    except Exception as exc:
        res.error = repr(exc)
    return res


def run_all() -> list[DatasetResult]:
    return [run_univariate(n) for n in UNIVARIATE] + [run_anova(n) for n in ANOVA] + [run_linear(n) for n in LINEAR]


def summary(results: list[DatasetResult]) -> dict:
    return {
        "datasets_passed": sum(r.passed for r in results),
        "datasets_total": len(results),
        "certified_values": sum(len(r.values) for r in results),
        "groups": sorted({r.group for r in results}),
        "results": [
            {"dataset": r.name, "group": r.group, "difficulty": r.difficulty, "threshold": r.threshold,
             "min_lre": round(r.min_lre, 1), "passed": r.passed, "error": r.error}
            for r in results
        ],
    }


if __name__ == "__main__":
    rs = run_all()
    for r in rs:
        print(f"{'PASS' if r.passed else 'FAIL'}  {r.group:18s} {r.name:9s} {r.difficulty:8s} min LRE {r.min_lre:5.1f} (need {r.threshold})"
              + (f"  {r.error}" if r.error else ""))
    s = summary(rs)
    print(f"Total: {s['datasets_total']} datasets, {s['datasets_passed']} PASSED, {s['datasets_total'] - s['datasets_passed']} FAILED")
