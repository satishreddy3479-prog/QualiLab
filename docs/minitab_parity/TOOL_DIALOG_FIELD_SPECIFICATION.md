# Tool Dialog & Subdialog Field Specification

- **Audit Date:** `2026-12-02`
- **Registry Baseline:** `154` mapped features (`139 VALIDATED`, `15 PARTIAL`, `0 NEEDS_CORRECTION`)

## Architectural Trace Across Dialog Host Components

1. **Calc Workflow (`frontend/src/components/CalcToolDialog.tsx`)**:
   - Covers `Calculator...`, `Column Statistics...`, `Row Statistics...`, `Standardize...`, `Make Patterned Data` (4 variants), `Make Mesh Data...`, `Make Indicator Variables...`, `Set Base...`, `Sample From Columns...`, `Random Data` (26 distributions), `Resampling` (5 bootstrap/randomization modes), `Probability Distributions` (24 distributions with PDF/PMF, CDF, Inverse CDF, dual discrete bounds, decimal `precision`, and optional column storage), and `Matrices` (7 operations).
2. **Data & DOE Creation Dialog (`frontend/src/components/WorksheetToolDialog.tsx`)**:
   - Covers `Stack`, `Unstack`, `Sort`, `Multi-Level Sort`, `Subset`, `Split`, `Recode`, and DOE worksheet generators (`Factorial`, `RSM CCD/Box-Behnken`, `Taguchi L4/L8/L9/L12/L16/L18/L27/L32`, `Mixture Simplex-Centroid/Lattice`, `D-Optimal`).
3. **Core & Expanded Stat Dialog Host (`frontend/src/components/AnalysisDialog.tsx` + `SubDialogModal.tsx` + `ExpandedToolPanels.tsx` + `toolSubdialogs.ts`)**:
   - `TOOL_SUBDIALOG_MAP` defines subdialog buttons, defaults, and `storageOptions` across `12` `SubDialogKey` tabs (`statistics`, `options`, `estimate`, `transform`, `comparisons`, `terms`, `stepwise`, `graphs`, `tests`, `stages`, `storage`, `chart_options`).
   - `AnalysisDialog.tsx` computes `effectiveSubState` (`merged = { ...subState, ...extra }`), forwards it to `ExpandedToolPanels` (`subState: effectiveSubState`), syncs string fields bidirectionally via `applySubState` / `syncKeys`, and runs `extractStorageColumns` (`frontend/src/utils/worksheetStorage.ts`) to store fitted values, residuals, control limits, S/N ratios, means, coordinates, and scores into the active worksheet.
   - Remaining unimplemented UI sub-options (15 `PARTIAL` items): Calculator lag/date/text function browser (`CALC-01`), global server RNG stream (`CALC-12`), interval recode rules (`DATA-06`), secondary Histogram/Boxplot/Individual plot toggles on 1-sample/2-sample hypothesis & nonparametric cards (`STAT-03`..`STAT-06`, `STAT-11`, `STAT-25`, `STAT-89`..`STAT-91`), interactive Regression Predict modal (`STAT-18`), GLM random factors/internal Tukey (`STAT-27`), and MANOVA custom contrasts (`STAT-29`).

## Subdialog & Feature Matrix (Live Code Verification)

| Feature ID | QualiLab Menu Path | Dialog Host | Subdialog Buttons / Controls | Storage Keys | Status |
|---|---|---|---|---|---|
| `CALC-01` | Calc > Calculator... | `App.tsx` | Embedded inside CalcToolDialog | Target worksheet column | `PARTIAL` |
| `CALC-02` | Calc > Column Statistics... | `App.tsx` | Embedded inside CalcToolDialog | Session summary or constant | `VALIDATED` |
| `CALC-03` | Calc > Row Statistics... | `App.tsx` | Embedded inside CalcToolDialog | Store result in new column | `VALIDATED` |
| `CALC-04` | Calc > Standardize... | `App.tsx` | Embedded inside CalcToolDialog | Store standardized columns | `VALIDATED` |
| `CALC-05` | Calc > Make Patterned Data > Simple Set of Numbers... | `App.tsx` | Embedded inside CalcToolDialog | Store patterned column | `VALIDATED` |
| `CALC-06` | Calc > Make Patterned Data > Arbitrary Set of Numbers... | `App.tsx` | Embedded inside CalcToolDialog | Store patterned column | `VALIDATED` |
| `CALC-07` | Calc > Make Patterned Data > Text Values... | `App.tsx` | Embedded inside CalcToolDialog | Store patterned text column | `VALIDATED` |
| `CALC-08` | Calc > Make Patterned Data > Simple Set of Date/Time Values... | `App.tsx` | Embedded inside CalcToolDialog | Store date column | `VALIDATED` |
| `CALC-09` | Calc > Make Patterned Data > Arbitrary Set of Date/Time Values... | `App.tsx` | Embedded inside CalcToolDialog | Store date column | `VALIDATED` |
| `CALC-10` | Calc > Make Mesh Data... | `App.tsx` | Embedded inside CalcToolDialog | Stores paired X and Y columns | `VALIDATED` |
| `CALC-11` | Calc > Make Indicator Variables... | `App.tsx` | Embedded inside CalcToolDialog | Stores indicator columns in worksheet | `VALIDATED` |
| `CALC-12` | Calc > Set Base... | `App.tsx` | Embedded inside CalcToolDialog | None | `PARTIAL` |
| `CALC-13` | Calc > Random Data > Sample From Columns... | `App.tsx` | Embedded inside CalcToolDialog | Store sampled columns | `VALIDATED` |
| `CALC-14` | Calc > Random Data > [26 Distributions]... | `App.tsx` | Embedded inside CalcToolDialog | Store generated column(s) | `VALIDATED` |
| `CALC-15` | Calc > Resampling > Bootstrapping (1-Sample, 2-Sample) & Randomization Tests (1-Mean, 1-Prop, 2-Means) | `App.tsx` | Embedded inside CalcToolDialog | Session output card + optional column store | `VALIDATED` |
| `CALC-16` | Calc > Probability Distributions > [24 Distributions]... | `App.tsx` | Embedded inside CalcToolDialog | Session table (calc-output) or worksheet column storage | `VALIDATED` |
| `CALC-17` | Calc > Matrices > [Read/Import, Transpose, Invert, Define Constant, Diagonal, Eigen, Arithmetic] | `App.tsx` | Embedded inside CalcToolDialog | Store output matrix columns in worksheet | `VALIDATED` |
| `DATA-01` | Data > Stack > Stack Columns... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `VALIDATED` |
| `DATA-02` | Data > Unstack Columns... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `VALIDATED` |
| `DATA-03` | Data > Sort... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `VALIDATED` |
| `DATA-04` | Data > Subset Worksheet... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `VALIDATED` |
| `DATA-05` | Data > Split Worksheet... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `VALIDATED` |
| `DATA-06` | Data > Recode > To Numeric / Text... | `App.tsx` | Inline WorksheetToolDialog | New columns or new worksheet tab | `PARTIAL` |
| `STAT-01` | Stat > Basic Statistics > Display Descriptive Statistics... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-02` | Stat > Basic Statistics > Graphical Summary... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-03` | Stat > Basic Statistics > 1-Sample Z... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-04` | Stat > Basic Statistics > 1-Sample t... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-05` | Stat > Basic Statistics > 2-Sample t... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-06` | Stat > Basic Statistics > Paired t... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-07` | Stat > Basic Statistics > 1-Proportion... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-08` | Stat > Basic Statistics > 2-Proportions... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-09` | Stat > Basic Statistics > 1-Sample Poisson Rate... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-10` | Stat > Basic Statistics > 2-Sample Poisson Rate... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-11` | Stat > Basic Statistics > 1 Variance... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-12` | Stat > Basic Statistics > 2 Variances... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-13` | Stat > Basic Statistics > Correlation... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-14` | Stat > Basic Statistics > Normality Test (Probability Plot)... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-15` | Stat > Basic Statistics > Outlier Test (Grubbs')... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-16` | Stat > Basic Statistics > Goodness-of-Fit Test for Poisson... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-17` | Stat > Regression > Fitted Line Plot... | `App.tsx` | Options..., Graphs..., Storage... | fits, residuals, std_residuals | `VALIDATED` |
| `STAT-18` | Stat > Regression > Regression (Fit OLS Model / VIF)... | `App.tsx` | Terms..., Stepwise..., Options..., Graphs..., Storage... | fits, residuals, std_residuals, leverage, cook_distance | `PARTIAL` |
| `STAT-19` | Stat > Regression > Orthogonal Regression (Deming / TLS)... | `App.tsx` | Options..., Graphs..., Storage..., Fits, Residuals | fits, residuals | `VALIDATED` |
| `STAT-20` | Stat > Regression > Partial Least Squares (PLS)... | `App.tsx` | Options..., Graphs..., Storage..., Fits, Residuals, X-Scores | fits, residuals, x_scores | `VALIDATED` |
| `STAT-21` | Stat > Regression > Binary Logistic Regression... | `App.tsx` | Options..., Graphs..., Storage..., Event probabilities, Deviance residuals | event_prob, deviance_res | `VALIDATED` |
| `STAT-22` | Stat > Regression > Ordinal Logistic Regression... | `App.tsx` | Options..., Storage..., Estimated probabilities | cum_prob | `VALIDATED` |
| `STAT-23` | Stat > Regression > Nominal Logistic Regression... | `App.tsx` | Options..., Storage..., Predicted category | pred_class | `VALIDATED` |
| `STAT-24` | Stat > Regression > Poisson Regression... | `App.tsx` | Options..., Graphs..., Storage..., Fits (Predicted rate), Deviance residuals | fits, residuals | `VALIDATED` |
| `STAT-25` | Stat > ANOVA > One-Way ANOVA (Tukey)... | `App.tsx` | Options..., Comparisons..., Graphs..., Storage... | fits, residuals, std_residuals | `PARTIAL` |
| `STAT-26` | Stat > ANOVA > Two-Way ANOVA (Balanced)... | `App.tsx` | Options..., Graphs..., Storage... | fits, residuals, std_residuals | `VALIDATED` |
| `STAT-27` | Stat > ANOVA > General Linear Model (GLM Type III)... | `App.tsx` | Terms..., Options..., Graphs..., Storage... | fits, residuals, std_residuals | `PARTIAL` |
| `STAT-28` | Stat > ANOVA > Fully Nested ANOVA... | `App.tsx` | Options..., Graphs..., Storage... | fits, residuals, std_residuals | `VALIDATED` |
| `STAT-29` | Stat > ANOVA > General MANOVA (Wilks / Pillai)... | `App.tsx` | Terms..., Options..., Storage... | residuals | `PARTIAL` |
| `STAT-30` | Stat > ANOVA > Test for Equal Variances... | `App.tsx` | Options..., Graphs..., Storage..., Standard deviations, Variances | stdevs, variances | `VALIDATED` |
| `STAT-31` | Stat > DOE > Create 2-Level Factorial / Fractional Design... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-32` | Stat > DOE > Create Response Surface Design (CCD/BB)... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-33` | Stat > DOE > Analyze Factorial / RSM & Optimizer... | `App.tsx` | Terms..., Stepwise..., Options..., Graphs..., Storage... | fits, residuals, std_residuals, leverage, cook_distance | `VALIDATED` |
| `STAT-34` | Stat > DOE > Create Taguchi Orthogonal Array... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-35` | Stat > DOE > Analyze Taguchi Design (S/N Ratio)... | `App.tsx` | Options..., Graphs..., Storage..., Signal-to-Noise Ratios, Response Means | snr, means | `VALIDATED` |
| `STAT-36` | Stat > DOE > Create Mixture Design (Simplex)... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-37` | Stat > DOE > Analyze Mixture Design (Scheffé)... | `App.tsx` | Terms..., Options..., Graphs..., Storage... | fits, residuals, std_residuals | `VALIDATED` |
| `STAT-38` | Stat > DOE > Create Constrained D-Optimal Design... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-39` | Stat > Control Charts > Xbar-R Chart... | `App.tsx` | Xbar-R Options..., Transform (Box-Cox) | ppoi, cenl, ucl, lcl, disp, sigma, tfail | `VALIDATED` |
| `STAT-40` | Stat > Control Charts > Xbar-S Chart... | `App.tsx` | Xbar-S Options..., Transform (Box-Cox) | ppoi, cenl, ucl, lcl, disp, sigma, tfail | `VALIDATED` |
| `STAT-41` | Stat > Control Charts > I-MR Chart... | `App.tsx` | I-MR Options..., Transform (Box-Cox) | ppoi, cenl, ucl, lcl, disp, sigma, tfail | `VALIDATED` |
| `STAT-42` | Stat > Control Charts > P Chart... | `App.tsx` | P Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-43` | Stat > Control Charts > NP Chart... | `App.tsx` | NP Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-44` | Stat > Control Charts > C Chart... | `App.tsx` | C Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-45` | Stat > Control Charts > U Chart... | `App.tsx` | U Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-46` | Stat > Control Charts > Laney P' / U' Chart... | `App.tsx` | Laney Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-47` | Stat > Control Charts > EWMA Chart... | `App.tsx` | EWMA Options..., EWMA plotted values, Center line, Upper control limits, Lower control limits, Out-of-control flags | ewma, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-48` | Stat > Control Charts > CUSUM Chart... | `App.tsx` | CUSUM Options..., Upper CUSUM (C+), Lower CUSUM (-C-), Out-of-control flags | c_plus, c_minus, tfail | `VALIDATED` |
| `STAT-49` | Stat > Control Charts > Rare Event Chart (G / T)... | `App.tsx` | G/T Chart Options... | ppoi, cenl, ucl, lcl, tfail | `VALIDATED` |
| `STAT-50` | Stat > Control Charts > Hotelling T² Multivariate Chart... | `App.tsx` | Hotelling T² Options..., T² values, Upper control limit, Out-of-control flags | t2val, ucl, tfail | `VALIDATED` |
| `STAT-51` | Stat > Quality Tools > Run Chart... | `App.tsx` | Options..., Storage..., Subgroup Medians / Means | run_vals | `VALIDATED` |
| `STAT-52` | Stat > Quality Tools > Pareto Chart... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-53` | Stat > Quality Tools > Individual Distribution Identification... | `App.tsx` | Options..., Graphs..., Storage..., Optimal Box-Cox Lambda | boxcox_lambda | `VALIDATED` |
| `STAT-54` | Stat > Quality Tools > Capability Analysis (Normal)... | `App.tsx` | Transform..., Estimate..., Options..., Storage... | cp, cpk, pp, ppk, cpm, mean, sigma_within, sigma_overall, ppm_total, transformed | `VALIDATED` |
| `STAT-55` | Stat > Quality Tools > Capability Analysis (Nonnormal)... | `App.tsx` | Options..., Storage..., Pp, Ppk, Expected Overall PPM, Transformed data (Box-Cox) | pp, ppk, ppm_total, transformed | `VALIDATED` |
| `STAT-56` | Stat > Quality Tools > Capability Sixpack (Normal)... | `App.tsx` | Transform..., Estimate..., Options..., Tests..., Storage... | cp, cpk, pp, ppk, cpm, mean, sigma_within, sigma_overall, ppm_total, transformed | `VALIDATED` |
| `STAT-57` | Stat > Quality Tools > Tolerance Intervals (Normal/Nonnormal)... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-58` | Stat > Quality Tools > Type 1 Gage Study... | `App.tsx` | Options..., Storage..., Cg index, Cgk index | cg, cgk | `VALIDATED` |
| `STAT-59` | Stat > Quality Tools > Gage Linearity and Bias Study... | `App.tsx` | Options..., Storage..., Average Bias by Reference | bias_values | `VALIDATED` |
| `STAT-60` | Stat > Quality Tools > Gage R&R Study (Crossed ANOVA)... | `App.tsx` | Options..., Graphs..., Storage..., Total Gage R&R %StudyVar, Number of Distinct Categories | study_var, ndc | `VALIDATED` |
| `STAT-61` | Stat > Quality Tools > Gage R&R Study (Nested ANOVA)... | `App.tsx` | Options..., Storage..., Total Gage R&R %StudyVar | study_var | `VALIDATED` |
| `STAT-62` | Stat > Quality Tools > Attribute Agreement Analysis... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-63` | Stat > Quality Tools > Acceptance Sampling by Attributes... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-64` | Stat > Reliability/Survival > Distribution Analysis (Weibull Right-Censored)... | `App.tsx` | Estimate..., Options..., Graphs..., Storage..., Failure times (KM), Survival probabilities | surv_times, survival | `VALIDATED` |
| `STAT-65` | Stat > Reliability/Survival > Warranty Analysis... | `App.tsx` | Estimate..., Options..., Graphs..., Storage..., Expected Failures per Period, Cumulative Failures | pred_fails, cum_fails | `VALIDATED` |
| `STAT-66` | Stat > Reliability/Survival > Accelerated Life Testing... | `App.tsx` | Estimate..., Options..., Graphs..., Storage..., Fitted Life at Stress | fits | `VALIDATED` |
| `STAT-67` | Stat > Reliability/Survival > Regression with Life Data... | `App.tsx` | Estimate..., Options..., Graphs..., Storage..., Fitted Median Life | fits | `VALIDATED` |
| `STAT-68` | Stat > Reliability/Survival > Cox Regression... | `App.tsx` | Estimate..., Options..., Graphs..., Storage..., Hazard Ratios | hazard_ratios | `VALIDATED` |
| `STAT-69` | Stat > Reliability/Survival > Probit Analysis... | `App.tsx` | Options..., Graphs..., Storage..., Predicted probabilities | event_prob | `VALIDATED` |
| `STAT-70` | Stat > Multivariate > Principal Components... | `App.tsx` | Options..., Graphs..., Storage..., Principal Component Scores (PC1, PC2...), Eigenvalues | scores, eigenvalues | `VALIDATED` |
| `STAT-71` | Stat > Multivariate > Factor Analysis (PC / ML)... | `App.tsx` | Options..., Graphs..., Storage..., Factor Scores, Communalities | scores, communalities | `VALIDATED` |
| `STAT-72` | Stat > Multivariate > Cluster Variables (Hierarchical)... | `App.tsx` | Options..., Graphs..., Storage..., Variable Cluster ID | var_clusters | `VALIDATED` |
| `STAT-73` | Stat > Multivariate > Cluster K-Means... | `App.tsx` | Options..., Graphs..., Storage..., Cluster membership | clusters | `VALIDATED` |
| `STAT-74` | Stat > Multivariate > Discriminant Analysis (LDA / QDA)... | `App.tsx` | Options..., Graphs..., Storage..., Predicted groups | pred_group | `VALIDATED` |
| `STAT-75` | Stat > Multivariate > Simple Correspondence Analysis... | `App.tsx` | Options..., Graphs..., Storage..., Row Coordinates (Dim 1), Column Coordinates (Dim 1) | row_coords, col_coords | `VALIDATED` |
| `STAT-76` | Stat > Time Series > Trend Analysis... | `App.tsx` | Options..., Graphs..., Storage..., Fits, Residuals, Forecasts | fits, residuals, forecasts | `VALIDATED` |
| `STAT-77` | Stat > Time Series > Decomposition... | `App.tsx` | Options..., Graphs..., Storage..., Trend component, Seasonal indices, Seasonally adjusted, Irregular / Residuals | trend, seasonal, sadj, residuals | `VALIDATED` |
| `STAT-78` | Stat > Time Series > Moving Average... | `App.tsx` | Options..., Graphs..., Storage..., Moving averages (Fits), Residuals, Forecasts | fits, residuals, forecasts | `VALIDATED` |
| `STAT-79` | Stat > Time Series > Single Exp Smoothing... | `App.tsx` | Options..., Graphs..., Storage..., Smoothed Fits, Residuals, Forecasts | fits, residuals, forecasts | `VALIDATED` |
| `STAT-80` | Stat > Time Series > Double Exp Smoothing... | `App.tsx` | Options..., Graphs..., Storage..., Smoothed Fits, Residuals, Forecasts | fits, residuals, forecasts | `VALIDATED` |
| `STAT-81` | Stat > Time Series > Winters' Method... | `App.tsx` | Options..., Graphs..., Storage..., Smoothed Fits, Residuals, Forecasts | fits, residuals, forecasts | `VALIDATED` |
| `STAT-82` | Stat > Time Series > Autocorrelation & Partial Autocorrelation... | `App.tsx` | Options..., Storage..., ACF values, PACF values | acf, pacf | `VALIDATED` |
| `STAT-83` | Stat > Time Series > Cross Correlation (CCF)... | `App.tsx` | Options..., Storage..., Cross-correlations | ccf | `VALIDATED` |
| `STAT-84` | Stat > Time Series > Augmented Dickey-Fuller Test... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-85` | Stat > Time Series > ARIMA / SARIMA... | `App.tsx` | Options..., Graphs..., Storage..., Fits, Residuals, Forecasts, Lower 95% Forecast Limits, Upper 95% Forecast Limits | fits, residuals, forecasts, fclo, fchi | `VALIDATED` |
| `STAT-86` | Stat > Tables > Tally Individual Variables... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-87` | Stat > Tables > Chi-Square Test for Association... | `App.tsx` | Options..., Storage..., Pearson Chi-Square & P-Value | chi2_stats | `VALIDATED` |
| `STAT-88` | Stat > Tables > Chi-Square Goodness-of-Fit (One Variable)... | `App.tsx` | Options..., Graphs..., Storage..., Expected counts, Contribution to Chi-Sq | expected, contrib | `VALIDATED` |
| `STAT-89` | Stat > Nonparametrics > 1-Sample Sign... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-90` | Stat > Nonparametrics > 1-Sample Wilcoxon... | `App.tsx` | Inline controls | None | `PARTIAL` |
| `STAT-91` | Stat > Nonparametrics > Mann-Whitney... | `App.tsx` | Options..., Graphs... | None | `PARTIAL` |
| `STAT-92` | Stat > Nonparametrics > Kruskal-Wallis... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-93` | Stat > Nonparametrics > Mood's Median Test... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-94` | Stat > Nonparametrics > Friedman... | `App.tsx` | Inline controls | None | `VALIDATED` |
| `STAT-95` | Stat > Nonparametrics > Runs Test... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-96` | Stat > Equivalence Tests > 1-Sample... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-97` | Stat > Equivalence Tests > 2-Sample... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-98` | Stat > Equivalence Tests > Paired... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-99` | Stat > Equivalence Tests > 2x2 Crossover Design... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `STAT-100` | Stat > Power and Sample Size > Sample Size for Estimation... | `App.tsx` | Options... | None | `VALIDATED` |
| `STAT-101` | Stat > Power and Sample Size > Power & Sample Size (Z, t, Prop, ANOVA)... | `App.tsx` | Options..., Graphs... | None | `VALIDATED` |
| `GRAPH-01` | Graph > Scatter & Multivariate > Scatterplot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-02` | Graph > Scatter & Multivariate > Binned Scatterplot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-03` | Graph > Scatter & Multivariate > Matrix Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-04` | Graph > Scatter & Multivariate > Correlogram... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-05` | Graph > Scatter & Multivariate > Bubble Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-06` | Graph > Scatter & Multivariate > Marginal Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-07` | Graph > Distribution > Histogram... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-08` | Graph > Distribution > Dotplot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-09` | Graph > Distribution > Stem-and-Leaf... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-10` | Graph > Distribution > Probability Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-11` | Graph > Distribution > Empirical CDF... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-12` | Graph > Distribution > Probability Distribution Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-13` | Graph > Group Comparison > Boxplot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-14` | Graph > Group Comparison > Interval Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-15` | Graph > Group Comparison > Individual Value Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-16` | Graph > Group Comparison > Line Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-17` | Graph > Group Comparison > Parallel Coordinates Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-18` | Graph > Categorical & Matrix > Bar Chart... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-19` | Graph > Categorical & Matrix > Pareto Chart... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-20` | Graph > Categorical & Matrix > Heatmap... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-21` | Graph > Categorical & Matrix > Pie Chart... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-22` | Graph > Time Series > Time Series Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-23` | Graph > Time Series > Area Graph... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-24` | Graph > 3D & Surface > Contour Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-25` | Graph > 3D & Surface > 3D Scatterplot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `GRAPH-26` | Graph > 3D & Surface > 3D Surface Plot... | `App.tsx` | Plot Variation cards + Section 3 Data View & Plot Options + Gear Popover | Pin to Report Basket / HD PNG/SVG Export | `VALIDATED` |
| `SYS-01` | File > Import CSV / Excel... | `App.tsx` | ImportPreviewDialog, ExportDialog, StudyLockModal | .qlab, .xlsx, .csv, .docx, .pdf, .json | `VALIDATED` |
| `SYS-02` | File > Export Report (DOCX / XLSX / PDF)... | `App.tsx` | ImportPreviewDialog, ExportDialog, StudyLockModal | .qlab, .xlsx, .csv, .docx, .pdf, .json | `VALIDATED` |
| `SYS-03` | File > Save / Open Project (.qlab) | `App.tsx` | ImportPreviewDialog, ExportDialog, StudyLockModal | .qlab, .xlsx, .csv, .docx, .pdf, .json | `VALIDATED` |
| `SYS-04` | Help > IATF / QMS Validation Package... | `App.tsx` | ImportPreviewDialog, ExportDialog, StudyLockModal | .qlab, .xlsx, .csv, .docx, .pdf, .json | `VALIDATED` |
