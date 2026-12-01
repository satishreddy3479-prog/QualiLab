---
name: qualilab-normality-and-subtle-diagnostics
description: >-
  Authoritative standards and diagnostic workflow for normality testing, probability plots,
  subtle distribution departures, multimodality detection, and worm/detrended Q-Q plots.
  Activate whenever modifying normality tests, probability plots, Capability Sixpack probability
  panels, residual diagnostics, or interpreting distributional assumptions in QualiLab.
---

# Normality & Subtle-Departure Diagnostics

Distilled from NIST/SEMATECH e-Handbook (Section 1.3.3.21), Stephens (1974/1986), Ryan & Joiner (1976),
Shapiro & Wilk (1965), D'Agostino-Pearson (1973), Lilliefors (1967), Hartigan & Hartigan (1985),
and van Buuren & Fredriks (2001).

## Core Standards

1. **Plotting Positions & Fitted Line:**
   - Default plotting position uses Benard's median ranks: `p_i = (i - 0.3) / (n + 0.4)`, mapped via `z_i = Φ⁻¹(p_i)`.
   - Blom plotting positions `(i - 0.375) / (n + 0.25)` are reserved for the Ryan-Joiner normal-score correlation statistic.
   - The reference line must span `[0.1%, 99.9%]` (`z ∈ [-3.0902, +3.0902]`, or wider if observed ranks exceed those bounds), **not** clipped prematurely at `x_(1)` and `x_(n)`.

2. **Pointwise Confidence Bands:**
   - Compute exact Beta order-statistic pointwise bounds: `p_low = Beta⁻¹(α/2, i, n-i+1)` and `p_high = Beta⁻¹(1-α/2, i, n-i+1)`.
   - Bounds must be evaluated on the `n` matching rank coordinates `confidence_bands.z` and paired explicitly with `confidence_bands.z` in the frontend (never compare against `fit_line.z`).
   - Always render both the subtle confidence envelope and crisp upper/lower boundary curves. Flag observations outside the pointwise 95% bounds.

3. **Multi-Test Sensitivity Battery (Detecting Minor Variations):**
   No single normality test dominates every departure. Return the full diagnostic battery in `stat_engine/`:
   - **Anderson-Darling (`AD`, default):** Heavy tail sensitivity (Stephens 1986 piecewise `p_value`).
   - **Shapiro-Wilk (`W`):** Highest omnibus power for $N \le 5000$ across skew, kurtosis, and mild contamination.
   - **Ryan-Joiner (`RJ`):** Normal-score correlation on Blom ranks with sample-size critical values (`CV_0.10`, `CV_0.05`, `CV_0.01`).
   - **D'Agostino-Pearson `K²`:** Decomposes into Skewness `Z_g1` and Excess Kurtosis `Z_g2` to identify asymmetry vs heavy/light tails.
   - **Lilliefors (Corrected KS):** Parameter-estimated EDF check (replaces naive unadjusted KS conservation).
   - **Jarque-Bera (`JB`):** Large-sample moment check.
   - **Hartigan's Dip Test (`Dip`) + Sarle's Bimodality Coefficient (`BC`):** Detects symmetric bimodality / sub-population mixtures where skewness ≈ 0 and kurtosis fools moment tests (`BC > 5/9`).
   - **Discretization / Resolution Check:** Computes unique ratio and max tie run to expose gauge rounding steps.

4. **Detrended Normal / Worm Plot (10× Visual Sensitivity):**
   - Flatten the diagonal fit line via `Δz_i = (x_(i) - μ)/σ - z_i` with zero reference line and pointwise 95% CI funnel.
   - Interpret shapes directly: U-shape (skew), S-shape (kurtosis/tails), intercept shift (location), step staircases (measurement rounding), S/wave outside CI funnel (mixed distributions).

5. **Sample-Size Robustness Advisory:**
   - Small samples (`N < 30`): Formal tests have low power; rely heavily on Worm Plot + CI envelope inspection.
   - Large samples (`N > 300`): Formal tests reject trivial deviations; pair p-values with practical magnitude (`|g1|`, `|g2|`, and `% outside 95% CI`).

See [references/STATISTICAL_FOUNDATIONS.md](./references/STATISTICAL_FOUNDATIONS.md) for equations and test thresholds.
