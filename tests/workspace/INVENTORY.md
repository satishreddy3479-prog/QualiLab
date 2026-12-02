# Workspace Module — Complete Codebase Inventory (Phase 1)

Generated from `stat_engine/workspace/template_catalog.py`, `WorkspaceMenuItems.tsx`, `WorkspaceCanvas.tsx`, `CanvasInspector.tsx`, `WorkspaceApp.tsx`, and `WorkspaceBackstageModal.tsx`.

## 1. Summary Counts

- **Diagrams:** 17
- **Forms / Templates:** 118
- **Simulation Workbenches:** 1 (`Monte Carlo Simulation`)
- **Total Workspace Tools:** 136
- **Structured Project Roadmaps:** 9 (+ `Tools-Only Project` mode)

## 2. Category Filter Pills (`WorkspaceBackstageModal.tsx`)

Fixed pills: `All`, `Pinned` (+ conditional `My Saved Templates` when custom templates exist)

- **Process Mapping**: 4 diagrams, 0 forms
- **Value Stream Mapping**: 2 diagrams, 0 forms
- **Root Cause & Brainstorming**: 11 diagrams, 0 forms
- **Project Management & Strategic Planning**: 0 diagrams, 28 forms
- **Process Improvement, RCA & Problem Solving**: 0 diagrams, 26 forms
- **Lean Improvement**: 0 diagrams, 21 forms
- **Product Development (DFSS)**: 0 diagrams, 16 forms
- **Graphs & Visual Worksheets**: 0 diagrams, 12 forms
- **Statistical Analysis Capture**: 0 diagrams, 15 forms

## 3. All 136 Workspace Tools by Category

### Built-in Simulation Workbench (1)
- `monte_carlo`: **Monte Carlo Simulation** (Category: Simulation, Optimization & Sensitivity; Pinned: `True`)

### Diagrams (17)

| # | ID | Name | Category | Pinned |
|---|---|---|---|---|
| 1 | `process_map` | Process Map (Flowchart) | Process Mapping | True |
| 2 | `cross_functional_map` | Cross-Functional Process Map | Process Mapping | False |
| 3 | `macro_process_map` | High-Level Macro Process Map | Process Mapping | False |
| 4 | `sipoc_diagram` | SIPOC Diagram | Process Mapping | True |
| 5 | `vsm_blank` | Value Stream Map (Blank) | Value Stream Mapping | False |
| 6 | `vsm_4_process` | Value Stream Map - 4 Process | Value Stream Mapping | True |
| 7 | `fishbone_6m` | Fishbone (Cause and Effect - 6M) | Root Cause & Brainstorming | True |
| 8 | `fishbone_4s` | 4S Fishbone | Root Cause & Brainstorming | False |
| 9 | `fishbone_8p` | 8P Fishbone | Root Cause & Brainstorming | False |
| 10 | `fishbone_simple` | Fishbone (Simple / Blank) | Root Cause & Brainstorming | False |
| 11 | `why_why_tree` | Why-Why Tree Diagram | Root Cause & Brainstorming | False |
| 12 | `ctq_tree` | CTQ Tree | Root Cause & Brainstorming | True |
| 13 | `idea_map` | Idea Map | Root Cause & Brainstorming | True |
| 14 | `mind_map` | Mind Map | Root Cause & Brainstorming | True |
| 15 | `affinity_diagram` | Affinity Diagram | Root Cause & Brainstorming | False |
| 16 | `org_chart` | Organizational Chart | Root Cause & Brainstorming | False |
| 17 | `customer_journey` | Customer Journey Map | Root Cause & Brainstorming | False |

### Forms & Templates (118)

#### Project Management & Strategic Planning (28)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `project_charter` | Project Charter | True | `-` | - |
| 2 | `financial_data` | Financial Data & ROI | False | `-` | - |
| 3 | `raci_matrix` | RACI Matrix | True | `-` | - |
| 4 | `team_roles` | Team Members & Roles | False | `-` | - |
| 5 | `task_action_plan` | Task / Action Plan | False | `-` | - |
| 6 | `action_plan_30_60_90` | 30-60-90 Action Plan | False | `-` | - |
| 7 | `project_prioritization` | Project Prioritization Matrix | True | `-` | - |
| 8 | `stakeholder_analysis` | Stakeholder Analysis | False | `-` | - |
| 9 | `communication_plan` | Communication Plan | False | `-` | - |
| 10 | `dmaic_tollgate` | DMAIC Tollgate Review | False | `-` | - |
| 11 | `cdov_gate_review` | CDOV Phase Gate Review | False | `-` | - |
| 12 | `pdca_tracking` | PDCA Project Tracking Form | False | `pdca` | - |
| 13 | `a3_form` | A3 Form (Single-Page Storyboard w/ Nested Subforms) | True | `a3` | - |
| 14 | `swot_analysis` | SWOT Analysis (2x2 Grid) | False | `swot` | - |
| 15 | `swot_strategy` | SWOT Analysis with Strategy (3x3 TOWS) | False | `swot_tows` | - |
| 16 | `pest_analysis` | PEST / PESTLE Analysis | False | `-` | - |
| 17 | `force_field` | Force Field Analysis | False | `force_field` | - |
| 18 | `eight_d_internal_report` | 8D Internal Report | False | `report_8d` | - |
| 19 | `eight_d_customer_report` | 8D Customer Report | False | `report_8d` | - |
| 20 | `eight_d_action_items` | 8D Action Items & Containment Log | False | `-` | - |
| 21 | `risk_register` | Project Risk Register & Mitigation | False | `-` | - |
| 22 | `project_closure` | Project Closure & Lessons Learned | False | `-` | - |
| 23 | `copq_sheet` | Cost of Poor Quality (COPQ) | False | `-` | - |
| 24 | `meeting_minutes` | Meeting Minutes | True | `-` | - |
| 25 | `project_funnel` | Project Funnel / Pipeline | False | `-` | - |
| 26 | `elevator_speech` | Elevator Speech | False | `-` | - |
| 27 | `audit_plan` | Audit Plan | False | `-` | - |
| 28 | `blank_form` | Blank Form (Custom Authoring) | False | `-` | - |

#### Process Improvement, RCA & Problem Solving (26)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `sipoc` | SIPOC (Suppliers-Inputs-Process-Outputs-Customers) | True | `-` | - |
| 2 | `ce_matrix` | C&E Matrix (X-Y Cause & Effect Matrix) | True | `ce_matrix` | - |
| 3 | `fmea_traditional` | FMEA (Traditional General) | False | `fmea` | - |
| 4 | `dfmea_traditional` | DFMEA (Design FMEA - Traditional) | True | `fmea` | - |
| 5 | `pfmea_traditional` | PFMEA (Process FMEA - Traditional) | True | `fmea` | - |
| 6 | `pfmea_aiag_vda` | AIAG-VDA PFMEA (2019 Action Priority H/M/L) | False | `fmea` | - |
| 7 | `dfmea_aiag_vda` | AIAG-VDA DFMEA (2019 Action Priority H/M/L) | False | `fmea` | - |
| 8 | `control_plan` | Control Plan (AIAG Prototype / Pre-Launch / Production) | True | `control_plan` | - |
| 9 | `five_whys` | Five Whys (Multi-Branch RCA) | False | `-` | - |
| 10 | `five_w1h` | 5W1H Problem Solving Sheet | False | `-` | RCA Extension |
| 11 | `is_is_not` | Is / Is Not Problem Matrix | False | `-` | - |
| 12 | `catwoe` | CATWOE Analysis | False | `-` | - |
| 13 | `impact_analysis` | Impact Analysis | False | `-` | - |
| 14 | `solution_desirability` | Solution Desirability Matrix | False | `-` | - |
| 15 | `solution_selection` | Solution Selection Matrix | False | `-` | - |
| 16 | `solution_implementation` | Solution Implementation Checklist | False | `-` | - |
| 17 | `operational_definition` | Operational Definition Form | False | `-` | - |
| 18 | `data_collection_plan` | Data Collection Plan | False | `-` | - |
| 19 | `measurement_systems_checklist` | Measurement Systems Checklist | False | `-` | - |
| 20 | `activity_shape_process_data` | Activity (Shape) Process Data | False | `-` | - |
| 21 | `gemba_walk` | Gemba Walk Observation Sheet | False | `-` | - |
| 22 | `gemba_interview` | Gemba Interview Sheet | False | `-` | - |
| 23 | `process_audit_checklist` | Process Audit Checklist | False | `-` | - |
| 24 | `poka_yoke_assessment` | Error-Proofing / Poka-Yoke Assessment | False | `-` | - |
| 25 | `capa_form` | CAPA (Corrective & Preventive Action) | False | `-` | - |
| 26 | `bottleneck_rca` | Bottleneck Root Cause Sheet | False | `-` | - |

#### Lean Improvement (21)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `five_s_audit` | 5S Audit & Radar Scorecard | False | `-` | - |
| 2 | `activity_shape_lean_data` | Activity (Shape) Lean Data | False | `-` | - |
| 3 | `vsm_shape_data` | Value Stream Map Shape Data Form | False | `-` | - |
| 4 | `work_element_time_study` | Work Element Time Study | False | `-` | - |
| 5 | `waste_analysis_op` | Waste Analysis by Operation (8 Wastes / TIMWOODS) | False | `-` | - |
| 6 | `smed_qco` | Quick Changeover (QCO / SMED) | False | `-` | - |
| 7 | `kanban_sizing` | Kanban & Supermarket Sizing Calculator | False | `-` | - |
| 8 | `line_balancing_yamazumi` | Line Balancing / Operator Balance (Yamazumi) | False | `-` | - |
| 9 | `standard_work_comb` | Standard Work Combination Chart | False | `-` | - |
| 10 | `lean_metrics_comparison` | Lean Metrics Comparison (Current vs Future) | False | `-` | - |
| 11 | `kaizen_charter` | Kaizen Event Charter | False | `-` | - |
| 12 | `kaizen_risk` | Kaizen Event Risk Assessment | False | `-` | - |
| 13 | `va_nva_flow` | Value-Added vs NVA Flow Analysis | False | `-` | - |
| 14 | `vsm_comparison_summary` | VSM Comparison Summary | False | `-` | - |
| 15 | `setup_reduction_plan` | Setup Reduction Execution Plan | False | `-` | - |
| 16 | `tpm_checklist` | Autonomous Maintenance (TPM) Checklist | False | `-` | - |
| 17 | `poka_yoke_log` | Poka-Yoke Verification Log | False | `-` | - |
| 18 | `pull_signal_sizing` | Pull Signal / Milk-Run Sizing Sheet | False | `-` | - |
| 19 | `cell_design_layout` | Cell Design Layout Worksheet | False | `-` | - |
| 20 | `continuous_flow_assessment` | Continuous Flow Readiness Assessment | False | `-` | - |
| 21 | `daily_huddle_board` | Daily Tiered Huddle Board (SQDCP) | False | `-` | - |

#### Product Development (DFSS) (16)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `qfd_phase1` | House of Quality — Phase 1 (VOC -> Design Requirements) | False | `qfd` | - |
| 2 | `qfd_phase2` | QFD Phase 2 (Design Reqs -> Part Characteristics) | False | `qfd` | - |
| 3 | `qfd_phase3` | QFD Phase 3 (Part Chars -> Process Operations) | False | `qfd` | - |
| 4 | `qfd_phase4` | QFD Phase 4 (Process Ops -> Production Controls) | False | `qfd` | - |
| 5 | `kano_model` | Kano Model Questionnaire & Classifier | True | `kano` | - |
| 6 | `pugh_matrix` | Pugh Concept Selection Matrix | True | `pugh` | - |
| 7 | `triz_matrix` | TRIZ 39x39 Technical Contradictions Matrix | False | `triz` | - |
| 8 | `voc_ctq_matrix` | VOC-to-CTQ Translation Matrix | False | `-` | - |
| 9 | `design_scorecard` | DFSS Design Scorecard / DFX Review | False | `-` | - |
| 10 | `critical_parameter_mgmt` | Critical Parameter Management (CPM) Sheet | False | `-` | - |
| 11 | `tolerance_stackup` | Tolerance Stack-Up & Sensitivity Sheet | False | `-` | - |
| 12 | `dvpr` | Design Verification Plan & Report (DVP&R) | False | `-` | - |
| 13 | `morphological_box` | Concept Generation (Morphological Box) | False | `-` | - |
| 14 | `reliability_allocation` | Reliability Allocation Sheet | False | `-` | - |
| 15 | `design_review_signoff` | Design Review Sign-Off | False | `-` | - |
| 16 | `transfer_function_registry` | Transfer Function Registry | False | `-` | - |

#### Graphs & Visual Worksheets (12)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `gantt_chart` | Gantt Chart | True | `gantt` | - |
| 2 | `tasks_gantt_chart` | Tasks Gantt Chart (Milestone Timeline) | False | `gantt` | - |
| 3 | `bar_chart_worksheet` | Bar Chart Worksheet | False | `bar_chart` | - |
| 4 | `cycle_time_bar_chart` | Cycle Time Bar Chart | False | `bar_chart` | - |
| 5 | `pareto_worksheet` | Pareto Chart Worksheet | False | `pareto` | - |
| 6 | `scatterplot_worksheet` | Scatterplot Worksheet | False | `scatter` | - |
| 7 | `histogram_worksheet` | Histogram Worksheet | False | `-` | - |
| 8 | `time_series_worksheet` | Time Series / Run Chart Worksheet | False | `-` | - |
| 9 | `impact_effort_matrix` | Impact vs. Effort 2x2 Matrix | False | `-` | - |
| 10 | `risk_matrix_5x5` | Risk Matrix (5x5 Likelihood x Severity) | False | `-` | - |
| 11 | `stakeholder_grid` | Stakeholder Power-Interest Grid | False | `-` | - |
| 12 | `priority_pick_chart` | Priority Pick Chart | False | `-` | - |

#### Statistical Analysis Capture (15)

| # | ID | Name | Pinned | Specialized View | Badge |
|---|---|---|---|---|---|
| 1 | `hypothesis_1sample_capture` | 1-Sample Hypothesis Test | False | `-` | - |
| 2 | `hypothesis_2sample_capture` | 2-Sample Hypothesis Test | False | `-` | - |
| 3 | `anova_capture` | ANOVA | False | `-` | - |
| 4 | `attribute_agreement_capture` | Attribute Agreement Analysis | False | `-` | - |
| 5 | `binary_logistic_capture` | Binary Logistic Regression Analysis | False | `-` | - |
| 6 | `blank_analysis_capture` | Blank Analysis Capture | False | `-` | - |
| 7 | `chi_square_capture` | Chi-Square / Proportion Test | False | `-` | - |
| 8 | `normality_capture` | Normality Test | False | `-` | - |
| 9 | `regression_capture` | Regression Analysis | False | `-` | - |
| 10 | `doe_capture` | DOE Analysis | False | `-` | - |
| 11 | `capability_capture` | Capability Analysis | False | `-` | - |
| 12 | `capability_attr_capture` | Capability Analysis — Attribute | False | `-` | - |
| 13 | `msa_gage_rr_capture` | MSA / Gage R&R Study | False | `-` | - |
| 14 | `spc_capture` | SPC Control Chart | False | `-` | - |
| 15 | `xy_registry` | X-Variables & Y-Metrics Registry | False | `-` | - |

## 4. All 9 Structured Project Roadmaps & Phase Trees

### 1. DMAIC Project (`dmaic`)
- **Define** (`define`): `project_charter`, `sipoc`, `diagram:process_map`, `voc_ctq_matrix`, `stakeholder_analysis`
- **Measure** (`measure`): `data_collection_plan`, `msa_gage_rr_capture`, `capability_capture`, `diagram:vsm_4_process`, `pareto_worksheet`
- **Analyze** (`analyze`): `diagram:fishbone_6m`, `diagram:why_why_tree`, `five_whys`, `ce_matrix`, `hypothesis_1sample_capture`, `regression_capture`
- **Improve** (`improve`): `solution_desirability`, `pfmea_aiag_vda`, `doe_capture`, `monte_carlo`, `solution_implementation`
- **Control** (`control`): `control_plan`, `audit_plan`, `spc_capture`, `dmaic_tollgate`, `project_closure`

### 2. CDOV Project (DFSS) (`cdov`)
- **Concept** (`concept`): `project_charter`, `kano_model`, `qfd_phase1`, `diagram:ctq_tree`
- **Design** (`design`): `qfd_phase2`, `triz_matrix`, `pugh_matrix`, `dfmea_aiag_vda`
- **Optimize** (`optimize`): `critical_parameter_mgmt`, `tolerance_stackup`, `doe_capture`, `monte_carlo`
- **Verify** (`verify`): `dvpr`, `control_plan`, `capability_capture`, `cdov_gate_review`

### 3. PDCA Project (`pdca`)
- **Plan** (`plan`): `pdca_tracking`, `five_w1h`, `diagram:process_map`, `diagram:fishbone_6m`, `five_whys`
- **Do** (`do`): `solution_implementation`, `standard_work_comb`, `task_action_plan`
- **Check** (`check`): `bar_chart_worksheet`, `pareto_worksheet`, `hypothesis_2sample_capture`
- **Act** (`act`): `control_plan`, `audit_plan`, `project_closure`

### 4. A3 Methodology (`a3`)
- **A3 Storyboard & Evidence** (`storyboard`): `a3_form`, `diagram:vsm_4_process`, `diagram:fishbone_6m`, `pareto_worksheet`, `control_plan`

### 5. 8D Methodology (`8d`)
- **D0-D2 Prepare, Team & Describe** (`d0_d2`): `impact_analysis`, `catwoe`, `team_roles`, `is_is_not`
- **D3 Interim Containment** (`d3`): `eight_d_action_items`, `diagram:process_map`
- **D4 Root Cause & Escape Point** (`d4`): `diagram:fishbone_6m`, `diagram:why_why_tree`, `five_whys`, `five_w1h`
- **D5-D6 Permanent Corrective Actions** (`d5_d6`): `solution_desirability`, `pfmea_aiag_vda`, `solution_implementation`
- **D7-D8 Prevent Recurrence & Reports** (`d7_d8`): `control_plan`, `poka_yoke_assessment`, `eight_d_internal_report`, `eight_d_customer_report`

### 6. Kaizen Event (`kaizen`)
- **Pre-Event Prep** (`pre_event`): `kaizen_charter`, `kaizen_risk`, `diagram:vsm_4_process`, `gemba_walk`
- **Kaizen Event Execution** (`event`): `waste_analysis_op`, `work_element_time_study`, `smed_qco`, `five_s_audit`, `line_balancing_yamazumi`
- **30-Day Sustain** (`sustain`): `lean_metrics_comparison`, `control_plan`, `audit_plan`

### 7. QFD Cascade Project (`qfd`)
- **Phase 1 — Product Planning** (`qfd1`): `voc_ctq_matrix`, `kano_model`, `qfd_phase1`
- **Phase 2 — Part Deployment** (`qfd2`): `qfd_phase2`, `pugh_matrix`
- **Phase 3 — Process Planning** (`qfd3`): `qfd_phase3`, `pfmea_aiag_vda`
- **Phase 4 — Production Control** (`qfd4`): `qfd_phase4`, `control_plan`

### 8. Just Do It Project (`just_do_it`)
- **Execute & Verify** (`execute`): `project_charter`, `solution_implementation`, `bar_chart_worksheet`, `project_closure`

### 9. Custom Project (`custom`)
- **Phase 1** (`phase_1`): `blank_form`, `diagram:process_map`

## 5. Top Menu Bar Items (`WORKSPACE_MENU_KEYS` in `WorkspaceMenuItems.tsx`)

1. **File**: New Tool / Template Gallery..., New DMAIC Project, New PDCA Project, New A3 Project, New Tools-Only Project, Open Project (.qlab)..., Save Project (.qlab), Save Active Tool as Template..., Export Workspace Report (PDF/Word .docx/Excel .xlsx)..., Study Lock / Finalize
2. **Edit**: Undo Canvas Action (Ctrl+Z), Redo Canvas Action (Ctrl+Y), Toggle Brainstorming List Sync, Toggle Snap to Grid, Edit Data Definitions...
3. **Insert**: Process Map, Cross-Functional Swimlanes Map, Value Stream Map (4-Process), SIPOC Diagram, Fishbone (6M), Why-Why Tree, 5W1H, Mind Map / Idea Map, A3 Storyboard Form, PDCA Project Form, SWOT / TOWS Matrix, AIAG-VDA PFMEA, Control Plan (AIAG), Monte Carlo Simulation
4. **Project**: Data Definitions (Project Fields)..., Switch to DMAIC / 8D / Kaizen / CDOV / Tools-Only
5. **Tools**: Browse All 136 Templates & Forms..., Launch Monte Carlo Simulation, Cascade FMEA High Risks -> Control Plan, Clone Current VSM -> Future State
6. **View**: Toggle Workspace Explorer, Toggle Shape Data Inspector, Fit Diagram to Canvas, Reset Zoom 100%, Toggle Dot Grid, Switch to Midnight Observatory / Daylight Studio Theme
7. **Help**: Workspace Command Palette (Ctrl+K), Explore All 136 Templates, Engine Validation Certificate...

## 6. Canvas Toolbars, Stencils, Inspector & Cross-Tool Actions

- **Stencils (40 total across 4 tabs)**:
  - `Flow` (20): `terminator`, `process`, `decision`, `subprocess`, `document`, `multi_document`, `data_io`, `manual_op`, `manual_input`, `delay`, `database`, `stored_data`, `internal_storage`, `preparation`, `inspection`, `transport`, `storage`, `off_page`, `connector_circle`, `callout`
  - `VSM` (16): `vsm_process`, `vsm_workcell`, `vsm_inventory`, `vsm_supermarket`, `vsm_fifo`, `vsm_kaizen_burst`, `vsm_customer`, `vsm_supplier`, `vsm_prod_control`, `vsm_go_see`, `vsm_kanban_post`, `vsm_prod_kanban`, `vsm_withdraw_kanban`, `vsm_signal_kanban`, `vsm_pull_ball`, `vsm_truck`
  - `RCA` (4): `brain_root`, `brain_category`, `brain_cause`, `brain_node`
  - `All` (40): Combined palette
- **Canvas Toolbar**: Select (`V`), Pan (`H` / `Space+Drag`), Connect (`port -> port`), Routing (`elbow`, `straight`, `curve`), Line Style (`solid`, `dashed`, `push_striped`, `lightning`), Undo/Redo, Align Left/CenterX/Right/Top/MiddleY, Distribute Horizontally, Delete, Grid Toggle, Zoom Out / Preset Select (`Fit`, `50%`–`250%`) / Zoom In, Fit Screen, Minimap Toggle, Cross-Func `+ Lane`/`+ Phase`, VSM `Create Future State`, RCA `Brainstorm List`, `Send X/Y -> C&E` / `Promote -> 5 Whys`, `SVG`, `Inspector`.
- **Canvas Navigation**: Edge Scrollbars (`.ws-scrollbar-h`, `.ws-scrollbar-v`), Mouse Wheel Pan + `Ctrl+Wheel` Cursor-Anchored Zoom, Interactive `CanvasMinimap`, Bottom-Left Nav Pill (`Fit View`).
- **Auto-Open Shape & Connector Inspector (`CanvasInspector.tsx`)**: Lock/Unlock, Duplicate, Bring Front, Send Back, Delete; Tabs (`Design`, `Data / X-Y`, `Notes`) + full Connector Editor.
- **Cross-Tool & Project Actions (`WorkspaceApp.tsx`)**: `Data Definitions`, `Send X/Y -> C&E` / `Promote -> 5 Whys`, `Cascade FMEA High Risks -> Control Plan` (`Import High AP / High RPN Items from FMEA`), `Save Template`, `Export` (`PDF`, `DOCX`, `XLSX`) + Canvas `SVG`, `Lock Study` / `VALIDATED` Shield.

## 7. Pre-Execution Implementation Observations (Targets to Verify / Fix Across Phases 2–5)

1. **Runner Dependency**: `@playwright/test` is not installed yet (`package.json` only exists in `frontend/`); Phase 2 needs `@playwright/test` configured against system Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) with HTML + trace/video (`recording.webm`) reporters.
2. **Exports Requested vs Implemented**: Currently `WorkspaceApp` exports `PDF`, `DOCX`, `XLSX`, and `WorkspaceCanvas` exports `SVG`; `PNG` diagram export and JSON report/project export items requested in Phase 5 will be checked and wired cleanly if missing.
3. **Explorer Item Actions**: `WorkspaceApp` explorer supports add/select/delete/status change; duplicating or reordering tools inside the explorer will be checked/verified in Phase 5.
4. **Cross-Tool Sync**: `Send X/Y -> C&E` creates a new C&E matrix from diagram X/Y rows, and `Data Definitions` syncs connected form fields (`connectedFieldId`); live renaming sync between diagram X/Y and linked C&E / FMEA will be tested and tightened if needed in Phase 4.
