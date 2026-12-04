import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ChevronDown,
  Copy,
  Database,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  GitBranch,
  PanelLeft,
  Plus,
  Trash2,
  Workflow,
} from "lucide-react";
import { OutputItem, StudyLockMetadata, Worksheet } from "../types/minitab";
import { WorkspaceCanvas } from "./canvas/WorkspaceCanvas";
import { DataDefinitionsModal } from "./DataDefinitionsModal";
import { FormRenderer } from "./forms/FormRenderer";
import { MonteCarloWorkbench } from "./montecarlo/MonteCarloWorkbench";
import {
  createBlankWorkspaceProject,
  createDiagramStarter,
  createEmptyWorkspaceProject,
  createFormStarter,
  createMonteCarloStarter,
  uid,
} from "./templates/diagramStarters";
import {
  DiagramDoc,
  DiagramMeta,
  FormDoc,
  FormTemplateSchema,
  MonteCarloDoc,
  PhaseStatus,
  WorkspaceCatalogResponse,
  WorkspaceCustomTemplate,
  WorkspaceItem,
  WorkspaceProjectState,
} from "./types";
import { evaluateWorkspaceForm, fetchWorkspaceCatalog } from "./workspaceApi";
import { WorkspaceBackstageModal } from "./WorkspaceBackstageModal";
import { exportWorkspaceReport } from "./workspaceExport";
import "./workspace.css";

const CUSTOM_TPL_STORAGE_KEY = "sixsigma-workspace-custom-templates";

function loadStoredCustomTemplates(): WorkspaceCustomTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TPL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WorkspaceCustomTemplate[]) : [];
  } catch {
    return [];
  }
}

export interface WorkspaceMenuCommand {
  id: number;
  type:
    | "open_gallery"
    | "open_data_defs"
    | "save_template"
    | "new_project"
    | "insert_diagram"
    | "insert_form"
    | "insert_mc"
    | "insert_shape"
    | "export"
    | "toggle_explorer"
    | "toggle_inspector"
    | "toggle_shapes_drawer"
    | "cascade_fmea"
    | "clone_vsm"
    | "form_action"
    | "mc_action"
    | "canvas_action";
  payload?: string;
}

interface WorkspaceAppProps {
  project: WorkspaceProjectState;
  onChange: (next: WorkspaceProjectState) => void;
  worksheets: Worksheet[];
  statOutputs: OutputItem[];
  studyLock: StudyLockMetadata;
  theme: "light" | "dark";
  menuCommand?: WorkspaceMenuCommand | null;
  onCatalogLoaded?: (catalog: WorkspaceCatalogResponse) => void;
  onStatus: (msg: string) => void;
  onLaunchStatStudioTool?: (toolId: string) => void;
}

export const WorkspaceApp: React.FC<WorkspaceAppProps> = ({
  project,
  onChange,
  worksheets,
  statOutputs,
  studyLock,
  theme,
  menuCommand,
  onCatalogLoaded,
  onStatus,
  onLaunchStatStudioTool,
}) => {
  const [catalog, setCatalog] = useState<WorkspaceCatalogResponse | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showDataDefs, setShowDataDefs] = useState(false);
  const [showExplorer, setShowExplorer] = useState<boolean>(() => project.items.length > 0 || !project.toolsOnly);
  const [explorerWidth, setExplorerWidth] = useState<number>(216);
  const [showInspector, setShowInspector] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [canvasSignal, setCanvasSignal] = useState<{ id: number; type: string } | null>(null);
  const [formSignal, setFormSignal] = useState<{ id: number; type: string } | null>(null);
  const [mcSignal, setMcSignal] = useState<{ id: number; type: string } | null>(null);
  const [targetPhaseId, setTargetPhaseId] = useState<string | undefined>(project.phases[0]?.id);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const activeSvgRef = useRef<SVGSVGElement | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    if (!project.phases.some((p) => p.id === targetPhaseId)) {
      setTargetPhaseId(project.phases[0]?.id);
    }
  }, [project.phases, targetPhaseId]);

  useEffect(() => {
    setCanvasSignal(null);
    setFormSignal(null);
    setMcSignal(null);
  }, [project.activeItemId]);

  const startExplorerResize = (startClientX: number) => {
    const startW = explorerWidth;
    const onMove = (ev: MouseEvent) => {
      setExplorerWidth(Math.max(168, Math.min(400, startW + (ev.clientX - startClientX))));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const mergedCustomTemplates = useMemo(() => {
    const map = new Map<string, WorkspaceCustomTemplate>();
    for (const t of loadStoredCustomTemplates()) map.set(t.id, t);
    for (const t of project.customTemplates) map.set(t.id, t);
    return Array.from(map.values());
  }, [project.customTemplates]);

  useEffect(() => {
    void fetchWorkspaceCatalog()
      .then((res) => {
        setCatalog(res);
        onCatalogLoaded?.(res);
      })
      .catch((err) => onStatus(err instanceof Error ? err.message : "Failed to load Workspace catalog."));
  }, [onCatalogLoaded, onStatus]);

  const activeItem = useMemo(
    () => project.items.find((i) => i.id === project.activeItemId) || project.items[0] || null,
    [project.activeItemId, project.items]
  );

  const diagrams = useMemo(
    () => project.items.filter((i): i is DiagramDoc => i.kind === "diagram"),
    [project.items]
  );

  const forms = useMemo(
    () => project.items.filter((i): i is FormDoc => i.kind === "form"),
    [project.items]
  );

  const readOnly = Boolean(studyLock?.locked);

  const addDiagram = useCallback(
    (meta: DiagramMeta) => {
      if (readOnly) return;
      const diag = createDiagramStarter(meta.id, meta.name, targetPhaseId);
      onChange({
        ...project,
        items: [...project.items, diag],
        activeItemId: diag.id,
      });
      onStatus(`Added ${meta.name}.`);
    },
    [onChange, onStatus, project, readOnly, targetPhaseId]
  );

  const addForm = useCallback(
    (schema: FormTemplateSchema) => {
      if (readOnly) return;
      const form = createFormStarter(schema, targetPhaseId);
      onChange({
        ...project,
        items: [...project.items, form],
        activeItemId: form.id,
      });
      onStatus(`Added ${schema.name}.`);
    },
    [onChange, onStatus, project, readOnly, targetPhaseId]
  );

  const addMonteCarlo = useCallback(() => {
    if (readOnly) return;
    const mc = createMonteCarloStarter(targetPhaseId);
    onChange({
      ...project,
      items: [...project.items, mc],
      activeItemId: mc.id,
    });
    onStatus("Added Monte Carlo Simulation workbench.");
  }, [onChange, onStatus, project, readOnly, targetPhaseId]);

  const launchRecommendedToken = (token: string, phaseId: string) => {
    if (!catalog || readOnly) return;
    setTargetPhaseId(phaseId);
    if (token === "monte_carlo") {
      addMonteCarlo();
      return;
    }
    if (token.startsWith("diagram:")) {
      const id = token.slice("diagram:".length);
      const dm = catalog.diagrams.find((d) => d.id === id) || catalog.diagrams[0];
      if (dm) addDiagram(dm);
      return;
    }
    const fm = catalog.forms.find((f) => f.id === token);
    if (fm) addForm(fm);
  };

  const handleCloneFutureVsm = useCallback(
    (src: DiagramDoc) => {
      if (readOnly) return;
      const cloned: DiagramDoc = {
        ...JSON.parse(JSON.stringify(src)),
        id: uid("diag"),
        title: `${src.title} — Future State`,
        updatedAt: new Date().toISOString(),
      };
      onChange({
        ...project,
        items: [...project.items, cloned],
        activeItemId: cloned.id,
      });
      setShowExplorer(true);
      onStatus("Created Future State VSM copy for comparison.");
    },
    [onChange, onStatus, project, readOnly]
  );

  const handleSaveActiveAsTemplate = useCallback(() => {
    if (!activeItem || readOnly) return;
    const tplName = prompt("Template Name:", `${activeItem.title} Template`);
    if (!tplName?.trim()) return;
    if (activeItem.kind === "monte_carlo") {
      onStatus("Save As Template applies to Forms and Diagrams.");
      return;
    }
    const tpl: WorkspaceCustomTemplate = {
      id: uid("tpl"),
      name: tplName.trim(),
      category: "My Saved Templates",
      itemKind: activeItem.kind,
      snapshot: JSON.parse(JSON.stringify(activeItem)),
      savedAt: new Date().toISOString(),
    };
    const nextTpls = [...mergedCustomTemplates, tpl];
    try {
      localStorage.setItem(CUSTOM_TPL_STORAGE_KEY, JSON.stringify(nextTpls));
    } catch {
      // ignore storage quota
    }
    onChange({
      ...project,
      customTemplates: nextTpls,
    });
    onStatus(`Saved custom template "${tpl.name}".`);
  }, [activeItem, mergedCustomTemplates, onChange, onStatus, project, readOnly]);

  const duplicateWorkspaceItem = useCallback(
    (src: WorkspaceItem) => {
      if (readOnly) return;
      const cloned: WorkspaceItem = {
        ...JSON.parse(JSON.stringify(src)),
        id: uid(src.kind === "diagram" ? "diag" : src.kind === "monte_carlo" ? "mc" : "form"),
        title: `${src.title} (Copy)`,
        updatedAt: new Date().toISOString(),
      };
      onChange({
        ...project,
        items: [...project.items, cloned],
        activeItemId: cloned.id,
      });
      onStatus(`Duplicated "${src.title}".`);
    },
    [onChange, onStatus, project, readOnly]
  );

  const moveWorkspaceItem = useCallback(
    (itemId: string, dir: -1 | 1) => {
      if (readOnly) return;
      const idx = project.items.findIndex((i) => i.id === itemId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= project.items.length) return;
      const next = [...project.items];
      const [picked] = next.splice(idx, 1);
      next.splice(targetIdx, 0, picked);
      onChange({ ...project, items: next });
    },
    [onChange, project, readOnly]
  );

  const handleCascadeFmeaToControlPlan = useCallback(
    (cpFormId: string) => {
      if (readOnly) return;
      const fmeaForms = forms.filter((f) => f.templateId.includes("fmea"));
      const newCpRows: Record<string, unknown>[] = [];
      for (const fm of fmeaForms) {
        const rows = Array.isArray(fm.values?.rows) ? (fm.values.rows as Record<string, unknown>[]) : [];
        for (const r of rows) {
          const isHigh = String(r.ap || "") === "H" || String(r.ap || "") === "M" || Number(r.rpn || 0) >= 80;
          if (!isHigh) continue;
          newCpRows.push({
            part_proc_no: "OP-FMEA",
            process_name: String(r.process_item || r.process_step || r.step || r.component || ""),
            machine_tool: "",
            char_no: "FMEA-1",
            product_char: String(r.failure_mode || ""),
            process_char: String(r.failure_cause || r.cause || ""),
            special_class: String(r.special_class || "SC"),
            spec_tol: "",
            eval_tech: String(r.det_ctrl || r.controls || r.ctrl || ""),
            sample_size: "5",
            sample_freq: "Every Shift",
            control_method: "Xbar-R Chart",
            reaction_plan: String(r.action || "Quarantine & notify Quality"),
            owner: "Process Owner",
          });
        }
      }
      if (newCpRows.length === 0) {
        onStatus("No High/Medium AP or RPN >= 80 FMEA rows found to cascade.");
        return;
      }
      onChange({
        ...project,
        items: project.items.map((it) => {
          if (it.id !== cpFormId || it.kind !== "form") return it;
          const cur = Array.isArray(it.values?.rows) ? (it.values.rows as Record<string, unknown>[]) : [];
          return { ...it, values: { ...it.values, rows: [...cur, ...newCpRows] }, updatedAt: new Date().toISOString() };
        }),
      });
      onStatus(`Cascaded ${newCpRows.length} high-risk FMEA item(s) into Control Plan.`);
    },
    [forms, onChange, onStatus, project]
  );

  const handlePromoteToForm = (sourceTitle: string, targetTemplateId: string, rows: Record<string, unknown>[]) => {
    if (!catalog || readOnly) return;
    const schema = catalog.forms.find((f) => f.id === targetTemplateId);
    if (!schema) return;
    const created = createFormStarter(schema, activeItem?.phaseId);
    if (targetTemplateId === "five_whys") {
      created.values.problem = `Escalated from ${sourceTitle}`;
      created.values.chains = rows.map((r) => ({
        _sourceShapeId: r._sourceShapeId,
        branch: String(r.process_step || ""),
        why1: String(r.x_var || ""),
        why2: "",
        why3: "",
        why4: "",
        why5: "",
        countermeasure: "",
      }));
    } else if (targetTemplateId === "ce_matrix" && rows.length > 0) {
      created.values.rows = rows;
    } else if (targetTemplateId === "task_action_plan") {
      created.values.rows = rows;
    }
    const nextProject: WorkspaceProjectState = {
      ...project,
      items: [...project.items, created],
      activeItemId: created.id,
    };
    setCanvasSignal(null);
    onChange(nextProject);
    onStatus(`Created ${schema.name} from ${sourceTitle}.`);
    if (targetTemplateId === "ce_matrix" && rows.length > 0) {
      void evaluateWorkspaceForm("ce_matrix", created.values)
        .then((res) => {
          const latest = projectRef.current;
          onChange({
            ...latest,
            items: latest.items.map((x) =>
              x.id === created.id && x.kind === "form"
                ? { ...x, values: res.values, derived: res.derived, updatedAt: new Date().toISOString() }
                : x
            ),
          });
        })
        .catch(() => {});
    }
  };

  const handleExport = useCallback(
    async (fmt: "pdf" | "docx" | "xlsx" | "png" | "json") => {
      if (!catalog) return;
      setShowExportMenu(false);
      setExportingFmt(fmt);
      try {
        const res = await exportWorkspaceReport(fmt, project, catalog.forms, activeSvgRef.current);
        onStatus(res.saved ? `Exported Workspace ${fmt.toUpperCase()} report.` : "Export cancelled.");
      } catch (err) {
        onStatus(err instanceof Error ? err.message : "Export failed.");
      } finally {
        setExportingFmt(null);
      }
    },
    [catalog, onStatus, project]
  );

  useEffect(() => {
    if (!menuCommand) return;
    switch (menuCommand.type) {
      case "open_gallery":
        setShowNewModal(true);
        break;
      case "open_data_defs":
        setShowDataDefs(true);
        break;
      case "save_template":
        handleSaveActiveAsTemplate();
        break;
      case "toggle_explorer":
        setShowExplorer((s) => !s);
        break;
      case "toggle_inspector":
        setShowInspector((s) => !s);
        break;
      case "toggle_shapes_drawer":
        setCanvasSignal({ id: menuCommand.id, type: "toggle_shapes_drawer" });
        break;
      case "new_project": {
        const p = menuCommand.payload || "dmaic";
        if (p === "blank") {
          onChange(createBlankWorkspaceProject());
          setShowExplorer(false);
          onStatus("Opened blank Workspace screen.");
          break;
        }
        const toolsOnly = p === "tools_only";
        const rmMeta = catalog?.roadmaps.find((r) => r.id === p);
        onChange(createEmptyWorkspaceProject(p, toolsOnly, rmMeta));
        setShowExplorer(true);
        onStatus(toolsOnly ? "Started Tools-Only Workspace project." : `Started ${p.toUpperCase()} project.`);
        break;
      }
      case "insert_diagram": {
        const dm = catalog?.diagrams.find((d) => d.id === menuCommand.payload);
        if (dm) addDiagram(dm);
        break;
      }
      case "insert_form": {
        const fm = catalog?.forms.find((f) => f.id === menuCommand.payload);
        if (fm) addForm(fm);
        break;
      }
      case "insert_mc":
        addMonteCarlo();
        break;
      case "insert_shape": {
        const shapeKind = menuCommand.payload || "process";
        if (activeItem?.kind === "diagram") {
          setCanvasSignal({ id: menuCommand.id, type: `insert_shape:${shapeKind}` });
        } else {
          // From blank screen or form: launch a clean diagram canvas and insert the requested shape
          const dKind = shapeKind.startsWith("vsm_")
            ? "vsm_4_process"
            : shapeKind.startsWith("brain_")
              ? "fishbone_6m"
              : "process_map";
          const blankCanvas: DiagramDoc = {
            ...createDiagramStarter(dKind, dKind === "vsm_4_process" ? "Value Stream Map" : dKind === "fishbone_6m" ? "Fishbone RCA" : "Drawing Canvas", targetPhaseId),
            ...(dKind === "process_map" ? { shapes: [], connectors: [] } : {}),
          };
          onChange({
            ...project,
            items: [...project.items, blankCanvas],
            activeItemId: blankCanvas.id,
          });
          setTimeout(() => {
            setCanvasSignal({ id: menuCommand.id, type: `insert_shape:${shapeKind}` });
          }, 30);
        }
        break;
      }
      case "form_action":
        if (menuCommand.payload) {
          setFormSignal({ id: menuCommand.id, type: menuCommand.payload });
          if (menuCommand.payload === "next_pdca" && activeItem?.kind === "form" && !readOnly) {
            const nextNum = Number(activeItem.values?.cycle_no ?? 1) + 1;
            const nextCycle: FormDoc = {
              ...JSON.parse(JSON.stringify(activeItem)),
              id: uid("form"),
              title: `PDCA Cycle #${nextNum}`,
              values: { ...activeItem.values, cycle_no: nextNum, baseline_val: activeItem.values?.actual_val ?? 0, actual_val: 0 },
              updatedAt: new Date().toISOString(),
            };
            onChange({ ...project, items: [...project.items, nextCycle], activeItemId: nextCycle.id });
            onStatus(`Started PDCA Cycle #${nextNum}.`);
          }
        }
        break;
      case "mc_action":
        if (menuCommand.payload) {
          setMcSignal({ id: menuCommand.id, type: menuCommand.payload });
        }
        break;
      case "export":
        if (
          menuCommand.payload === "pdf" ||
          menuCommand.payload === "docx" ||
          menuCommand.payload === "xlsx" ||
          menuCommand.payload === "png" ||
          menuCommand.payload === "json"
        ) {
          void handleExport(menuCommand.payload);
        }
        break;
      case "cascade_fmea": {
        const cp = forms.find((f) => f.templateId === "control_plan");
        if (cp) {
          handleCascadeFmeaToControlPlan(cp.id);
        } else {
          onStatus("Insert a Control Plan first to cascade FMEA items.");
        }
        break;
      }
      case "clone_vsm": {
        const vsm = activeItem?.kind === "diagram" && activeItem.diagramKind.startsWith("vsm_")
          ? activeItem
          : diagrams.find((d) => d.diagramKind.startsWith("vsm_"));
        if (vsm) handleCloneFutureVsm(vsm);
        else onStatus("Open or insert a Value Stream Map first.");
        break;
      }
      case "canvas_action":
        if (menuCommand.payload) {
          setCanvasSignal({ id: menuCommand.id, type: menuCommand.payload });
        }
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuCommand?.id]);

  return (
    <div className="ws-root" onClick={() => setShowExportMenu(false)}>
      {/* Sleek Compact Studio Context Strip */}
      <div className="ws-top-strip no-print">
        <div className="ws-top-left">
          <button
            type="button"
            className={`ws-tb-btn ${showExplorer ? "active" : ""}`}
            onClick={() => setShowExplorer((s) => !s)}
            title={showExplorer ? "Hide Workspace Explorer" : "Show Workspace Explorer"}
          >
            <PanelLeft size={14} />
          </button>
          <input
            className="ws-proj-title-input"
            disabled={readOnly}
            value={project.projectName}
            onChange={(e) => onChange({ ...project, projectName: e.target.value })}
          />
          <span className="ws-roadmap-chip">
            {project.roadmapId === "blank" ? "BLANK" : project.toolsOnly ? "TOOLS-ONLY" : project.roadmapId.toUpperCase()}
          </span>
          <span className="ws-count-chip">{project.items.length} tools</span>
        </div>

        <div className="ws-top-actions">
          <button type="button" className="ws-btn-accent" disabled={readOnly} onClick={() => setShowNewModal(true)}>
            <Plus size={14} /> <span>New Tool / Template ({catalog ? catalog.diagrams.length + catalog.forms.length + 1 : "160"})</span>
          </button>
          <button type="button" className="ws-tb-btn" onClick={() => setShowDataDefs(true)}>
            <Database size={14} /> <span>Data Definitions</span>
          </button>
          <button type="button" className="ws-tb-btn" disabled={readOnly || !activeItem} onClick={handleSaveActiveAsTemplate}>
            <BookmarkPlus size={14} /> <span>Save Template</span>
          </button>
          <div className="ws-export-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="ws-tb-btn"
              disabled={exportingFmt !== null}
              onClick={() => setShowExportMenu((s) => !s)}
            >
              <FileDown size={14} />
              <span>{exportingFmt ? `Exporting ${exportingFmt.toUpperCase()}...` : "Export"}</span>
              <ChevronDown size={12} />
            </button>
            {showExportMenu && (
              <div className="ws-export-menu">
                <button type="button" onClick={() => void handleExport("pdf")}>Export PDF Report (.pdf)</button>
                <button type="button" onClick={() => void handleExport("docx")}>Export Word Report (.docx)</button>
                <button type="button" onClick={() => void handleExport("xlsx")}>Export Excel Workbook (.xlsx)</button>
                <button type="button" onClick={() => void handleExport("png")}>Export Diagram PNG (.png)</button>
                <button type="button" onClick={() => void handleExport("json")}>Export Report JSON (.json)</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Collapsible & Resizable Explorer + Active Workbench */}
      <div className="ws-main-split">
        {showExplorer && (
          <>
          <aside className="ws-explorer no-print" style={{ width: explorerWidth }}>
            <div className="ws-explorer-hdr">
              <span>Workspace Explorer</span>
              {!readOnly && (
                <button type="button" className="ws-mini-btn" onClick={() => setShowNewModal(true)} title="Insert New Tool">
                  <Plus size={12} /> Add
                </button>
              )}
            </div>

            <div className="ws-explorer-tree">
              {!project.toolsOnly &&
                project.phases.map((ph) => {
                  const phItems = project.items.filter((i) => i.phaseId === ph.id);
                  return (
                    <div key={ph.id} className="ws-phase-block">
                      <div className="ws-phase-hdr">
                        <span className="ws-phase-name"><FolderOpen size={13} /> {ph.name}</span>
                        <select
                          className="ws-phase-status"
                          disabled={readOnly}
                          value={ph.status}
                          onChange={(e) =>
                            onChange({
                              ...project,
                              phases: project.phases.map((p) => (p.id === ph.id ? { ...p, status: e.target.value as PhaseStatus } : p)),
                            })
                          }
                        >
                          <option value="Not Started">Not Started</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Complete">Complete</option>
                          <option value="Blocked">Blocked</option>
                        </select>
                      </div>
                      {phItems.map((it) => (
                        <div
                          key={it.id}
                          className={`ws-tree-item ${activeItem?.id === it.id ? "active" : ""}`}
                          onClick={() => onChange({ ...project, activeItemId: it.id })}
                        >
                          {it.kind === "diagram" ? <Workflow size={13} /> : it.kind === "monte_carlo" ? <GitBranch size={13} /> : <FileSpreadsheet size={13} />}
                          <span className="ws-tree-title">{it.title}</span>
                          {!readOnly && (
                            <span className="ws-tree-actions" onClick={(e) => e.stopPropagation()}>
                              <button type="button" className="ws-tree-del" title="Move Up" onClick={() => moveWorkspaceItem(it.id, -1)}>
                                <ArrowUp size={10} />
                              </button>
                              <button type="button" className="ws-tree-del" title="Move Down" onClick={() => moveWorkspaceItem(it.id, 1)}>
                                <ArrowDown size={10} />
                              </button>
                              <button type="button" className="ws-tree-del" title="Duplicate Tool" onClick={() => duplicateWorkspaceItem(it)}>
                                <Copy size={10} />
                              </button>
                              {project.items.length > 1 && (
                                <button
                                  type="button"
                                  className="ws-tree-del"
                                  title="Delete Tool"
                                  onClick={() => {
                                    const rem = project.items.filter((x) => x.id !== it.id);
                                    onChange({ ...project, items: rem, activeItemId: rem[0]?.id || null });
                                  }}
                                >
                                  <Trash2 size={10} />
                                </button>
                              )}
                            </span>
                          )}
                        </div>
                      ))}
                      {!readOnly && (
                        <div className="ws-rec-chips">
                          {ph.recommendedTools.map((tok) => (
                            <button key={tok} type="button" onClick={() => launchRecommendedToken(tok, ph.id)}>
                              + {tok.replace("diagram:", "").replace(/_/g, " ")}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

              {project.items
                .filter((it) => project.toolsOnly || !project.phases.some((p) => p.id === it.phaseId))
                .map((it) => (
                  <div
                    key={it.id}
                    className={`ws-tree-item ${activeItem?.id === it.id ? "active" : ""}`}
                    onClick={() => onChange({ ...project, activeItemId: it.id })}
                  >
                    {it.kind === "diagram" ? <Workflow size={13} /> : it.kind === "monte_carlo" ? <GitBranch size={13} /> : <FileSpreadsheet size={13} />}
                    <span className="ws-tree-title">{it.title}</span>
                    {!readOnly && (
                      <span className="ws-tree-actions" onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="ws-tree-del" title="Move Up" onClick={() => moveWorkspaceItem(it.id, -1)}>
                          <ArrowUp size={10} />
                        </button>
                        <button type="button" className="ws-tree-del" title="Move Down" onClick={() => moveWorkspaceItem(it.id, 1)}>
                          <ArrowDown size={10} />
                        </button>
                        <button type="button" className="ws-tree-del" title="Duplicate Tool" onClick={() => duplicateWorkspaceItem(it)}>
                          <Copy size={10} />
                        </button>
                        {project.items.length > 1 && (
                          <button
                            type="button"
                            className="ws-tree-del"
                            title="Delete Tool"
                            onClick={() => {
                              const rem = project.items.filter((x) => x.id !== it.id);
                              onChange({ ...project, items: rem, activeItemId: rem[0]?.id || null });
                            }}
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                ))}
            </div>
          </aside>
          <div
            className="ws-splitter-v no-print"
            title="Drag to resize Workspace Explorer"
            onMouseDown={(e) => startExplorerResize(e.clientX)}
          />
          </>
        )}

        {/* Active Center Work Area */}
        <main className="ws-stage">
          {project.items.length > 0 && (
            <div className="ws-breadcrumb-bar no-print" aria-label="Workspace Breadcrumb Navigation">
              <span className="ws-bc-scope">
                {project.toolsOnly ? "Tools-Only" : "Roadmap"}
              </span>
              {!project.toolsOnly && project.phases.length > 0 && (
                <>
                  <span className="ws-bc-sep">/</span>
                  <select
                    className="ws-bc-select"
                    aria-label="Active Phase"
                    value={activeItem?.phaseId || targetPhaseId || project.phases[0]?.id || ""}
                    onChange={(e) => {
                      const nextPhId = e.target.value;
                      setTargetPhaseId(nextPhId);
                      const firstInPhase = project.items.find((it) => it.phaseId === nextPhId);
                      if (firstInPhase) {
                        onChange({ ...project, activeItemId: firstInPhase.id });
                      }
                    }}
                  >
                    {project.phases.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.name}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <span className="ws-bc-sep">/</span>
              <select
                className="ws-bc-select ws-bc-tool"
                aria-label="Active Tool"
                value={activeItem?.id || ""}
                onChange={(e) => {
                  const chosen = project.items.find((it) => it.id === e.target.value);
                  if (chosen) {
                    if (chosen.phaseId) setTargetPhaseId(chosen.phaseId);
                    onChange({ ...project, activeItemId: chosen.id });
                  }
                }}
              >
                {project.items.map((it) => {
                  const phName = project.phases.find((p) => p.id === it.phaseId)?.name;
                  return (
                    <option key={it.id} value={it.id}>
                      {phName ? `${phName}: ${it.title}` : it.title}
                    </option>
                  );
                })}
              </select>
              {!readOnly && (
                <button
                  type="button"
                  className="ws-bc-add"
                  onClick={() => setShowNewModal(true)}
                  title="Insert Tool or Template into Active Project (Ctrl+K)"
                >
                  <Plus size={12} /> Add Tool
                </button>
              )}
            </div>
          )}
          {activeItem?.kind === "diagram" && (
            <WorkspaceCanvas
              doc={activeItem}
              readOnly={readOnly}
              theme={theme}
              showInspector={showInspector}
              onToggleInspector={() => setShowInspector((s) => !s)}
              onOpenInspector={() => setShowInspector(true)}
              onCloseInspector={() => setShowInspector(false)}
              actionSignal={canvasSignal}
              svgRef={activeSvgRef}
              onChange={(nextDiag) => {
                const shapeById = new Map(nextDiag.shapes.map((s) => [s.id, s]));
                onChange({
                  ...project,
                  items: project.items.map((x) => {
                    if (x.id === nextDiag.id) return nextDiag;
                    if (x.kind === "form" && (x.templateId === "ce_matrix" || x.templateId === "five_whys")) {
                      const listKey = x.templateId === "five_whys" ? "chains" : "rows";
                      const list = Array.isArray(x.values?.[listKey])
                        ? (x.values[listKey] as Record<string, unknown>[])
                        : null;
                      if (!list) return x;
                      let touched = false;
                      const synced = list.map((row) => {
                        const sid = typeof row._sourceShapeId === "string" ? row._sourceShapeId : "";
                        const src = sid ? shapeById.get(sid) : undefined;
                        if (!src) return row;
                        const nextStep = src.text;
                        const nextX = src.shapeData?.inputs.map((i) => i.name).join(", ") || src.text;
                        if (x.templateId === "ce_matrix" && (row.process_step !== nextStep || row.x_var !== nextX)) {
                          touched = true;
                          return { ...row, process_step: nextStep, x_var: nextX };
                        }
                        if (x.templateId === "five_whys" && (row.branch !== nextStep || row.why1 !== nextX)) {
                          touched = true;
                          return { ...row, branch: nextStep, why1: nextX };
                        }
                        return row;
                      });
                      if (touched) {
                        return { ...x, values: { ...x.values, [listKey]: synced }, updatedAt: new Date().toISOString() };
                      }
                    }
                    return x;
                  }),
                });
              }}
              onCloneFutureVsm={handleCloneFutureVsm}
              onPromoteToForm={handlePromoteToForm}
            />
          )}

          {activeItem?.kind === "form" && catalog && (
            <FormRenderer
              form={activeItem}
              schema={
                catalog.forms.find((f) => f.id === activeItem.templateId) ||
                catalog.forms[0]
              }
              readOnly={readOnly}
              dataDefinitions={project.dataDefinitions}
              diagrams={diagrams}
              otherForms={forms}
              statOutputs={statOutputs}
              trizParameters={catalog.triz_parameters}
              actionSignal={formSignal}
              onChange={(nextForm) =>
                onChange({
                  ...project,
                  items: project.items.map((x) => (x.id === nextForm.id ? nextForm : x)),
                })
              }
              onUpdateDataField={(fid, val) =>
                onChange({
                  ...project,
                  dataDefinitions: {
                    ...project.dataDefinitions,
                    singleValues: project.dataDefinitions.singleValues.map((dv) =>
                      dv.id === fid ? { ...dv, value: val } : dv
                    ),
                  },
                })
              }
              onSaveAsTemplate={handleSaveActiveAsTemplate}
              onStartNextPdcaCycle={(curForm) => {
                if (readOnly) return;
                const nextNum = Number(curForm.values?.cycle_no ?? 1) + 1;
                const nextCycle: FormDoc = {
                  ...JSON.parse(JSON.stringify(curForm)),
                  id: uid("form"),
                  title: `PDCA Cycle #${nextNum}`,
                  values: { ...curForm.values, cycle_no: nextNum, baseline_val: curForm.values?.actual_val ?? 0, actual_val: 0 },
                  updatedAt: new Date().toISOString(),
                };
                onChange({ ...project, items: [...project.items, nextCycle], activeItemId: nextCycle.id });
                onStatus(`Started PDCA Cycle #${nextNum}.`);
              }}
              onCascadeFmeaToControlPlan={handleCascadeFmeaToControlPlan}
              onLaunchStatStudio={onLaunchStatStudioTool}
              onOpenDiagram={(diagId) => onChange({ ...project, activeItemId: diagId })}
              onPromoteToActionPlan={(taskTitle) =>
                handlePromoteToForm(activeItem.title, "task_action_plan", [
                  { action: taskTitle, owner: "Owner", priority: "High", due_date: "", status: "Not Started", pct: 0 },
                ])
              }
            />
          )}

          {activeItem?.kind === "monte_carlo" && (
            <MonteCarloWorkbench
              doc={activeItem as MonteCarloDoc}
              readOnly={readOnly}
              worksheets={worksheets}
              statOutputs={statOutputs}
              actionSignal={mcSignal}
              onChange={(nextMc) =>
                onChange({
                  ...project,
                  items: project.items.map((x) => (x.id === nextMc.id ? nextMc : x)),
                })
              }
            />
          )}

          {!activeItem && (
            <div className="ws-empty-stage ws-blank-canvas">
              <div className="ws-blank-card">
                <div className="ws-blank-badge">MINITAB WORKSPACE STUDIO</div>
                <h2>Blank Workspace</h2>
                <p>Use the <strong>Insert</strong> menu above to insert Shapes, Diagrams, Forms, or Monte Carlo simulations — or pick a starter below.</p>
                <div className="ws-blank-quick-row">
                  <button
                    type="button"
                    className="ws-btn-accent"
                    disabled={readOnly}
                    onClick={() => {
                      const blankFlow: DiagramDoc = {
                        ...createDiagramStarter("process_map", "Drawing Canvas", targetPhaseId),
                        shapes: [],
                        connectors: [],
                      };
                      onChange({ ...project, items: [...project.items, blankFlow], activeItemId: blankFlow.id });
                    }}
                  >
                    <Plus size={14} /> Blank Canvas
                  </button>
                  <button
                    type="button"
                    className="ws-tb-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const d = createDiagramStarter("process_map", "Process Map", targetPhaseId);
                      onChange({ ...project, items: [...project.items, d], activeItemId: d.id });
                    }}
                  >
                    <Workflow size={14} /> Process Map
                  </button>
                  <button
                    type="button"
                    className="ws-tb-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const d = createDiagramStarter("fishbone_6m", "Fishbone (6M Ishikawa)", targetPhaseId);
                      onChange({ ...project, items: [...project.items, d], activeItemId: d.id });
                    }}
                  >
                    <GitBranch size={14} /> Fishbone (RCA)
                  </button>
                  <button
                    type="button"
                    className="ws-tb-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const d = createDiagramStarter("vsm_4_process", "Value Stream Map", targetPhaseId);
                      onChange({ ...project, items: [...project.items, d], activeItemId: d.id });
                    }}
                  >
                    <Workflow size={14} /> Value Stream Map
                  </button>
                  <button type="button" className="ws-tb-btn" onClick={() => setShowNewModal(true)}>
                    <Plus size={14} /> Browse All 136 Tools...
                  </button>
                </div>
                {catalog && catalog.roadmaps.length > 0 && (
                  <div className="ws-blank-roadmaps">
                    <span>Start a Structured Roadmap:</span>
                    {["dmaic", "pdca", "a3", "8d", "kaizen", "cdov", "ppap", "basic"].map((rid) => {
                      const meta = catalog.roadmaps.find((r) => r.id === rid);
                      return (
                        <button
                          key={rid}
                          type="button"
                          disabled={readOnly}
                          onClick={() => {
                            onChange({
                              ...createEmptyWorkspaceProject(rid, false, meta),
                              customTemplates: mergedCustomTemplates,
                            });
                            setShowExplorer(true);
                          }}
                        >
                          {rid.toUpperCase()}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Backstage New Tool / Project Gallery */}
      {showNewModal && catalog && (
        <WorkspaceBackstageModal
          roadmaps={catalog.roadmaps}
          diagrams={catalog.diagrams}
          forms={catalog.forms}
          customTemplates={mergedCustomTemplates}
          onClose={() => setShowNewModal(false)}
          onAddDiagram={addDiagram}
          onAddForm={addForm}
          onAddMonteCarlo={addMonteCarlo}
          onLaunchCustomTemplate={(tpl) => {
            const copy = { ...JSON.parse(JSON.stringify(tpl.snapshot)), id: uid("cp"), title: tpl.name };
            onChange({ ...project, items: [...project.items, copy], activeItemId: copy.id });
          }}
          onStartNewProject={(rmId, toolsOnly) => {
            const rmMeta = catalog?.roadmaps.find((r) => r.id === rmId);
            onChange({
              ...createEmptyWorkspaceProject(rmId, toolsOnly, rmMeta),
              customTemplates: mergedCustomTemplates,
            });
            setShowExplorer(true);
            setShowNewModal(false);
            onStatus(toolsOnly ? "Created new Tools-Only Workspace project." : `Started new ${rmId.toUpperCase()} project.`);
          }}
        />
      )}

      {/* Data Definitions Modal */}
      {showDataDefs && (
        <DataDefinitionsModal
          data={project.dataDefinitions}
          readOnly={readOnly}
          onChange={(nextDd) => onChange({ ...project, dataDefinitions: nextDd })}
          onClose={() => setShowDataDefs(false)}
        />
      )}
    </div>
  );
};

export default WorkspaceApp;
