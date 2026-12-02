# Graph Parity Specification

- **Audit Date:** `2026-12-02`
- **Official Baseline:** Minitab `Graph` menu & Distribution Overview documentation (`https://support.minitab.com/en-us/minitab/help-and-how-to/graphs/`)
- **Live Verification:** `frontend/src/utils/graphMenu.ts` (`26` registered charts across `6` groups; `GraphBuilderType` includes legacy `"line"` union string), `backend/graph_suite.py`, `frontend/src/utils/graphChartOptionBuilder.ts`, `frontend/src/components/GraphBuilderDialog.tsx`, `tests/test_graph_suite.py`, `tests/test_charts_and_graph_builder.py`, `tests/test_stat_menu_complete.py`.

## 1. Registered Graph Types Summary (`26` Graph Builder Types)

- `GraphBuilderDialog.tsx` and `App.tsx` read `GRAPH_MENU_GROUPS` (`26` distinct interactive chart workflows):
  - **Scatter & Multivariate (6):** `scatter`, `binned-scatter`, `matrix-plot`, `correlogram`, `bubble`, `marginal-plot`
  - **Distribution (6):** `histogram`, `dotplot`, `stem-and-leaf`, `probability-plot`, `ecdf`, `prob-dist`
  - **Group Comparison (5):** `boxplot`, `interval`, `individual-value`, `line-summary`, `parallel-coords`
  - **Categorical & Matrix (4):** `bar`, `pareto`, `heatmap`, `pie`
  - **Time Series (2):** `time-series`, `area-graph`
  - **3D & Surface (3):** `contour-plot`, `scatter-3d`, `surface-3d`
- Plus embedded analytical charts inside `SvgCharts.tsx` / `ResidualPlotsPanel.tsx` rendered by `OutputCard.tsx` & `ExpandedOutputViews.tsx` (`ControlChartSvg`, `CusumChartSvg`, `CapabilityHistogramMinitabSvg`, `NormalProbPlotSvg`, `GageRRSixPanelSvg`, `DoeParetoEffectsSvg`, `DoeMainEffectsSvg`, `TaguchiMainEffectsSvg`, `FittedLineChartSvg`, `TimeSeriesOverlaySvg`, `AcfBarSvg`, `PowerCurveSvg`, `WeibullSurvivalSvg`, `DendrogramSvg`, `CorrespondenceBiplotSvg`, `ChiSquareGofBarSvg`, `EquivalenceIntervalSvg`, `IndividualValuePlotSvg`, `GroupIntervalPlotSvg`).

## 2. Graph > Probability Distribution Plot Parity (`GRAPH-12`)

| Feature | Current QualiLab State | Minitab Reference Behavior | Status |
|---|---|---|---|
| Supported Distributions | `23` parametric/integer distributions (`Normal`, `t`, `Chi-square`, `F`, `Exponential`, `Weibull`, `Gamma`, `Lognormal`, `Beta`, `Uniform`, `Logistic`, `Loglogistic`, `Cauchy`, `Triangular`, `Laplace`, `SEV`, `LEV`, `Pareto`, `Rayleigh`, `Binomial`, `Poisson`, `Geometric`, `Negative Binomial`, `Hypergeometric`, `Integer`) via `build_probability_distribution` & `_resolve_plot_dist` (`backend/graph_suite.py`) | Parametric continuous & discrete distributions (arbitrary value/prob table `Discrete` resides in `Calc`) | `VALIDATED` |
| Variations | `prob-single` (View Single), `prob-shaded` (View Probability), `prob-vary` (Vary Parameters, up to 4 sets), `prob-two` (Two Distributions) | View Single, View Probability, Vary Parameters, Two Distributions | `VALIDATED` |
| Curve Mode | Supports both **PDF / PMF** and **CDF** (`curve_mode: 'pdf' | 'cdf'`) across all 4 variations | Supports PDF/PMF and CDF curves | `VALIDATED` |
| Shaded Regions & Bounds | Left Tail, Right Tail, Both Tails, Middle (by X cutoff or Probability); Automatic or Manual `[x_min, x_max]` bounds | Shaded Area by X or Probability + X-axis range controls | `VALIDATED` |
| Separation from Calc | Separate dialog in `GraphBuilderDialog.tsx`; does NOT mix `Calc` Input column / Input constant | Separate `Graph > Probability Distribution Plot` vs `Calc > Probability Distributions` | `VALIDATED` |

## 3. Graph > Probability Plot Parity (`GRAPH-10`)

- `compute_multi_probability_plot` (`backend/graph_suite.py`) + `/api/graph/probability-plot-suite` + `GraphBuilderDialog.tsx` (`probPlotDist`) supports all **`14`** Minitab continuous distributions:
  `normal`, `weibull`, `weibull_3p` (3-Parameter Weibull with threshold `< min(x)`), `lognormal`, `lognormal_3p` (3-Parameter Lognormal with bounded profile MLE threshold), `exponential`, `exponential_2p` (2-Parameter Exponential with adjusted threshold MLE), `gamma`, `gamma_3p` (3-Parameter Gamma with bounded profile MLE threshold), `logistic`, `loglogistic`, `loglogistic_3p` (3-Parameter Loglogistic with bounded profile MLE threshold), `smallest_extreme_value` (SEV), and `largest_extreme_value` (LEV) with Benard median ranks `(i - 0.3)/(n + 0.4)` and Beta order-statistic confidence bands (`VALIDATED`).

## 4. Complete Graph Inventory (`GRAPH_MENU_GROUPS`)

| Group | ID | Label | Variations | Backend Route (if any) | Frontend / Backend File |
|---|---|---|---|---|---|
| Scatter & Multivariate | `GRAPH-01` | Scatterplot... | Simple, With Groups, With Regression (Linear/Quad/Cubic/LOESS), Reg & Groups | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Scatter & Multivariate | `GRAPH-02` | Binned Scatterplot... | 2D density heatmap | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Scatter & Multivariate | `GRAPH-03` | Matrix Plot... | Simple / Grouped N×N matrix & Pearson r | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Scatter & Multivariate | `GRAPH-04` | Correlogram... | Correlation matrix with r, stars & clustering | `/api/graph/correlogram` | `backend/graph_suite.py` |
| Scatter & Multivariate | `GRAPH-05` | Bubble Plot... | Simple / Grouped X vs Y sized by 3rd numeric var | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Scatter & Multivariate | `GRAPH-06` | Marginal Plot... | Scatterplot + top X & right Y histograms | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Distribution | `GRAPH-07` | Histogram... | One/Multiple Y's • Simple / Grouped • Fit Curve | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Distribution | `GRAPH-08` | Dotplot... | One/Multiple Y's • Simple / With Groups (1–4 cols) | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Distribution | `GRAPH-09` | Stem-and-Leaf... | Visual bars + monospace depth table | `/api/graph/stem-and-leaf` | `backend/graph_suite.py` |
| Distribution | `GRAPH-10` | Probability Plot... | Single / Multiple Y's / Grouped + 10 dists + AD/KS | `/api/graph/probability-plot-suite` | `backend/graph_suite.py` |
| Distribution | `GRAPH-11` | Empirical CDF... | Single / Multiple Y's / Grouped ECDF + Normal CDF | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Distribution | `GRAPH-12` | Probability Distribution Plot... | Single / Shaded / Vary Params / Two Dists + PDF/CDF + X bounds | `/api/graph/probability-distribution` | `backend/graph_suite.py` |
| Group Comparison | `GRAPH-13` | Boxplot... | One/Multiple Y's • Simple / With Groups (1–4 cols) | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Group Comparison | `GRAPH-14` | Interval Plot... | One/Multiple Y's • Simple / Grouped 95% CI | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Group Comparison | `GRAPH-15` | Individual Value Plot... | One/Multiple Y's • Beeswarm + 1–4 Group Cols | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Group Comparison | `GRAPH-16` | Line Plot... | Mean / Median / Sum across X & Group levels | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Group Comparison | `GRAPH-17` | Parallel Coordinates Plot... | Multi-variable normalized/raw profiles | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Categorical & Matrix | `GRAPH-18` | Bar Chart... | Counts (Simple/Clustered/Stacked) or Table Values | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Categorical & Matrix | `GRAPH-19` | Pareto Chart... | Single or Multi-Pareto (BY Variable) + 95% Combine | `/api/graph/pareto` | `stat_engine/descriptive/stats.py` |
| Categorical & Matrix | `GRAPH-20` | Heatmap... | 2D matrix with Viridis / Coolwarm / Accent | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Categorical & Matrix | `GRAPH-21` | Pie Chart... | Counts of Unique Values or Values from a Table | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Time Series | `GRAPH-22` | Time Series Plot... | Simple / Multiple Y's / Grouped with DataZoom | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| Time Series | `GRAPH-23` | Area Graph... | Simple / Multiple Y's / Stacked cumulative area | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| 3D & Surface | `GRAPH-24` | Contour Plot... | Interpolated 2D (X, Y, Z) contour map | `/api/graph/contour-grid` | `backend/graph_suite.py` |
| 3D & Surface | `GRAPH-25` | 3D Scatterplot... | Interactive drag-to-rotate 3D scatter | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
| 3D & Surface | `GRAPH-26` | 3D Surface Plot... | Interactive drag-to-rotate shaded 3D mesh | `CLIENT_ECHARTS` | `graphChartOptionBuilder.ts` |
