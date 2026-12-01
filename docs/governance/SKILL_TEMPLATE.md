# [Skill Name]
Skill ID: `SKILL_ID`  
Version: `1.0.0`  
Domain: `[domain]`  
Status: `DRAFT`  
Owner: `[role/name]`  
Reviewer: `[role/name]`  
Last updated: `[YYYY-MM-DD]`

## 1. Purpose
[What user objective this skill supports.]

## 2. Activation
### Triggers
- [Intent phrase/objective]

### Do not activate for
- [Related but different intent]

## 3. Scope
### In scope
- [Supported tasks]

### Out of scope
- [Unsupported tasks]

## 4. Required inputs
| Input | Required? | Validation | If missing |
|---|---|---|---|
| [input] | Yes/No | [criteria] | [ask/default policy] |

## 5. Optional inputs
| Input | Effect |
|---|---|
| [input] | [effect] |

## 6. Method selection
[Decision logic and alternatives. Never select based on favorable result.]

## 7. Preconditions and assumptions
| Condition | Check/tool | Status criteria | Response if unmet |
|---|---|---|---|
| [condition] | [diagnostic] | [criteria] | [action] |

## 8. Workflow
1. Understand objective and study design.
2. Confirm dataset, variables, units and input structure.
3. Validate required inputs.
4. Select documented method.
5. Run registered backend tool.
6. Check result status and diagnostics.
7. Interpret only returned outputs.
8. Explain limitations and next steps.

## 9. Backend tool contract
### Registered tool IDs
- `[tool.id]`

### Required arguments
[Document the tool schema or link to its canonical schema location. Do not invent API schemas.]

### Expected outputs
[Document actual response schema after repository audit.]

## 10. Interpretation guidance
[How to explain outputs. Distinguish evidence, estimates, uncertainty, and practical meaning.]

## 11. Limitations and failure modes
- [Known limitation]
- [Common invalid input]
- [Tool failure handling]

## 12. Data handling
[Filtering, missingness, transformation, exclusions and traceability policy.]

## 13. User-facing output contract
- Objective/method
- Key engine results
- Diagnostics
- Interpretation
- Limitations
- Next step

## 14. References
- [Approved source, version/section/page, URL or local reference ID]

## 15. Validation tests
| Test ID | Input/design | Expected behavior/result | Evidence |
|---|---|---|---|
| [ID] | [test] | [expected] | [reference/test artifact] |

## 16. Changelog
| Version | Date | Change | Reviewer |
|---|---|---|---|
| 1.0.0 | [date] | Initial draft | [reviewer] |
