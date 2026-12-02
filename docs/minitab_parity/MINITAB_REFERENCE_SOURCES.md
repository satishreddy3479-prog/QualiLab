# Minitab Reference Documentation Sources

- **Target Reference Standard:** Minitab Statistical Software (Current Online Documentation — Minitab 22 Era)
- **Baseline Root URL:** `https://support.minitab.com/en-us/minitab/help-and-how-to/`
- **Date Reviewed:** `2026-12-02`
- **Live Verification Checked:** Verified via `support.minitab.com` documentation searches on `2026-12-02` covering `Stat` menus (`Basic Statistics`, `Regression`, `ANOVA`, `DOE`, `Control Charts`, `Quality Tools`, `Reliability / Survival`) and `Graph > Probability Plot` distribution options. Where subdialog options are not independently verified against Minitab 22 help text, they are conservatively marked unimplemented/`PARTIAL` rather than guessed.

> All terminology, menu hierarchies, parameterization, estimator conventions, and graph controls in QualiLab are independently authored to match mathematical/statistical specifications without copying proprietary Minitab branding, UI icons, or copyrighted help text.

## Category Reference Index

| Domain | Reference Section | Key Parity Verification Points |
|---|---|---|
| Calculations & Probability Distributions | `calculations-data-generation-and-matrices/probability-distributions/` | 24 Calc distributions (`Discrete`, `Integer`, `Loglogistic` loc/scale/threshold, `Noncentrality`, `trials` vs `nonevents`), Discrete ICDF reporting both lower `P(X<=x) <= p` and upper `P(X<=x) >= p` bounds |
| Basic Statistics | `statistical-modeling/basic-statistics/` | Descriptive (N, N*, Mean, SE Mean, StDev, Min, Q1, Median, Q3, Max; IQR/Skew/Kurt; Hist/Individual/Boxplot), Graphical Summary (single + BY groups), 1-Sample Z/t, 2-Sample t (Welch default vs pooled, stacked/unstacked/summarized), Paired t, 1/2-Proportion, 1/2 Poisson Rate, 1/2 Variances, Correlation (Pearson/Spearman/Covariance, listwise/pairwise), Normality (AD/SW/RJ/KS/Lilliefors/D'Agostino), Grubbs, Poisson GOF |
| Regression | `statistical-modeling/regression/` | Fitted Line Plot, Multiple OLS (categoricals, ref levels, interactions, VIF, PRESS, Box-Cox, Stepwise, WLS, Predict endpoint), Orthogonal (Deming), PLS, Binary/Ordinal/Nominal Logistic (Logit/Probit/Cloglog, Deviance/Pearson/H-L), Poisson Regression |
| ANOVA | `statistical-modeling/anova/` | One-Way (Tukey/Fisher/Dunnett/Games-Howell/Hsu MCB, Welch ANOVA, Interval Plot + 4-in-1 Residuals), Two-Way Balanced/Additive, GLM (Type III Adj SS), Fully Nested ANOVA, MANOVA (Wilks/Pillai/Lawley-Hotelling/Roy), Test for Equal Variances (Multiple Comparisons vs Bartlett + Interval Plot) |
| Design of Experiments (DOE) | `statistical-modeling/doe/` | 2-Level Factorial & Fractional, CCD & Box-Behnken RSM, Taguchi Orthogonal Arrays (`L4`, `L8`, `L9`, `L12`, `L16`, `L18`, `L27`, `L32`) & S/N Ratios (Main Effects plots + Optimal prediction), Mixture (Simplex-Centroid/Lattice + Scheffé CIs + Residual plots), D-Optimal Constrained Designs |
| Control Charts | `quality-and-process-improvement/control-charts/` | I-MR (Avg MR, Med MR, MSSD, Stages, Omit points, Box-Cox, 8 Nelson tests w/ custom K), Xbar-R / Xbar-S (Rbar, Sbar, Pooled, Across-rows, Box-Cox), P/NP/C/U & Laney P'/U', EWMA, CUSUM, Rare Event (G/T), Hotelling T² |
| Quality Tools & Capability / MSA | `quality-and-process-improvement/quality-tools/`, `measurement-systems-analysis/` | Run Chart, Pareto Chart (BY variables, Combine after %), Individual Dist ID, Normal/Nonnormal/Sixpack Capability (Z.Bench, Within/Overall sigma, Box-Cox/Johnson), Tolerance Intervals (+ Histogram), Acceptance Sampling (Producer/Consumer risk, ATI), Type 1 Gage, Linearity & Bias (+ Fit plot & CIs), Crossed & Nested Gage R&R, Attribute Agreement (+ Clopper-Pearson CIs) |
| Reliability / Survival | `statistical-modeling/reliability/` | Weibull Right-Censored MLE, Warranty (confidence prediction CIs & cumulative curve), Accelerated Life Testing (Arrhenius/Power/Linear), Regression with Life Data, Cox PH (Breslow/Efron), Probit Analysis (Fieller fiducial CIs + dose-response plot) |
| Multivariate & Time Series | `statistical-modeling/multivariate/`, `time-series/` | PCA, Factor Analysis (PC/ML, Varimax/Quartimax), Variable Clustering (+ Dendrogram), K-Means, LDA/QDA Discriminant, Correspondence Analysis (+ Biplot), Trend, Decomposition, MA, SES, DES, Winters, ACF/PACF, CCF, ADF, ARIMA/SARIMA |
| Tables, Nonparametrics, Equivalence & Power | `statistical-modeling/tables/`, `nonparametrics/`, `equivalence-tests/`, `power-and-sample-size/` | Tally, Chi-Square Association/GOF (+ Bar chart), 1-Sample Sign, 1-Sample Wilcoxon, Mann-Whitney, Kruskal-Wallis, Mood's Median (+ Interval plot), Friedman, Runs, 1/2/Paired/2x2-Crossover Equivalence (TOST + Interval Plot), Sample Size & Power |
| Graphs | `graphs/` | 26 Graph Builder charts across 6 groups, including 10-distribution Probability Plot Suite (`Normal`, `Weibull`, `3-P Weibull`, `Lognormal`, `Exponential`, `Gamma`, `Logistic`, `Loglogistic`, `SEV`, `LEV`) and 4-variation Probability Distribution Plot |

## Numerical Validation Benchmarks Cited in Repository
- **NIST StRD** (`tests/data/strd`): 31 datasets (Univariate, One-Way ANOVA, Linear Regression).
- **Hand-Calculated Reference Cases & Benchmarks** (`tests/test_reference_cases.py`, `tests/test_benchmarks.py`, `tests/test_stat_menu_complete.py`): Montgomery *Introduction to Statistical Quality Control*, ASTM E2587, AIAG MSA 4th Edition.
