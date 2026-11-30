---
name: qualilab-numerical-accuracy
description: >-
  Numerical-accuracy rules for QualiLab's statistics engine and how to measure accuracy with the NIST
  Statistical Reference Datasets (StRD) using LRE scores. Activate when writing or changing
  regression, ANOVA, variance or sum-of-squares code, adding a NIST dataset, or investigating a
  precision problem.
---

# Numerical accuracy and NIST StRD

## Measure it: LRE
The log relative error, LRE = −log₁₀(|estimate − certified| / |certified|), capped at 15, is roughly the number of correct significant digits. `tests/nist_strd_runner.py` scores every certified value. A dataset passes when its **worst** LRE reaches the threshold for its NIST difficulty:

| Difficulty | Threshold |
|---|---|
| Lower | 9 |
| Average | 8 |
| Higher | 6 |
| SmLs07–09 | 3.5 (their values, like 1000000000000.4, cannot be stored exactly in binary; about 4 digits is the ceiling for any double-precision program) |

Current coverage: 9 univariate, 11 one-way ANOVA and 11 linear-regression datasets (31). Data: `tests/data/strd/*.dat`, unchanged copies from https://www.itl.nist.gov/div898/strd/.

```powershell
.\.venv\Scripts\python.exe tests\nist_strd_runner.py
```
```powershell
.\.venv\Scripts\python.exe -m pytest tests\test_nist_strd.py -q
```

**Never lower a threshold to make a dataset pass.** Fix the algorithm.

## Algorithms that keep digits
1. **Mean and SD:** NumPy's pairwise summation is fine for typical data. For long or large-offset series, shift by a central value (e.g. the median) before summing squares.
2. **ANOVA sums of squares:** compute on `a - shift` with `shift = median(all values)`. See `one_way_anova` in `stat_engine/hypothesis/tests.py`. Apply the same pattern in GLM, nested and balanced ANOVA.
3. **Least squares:**
   - Scale columns to unit norm.
   - Test rank on the **scaled** matrix (`np.linalg.matrix_rank` on unscaled polynomial columns falsely reports collinearity).
   - QR solve, then one refinement step: `beta += solve(R, Qᵀ(y − Xβ))`.
   - Never form XᵀX and invert it.
   - The reference is `_solve_wls_stats` in `stat_engine/regression/linear.py`.
4. **R² without a constant:** use the uncorrected total SS (Σy²); NIST NoInt1/NoInt2 certify this.
5. **Probabilities:** use `scipy.stats` survival functions (`sf`, `isf`) for upper tails, not `1 - cdf`. This avoids cancellation for tiny p-values and PPM.
6. **Iterative fits (MLE, nonlinear):**
   - Check convergence flags and report non-convergence as a warning or `ValidationError`.
   - Never return the last iterate silently.
   - Try more than one start for nonlinear least squares.
7. **Comparisons with zero:** use a relative tolerance (e.g. `1e-12 * scale`), not `== 0.0`, except for genuinely exact cases.

## Adding a NIST dataset (e.g. nonlinear regression)
1. Copy the `.dat` file unchanged into `tests/data/strd/`.
2. Add a `run_<group>()` function to `tests/nist_strd_runner.py`. It parses the certified values from the file (never typed in by hand) and returns a `DatasetResult`.
3. Add a parametrized test to `tests/test_nist_strd.py`.
4. Nonlinear datasets: run both NIST starting values; both must converge to the certified solution.
5. Regenerate the validation manifest. The dataset count shown on reports updates automatically.

## Investigating a precision report
1. Reproduce with the smallest dataset.
2. Compute the answer independently (exact rational arithmetic with `fractions.Fraction`, or `mpmath` at 50 digits), so you know whether the input or the algorithm loses digits.
3. Fix the algorithm. Add the case as a test with the independently computed expected value.
