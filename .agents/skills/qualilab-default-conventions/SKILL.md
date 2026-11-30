---
name: qualilab-default-conventions
description: >-
  The default estimators, constants and formulas QualiLab uses for SPC, capability, MSA, descriptive
  statistics, hypothesis tests and regression, matching widely used quality-software conventions.
  Activate when choosing a default, adding an option, writing method notes, or when a result differs
  from another statistics package.
---

# Default conventions

Users compare QualiLab with other quality statistics software and with textbooks. Defaults must match the common conventions below. A different choice is allowed only as a **non-default option**, labelled clearly, with a test.

## SPC
| Item | Default |
|---|---|
| I-MR within σ | MR̄ / d2(2), with d2(2) = 1.128. Options: median MR / 0.954, √MSSD / c4. |
| Xbar-R chart σ | R̄ / d2(n). Unequal n: weighted by (nᵢ−1). |
| Xbar-S chart σ | Pooled SD / c4(Σ(nᵢ−1)+1). Option: S̄ / c4. |
| Limits | ±3σ. Per-subgroup limits when sizes differ. |
| Tests | Nelson 1–8 (test 1 at 3σ; 9, 6, 14, 2-of-3 beyond 2σ, 4-of-5 beyond 1σ, 15, 8). Defaults are user-adjustable K values. |
| MR / R / S charts | Tests 1–4 only. |
| Constants | Use `stat_engine.core.constants` (d2, d3, d4, c4, c5). Do not hard-code. |

## Capability (normal)
| Item | Default |
|---|---|
| Within σ, subgroup size > 1 | **Pooled SD / c4(df+1)** (option: R̄/d2, S̄/c4). The chart shown is Xbar-R for n ≤ 8, Xbar-S above; this does not change σ. |
| Within σ, individuals | MR̄ / 1.128 |
| Overall σ | Plain sample SD (n−1). The unbiasing option affects within σ only. |
| Indices | Cp, Cpk, Pp, Ppk, Cpm (Cpm only with target and both limits). One-sided specs give only CPL/CPU/PPL/PPU and Cpk = the available one. |
| Expected PPM | Normal tail areas with within σ and with overall σ, reported separately. |
| Z.bench | Φ⁻¹(1 − total expected proportion out of spec) |
| CIs | Cp/Pp: χ². Cpk/Ppk: Bissell normal approximation. State the df used. |
| Rule | Never infer spec limits from data. Never use control limits as specs. |

## Capability (non-normal)
Percentile method: (USL − X₅₀)/(X₉₉.₈₆₅ − X₅₀) and (X₅₀ − LSL)/(X₅₀ − X₀.₁₃₅), from the fitted distribution (ISO 22514-2 style). Report the fitted parameters and goodness of fit.

## MSA
| Item | Default |
|---|---|
| Crossed Gage R&R | ANOVA method. Remove the Part×Operator interaction when its p-value > **0.05**. |
| Study variation | 6 × σ (option 5.15). %Contribution uses variances; %Study Var and %Tolerance use SDs. |
| Variance components | Negative estimates are set to 0, and the report says so. |
| ndc | ⌊1.41 × σ_part / σ_gage⌋ (minimum 1) |
| Acceptance | Do not hard-code verdicts. The 10% / 30% guidance (AIAG) is configurable and must be cited when shown. |

## Descriptive and tests
| Item | Default |
|---|---|
| Quartiles | (n+1)p method (NumPy `method="weibull"`) |
| SD | n−1 denominator |
| Normality | Anderson-Darling with the adjusted A² and its p-value; Ryan-Joiner and KS as options |
| 2-sample t | Welch (unequal variances) default; pooled as an option |
| Proportions | Exact (Clopper-Pearson) CI for one proportion |
| Variance tests | Bonett and Levene; F-test only under normality |
| α | 0.05 unless the user changes it |

## Regression and ANOVA
| Item | Default |
|---|---|
| Least squares | Column-scaled QR with one refinement step; refuse only true collinearity, with a helpful message |
| R² without a constant | Uses the **uncorrected** total SS (Σy²), as NIST certifies. A mixture model (components sum to 1) has an implicit constant and uses the corrected total. |
| Adjusted SS | Type III for GLM |
| One-way ANOVA | Sums of squares computed on shifted data |
| Multiple comparisons | Tukey (family α), Fisher, Dunnett vs control, Games-Howell |

## How to change a default
1. Cite the source (textbook section, standard clause, or the other package's documentation) in the method notes returned with the result.
2. Add a test with an independently computed expected value.
3. Update the matching dialog default in `frontend/src/utils/toolSubdialogs.ts` and `components/SubDialogModal.tsx` / `AnalysisDialog.tsx`, so the UI and API agree.
4. Update `METHOD_SPECS` in `stat_engine/core/validation_hash.py`, then regenerate the manifest.

## UI wording
Label options by method, not by product: "Pooled standard deviation (default)", not "<Product> default".
