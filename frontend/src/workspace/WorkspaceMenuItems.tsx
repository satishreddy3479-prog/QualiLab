import React from "react";
import {
  BookmarkPlus,
  Copy,
  Database,
  FileDown,
  FileSpreadsheet,
  FolderKanban,
  FolderOpen,
  GitBranch,
  Grid,
  ListTree,
  Lock,
  Maximize2,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Undo2,
  Unlock,
  Workflow,
} from "lucide-react";
import { FlyoutAnchorRect, ViewportFlyout } from "../components/ViewportFlyout";
import { StudyLockMetadata } from "../types/minitab";
import { WorkspaceMenuCommand } from "./WorkspaceApp";

export type WorkspaceMenuKey = "File" | "Edit" | "Insert" | "Project" | "Tools" | "View" | "Help";

export const WORKSPACE_MENU_KEYS: WorkspaceMenuKey[] = [
  "File",
  "Edit",
  "Insert",
  "Project",
  "Tools",
  "View",
  "Help",
];

interface WorkspaceMenuDropdownProps {
  menu: WorkspaceMenuKey;
  anchorRect: FlyoutAnchorRect;
  theme: "light" | "dark";
  studyLock: StudyLockMetadata;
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
  onClose,
  onSendCommand,
  onOpenProjectFile,
  onSaveProjectFile,
  onOpenStudyLock,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenEngineCert,
}) => {
  const trigger = (type: WorkspaceMenuCommand["type"], payload?: string) => {
    onClose();
    onSendCommand(type, payload);
  };

  return (
    <ViewportFlyout align="below" anchorRect={anchorRect} minWidth={265} zIndex={100} className="menu-dropdown">
      {menu === "File" && (
        <>
          <button className="menu-entry" onClick={() => trigger("open_gallery")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><Sparkles size={13} /></span><span>New Tool / Template Gallery...</span></span>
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
            <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Workspace Report (PDF)...</span></span>
          </button>
          <button className="menu-entry" onClick={() => trigger("export", "docx")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Workspace Report (Word .docx)...</span></span>
          </button>
          <button className="menu-entry" onClick={() => trigger("export", "xlsx")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><FileDown size={13} /></span><span>Export Workspace Workbook (Excel)...</span></span>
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
          <div className="menu-divider" />
          <button className="menu-entry" onClick={() => trigger("insert_diagram", "fishbone_6m")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Fishbone (6M Ishikawa)</span></span>
          </button>
          <button className="menu-entry" onClick={() => trigger("insert_diagram", "why_why_tree")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Why-Why Tree Diagram</span></span>
          </button>
          <button className="menu-entry" onClick={() => trigger("insert_form", "five_w1h")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><FileSpreadsheet size={13} /></span><span>5W1H Problem Solving Sheet</span></span>
          </button>
          <button className="menu-entry" onClick={() => trigger("insert_diagram", "mind_map")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><GitBranch size={13} /></span><span>Mind Map / Idea Map</span></span>
          </button>
          <div className="menu-divider" />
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
          <button className="menu-entry" onClick={() => trigger("toggle_inspector")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><PanelRight size={13} /></span><span>Toggle Shape Data Inspector</span></span>
          </button>
          <div className="menu-divider" />
          <button className="menu-entry" onClick={() => trigger("canvas_action", "zoom_fit")}>
            <span className="menu-item-content"><span className="menu-icon-slot"><Maximize2 size={13} /></span><span>Fit Diagram to Canvas</span></span>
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
  );
};
