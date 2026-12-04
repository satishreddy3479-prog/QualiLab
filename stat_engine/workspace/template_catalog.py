"""Authoritative Minitab Workspace Catalog: 11 Roadmaps, 18 Visual Diagrams, and 141 Form Schemas."""

from __future__ import annotations

from typing import Any

from stat_engine.workspace.formulas import (
    TRIZ_39_PARAMETERS,
    TRIZ_40_PRINCIPLES,
    compute_aiag_vda_ap,
    compute_ce_matrix_scores,
    compute_fmea_rpn,
    compute_force_field_summary,
    compute_kanban_sizing,
    compute_pugh_scores,
    compute_qfd_weights,
    safe_eval_form_formula,
    summarize_kano_responses,
)

# ---------------------------------------------------------------------------
# 1. Nine Project Methodologies & Roadmaps (+ Tools-Only Mode)
# ---------------------------------------------------------------------------

ROADMAP_TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "dmaic",
        "name": "DMAIC Project",
        "description": "Define, Measure, Analyze, Improve, Control methodology with phase tollgates.",
        "phases": [
            {"id": "define", "name": "Define", "recommendedTools": ["project_charter", "sipoc", "diagram:process_map", "voc_ctq_matrix", "stakeholder_analysis"]},
            {"id": "measure", "name": "Measure", "recommendedTools": ["data_collection_plan", "msa_gage_rr_capture", "capability_capture", "diagram:vsm_4_process", "pareto_worksheet"]},
            {"id": "analyze", "name": "Analyze", "recommendedTools": ["diagram:fishbone_6m", "diagram:why_why_tree", "five_whys", "ce_matrix", "hypothesis_1sample_capture", "regression_capture"]},
            {"id": "improve", "name": "Improve", "recommendedTools": ["solution_desirability", "pfmea_aiag_vda", "doe_capture", "monte_carlo", "solution_implementation"]},
            {"id": "control", "name": "Control", "recommendedTools": ["control_plan", "audit_plan", "spc_capture", "dmaic_tollgate", "project_closure"]},
        ],
    },
    {
        "id": "cdov",
        "name": "CDOV Project (DFSS)",
        "description": "Design for Six Sigma: Concept, Design, Optimize, Verify & Design Scorecards.",
        "phases": [
            {"id": "concept", "name": "Concept", "recommendedTools": ["project_charter", "kano_model_qfd", "qfd_phase1", "diagram:ctq_tree", "pugh_matrix"]},
            {"id": "design", "name": "Design", "recommendedTools": ["qfd_phase2", "qfd_phase3", "triz_matrix", "dfmea_aiag_vda", "doe_planning"]},
            {"id": "optimize", "name": "Optimize", "recommendedTools": ["critical_parameter_mgmt", "tolerance_stackup", "doe_capture", "monte_carlo"]},
            {"id": "verify", "name": "Verify", "recommendedTools": ["dvpr", "control_plan", "capability_capture", "design_scorecard_perf", "scorecard_summary", "cdov_gate_review"]},
        ],
    },
    {
        "id": "pdca",
        "name": "PDCA Project",
        "description": "Iterative Plan-Do-Check-Act cycle with cycle-cloning and baseline-vs-actual check.",
        "phases": [
            {"id": "plan", "name": "Plan", "recommendedTools": ["pdca_tracking", "five_w1h", "diagram:process_map", "diagram:fishbone_6m", "five_whys"]},
            {"id": "do", "name": "Do", "recommendedTools": ["solution_implementation", "standard_work_comb", "task_action_plan"]},
            {"id": "check", "name": "Check", "recommendedTools": ["bar_chart_worksheet", "pareto_worksheet", "hypothesis_2sample_capture"]},
            {"id": "act", "name": "Act", "recommendedTools": ["control_plan", "audit_plan", "project_closure"]},
        ],
    },
    {
        "id": "a3",
        "name": "A3 Methodology",
        "description": "Single-page Lean A3 Storyboard combining nested subforms, VSM, Fishbone & Action Plan.",
        "phases": [
            {"id": "storyboard", "name": "A3 Storyboard & Evidence", "recommendedTools": ["a3_form", "diagram:vsm_4_process", "diagram:fishbone_6m", "pareto_worksheet", "control_plan"]},
        ],
    },
    {
        "id": "8d",
        "name": "8D Methodology",
        "description": "Eight Disciplines (D0-D8) problem solving with D3 containment, Is/Is Not, PCA & 8D Reports.",
        "phases": [
            {"id": "d0_d2", "name": "D0-D2 Prepare, Team & Describe", "recommendedTools": ["impact_analysis", "catwoe", "team_roles", "is_is_not"]},
            {"id": "d3", "name": "D3 Interim Containment", "recommendedTools": ["eight_d_action_items", "diagram:process_map"]},
            {"id": "d4", "name": "D4 Root Cause & Escape Point", "recommendedTools": ["diagram:fishbone_6m", "diagram:why_why_tree", "five_whys", "five_w1h"]},
            {"id": "d5_d6", "name": "D5-D6 Permanent Corrective Actions", "recommendedTools": ["solution_desirability", "pfmea_aiag_vda", "solution_implementation"]},
            {"id": "d7_d8", "name": "D7-D8 Prevent Recurrence & Reports", "recommendedTools": ["control_plan", "poka_yoke_assessment", "eight_d_internal_report", "eight_d_customer_report"]},
        ],
    },
    {
        "id": "kaizen",
        "name": "Kaizen Event",
        "description": "Rapid Lean event: Pre-Event prep, VSM, 5S, SMED changeover, Yamazumi line balance & sustain.",
        "phases": [
            {"id": "pre_event", "name": "Pre-Event Prep", "recommendedTools": ["kaizen_charter", "kaizen_risk", "diagram:vsm_4_process", "gemba_walk"]},
            {"id": "event", "name": "Kaizen Event Execution", "recommendedTools": ["waste_analysis_op", "work_element_time_study", "smed_qco", "five_s_audit", "line_balancing_yamazumi"]},
            {"id": "sustain", "name": "30-Day Sustain", "recommendedTools": ["lean_metrics_comparison", "control_plan", "audit_plan"]},
        ],
    },
    {
        "id": "qfd",
        "name": "QFD Cascade Project",
        "description": "Four-phase Quality Function Deployment cascading Customer VOC to Production Control & Design Scorecards.",
        "phases": [
            {"id": "qfd1", "name": "Phase 1 — Product Planning", "recommendedTools": ["voc_ctq_matrix", "kano_model_qfd", "qfd_phase1"]},
            {"id": "qfd2", "name": "Phase 2 — Part Deployment", "recommendedTools": ["qfd_phase2", "pugh_matrix", "design_scorecard_perf"]},
            {"id": "qfd3", "name": "Phase 3 — Process Planning", "recommendedTools": ["qfd_phase3", "pfmea_aiag_vda", "design_scorecard_part"]},
            {"id": "qfd4", "name": "Phase 4 — Production Control", "recommendedTools": ["qfd_phase4", "control_plan", "scorecard_summary"]},
        ],
    },
    {
        "id": "ppap",
        "name": "PPAP",
        "description": "AIAG 18-Element Production Part Approval Process verifying engineering design & manufacturing capability.",
        "phases": [
            {"id": "ppap_plan", "name": "Elements 1–3 Design & Approvals", "recommendedTools": ["project_today", "ppap_requirements_checklist", "diagram:process_map"]},
            {"id": "ppap_fmea", "name": "Elements 4–6 DFMEA, Flow & PFMEA", "recommendedTools": ["dfmea_aiag_vda", "diagram:process_map", "pfmea_aiag_vda"]},
            {"id": "ppap_ctrl", "name": "Elements 7–11 Control, MSA & Studies", "recommendedTools": ["control_plan", "msa_gage_rr_capture", "gage_linearity_capture", "capability_capture"]},
            {"id": "ppap_sub", "name": "Elements 12–18 AAR, Samples & PSW", "recommendedTools": ["ppap_aar", "measurement_systems_checklist", "ppap_psw"]},
        ],
    },
    {
        "id": "basic",
        "name": "Basic Project",
        "description": "Manage a streamlined 3-phase improvement project: Kickoff, Execute, and Present Results.",
        "phases": [
            {"id": "kickoff", "name": "Kickoff", "recommendedTools": ["meeting_minutes", "tasks_gantt_chart", "diagram:mind_map", "raci_matrix"]},
            {"id": "execute", "name": "Execute", "recommendedTools": ["diagram:process_map", "diagram:fishbone_8p", "solution_desirability", "solution_implementation"]},
            {"id": "present", "name": "Present Results", "recommendedTools": ["executive_summary", "project_closure"]},
        ],
    },
    {
        "id": "just_do_it",
        "name": "Just Do It Project",
        "description": "Fast-track single-phase improvement when root cause & solution are already validated.",
        "phases": [
            {"id": "execute", "name": "Execute & Verify", "recommendedTools": ["project_charter", "solution_implementation", "bar_chart_worksheet", "project_closure"]},
        ],
    },
    {
        "id": "custom",
        "name": "Custom Project",
        "description": "User-defined roadmap phases, folders, tollgates, and tools.",
        "phases": [
            {"id": "phase_1", "name": "Phase 1", "recommendedTools": ["blank_form", "diagram:process_map"]},
        ],
    },
]

# ---------------------------------------------------------------------------
# 2. Visual Diagram Catalog (14 Visual Mapping & Brainstorming Diagrams)
# ---------------------------------------------------------------------------

DIAGRAM_CATALOG: list[dict[str, Any]] = [
    {"id": "process_map", "name": "Process Map (Flowchart)", "category": "Process Mapping", "pinned": True, "description": "Standard flowchart with 20 Six Sigma/ASME shapes, Shape Data, & RTY rollup."},
    {"id": "cross_functional_map", "name": "Cross-Functional Process Map", "category": "Process Mapping", "pinned": False, "description": "Department swimlanes & process phases with drag-to-reparent & X/Y metrics."},
    {"id": "macro_process_map", "name": "High-Level Macro Process Map", "category": "Process Mapping", "pinned": False, "description": "Top-level end-to-end operational flow overview."},
    {"id": "sipoc_diagram", "name": "SIPOC Diagram", "category": "Process Mapping", "pinned": True, "description": "Visual Suppliers, Inputs, Process, Outputs, Customers map."},
    {"id": "vsm_blank", "name": "Value Stream Map (Blank)", "category": "Value Stream Mapping", "pinned": False, "description": "Full Lean VSM canvas with 24 icons, Takt Time & automated Sawtooth timeline."},
    {"id": "vsm_4_process", "name": "Value Stream Map - 4 Process", "category": "Value Stream Mapping", "pinned": True, "description": "Pre-wired 4-process VSM starter (Supplier -> 4 Steps -> Inventories -> Customer)."},
    {"id": "vsm_7_process", "name": "Value Stream Map - 7 Process", "category": "Value Stream Mapping", "pinned": False, "description": "Expanded 7-step end-to-end VSM starter with Sawtooth lead-time & PCE calculation."},
    {"id": "fishbone_6m", "name": "Fishbone (Cause and Effect - 6M)", "category": "Root Cause & Brainstorming", "pinned": True, "description": "Man, Machines, Materials, Methods, Measurements, Environment Ishikawa diagram."},
    {"id": "fishbone_4s", "name": "4S Fishbone", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Service-oriented Fishbone: Suppliers, Systems, Surroundings, Skills."},
    {"id": "fishbone_8p", "name": "8P Fishbone", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Procedures, Policies, Place, Product, People, Processes, Price, Promotion."},
    {"id": "fishbone_simple", "name": "Fishbone (Simple / Blank)", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Customizable backbone Ishikawa diagram."},
    {"id": "why_why_tree", "name": "Why-Why Tree Diagram", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Multi-branch visual 5-Whys RCA tree with hypothesis verification flags."},
    {"id": "ctq_tree", "name": "CTQ Tree", "category": "Root Cause & Brainstorming", "pinned": True, "description": "Critical-to-Quality decomposition: Need -> Drivers -> Measurable CTQs."},
    {"id": "idea_map", "name": "Idea Map", "category": "Root Cause & Brainstorming", "pinned": True, "description": "Central brainstorming question branching into affinity groups & ideas."},
    {"id": "mind_map", "name": "Mind Map", "category": "Root Cause & Brainstorming", "pinned": True, "description": "Radial balanced mind map with color-coded branches & priority badges."},
    {"id": "affinity_diagram", "name": "Affinity Diagram", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Column-clustered brainstorming cards with priority vote tallies."},
    {"id": "org_chart", "name": "Organizational Chart", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Reporting hierarchy with role, department, and FTE rollup."},
    {"id": "customer_journey", "name": "Customer Journey Map", "category": "Root Cause & Brainstorming", "pinned": False, "description": "Stages x Actions, Touchpoints, Emotion Curve, Pain Points & Opportunities."},
]

# ---------------------------------------------------------------------------
# 3. Complete 118 Form & Worksheet Templates Across 6 Categories
# ---------------------------------------------------------------------------


def _col(key: str, label: str, col_type: str = "text", **extra: Any) -> dict[str, Any]:
    return {"key": key, "label": label, "type": col_type, **extra}


def _f(id_: str, label: str, ftype: str = "text", **extra: Any) -> dict[str, Any]:
    return {"id": id_, "label": label, "type": ftype, **extra}


def _form(
    id_: str,
    name: str,
    category: str,
    description: str,
    sections: list[dict[str, Any]],
    *,
    pinned: bool = False,
    specialized_view: str | None = None,
    extension_badge: str | None = None,
    conditional_rules: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "id": id_,
        "name": name,
        "category": category,
        "description": description,
        "pinned": pinned,
        "specializedView": specialized_view,
        "extensionBadge": extension_badge,
        "sections": sections,
        "conditionalRules": conditional_rules or [],
    }


def _std_capture_form(id_: str, name: str, tool_id: str, extra_fields: list[dict[str, Any]]) -> dict[str, Any]:
    return _form(
        id_,
        name,
        "Statistical Analysis Capture",
        f"Capture hypotheses, inputs, outputs & conclusions for {name.replace(' Capture', '')} (links directly to Stat Studio).",
        [
            {
                "id": "setup",
                "title": "Study Question & Hypothesis",
                "fields": [
                    _f("study_goal", "Business / Engineering Question", "memo"),
                    _f("response_y", "Response Variable (Y)", "text", connectedFieldId="primary_y"),
                    _f("factor_x", "Predictor / Grouping Factor(s) (X)", "text"),
                    _f("alpha", "Significance Level (alpha)", "numeric", defaultValue=0.05),
                    _f("stat_tool_id", "Stat Studio Tool ID", "text", defaultValue=tool_id, readOnly=True),
                    _f("linked_output_id", "Linked Stat Studio Output Card ID", "text"),
                    *extra_fields,
                ],
            },
            {
                "id": "results",
                "title": "Statistical Conclusions & Next Action",
                "fields": [
                    _f("p_value", "Observed P-Value", "numeric"),
                    _f("effect_summary", "Key Metric / Effect Size / R-sq / Cpk", "text"),
                    _f("practical_conclusion", "Practical Conclusion", "memo"),
                    _f("decision", "Decision", "dropdown", options=["Reject H0 (Significant)", "Fail to Reject H0", "Need More Data", "Follow-Up DOE/Capability"]),
                ],
            },
        ],
    )


def build_form_catalog() -> list[dict[str, Any]]:
    """Build complete verified registry of all 118 Workspace form & worksheet templates."""
    cat1 = "Project Management & Strategic Planning"
    cat2 = "Process Improvement, RCA & Problem Solving"
    cat3 = "Lean Improvement"
    cat4 = "Product Development (DFSS)"
    cat5 = "Graphs & Visual Worksheets"

    forms: list[dict[str, Any]] = [
        # --- Category 1: Project Management & Strategic Planning (28) ---
        _form("project_charter", "Project Charter", cat1, "Define business case, problem statement, goal, scope, team & milestones.", [
            {"id": "hdr", "title": "Project Identification", "fields": [
                _f("project_title", "Project Title", "text", connectedFieldId="project_title"),
                _f("sponsor", "Executive Sponsor", "text", connectedFieldId="project_sponsor"),
                _f("lead", "Project Lead / Belt", "text", connectedFieldId="project_lead"),
                _f("customer", "Customer / Stakeholder", "text", connectedFieldId="customer_name"),
                _f("start_date", "Start Date", "date", connectedFieldId="start_date"),
                _f("target_date", "Target Completion", "date", connectedFieldId="target_date"),
            ]},
            {"id": "charter_body", "title": "Business Case, Scope & Goal", "fields": [
                _f("business_case", "Business Case & Strategic Alignment", "memo"),
                _f("problem_statement", "Problem Statement (Measurable Baseline)", "memo", connectedFieldId="problem_statement"),
                _f("goal_statement", "SMART Goal Statement", "memo", connectedFieldId="goal_statement"),
                _f("in_scope", "In Scope", "memo"),
                _f("out_scope", "Out of Scope", "memo"),
                _f("est_annual_savings", "Estimated Annualized Benefit ($)", "numeric", defaultValue=0, connectedFieldId="est_savings"),
            ]},
        ], pinned=True),
        _form("financial_data", "Financial Data & ROI", cat1, "Track Hard Savings, Soft Savings, Costs, Net Benefit & Payback.", [
            {"id": "summary", "title": "Financial Summary", "fields": [
                _f("hard_savings", "Hard Savings ($/yr)", "numeric", defaultValue=0),
                _f("soft_savings", "Soft / Cost Avoidance ($/yr)", "numeric", defaultValue=0),
                _f("impl_cost", "Implementation Cost ($)", "numeric", defaultValue=0),
                _f("net_benefit", "Year-1 Net Benefit ($)", "formula", formula="hard_savings + soft_savings - impl_cost"),
                _f("roi_pct", "ROI (%)", "formula", formula="IF(impl_cost > 0, ROUND((hard_savings + soft_savings - impl_cost) / impl_cost * 100, 1), 0)"),
            ]},
            {"id": "ledger", "title": "Benefit Line Items", "fields": [
                _f("items", "Financial Line Items", "repeating_table", columns=[
                    _col("category", "Benefit Type", "dropdown", options=["Hard Savings", "Soft Savings", "Cost Avoidance", "Capital Cost", "Expense"]),
                    _col("description", "Description", "text"),
                    _col("amount", "Amount ($)", "numeric"),
                    _col("validated_by", "Finance Sign-off", "text"),
                ]),
            ]},
        ]),
        _form("raci_matrix", "RACI Matrix", cat1, "Clarify Responsible, Accountable, Consulted & Informed roles per deliverable.", [
            {"id": "main", "title": "Responsibility Assignment Matrix", "fields": [
                _f("roles", "RACI Assignments", "repeating_table", columns=[
                    _col("task", "Activity / Deliverable", "text"),
                    _col("sponsor", "Sponsor", "dropdown", options=["R", "A", "C", "I", "-"]),
                    _col("lead", "Project Lead", "dropdown", options=["R", "A", "C", "I", "-"]),
                    _col("ops", "Operations", "dropdown", options=["R", "A", "C", "I", "-"]),
                    _col("quality", "Quality Eng", "dropdown", options=["R", "A", "C", "I", "-"]),
                    _col("finance", "Finance", "dropdown", options=["R", "A", "C", "I", "-"]),
                ]),
            ]},
        ], pinned=True),
        _form("team_roles", "Team Members & Roles", cat1, "Track project roster, department, allocation % and responsibilities.", [
            {"id": "roster", "title": "Core & Extended Team", "fields": [
                _f("members", "Team Table", "repeating_table", columns=[
                    _col("name", "Member Name", "text"),
                    _col("role", "Project Role", "text"),
                    _col("department", "Department", "text"),
                    _col("alloc_pct", "Allocation %", "numeric"),
                    _col("email", "Contact", "text"),
                ]),
            ]},
        ]),
        _form("task_action_plan", "Task / Action Plan", cat1, "Assign corrective & project tasks with owners, due dates & status.", [
            {"id": "tasks", "title": "Action Items", "fields": [
                _f("rows", "Tasks", "repeating_table", columns=[
                    _col("action", "Action Item", "text"),
                    _col("owner", "Owner", "text"),
                    _col("priority", "Priority", "dropdown", options=["High", "Medium", "Low"]),
                    _col("due_date", "Due Date", "date"),
                    _col("status", "Status", "dropdown", options=["Not Started", "In Progress", "Blocked", "Complete"]),
                    _col("pct", "% Complete", "numeric"),
                ]),
            ]},
        ]),
        _form("action_plan_30_60_90", "30-60-90 Action Plan", cat1, "Structure immediate 30-day, 60-day, and 90-day transition/rollout goals.", [
            {"id": "d30", "title": "First 30 Days — Stabilize & Baseline", "fields": [_f("goals_30", "30-Day Objectives & Deliverables", "memo")]},
            {"id": "d60", "title": "Days 31–60 — Execute & Pilot", "fields": [_f("goals_60", "60-Day Objectives & Deliverables", "memo")]},
            {"id": "d90", "title": "Days 61–90 — Standardize & Scale", "fields": [_f("goals_90", "90-Day Objectives & Deliverables", "memo")]},
        ]),
        _form("project_prioritization", "Project Prioritization Matrix", cat1, "Weighted ranking of candidate improvement projects.", [
            {"id": "prio", "title": "Weighted Scoring Matrix", "fields": [
                _f("w_impact", "Financial Impact Weight", "numeric", defaultValue=4),
                _f("w_cust", "Customer CTQ Weight", "numeric", defaultValue=5),
                _f("w_ease", "Ease of Execution Weight", "numeric", defaultValue=3),
                _f("projects", "Candidate Projects", "repeating_table", columns=[
                    _col("name", "Project Candidate", "text"),
                    _col("impact", "Financial (1-10)", "numeric"),
                    _col("customer", "Customer (1-10)", "numeric"),
                    _col("ease", "Ease (1-10)", "numeric"),
                    _col("weighted_score", "Weighted Score", "formula", formula="impact * w_impact + customer * w_cust + ease * w_ease"),
                ]),
            ]},
        ], pinned=True),
        _form("stakeholder_analysis", "Stakeholder Analysis", cat1, "Assess stakeholder influence, support level & engagement strategy.", [
            {"id": "stake", "title": "Stakeholder Registry", "fields": [
                _f("rows", "Stakeholders", "repeating_table", columns=[
                    _col("name", "Stakeholder / Group", "text"),
                    _col("influence", "Influence (1-5)", "numeric"),
                    _col("interest", "Interest (1-5)", "numeric"),
                    _col("current_stance", "Current Stance", "dropdown", options=["Champion", "Supportive", "Neutral", "Resistant"]),
                    _col("target_stance", "Required Stance", "dropdown", options=["Champion", "Supportive", "Neutral"]),
                    _col("strategy", "Engagement Strategy", "text"),
                ]),
            ]},
        ]),
        _form("communication_plan", "Communication Plan", cat1, "Schedule stakeholder updates, channels, owners & frequency.", [
            {"id": "comm", "title": "Communications Cadence", "fields": [
                _f("rows", "Plan", "repeating_table", columns=[
                    _col("audience", "Audience", "text"),
                    _col("message", "Key Message / Content", "text"),
                    _col("channel", "Channel", "dropdown", options=["Standup", "Executive Steering", "Email Report", "Gemba Board"]),
                    _col("frequency", "Frequency", "text"),
                    _col("owner", "Owner", "text"),
                ]),
            ]},
        ]),
        _form("dmaic_tollgate", "DMAIC Tollgate Review", cat1, "Phase-gate checklist & Champion sign-off across D-M-A-I-C gates.", [
            {"id": "gate", "title": "Gate Readiness", "fields": [
                _f("phase", "DMAIC Phase", "dropdown", options=["Define", "Measure", "Analyze", "Improve", "Control"]),
                _f("reviewer", "Champion / MBB Reviewer", "text"),
                _f("decision", "Gate Outcome", "dropdown", options=["Approved", "Approved w/ Conditions", "Deferred"]),
                _f("checklist", "Deliverable Verification", "repeating_table", columns=[
                    _col("criterion", "Gate Criterion", "text"),
                    _col("status", "Met?", "dropdown", options=["Yes", "No", "In Progress"]),
                    _col("evidence", "Evidence / Artifact Link", "text"),
                ]),
            ]},
        ]),
        _form("cdov_gate_review", "CDOV Phase Gate Review", cat1, "Design for Six Sigma tollgate readiness evaluation.", [
            {"id": "gate", "title": "DFSS Phase Gate", "fields": [
                _f("phase", "CDOV Phase", "dropdown", options=["Concept", "Design", "Optimize", "Verify"]),
                _f("risk_level", "Technical Risk Level", "dropdown", options=["Low", "Medium", "High"]),
                _f("signoff_notes", "Gate Sign-Off Notes", "memo"),
            ]},
        ]),
        _form("pdca_tracking", "PDCA Project Tracking Form", cat1, "Plan-Do-Check-Act cycle card with baseline-vs-actual verification & next-cycle cloner.", [
            {"id": "hdr", "title": "Cycle Metadata", "fields": [
                _f("cycle_no", "PDCA Cycle #", "numeric", defaultValue=1),
                _f("process_area", "Process / Area", "text"),
                _f("owner", "Owner", "text", connectedFieldId="project_lead"),
                _f("target_metric", "Target KPI", "text", connectedFieldId="primary_y"),
                _f("baseline_val", "Baseline Value", "numeric", defaultValue=0),
                _f("target_val", "Target Value", "numeric", defaultValue=0),
                _f("actual_val", "Observed Actual Value", "numeric", defaultValue=0),
            ]},
            {"id": "quads", "title": "Plan -> Do -> Check -> Act", "fields": [
                _f("plan", "PLAN — Problem, Hypothesis & Success Target", "memo"),
                _f("do_notes", "DO — Pilot Execution & Countermeasures", "memo"),
                _f("check_notes", "CHECK — Data Comparison & Unintended Effects", "memo"),
                _f("act_decision", "ACT — Next Decision", "dropdown", options=["Standardize & Update Control Plan", "Adjust Hypothesis & Start Next PDCA Cycle", "Abandon Countermeasure"]),
                _f("act_notes", "Standardization / Next Cycle Plan", "memo"),
            ]},
        ], specialized_view="pdca"),
        _form("a3_form", "A3 Form (Single-Page Storyboard w/ Nested Subforms)", cat1, "Landscape one-page Lean A3 canvas with nested subforms & live Process/Fishbone/Pareto slots.", [
            {"id": "a3_header", "title": "A3 Header Subform", "fields": [
                _f("title", "A3 Title", "text", connectedFieldId="project_title"),
                _f("owner", "Owner", "text", connectedFieldId="project_lead"),
                _f("mentor", "Sponsor / Mentor", "text", connectedFieldId="project_sponsor"),
                _f("date", "Revision Date", "date"),
            ]},
            {"id": "a3_body", "title": "A3 Left & Right Column Subforms", "fields": [
                _f("background", "1. Background & Business Reason", "memo"),
                _f("current_state", "2. Current State & Deficiencies Subform", "memo"),
                _f("current_diagram_id", "Embedded Current State Map / VSM ID", "text"),
                _f("target_condition", "3. Target Condition / SMART Goal", "memo", connectedFieldId="goal_statement"),
                _f("root_cause", "4. Root Cause Analysis Subform", "memo"),
                _f("rca_diagram_id", "Embedded Fishbone / Why-Why Tree ID", "text"),
                _f("countermeasures", "5. Countermeasures", "memo"),
                _f("action_plan", "6. Implementation Plan", "repeating_table", columns=[
                    _col("what", "Action", "text"),
                    _col("who", "Owner", "text"),
                    _col("when", "Due Date", "date"),
                    _col("status", "Status", "dropdown", options=["Open", "In Progress", "Done"]),
                ]),
                _f("effect_confirmation", "7. Effect Confirmation (Before vs. After)", "memo"),
                _f("follow_up", "8. Follow-Up & Standardization (Control Plan / Yokoten)", "memo"),
            ]},
        ], pinned=True, specialized_view="a3"),
        _form("swot_analysis", "SWOT Analysis (2x2 Grid)", cat1, "Assess Internal Strengths/Weaknesses & External Opportunities/Threats.", [
            {"id": "swot", "title": "SWOT Factors", "fields": [
                _f("subject", "Strategic Subject / Product / Plant", "text", connectedFieldId="project_title"),
                _f("strengths", "Strengths (Internal Positive)", "repeating_table", columns=[_col("item", "Factor", "text"), _col("impact", "Impact", "dropdown", options=["High", "Medium", "Low"])]),
                _f("weaknesses", "Weaknesses (Internal Negative)", "repeating_table", columns=[_col("item", "Factor", "text"), _col("impact", "Impact", "dropdown", options=["High", "Medium", "Low"])]),
                _f("opportunities", "Opportunities (External Positive)", "repeating_table", columns=[_col("item", "Factor", "text"), _col("impact", "Impact", "dropdown", options=["High", "Medium", "Low"])]),
                _f("threats", "Threats (External Negative)", "repeating_table", columns=[_col("item", "Factor", "text"), _col("impact", "Impact", "dropdown", options=["High", "Medium", "Low"])]),
            ]},
        ], specialized_view="swot"),
        _form("swot_strategy", "SWOT Analysis with Strategy (3x3 TOWS)", cat1, "Synthesize SO Growth, WO Turnaround, ST Defensive & WT Contingency strategies.", [
            {"id": "tows", "title": "SWOT Inputs & Strategic Quadrants", "fields": [
                _f("strengths", "Strengths (S)", "memo"),
                _f("weaknesses", "Weaknesses (W)", "memo"),
                _f("opportunities", "Opportunities (O)", "memo"),
                _f("threats", "Threats (T)", "memo"),
                _f("so_strategy", "SO Strategies (Maxi-Maxi: Use S to capture O)", "memo"),
                _f("wo_strategy", "WO Strategies (Mini-Maxi: Overcome W via O)", "memo"),
                _f("st_strategy", "ST Strategies (Maxi-Mini: Use S to mitigate T)", "memo"),
                _f("wt_strategy", "WT Strategies (Mini-Mini: Minimize W & avoid T)", "memo"),
            ]},
        ], specialized_view="swot_tows"),
        _form("pest_analysis", "PEST / PESTLE Analysis", cat1, "Macro-environmental scan across Political, Economic, Social, Technological, Legal, Environmental.", [
            {"id": "pest", "title": "Macro Factors", "fields": [
                _f("rows", "PESTLE Dimensions", "repeating_table", columns=[
                    _col("dimension", "Factor", "dropdown", options=["Political", "Economic", "Social", "Technological", "Legal", "Environmental"]),
                    _col("trend", "Observed Trend", "text"),
                    _col("impact", "Impact", "dropdown", options=["High", "Medium", "Low"]),
                    _col("action", "Strategic Response", "text"),
                ]),
            ]},
        ]),
        _form("force_field", "Force Field Analysis", cat1, "Score Driving (+) vs Restraining (-) forces and balance change readiness.", [
            {"id": "ff", "title": "Change Goal & Opposing Forces", "fields": [
                _f("goal", "Proposed Change / Target State", "text", connectedFieldId="goal_statement"),
                _f("driving", "Driving Forces (+)", "repeating_table", columns=[
                    _col("force", "Driving Force", "text"),
                    _col("score", "Strength (1-5)", "numeric"),
                    _col("action", "Plan to Strengthen", "text"),
                ]),
                _f("restraining", "Restraining Forces (-)", "repeating_table", columns=[
                    _col("force", "Restraining Force", "text"),
                    _col("score", "Strength (1-5)", "numeric"),
                    _col("action", "Plan to Reduce", "text"),
                ]),
            ]},
        ], specialized_view="force_field"),
        _form("eight_d_internal_report", "8D Internal Report", cat1, "Internal engineering 8D record compiling D0-D8 including internal cost & escape details.", [
            {"id": "rep", "title": "Internal 8D D0-D8 Record", "fields": [
                _f("issue_id", "8D Reference No.", "text"),
                _f("d0_prep", "D0: Emergency Response & Preparation", "memo"),
                _f("d1_team", "D1: Cross-Functional Team", "text"),
                _f("d2_problem", "D2: Problem Description (5W2H / Is-Is Not)", "memo", connectedFieldId="problem_statement"),
                _f("d3_ica", "D3: Interim Containment Actions & Verification %", "memo"),
                _f("d4_rca", "D4: Verified Root Cause(s) & Escape Point", "memo"),
                _f("d5_pca", "D5: Selected Permanent Corrective Actions", "memo"),
                _f("d6_val", "D6: Implementation & Validation Evidence", "memo"),
                _f("d7_prev", "D7: Systemic Prevention & Control Plan Updates", "memo"),
                _f("d8_closure", "D8: Team Recognition & Internal Financial Cost (Internal Only)", "memo"),
            ]},
        ], specialized_view="report_8d"),
        _form("eight_d_customer_report", "8D Customer Report", cat1, "Customer-facing 8D report redacting internal-only cost & blame notes.", [
            {"id": "rep", "title": "Customer 8D Summary", "fields": [
                _f("customer", "Customer Name", "text", connectedFieldId="customer_name"),
                _f("part_no", "Part Number / Lot Affected", "text"),
                _f("d2_problem", "D2: Customer Problem Statement", "memo", connectedFieldId="problem_statement"),
                _f("d3_containment", "D3: Certified Clean Point & Containment", "memo"),
                _f("d4_root_cause", "D4: Verified Occurrence & Detection Escape Cause", "memo"),
                _f("d5_d6_pca", "D5/D6: Permanent Corrective Action & Clean Date", "memo"),
                _f("d7_prevent", "D7: PFMEA / Control Plan Standardization", "memo"),
                _f("d8_signoff", "D8: Customer Approval & Closure", "text"),
            ]},
        ], specialized_view="report_8d"),
        _form("eight_d_action_items", "8D Action Items & Containment Log", cat1, "Track D3 containment quantities, lot sorting, and D5/D6 PCA actions.", [
            {"id": "log", "title": "Containment & Corrective Actions", "fields": [
                _f("rows", "8D Actions", "repeating_table", columns=[
                    _col("discipline", "Step", "dropdown", options=["D0", "D3 Containment", "D4 Analysis", "D5/D6 PCA", "D7 Prevention"]),
                    _col("action", "Action Description", "text"),
                    _col("qty_sorted", "Lot / Qty Verified", "text"),
                    _col("owner", "Owner", "text"),
                    _col("due", "Due Date", "date"),
                    _col("status", "Status", "dropdown", options=["Open", "Verified", "Closed"]),
                ]),
            ]},
        ]),
        _form("risk_register", "Project Risk Register & Mitigation", cat1, "Score Likelihood x Severity & track risk mitigation plans.", [
            {"id": "risks", "title": "Risk Matrix Log", "fields": [
                _f("rows", "Risks", "repeating_table", columns=[
                    _col("risk", "Risk Event", "text"),
                    _col("likelihood", "Likelihood (1-5)", "numeric"),
                    _col("severity", "Severity (1-5)", "numeric"),
                    _col("score", "Risk Score", "formula", formula="likelihood * severity"),
                    _col("mitigation", "Mitigation Plan", "text"),
                    _col("owner", "Owner", "text"),
                ]),
            ]},
        ]),
        _form("project_closure", "Project Closure & Lessons Learned", cat1, "Formal sign-off, realized benefit audit, handoff to Control Plan & lessons learned.", [
            {"id": "close", "title": "Closure Summary", "fields": [
                _f("realized_savings", "Validated Realized Annual Savings ($)", "numeric"),
                _f("handoff_owner", "Process Owner Accepting Handoff", "text"),
                _f("what_worked", "What Went Well", "memo"),
                _f("lessons", "Key Lessons Learned & Replication (Yokoten)", "memo"),
                _f("signoff_date", "Sign-Off Date", "date"),
            ]},
        ]),
        _form("copq_sheet", "Cost of Poor Quality (COPQ)", cat1, "Quantify Prevention, Appraisal, Internal Failure & External Failure costs.", [
            {"id": "copq", "title": "PAF Cost Breakdown", "fields": [
                _f("rows", "COPQ Categories", "repeating_table", columns=[
                    _col("paf_type", "PAF Category", "dropdown", options=["Prevention", "Appraisal", "Internal Failure", "External Failure"]),
                    _col("item", "Cost Driver", "text"),
                    _col("annual_cost", "Annual Cost ($)", "numeric"),
                ]),
            ]},
        ]),
        _form("meeting_minutes", "Meeting Minutes", cat1, "Capture attendees, agenda items, decisions & follow-up actions.", [
            {"id": "mm", "title": "Session Details", "fields": [
                _f("meeting_title", "Meeting Title", "text"),
                _f("date", "Date", "date"),
                _f("attendees", "Attendees", "text"),
                _f("notes", "Discussion & Key Decisions", "memo"),
                _f("actions", "Action Items", "repeating_table", columns=[
                    _col("action", "Action", "text"),
                    _col("owner", "Owner", "text"),
                    _col("due", "Due Date", "date"),
                ]),
            ]},
        ], pinned=True),
        _form("project_funnel", "Project Funnel / Pipeline", cat1, "Track CI pipeline stages from Idea -> Active -> Sustainment -> Closed.", [
            {"id": "funnel", "title": "Improvement Pipeline", "fields": [
                _f("rows", "Pipeline Initiatives", "repeating_table", columns=[
                    _col("initiative", "Initiative", "text"),
                    _col("stage", "Stage", "dropdown", options=["Idea", "Chartered", "Active Execution", "Sustain", "Closed"]),
                    _col("est_value", "Est. Value ($)", "numeric"),
                ]),
            ]},
        ]),
        _form("elevator_speech", "Elevator Speech", cat1, "Concise 60-second executive pitch of problem, goal, and business impact.", [
            {"id": "pitch", "title": "3-Part Pitch", "fields": [
                _f("hook", "Problem & Customer Pain", "memo"),
                _f("solution", "Method & Key Breakthrough", "memo"),
                _f("impact", "Expected Financial / Quality Impact", "memo"),
            ]},
        ]),
        _form("audit_plan", "Audit Plan", cat1, "Define ongoing Control Plan audits: scope, frequency, sample criteria & escalation.", [
            {"id": "aud", "title": "Layered & Process Audit Schedule", "fields": [
                _f("rows", "Scheduled Audits", "repeating_table", columns=[
                    _col("process_area", "Input / Output / Process Step", "text"),
                    _col("criteria", "Audit Acceptance Criteria (SOP)", "text"),
                    _col("frequency", "Frequency", "dropdown", options=["Per Shift", "Daily", "Weekly", "Monthly", "Quarterly"]),
                    _col("auditor", "Responsible Role", "text"),
                    _col("reaction", "Non-Conformance Reaction Plan", "text"),
                ]),
            ]},
        ]),
        _form("blank_form", "Blank Form (Custom Authoring)", cat1, "Start with a clean form and customize fields/formulas via Design Mode.", [
            {"id": "custom_1", "title": "Section 1", "fields": [
                _f("title", "Title", "text"),
                _f("notes", "Notes", "memo"),
            ]},
        ]),

        # --- Category 2: Process Improvement, RCA & Problem Solving (26) ---
        _form("sipoc", "SIPOC (Suppliers-Inputs-Process-Outputs-Customers)", cat2, "High-level process boundary table synchronizing Suppliers, Inputs, 5-7 Steps, Outputs & Customers.", [
            {"id": "sipoc_tbl", "title": "SIPOC Table", "fields": [
                _f("process_name", "Process Name", "text", connectedFieldId="project_title"),
                _f("rows", "SIPOC Rows", "repeating_table", columns=[
                    _col("supplier", "Supplier", "text"),
                    _col("input", "Input (X)", "text"),
                    _col("process", "Process Step", "text"),
                    _col("output", "Output (Y)", "text"),
                    _col("customer", "Customer", "text"),
                ]),
            ]},
        ], pinned=True),
        _form("ce_matrix", "C&E Matrix (X-Y Cause & Effect Matrix)", cat2, "Score Process Inputs (X) against weighted Customer Outputs (Y) with live Pareto ranking.", [
            {"id": "weights", "title": "Key Customer Outputs (Y1–Y4) & Weights (1–10)", "fields": [
                _f("y1_name", "Y1 Name", "text", defaultValue="Cycle Time"),
                _f("y1_weight", "Y1 Weight", "numeric", defaultValue=8),
                _f("y2_name", "Y2 Name", "text", defaultValue="Defect-Free Yield"),
                _f("y2_weight", "Y2 Weight", "numeric", defaultValue=10),
                _f("y3_name", "Y3 Name", "text", defaultValue="Unit Cost"),
                _f("y3_weight", "Y3 Weight", "numeric", defaultValue=6),
                _f("y4_name", "Y4 Name", "text", defaultValue="Customer Delivery"),
                _f("y4_weight", "Y4 Weight", "numeric", defaultValue=9),
            ]},
            {"id": "matrix", "title": "Process Inputs (X) Scoring (0, 1, 3, 9)", "fields": [
                _f("rows", "Input Factors", "repeating_table", columns=[
                    _col("process_step", "Process Step", "text"),
                    _col("x_var", "Process Input (X)", "text"),
                    _col("c1", "Corr Y1 (0/1/3/9)", "numeric"),
                    _col("c2", "Corr Y2 (0/1/3/9)", "numeric"),
                    _col("c3", "Corr Y3 (0/1/3/9)", "numeric"),
                    _col("c4", "Corr Y4 (0/1/3/9)", "numeric"),
                    _col("total_score", "Weighted Score", "formula", formula="c1 * y1_weight + c2 * y2_weight + c3 * y3_weight + c4 * y4_weight"),
                ]),
            ]},
        ], pinned=True, specialized_view="ce_matrix"),
        _form("fmea_traditional", "FMEA (Traditional General)", cat2, "Severity x Occurrence x Detection -> RPN calculation and recommended actions.", [
            {"id": "fmea", "title": "Failure Mode & Effects Analysis", "fields": [
                _f("rows", "FMEA Rows", "repeating_table", columns=[
                    _col("step", "Item / Function", "text"),
                    _col("failure_mode", "Failure Mode", "text"),
                    _col("effect", "Effect", "text"),
                    _col("sev", "S (1-10)", "numeric"),
                    _col("cause", "Potential Cause", "text"),
                    _col("occ", "O (1-10)", "numeric"),
                    _col("controls", "Current Controls", "text"),
                    _col("det", "D (1-10)", "numeric"),
                    _col("rpn", "RPN", "formula", formula="RPN(sev, occ, det)"),
                    _col("action", "Recommended Action", "text"),
                ]),
            ]},
        ], specialized_view="fmea", conditional_rules=[{"field": "rpn", "op": ">=", "value": 100, "tone": "danger"}]),
        _form("dfmea_traditional", "DFMEA (Design FMEA - Traditional)", cat2, "Design FMEA calculating traditional RPN across subsystem functions & failure modes.", [
            {"id": "dfmea", "title": "Design FMEA Worksheet", "fields": [
                _f("rows", "DFMEA Rows", "repeating_table", columns=[
                    _col("component", "Subsystem / Part", "text"),
                    _col("failure_mode", "Potential Failure Mode", "text"),
                    _col("effect", "Effect on End Item", "text"),
                    _col("sev", "S", "numeric"),
                    _col("cause", "Design Mechanism / Cause", "text"),
                    _col("occ", "O", "numeric"),
                    _col("det_ctrl", "Design Verification Control", "text"),
                    _col("det", "D", "numeric"),
                    _col("rpn", "RPN", "formula", formula="RPN(sev, occ, det)"),
                    _col("action", "Recommended Action", "text"),
                ]),
            ]},
        ], pinned=True, specialized_view="fmea"),
        _form("pfmea_traditional", "PFMEA (Process FMEA - Traditional)", cat2, "Process FMEA calculating traditional RPN with Control Plan cascade.", [
            {"id": "pfmea", "title": "Process FMEA Worksheet", "fields": [
                _f("rows", "PFMEA Rows", "repeating_table", columns=[
                    _col("process_step", "Process Step", "text"),
                    _col("failure_mode", "Failure Mode", "text"),
                    _col("effect", "Effect", "text"),
                    _col("sev", "S", "numeric"),
                    _col("cause", "Cause", "text"),
                    _col("occ", "O", "numeric"),
                    _col("ctrl", "Controls (Prev/Det)", "text"),
                    _col("det", "D", "numeric"),
                    _col("rpn", "RPN", "formula", formula="RPN(sev, occ, det)"),
                    _col("action", "Recommended Action", "text"),
                ]),
            ]},
        ], pinned=True, specialized_view="fmea"),
        _form("pfmea_aiag_vda", "AIAG-VDA PFMEA (2019 Action Priority H/M/L)", cat2, "Official AIAG-VDA 7-step Process FMEA computing exact Action Priority (H/M/L) & cascade to Control Plan.", [
            {"id": "pfmea_av", "title": "AIAG-VDA Process FMEA", "fields": [
                _f("rows", "AIAG-VDA PFMEA Rows", "repeating_table", columns=[
                    _col("process_item", "Process Step / Element", "text"),
                    _col("failure_mode", "Failure Mode (FM)", "text"),
                    _col("failure_effect", "Failure Effect (FE)", "text"),
                    _col("sev", "S (1-10)", "numeric"),
                    _col("failure_cause", "Failure Cause (FC)", "text"),
                    _col("prev_ctrl", "Prevention Control (PC)", "text"),
                    _col("occ", "O (1-10)", "numeric"),
                    _col("det_ctrl", "Detection Control (DC)", "text"),
                    _col("det", "D (1-10)", "numeric"),
                    _col("ap", "Action Priority", "formula", formula="AIAG_AP(sev, occ, det)"),
                    _col("special_class", "Class (CC/SC)", "dropdown", options=["", "CC", "SC", "KPC", "KCC"]),
                    _col("action", "Optimization Action", "text"),
                ]),
            ]},
        ], specialized_view="fmea", conditional_rules=[{"field": "ap", "op": "==", "value": "H", "tone": "danger"}, {"field": "ap", "op": "==", "value": "M", "tone": "warn"}]),
        _form("dfmea_aiag_vda", "AIAG-VDA DFMEA (2019 Action Priority H/M/L)", cat2, "Official AIAG-VDA Design FMEA computing exact Action Priority (H/M/L).", [
            {"id": "dfmea_av", "title": "AIAG-VDA Design FMEA", "fields": [
                _f("rows", "AIAG-VDA DFMEA Rows", "repeating_table", columns=[
                    _col("focus_elem", "Focus Element / Function", "text"),
                    _col("failure_mode", "Failure Mode (FM)", "text"),
                    _col("failure_effect", "Failure Effect (FE)", "text"),
                    _col("sev", "S (1-10)", "numeric"),
                    _col("failure_cause", "Failure Cause (FC)", "text"),
                    _col("occ", "O (1-10)", "numeric"),
                    _col("det_ctrl", "Detection Control", "text"),
                    _col("det", "D (1-10)", "numeric"),
                    _col("ap", "Action Priority", "formula", formula="AIAG_AP(sev, occ, det)"),
                    _col("action", "Optimization Action", "text"),
                ]),
            ]},
        ], specialized_view="fmea"),
        _form("control_plan", "Control Plan (AIAG Prototype / Pre-Launch / Production)", cat2, "14-column AIAG Control Plan tracking vital X/Y specs, MSA, sample plans, control methods & reaction plans.", [
            {"id": "hdr", "title": "Control Plan Header", "fields": [
                _f("stage", "Control Plan Stage", "dropdown", options=["Prototype", "Pre-Launch", "Production"]),
                _f("cp_no", "Control Plan Number", "text"),
                _f("part_no", "Part Number / Latest Change", "text"),
                _f("part_name", "Part Name / Description", "text", connectedFieldId="project_title"),
                _f("key_contact", "Key Contact / Core Team", "text", connectedFieldId="project_lead"),
                _f("rev_date", "Origination / Rev Date", "date"),
            ]},
            {"id": "grid", "title": "Controlled Characteristics (14 AIAG Columns)", "fields": [
                _f("rows", "Control Plan Rows", "repeating_table", columns=[
                    _col("part_proc_no", "Part/Proc No.", "text"),
                    _col("process_name", "Process Name / Operation", "text"),
                    _col("machine_tool", "Machine / Device / Jig", "text"),
                    _col("char_no", "Char No.", "text"),
                    _col("product_char", "Product Char.", "text"),
                    _col("process_char", "Process Char.", "text"),
                    _col("special_class", "Class", "dropdown", options=["Standard", "CC", "SC", "KPC", "KCC"]),
                    _col("spec_tol", "Spec / Tolerance (LSL–USL)", "text"),
                    _col("eval_tech", "Eval / Meas. Technique", "text"),
                    _col("sample_size", "Sample Size", "text"),
                    _col("sample_freq", "Frequency", "text"),
                    _col("control_method", "Control Method", "dropdown", options=["Xbar-R Chart", "I-MR Chart", "P-Chart", "Poka-Yoke", "100% Auto Gauge", "First-Piece Check", "Visual Standard"]),
                    _col("reaction_plan", "Reaction Plan", "text"),
                    _col("owner", "Owner", "text"),
                ]),
            ]},
        ], pinned=True, specialized_view="control_plan"),
        _form("five_whys", "Five Whys (Multi-Branch RCA)", cat2, "Iterative cause-drilling from problem statement through 5+ levels to systemic root cause.", [
            {"id": "whys", "title": "Five Whys Investigation", "fields": [
                _f("problem", "Clearly State the Problem", "memo", connectedFieldId="problem_statement"),
                _f("chains", "Causal Chains", "repeating_table", columns=[
                    _col("branch", "Branch / Symptom", "text"),
                    _col("why1", "Why 1? (Why did this occur?)", "text"),
                    _col("why2", "Why 2? (If no, why?)", "text"),
                    _col("why3", "Why 3? (If no, why?)", "text"),
                    _col("why4", "Why 4? (If no, why?)", "text"),
                    _col("why5", "Why 5 (Root Cause)?", "text"),
                    _col("is_root_cause", "Is this a Root Cause?", "dropdown", options=["Yes", "No", "Needs Verification"]),
                    _col("countermeasure", "Possible Solutions / Corrective Action", "text"),
                ]),
            ]},
        ]),
        _form("five_w1h", "5W1H Problem Solving Sheet", cat2, "Structured Who / What / Where / When / Why / How root cause scoping & countermeasure sheet.", [
            {"id": "w1h", "title": "5W1H Investigation", "fields": [
                _f("what", "WHAT — Exact object, defect & measurable symptom?", "memo"),
                _f("who", "WHO — Affected customer, operator, shift, or supplier?", "text"),
                _f("where", "WHERE — Facility, machine, line & physical defect location?", "text"),
                _f("when", "WHEN — First seen, shift pattern, frequency & trend?", "text"),
                _f("why", "WHY — Verified cause / failure mechanism?", "memo"),
                _f("how", "HOW — Detection method, quantity/extent & corrective execution plan?", "memo"),
                _f("action_owner", "Action Owner & Verification Date", "text"),
            ]},
        ], extension_badge="RCA Extension"),
        _form("is_is_not", "Is / Is Not Problem Matrix", cat2, "Isolate distinctions and changes across What, When, Where, Who, Why, How Much, and How Often.", [
            {"id": "hdr_scope", "title": "Problem Definition & Scope", "fields": [
                _f("problem_statement", "Problem Statement", "memo", connectedFieldId="problem_statement"),
                _f("scope", "Scope", "text"),
            ]},
            {"id": "matrix", "title": "Is / Is Not Table (7 Dimensions)", "fields": [
                _f("rows", "Dimensions", "repeating_table", columns=[
                    _col("dimension", "Dimension", "dropdown", options=[
                        "What — Unit / Product / Defect / Evidence",
                        "When — Observed Time / Lifecycle Stage",
                        "Where — Geography / Location on Unit",
                        "Who — Affected / Observed / Reported",
                        "Why — Why Challenging",
                        "How Much — Units Affected / Severity",
                        "How Often — Frequency / Pattern / Trend",
                    ]),
                    _col("question", "Guiding Question", "text"),
                    _col("is_obs", "IS (Observed)", "text"),
                    _col("is_not_obs", "IS NOT (Could Be, But Isn't)", "text"),
                    _col("distinction", "Distinction (What Is Different?)", "text"),
                ]),
            ]},
        ]),
        _form("catwoe", "CATWOE Analysis", cat2, "Soft-systems problem & stakeholder framing: Customers, Actors, Transformation, Worldview, Owners, Environmental Constraints.", [
            {"id": "cat", "title": "CATWOE Perspective Framing", "fields": [
                _f("problem_statement", "Problem Statement", "memo", connectedFieldId="problem_statement"),
                _f("scope", "Scope", "text"),
                _f("customers", "C — Customers (Who uses the system? How are they impacted / how might they react?)", "memo"),
                _f("actors", "A — Actors (Who executes/implements changes? What are their roles, abilities & interests?)", "memo"),
                _f("transformation", "T — Transformation Process (What processes/systems transform inputs to outputs?)", "memo"),
                _f("worldview", "W — Worldview (What is the big picture & broad impact of solving the problem?)", "memo"),
                _f("owner", "O — Owner (Who owns the process & can authorize or block changes?)", "memo"),
                _f("environment", "E — Environmental Constraints (Real-world laws, budget, timing & technical limits?)", "memo"),
            ]},
        ]),
        _form("impact_analysis", "Impact Analysis", cat2, "Evaluate technical, customer, safety, financial & supply consequences of a defect or proposed change.", [
            {"id": "imp", "title": "Cross-Domain Impact Assessment", "fields": [
                _f("rows", "Impact Domains", "repeating_table", columns=[
                    _col("domain", "Domain", "dropdown", options=["Safety / Regulatory", "Customer Quality", "Throughput / Delivery", "Cost / Scrap", "Supply Chain", "IT / Systems"]),
                    _col("impact_level", "Impact", "dropdown", options=["Critical", "High", "Medium", "Low"]),
                    _col("description", "Impact Details", "text"),
                    _col("mitigation", "Safeguard / Containment", "text"),
                ]),
            ]},
        ]),
        _form("solution_desirability", "Solution Desirability Matrix", cat2, "Score alternative countermeasures on Weighted Impact, Cost, Speed & Risk.", [
            {"id": "sol", "title": "Countermeasure Evaluation", "fields": [
                _f("rows", "Candidate Solutions", "repeating_table", columns=[
                    _col("solution", "Proposed Solution", "text"),
                    _col("impact", "Effectiveness (1-5)", "numeric"),
                    _col("speed", "Speed to Deploy (1-5)", "numeric"),
                    _col("cost_eff", "Cost Efficiency (1-5)", "numeric"),
                    _col("sustainability", "Sustainability (1-5)", "numeric"),
                    _col("total", "Desirability Total", "formula", formula="impact * 3 + speed * 2 + cost_eff * 2 + sustainability * 3"),
                    _col("select", "Selected?", "dropdown", options=["Yes", "No", "Backup"]),
                ]),
            ]},
        ]),
        _form("solution_selection", "Solution Selection Matrix", cat2, "Link verified root causes to candidate solutions, difficulty & risk ratings.", [
            {"id": "sel", "title": "Cause-to-Solution Mapping", "fields": [
                _f("rows", "Solutions", "repeating_table", columns=[
                    _col("root_cause", "Verified Root Cause", "text"),
                    _col("solution", "Solution", "text"),
                    _col("effort", "Effort (L/M/H)", "dropdown", options=["Low", "Medium", "High"]),
                    _col("benefit", "Benefit (L/M/H)", "dropdown", options=["High", "Medium", "Low"]),
                ]),
            ]},
        ]),
        _form("solution_implementation", "Solution Implementation Checklist", cat2, "Track SOP revisions, training, tooling & validation sign-off before Go-Live.", [
            {"id": "impl", "title": "Rollout Readiness Checklist", "fields": [
                _f("rows", "Readiness Items", "repeating_table", columns=[
                    _col("item", "Implementation Task", "text"),
                    _col("owner", "Owner", "text"),
                    _col("target_date", "Target Date", "date"),
                    _col("complete", "Complete?", "dropdown", options=["No", "In Progress", "Yes"]),
                ]),
            ]},
        ]),
        _form("operational_definition", "Operational Definition Form", cat2, "Ensure unambiguous metric measurement, defect criteria & inspection method.", [
            {"id": "opdef", "title": "Metric Definition", "fields": [
                _f("metric_name", "Metric / Characteristic Name", "text", connectedFieldId="primary_y"),
                _f("conceptual_def", "What Is Being Measured", "memo"),
                _f("meas_method", "Exact Measurement Procedure & Gage", "memo"),
                _f("pass_criteria", "Pass / Fail Decision Rule", "memo"),
            ]},
        ]),
        _form("data_collection_plan", "Data Collection Plan", cat2, "Specify Y/X metrics, operational definitions, sample size, stratification & collector.", [
            {"id": "dcp", "title": "Data Collection Table", "fields": [
                _f("rows", "Metrics to Collect", "repeating_table", columns=[
                    _col("metric", "Measure (X or Y)", "text"),
                    _col("data_type", "Type", "dropdown", options=["Continuous", "Discrete / Count", "Attribute Pass/Fail"]),
                    _col("sample_size", "Sample Size & Freq", "text"),
                    _col("stratification", "Stratification (Shift/Line/Lot)", "text"),
                    _col("collector", "Who & How Recorded", "text"),
                ]),
            ]},
        ]),
        _form("measurement_systems_checklist", "Measurement Systems Checklist", cat2, "Pre-Gage R&R audit of resolution (10:1 rule), calibration, stability & SOP adherence.", [
            {"id": "msa_chk", "title": "MSA Readiness Checks", "fields": [
                _f("gage_name", "Gage / Instrument ID", "text"),
                _f("resolution_ok", "Discrimination >= 10x smaller than spec tolerance?", "dropdown", options=["Yes", "No", "N/A"]),
                _f("cal_current", "NIST Traceable Calibration Current?", "dropdown", options=["Yes", "No"]),
                _f("notes", "Findings & Remediation", "memo"),
            ]},
        ]),
        _form("activity_shape_process_data", "Activity (Shape) Process Data", cat2, "Review & compare Yield %, DPMO, Defective Units & Scrap across Process Map shapes.", [
            {"id": "act_p", "title": "Shape Process Metrics Rollup", "fields": [
                _f("rows", "Process Steps", "repeating_table", columns=[
                    _col("step", "Activity / Shape", "text"),
                    _col("yield_pct", "Yield (%)", "numeric"),
                    _col("dpmo", "DPMO", "numeric"),
                    _col("rework_pct", "Rework (%)", "numeric"),
                    _col("scrap_cost", "Scrap Cost ($)", "numeric"),
                ]),
            ]},
        ]),
        _form("gemba_walk", "Gemba Walk Observation Sheet", cat2, "Structured shop-floor observation log capturing wastes, safety & quick wins.", [
            {"id": "gemba", "title": "Floor Observations", "fields": [
                _f("area", "Gemba Area", "text"),
                _f("date", "Walk Date", "date"),
                _f("observations", "Observations", "repeating_table", columns=[
                    _col("station", "Station", "text"),
                    _col("finding", "Observation", "text"),
                    _col("waste_type", "Category", "dropdown", options=["Safety", "Defect", "Waiting", "Motion", "Inventory", "Overprocessing", "Standard Work"]),
                    _col("action", "Follow-Up Action", "text"),
                ]),
            ]},
        ]),
        _form("gemba_interview", "Gemba Interview Sheet", cat2, "Capture operator pain points, variation triggers & frontline improvement ideas.", [
            {"id": "gi", "title": "Operator Interview Notes", "fields": [
                _f("role", "Operator Role / Shift", "text"),
                _f("pain_points", "Top Process Frustrations / Workarounds", "memo"),
                _f("suggestions", "Frontline Ideas", "memo"),
            ]},
        ]),
        _form("process_audit_checklist", "Process Audit Checklist", cat2, "Verify SOP compliance, visual controls, escalation triggers & training logs.", [
            {"id": "pa", "title": "Compliance Verification", "fields": [
                _f("rows", "Audit Checks", "repeating_table", columns=[
                    _col("item", "Checkpoint", "text"),
                    _col("pass_fail", "Result", "dropdown", options=["Pass", "Fail", "Minor Observation"]),
                    _col("notes", "Evidence / Finding", "text"),
                ]),
            ]},
        ]),
        _form("poka_yoke_assessment", "Error-Proofing / Poka-Yoke Assessment", cat2, "Classify mistake-proofing level (Control vs Shutdown vs Warning) against top failure modes.", [
            {"id": "py", "title": "Mistake-Proofing Assessment", "fields": [
                _f("rows", "Error-Proofing Devices", "repeating_table", columns=[
                    _col("failure_mode", "Targeted Error", "text"),
                    _col("device", "Poka-Yoke Mechanism", "text"),
                    _col("tier", "Strength Tier", "dropdown", options=["Prevent Error (Best)", "Shutdown on Error", "Warning / Alert Only"]),
                    _col("verified", "Red-Rabbit Challenge Verified?", "dropdown", options=["Yes", "Pending", "No"]),
                ]),
            ]},
        ]),
        _form("capa_form", "CAPA (Corrective & Preventive Action)", cat2, "ISO 9001 / FDA compliant CAPA tracking nonconformance, root cause, action & effectiveness check.", [
            {"id": "capa", "title": "CAPA Record", "fields": [
                _f("capa_id", "CAPA Number", "text"),
                _f("nonconformance", "Nonconformance Description", "memo"),
                _f("root_cause", "Verified Root Cause", "memo"),
                _f("corrective_action", "Corrective Action", "memo"),
                _f("preventive_action", "Preventive / Systemic Action", "memo"),
                _f("effectiveness_verified", "Effectiveness Verification Result", "dropdown", options=["Pending", "Effective - Closed", "Ineffective - Reopened"]),
            ]},
        ]),
        _form("bottleneck_rca", "Bottleneck Root Cause Sheet", cat2, "Diagnose capacity constraints, starvation/blocking, setup loss & micro-stoppages.", [
            {"id": "bn", "title": "Constraint Diagnosis", "fields": [
                _f("constraint_step", "Pacemaker / Bottleneck Operation", "text"),
                _f("takt_sec", "Takt Time (sec)", "numeric"),
                _f("actual_ct_sec", "Actual Cycle Time (sec)", "numeric"),
                _f("gap_pct", "Over-Takt Gap (%)", "formula", formula="IF(takt_sec > 0, ROUND((actual_ct_sec - takt_sec) / takt_sec * 100, 1), 0)"),
                _f("losses", "Primary Capacity Losses (Setup / Downtime / Speed / Quality)", "memo"),
            ]},
        ]),

        # --- Category 3: Lean Improvement (21) ---
        _form("five_s_audit", "5S Audit & Radar Scorecard", cat3, "Score Sort, Set in Order, Shine, Standardize & Sustain (0–5) with radar overview.", [
            {"id": "s5", "title": "5S Pillar Scoring", "fields": [
                _f("area", "Workcell / Office Area", "text"),
                _f("sort_score", "1. Sort (Seiri) 0–5", "numeric", defaultValue=3),
                _f("set_score", "2. Set in Order (Seiton) 0–5", "numeric", defaultValue=3),
                _f("shine_score", "3. Shine (Seiso) 0–5", "numeric", defaultValue=3),
                _f("std_score", "4. Standardize (Seiketsu) 0–5", "numeric", defaultValue=3),
                _f("sustain_score", "5. Sustain (Shitsuke) 0–5", "numeric", defaultValue=3),
                _f("overall_avg", "Overall 5S Score", "formula", formula="ROUND(AVG(sort_score, set_score, shine_score, std_score, sustain_score), 2)"),
            ]},
        ], conditional_rules=[{"field": "overall_avg", "op": "<", "value": 3.5, "tone": "warn"}]),
        _form("activity_shape_lean_data", "Activity (Shape) Lean Data", cat3, "Project-wide Lean Cycle Time, VA, NVA, Wait Time, FTE & Batch table synced with Process Maps.", [
            {"id": "al", "title": "Shape Lean Metrics Table", "fields": [
                _f("rows", "Activities", "repeating_table", columns=[
                    _col("step", "Activity / Shape", "text"),
                    _col("ct", "Cycle Time (sec)", "numeric"),
                    _col("va", "VA Time (sec)", "numeric"),
                    _col("nva", "NVA Time (sec)", "formula", formula="MAX(0, ct - va)"),
                    _col("wait", "Wait Time (sec)", "numeric"),
                    _col("fte", "FTE", "numeric"),
                ]),
            ]},
        ]),
        _form("vsm_shape_data", "Value Stream Map Shape Data Form", cat3, "Audit & sort every VSM Process/Inventory step to expose missing values & over-Takt bottlenecks.", [
            {"id": "vsmd", "title": "VSM Step Summary", "fields": [
                _f("rows", "VSM Steps", "repeating_table", columns=[
                    _col("step", "VSM Box / Inventory", "text"),
                    _col("kind", "Type", "dropdown", options=["Process", "Inventory"]),
                    _col("ct", "C/T (sec)", "numeric"),
                    _col("va", "VA C/T (sec)", "numeric"),
                    _col("co", "C/O (min)", "numeric"),
                    _col("uptime", "Uptime (%)", "numeric"),
                    _col("inv_days", "Inventory Days", "numeric"),
                ]),
            ]},
        ]),
        _form("work_element_time_study", "Work Element Time Study", cat3, "Record multi-cycle stopwatch observations, PF&D allowance %, Normal & Standard Times.", [
            {"id": "wets", "title": "Time Study Observations", "fields": [
                _f("allowance_pct", "PF&D Allowance (%)", "numeric", defaultValue=15),
                _f("rows", "Work Elements", "repeating_table", columns=[
                    _col("element", "Work Element", "text"),
                    _col("type", "VA/NVA", "dropdown", options=["VA", "NVA (Necessary)", "Waste"]),
                    _col("t1", "Obs 1 (s)", "numeric"),
                    _col("t2", "Obs 2 (s)", "numeric"),
                    _col("t3", "Obs 3 (s)", "numeric"),
                    _col("avg_time", "Observed Avg (s)", "formula", formula="ROUND(AVG(t1, t2, t3), 2)"),
                    _col("std_time", "Standard Time (s)", "formula", formula="ROUND(avg_time * (1 + allowance_pct / 100), 2)"),
                ]),
            ]},
        ]),
        _form("waste_analysis_op", "Waste Analysis by Operation (8 Wastes / TIMWOODS)", cat3, "Tag Transportation, Inventory, Motion, Waiting, Overproduction, Overprocessing, Defects & Skills waste.", [
            {"id": "tim", "title": "TIMWOODS Waste Log", "fields": [
                _f("rows", "Waste Findings", "repeating_table", columns=[
                    _col("operation", "Operation", "text"),
                    _col("waste", "Waste Type (TIMWOODS)", "dropdown", options=["Transportation", "Inventory", "Motion", "Waiting", "Overproduction", "Overprocessing", "Defects", "Skills Underutilized"]),
                    _col("severity", "Magnitude (1-5)", "numeric"),
                    _col("elimination_plan", "Elimination Countermeasure", "text"),
                ]),
            ]},
        ]),
        _form("smed_qco", "Quick Changeover (QCO / SMED)", cat3, "Separate Internal vs External setup elements & compute % setup reduction.", [
            {"id": "smed", "title": "SMED Changeover Conversion", "fields": [
                _f("rows", "Setup Elements", "repeating_table", columns=[
                    _col("element", "Changeover Element", "text"),
                    _col("current_class", "Current Class", "dropdown", options=["Internal", "External"]),
                    _col("baseline_min", "Current Time (min)", "numeric"),
                    _col("target_class", "Improved Class", "dropdown", options=["Externalized", "Streamlined Internal", "Eliminated"]),
                    _col("improved_min", "Target Time (min)", "numeric"),
                    _col("saved_min", "Min Saved", "formula", formula="baseline_min - improved_min"),
                ]),
            ]},
        ]),
        _form("kanban_sizing", "Kanban & Supermarket Sizing Calculator", cat3, "Compute exact safety buffer & ceiling Kanban card count.", [
            {"id": "kb", "title": "Kanban Formula Inputs & Outputs", "fields": [
                _f("part_sku", "Part / SKU", "text"),
                _f("daily_demand", "Average Daily Demand (units/day)", "numeric", defaultValue=120),
                _f("lead_time_days", "Replenishment Lead Time (days)", "numeric", defaultValue=2.5),
                _f("safety_factor_pct", "Safety Factor (%)", "numeric", defaultValue=20),
                _f("container_qty", "Container / Bin Quantity", "numeric", defaultValue=50),
                _f("kanban_cards", "Required Kanban Cards (Ceiling)", "formula", formula="CEIL((daily_demand * lead_time_days * (1 + safety_factor_pct / 100)) / IF(container_qty > 0, container_qty, 1))"),
            ]},
        ]),
        _form("line_balancing_yamazumi", "Line Balancing / Operator Balance (Yamazumi)", cat3, "Balance operator work content cleanly against Takt Time.", [
            {"id": "yam", "title": "Operator Cycle Balancing", "fields": [
                _f("takt_sec", "Line Takt Time (sec)", "numeric", defaultValue=45),
                _f("rows", "Stations / Operators", "repeating_table", columns=[
                    _col("operator", "Station / Operator", "text"),
                    _col("va_sec", "VA Work (sec)", "numeric"),
                    _col("nva_sec", "NVA / Walk (sec)", "numeric"),
                    _col("total_sec", "Total Cycle (sec)", "formula", formula="va_sec + nva_sec"),
                    _col("util_pct", "Takt Utilization %", "formula", formula="IF(takt_sec > 0, ROUND(total_sec / takt_sec * 100, 1), 0)"),
                ]),
            ]},
        ]),
        _form("standard_work_comb", "Standard Work Combination Chart", cat3, "Combine Manual, Auto-Machine & Walk times cleanly against Takt.", [
            {"id": "swc", "title": "Standard Work Sequence", "fields": [
                _f("takt_sec", "Takt Time (sec)", "numeric", defaultValue=60),
                _f("rows", "Operation Steps", "repeating_table", columns=[
                    _col("seq", "Seq #", "numeric"),
                    _col("step", "Work Element", "text"),
                    _col("manual_sec", "Manual (sec)", "numeric"),
                    _col("auto_sec", "Auto Machine (sec)", "numeric"),
                    _col("walk_sec", "Walk (sec)", "numeric"),
                    _col("total_sec", "Total Step (sec)", "formula", formula="manual_sec + walk_sec"),
                ]),
            ]},
        ]),
        _form("lean_metrics_comparison", "Lean Metrics Comparison (Current vs Future)", cat3, "Side-by-side Lead Time, VA %, WIP, Floor Space & Productivity delta.", [
            {"id": "lmc", "title": "Before vs. After Lean Impact", "fields": [
                _f("rows", "Lean KPIs", "repeating_table", columns=[
                    _col("metric", "Lean Metric", "text"),
                    _col("current", "Current State", "numeric"),
                    _col("future", "Future / Actual State", "numeric"),
                    _col("pct_change", "% Improvement", "formula", formula="IF(current != 0, ROUND((current - future) / current * 100, 1), 0)"),
                ]),
            ]},
        ]),
        _form("kaizen_charter", "Kaizen Event Charter", cat3, "Focused 3-to-5 day event boundaries, Gemba scope, targets & team.", [
            {"id": "kc", "title": "Kaizen Event Scope", "fields": [
                _f("event_name", "Kaizen Event Name", "text", connectedFieldId="project_title"),
                _f("value_stream", "Target Value Stream / Cell", "text"),
                _f("event_dates", "Event Week / Dates", "text"),
                _f("stretch_goal", "Event Stretch Goals (Lead Time / Productivity / 5S)", "memo", connectedFieldId="goal_statement"),
            ]},
        ]),
        _form("kaizen_risk", "Kaizen Event Risk Assessment", cat3, "Pre-event check for equipment downtime, safety, parts availability & IT support.", [
            {"id": "kr", "title": "Event Pre-Work Risks", "fields": [
                _f("rows", "Readiness Risks", "repeating_table", columns=[
                    _col("risk", "Potential Event Blocker", "text"),
                    _col("mitigation", "Pre-Event Safeguard", "text"),
                    _col("owner", "Owner", "text"),
                ]),
            ]},
        ]),
        _form("va_nva_flow", "Value-Added vs NVA Flow Analysis", cat3, "Classify every process step as VA, Business-NVA, or Pure Waste.", [
            {"id": "va", "title": "Step Classification", "fields": [
                _f("rows", "Steps", "repeating_table", columns=[
                    _col("step", "Step", "text"),
                    _col("class", "Classification", "dropdown", options=["Value-Added (VA)", "Business Non-Value-Added (BNVA)", "Non-Value-Added Waste (NVA)"]),
                    _col("time_min", "Time (min)", "numeric"),
                    _col("notes", "Elimination / Automation Idea", "text"),
                ]),
            ]},
        ]),
        _form("vsm_comparison_summary", "VSM Comparison Summary", cat3, "Quantify Lead Time, Takt, PCE % and WIP inventory reductions between Current & Future VSM.", [
            {"id": "vcs", "title": "Current vs Future VSM Summary", "fields": [
                _f("curr_lead_days", "Current Lead Time (days)", "numeric", defaultValue=14),
                _f("fut_lead_days", "Future Lead Time (days)", "numeric", defaultValue=3),
                _f("lead_red_pct", "Lead Time Reduction %", "formula", formula="IF(curr_lead_days > 0, ROUND((curr_lead_days - fut_lead_days) / curr_lead_days * 100, 1), 0)"),
                _f("curr_pce", "Current PCE (%)", "numeric", defaultValue=2.5),
                _f("fut_pce", "Future PCE (%)", "numeric", defaultValue=18.0),
            ]},
        ]),
        _form("setup_reduction_plan", "Setup Reduction Execution Plan", cat3, "Schedule tooling quick-clamps, pre-staging carts & fixture standardization.", [
            {"id": "srp", "title": "Quick-Changeover Actions", "fields": [_f("plan", "Action Checklist", "repeating_table", columns=[_col("task", "Modification / Fixture", "text"), _col("owner", "Owner", "text"), _col("status", "Status", "text")])]},
        ]),
        _form("tpm_checklist", "Autonomous Maintenance (TPM) Checklist", cat3, "Operator daily clean-inspect-lubricate checks preventing unplanned downtime.", [
            {"id": "tpm", "title": "CIL Standards", "fields": [_f("rows", "TPM Checkpoints", "repeating_table", columns=[_col("machine", "Asset", "text"), _col("check", "C-I-L Standard", "text"), _col("freq", "Frequency", "text")])]},
        ]),
        _form("poka_yoke_log", "Poka-Yoke Verification Log", cat3, "Daily Red-Rabbit master challenge verification log for error-proofing sensors.", [
            {"id": "pyl", "title": "Verification Log", "fields": [_f("rows", "Daily Checks", "repeating_table", columns=[_col("date", "Date / Shift", "text"), _col("station", "Station", "text"), _col("passed", "Red-Rabbit Rejected?", "dropdown", options=["Pass", "Fail - Line Stopped"])])]},
        ]),
        _form("pull_signal_sizing", "Pull Signal / Milk-Run Sizing Sheet", cat3, "Calculate tugger route pitch, supermarket min/max & replenishment cadence.", [
            {"id": "pss", "title": "Pitch & Supermarket Parameters", "fields": [
                _f("pitch_min", "Tugger / Material Handler Pitch (min)", "numeric", defaultValue=30),
                _f("min_qty", "Reorder Trigger Point", "numeric", defaultValue=2),
                _f("max_qty", "Supermarket Max Lanes", "numeric", defaultValue=5),
            ]},
        ]),
        _form("cell_design_layout", "Cell Design Layout Worksheet", cat3, "Evaluate U-cell flow, point-of-use material presentation & right-sized equipment.", [
            {"id": "cdl", "title": "Cellular Design Criteria", "fields": [
                _f("flow_type", "Cell Shape", "dropdown", options=["U-Shaped Cell", "S-Cell", "Straight Line", "L-Cell"]),
                _f("one_piece_flow", "Supports Single-Piece Flow?", "dropdown", options=["Yes", "Partial (Small Batch)", "No"]),
                _f("notes", "Ergonomic & Safety Notes", "memo"),
            ]},
        ]),
        _form("continuous_flow_assessment", "Continuous Flow Readiness Assessment", cat3, "Check equipment reliability, quick changeover & quality-at-source prerequisites.", [
            {"id": "cfa", "title": "Flow Prerequisites", "fields": [_f("notes", "Assessment Notes", "memo")]},
        ]),
        _form("daily_huddle_board", "Daily Tiered Huddle Board (SQDCP)", cat3, "Safety, Quality, Delivery, Cost, People daily metric & escalation tracker.", [
            {"id": "sqdcp", "title": "SQDCP Daily Tracker", "fields": [
                _f("rows", "Tier-1 Daily Status", "repeating_table", columns=[
                    _col("pillar", "SQDCP Pillar", "dropdown", options=["Safety", "Quality", "Delivery", "Cost", "People"]),
                    _col("target", "Daily Target", "text"),
                    _col("actual", "Actual", "text"),
                    _col("status", "Status", "dropdown", options=["Green", "Red - Action Raised"]),
                    _col("escalation", "Escalated Issue / Owner", "text"),
                ]),
            ]},
        ]),

        # --- Category 4: Product Development / DFSS (16) ---
        _form("qfd_phase1", "House of Quality — Phase 1 (VOC -> Design Requirements)", cat4, "Interactive QFD House with Correlation Roof, Relationship Matrix (1/3/9), & Technical Weight %.", [
            {"id": "qfd", "title": "QFD House Matrix", "fields": [
                _f("whats", "Customer Requirements (WHATs)", "repeating_table", columns=[
                    _col("what", "Customer Need (VOC)", "text"),
                    _col("importance", "Importance (1-5)", "numeric"),
                    _col("h1", "HOW 1 Rel (0/1/3/9)", "numeric"),
                    _col("h2", "HOW 2 Rel (0/1/3/9)", "numeric"),
                    _col("h3", "HOW 3 Rel (0/1/3/9)", "numeric"),
                    _col("h4", "HOW 4 Rel (0/1/3/9)", "numeric"),
                ]),
            ]},
        ], specialized_view="qfd"),
        _form("qfd_phase2", "QFD Phase 2 (Design Reqs -> Part Characteristics)", cat4, "Cascade top Phase-1 Design Reqs into critical Part tolerances & material specs.", [
            {"id": "qfd2", "title": "Part Deployment Matrix", "fields": [_f("rows", "Design -> Part Matrix", "repeating_table", columns=[_col("what", "Design Req", "text"), _col("imp", "Weight", "numeric"), _col("h1", "Part Char 1 (0/1/3/9)", "numeric"), _col("h2", "Part Char 2 (0/1/3/9)", "numeric")])]},
        ], specialized_view="qfd"),
        _form("qfd_phase3", "QFD Phase 3 (Part Chars -> Process Operations)", cat4, "Cascade critical part specs into manufacturing process steps & key parameters.", [
            {"id": "qfd3", "title": "Process Planning Matrix", "fields": [_f("rows", "Part -> Process Matrix", "repeating_table", columns=[_col("what", "Part Char", "text"), _col("imp", "Weight", "numeric"), _col("h1", "Process Op 1 (0/1/3/9)", "numeric"), _col("h2", "Process Op 2 (0/1/3/9)", "numeric")])]},
        ], specialized_view="qfd"),
        _form("qfd_phase4", "QFD Phase 4 (Process Ops -> Production Controls)", cat4, "Bridge Process Ops directly to SPC & Inspection methods in the Control Plan.", [
            {"id": "qfd4", "title": "Production Planning Matrix", "fields": [_f("rows", "Process -> Control Matrix", "repeating_table", columns=[_col("what", "Process Op", "text"), _col("imp", "Weight", "numeric"), _col("h1", "Control Method 1 (0/1/3/9)", "numeric"), _col("h2", "Control Method 2 (0/1/3/9)", "numeric")])]},
        ], specialized_view="qfd"),
        _form("kano_model", "Kano Model Questionnaire & Classifier", cat4, "Classify VOC features (M/O/A/I/R/Q) + compute Satisfaction & Dissatisfaction quadrant.", [
            {"id": "kano", "title": "Kano Paired Responses", "fields": [
                _f("feature_name", "Product / Service Feature", "text"),
                _f("responses", "Respondent Survey Pairs", "repeating_table", columns=[
                    _col("respondent", "Respondent", "text"),
                    _col("functional", "Functional (If Present)", "dropdown", options=["like", "expect", "neutral", "tolerate", "dislike"]),
                    _col("dysfunctional", "Dysfunctional (If Absent)", "dropdown", options=["like", "expect", "neutral", "tolerate", "dislike"]),
                    _col("category", "Kano Cat", "formula", formula="KANO_CAT(functional, dysfunctional)"),
                ]),
            ]},
        ], pinned=True, specialized_view="kano"),
        _form("pugh_matrix", "Pugh Concept Selection Matrix", cat4, "Compare candidate concepts (+1 / 0 / -1) against Baseline Datum with Net & Weighted Totals.", [
            {"id": "pugh", "title": "Concept Trade-Off Grid", "fields": [
                _f("datum_name", "Baseline Datum Concept", "text", defaultValue="Current Design (Baseline = 0)"),
                _f("rows", "Selection Criteria", "repeating_table", columns=[
                    _col("criterion", "Selection Criterion", "text"),
                    _col("weight", "Weight (1-5)", "numeric"),
                    _col("c1", "Concept A (-1/0/+1)", "numeric"),
                    _col("c2", "Concept B (-1/0/+1)", "numeric"),
                    _col("c3", "Concept C (-1/0/+1)", "numeric"),
                ]),
            ]},
        ], pinned=True, specialized_view="pugh"),
        _form("triz_matrix", "TRIZ 39x39 Technical Contradictions Matrix", cat4, "Select Improving vs Worsening engineering parameter (1–39) to retrieve Altshuller's 40 Inventive Principles.", [
            {"id": "triz", "title": "Contradiction Parameters", "fields": [
                _f("improving_id", "Improving Parameter (1–39)", "numeric", defaultValue=9),
                _f("worsening_id", "Worsening Parameter (1–39)", "numeric", defaultValue=1),
                _f("concept_notes", "Applied Inventive Solution Concept", "memo"),
            ]},
        ], specialized_view="triz"),
        _form("voc_ctq_matrix", "VOC-to-CTQ Translation Matrix", cat4, "Translate qualitative Voice of the Customer verbatim into Drivers & measurable CTQ specs.", [
            {"id": "vc", "title": "VOC Translation", "fields": [_f("rows", "Translations", "repeating_table", columns=[_col("voc", "Customer Verbatim", "text"), _col("issue", "Key Issue / Driver", "text"), _col("ctq", "Measurable CTQ Requirement", "text"), _col("spec", "Target Spec", "text")])]},
        ]),
        _form("design_scorecard", "DFSS Design Scorecard / DFX Review", cat4, "Track predicted Cpk / Sigma levels & DPMO rollup across sub-assemblies.", [
            {"id": "ds", "title": "Capability Rollup", "fields": [_f("rows", "CTQs", "repeating_table", columns=[_col("ctq", "CTQ Parameter", "text"), _col("target", "Target", "text"), _col("predicted_cpk", "Predicted Cpk", "numeric"), _col("dpmo", "Est. DPMO", "numeric")])]},
        ]),
        _form("critical_parameter_mgmt", "Critical Parameter Management (CPM) Sheet", cat4, "Manage KPC/KCC transfer functions, sensitivities, & capability margins.", [
            {"id": "cpm", "title": "Critical Parameter Registry", "fields": [_f("rows", "Critical Parameters", "repeating_table", columns=[_col("param", "Parameter (KPC/KCC)", "text"), _col("nominal", "Nominal", "numeric"), _col("tol", "Tolerance", "text"), _col("transfer_fn", "Transfer Function Y=f(X)", "text")])]},
        ]),
        _form("tolerance_stackup", "Tolerance Stack-Up & Sensitivity Sheet", cat4, "Compare Worst-Case vs RSS tolerance stack-up prior to Monte Carlo verification.", [
            {"id": "ts", "title": "Stack-Up Dimensions", "fields": [_f("rows", "Loop Components", "repeating_table", columns=[_col("dim", "Dimension", "text"), _col("sign", "Direction (+/-1)", "numeric"), _col("nominal", "Nominal", "numeric"), _col("tol", "+/- Tolerance", "numeric")])]},
        ]),
        _form("dvpr", "Design Verification Plan & Report (DVP&R)", cat4, "Track engineering qualification tests, acceptance criteria, sample sizes & lab results.", [
            {"id": "dv", "title": "Verification Test Plan", "fields": [_f("rows", "Qualification Tests", "repeating_table", columns=[_col("test", "Test Description", "text"), _col("spec", "Acceptance Criteria", "text"), _col("sample", "Sample Qty", "numeric"), _col("status", "Pass/Fail", "dropdown", options=["Planned", "In Test", "Pass", "Fail"])])]},
        ]),
        _form("morphological_box", "Concept Generation (Morphological Box)", cat4, "Combine physical sub-function solutions into novel product architectures.", [
            {"id": "mb", "title": "Sub-Function Options", "fields": [_f("rows", "Functions", "repeating_table", columns=[_col("func", "Sub-Function", "text"), _col("opt1", "Option 1", "text"), _col("opt2", "Option 2", "text"), _col("opt3", "Option 3", "text")])]},
        ]),
        _form("reliability_allocation", "Reliability Allocation Sheet", cat4, "Allocate system MTBF / reliability targets down to individual subsystems.", [
            {"id": "ra", "title": "Subsystem Reliability Budget", "fields": [_f("rows", "Subsystems", "repeating_table", columns=[_col("subsys", "Subsystem", "text"), _col("target_r", "Target R(t)", "numeric"), _col("mtbf_hr", "Target MTBF (hr)", "numeric")])]},
        ]),
        _form("design_review_signoff", "Design Review Sign-Off", cat4, "Formal cross-functional engineering release approval.", [
            {"id": "drs", "title": "Engineering Sign-Off", "fields": [_f("design_id", "Assembly / Drawing Rev", "text"), _f("verdict", "Release Status", "dropdown", options=["Approved", "Conditional", "Rejected"]), _f("notes", "Review Conditions", "memo")]},
        ]),
        _form("transfer_function_registry", "Transfer Function Registry", cat4, "Catalog mathematical relationships Y = f(X1..Xk) ready for Monte Carlo export.", [
            {"id": "tfr", "title": "Registered Equations", "fields": [_f("rows", "Models", "repeating_table", columns=[_col("y", "Response (Y)", "text"), _col("equation", "Transfer Equation", "text"), _col("r2", "R-sq (%)", "numeric")])]},
        ]),

        # --- Category 5: Graphs & Visual Worksheets (12) ---
        _form("gantt_chart", "Gantt Chart", cat5, "Visual timeline tracking sequential/parallel tasks, owners & % completion.", [
            {"id": "gantt", "title": "Project Schedule Tasks", "fields": [
                _f("rows", "Gantt Tasks", "repeating_table", columns=[
                    _col("task", "Task Name", "text"),
                    _col("owner", "Owner", "text"),
                    _col("start", "Start Date", "date"),
                    _col("end", "End Date", "date"),
                    _col("pct", "% Complete", "numeric"),
                ]),
            ]},
        ], pinned=True, specialized_view="gantt"),
        _form("tasks_gantt_chart", "Tasks Gantt Chart (Milestone Timeline)", cat5, "Track DMAIC/Kaizen tasks, dependencies & milestone diamonds.", [
            {"id": "tg", "title": "Tasks & Milestones", "fields": [
                _f("rows", "Schedule", "repeating_table", columns=[
                    _col("task", "Activity / Milestone", "text"),
                    _col("phase", "Phase", "text"),
                    _col("start", "Start Date", "date"),
                    _col("end", "End Date", "date"),
                    _col("pct", "% Done", "numeric"),
                ]),
            ]},
        ], specialized_view="gantt"),
        _form("bar_chart_worksheet", "Bar Chart Worksheet", cat5, "Compare metrics across categories (e.g., Before vs After improvement).", [
            {"id": "bc", "title": "Category Data", "fields": [
                _f("rows", "Bars", "repeating_table", columns=[
                    _col("category", "Category", "text"),
                    _col("baseline", "Before / Series A", "numeric"),
                    _col("improved", "After / Series B", "numeric"),
                ]),
            ]},
        ], specialized_view="bar_chart"),
        _form("cycle_time_bar_chart", "Cycle Time Bar Chart", cat5, "Compare step cycle times directly against Takt Time threshold.", [
            {"id": "ctb", "title": "Process Cycle Times vs Takt", "fields": [
                _f("takt_sec", "Target / Takt Time (sec)", "numeric", defaultValue=60),
                _f("rows", "Operations", "repeating_table", columns=[
                    _col("category", "Operation", "text"),
                    _col("baseline", "Cycle Time (sec)", "numeric"),
                    _col("improved", "VA Time (sec)", "numeric"),
                ]),
            ]},
        ], specialized_view="bar_chart"),
        _form("pareto_worksheet", "Pareto Chart Worksheet", cat5, "Sort defect counts or cost drivers descending with cumulative % curve.", [
            {"id": "par", "title": "Defect / Cost Categories", "fields": [
                _f("rows", "Categories", "repeating_table", columns=[
                    _col("category", "Defect / Cause", "text"),
                    _col("count", "Count / Cost", "numeric"),
                ]),
            ]},
        ], specialized_view="pareto"),
        _form("scatterplot_worksheet", "Scatterplot Worksheet", cat5, "Plot continuous X vs Y pairs with linear trendline inside Workspace forms.", [
            {"id": "scat", "title": "XY Data Pairs", "fields": [
                _f("x_label", "X Axis Label", "text", defaultValue="Input X"),
                _f("y_label", "Y Axis Label", "text", defaultValue="Output Y"),
                _f("rows", "Points", "repeating_table", columns=[
                    _col("x", "X", "numeric"),
                    _col("y", "Y", "numeric"),
                ]),
            ]},
        ], specialized_view="scatter"),
        _form("histogram_worksheet", "Histogram Worksheet", cat5, "Visualize numeric measurement distribution & spec limits directly in Workspace.", [
            {"id": "hist", "title": "Values", "fields": [_f("rows", "Observations", "repeating_table", columns=[_col("val", "Measured Value", "numeric")])]},
        ]),
        _form("time_series_worksheet", "Time Series / Run Chart Worksheet", cat5, "Track KPI performance chronologically across shifts/weeks.", [
            {"id": "tsw", "title": "Time Sequence", "fields": [_f("rows", "Periods", "repeating_table", columns=[_col("period", "Date / Period", "text"), _col("value", "Metric Value", "numeric"), _col("target", "Target", "numeric")])]},
        ]),
        _form("impact_effort_matrix", "Impact vs. Effort 2x2 Matrix", cat5, "Classify Quick Wins, Major Projects, Fill-Ins & Thankless Tasks.", [
            {"id": "ie", "title": "Ideas Scoring", "fields": [
                _f("rows", "Ideas", "repeating_table", columns=[
                    _col("idea", "Countermeasure / Idea", "text"),
                    _col("impact", "Impact (1-10)", "numeric"),
                    _col("effort", "Effort (1-10)", "numeric"),
                    _col("quadrant", "Quadrant", "formula", formula="IF(impact >= 5, IF(effort <= 5, 'Quick Win', 'Major Project'), IF(effort <= 5, 'Fill-In', 'Defer'))"),
                ]),
            ]},
        ]),
        _form("risk_matrix_5x5", "Risk Matrix (5x5 Likelihood x Severity)", cat5, "Visual 5x5 risk heatmap.", [
            {"id": "rm5", "title": "Risk Items", "fields": [_f("rows", "Items", "repeating_table", columns=[_col("risk", "Risk", "text"), _col("l", "L (1-5)", "numeric"), _col("s", "S (1-5)", "numeric"), _col("score", "Score", "formula", formula="l * s")])]},
        ]),
        _form("stakeholder_grid", "Stakeholder Power-Interest Grid", cat5, "Map stakeholders into Manage Closely, Keep Satisfied, Keep Informed & Monitor.", [
            {"id": "sg", "title": "Power vs Interest", "fields": [_f("rows", "Stakeholders", "repeating_table", columns=[_col("name", "Name", "text"), _col("power", "Power (1-10)", "numeric"), _col("interest", "Interest (1-10)", "numeric")])]},
        ]),
        _form("priority_pick_chart", "Priority Pick Chart", cat5, "Fast Kaizen categorization: Possible / Implement / Challenge / Kill.", [
            {"id": "pk", "title": "PICK Classification", "fields": [_f("rows", "Ideas", "repeating_table", columns=[_col("idea", "Idea", "text"), _col("bucket", "PICK", "dropdown", options=["Implement (High Benefit / Easy)", "Possible (Low Benefit / Easy)", "Challenge (High Benefit / Hard)", "Kill (Low Benefit / Hard)"])])]},
        ]),

        # --- Category 6: Statistical Analysis Capture Forms (15 — Full Screenshot A-Z Parity) ---
        _std_capture_form("hypothesis_1sample_capture", "1-Sample Hypothesis Test", "1-sample-t", [_f("test_value", "Hypothesized Target (mu0)", "numeric")]),
        _std_capture_form("hypothesis_2sample_capture", "2-Sample Hypothesis Test", "2-sample-t", [_f("group_names", "Comparison Groups (Before vs After / Line A vs B)", "text")]),
        _std_capture_form("anova_capture", "ANOVA", "one-way-anova", [_f("levels", "Factor Levels Compared", "text")]),
        _std_capture_form("attribute_agreement_capture", "Attribute Agreement Analysis", "attribute-agreement", [_f("appraisers", "Appraisers & Samples", "text"), _f("kappa", "Overall Fleiss' Kappa", "numeric")]),
        _std_capture_form("binary_logistic_capture", "Binary Logistic Regression Analysis", "binary-logistic", [_f("auc", "ROC AUC / Concordant %", "numeric")]),
        _std_capture_form("blank_analysis_capture", "Blank Analysis Capture", "descriptive", [_f("analysis_type", "Statistical Method Used", "text")]),
        _std_capture_form("chi_square_capture", "Chi-Square / Proportion Test", "chi-square", [_f("categories", "Categories Tested", "text")]),
        _std_capture_form("normality_capture", "Normality Test", "normality", [_f("ad_stat", "Anderson-Darling Stat", "numeric")]),
        _std_capture_form("regression_capture", "Regression Analysis", "regression", [_f("equation", "Fitted Equation Y=f(X) (Monte Carlo Compatible)", "memo"), _f("r_sq_adj", "R-sq Adjusted (%)", "numeric")]),
        _std_capture_form("doe_capture", "DOE Analysis", "doe-analyze", [_f("design_type", "Design Type (2^k / RSM / Mixture)", "text"), _f("optimal_setting", "Optimal Factor Settings", "text")]),
        _std_capture_form("capability_capture", "Capability Analysis", "capability-normal", [_f("lsl", "LSL", "numeric"), _f("usl", "USL", "numeric"), _f("cpk", "Cpk / Ppk", "numeric")]),
        _std_capture_form("capability_attr_capture", "Capability Analysis — Attribute", "spc-p", [_f("dpmo", "Observed DPMO / % Defective", "numeric")]),
        _std_capture_form("msa_gage_rr_capture", "MSA / Gage R&R Study", "gage-rr-crossed", [_f("pct_study_var", "% Study Variation (Gage R&R)", "numeric"), _f("ndc", "Number of Distinct Categories (ndc)", "numeric")]),
        _std_capture_form("spc_capture", "SPC Control Chart", "spc-imr", [_f("chart_type", "Chart Type (I-MR / Xbar-R / P)", "text"), _f("ooc_count", "Out-of-Control Signals", "numeric")]),
        _form("xy_registry", "X-Variables & Y-Metrics Registry", "Statistical Analysis Capture", "Master project registry synchronizing X/Y variables across Process Maps, C&E Matrix & Monte Carlo.", [
            {"id": "reg", "title": "Project Variable Dictionary", "fields": [
                _f("rows", "Variables", "repeating_table", columns=[
                    _col("name", "Variable Name", "text"),
                    _col("kind", "Role", "dropdown", options=["Y (Output / CTQ)", "X (Controllable)", "X (Noise)", "X (SOP)"]),
                    _col("units", "Units", "text"),
                    _col("spec", "Spec / Operating Range", "text"),
                    _col("source_tool", "Origin Tool", "text"),
                ]),
            ]},
        ]),
        # --- Phase 4 Minitab Standard Parity Additions (23 Forms) ---
        _form("project_today", "Project Today", cat1, "Executive project health, methodology, current phase, phase gate readiness & schedule overview.", [
            {"id": "pt_hdr", "title": "Project Identification", "fields": [
                _f("project_name", "Project Name", "text", connectedFieldId="project_title"),
                _f("project_leader", "Project Leader", "text", connectedFieldId="project_lead"),
                _f("sponsor", "Sponsor", "text", connectedFieldId="project_sponsor"),
                _f("methodology", "Methodology", "dropdown", options=["DMAIC", "CDOV", "PDCA", "8D", "PPAP", "Kaizen Event", "Basic Project", "Just Do It", "QFD", "Other"]),
            ]},
            {"id": "pt_status", "title": "Project Status & Health", "fields": [
                _f("status", "Status", "dropdown", options=["Not Started", "In Progress", "Completed", "On Hold", "Cancelled"]),
                _f("health", "Project Health", "dropdown", options=["Green", "Yellow", "Red"]),
                _f("current_phase", "Current Phase", "text"),
                _f("gate_ready", "Ready for Phase Gate Review", "dropdown", options=["No", "Yes"]),
                _f("start_date", "Start Date", "date"),
                _f("due_date", "Due Date", "date"),
                _f("phase_data", "Phase Schedule Data", "repeating_table", columns=[
                    _col("order", "Order", "numeric"),
                    _col("phase_name", "Phase Name", "text"),
                    _col("start_date", "Start Date", "date"),
                    _col("gate_date", "Phase Gate Review Date", "date"),
                    _col("duration_days", "Duration (days)", "numeric"),
                ]),
            ]},
        ], pinned=True),
        _form("financial_data_monthly", "Financial Data (Monthly Data Entry)", cat1, "Track monthly annualized hard & soft financial savings with cumulative rollup.", [
            {"id": "fin_mo", "title": "Monthly Hard & Soft Savings ($)", "fields": [
                _f("currency", "Currency", "dropdown", options=["USD ($)", "EUR (€)", "INR (₹)", "GBP (£)"]),
                _f("rows", "Monthly Entries", "repeating_table", columns=[
                    _col("month", "Month", "text"),
                    _col("hard_savings", "Hard Savings", "numeric"),
                    _col("soft_savings", "Soft Savings", "numeric"),
                    _col("costs", "Implementation Costs", "numeric"),
                    _col("net_savings", "Net Savings", "formula", formula="hard_savings + soft_savings - costs"),
                ]),
            ]},
        ]),
        _form("interactive_checklist", "Checklist", cat1, "Interactive audit & readiness checklist with completion status and notes.", [
            {"id": "chk", "title": "Activity Checklist", "fields": [
                _f("activity", "Activity / Scope", "text"),
                _f("rows", "Checklist Items", "repeating_table", columns=[
                    _col("item", "Checklist Item", "text"),
                    _col("status", "Checked Status", "dropdown", options=["Checked", "Not Checked", "N/A"]),
                    _col("owner", "Owner", "text"),
                    _col("notes", "Notes", "text"),
                ]),
            ]},
        ]),
        _form("competency_matrix", "Competency Matrix", cat1, "Assess team competencies on 4 levels and identify training gaps (shortage/surplus).", [
            {"id": "comp", "title": "Team Competency Assessment", "fields": [
                _f("objective", "Objective", "memo"),
                _f("rows", "Competency Rows", "repeating_table", columns=[
                    _col("competency", "Competency / Skill", "text"),
                    _col("people_req", "People Required", "numeric"),
                    _col("person_1", "Team Member Level", "dropdown", options=["○ Training Needed", "◎ Training in Progress", "◉ Trained and Competent", "● Advanced Competency"]),
                    _col("meeting_req", "People Meeting Req.", "numeric"),
                    _col("gap", "Shortage / Surplus", "formula", formula="meeting_req - people_req"),
                    _col("plan", "Training Plan / Notes", "text"),
                ]),
                _f("conclusion", "Conclusion", "memo"),
            ]},
        ]),
        _form("harvey_balls_matrix", "Harvey Balls Matrix", cat1, "Visual 5-step Harvey Ball comparison matrix (100% / 75% / 50% / 25% / 0%) with weighted overall scores.", [
            {"id": "hb", "title": "Harvey Balls Evaluation", "fields": [
                _f("objective", "Objective", "memo"),
                _f("color_scheme", "Relative Score Colors", "dropdown", options=["Dark – Light", "Red – Green", "Red – Blue", "None"]),
                _f("rows", "Evaluation Matrix", "repeating_table", columns=[
                    _col("item", "Alternative / Criterion", "text"),
                    _col("weight", "Weight", "numeric"),
                    _col("score_1", "Criteria 1 Ball", "dropdown", options=["● (100%)", "◕ (75%)", "◑ (50%)", "◔ (25%)", "○ (0%)"]),
                    _col("score_2", "Criteria 2 Ball", "dropdown", options=["● (100%)", "◕ (75%)", "◑ (50%)", "◔ (25%)", "○ (0%)"]),
                    _col("overall_pct", "Overall Score (%)", "numeric"),
                    _col("notes", "Notes", "text"),
                ]),
                _f("conclusion", "Conclusion", "memo"),
            ]},
        ]),
        _form("ppap_requirements_checklist", "PPAP Requirements Checklist", cat1, "AIAG 18-Element PPAP submission readiness & level checklist.", [
            {"id": "ppap_chk", "title": "18-Element PPAP Checklist", "fields": [
                _f("submission_level", "AIAG Submission Level", "dropdown", options=["Level 1 — PSW Only", "Level 2 — PSW + Limited Supporting Data", "Level 3 — PSW + Full Product Samples & Supporting Data", "Level 4 — PSW + Customer-Defined Requirements", "Level 5 — On-Site Review"]),
                _f("rows", "PPAP Elements (1–18)", "repeating_table", columns=[
                    _col("elem_no", "Element #", "text"),
                    _col("requirement", "PPAP Requirement", "text"),
                    _col("required", "Required (S/R)", "dropdown", options=["S — Submit", "R — Retain at Mfg", "N/A"]),
                    _col("status", "Status", "dropdown", options=["Not Started", "In Progress", "Complete", "Approved"]),
                    _col("owner", "Owner", "text"),
                ]),
            ]},
        ]),
        _form("p_diagram", "P-Diagram", cat4, "Robust design Parameter Diagram mapping Inputs, System, Noise Factors, Control Factors, Ideal Outputs & Error States.", [
            {"id": "pd_hdr", "title": "System Identification", "fields": [
                _f("system_name", "System / Function Name", "text", connectedFieldId="project_title"),
                _f("inputs", "Signal / Inputs", "memo"),
                _f("outputs", "Intended Outputs (Ideal Functions)", "memo"),
            ]},
            {"id": "pd_factors", "title": "Variation & Control Mapping", "fields": [
                _f("noise_factors", "Noise Factors (Piece-to-Piece, Degradation, Environment, Usage)", "repeating_table", columns=[
                    _col("category", "Noise Type", "dropdown", options=["Piece-to-Piece Variation", "Change Over Time", "Customer Usage", "External Environment", "System Interactions"]),
                    _col("factor", "Noise Factor", "text"),
                    _col("severity", "Impact (H/M/L)", "dropdown", options=["High", "Medium", "Low"]),
                ]),
                _f("control_factors", "Control Factors & Error States", "repeating_table", columns=[
                    _col("control_factor", "Controllable Design Parameter", "text"),
                    _col("nominal_range", "Levels / Operating Range", "text"),
                    _col("error_state", "Error State (Undesired Failure Mode)", "text"),
                ]),
            ]},
        ], pinned=True),
        _form("kano_model_qfd", "Kano Model for QFD", cat4, "QFD-linked Kano customer requirement classification feeding Pairwise Comparison and House of Quality.", [
            {"id": "kq_hdr", "title": "Customer Requirement Classification", "fields": [
                _f("product_name", "Product / Subsystem", "text", connectedFieldId="project_title"),
                _f("rows", "Requirements", "repeating_table", columns=[
                    _col("requirement", "Customer Requirement", "text"),
                    _col("met", "If Met (Functional)", "dropdown", options=["Like", "Must-Be", "Neutral", "Live With", "Dislike"]),
                    _col("not_met", "If Not Met (Dysfunctional)", "dropdown", options=["Like", "Must-Be", "Neutral", "Live With", "Dislike"]),
                    _col("importance", "Importance (1–9)", "numeric"),
                    _col("category", "Kano Category", "dropdown", options=["A — Attractive", "O — One-Dimensional", "M — Must-Be", "I — Indifferent", "R — Reverse"]),
                ]),
            ]},
        ]),
        _form("design_scorecard_perf", "Design Scorecard - Performance", cat4, "Track critical performance criteria DPU, DPMO, Yield, ST/LT Sigma with continuous/attribute data.", [
            {"id": "dsp", "title": "Performance Scorecard", "fields": [
                _f("product", "Product", "text", connectedFieldId="project_title"),
                _f("rows", "Critical Performance Criteria", "repeating_table", columns=[
                    _col("criterion", "Performance Criterion", "text"),
                    _col("qty", "Opportunities (Qty)", "numeric"),
                    _col("mean", "Mean", "numeric"),
                    _col("stdev", "Std Dev", "numeric"),
                    _col("lsl", "LSL", "numeric"),
                    _col("usl", "USL", "numeric"),
                    _col("dpu", "DPU", "numeric"),
                    _col("notes", "Notes", "text"),
                ]),
            ]},
        ]),
        _form("design_scorecard_part", "Design Scorecard - Part", cat4, "Roll up critical Design Parameters, Part DPU, DPMO, Supplier sourcing and unit Cost.", [
            {"id": "dsp_part", "title": "Part Scorecard", "fields": [
                _f("product", "Product", "text", connectedFieldId="project_title"),
                _f("rows", "Critical Design Parameters", "repeating_table", columns=[
                    _col("parameter", "Design Parameter", "text"),
                    _col("part_name", "Part Name / #", "text"),
                    _col("supplier", "Supplier", "text"),
                    _col("qty", "Qty", "numeric"),
                    _col("cost", "Cost ($)", "numeric"),
                    _col("dpu", "DPU", "numeric"),
                    _col("notes", "Notes", "text"),
                ]),
            ]},
        ]),
        _form("scorecard_summary", "Scorecard Summary", cat4, "Roll up Total Opportunities, Total DPU, Yield, DPMO, ST Sigma, and LT Sigma across Performance and Part scorecards.", [
            {"id": "sc_sum", "title": "Overall Design Scorecard Rollup", "fields": [
                _f("rows", "Summary Domains", "repeating_table", columns=[
                    _col("domain", "Domain", "dropdown", options=["Performance", "Part", "Process"]),
                    _col("opportunities", "# Opportunities", "numeric"),
                    _col("total_dpu", "Total DPU", "numeric"),
                    _col("yield_pct", "Yield (%)", "numeric"),
                    _col("dpmo", "DPMO", "formula", formula="total_dpu / opportunities * 1000000"),
                    _col("st_sigma", "ST Sigma", "numeric"),
                    _col("lt_sigma", "LT Sigma", "numeric"),
                ]),
            ]},
        ]),
        _form("ppap_psw", "Part Submission Warrant (PSW)", cat4, "Formal AIAG Part Submission Warrant for supplier part approval sign-off.", [
            {"id": "psw_info", "title": "Part & Supplier Information", "fields": [
                _f("part_name", "Part Name", "text"),
                _f("part_number", "Customer Part Number", "text"),
                _f("drawing_rev", "Engineering Drawing Rev / Date", "text"),
                _f("supplier_name", "Organization / Supplier Name", "text"),
                _f("submission_reason", "Reason for Submission", "dropdown", options=["Initial Submission", "Engineering Change(s)", "Tooling Transfer / Refurbishment", "Sub-Supplier Change", "Other"]),
                _f("declaration", "Authorization & Declaration", "memo"),
            ]},
        ]),
        _form("ppap_aar", "Appearance Approval Report (AAR)", cat4, "Record color, gloss, texture, and metallic master evaluations for appearance parts.", [
            {"id": "aar_hdr", "title": "Appearance Evaluation", "fields": [
                _f("part_no", "Part Number & Name", "text"),
                _f("drawing_no", "Drawing / Color Suffix", "text"),
                _f("eval_rows", "Color / Grain Measurements", "repeating_table", columns=[
                    _col("surface", "Surface / Area", "text"),
                    _col("dl", "dL*", "numeric"),
                    _col("da", "da*", "numeric"),
                    _col("db", "db*", "numeric"),
                    _col("gloss", "Gloss (60°)", "numeric"),
                    _col("disposition", "Disposition", "dropdown", options=["Approved", "Rejected"]),
                ]),
            ]},
        ]),
        _form("preventative_maintenance", "Preventative Maintenance", cat3, "Define Cycle Count, Elapsed Time, and Parameter Value PM triggers with USL/LSL thresholds.", [
            {"id": "pm_doc", "title": "Equipment & Procedure Details", "fields": [
                _f("equipment", "Description & Location of Equipment", "text"),
                _f("proc_ref", "Maintenance Procedure Reference", "text"),
                _f("pm_required", "Preventative Maintenance Required", "memo"),
            ]},
            {"id": "pm_trig", "title": "Preventative Maintenance Triggers", "fields": [
                _f("cycle_trigger", "Cycle Count Trigger (# of Cycles)", "numeric"),
                _f("elapsed_trigger", "Elapsed Time Trigger (hrs / days)", "text"),
                _f("param_name", "Monitored Parameter", "text"),
                _f("param_lsl", "Parameter LSL", "numeric"),
                _f("param_usl", "Parameter USL", "numeric"),
                _f("how_measured", "How Measured & Reported", "text"),
            ]},
        ]),
        _form("true_north_metrics", "True North Metrics", cat3, "Enterprise Kaizen True North alignment across Human Development, Quality, Delivery/Lead Time & Cost/Productivity.", [
            {"id": "tn_grid", "title": "True North Pillars (Current vs. Target)", "fields": [
                _f("rows", "True North Metrics", "repeating_table", columns=[
                    _col("pillar", "True North Pillar", "dropdown", options=["Human Development", "Quality", "Delivery / Lead Time", "Cost / Productivity"]),
                    _col("metric", "Metric", "text"),
                    _col("current", "Current", "numeric"),
                    _col("target", "Target", "numeric"),
                    _col("units", "Units", "text"),
                ]),
            ]},
        ]),
        _form("line_balancing_process_map", "Line Balancing - Process Map", cat3, "Balance Process Map operation cycle times against Takt Time with What-If simulation.", [
            {"id": "lbp", "title": "Line Balance vs Takt Time", "fields": [
                _f("takt_time", "Takt Time (sec)", "numeric"),
                _f("rows", "Operations (Activities)", "repeating_table", columns=[
                    _col("operation", "Operation / Step", "text"),
                    _col("cycle_time", "Cycle Time (sec)", "numeric"),
                    _col("what_if_ct", "What-If Cycle Time (sec)", "numeric"),
                    _col("daily_prod", "Daily Production", "numeric"),
                ]),
            ]},
        ]),
        _form("line_balancing_vsm", "Line Balancing - VSM", cat3, "Balance Value Stream Map operation cycle times against Takt Time with What-If modeling.", [
            {"id": "lbv", "title": "VSM Line Balance vs Takt Time", "fields": [
                _f("takt_time", "Takt Time (sec)", "numeric"),
                _f("rows", "Operations (VSM Shape Data)", "repeating_table", columns=[
                    _col("operation", "VSM Process Step", "text"),
                    _col("cycle_time", "Cycle Time (sec)", "numeric"),
                    _col("what_if_ct", "What-If Cycle Time (sec)", "numeric"),
                    _col("daily_prod", "Daily Production", "numeric"),
                ]),
            ]},
        ]),
        _form("value_scoping", "Value Scoping", cat3, "Define value stream boundaries, customer demand, baseline financials & Kaizen scope.", [
            {"id": "vs", "title": "Value Stream Scoping", "fields": [
                _f("product_family", "Product Family", "text", connectedFieldId="project_title"),
                _f("customer_demand", "Customer Demand / Period", "text"),
                _f("start_end", "Door-to-Door Boundaries", "memo"),
                _f("target_impact", "Target Lead Time / Cost Improvement", "memo"),
            ]},
        ]),
        _std_capture_form("doe_planning", "DOE Planning", "doe-create", [
            _f("design_type", "Design Type", "dropdown", options=["2k Full Factorial", "2k Fractional Factorial", "Split-Plot Factorial", "Plackett-Burman Factorial", "General Full Factorial", "Central Composite Response Surface", "Box-Behnken Response Surface", "Simplex Centroid Mixture", "Simplex Lattice Mixture", "Extreme Vertices Mixture", "Taguchi", "Other"]),
            _f("runs_per_rep", "# Runs per Full Replication", "numeric", defaultValue=8),
            _f("replicates", "Number of Replicates", "numeric", defaultValue=1),
            _f("factors_tbl", "Experimental Factors", "repeating_table", columns=[
                _col("factor", "Factor Description", "text"),
                _col("ftype", "Type", "dropdown", options=["Continuous", "Categorical"]),
                _col("n_levels", "# of Levels", "numeric"),
                _col("levels", "Levels (Low / High)", "text"),
            ]),
            _f("readiness_notes", "Randomization, Blocking & Safety Notes", "memo"),
            _f("approved_by", "Approved By", "text"),
        ]),
        _std_capture_form("kruskal_wallis_capture", "Kruskal-Wallis Test", "kruskal-wallis", [_f("h_stat", "H Statistic / Medians Compared", "text")]),
        _std_capture_form("equal_variances_capture", "Equal Variances Test", "equal-variances", [_f("levene_p", "Multiple Comparisons / Levene P-Value", "numeric")]),
        _std_capture_form("gage_linearity_capture", "Gage Linearity & Bias Study", "gage-linearity", [
            _f("n_standards", "# Qualified Standards", "numeric"),
            _f("n_repeats", "# Repeat Measurements", "numeric"),
            _f("pct_linearity", "% Linearity", "numeric"),
            _f("avg_bias", "Average Bias / % Bias", "text"),
        ]),
        _std_capture_form("graph_your_data_capture", "Graph Your Data", "descriptive", [_f("graph_type", "Plot Type & Variable Grouping Description", "memo")]),
    ]
    return forms


FORM_CATALOG: list[dict[str, Any]] = build_form_catalog()


def get_workspace_catalog() -> dict[str, Any]:
    """Return full Workspace catalog metadata for backend/frontend synchronization."""
    return {
        "roadmaps": ROADMAP_TEMPLATES,
        "diagrams": DIAGRAM_CATALOG,
        "forms": FORM_CATALOG,
        "triz_parameters": TRIZ_39_PARAMETERS,
        "triz_principles": TRIZ_40_PRINCIPLES,
        "counts": {
            "roadmaps": len(ROADMAP_TEMPLATES),
            "diagrams": len(DIAGRAM_CATALOG),
            "forms": len(FORM_CATALOG),
        },
    }


def evaluate_form_document(
    template_id: str,
    values: dict[str, Any],
) -> dict[str, Any]:
    """Deterministically evaluate formulas & domain summaries for a Workspace form."""
    tpl = next((f for f in FORM_CATALOG if f["id"] == template_id), None)
    if tpl is None:
        raise ValueError(f"Unknown Workspace form template: {template_id!r}")

    out_values = dict(values or {})
    scalar_env: dict[str, Any] = {}
    for k, v in out_values.items():
        if isinstance(v, (int, float, str, bool)) or v is None:
            scalar_env[k] = v

    # Evaluate scalar & repeating_table formula cells cleanly
    for sec in tpl.get("sections", []):
        for fld in sec.get("fields", []):
            fid = fld["id"]
            if fld["type"] == "formula" and fld.get("formula"):
                val = safe_eval_form_formula(fld["formula"], scalar_env)
                out_values[fid] = val
                scalar_env[fid] = val
            elif fld["type"] == "repeating_table":
                rows = out_values.get(fid)
                if not isinstance(rows, list):
                    continue
                new_rows = []
                for row in rows:
                    if not isinstance(row, dict):
                        continue
                    r_env = {**scalar_env, **row}
                    r_out = dict(row)
                    for col in fld.get("columns", []):
                        if col["type"] == "formula" and col.get("formula"):
                            c_val = safe_eval_form_formula(col["formula"], r_env)
                            r_out[col["key"]] = c_val
                            r_env[col["key"]] = c_val
                    new_rows.append(r_out)
                out_values[fid] = new_rows

    derived: dict[str, Any] = {}
    if template_id == "kano_model":
        derived["kano_summary"] = summarize_kano_responses(out_values.get("responses") or [])
    elif template_id == "force_field":
        derived["force_field_summary"] = compute_force_field_summary(
            out_values.get("driving") or [],
            out_values.get("restraining") or [],
        )
    elif template_id == "ce_matrix":
        w = [
            float(out_values.get("y1_weight") or 0),
            float(out_values.get("y2_weight") or 0),
            float(out_values.get("y3_weight") or 0),
            float(out_values.get("y4_weight") or 0),
        ]
        rows = [
            {
                **r,
                "impacts": [r.get("c1", 0), r.get("c2", 0), r.get("c3", 0), r.get("c4", 0)],
            }
            for r in (out_values.get("rows") or [])
        ]
        derived["ce_ranked"] = compute_ce_matrix_scores(w, rows)
    elif template_id == "pugh_matrix":
        rows = out_values.get("rows") or []
        weights = [float(r.get("weight") or 1.0) for r in rows]
        ratings = {
            "Concept A": [int(r.get("c1") or 0) for r in rows],
            "Concept B": [int(r.get("c2") or 0) for r in rows],
            "Concept C": [int(r.get("c3") or 0) for r in rows],
        }
        derived["pugh_summary"] = compute_pugh_scores(weights, ratings)
    elif template_id.startswith("qfd_phase"):
        key = "whats" if template_id == "qfd_phase1" else "rows"
        rows = out_values.get(key) or []
        w_key = "importance" if template_id == "qfd_phase1" else "imp"
        imps = [float(r.get(w_key) or 0) for r in rows]
        rel = [
            [float(r.get("h1") or 0), float(r.get("h2") or 0), float(r.get("h3") or 0), float(r.get("h4") or 0)]
            for r in rows
        ]
        derived["qfd_weights"] = compute_qfd_weights(imps, rel)
    elif template_id == "kanban_sizing":
        derived["kanban_summary"] = compute_kanban_sizing(
            float(out_values.get("daily_demand") or 0),
            float(out_values.get("lead_time_days") or 0),
            float(out_values.get("safety_factor_pct") or 0),
            float(out_values.get("container_qty") or 1),
        )

    return {"template_id": template_id, "values": out_values, "derived": derived}
