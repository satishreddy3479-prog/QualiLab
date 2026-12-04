import {
  CanvasConnector,
  CanvasShape,
  DataDefinitionsState,
  DiagramDoc,
  DiagramKind,
  FormDoc,
  FormTemplateSchema,
  MonteCarloDoc,
  RoadmapMeta,
  WorkspacePhase,
  WorkspaceProjectState,
} from "../types";
import { computeFishboneLayout } from "../canvas/fishboneLayout";

export function uid(prefix = "ws"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultDataDefinitions(): DataDefinitionsState {
  return {
    singleValues: [
      { id: "project_title", label: "Project Title", type: "text", value: "Line 3 Cycle Time & Defect Reduction" },
      { id: "project_sponsor", label: "Executive Sponsor", type: "text", value: "VP Operations" },
      { id: "project_lead", label: "Project Lead / Belt", type: "text", value: "Lead Six Sigma Engineer" },
      { id: "customer_name", label: "Customer / Stakeholder", type: "text", value: "Tier-1 OEM Assembly" },
      { id: "primary_y", label: "Primary Output Metric (Y)", type: "text", value: "First Pass Yield (%)" },
      { id: "start_date", label: "Start Date", type: "date", value: new Date().toISOString().slice(0, 10) },
      { id: "target_date", label: "Target Completion Date", type: "date", value: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10) },
      { id: "problem_statement", label: "Problem Statement", type: "memo", value: "First Pass Yield dropped from 97.5% to 91.8% over Q3, increasing scrap & rework." },
      { id: "goal_statement", label: "SMART Goal Statement", type: "memo", value: "Improve Line 3 FPY to >= 98.0% and reduce cycle time variance by 35% within 90 days." },
      { id: "est_savings", label: "Estimated Annual Savings ($)", type: "numeric", value: 145000 },
    ],
    tables: [
      {
        id: "team_table",
        name: "Core Project Team",
        columns: [
          { key: "name", label: "Member Name", type: "text" },
          { key: "role", label: "Role", type: "text" },
          { key: "department", label: "Department", type: "text" },
        ],
        rows: [
          { name: "Lead Six Sigma Engineer", role: "Black Belt Lead", department: "Operational Excellence" },
          { name: "Process Owner", role: "Production Supervisor", department: "Manufacturing" },
          { name: "Quality Lead", role: "SQE / MSA Lead", department: "Quality Assurance" },
        ],
      },
    ],
  };
}

function fishboneCategories(kind: DiagramKind): string[] {
  if (kind === "fishbone_4s") return ["Suppliers", "Systems", "Surroundings", "Skills"];
  if (kind === "fishbone_8p") {
    return ["Procedures", "Policies", "Place", "Product", "People", "Processes", "Price", "Promotion"];
  }
  if (kind === "fishbone_simple") return ["Category 1", "Category 2", "Category 3", "Category 4"];
  return ["Man", "Machines", "Materials", "Methods", "Measurements", "Environment"];
}

export function createDiagramStarter(
  diagramKind: DiagramKind,
  title?: string,
  phaseId?: string
): DiagramDoc {
  const now = new Date().toISOString();
  const base: Omit<DiagramDoc, "title" | "diagramKind" | "shapes" | "connectors"> = {
    kind: "diagram",
    id: uid("diag"),
    phaseId,
    gridSize: 20,
    snapToGrid: true,
    showGrid: true,
    updatedAt: now,
  };

  if (diagramKind === "cross_functional_map") {
    const shapes: CanvasShape[] = [
      { id: "cf-1", shapeType: "terminator", x: 180, y: 115, width: 130, height: 50, text: "Customer Request", laneId: "lane-1", phaseId: "ph-1", visibleDataBadges: ["ct"] },
      { id: "cf-2", shapeType: "process", x: 420, y: 235, width: 150, height: 64, text: "Engineering Spec Review", laneId: "lane-2", phaseId: "ph-2", shapeData: { inputs: [{ id: "x1", name: "CAD Tolerance", kind: "Critical" }], outputs: [{ id: "y1", name: "Approved BOM" }], process: { yieldPct: 96, dpmo: 40000 }, lean: { cycleTime: 45, vaTime: 35, fte: 1 } }, visibleDataBadges: ["ct", "yield"] },
      { id: "cf-3", shapeType: "process", x: 700, y: 365, width: 150, height: 64, text: "CNC Machining", laneId: "lane-3", phaseId: "ph-2", shapeData: { inputs: [{ id: "x2", name: "Feed Rate", kind: "Controllable" }], outputs: [{ id: "y2", name: "Bore Diameter" }], process: { yieldPct: 97.5, dpmo: 25000 }, lean: { cycleTime: 52, vaTime: 48, fte: 1 } }, visibleDataBadges: ["ct", "yield"] },
      { id: "cf-4", shapeType: "decision", x: 960, y: 495, width: 135, height: 74, text: "Meets Spec?", laneId: "lane-4", phaseId: "ph-3", shapeData: { inputs: [], outputs: [], process: { yieldPct: 99 }, lean: { cycleTime: 18, vaTime: 10, fte: 1 } }, visibleDataBadges: ["yield"] },
      { id: "cf-5", shapeType: "terminator", x: 1180, y: 115, width: 130, height: 50, text: "Ship to Customer", laneId: "lane-1", phaseId: "ph-3" },
    ];
    const connectors: CanvasConnector[] = [
      { id: "c1", fromShapeId: "cf-1", toShapeId: "cf-2", fromPort: "S", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "c2", fromShapeId: "cf-2", toShapeId: "cf-3", fromPort: "S", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "c3", fromShapeId: "cf-3", toShapeId: "cf-4", fromPort: "S", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "c4", fromShapeId: "cf-4", toShapeId: "cf-5", fromPort: "E", toPort: "S", routing: "elbow", lineStyle: "solid", label: "Yes", arrowEnd: "arrow" },
    ];
    return {
      ...base,
      title: title || "Cross-Functional Process Map",
      diagramKind,
      swimlanes: [
        { id: "lane-1", label: "Customer", height: 125 },
        { id: "lane-2", label: "Engineering", height: 130 },
        { id: "lane-3", label: "Manufacturing", height: 130 },
        { id: "lane-4", label: "Quality Assurance", height: 135 },
      ],
      phases: [
        { id: "ph-1", label: "1. Intake", width: 250 },
        { id: "ph-2", label: "2. Fabrication", width: 520 },
        { id: "ph-3", label: "3. Release", width: 450 },
      ],
      shapes,
      connectors,
    };
  }

  if (diagramKind === "vsm_7_process") {
    const stepTitles = [
      "1. Material Cut",
      "2. Stamping",
      "3. Welding",
      "4. Heat Treat",
      "5. Precision Grind",
      "6. Final QC",
      "7. Pack & Stage",
    ];
    const shapes: CanvasShape[] = [
      { id: "v7-sup", shapeType: "vsm_supplier", x: 60, y: 70, width: 130, height: 74, text: "Tier-1 Supplier", subtitle: "Mon/Wed/Fri Deliveries" },
      { id: "v7-pc", shapeType: "vsm_prod_control", x: 760, y: 60, width: 200, height: 76, text: "Production Control (ERP)", subtitle: "Daily Heijunka Box" },
      { id: "v7-cust", shapeType: "vsm_customer", x: 1620, y: 70, width: 140, height: 74, text: "OEM Customer", subtitle: "Demand: 450 / day" },
    ];
    const connectors: CanvasConnector[] = [
      { id: "v7c-e1", fromShapeId: "v7-cust", toShapeId: "v7-pc", fromPort: "W", toPort: "E", routing: "straight", lineStyle: "lightning", label: "EDI Forecast", arrowEnd: "arrow" },
      { id: "v7c-e2", fromShapeId: "v7-pc", toShapeId: "v7-sup", fromPort: "W", toPort: "E", routing: "straight", lineStyle: "lightning", label: "Weekly Release", arrowEnd: "arrow" },
    ];
    stepTitles.forEach((st, i) => {
      const invId = `v7-inv${i}`;
      const pId = `v7-p${i + 1}`;
      const baseX = 60 + i * 250;
      shapes.push({
        id: invId,
        shapeType: "vsm_inventory",
        x: baseX,
        y: 295,
        width: 70,
        height: 62,
        text: i === 0 ? "Raw WIP" : `Buf ${i}`,
        shapeData: { inputs: [], outputs: [], process: {}, lean: { wipQty: 450, waitDays: 1.0 } },
      });
      shapes.push({
        id: pId,
        shapeType: "vsm_process",
        x: baseX + 90,
        y: 265,
        width: 145,
        height: 105,
        text: st,
        shapeData: { inputs: [], outputs: [], process: { yieldPct: 98.5 }, lean: { cycleTime: 35 + i * 3, vaTime: 30 + i * 2, setupTime: 15, uptimePct: 95, fte: 1 } },
      });
      if (i > 0) {
        connectors.push({ id: `v7c-m${i}`, fromShapeId: `v7-p${i}`, toShapeId: invId, fromPort: "E", toPort: "W", routing: "straight", lineStyle: "push_striped", arrowEnd: "arrow" });
      } else {
        connectors.push({ id: "v7c-m0", fromShapeId: "v7-sup", toShapeId: invId, fromPort: "S", toPort: "N", routing: "straight", lineStyle: "solid", label: "Truck", arrowEnd: "arrow" });
      }
    });
    connectors.push({ id: "v7c-m-end", fromShapeId: "v7-p7", toShapeId: "v7-cust", fromPort: "N", toPort: "S", routing: "straight", lineStyle: "solid", label: "Daily Ship", arrowEnd: "arrow" });
    return {
      ...base,
      title: title || "Value Stream Map - 7 Process",
      diagramKind,
      vsmMeta: { customerDemandPerDay: 450, availableProductionSeconds: 27000, shiftSummary: "1 Shift x 7.5 hrs" },
      shapes,
      connectors,
    };
  }

  if (diagramKind === "vsm_4_process" || diagramKind === "vsm_blank") {
    const shapes: CanvasShape[] =
      diagramKind === "vsm_blank"
        ? [
            { id: "v-sup", shapeType: "vsm_supplier", x: 80, y: 80, width: 130, height: 74, text: "Raw Material Supplier", subtitle: "Weekly Milk Run" },
            { id: "v-pc", shapeType: "vsm_prod_control", x: 460, y: 70, width: 190, height: 76, text: "Production Control / ERP", subtitle: "Weekly MRP Schedule" },
            { id: "v-cust", shapeType: "vsm_customer", x: 920, y: 80, width: 140, height: 74, text: "OEM Customer", subtitle: "450 units / day" },
          ]
        : [
            { id: "v-sup", shapeType: "vsm_supplier", x: 60, y: 70, width: 130, height: 74, text: "Steel Supplier", subtitle: "Mon / Thu Deliveries" },
            { id: "v-pc", shapeType: "vsm_prod_control", x: 490, y: 60, width: 200, height: 76, text: "Production Control (MRP)", subtitle: "Daily Dispatch List" },
            { id: "v-cust", shapeType: "vsm_customer", x: 1030, y: 70, width: 140, height: 74, text: "Customer Plant", subtitle: "Demand: 450 / day" },
            { id: "v-inv0", shapeType: "vsm_inventory", x: 60, y: 295, width: 72, height: 64, text: "Raw WIP", shapeData: { inputs: [], outputs: [], process: {}, lean: { wipQty: 1800, waitDays: 4.0 } } },
            { id: "v-p1", shapeType: "vsm_process", x: 170, y: 265, width: 150, height: 105, text: "1. Stamping", shapeData: { inputs: [], outputs: [], process: { yieldPct: 98.5 }, lean: { cycleTime: 38, vaTime: 32, setupTime: 25, uptimePct: 94, fte: 1, batchSize: 500 } } },
            { id: "v-inv1", shapeType: "vsm_inventory", x: 350, y: 295, width: 72, height: 64, text: "Buffer 1", shapeData: { inputs: [], outputs: [], process: {}, lean: { wipQty: 900, waitDays: 2.0 } } },
            { id: "v-p2", shapeType: "vsm_process", x: 455, y: 265, width: 150, height: 105, text: "2. CNC Forming", shapeData: { inputs: [], outputs: [], process: { yieldPct: 96.8 }, lean: { cycleTime: 74, vaTime: 65, setupTime: 40, uptimePct: 89, fte: 1, batchSize: 250 } }, priority: "H" },
            { id: "v-inv2", shapeType: "vsm_inventory", x: 635, y: 295, width: 72, height: 64, text: "Buffer 2", shapeData: { inputs: [], outputs: [], process: {}, lean: { wipQty: 1125, waitDays: 2.5 } } },
            { id: "v-p3", shapeType: "vsm_process", x: 740, y: 265, width: 150, height: 105, text: "3. Heat Treat", shapeData: { inputs: [], outputs: [], process: { yieldPct: 99.1 }, lean: { cycleTime: 55, vaTime: 50, setupTime: 15, uptimePct: 96, fte: 1, batchSize: 300 } } },
            { id: "v-inv3", shapeType: "vsm_inventory", x: 920, y: 295, width: 72, height: 64, text: "FG Buffer", shapeData: { inputs: [], outputs: [], process: {}, lean: { wipQty: 675, waitDays: 1.5 } } },
            { id: "v-p4", shapeType: "vsm_process", x: 1020, y: 265, width: 150, height: 105, text: "4. Final Pack & QC", shapeData: { inputs: [], outputs: [], process: { yieldPct: 99.5 }, lean: { cycleTime: 42, vaTime: 38, setupTime: 5, uptimePct: 99, fte: 2, batchSize: 100 } } },
            { id: "v-kz1", shapeType: "vsm_kaizen_burst", x: 495, y: 195, width: 120, height: 54, text: "SMED Setup < 10m", priority: "H" },
          ];
    const connectors: CanvasConnector[] =
      diagramKind === "vsm_blank"
        ? []
        : [
            { id: "vc-e1", fromShapeId: "v-cust", toShapeId: "v-pc", fromPort: "W", toPort: "E", routing: "straight", lineStyle: "lightning", label: "EDI Orders", arrowEnd: "arrow" },
            { id: "vc-e2", fromShapeId: "v-pc", toShapeId: "v-sup", fromPort: "W", toPort: "E", routing: "straight", lineStyle: "lightning", label: "Weekly Forecast", arrowEnd: "arrow" },
            { id: "vc-m0", fromShapeId: "v-sup", toShapeId: "v-inv0", fromPort: "S", toPort: "N", routing: "straight", lineStyle: "solid", label: "2x/Wk Truck", arrowEnd: "arrow" },
            { id: "vc-m1", fromShapeId: "v-p1", toShapeId: "v-inv1", fromPort: "E", toPort: "W", routing: "straight", lineStyle: "push_striped", arrowEnd: "arrow" },
            { id: "vc-m2", fromShapeId: "v-p2", toShapeId: "v-inv2", fromPort: "E", toPort: "W", routing: "straight", lineStyle: "push_striped", arrowEnd: "arrow" },
            { id: "vc-m3", fromShapeId: "v-p3", toShapeId: "v-inv3", fromPort: "E", toPort: "W", routing: "straight", lineStyle: "push_striped", arrowEnd: "arrow" },
            { id: "vc-m4", fromShapeId: "v-p4", toShapeId: "v-cust", fromPort: "N", toPort: "S", routing: "straight", lineStyle: "solid", label: "Daily Shipment", arrowEnd: "arrow" },
          ];
    return {
      ...base,
      title: title || (diagramKind === "vsm_4_process" ? "Value Stream Map - 4 Process" : "Value Stream Map"),
      diagramKind,
      vsmMeta: { customerDemandPerDay: 450, availableProductionSeconds: 27000, shiftSummary: "1 Shift x 7.5 hrs net" },
      shapes,
      connectors,
    };
  }

  if (diagramKind.startsWith("fishbone_")) {
    const cats = fishboneCategories(diagramKind);
    const starterByCat: Record<string, { label: string; subs?: string[] }[]> = {
      Man: [
        { label: "Training gap", subs: ["No SOP check", "New operator"] },
        { label: "Fatigue / shift handoff" },
      ],
      Machines: [
        { label: "Spindle wear", subs: ["Bearing play", "Tool chatter"] },
        { label: "Calibration drift" },
      ],
      Materials: [
        { label: "Alloy hardness variation", subs: ["Lot-to-lot variance"] },
        { label: "Surface contamination" },
      ],
      Methods: [
        { label: "Incorrect setup sequence", subs: ["Wrong fixture offset", "Clamping order"] },
        { label: "Missing in-process check" },
      ],
      Measurements: [
        { label: "Gage R&R > 20%", subs: ["Probe anvil wear"] },
        { label: "Fixture parallax" },
      ],
      Environment: [
        { label: "Shop humidity spike" },
        { label: "Coolant temp drift", subs: ["Chiller clog"] },
      ],
    };
    const shapes: CanvasShape[] = [
      { id: "fb-head", shapeType: "brain_root", x: 930, y: 252, width: 190, height: 76, text: "Effect: High Defect Rate", priority: "H" },
    ];
    cats.forEach((cat, idx) => {
      const catId = `fb-cat-${idx}`;
      shapes.push({
        id: catId,
        shapeType: "brain_category",
        x: 180,
        y: 80,
        width: 148,
        height: 40,
        text: cat,
        extra: { side: idx % 2 === 0 ? "top" : "bottom" },
      });
      const presets = starterByCat[cat] || [{ label: `${cat} Cause 1`, subs: [`${cat} Sub-Cause A`] }];
      presets.forEach((p, cIdx) => {
        const cId = `fb-cause-${idx}-${cIdx}`;
        shapes.push({
          id: cId,
          shapeType: "brain_cause",
          x: 120,
          y: 150,
          width: 145,
          height: 28,
          text: p.label,
          parentId: catId,
          extra: { level: 1 },
        });
        (p.subs || []).forEach((subTxt, sIdx) => {
          shapes.push({
            id: `fb-sub-${idx}-${cIdx}-${sIdx}`,
            shapeType: "brain_cause",
            x: 100,
            y: 120,
            width: 125,
            height: 24,
            text: subTxt,
            parentId: cId,
            extra: { level: 2 },
          });
        });
      });
    });

    const rawDoc: DiagramDoc = {
      ...base,
      title:
        title ||
        (diagramKind === "fishbone_4s"
          ? "4S Fishbone Diagram"
          : diagramKind === "fishbone_8p"
            ? "8P Fishbone Diagram"
            : diagramKind === "fishbone_simple"
              ? "Fishbone (Simple)"
              : "Fishbone Diagram (6M)"),
      diagramKind,
      shapes,
      connectors: [],
    };
    return computeFishboneLayout(rawDoc).doc;
  }

  if (diagramKind === "why_why_tree") {
    const shapes: CanvasShape[] = [
      { id: "ww-0", shapeType: "brain_root", x: 40, y: 210, width: 185, height: 70, text: "Problem: Torque Out of Spec", priority: "H" },
      { id: "ww-1a", shapeType: "brain_node", x: 290, y: 120, width: 180, height: 56, text: "Why 1A: Spindle slip", parentId: "ww-0" },
      { id: "ww-1b", shapeType: "brain_node", x: 290, y: 310, width: 180, height: 56, text: "Why 1B: Fixture wear", parentId: "ww-0" },
      { id: "ww-2a", shapeType: "brain_node", x: 540, y: 120, width: 185, height: 56, text: "Why 2A: Clutch pressure low", parentId: "ww-1a" },
      { id: "ww-3a", shapeType: "brain_node", x: 795, y: 120, width: 195, height: 58, text: "Root Cause: No PM check on regulator", parentId: "ww-2a", isConfirmedRootCause: true, priority: "H" },
    ];
    const connectors: CanvasConnector[] = [
      { id: "wc-1", fromShapeId: "ww-0", toShapeId: "ww-1a", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "wc-2", fromShapeId: "ww-0", toShapeId: "ww-1b", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "wc-3", fromShapeId: "ww-1a", toShapeId: "ww-2a", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
      { id: "wc-4", fromShapeId: "ww-2a", toShapeId: "ww-3a", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
    ];
    return { ...base, title: title || "Why-Why Tree Diagram", diagramKind, shapes, connectors };
  }

  if (diagramKind === "ctq_tree" || diagramKind === "idea_map" || diagramKind === "mind_map" || diagramKind === "org_chart") {
    const isMind = diagramKind === "mind_map";
    const rootX = isMind ? 460 : 60;
    const shapes: CanvasShape[] = [
      { id: "tr-0", shapeType: "brain_root", x: rootX, y: 220, width: 190, height: 68, text: diagramKind === "ctq_tree" ? "Need: Reliable Delivery" : diagramKind === "org_chart" ? "Plant Director" : "Central Topic / Question" },
      { id: "tr-1", shapeType: "brain_category", x: isMind ? 170 : 340, y: 100, width: 175, height: 52, text: diagramKind === "ctq_tree" ? "Driver 1: Speed" : "Branch A", parentId: "tr-0" },
      { id: "tr-2", shapeType: "brain_category", x: isMind ? 760 : 340, y: 100, width: 175, height: 52, text: diagramKind === "ctq_tree" ? "Driver 2: Quality" : "Branch B", parentId: "tr-0" },
      { id: "tr-3", shapeType: "brain_node", x: isMind ? 170 : 610, y: 310, width: 185, height: 52, text: diagramKind === "ctq_tree" ? "CTQ: Lead Time <= 2d" : "Sub-Idea 1", parentId: "tr-1" },
      { id: "tr-4", shapeType: "brain_node", x: isMind ? 760 : 610, y: 310, width: 185, height: 52, text: diagramKind === "ctq_tree" ? "CTQ: Defect < 100 PPM" : "Sub-Idea 2", parentId: "tr-2" },
    ];
    const connectors: CanvasConnector[] = [
      { id: "tc-1", fromShapeId: "tr-0", toShapeId: "tr-1", fromPort: isMind ? "W" : "E", toPort: isMind ? "E" : "W", routing: isMind ? "curve" : "elbow", lineStyle: "solid", arrowEnd: "none" },
      { id: "tc-2", fromShapeId: "tr-0", toShapeId: "tr-2", fromPort: "E", toPort: "W", routing: isMind ? "curve" : "elbow", lineStyle: "solid", arrowEnd: "none" },
      { id: "tc-3", fromShapeId: "tr-1", toShapeId: "tr-3", fromPort: isMind ? "S" : "E", toPort: isMind ? "N" : "W", routing: isMind ? "curve" : "elbow", lineStyle: "solid", arrowEnd: "none" },
      { id: "tc-4", fromShapeId: "tr-2", toShapeId: "tr-4", fromPort: isMind ? "S" : "E", toPort: isMind ? "N" : "W", routing: isMind ? "curve" : "elbow", lineStyle: "solid", arrowEnd: "none" },
    ];
    return {
      ...base,
      title: title || (diagramKind === "ctq_tree" ? "CTQ Tree" : diagramKind === "idea_map" ? "Idea Map" : diagramKind === "mind_map" ? "Mind Map" : "Organizational Chart"),
      diagramKind,
      shapes,
      connectors,
    };
  }

  if (diagramKind === "sipoc_diagram") {
    const labels = ["Suppliers", "Inputs", "Process (4–7 Steps)", "Outputs", "Customers"];
    const sub = ["Steel Mill, Resins", "Raw Stock, Specs", "1. Cut -> 2. Form -> 3. Test -> 4. Pack", "Finished Subassembly", "Tier-1 OEM Plant"];
    const shapes: CanvasShape[] = labels.map((lbl, idx) => ({
      id: `sip-${idx}`,
      shapeType: "sipoc_col",
      x: 60 + idx * 220,
      y: 90,
      width: 195,
      height: 310,
      text: lbl,
      subtitle: sub[idx],
    }));
    return { ...base, title: title || "SIPOC Diagram", diagramKind, shapes, connectors: [] };
  }

  if (diagramKind === "customer_journey" || diagramKind === "affinity_diagram") {
    const cols = diagramKind === "customer_journey" ? ["Awareness", "Evaluation", "Onboarding", "Daily Use", "Support"] : ["People", "Process", "Technology", "Policy"];
    const shapes: CanvasShape[] = cols.flatMap((c, idx) => [
      { id: `cj-h-${idx}`, shapeType: "brain_category", x: 70 + idx * 225, y: 70, width: 200, height: 48, text: c },
      { id: `cj-n-${idx}`, shapeType: "brain_node", x: 70 + idx * 225, y: 150, width: 200, height: 74, text: `${c} Insight 1`, parentId: `cj-h-${idx}`, priority: idx === 1 ? "H" : "M" },
      { id: `cj-n2-${idx}`, shapeType: "brain_node", x: 70 + idx * 225, y: 245, width: 200, height: 74, text: `${c} Opportunity`, parentId: `cj-h-${idx}` },
    ]);
    return {
      ...base,
      title: title || (diagramKind === "customer_journey" ? "Customer Journey Map" : "Affinity Diagram"),
      diagramKind,
      shapes,
      connectors: [],
    };
  }

  // Standard Process Map / Macro Map
  const shapes: CanvasShape[] = [
    { id: "pm-1", shapeType: "terminator", x: 70, y: 200, width: 130, height: 52, text: "Start / Order" },
    { id: "pm-2", shapeType: "process", x: 260, y: 192, width: 160, height: 68, text: "Receive & Inspect", shapeData: { inputs: [{ id: "i1", name: "Lot Sample", kind: "SOP" }], outputs: [{ id: "o1", name: "Pass/Hold" }], process: { yieldPct: 98, dpmo: 20000 }, lean: { cycleTime: 25, vaTime: 20, fte: 1 } }, visibleDataBadges: ["ct", "yield"] },
    { id: "pm-3", shapeType: "decision", x: 490, y: 182, width: 140, height: 88, text: "In Spec?", shapeData: { inputs: [], outputs: [], process: { yieldPct: 96.5 }, lean: { cycleTime: 10, vaTime: 5, fte: 1 } }, visibleDataBadges: ["yield"] },
    { id: "pm-4", shapeType: "process", x: 700, y: 192, width: 165, height: 68, text: "Assemble & Torque", shapeData: { inputs: [{ id: "i2", name: "Torque Spec", kind: "Critical" }], outputs: [{ id: "o2", name: "Clamp Force" }], process: { yieldPct: 99.1, dpmo: 9000 }, lean: { cycleTime: 45, vaTime: 42, fte: 1 } }, visibleDataBadges: ["ct", "yield", "xy"] },
    { id: "pm-5", shapeType: "manual_op", x: 490, y: 335, width: 140, height: 58, text: "Rework / Quarantine", shapeData: { inputs: [], outputs: [], process: { yieldPct: 90 }, lean: { cycleTime: 60, vaTime: 0, fte: 1 } }, priority: "M" },
    { id: "pm-6", shapeType: "terminator", x: 940, y: 200, width: 130, height: 52, text: "Release & Ship" },
  ];
  const connectors: CanvasConnector[] = [
    { id: "pc-1", fromShapeId: "pm-1", toShapeId: "pm-2", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
    { id: "pc-2", fromShapeId: "pm-2", toShapeId: "pm-3", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
    { id: "pc-3", fromShapeId: "pm-3", toShapeId: "pm-4", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", label: "Yes", arrowEnd: "arrow" },
    { id: "pc-4", fromShapeId: "pm-3", toShapeId: "pm-5", fromPort: "S", toPort: "N", routing: "elbow", lineStyle: "dashed", label: "No", arrowEnd: "arrow" },
    { id: "pc-5", fromShapeId: "pm-5", toShapeId: "pm-2", fromPort: "W", toPort: "S", routing: "elbow", lineStyle: "dashed", label: "Re-inspect", arrowEnd: "arrow" },
    { id: "pc-6", fromShapeId: "pm-4", toShapeId: "pm-6", fromPort: "E", toPort: "W", routing: "elbow", lineStyle: "solid", arrowEnd: "arrow" },
  ];
  return {
    ...base,
    title: title || (diagramKind === "macro_process_map" ? "High-Level Macro Process Map" : "Process Map (Flowchart)"),
    diagramKind,
    shapes,
    connectors,
  };
}

export function createFormStarter(schema: FormTemplateSchema, phaseId?: string): FormDoc {
  const values: Record<string, unknown> = {};
  for (const sec of schema.sections) {
    for (const f of sec.fields) {
      if (f.defaultValue !== undefined) {
        values[f.id] = f.defaultValue;
      } else if (f.type === "repeating_table") {
        values[f.id] = [];
      }
    }
  }

  // Domain starter rows for high-value interactive templates
  if (schema.id === "pfmea_aiag_vda" || schema.id === "pfmea_traditional" || schema.id === "fmea_traditional") {
    values.rows = [
      {
        process_item: "20 — Torque Fastening",
        process_step: "20 — Torque Fastening",
        step: "20 — Torque Fastening",
        failure_mode: "Under-torqued joint (< 22 Nm)",
        failure_effect: "Seal leak / field loosening",
        effect: "Seal leak / field loosening",
        sev: 8,
        failure_cause: "Air pressure regulator drift",
        cause: "Air pressure regulator drift",
        prev_ctrl: "Scheduled line pressure check",
        occ: 5,
        det_ctrl: "Manual click wrench audit",
        controls: "Manual click wrench audit",
        ctrl: "Manual click wrench audit",
        det: 6,
        ap: "H",
        rpn: 240,
        special_class: "CC",
        action: "Install electronic DC torque controller w/ Poka-Yoke interlock",
      },
    ];
  } else if (schema.id === "control_plan") {
    values.stage = "Production";
    values.cp_no = "CP-LINE3-001";
    values.rows = [
      {
        part_proc_no: "OP-20",
        process_name: "Torque Fastening",
        machine_tool: "DC Electric Spindle #4",
        char_no: "KPC-01",
        product_char: "Clamp Torque (Nm)",
        process_char: "Spindle Shutoff Angle",
        special_class: "CC",
        spec_tol: "22.0 – 26.0 Nm",
        eval_tech: "Rotary Torque Transducer",
        sample_size: "5",
        sample_freq: "Every 2 hrs",
        control_method: "Xbar-R Chart",
        reaction_plan: "Stop line, 100% quarantine last 2 hrs, call Maintenance",
        owner: "Shift Supervisor",
      },
    ];
  } else if (schema.id === "swot_analysis") {
    values.strengths = [{ item: "Experienced precision machining cell", impact: "High" }];
    values.weaknesses = [{ item: "Long SMED changeover times (40 min)", impact: "High" }];
    values.opportunities = [{ item: "New EV battery enclosure program", impact: "High" }];
    values.threats = [{ item: "Rising raw alloy lead-time volatility", impact: "Medium" }];
  } else if (schema.id === "force_field") {
    values.goal = "Deploy Quick-Change Fixtures on Cell 2";
    values.driving = [
      { force: "Cuts setup downtime by 65%", score: 5, action: "Quantify OEE dollar gain" },
      { force: "Improves operator ergonomics", score: 4, action: "Include operators in pilot" },
    ];
    values.restraining = [
      { force: "Upfront tooling budget ($12k)", score: 3, action: "Show 4-month payback ROI" },
      { force: "Shift training curve", score: 2, action: "Create visual SOP cards" },
    ];
  } else if (schema.id === "ce_matrix") {
    values.rows = [
      { process_step: "CNC Forming", x_var: "Feed Rate", c1: 9, c2: 9, c3: 3, c4: 3, total_score: 207 },
      { process_step: "Heat Treat", x_var: "Soak Temp", c1: 3, c2: 9, c3: 1, c4: 3, total_score: 147 },
      { process_step: "Stamping", x_var: "Die Clearance", c1: 1, c2: 3, c3: 3, c4: 1, total_score: 65 },
    ];
  } else if (schema.id === "qfd_phase1") {
    values.whats = [
      { what: "Zero Oil Leakage", importance: 5, h1: 9, h2: 3, h3: 9, h4: 1 },
      { what: "Fast Assembly Installation", importance: 4, h1: 1, h2: 9, h3: 3, h4: 9 },
      { what: "Corrosion Resistance", importance: 4, h1: 3, h2: 1, h3: 1, h4: 9 },
    ];
  } else if (schema.id === "kano_model") {
    values.feature_name = "Real-Time Digital Torque Readout";
    values.responses = [
      { respondent: "R1", functional: "like", dysfunctional: "neutral", category: "A" },
      { respondent: "R2", functional: "like", dysfunctional: "dislike", category: "O" },
      { respondent: "R3", functional: "expect", dysfunctional: "dislike", category: "M" },
    ];
  } else if (schema.id === "pugh_matrix") {
    values.rows = [
      { criterion: "Cycle Time", weight: 5, c1: 1, c2: 0, c3: 1 },
      { criterion: "Unit Cost", weight: 4, c1: -1, c2: 1, c3: 1 },
      { criterion: "Maintainability", weight: 3, c1: 1, c2: 1, c3: 0 },
    ];
  } else if (schema.id === "pareto_worksheet") {
    values.rows = [
      { category: "Torque Under-Spec", count: 48 },
      { category: "Surface Scratch", count: 29 },
      { category: "Missing Label", count: 14 },
      { category: "Burr / Flash", count: 7 },
    ];
  } else if (schema.id === "bar_chart_worksheet") {
    values.rows = [
      { category: "Stamping", baseline: 42, improved: 28 },
      { category: "CNC Forming", baseline: 74, improved: 48 },
      { category: "Heat Treat", baseline: 55, improved: 45 },
    ];
  } else if (schema.id === "gantt_chart" || schema.id === "tasks_gantt_chart") {
    const d0 = new Date().toISOString().slice(0, 10);
    const d14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
    const d35 = new Date(Date.now() + 35 * 86400_000).toISOString().slice(0, 10);
    values.rows = [
      { task: "Project Charter & VSM Baseline", owner: "Lead BB", start: d0, end: d14, pct: 100 },
      { task: "Root Cause (Fishbone + DOE)", owner: "Process Eng", start: d14, end: d35, pct: 45 },
    ];
  }

  return {
    kind: "form",
    id: uid("form"),
    title: schema.name,
    templateId: schema.id,
    phaseId,
    values,
    updatedAt: new Date().toISOString(),
  };
}

export function createMonteCarloStarter(phaseId?: string, title = "Monte Carlo Simulation"): MonteCarloDoc {
  return {
    kind: "monte_carlo",
    id: uid("mc"),
    title,
    phaseId,
    inputs: [
      { id: "x1", name: "X1", distribution: "normal", params: { mean: 10.0, stdev: 0.25 }, isControllable: true, lowBound: 8.5, highBound: 11.5 },
      { id: "x2", name: "X2", distribution: "normal", params: { mean: 5.0, stdev: 0.15 }, isControllable: true, lowBound: 4.0, highBound: 6.0 },
      { id: "x3", name: "X3", distribution: "uniform", params: { low: 0.9, high: 1.1 }, isControllable: false },
    ],
    outputs: [
      { id: "y1", name: "Stack_Dimension", equation: "2.0 * X1 + 1.5 * X2 - 3.0 * X3", lsl: 23.2, target: 24.5, usl: 25.8 },
    ],
    nTrials: 50_000,
    seed: 2026,
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankWorkspaceProject(): WorkspaceProjectState {
  return {
    projectName: "Untitled Workspace",
    roadmapId: "blank",
    toolsOnly: true,
    phases: [],
    items: [],
    activeItemId: null,
    dataDefinitions: createDefaultDataDefinitions(),
    customTemplates: [],
  };
}

export function createEmptyWorkspaceProject(
  roadmapId = "dmaic",
  toolsOnly = false,
  roadmapMeta?: RoadmapMeta
): WorkspaceProjectState {
  if (roadmapId === "blank") {
    return createBlankWorkspaceProject();
  }
  const phaseMap: Record<string, WorkspacePhase[]> = {
    dmaic: [
      { id: "define", name: "Define", status: "In Progress", recommendedTools: ["project_charter", "sipoc", "diagram:process_map", "voc_ctq_matrix", "stakeholder_analysis"] },
      { id: "measure", name: "Measure", status: "Not Started", recommendedTools: ["data_collection_plan", "msa_gage_rr_capture", "capability_capture", "diagram:vsm_4_process", "pareto_worksheet"] },
      { id: "analyze", name: "Analyze", status: "Not Started", recommendedTools: ["diagram:fishbone_6m", "diagram:why_why_tree", "five_whys", "ce_matrix", "hypothesis_1sample_capture", "regression_capture"] },
      { id: "improve", name: "Improve", status: "Not Started", recommendedTools: ["solution_desirability", "pfmea_aiag_vda", "doe_capture", "monte_carlo", "solution_implementation"] },
      { id: "control", name: "Control", status: "Not Started", recommendedTools: ["control_plan", "audit_plan", "spc_capture", "dmaic_tollgate", "project_closure"] },
    ],
    pdca: [
      { id: "plan", name: "Plan", status: "In Progress", recommendedTools: ["pdca_tracking", "five_w1h", "diagram:process_map", "diagram:fishbone_6m", "five_whys"] },
      { id: "do", name: "Do", status: "Not Started", recommendedTools: ["solution_implementation", "standard_work_comb", "task_action_plan"] },
      { id: "check", name: "Check", status: "Not Started", recommendedTools: ["bar_chart_worksheet", "pareto_worksheet", "hypothesis_2sample_capture"] },
      { id: "act", name: "Act", status: "Not Started", recommendedTools: ["control_plan", "audit_plan", "project_closure"] },
    ],
    a3: [
      { id: "storyboard", name: "A3 Storyboard & Evidence", status: "In Progress", recommendedTools: ["a3_form", "diagram:vsm_4_process", "diagram:fishbone_6m", "pareto_worksheet", "control_plan"] },
    ],
    "8d": [
      { id: "d0_d2", name: "D0-D2 Prepare, Team & Describe", status: "In Progress", recommendedTools: ["impact_analysis", "catwoe", "team_roles", "is_is_not"] },
      { id: "d3", name: "D3 Interim Containment", status: "Not Started", recommendedTools: ["eight_d_action_items", "diagram:process_map"] },
      { id: "d4", name: "D4 Root Cause & Escape Point", status: "Not Started", recommendedTools: ["diagram:fishbone_6m", "diagram:why_why_tree", "five_whys", "five_w1h"] },
      { id: "d5_d6", name: "D5-D6 Permanent Corrective Actions", status: "Not Started", recommendedTools: ["solution_desirability", "pfmea_aiag_vda", "solution_implementation"] },
      { id: "d7_d8", name: "D7-D8 Prevent Recurrence & Reports", status: "Not Started", recommendedTools: ["control_plan", "poka_yoke_assessment", "eight_d_internal_report", "eight_d_customer_report"] },
    ],
    cdov: [
      { id: "concept", name: "Concept", status: "In Progress", recommendedTools: ["project_charter", "kano_model", "qfd_phase1", "diagram:ctq_tree"] },
      { id: "design", name: "Design", status: "Not Started", recommendedTools: ["qfd_phase2", "triz_matrix", "pugh_matrix", "dfmea_aiag_vda"] },
      { id: "optimize", name: "Optimize", status: "Not Started", recommendedTools: ["critical_parameter_mgmt", "tolerance_stackup", "doe_capture", "monte_carlo"] },
      { id: "verify", name: "Verify", status: "Not Started", recommendedTools: ["dvpr", "control_plan", "capability_capture", "cdov_gate_review"] },
    ],
    kaizen: [
      { id: "pre_event", name: "Pre-Event Prep", status: "In Progress", recommendedTools: ["kaizen_charter", "kaizen_risk", "diagram:vsm_4_process", "gemba_walk"] },
      { id: "event", name: "Kaizen Event Execution", status: "Not Started", recommendedTools: ["waste_analysis_op", "work_element_time_study", "smed_qco", "five_s_audit", "line_balancing_yamazumi"] },
      { id: "sustain", name: "30-Day Sustain", status: "Not Started", recommendedTools: ["lean_metrics_comparison", "control_plan", "audit_plan"] },
    ],
    qfd: [
      { id: "qfd1", name: "Phase 1 — Product Planning", status: "In Progress", recommendedTools: ["voc_ctq_matrix", "kano_model", "qfd_phase1"] },
      { id: "qfd2", name: "Phase 2 — Part Deployment", status: "Not Started", recommendedTools: ["qfd_phase2", "pugh_matrix"] },
      { id: "qfd3", name: "Phase 3 — Process Planning", status: "Not Started", recommendedTools: ["qfd_phase3", "pfmea_aiag_vda"] },
      { id: "qfd4", name: "Phase 4 — Production Control", status: "Not Started", recommendedTools: ["qfd_phase4", "control_plan"] },
    ],
    just_do_it: [
      { id: "execute", name: "Execute & Verify", status: "In Progress", recommendedTools: ["project_charter", "solution_implementation", "bar_chart_worksheet", "project_closure"] },
    ],
    custom: [
      { id: "phase_1", name: "Phase 1", status: "In Progress", recommendedTools: ["blank_form", "diagram:process_map"] },
    ],
    ppap: [
      { id: "ppap_plan", name: "Elements 1–3 Design & Approvals", status: "In Progress", recommendedTools: ["project_today", "ppap_requirements_checklist", "diagram:process_map"] },
      { id: "ppap_fmea", name: "Elements 4–6 DFMEA, Flow & PFMEA", status: "Not Started", recommendedTools: ["dfmea_aiag_vda", "diagram:process_map", "pfmea_aiag_vda"] },
      { id: "ppap_ctrl", name: "Elements 7–11 Control, MSA & Studies", status: "Not Started", recommendedTools: ["control_plan", "msa_gage_rr_capture", "gage_linearity_capture", "capability_capture"] },
      { id: "ppap_sub", name: "Elements 12–18 AAR, Samples & PSW", status: "Not Started", recommendedTools: ["ppap_aar", "measurement_systems_checklist", "ppap_psw"] },
    ],
    basic: [
      { id: "kickoff", name: "Kickoff", status: "In Progress", recommendedTools: ["meeting_minutes", "tasks_gantt_chart", "diagram:mind_map", "raci_matrix"] },
      { id: "execute", name: "Execute", status: "Not Started", recommendedTools: ["diagram:process_map", "diagram:fishbone_8p", "solution_desirability", "solution_implementation"] },
      { id: "present", name: "Present Results", status: "Not Started", recommendedTools: ["executive_summary", "project_closure"] },
    ],
  };

  const phases: WorkspacePhase[] = toolsOnly
    ? []
    : roadmapMeta
      ? roadmapMeta.phases.map((p, idx) => ({
          id: p.id,
          name: p.name,
          status: idx === 0 ? "In Progress" : "Not Started",
          recommendedTools: [...p.recommendedTools],
        }))
      : (phaseMap[roadmapId] || phaseMap.dmaic);
  const firstPhaseId = phases[0]?.id;
  const starterDiagram = createDiagramStarter(
    roadmapId === "a3" || roadmapId === "kaizen" ? "vsm_4_process" : "process_map",
    roadmapId === "a3" || roadmapId === "kaizen" ? "Current State Value Stream Map" : "Current Process Flow",
    firstPhaseId
  );

  return {
    projectName: toolsOnly ? "Tools-Only Workspace" : `${roadmapId.toUpperCase()} Improvement Project`,
    roadmapId: toolsOnly ? "tools_only" : roadmapId,
    toolsOnly,
    phases,
    items: [starterDiagram],
    activeItemId: starterDiagram.id,
    dataDefinitions: createDefaultDataDefinitions(),
    customTemplates: [],
  };
}
