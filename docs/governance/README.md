# QualiLab AI Governance & Skills Foundation

Version: 1.0.0  
Status: Foundation / repository integration pending  
Purpose: Establish an application-specific, auditable AI skills and governance system for QualiLab.

## Package contents
- `QUALILAB_MASTER_RULES.md` — mandatory governance and statistical behavior.
- `QUALILAB_MASTER_SKILLS.md` — skill architecture, routing, and registry conventions.
- `SKILL_TEMPLATE.md` — template for individual skills.
- `QUALILAB_MODULE_REGISTRY.md` — inventory template for existing backend modules.
- `QUALILAB_VALIDATION_STANDARD.md` — validation requirements for statistical modules and AI.
- `QUALILAB_AI_TOOL_CONTRACT.md` — Gemini/FastAPI interaction contract.
- `QUALILAB_SKILL_TEST_PLAN.md` — test strategy and test case template.
- `SKILLS/` — starter index and domain skill stubs.

## Installation guidance
1. Review this package with the current QualiLab repository and architecture.
2. Place these files in the repository's documentation or AI-governance directory.
3. Audit existing modules and APIs; populate the module registry with actual names and schemas.
4. Mark a skill `DRAFT` until it is implemented, tested against real backend tools, and reviewed.
5. Do not claim a skill or module is validated solely because this documentation exists.

## Important status statement
This package is a proposed foundation. It does not certify, verify, or validate the current QualiLab codebase, formulas, API behavior, or statistical modules. Repository-specific module names, schemas, defaults, and test results must be confirmed from the code and reference test evidence.
