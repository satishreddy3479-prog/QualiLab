# QualiLab Module Registry & Repository Audit
Version: 1.0.0  
Status: TEMPLATE — populate from actual repository

## Purpose
Inventory existing statistical modules and APIs. This document must not invent module names, paths, tool schemas, or validation claims.

## Audit rules
- Inspect actual source code, tests, API routers, and UI calls.
- Trace user-visible feature to backend endpoint/function and calculation implementation.
- Record actual default settings and method conventions.
- Identify validation tests and their evidence.
- Mark unknown items as `UNKNOWN`, not assumed.
- Preserve existing implementation; recommend changes only after audit.

## Registry columns
| Feature / Analysis | UI entry | Backend route/tool | Calculation module/path | Input schema | Output schema | Tests/evidence | Status | Notes |
|---|---|---|---|---|---|---|---|
| Descriptive Statistics | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Graphical Summary | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| 1-sample t-test | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Paired t-test | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| 2-sample t-test | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Proportion tests | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Normality / AD | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Outlier / Grubbs | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Chi-square | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Nonparametric tests | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Normal capability | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Nonnormal capability | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| I-MR | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Xbar-R | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Xbar-S | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Attribute control charts | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| EWMA / CUSUM | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Hotelling T² | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Crossed Gage R&R | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Nested Gage R&R | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Bias / linearity / stability | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Attribute agreement | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| OLS / polynomial / stepwise | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Logistic regression | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Deming / PLS | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| GLM / ANOVA | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| PCA / Factor / Clustering | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Factorial DOE | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| RSM / CCD / Box-Behnken | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Mixture DOE | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Reliability / Weibull | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Kaplan-Meier | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| ACF/PACF/ADF/ARIMA | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |
| Power / Sample Size | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Audit required |

## Status definitions
- `NOT_AUDITED`: not yet traced in source.
- `IMPLEMENTED`: code exists; correctness not established.
- `TESTED`: tests exist and pass; validation level not yet approved.
- `VALIDATED`: evidence reviewed and accepted against documented requirements.
- `PARTIAL`: feature exists but incomplete or unsupported cases remain.
- `BROKEN`: known defect.
- `DEPRECATED`: retained but no longer recommended.
- `UNKNOWN`: information not yet confirmed.

## Audit deliverables
1. Feature-to-code traceability.
2. Endpoint and tool schemas.
3. Calculation conventions and defaults.
4. Existing test inventory.
5. Known defects and gaps.
6. Validation evidence matrix.
7. AI tool registration recommendations.
8. Compatibility and risk assessment.
