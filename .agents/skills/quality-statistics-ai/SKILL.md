---
name: quality-statistics-ai
description: >-
  Governing framework and execution protocol for Quality Statistics & Quality Engineering AI skills
  (QS-SKILLS-001 v1.0.0). Activate when designing, selecting, validating, or executing statistical
  quality workflows (SPC, Process Capability, MSA/Gage R&R, Hypothesis Testing, ANOVA, Regression,
  DOE, Pareto, and Reliability) or authoring new skills for QualiLab Desktop.
---

# Quality Statistics & Quality Engineering AI — Master Skills

This skill defines the governing architecture, activation rules, dependency checks, execution contract, output contract, and validation checklist for statistical quality engineering skills in **QualiLab Desktop**.

## Governing Rules & Reference
1. **Master Rules Precedence:** Always follow [AGENTS.md](../../../AGENTS.md) and [`docs/governance/QUALILAB_MASTER_RULES.md`](../../../docs/governance/QUALILAB_MASTER_RULES.md). Skills instruct how to conduct and explain an analysis—they **never** override Master Rules or replace deterministic calculations in `stat_engine/`.
2. **Governance & Foundation Specs:** Follow [`docs/governance/QUALILAB_MASTER_SKILLS.md`](../../../docs/governance/QUALILAB_MASTER_SKILLS.md), [`docs/governance/QUALILAB_VALIDATION_STANDARD.md`](../../../docs/governance/QUALILAB_VALIDATION_STANDARD.md), [`docs/governance/QUALILAB_AI_TOOL_CONTRACT.md`](../../../docs/governance/QUALILAB_AI_TOOL_CONTRACT.md), [`docs/governance/QUALILAB_SKILL_TEST_PLAN.md`](../../../docs/governance/QUALILAB_SKILL_TEST_PLAN.md), [`docs/governance/QUALILAB_MODULE_REGISTRY.md`](../../../docs/governance/QUALILAB_MODULE_REGISTRY.md), [`docs/governance/SKILL_TEMPLATE.md`](../../../docs/governance/SKILL_TEMPLATE.md), [`docs/governance/SKILLS/SKILL_INDEX.md`](../../../docs/governance/SKILLS/SKILL_INDEX.md), and [references/MASTER_SKILLS.md](./references/MASTER_SKILLS.md) (`QS-SKILLS-001`, Version `1.0.0`).

## Execution Protocol (Summary)
When executing or authoring any statistical quality analysis:
1. **Prepare & Validate (Phases A–B):** Confirm objective, response/predictor/subgroup variables, data types, sample sizes, and design requirements; evaluate rules without modifying source data silently.
2. **Select Method (Phase C):** Choose based on objective, study design, and data structure—justify selection and document alternatives.
3. **Execute via Deterministic Engine (Phase D):** Call the validated functions in `stat_engine/` (never compute statistics mentally or fabricate missing values).
4. **Verify & Interpret (Phases E–G):** Validate engine outputs, classify assumption status (`PASS`, `WARNING`, `FAIL`, `NOT TESTED`), distinguish statistical evidence from engineering judgment, record reproducibility metadata, and recommend next actions.

## Validation Checklist
Before marking any domain skill `VALIDATED` or `PRODUCTION`, verify all 25 checklist items in Section 22 of [references/MASTER_SKILLS.md](./references/MASTER_SKILLS.md) and confirm matching unit/benchmark tests pass under `tests/`.
