# SixSigma — Minitab Workspace Full Clone Architecture & Implementation Plan (v3 — Full RCA, Brainstorming & A–Z Catalog)

- **Document Date:** `2026-12-02`
- **Target Application:** SixSigma Web App (`FastAPI` + `React 18 / TypeScript` + `Vite` + `ECharts SVG` + `stat_engine`, deployed on Render single-worker `512 MB` Docker runtime)
- **Research Baseline:** Verified against official Minitab Workspace documentation (`support.minitab.com/en-us/workspace/`) AND direct inspection of Minitab Workspace's **`New -> Tools & Projects`**, **Backstage File Menu**, and **Project Roadmaps** screens—covering `Tools-Only Projects`, `9 Methodologies`, `14 Drawing/Mapping Diagrams`, `118 Built-In Forms & Subforms` (`Design Mode` + `Fill-Out Mode`), `Data Definitions`, `Save As Template`, full **Root Cause Analysis (`Fishbone 6M/4S/8P/Simple`, `Five Whys`, `Why-Why Tree`, `5W1H`, `Is/Is Not`, `C&E Matrix`, `FMEA`, `8D`, `A3`)**, and **Monte Carlo Simulation / Optimization / Sensitivity**.
- **Scope Policy:** Architecture & implementation plan ONLY. Zero application code modifications are performed in this phase.

---

## 1. Executive Architectural Fit (Stat Studio + Workspace Unified App)

| Architectural Layer | Existing SixSigma Component | Minitab Workspace Addition | Integration & Safety Guarantee |
|---|---|---|---|
| **Navigation & Routing** | `frontend/src/App.tsx` (Menubar + Worksheet Grid + Output Cards) | Top header switch **`[ Stat Studio | Workspace ]`** + **`Workspace`** menu, lazy-loaded via `React.lazy(() => import('./workspace/WorkspaceApp'))` | Zero Stat Studio bundle bloat on initial load; Vite isolates Workspace canvas & 100+ form schemas into async chunks |
| **Project Persistence** | `.qlab` JSON (`version: 2`: `worksheets`, `outputs`, `pinnedIds`, `studyLock`, `reportMeta`) | Optional additive `workspace?: WorkspaceProjectState` in `.qlab` (`version: 2` backward compatible) | Older `.qlab` files open seamlessly; Workspace respects `studyLock` read-only PPAP/IATF lock |
| **Vector Graphics Engine** | ECharts `svg` renderer + `serializeDomPlateSvg` (`hdExport.ts`) | Native React `<svg>` interactive diagramming, VSM, A3, & embedded chart engine | Crisp zoom (`25%–250%`), Daylight/Night theme sync, and direct vector export to PDF / DOCX / HTML / HD PNG |
| **Quantitative Engine** | `stat_engine/` + `rng_state.py` (session-isolated `PCG64`) | `stat_engine/workspace/` (`formulas.py`, `monte_carlo.py`, `template_catalog.py`) + `backend/workspace_routes.py` | Reuses validated SciPy distributions, Anderson-Darling GOF, safe AST parsing, and bounded chunk execution (`<= 5 MB` heap) |
| **Report Export** | `ExportDialog.tsx` + `backend/export.py` (`.pdf`, `.docx`, `.xlsx`, `.html`) | `WorkspaceItem -> ReportBlock` adapter inside existing export pipeline | Exports Project Charter, Process Flow, VSM, Fishbone, A3, 8D, FMEA, Control Plan, & Monte Carlo in one executive packet |

---

## 2. Complete Minitab Workspace Inventory (142 Integrated Tools Across 5 Pillars)

### Pillar 1 — Workspace Backstage, Project Methodologies & Roadmaps (9 Frameworks + Tools-Only)

Replicates Minitab Workspace's exact Backstage & `New` experience:
- **Searchable `New -> Tools & Projects` Launcher:** Top live search box (`Search for Tools and Project Templates`), Quick/Pinned Visual Tools Grid, full A–Z Forms/Analysis Catalog, and right-hand **Projects** selector + **`Create a Tools-Only Project`** quick link (lets users work directly on standalone maps/forms/simulations without phase folders).
- **Backstage Controls:** `Info`, `New`, `Open (.qlab)`, `Save`, `Save As`, **`Save As Template`** (*Save As Project / Form / Tool Template*), `Print`, `Export`, **`Data Definitions`** (`Single-Value Categories` + multi-row `Data Tables`), and Study Lock integration.

Hierarchical **Project Explorer** tree (`Phases -> Folders -> Tools / Forms / Diagrams / Simulations`) supports 9 built-in roadmaps with status badges (`Not Started`, `In Progress`, `Complete`, `Blocked`), `% completion`, and Tollgates:

1. **DMAIC** (*Define -> Measure -> Analyze -> Improve -> Control*)
   - Pre-structured 5-phase tree + recommended tool launchers (Charter, SIPOC, VOC/CTQ, Data Collection Plan, Gage R&R Capture, Fishbone, C&E Matrix, Process Flow, Hypothesis/ANOVA/Regression Capture, Solution Desirability, FMEA, Control Plan, Tollgate Reviews per gate).
2. **CDOV (DFSS — Design for Six Sigma)** (*Concept -> Design -> Optimize -> Verify*)
   - End-to-end product/service design roadmap linking VOC -> Kano -> House of Quality (QFD) -> TRIZ -> Pugh Concept Matrix -> DFMEA -> Monte Carlo Tolerance & Parameter Optimization -> DVP&R -> Control Plan.
3. **PDCA Project** (*Plan -> Do -> Check -> Act*)
   - Full iterative continuous-improvement loop roadmap:
     - **Plan:** Problem Statement, Current State Process Map / VSM, Root Cause Analysis (Fishbone / 5 Whys / Is-Is Not), Hypothesis & Target Metrics.
     - **Do:** Countermeasure / Solution Implementation Checklist, Pilot Action Plan, Standard Work update.
     - **Check:** **PDCA Tracking Form** comparing Baseline vs. Pilot (`Before / After Bar Chart`, `Pareto Chart`, or linked Stat Studio hypothesis test).
     - **Act:** Control Plan, Sustainment Audit, Lessons Learned, and **1-Click "Clone into Next PDCA Cycle"** (`Cycle N -> Cycle N+1`).
4. **A3 Methodology** (*Single-Page Lean Problem-Solving Storyboard*)
   - Organized specifically around the structured one-page A3 storyboard + linked supporting diagrams (Current/Future VSM, Fishbone, Pareto, Action Plan) embedded cleanly into A3 quadrants via **nested subforms**.
5. **8D Methodology** (*Eight Disciplines Problem Solving: `D0` through `D8`*)
   - Built-in phases:
     - `D0`: Prepare & Emergency Response (`Impact Analysis`, `CATWOE`, `8D Project Charter`)
     - `D1`: Establish Team (`Team Members & Roles`, `RACI`)
     - `D2`: Describe Problem (`Is / Is Not` Matrix, `Process Flow`, `Pareto Chart`)
     - `D3`: Interim Containment Actions (`Containment Verification Log`, `8D Action Items`)
     - `D4`: Root Cause & Escape Point (`Fishbone`, `5 Whys`, `C&E Matrix`, `Statistical Capture`)
     - `D5`: Choose & Verify Permanent Corrective Actions (`PCA`, `Solution Desirability Matrix`, `Pugh`, `FMEA`)
     - `D6`: Implement & Validate PCAs (`Solution Implementation Checklist`, `Capability Capture`)
     - `D7`: Prevent Recurrence (`Control Plan`, `Standard Work`, `Error-Proofing / Poka-Yoke`)
     - `D8`: Recognize & Celebrate Team Success (`Project Closure`, **`8D Internal Report`**, **`8D Customer Report`** auto-compiled from D0–D7).
6. **Kaizen Event** (*Pre-Event Prep -> 3–5 Day Event Execution -> 30-Day Sustain*)
   - Bundles Kaizen Charter, Kaizen Event Risk Assessment, Gemba Walk Sheet, Current/Future VSM, Waste Analysis by Operation, 5S Audit, SMED Quick Changeover, Operator Balance/Yamazumi, and Action Items.
7. **QFD (Quality Function Deployment)** (*4-Phase Matrix Cascade*)
   - Cascading roadmap: `Phase 1 Product Planning (VOC -> Design Reqs)` -> `Phase 2 Part Deployment` -> `Phase 3 Process Planning` -> `Phase 4 Production Planning`, automatically passing top weighted `HOW` rows forward as the next phase's `WHAT` rows.
8. **Just Do It** (*Fast-Track Single-Phase Execution*)
   - Lightweight template containing Charter Lite, Solution Checklist, Before/After Metric Bar Chart, and Sign-Off.
9. **Blank / Custom Roadmap**
   - Arbitrary user-defined Phases, Sub-Folders, Custom Templates, and Custom Phase-Gate Reviewers.

---

### Pillar 2 — Interactive Drawing Layouts, Symbols & Visual Mapping Suite

All visual diagrams share one high-precision React `<svg>` vector engine (`WorkspaceCanvas.tsx`) with unified selection, snapping, alignment, connectors, shape data, priority badges, comments, and `serializeDomPlateSvg` export.

#### A. Process Flow & Cross-Functional Mapping Suite (4 Tools)
1. **Standard Process Map (Flowchart)**
2. **Cross-Functional Process Map (Swimlanes + Vertical Phases)**
   - Resizable horizontal rows (`Departments / Functional Roles`) and vertical column bands (`Process Phases / Stages`).
   - Dragging a shape across a boundary automatically updates `shape.laneId` and `shape.phaseId` and offers snap-to-lane-center alignment; adding/reordering lanes dynamically shifts contained shapes cleanly.
3. **High-Level Macro Process Map**
4. **SIPOC Diagram-Map** (*Suppliers -> Inputs -> Process [4–7 high-level steps] -> Outputs -> Customers* with synchronized form/diagram view).

- **Complete Flowchart & Six Sigma SVG Shape Palette (20 Shapes):**
  - *Core Flow:* **Terminator (Start/End)** (pill), **Process / Operation** (rectangle), **Decision** (diamond w/ labeled `Yes` / `No` / custom branch connectors), **Subprocess / Predefined Process** (double vertical bar rectangle), **Document** (single wavy bottom), **Multiple Documents** (stacked wavy bottom), **Data / Input-Output** (parallelogram), **Manual Operation** (trapezoid), **Manual Input** (sloped top trapezoid), **Delay / Wait** (`D`-shape), **Stored Data** (concave cylinder), **Direct Data / Database** (vertical cylinder), **Internal Storage** (cross-hatched box), **Preparation / Setup** (hexagon), **Merge / Extract** (triangles).
  - *ASME / Industrial Engineering & Navigation:* **Inspection** (square), **Transportation** (block arrow), **Storage** (inverted triangle), **Off-Page Reference** (pentagon), **On-Page Connector** (circle), **Callout / Annotation** (bracket/speech note).
- **Shape Data & Operational Metrics (Right-Click `Shape Data` / Inspector Pane):**
  - Every shape holds structured fields matching Minitab Workspace:
    - **Variables:** `X Inputs` (tagged `Controllable (C)`, `Noise (N)`, `Standard Operating Procedure (SOP)`, `Critical (KCC)`) and `Y Outputs` (tagged `CTQ / KPC`).
    - **Process Data:** `Step Yield (%)`, `DPMO`, `Defect Rate (%)`, `Defective Units`, `Rework Loop (%)`, `Scrap Cost`.
    - **Lean Data:** `Cycle Time`, `Value-Added Time (VA)`, `Non-Value-Added Time (NVA)`, `Wait / Queue Time`, `Cycle Time Std Dev`, `Setup / Changeover Time`, `FTE / Operators`, `Batch Size`.
  - **Select & Arrange Shape Data:** Users choose which metrics render as crisp SVG data callout badges around each shape (`Top`, `Bottom`, `Left`, `Right`) and in what order.
  - **Live Map Metrics & Downstream Promotion:**
    - Real-time map footer calculating **Rolled Throughput Yield** ($\text{RTY} = \prod_i y_i$), **First Pass Yield**, **Total Cycle Time**, **VA Ratio %**, and **Bottleneck Step Highlight** (`max Cycle Time` or `min Yield`).
    - **1-Click "Send Process X's & Y's"** to **C&E Matrix**, **PFMEA**, **Control Plan**, or **Data Fields Registry**.

#### B. Value Stream Mapping (`VSM` — Blank + `Value Stream Map - 4 Process` Starter + Future State)
- **Built-In Starters:** Blank VSM Canvas AND **`Value Stream Map - 4 Process`** pre-wired template (Supplier + 4 Process Boxes + Inventories + Customer + Production Control + Timeline) matching Minitab Workspace's pinned tile.
- **Dedicated Lean VSM SVG Symbol Palette (24 Official Icons):**
  - *External & Control:* **Customer** (sawtooth-roof factory, top-right), **Supplier** (sawtooth-roof factory, top-left), **Production Control / MRP / ERP** (top-center box), **Go-See / Gemba Scheduling** (eyeglasses symbol).
  - *Operations & Resources:* **Dedicated Process Box + Attached Data Box** (`CT`, `VA CT`, `NVA CT`, `C/O`, `Uptime %`, `Yield %`, `Operators`, `Shifts`, `Batch Size`, `Scrap %`), **Shared Process** indicator, **Workcell / Cellular Flow**, **Operator** silhouette icon, **Kaizen Burst** (spiky red/amber starburst for improvement opportunities).
  - *Inventory & Pull Mechanisms:* **Inventory / Work-in-Process Triangle** (`Δ` showing `Qty` & `Wait Days`), **Supermarket** (3-shelf Kanban rack), **Safety / Buffer Stock**, **FIFO Sequence Lane** (`FIFO → [Max Cap]`), **Kanban Post**, **Production Kanban** (solid rectangle card), **Withdrawal Kanban** (card), **Signal Kanban** (inverted triangle), **Sequenced Pull Ball** (circle).
  - *Material & Information Connectors:* **Push Material Arrow** (striped black/white block arrow), **Pull / Supermarket Withdrawal Arrow** (looped pull vector), **Finished Goods Shipments Arrow**, **Truck / Rail / Air / Ocean Freight** icons, **Electronic Information Flow** (zig-zag lightning connector + label e.g. `EDI / ERP`), **Manual Information Flow** (straight line + schedule label).
- **Automated Takt Time & Bottom Sawtooth Timeline:**
  - Map properties: `Customer Demand (units/day or shift)` and `Available Production Time (sec/min net of breaks)`.
  - **Takt Time:** $\text{Takt Time} = \frac{\text{Available Production Time}}{\text{Customer Demand}}$ rendered in the top-right VSM header box and flagged visually wherever any process $\text{CT}_i > \text{Takt Time}$!
  - **Automated Sawtooth Lead-Time Ladder:** Walks ordered `Inventory` + `Process` nodes left-to-right at bottom of canvas, plotting upper rungs (`Inventory Wait Days` + `NVA Time`) and lower rungs (`VA Cycle Time`):
    - $\text{Total Value-Added Time (VA)} = \sum_i \text{VA CT}_i$
    - $\text{Total Lead Time} = \sum_j \text{Wait Time}_j + \sum_i \text{CT}_i$
    - $\text{Process Cycle Efficiency (PCE \%)} = \frac{\text{VA}}{\text{Total Lead Time}} \times 100$
  - **Current State -> Future State Clone & Comparison:** 1-click duplicate into Future State VSM + automated delta calculation (`Lead Time Reduction %`, `VA % Improvement`, `WIP Reduction %`).

#### C. Root Cause Analysis (`RCA`) & Brainstorming Diagram Suite (9 Diagram Types + List Sync)

Covers every native Minitab Workspace Brainstorming/RCA diagram plus visual **Why-Why Tree** parity:
1. **Fishbone (Cause & Effect / Ishikawa) — 4 Dedicated Built-In Templates & Tiles:**
   - **Fishbone (6M / Man–Machines–Materials–Methods–Measurements–Mother Nature/Environment)**
   - **4S** *(Suppliers, Systems, Surroundings, Skills)* — also surfaced as direct `4S` launcher tile
   - **8P** *(Procedures, Policies, Place/Plant, Product, People, Processes, Price, Promotion)* — also surfaced as direct `8P` launcher tile
   - **Simple / Blank Backbone** (custom category spines)
   - Parametric horizontal spine, `60°` angled primary bones, horizontal Level-1 & Level-2 sub-bones with automatic spacing. Supports **Priority (`H`/`M`/`L`)**, **Comment Pins**, and **"Flag as Confirmed Root Cause (`X`)"**.
2. **Why-Why Tree Diagram *(Visual Multi-Branch 5-Whys RCA)*:** *(SixSigma RCA Extension complementing Workspace's tabular Five Whys form)*
   - Interactive horizontal/vertical SVG cause tree starting from Problem Effect -> `Why 1` -> `Why 2` -> `Why 3` -> `Why 4` -> `Why 5+` branches; each node supports verification badge (`Hypothesis`, `Confirmed Root Cause`, `Ruled Out`) and 1-click export into the **Five Whys** form or **PFMEA**.
3. **CTQ Tree (Critical-to-Quality):** Horizontal hierarchy (`Need -> Drivers -> CTQ Requirements -> Target Specification`).
4. **Idea Map:** Central Prompt / Question -> branching Category Affinities -> Sub-Ideas.
5. **Mind Map:** Central Topic -> color-coded curved radial branches (`Left/Right Balanced` or `360° Radial`) with subtree collapse/expand.
6. **Affinity Diagram:** Group brainstorm cards into sortable header columns with Priority vote tallying.
7. **Tree Diagram (How-How / WBS):** Structured top-down or left-right decomposition tree.
8. **Organizational Chart:** Hierarchical role nodes (`Name`, `Title`, `Department`, `FTE`).
9. **Customer Journey Map:** Multi-stage horizontal matrix (`Stages` columns × `Customer Actions / Touchpoints / Emotion Curve / Pain Points / Opportunities` swimlanes).
- **Bidirectional Brainstorming List Panel (`Brainstorm Sync`):**
  - Rapid-entry outliner drawer (`Enter` = sibling, `Tab` = indent child, `Shift+Tab` = outdent) that updates the SVG diagram live—and **1-Click Promote** selected causes to **Five Whys**, **5W1H**, **C&E Matrix**, **PFMEA**, or **Data Definitions**.

#### D. Unified Drawing Engine Mechanics (`WorkspaceCanvas.tsx`)
| Feature | Behavior |
|---|---|
| **Viewport & Navigation** | Virtual artboard (`0..8000 × 0..5000`), `25%–250%` zoom, Fit-to-Page, Fit-Selection, Reset `100%`, Wheel/Space+Drag pan, bottom-right Interactive Mini-Map |
| **Grid & Dynamic Snapping** | Toggleable grid (`10px` / `20px`), magnetic snap guides (`centerX`, `centerY`, `top/bottom/left/right` edge alignment) with live guide lines |
| **Alignment & Distribution** | Multi-select toolbar: Align (`Left`, `Center`, `Right`, `Top`, `Middle`, `Bottom`), Distribute (`Horizontally`, `Vertically`), Match (`Width`, `Height`, `Both`), Z-order (`Bring Forward`, `Send Backward`, `To Front`, `To Back`), Group / Ungroup |
| **Connectors & Orthogonal Routing** | 4 cardinal ports (`N/E/S/W`) + dynamic nearest-port mode; `Straight`, `Orthogonal Elbow` (auto-avoidance margin), and `Curved Bezier`; draggable label pill; customizable line style (`Solid`, `Dashed`, `Dotted`, `Push Striped`, `Lightning`) and endpoints (`None`, `Arrow`, `Open Arrow`, `Diamond`, `Circle`) |
| **Annotations & Review** | Per-shape/per-node **Priority Tag (`H`/`M`/`L`)**, **Comment Thread Pin** (author, timestamp, resolve toggle), and **Lock Shape** |
| **Editing Stack** | `50`-step Undo/Redo command history, `Ctrl+C/V/D`, Arrow key (`1px`/`10px`) nudge, double-click inline SVG text editing |

---

### Pillar 3 — Deep-Dive Architectures for Specialized Tools (`A3`, `PDCA`, `SWOT/TOWS`, `8D`, `Control Plan`, `Force Field`, `Is/Is Not`)

#### 1. A3 Form & Nested Subform Canvas (`A3StoryboardForm`)
True to Minitab Workspace's A3 overview (`A3 Header`, `A3 Current State Deficiencies`, `A3 Root Cause Analysis`, plus full 1-page storyboard):
- **Single-Page 2-Column Landscape Layout (Print/Export Scaled to A3 / 11×17 / Letter Landscape):**
  - **Top Banner Subform (`A3 Header`):** Title, Owner, Sponsor/Mentor, Team, Start Date, Target Completion, Revision Date, Status.
  - **Left Column (Diagnosis):**
    1. *Section 1 — Background & Problem Statement:* Business case, scope, baseline KPI (`Connected Data Field`).
    2. *Section 2 — Current State & Deficiencies Subform:* Rich narrative + **embedded live SVG slot** referencing any Process Flow or Current VSM in the project + itemized Current State Deficiencies table.
    3. *Section 3 — Target Condition / Goal:* Quantified SMART goal (`Baseline -> Target`, deadline).
    4. *Section 4 — Root Cause Analysis Subform:* **Embedded live Fishbone / 5 Whys / Pareto slot** + verified root causes summary.
  - **Right Column (Action & Sustainment):**
    5. *Section 5 — Countermeasures:* Linked directly to root causes (`Root Cause -> Proposed Countermeasure -> Expected Impact`).
    6. *Section 6 — Implementation / Action Plan:* Milestone table (`Task`, `Owner`, `Due Date`, `Status`).
    7. *Section 7 — Effect Confirmation:* **Embedded Before/After Bar Chart or Stat Studio Capability/Hypothesis summary**.
    8. *Section 8 — Follow-Up & Standardization:* Linked **Control Plan** items, horizontal deployment (`Yokoten`), lessons learned.
- Every section functions as an interactive **nested subform** (expandable modal/drawer for deep editing while remaining compact inside the 1-page storyboard).

#### 2. PDCA Project & PDCA Tracking Form
- **PDCA Form Layout:** Header (`Process`, `Cycle #`, `Owner`, `Date`) + 4 Color-Coded Quadrants (`Plan`, `Do`, `Check`, `Act`) with linked checklists, target vs. actual metrics, embedded trend/before-after chart, decision gate (`Standardize` vs `Adjust & Run Next Cycle`), and **1-Click "Start PDCA Cycle N+1"** preserving Baseline/Learnings while opening a fresh `Plan` phase.

#### 3. SWOT Analysis & SWOT Analysis with Strategy (TOWS Matrix)
- **Standard SWOT Analysis (2×2 Grid):**
  - Internal Factors: **Strengths (`S`)**, **Weaknesses (`W`)**
  - External Factors: **Opportunities (`O`)**, **Threats (`T`)**
  - Each card supports Title, Weight/Impact (`High`/`Medium`/`Low`), Category tag, and Notes.
- **SWOT Analysis with Strategy (3×3 TOWS Strategic Matrix):**
  - Top/Left headers automatically pull in `Strengths`, `Weaknesses`, `Opportunities`, and `Threats`, creating the 4 actionable strategy cells:
    - **SO Strategies (Strengths × Opportunities):** Leverage internal strengths to capture external opportunities (*Growth*).
    - **WO Strategies (Weaknesses × Opportunities):** Address internal weaknesses to unlock opportunities (*Turnaround*).
    - **ST Strategies (Strengths × Threats):** Deploy strengths to defend against threats (*Shielding*).
    - **WT Strategies (Weaknesses × Threats):** Defensive plans minimizing vulnerabilities (*Contingency*).
  - **1-Click Promote:** Convert any `SO / WO / ST / WT` strategy directly into a **Project Charter Objective**, **Action Plan Task**, or **Risk Register Mitigation**.

#### 4. Force Field Analysis Form
- **Problem / Proposed Change Goal Header.**
- **Twin Opposing Tables + Dynamic SVG Equilibrium Bar:**
  - Left side: **Driving Forces (`+`)** with strength score `1..5` + Action to Strengthen.
  - Right side: **Restraining Forces (`-`)** with strength score `1..5` + Countermeasure to Weaken.
  - Auto-computes `Total Driving Score`, `Total Restraining Score`, `Net Force Balance (Driving - Restraining)`, and renders balanced opposing horizontal bars inline.

#### 5. Control Plan Form (Full AIAG Production Standard + Stat Studio Link)
- **Document Header:** Control Plan Level (`Prototype` | `Pre-Launch` | `Production`), Control Plan Number, Part Number & Revision, Part Name/Description, Organization / Plant Code, Core Team, Key Contact, Origination Date, Revision Date, Approval Sign-Offs (`Customer Eng`, `Customer Quality`, `Supplier`).
- **Controlled Characteristics Table (`14` Standardized Columns):**
  1. `Part / Process No.`
  2. `Process Name / Operation Description`
  3. `Machine, Device, Jig, Tools for Mfg`
  4. `Characteristic No.`
  5. `Product Characteristic`
  6. `Process Characteristic`
  7. `Special Characteristic Class` (`CC` Critical, `SC` Significant, `KPC`, `KCC`, `Standard`)
  8. `Product / Process Specification & Tolerance` (optional structured `LSL`, `Target`, `USL`, `Units`)
  9. `Evaluation / Measurement Technique` (optional link to MSA / Gage R&R form)
  10. `Sample Size`
  11. `Sample Frequency`
  12. `Control Method` (`Xbar-R`, `I-MR`, `P-Chart`, `NP-Chart`, `C-Chart`, `Poka-Yoke`, `100% Auto Inspection`, `First-Article Check`, `Visual Standard`)
  13. `Reaction Plan` (containment, sort, adjust, escalate)
  14. `Owner / Linked FMEA Row`
- **Two-Way Automation:**
  - **1-Click "Import Vital Items from PFMEA / DFMEA"**: Pulls high AP/RPN or Special Characteristics (`CC`/`SC`) directly into Control Plan rows.
  - **1-Click "Verify in Stat Studio"**: Launches Capability (`Cpk`/`Ppk`) or Control Chart pre-populated with that row's `LSL`/`Target`/`USL`.

#### 6. 8D Methodology, Complete Root Cause Analysis Kit (`Five Whys`, `5W1H`, `Is/Is Not`, `CATWOE`, `Impact Analysis`)
- **Complete Root Cause Analysis (`RCA`) Parity Matrix:**
  - *Native Minitab Workspace RCA Forms & Diagrams:* **Fishbone (`6M / Man-Machines-Materials`, `4S`, `8P`, `Simple`)**, **Five Whys** (iterative cascading Why form), **`Is / Is Not` Matrix** (`What`, `Where`, `When`, `Who`, `Extent` × `Is`, `Is Not`, `Distinction`, `Changes`), **C&E (X-Y) Matrix**, **PFMEA / DFMEA** (Traditional + AIAG-VDA), **Pareto Chart**, **A3 Root Cause Subform**, **8D D4 Escape/Root Cause**.
  - *SixSigma RCA Extensions (Requested Lean/Kaizen Standards):*
    - **`5W1H` Analysis Sheet (`Who / What / Where / When / Why / How`):** Structured 6-dimension problem scoping & countermeasure definition form (`5W` for problem clarity + `1H` for containment/corrective method, cost, and verification). Note: Minitab Workspace captures 5W1H inside `Is/Is Not` and `8D`, whereas SixSigma also provides **`5W1H`** as a direct dedicated tile & template.
    - **`Why-Why Tree` Visual Diagram:** Multi-branch parallel root-cause SVG tree syncing bidirectionally with the tabular **Five Whys** form.
- **`CATWOE` Form:** Structured 6-row stakeholder perspective card (*Customers, Actors, Transformation Process, Worldview / Weltanschauung, Owners, Environmental Constraints*).
- **`Impact Analysis` Form:** Evaluates downstream technical, customer, financial, regulatory, supply-chain, and safety consequences of a change or defect before implementing `D3`/`D5`.
- **`8D Internal Report` & `8D Customer Report`:** Automatically aggregates `D0–D8` entries, embedded Fishbone/Pareto visuals, Containment verification (`D3`), Root Cause (`D4`), Validated PCAs (`D5/D6`), and Control Plan links (`D7`) into formal export-ready templates (Customer Report hides internal-only cost/blame notes flagged `internalOnly: true`).

---

### Pillar 4 — Schema-Driven Forms Engine & Full 118-Template Library

Built around **one declarative `FormRenderer` + `FormDesigner`** driven by typed JSON `FormTemplateSchema` specs (including **`Blank Form`** authoring & **`Save As Template`**)—eliminating brittle per-form UI duplication while offering true Minitab Workspace customizability.

#### A. Form Engine, Data Definitions & Design Mode Capabilities
- **Field & Widget Types:** `text`, `memo`, `richtext` (sanitized bold/bullets/links), `numeric` (`decimal`, `integer`, `currency`, `%`), `date`, `checkbox`, `dropdown`, `list` (`text` or `numeric` list), `multi_select`, `radio`, `formula` (safe AST sandbox: `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`, `IF`, `ROUND`, `ABS`, `SQRT`, `CEIL`, `FLOOR`, `DATE_DIFF`, `RPN`, `AIAG_AP`, `KANO_CAT`), `repeating_table` (add/delete/reorder rows, sortable headers, column aggregates), `optional_section` (collapsible visibility toggle), `subform_slot` (nested form or live diagram preview used by A3 & 8D Reports), `embedded_chart` (`Bar`, `Cycle Time Bar`, `Pareto`, `Gantt`, `Scatter`, `Before-After`, `Force Field`), and **`connected_field_id`**.
- **Data Definitions (`Single-Value Categories` + `Data Tables`):**
  - Replicates Minitab Workspace's **Data Definitions** manager: **Single-Value Categories** (`Project Leader`, `Start Date`, `Customer`, `Defect Baseline`, `Target Savings`) and multi-row **Data Tables** (`Team Members`, `X-Variables`, `CTQs`, `Activity Shape Data`).
  - Updating any Connected Data Field across **Project Charter**, **Process Map**, **A3**, **FMEA**, or **Control Plan** updates every linked instance instantaneously; fields can also be **Disconnected** for local overrides.
- **Conditional Formatting Rules:** Highlight cells/badges based on numeric or enum thresholds (`RPN >= 100` red, `AP == "H"` red, `AP == "M"` amber, `5S Score < 3` amber, `Cpk < 1.33` red).
- **Design Mode vs. Fill-Out Mode:** Toggle Design Mode to add/remove fields, reorder sections, edit formula expressions, toggle optional sections, change conditional color rules, or save custom company templates inside `.qlab`.

#### B. Deterministic Quantitative Form Engines (`stat_engine/workspace/formulas.py`)
Zero approximated or invented thresholds:
1. **AIAG-VDA 2019 FMEA Action Priority (`H` / `M` / `L`) & Traditional `RPN = S × O × D`:** Exact 1,000-cell (`10×10×10`) official AIAG-VDA `AP` matrix lookup over `(S, O, D)` plus 1-click **"Cascade to Control Plan"**.
2. **House of Quality (QFD):** Customer importance $w_i \in [1, 5]$, Relationship symbols $\triangle=1, \circ=3, \odot=9$, Roof correlations (`++`, `+`, `-`, `--`), Direction arrows (`↑`, `↓`, `○`), exact Technical Importance $W_j = \sum_i w_i R_{i,j}$ and Relative Weight `%`.
3. **Kano Model Classifier:** Exact `5×5` (`Like / Expect / Neutral / Tolerate / Dislike`) Functional × Dysfunctional classification matrix into `M, O, A, I, R, Q`, plus respondent aggregate **Satisfaction** $\frac{A+O}{A+O+M+I}$ and **Dissatisfaction** $-\frac{O+M}{A+O+M+I}$ plotted on a Kano Quadrant Chart.
4. **TRIZ Contradictions Matrix (`39 × 39 -> 40 Inventive Principles`):** Full Altshuller matrix mapping `(Improving Parameter 1..39, Worsening Parameter 1..39)` to exact ranked Principles (`1..40`) with engineering descriptions.
5. **Pugh Concept Selection & Solution Desirability Matrix:** Baseline `0` / `+1` / `-1` sums, net scores, and weighted criteria scoring (`∑ Weight_k × Score_i,k`).
6. **C&E (X-Y) Matrix:** Weighted impact matrix $\text{Score}(X_i) = \sum_k W_{Y_k} \cdot C_{i,k}$ with automatic sorted Pareto chart.
7. **Lean Calculators:**
   - **Kanban & Supermarket Sizing:** $\left\lceil \frac{\text{Daily Demand} \times \text{Lead Time (days)} \times (1 + \text{Safety Factor})}{\text{Container Qty}} \right\rceil$
   - **Work Element Time Study / Yamazumi Line Balance:** Observed element times, PF&D allowance %, Normal Time, Standard Time, Operator Loading % vs. Takt Time bar chart
   - **Quick Changeover (SMED):** Internal vs. External time breakdown + conversion savings %
   - **5S Audit:** Section averages (Sort, Set in Order, Shine, Standardize, Sustain) + Radar visualization

#### C. Complete Built-In Form & Worksheet Inventory (118 Templates Across 6 Categories)

| Category | Count | Verified Templates |
|---|---|---|
| **1. Project Management & Strategic Planning** | `28` | Project Charter, Financial Data (Hard/Soft Savings, ROI, Payback), RACI Matrix, Team Members & Roles, Task / Action Plan, 30-60-90 Action Plan, Project Prioritization Matrix, Stakeholder Analysis, Communication Plan, DMAIC Tollgate Review, CDOV Phase Gate Review, **PDCA Project Tracking Form**, **A3 Form (w/ nested subforms)**, **SWOT Analysis (2×2)**, **SWOT Analysis with Strategy (3×3 TOWS)**, **PEST / PESTLE Analysis**, **Force Field Analysis**, **8D Internal Report**, **8D Customer Report**, **8D Action Items**, Risk Register & Mitigation, Project Closure & Lessons Learned, Cost of Poor Quality (COPQ), Meeting Minutes, Project Funnel / Pipeline, Elevator Speech, **Audit Plan**, **Blank Form** *(for Design Mode custom forms)* |
| **2. Process Improvement, RCA & Problem Solving** | `26` | SIPOC, C&E (X-Y) Matrix, FMEA (Traditional), DFMEA (Traditional), PFMEA (Traditional), **AIAG-VDA PFMEA**, **AIAG-VDA DFMEA**, **Control Plan (Prototype / Pre-Launch / Production)**, **Five Whys**, **`5W1H` Problem Solving Sheet** *(SixSigma RCA extension)*, **Is / Is Not Problem Matrix**, **CATWOE**, **Impact Analysis**, **Solution Desirability Matrix**, Solution Selection Matrix, **Solution Implementation Checklist**, Operational Definition Form, Data Collection Plan, Measurement Systems Checklist, **Activity (Shape) Process Data**, Gemba Walk Observation, Gemba Interview Sheet, Process Audit Checklist, Error-Proofing / Poka-Yoke Assessment, CAPA (Corrective & Preventive Action), Bottleneck Root Cause Sheet |
| **3. Lean Improvement** | `21` | 5S Audit & Radar Scorecard, **Activity (Shape) Lean Data**, **Value Stream Map Shape Data Form**, **Work Element Time Study**, **Waste Analysis by Operation (8 Wastes / TIMWOODS)**, **Quick Changeover (QCO / SMED)**, **Kanban & Supermarket Sizing**, **Line Balancing / Operator Balance (Yamazumi)**, **Standard Work Combination Chart**, Lean Metrics Comparison (Current vs. Future), Kaizen Event Charter, Kaizen Event Risk Assessment, Value-Added vs. NVA Flow Analysis, VSM Comparison Summary, Setup Reduction Plan, Autonomous Maintenance (TPM) Checklist, Poka-Yoke Verification Log, Pull Signal Sizing Sheet, Cell Design Layout Worksheet, Continuous Flow Assessment, Daily Tiered Huddle Board |
| **4. Product Development (DFSS)** | `16` | House of Quality Phase 1 (VOC -> Design), QFD Phase 2 (Design -> Parts), QFD Phase 3 (Parts -> Process), QFD Phase 4 (Process -> Production), Kano Model Classifier & Quadrant, Pugh Matrix, TRIZ 39×39 Technical Contradictions Matrix, VOC-to-CTQ Translation Matrix, Design Scorecard / DFX Review, Critical Parameter Management (CPM) Sheet, Tolerance Stack-Up & Sensitivity Sheet, Design Verification Plan & Report (DVP&R), Concept Generation (Morphological Box), Reliability Allocation Sheet, Design Review Sign-Off, Transfer Function Registry |
| **5. Graphs & Visual Worksheets** | `12` | **Tasks Gantt Chart**, **Project Timeline / Milestone Gantt**, **Bar Chart Worksheet**, **Cycle Time Bar Chart**, **Pareto Chart Worksheet**, **Scatterplot Worksheet**, **Histogram Worksheet**, **Time Series / Run Chart Worksheet**, Impact vs. Effort 2×2 Matrix, Risk Matrix (5×5 Likelihood × Severity), Stakeholder Power-Interest Grid, Priority Pick Chart |
| **6. Statistical Analysis Capture Forms** *(Bridge to Stat Studio)* | `15` | **1-Sample Hypothesis Test Capture**, **2-Sample Hypothesis Test Capture**, **ANOVA Capture**, **Attribute Agreement Analysis Capture**, **Binary Logistic Regression Analysis Capture**, **Blank Analysis Capture**, **Chi-Square / Proportion Test Capture**, **Normality Test Capture**, **Regression Analysis Capture**, **DOE Analysis Capture**, **Capability Analysis Capture (Normal / Nonnormal)**, **Capability Analysis — Attribute Capture**, **MSA / Gage R&R Study Capture**, **SPC Control Chart Capture**, **X-Variables & Y-Metrics Registry** |
| **TOTAL BUILT-IN FORMS** | **`118`** | Paired with **9 Roadmaps + Tools-Only Mode** + **14 Drawing/Mapping Tools** *(incl. 4 Process Maps, Blank/4-Process VSM, 9 RCA/Brainstorming)* + **Monte Carlo Suite** = **`142` Integrated Workspace Tools** |

> **Stat Studio Two-Way Bridge:** Every Form in Category 6 ("Statistical Analysis Capture Forms") includes **"Link Existing Stat Studio Output Card"** (auto-filling hypotheses, $\alpha$, p-value, $R^2$, $C_{pk}$, or regression equation directly from SixSigma's active Output Pane) as well as **"Run Analysis in Stat Studio"**!

---

### Pillar 5 — Monte Carlo Simulation, Parameter Optimization & Sensitivity Analysis

Engineered inside `stat_engine/workspace/monte_carlo.py` + `backend/workspace_routes.py` + `frontend/src/workspace/montecarlo/`:

1. **Transfer Equation Editor & 1-Click Model Import:**
   - Supports single or multiple response equations $Y_1 = f_1(X), Y_2 = f_2(X)$ parsed via strict Python `ast` safe mathematical evaluator (zero `eval()`).
   - **1-Click Import from Stat Studio:** Pulls fitted equations, coefficients, factor bounds, and residual $\sigma$ from SixSigma **Regression (`regression`)** and **DOE Analyze (`doe-analyze`, `doe-analyze-mixture`)** output cards directly into Monte Carlo inputs & equations.
2. **"Suggest a Distribution Based on Data":**
   - Given a SixSigma Worksheet column (or pasted numeric vector), reuses `stat_engine/capability/nonnormal.py` (`_fit_single_dist`) to fit `Normal`, `Lognormal`, `Weibull`, `Exponential`, `Gamma`, `Logistic`, `Loglogistic`, `Uniform`, `Triangular`, ranking fits by Anderson-Darling p-value / AIC so the user sees goodness-of-fit diagnostics and applies the selected distribution in 1 click.
3. **16+ Input Probability Distributions (`PCG64` via `get_rng()`):**
   - Continuous: `Normal(μ, σ)`, `Uniform(a, b)`, `Triangular(min, mode, max)`, `Lognormal(μ, σ)`, `Weibull(β, η)`, `Exponential(λ)`, `Gamma(k, θ)`, `Beta(α, β)`, `Logistic(μ, s)`, `Loglogistic(μ, s)`, `Largest Extreme Value`, `Smallest Extreme Value`.
   - Discrete / Constant: `Bernoulli(p)`, `Binomial(n, p)`, `Poisson(λ)`, `Discrete Empirical`, `Constant`.
   - Fully honors active session `Set Base` or explicit simulation seed (`rng_state.py` isolation).
4. **Batched Simulation Engine (Render 512 MB Safe):**
   - `N = 50,000` default (`1,000..200,000`), computed in bounded `25,000`-row NumPy batches (`<= 5 MB` peak heap), producing Histogram w/ `LSL`/`Target`/`USL` overlays, `Mean`, `StDev`, `Median`, `IQR`, `Min/Max`, `% < LSL`, `% > USL`, `Total % Out of Spec`, `DPMO`, `Pp`, `Ppk`, and `Z.bench`.
5. **Parameter Optimization (Recommended Before Sensitivity Analysis):**
   - Searches controllable input mean/nominal settings within `[Low, High]` bounds (`scipy.optimize` bounded SLSQP / Powell / Differential Evolution with **Common Random Numbers (CRN)** so objective surfaces are smooth & repeatable) to `Minimize % Out of Spec`, `Maximize Ppk`, `Hit Target`, `Minimize Mean`, or `Maximize Mean` (multi-response composite Desirability supported).
6. **Sensitivity Analysis:**
   - **Variation Sweep Curves (`0.5× .. 1.5×` StDev Multiplier):** Shows how $Y$ StDev and `% Out of Spec` change as each $X_i$'s standard deviation tightens or widens (steep curve = vital $X$ to control; flat curve = tolerance relaxation candidate).
   - **Tornado Plot:** Spearman Rank Correlation & `% Variance Contribution`.

---

## 3. Code Architecture & Module Map

### Backend (`stat_engine/workspace/` + `backend/`)
- `stat_engine/workspace/__init__.py`
- `stat_engine/workspace/formulas.py` — Official AIAG-VDA 10×10×10 `AP` table, `RPN`, Kano 5×5 & satisfaction indices, QFD weights, TRIZ 39×39 matrix + 40 principles, Pugh/Desirability scoring, Kanban/SMED/Yamazumi/5S calculators, VSM Takt/PCE/RTY aggregators.
- `stat_engine/workspace/monte_carlo.py` — Safe AST equation evaluator, 16-dist sampler (`get_rng()`), AD/AIC distribution suggester, batched MC runner, CRN parameter optimizer, variation sweep & tornado sensitivity engine.
- `stat_engine/workspace/template_catalog.py` — Server-side formula evaluation + structured schema registry for all 118 forms + `Design Mode` & `Save As Template` validator.
- `backend/workspace_routes.py` — `APIRouter(prefix="/api/workspace")` mounted in `backend/api.py` (`/forms/catalog`, `/forms/evaluate`, `/triz/lookup`, `/vsm/compute`, `/monte-carlo/suggest-dist`, `/monte-carlo/simulate`, `/monte-carlo/optimize`, `/monte-carlo/sensitivity`).
- `backend/export.py` — Additive handlers exporting Workspace SVGs (`Process Map`, `VSM`, `Fishbone`, `A3 Canvas`, `Mind Map`) and structured Form tables (`Charter`, `8D`, `FMEA`, `Control Plan`, `QFD`) into PDF, DOCX, and XLSX packets.

### Frontend (`frontend/src/workspace/`)
- `frontend/src/workspace/types.ts` — Discriminated unions for `WorkspaceProjectState`, `RoadmapNode`, `DiagramDoc`, `SwimlaneGrid`, `VsmNode`, `BrainstormNode`, `FormDoc`, `SubformSlot`, `MonteCarloDoc`, `DataField`.
- `frontend/src/workspace/WorkspaceApp.tsx` — Lazy-loaded shell: Left Project Explorer (Roadmaps & Tools), Top Ribbon (Insert Roadmap / Diagram / Form / Monte Carlo / Data Fields / Export), Center Canvas/Form/MC Stage, Right Inspector Pane (Shape Data / Formatting / Conditional Rules / Brainstorm Sync).
- `frontend/src/workspace/canvas/` — `WorkspaceCanvas.tsx`, `SymbolPalette.tsx`, `SwimlaneLayer.tsx`, `ConnectorLayer.tsx`, `VsmIconsSvg.tsx`, `VsmTimelineBar.tsx`, `FishboneLayout.ts`, `TreeLayout.ts`, `CustomerJourneyLayer.tsx`, `snapAlign.ts`, `workspaceReducer.ts`.
- `frontend/src/workspace/forms/` — `FormRenderer.tsx`, `FormDesigner.tsx`, `FormFormulaEval.ts`, `A3CanvasView.tsx` (nested subforms + print A3 layout), `SwotTowsView.tsx`, `ForceFieldView.tsx`, `ControlPlanView.tsx`, `QfdRoofView.tsx`, `TrizMatrixModal.tsx`, `EmbeddedChartWidget.tsx`, `templates/*.ts` (split cleanly per category for Vite code splitting).
- `frontend/src/workspace/montecarlo/` — `MonteCarloWorkbench.tsx`, `EquationEditorModal.tsx`, `DistSuggesterModal.tsx`, `StatStudioImportModal.tsx`, `SensitivityChart.tsx`.

---

## 4. Phased Implementation Plan & Verification Gates (6 Controlled Phases)

Each phase preserves 100% of existing Stat Studio functionality, stays strictly within Render's `512 MB` memory budget, adds unit + integration + Playwright/Chromium UI tests, and finishes with `generate_validation_manifest.py` integrity verification:

| Phase | Scope | Deliverables & Mandatory Verification Gate |
|---|---|---|
| **Phase W1 — Backstage, `New -> Tools` Grid, All 9 Roadmaps + Tools-Only, Data Definitions & `.qlab` Parity** | `[Stat Studio | Workspace]` header mode switch, searchable `New -> Tools & Projects` catalog + `Tools-Only Project` mode, Backstage (`Save As Template`, `Data Definitions` Single-Value & Table fields), all **9 Roadmaps** (`DMAIC`, `CDOV`, `PDCA`, `A3`, `8D`, `Kaizen`, `QFD`, `Just Do It`, `Custom`), `studyLock` read-only enforcement, `.qlab` save/load | `pytest` Stat Studio zero-regression; `.qlab` v2 round-trip tests; Playwright Chromium launcher/search & lock checks |
| **Phase W2 — Vector Canvas, Process Flows, Swimlanes & All 9 RCA / Brainstorming Tools** | Unified `<svg>` canvas (pan, `25%–250%` zoom, snap guides, align/distribute, orthogonal/bezier connectors, 50-step undo/redo), **Flowchart & Cross-Functional Swimlanes** + all 20 SVG shapes + `Shape Data` (`X/Y/Process/Lean`) + RTY/CT rollups + `Select & Arrange Shape Data`, **Fishbone (`6M/4S/8P/Simple` w/ direct `4S`/`8P` tiles)**, **Why-Why Tree Diagram**, CTQ Tree, Idea/Mind Map, Affinity, Tree, Org Chart, Customer Journey Map, Brainstorm Sync Drawer | Unit geometry/connector routing & RTY rollup tests; Playwright Chromium drag/swimlane-reparent/fishbone-sync/why-tree/SVG export checks |
| **Phase W3 — Value Stream Mapping (`VSM` + `VSM - 4 Process` Starter)** | Blank VSM & **`Value Stream Map - 4 Process`** starter, all **24 Lean VSM icons** (Customer/Supplier, Process+DataBox, Inventory Triangle, Supermarket, Kanban Post/Cards, FIFO, Push/Pull/Electronic/Manual arrows, Freight, Kaizen Burst), **Takt Time** engine, automated **Bottom Sawtooth Timeline** (`VA`, `Total Lead Time`, `PCE%`), Current vs. Future State clone & Lean comparison summary | Exact hand-calculated Takt Time / VA / Wait Lead Time / PCE % unit tests; Playwright SVG timeline render test |
| **Phase W4 — Schema Forms Engine, Specialized Views & All 118 Templates** | Declarative `FormRenderer` + `FormDesigner` (`Design Mode` & `Fill-Out Mode`, `Blank Form`, safe AST formulas, conditional formatting, Data Definitions sync), **`A3` nested subform canvas**, **`PDCA` cycle cloner**, **`SWOT` + `TOWS`**, **`Force Field`**, **`5W1H`**, **`Five Whys`**, **`8D Internal/Customer Reports` + `Is/Is Not` + `CATWOE` + `Impact Analysis`**, **AIAG `Control Plan` + PFMEA Cascade + `Audit Plan`**, **`Activity (Shape) Lean/Process Data`** & **`VSM Shape Data Form`**, `QFD`, `AIAG-VDA AP`, `Kano`, `TRIZ 39×39`, `Pugh`, `SMED`, `Kanban`, `5S`, `Gantt/Bar/Pareto/Scatter`, all **15 Statistical Analysis Capture Forms** (incl. `Attribute Agreement`, `Binary Logistic`, `Blank Analysis Capture`) | Exhaustive automated checks: all `1,000` `(S,O,D)` cells of AIAG-VDA `AP`, Kano `5×5`, QFD `W_j` weights, TRIZ `39×39`, Kanban ceiling math, Force Field net score, Control Plan FMEA cascade; Chromium form fill/design E2E |
| **Phase W5 — Monte Carlo Simulation, Parameter Optimization & Sensitivity** | `stat_engine/workspace/monte_carlo.py` (chunked `PCG64`, 16+ distributions, AST parser, AD/AIC Distribution Suggester, CRN optimization, StDev variation sweep curves + Spearman tornado), **1-click Regression/DOE Equation Import from Stat Studio**, ECharts SVG outputs | Known-answer analytical variance/mean tests, seed reproducibility (`get_rng()`), optimization convergence tests, Render `512 MB` RSS benchmark (`N=100,000` chunked simulation `<= 15 MB` delta) |
| **Phase W6 — Unified Report Export, Cross-Tool Workflow E2E & Manifest** | Export Workspace SVGs (A3 landscape, VSM, Fishbone, Process Map) & Form tables into PDF/DOCX/XLSX/HTML alongside Stat Studio results; end-to-end DMAIC/8D/A3 workflow verification; `generate_validation_manifest.py` update | Full `pytest` + NIST/reference + `tsc --noEmit` + Vite build + Playwright E2E + Render memory check |

---

## 5. Render Production Memory & Integrity Guardrails
- **Code Splitting:** Dynamic `import()` on `WorkspaceApp`, `MonteCarloWorkbench`, and template category JSONs keeps initial browser memory and backend startup unchanged.
- **Zero Matplotlib / Unbounded Cache Bloat:** Pure React `<svg>` diagrams + existing ECharts SVG (`serializeDomPlateSvg`) ensure crisp print/PDF/DOCX output with zero server-side matplotlib heap retention.
- **Chunked Simulation:** Monte Carlo executes in fixed `25,000`-row NumPy buffers and respects `rng_state.py` LRU/TTL session limits so concurrent users never push single-worker Render RSS toward `512 MB`.
- **Automatic Validation Hashing:** Any backend modules added inside `stat_engine/workspace/` and `backend/workspace_routes.py` fall directly under `stat_engine/core/validation_hash.py` (`HASH_SCOPE_DIRS = ("stat_engine", "backend")`), preserving strict release traceability.
