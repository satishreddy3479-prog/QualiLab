# QualiLab Statistical & AI Validation Standard
Version: 1.0.0  
Status: Proposed standard; evidence must be created per module

## 1. Purpose
Define the evidence required before QualiLab can label a statistical calculation, AI skill, workflow, or feature validated.

## 2. Validation layers
### A. Software verification
- Input schema and type checks.
- Boundary conditions and error handling.
- Determinism where expected.
- API contract checks.
- Unit, integration and regression tests.
- Dependency and version checks.

### B. Numerical validation
Compare outputs against:
- Known analytical results.
- Approved reference examples.
- Independently implemented calculations.
- Trusted software under documented matching conventions.

Record comparison tolerances, precision, algorithm, and reason for tolerance.

### C. Statistical validation
Confirm:
- Method matches study objective/design.
- Assumptions and diagnostics are appropriate.
- Estimator and variance definitions are documented.
- Confidence intervals, tests and p-values are correctly defined.
- Edge cases and invalid use are handled.
- Interpretation is calibrated and not misleading.

### D. Data integrity validation
Test missingness, duplicates, invalid types, outliers, constant data, extreme values, row ordering, subgroup structure, censoring, category coding, and transformations as relevant.

### E. Visualization validation
Test chart data mapping, aggregation, axis units, labels, spec/control lines, confidence bands, legend, grouping, ordering, and export fidelity.

### F. AI validation
Test:
- Tool selection accuracy.
- Input argument correctness.
- Clarification behavior.
- No numerical hallucination.
- Result-grounded interpretation.
- Appropriate warnings.
- Prompt injection resistance.
- Offline/network failure handling.
- Tool failure honesty.
- Report grounding and traceability.

## 3. Validation evidence
Each module should have:
- Validation ID and module/skill ID.
- Version and environment.
- Reference source and reference values.
- Test data or reproducible fixture.
- Expected results and tolerances.
- Actual results.
- Pass/fail.
- Reviewer and date.
- Known limitations.
- Change impact analysis.

## 4. Cross-software comparison
When comparing against another package, document:
- Software and version.
- Analysis method.
- Defaults and options.
- Data preprocessing.
- Missing data handling.
- Distribution/estimator choices.
- CI method and confidence level.
- Subgroup definition.
- Rounding.
- Any convention differences.

A mismatch is investigated, not automatically treated as a defect in either package.

## 5. Validation status
- `DRAFT`: validation plan not complete.
- `REVIEW`: ready for technical/statistical review.
- `TESTING`: evidence is being collected.
- `VALIDATED`: approved evidence demonstrates fitness for defined scope.
- `PRODUCTION`: released for use under documented scope.
- `DEPRECATED`: replaced or no longer recommended.
- `DISABLED`: blocked from use.

## 6. Test design
Use:
- Typical valid cases.
- Small and large samples.
- Boundary cases.
- Missing and malformed inputs.
- Constant/zero variance.
- Sparse counts and zero denominators.
- Unequal groups and unbalanced designs.
- Extreme values.
- Alternative supported configurations.
- Known failures/unsupported scenarios.
- Randomized tests where appropriate with controlled seeds.
- Regression fixtures from previous releases.

## 7. Release gates
Do not promote to production unless:
- Required tests pass.
- Statistical review is complete.
- Reference evidence is archived.
- API/schema compatibility is reviewed.
- AI prompts/tool contracts are tested.
- Limitations are documented.
- Version and changelog are updated.
- Reviewer approval is recorded.

## 8. Change control
Changes to formula, estimator, method defaults, subgroup logic, acceptance criteria, distribution fitting, or interpretation rules require impact assessment and regression tests. AI prompt changes that affect method selection or interpretation require skill-level tests.

## 9. Validation report template
### Identification
- Module/Skill:
- Version:
- Validation ID:
- Environment:
- Reviewer:

### Scope
- Supported use:
- Unsupported use:
- Methods/defaults:

### Evidence
| Test | Reference | Expected | Actual | Tolerance | Status |
|---|---|---|---|---|---|

### Findings
- Deviations:
- Limitations:
- Risks:

### Decision
- Status:
- Approval:
- Date:
