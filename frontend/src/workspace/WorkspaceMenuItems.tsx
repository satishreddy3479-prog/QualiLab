import React, { useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowRightLeft,
  BookmarkPlus,
  BringToFront,
  ChevronRight,
  Copy,
  Database,
  FileDown,
  FilePlus,
  FileSpreadsheet,
  FolderKanban,
  FolderOpen,
  GitBranch,
  Grid,
  Hand,
  LayoutGrid,
  ListTree,
  Lock,
  Maximize2,
  Moon,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  SendToBack,
  Shapes,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Unlock,
  Workflow,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { FlyoutAnchorRect, ViewportFlyout } from "../components/ViewportFlyout";
import { StudyLockMetadata } from "../types/minitab";
import { WorkspaceMenuCommand } from "./WorkspaceApp";

export type WorkspaceMenuKey =
  | "File"
  | "Edit"
  | "Insert"
  | "Diagram"
  | "VSM"
  | "Fishbone"
  | "RCA"
  | "Arrange"
  | "Form"
  | "Simulation"
  | "Project"
  | "Tools"
  | "View"
  | "Help";

export interface ActiveWorkspaceToolContext {
  kind: "blank" | "diagram" | "form" | "monte_carlo";
  diagramKind?: string;
  templateId?: string;
  title?: string;
}

export function getWorkspaceMenuKeys(tool?: ActiveWorkspaceToolContext): WorkspaceMenuKey[] {
  if (!tool || tool.kind === "blank") {
    return ["File", "Edit", "Insert", "Project", "Tools", "View", "Help"];
  }
  if (tool.kind === "diagram") {
    const dk = tool.diagramKind || "";
    if (dk.startsWith("vsm_")) {
      return ["File", "Edit", "Insert", "VSM", "Arrange", "Project", "Tools", "View", "Help"];
    }
    if (dk.startsWith("fishbone_")) {
      return ["File", "Edit", "Insert", "Fishbone", "Arrange", "Project", "Tools", "View", "Help"];
    }
    if (["why_why_tree", "ctq_tree", "mind_map", "idea_map", "affinity_diagram", "org_chart"].includes(dk)) {
      return ["File", "Edit", "Insert", "RCA", "Arrange", "Project", "Tools", "View", "Help"];
    }
    return ["File", "Edit", "Insert", "Diagram", "Arrange", "Project", "Tools", "View", "Help"];
  }
  if (tool.kind === "form") {
    return ["File", "Edit", "Insert", "Form", "Project", "Tools", "View", "Help"];
  }
  if (tool.kind === "monte_carlo") {
    return ["File", "Edit", "Insert", "Simulation", "Project", "Tools", "View", "Help"];
  }
  return ["File", "Edit", "Insert", "Project", "Tools", "View", "Help"];
}

export const WORKSPACE_MENU_KEYS: WorkspaceMenuKey[] = [
  "File",
  "Edit",
  "Insert",
  "Project",
  "Tools",
  "View",
  "Help",
];

const INSERT_SHAPES_GROUPS: {
  group: string;
  items: { kind: string; label: string }[];
}[] = [
  {
    group: "Flowchart Shapes",
    items: [
      { kind: "terminator", label: "Start / End" },
      { kind: "process", label: "Process Step" },
      { kind: "decision", label: "Decision" },
      { kind: "subprocess", label: "Subprocess" },
      { kind: "document", label: "Document" },
      { kind: "multi_document", label: "Multi-Docs" },
      { kind: "data_io", label: "Data / I-O" },
      { kind: "manual_op", label: "Manual Op" },
      { kind: "manual_input", label: "Manual Input" },
      { kind: "delay", label: "Delay / Wait" },
      { kind: "database", label: "Database" },
      { kind: "stored_data", label: "Stored Data" },
      { kind: "preparation", label: "Prep / Setup" },
    ],
  },
  {
    group: "Value Stream (VSM)",
    items: [
      { kind: "vsm_process", label: "VSM Process" },
      { kind: "vsm_workcell", label: "VSM Workcell" },
      { kind: "vsm_supplier", label: "Supplier" },
      { kind: "vsm_customer", label: "Customer" },
      { kind: "vsm_inventory", label: "Inventory Δ" },
      { kind: "vsm_prod_control", label: "Prod Control" },
      { kind: "vsm_kanban_post", label: "Kanban Post" },
      { kind: "vsm_supermarket", label: "Supermarket" },
      { kind: "vsm_kaizen_burst", label: "Kaizen Burst" },
      { kind: "vsm_truck", label: "Truck Shipment" },
    ],
  },
  {
    group: "Fishbone, RCA & Notes",
    items: [
      { kind: "brain_root", label: "Root / Effect" },
      { kind: "brain_category", label: "Category Bone" },
      { kind: "brain_cause", label: "Cause / Sub-Cause" },
      { kind: "brain_node", label: "Why / Idea Node" },
      { kind: "sticky_note", label: "Sticky Note" },
      { kind: "text_box", label: "Text Box" },
      { kind: "speech_bubble", label: "Speech Callout" },
    ],
  },
  {
    group: "Geometric, Arrows, FTA & Eng",
    items: [
      { kind: "geo_circle", label: "Circle / Oval" },
      { kind: "geo_triangle", label: "Triangle" },
      { kind: "geo_hexagon", label: "Hexagon" },
      { kind: "geo_star", label: "Star Callout" },
      { kind: "geo_cloud", label: "Cloud" },
      { kind: "arr_right", label: "Block Arrow" },
      { kind: "arr_double", label: "Double Arrow" },
      { kind: "fta_and", label: "FTA AND Gate" },
      { kind: "fta_or", label: "FTA OR Gate" },
      { kind: "fta_basic_event", label: "FTA Basic Event" },
      { kind: "tqm_operation", label: "TQM Operation" },
      { kind: "lss_waste", label: "LSS Waste Alert" },
      { kind: "pe_tank", label: "Process Tank" },
      { kind: "pe_pump", label: "Centrifugal Pump" },
      { kind: "image_placeholder", label: "Image Slot" },
    ],
  },
];

interface WorkspaceMenuDropdownProps {
  menu: WorkspaceMenuKey;
  anchorRect: FlyoutAnchorRect;
  theme: "light" | "dark";
  studyLock: StudyLockMetadata;
  activeTool?: ActiveWorkspaceToolContext;
  onClose: () => void;
  onSendCommand: (type: WorkspaceMenuCommand["type"], payload?: string) => void;
  onOpenProjectFile: () => void;
  onSaveProjectFile: () => void;
  onOpenStudyLock: () => void;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onOpenEngineCert: () => void;
}

export const WorkspaceMenuDropdown: React.FC<WorkspaceMenuDropdownProps> = ({
  menu,
  anchorRect,
  theme,
  studyLock,
  activeTool,
  onClose,
  onSendCommand,
  onOpenProjectFile,
  onSaveProjectFile,
  onOpenStudyLock,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenEngineCert,
}) => {
  const [insertFlyout, setInsertFlyout] = useState<{ key: "shapes" | "diagrams" | "forms"; rect: FlyoutAnchorRect } | null>(null);

  const trigger = (type: WorkspaceMenuCommand["type"], payload?: string) => {
    setInsertFlyout(null);
    onClose();
    onSendCommand(type, payload);
  };

  const openSub = (key: "shapes" | "diagrams" | "forms", el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setInsertFlyout({ key, rect: { top: r.top, left: r.left, right: r.right, bottom: r.bottom } });
  };

  const dk = activeTool?.diagramKind || "";
  const isCrossFunc = dk === "cross_functional_map";
  const isFmea = Boolean(activeTool?.templateId?.includes("fmea"));
  const isPdca = activeTool?.templateId === "pdca_tracking";

  return (
    <>
      <ViewportFlyout align="below" anchorRect={anchorRect} minWidth={275} zIndex={100} className="menu-dropdown">
        {menu === "File" && (
          <>
            <button className="menu-entry" onClick={() => trigger("new_project", "blank")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FilePlus size={13} /></span><span>New Blank Workspace</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("open_gallery")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>New from 136 Tools &amp; Templates...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "dmaic")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>New DMAIC Project</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "pdca")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>New PDCA Project</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "a3")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>New A3 Project</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "tools_only")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>New Tools-Only Project</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => { onClose(); onOpenProjectFile(); }}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderOpen size={13} /></span><span>Open Project (.qlab)...</span></span>
            </button>
            <button className="menu-entry" onClick={() => { onClose(); onSaveProjectFile(); }}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Save Project (.qlab)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("save_template")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><BookmarkPlus size={13} /></span><span>Save Active Tool as Template...</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("export", "pdf")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Report (White-Page PDF)...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("export", "docx")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Word Report (.docx)...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("export", "xlsx")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Excel Workbook (.xlsx)...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("export", "png")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Diagram PNG (.png)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("export", "json")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Report JSON (.json)</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => { onClose(); onOpenStudyLock(); }}>
              <span className="menu-item-content">
                <span className="menu-icon-slot">{studyLock.locked ? <Lock size={13} /> : <Unlock size={13} />}</span>
                <span>{studyLock.locked ? "Study Lock / Sign-Off (Locked)..." : "Finalize / Lock Study (Read-Only)..."}</span>
              </span>
            </button>
          </>
        )}

        {menu === "Edit" && (
          <>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "undo")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Undo2 size={13} /></span><span>Undo Canvas Action (Ctrl+Z)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "redo")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Redo2 size={13} /></span><span>Redo Canvas Action (Ctrl+Y)</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "copy")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Copy size={13} /></span><span>Copy Selected Shapes (Ctrl+C)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "paste")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Paste Shapes (Ctrl+V)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "duplicate")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Copy size={13} /></span><span>Duplicate Selected (Ctrl+D)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "select_all")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Select All Shapes (Ctrl+A)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "find_node")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Search size={13} /></span><span>Find Shape on Canvas (Ctrl+F)</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "toggle_brain_sync")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ListTree size={13} /></span><span>Toggle Brainstorming List Sync</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "toggle_snap")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Grid size={13} /></span><span>Toggle Snap to Grid</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("open_data_defs")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Database size={13} /></span><span>Edit Data Definitions...</span></span>
            </button>
          </>
        )}

        {menu === "Insert" && (
          <>
            <button
              className={`menu-entry has-submenu ${insertFlyout?.key === "shapes" ? "submenu-open" : ""}`}
              onMouseEnter={(e) => openSub("shapes", e.currentTarget)}
              onClick={(e) => openSub("shapes", e.currentTarget)}
            >
              <span className="menu-item-content"><span className="menu-icon-slot"><Shapes size={13} /></span><span>Shapes &amp; Stencils (Flow / VSM / RCA)</span></span>
              <ChevronRight size={13} />
            </button>
            <button
              className={`menu-entry has-submenu ${insertFlyout?.key === "diagrams" ? "submenu-open" : ""}`}
              onMouseEnter={(e) => openSub("diagrams", e.currentTarget)}
              onClick={(e) => openSub("diagrams", e.currentTarget)}
            >
              <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>More Diagrams &amp; Visual Maps...</span></span>
              <ChevronRight size={13} />
            </button>
            <button
              className={`menu-entry has-submenu ${insertFlyout?.key === "forms" ? "submenu-open" : ""}`}
              onMouseEnter={(e) => openSub("forms", e.currentTarget)}
              onClick={(e) => openSub("forms", e.currentTarget)}
            >
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>Quality &amp; Lean Forms...</span></span>
              <ChevronRight size={13} />
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "process_map")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>Process Map (Flowchart)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "cross_functional_map")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>Cross-Functional Swimlanes Map</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "vsm_4_process")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>Value Stream Map (4-Process)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "sipoc_diagram")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>SIPOC Diagram</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "fishbone_6m")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Fishbone (6M Ishikawa)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "why_why_tree")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Why-Why Tree Diagram</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_diagram", "mind_map")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Mind Map / Idea Map</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("insert_form", "five_w1h")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>5W1H Problem Solving Sheet</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_form", "a3_form")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>A3 Storyboard Form</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_form", "pdca_tracking")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>PDCA Project Form</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_form", "swot_strategy")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>SWOT / TOWS Strategy Matrix</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_form", "pfmea_aiag_vda")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>AIAG-VDA PFMEA</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_form", "control_plan")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>Control Plan (AIAG)</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("insert_mc")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Monte Carlo Simulation</span></span>
            </button>
          </>
        )}

        {(menu === "Diagram" || menu === "VSM" || menu === "Fishbone" || menu === "RCA") && (
          <>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "mode_select")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><MousePointer2 size={13} /></span><span>Pointer / Select &amp; Marquee Mode (V)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "mode_pan")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Hand size={13} /></span><span>Pan Canvas Mode (H / Space)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "mode_connect")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ArrowRightLeft size={13} /></span><span>Draw Connector Mode</span></span>
            </button>
            <div className="menu-divider" />
            {menu === "Fishbone" || menu === "RCA" ? (
              <>
                {menu === "Fishbone" && (
                  <button className="menu-entry" onClick={() => trigger("canvas_action", "fb_add_cat")}>
                    <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add Category Bone</span></span>
                  </button>
                )}
                <button className="menu-entry" onClick={() => trigger("canvas_action", "fb_add_cause")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add Cause / Nested Sub-Cause</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "fb_toggle_rca")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Toggle Confirmed Root Cause (RCA)</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "toggle_brain_sync")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><ListTree size={13} /></span><span>Open / Close Brainstorm Sync Tree</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "promote_form")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Promote Confirmed Causes &rarr; 5 Whys</span></span>
                </button>
              </>
            ) : menu === "VSM" ? (
              <>
                <button className="menu-entry" onClick={() => trigger("clone_vsm")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><Copy size={13} /></span><span>Clone Current VSM &rarr; Future State</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("insert_shape", "vsm_process")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add VSM Process Block</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("insert_shape", "vsm_inventory")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add Inventory Buffer (Δ)</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("insert_shape", "vsm_kaizen_burst")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Add Kaizen Improvement Burst</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "promote_form")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Send VSM Variables &rarr; C&amp;E Matrix</span></span>
                </button>
              </>
            ) : (
              <>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "auto_layout")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Auto-Arrange Flowchart Layout</span></span>
                </button>
                <button className="menu-entry" onClick={() => trigger("canvas_action", "promote_form")}>
                  <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Send Process X/Y &rarr; C&amp;E Matrix</span></span>
                </button>
                {isCrossFunc && (
                  <>
                    <button className="menu-entry" onClick={() => trigger("canvas_action", "cf_add_lane")}>
                      <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add Swimlane Row</span></span>
                    </button>
                    <button className="menu-entry" onClick={() => trigger("canvas_action", "cf_add_phase")}>
                      <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Add Phase Column</span></span>
                    </button>
                  </>
                )}
              </>
            )}
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "route_elbow")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ArrowRightLeft size={13} /></span><span>Connector Routing: Elbow (Orthogonal)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "route_straight")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ArrowRightLeft size={13} /></span><span>Connector Routing: Straight</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "route_curve")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ArrowRightLeft size={13} /></span><span>Connector Routing: Curved</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "auto_layout")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Smart Auto-Arrange Diagram</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "export_svg")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Download Clean White SVG...</span></span>
            </button>
          </>
        )}

        {menu === "Arrange" && (
          <>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_left")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignStartVertical size={13} /></span><span>Align Left</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_centerX")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignCenterVertical size={13} /></span><span>Align Center Horizontally</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_right")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignEndVertical size={13} /></span><span>Align Right</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_top")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignStartHorizontal size={13} /></span><span>Align Top</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_centerY")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignCenterHorizontal size={13} /></span><span>Align Middle Vertically</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "align_bottom")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><AlignEndHorizontal size={13} /></span><span>Align Bottom</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "dist_h")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Distribute Horizontally</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "dist_v")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Distribute Vertically</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "bring_front")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><BringToFront size={13} /></span><span>Bring to Front</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "send_back")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><SendToBack size={13} /></span><span>Send to Back</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "delete")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Trash2 size={13} /></span><span>Delete Selected (Del)</span></span>
            </button>
          </>
        )}

        {menu === "Form" && (
          <>
            <button className="menu-entry" onClick={() => trigger("form_action", "toggle_design")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><SlidersHorizontal size={13} /></span><span>Toggle Form Design Mode</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("form_action", "freeze_headers")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><SlidersHorizontal size={13} /></span><span>Freeze / Unfreeze Table Headers</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("open_data_defs")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Database size={13} /></span><span>Link Project Data Definitions...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("save_template")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><BookmarkPlus size={13} /></span><span>Save Form as Reusable Template...</span></span>
            </button>
            {(isFmea || isPdca) && <div className="menu-divider" />}
            {isFmea && (
              <button className="menu-entry" onClick={() => trigger("cascade_fmea")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><RefreshCw size={13} /></span><span>Cascade High-Risk Items &rarr; Control Plan</span></span>
              </button>
            )}
            {isPdca && (
              <button className="menu-entry" onClick={() => trigger("form_action", "next_pdca")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><RefreshCw size={13} /></span><span>Start Next PDCA Iteration Cycle</span></span>
              </button>
            )}
          </>
        )}

        {menu === "Simulation" && (
          <>
            <button className="menu-entry" onClick={() => trigger("mc_action", "run")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Run Monte Carlo Simulation</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("mc_action", "sensitivity")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><SlidersHorizontal size={13} /></span><span>Run Sensitivity Analysis</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("mc_action", "optimize")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Run Parameter Optimization</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("export", "pdf")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Simulation Report (PDF)...</span></span>
            </button>
          </>
        )}

        {menu === "Project" && (
          <>
            <button className="menu-entry" onClick={() => trigger("open_data_defs")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Database size={13} /></span><span>Data Definitions (Project Fields)...</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("new_project", "dmaic")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>Switch to DMAIC Roadmap</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "8d")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>Switch to 8D Roadmap</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "kaizen")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>Switch to Kaizen Event</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "cdov")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>Switch to CDOV (DFSS)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("new_project", "tools_only")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><FolderKanban size={13} /></span><span>Switch to Tools-Only Mode</span></span>
            </button>
          </>
        )}

        {menu === "Tools" && (
          <>
            <button className="menu-entry" onClick={() => trigger("open_gallery")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Plus size={13} /></span><span>Browse All 136 Templates &amp; Forms...</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("insert_mc")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Launch Monte Carlo Simulation</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("cascade_fmea")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><RefreshCw size={13} /></span><span>Cascade FMEA High Risks &rarr; Control Plan</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("clone_vsm")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Copy size={13} /></span><span>Clone Current VSM &rarr; Future State</span></span>
            </button>
          </>
        )}

        {menu === "View" && (
          <>
            <button className="menu-entry" onClick={() => trigger("toggle_explorer")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><PanelLeft size={13} /></span><span>Toggle Workspace Explorer</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("toggle_shapes_drawer")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Shapes size={13} /></span><span>Toggle Shapes Stencil Drawer</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("toggle_inspector")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><PanelRight size={13} /></span><span>Toggle Shape Data Inspector</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "toggle_minimap")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><LayoutGrid size={13} /></span><span>Toggle Canvas Navigator Minimap</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => trigger("canvas_action", "zoom_fit")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Maximize2 size={13} /></span><span>Fit Diagram to Canvas</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "zoom_100")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Maximize2 size={13} /></span><span>Reset Zoom 100%</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "zoom_in")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ZoomIn size={13} /></span><span>Zoom In (+15%)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "zoom_out")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ZoomOut size={13} /></span><span>Zoom Out (-15%)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("canvas_action", "toggle_grid")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Grid size={13} /></span><span>Toggle Dot Grid</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => { onClose(); onToggleTheme(); }}>
              <span className="menu-item-content">
                <span className="menu-icon-slot">{theme === "dark" ? <Sun size={13} /> : <Moon size={13} />}</span>
                <span>Switch to {theme === "dark" ? "Daylight Studio" : "Midnight Observatory"} Theme</span>
              </span>
            </button>
          </>
        )}

        {menu === "Help" && (
          <>
            <button className="menu-entry" onClick={() => { onClose(); onOpenCommandPalette(); }}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Search size={13} /></span><span>Workspace Command Palette (Ctrl+K)</span></span>
            </button>
            <button className="menu-entry" onClick={() => trigger("open_gallery")}>
              <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>Explore All 136 Templates</span></span>
            </button>
            <div className="menu-divider" />
            <button className="menu-entry" onClick={() => { onClose(); onOpenEngineCert(); }}>
              <span className="menu-item-content"><span className="menu-icon-slot"><ShieldCheck size={13} /></span><span>Engine Validation Certificate...</span></span>
            </button>
          </>
        )}
      </ViewportFlyout>

      {/* Nested Submenu Flyout for MS-Office Style Insert -> Shapes / Diagrams / Forms */}
      {menu === "Insert" && insertFlyout && (
        <ViewportFlyout
          align="flyout"
          anchorRect={insertFlyout.rect}
          minWidth={insertFlyout.key === "shapes" ? 360 : 260}
          zIndex={120}
          className="menu-dropdown ws-insert-flyout"
        >
          {insertFlyout.key === "shapes" && (
            <div className="ws-insert-shapes-panel">
              {INSERT_SHAPES_GROUPS.map((grp) => (
                <div key={grp.group} className="ws-insert-shape-grp">
                  <div className="ws-insert-grp-title">{grp.group}</div>
                  <div className="ws-insert-shape-grid">
                    {grp.items.map((it) => (
                      <button
                        key={it.kind}
                        type="button"
                        className="ws-insert-shape-btn"
                        onClick={() => trigger("insert_shape", it.kind)}
                      >
                        {it.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {insertFlyout.key === "diagrams" && (
            <>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "fishbone_4s")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>4S Fishbone Diagram</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "fishbone_8p")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>8P Fishbone Diagram</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "fishbone_simple")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Fishbone (Simple / Blank)</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "ctq_tree")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>CTQ Tree Diagram</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "idea_map")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Idea Map</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "affinity_diagram")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Affinity Diagram</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_diagram", "org_chart")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><Workflow size={13} /></span><span>Organization Chart</span></span>
              </button>
            </>
          )}

          {insertFlyout.key === "forms" && (
            <>
              <button className="menu-entry" onClick={() => trigger("insert_form", "project_charter")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>Project Charter</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "sipoc")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>SIPOC Matrix</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "ce_matrix")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>C&amp;E Matrix (X-Y)</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "dfmea_aiag_vda")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>AIAG-VDA DFMEA</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "pugh_matrix")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>Pugh Concept Matrix</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "qfd_phase1")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>QFD House of Quality</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "five_s_audit")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>5S Workplace Audit</span></span>
              </button>
              <button className="menu-entry" onClick={() => trigger("insert_form", "raci_matrix")}>
                <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>RACI Matrix</span></span>
              </button>
            </>
          )}
        </ViewportFlyout>
      )}
    </>
  );
};
