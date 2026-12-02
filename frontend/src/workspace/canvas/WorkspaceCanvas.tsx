import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignStartVertical,
  ArrowRight,
  Copy,
  Download,
  GitBranch,
  Grid,
  ListTree,
  Lock,
  Maximize2,
  MessageSquare,
  MousePointer,
  PanelRight,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ShapeMiniIcon } from "./ShapePaletteIcons";
import {
  CanvasConnector,
  CanvasShape,
  CanvasShapeKind,
  ConnectorLineStyle,
  ConnectorRouting,
  DiagramDoc,
  PortAnchor,
  ShapePriority,
} from "../types";
import { uid } from "../templates/diagramStarters";
import { ShapeSvg } from "./ShapeSvg";
import { calculateVsmMetricsLocal, VsmSvgTimelineLayer } from "./VsmTimelineFooter";

interface PaletteItem {
  kind: CanvasShapeKind;
  label: string;
  w: number;
  h: number;
  group: "flow" | "vsm" | "brain";
}

const PALETTE_ITEMS: PaletteItem[] = [
  // Process Flow & Six Sigma (20)
  { kind: "terminator", label: "Start / End", w: 130, h: 50, group: "flow" },
  { kind: "process", label: "Process Step", w: 155, h: 66, group: "flow" },
  { kind: "decision", label: "Decision", w: 135, h: 82, group: "flow" },
  { kind: "subprocess", label: "Subprocess", w: 150, h: 66, group: "flow" },
  { kind: "document", label: "Document", w: 130, h: 66, group: "flow" },
  { kind: "multi_document", label: "Multi-Docs", w: 140, h: 70, group: "flow" },
  { kind: "data_io", label: "Data / I-O", w: 145, h: 60, group: "flow" },
  { kind: "manual_op", label: "Manual Op", w: 145, h: 60, group: "flow" },
  { kind: "manual_input", label: "Manual Input", w: 145, h: 60, group: "flow" },
  { kind: "delay", label: "Delay / Wait", w: 130, h: 56, group: "flow" },
  { kind: "database", label: "Database", w: 115, h: 72, group: "flow" },
  { kind: "stored_data", label: "Stored Data", w: 130, h: 58, group: "flow" },
  { kind: "internal_storage", label: "Int. Storage", w: 120, h: 66, group: "flow" },
  { kind: "preparation", label: "Prep / Setup", w: 140, h: 60, group: "flow" },
  { kind: "inspection", label: "Inspection", w: 110, h: 64, group: "flow" },
  { kind: "transport", label: "Transport", w: 130, h: 58, group: "flow" },
  { kind: "storage", label: "Storage Δ", w: 90, h: 64, group: "flow" },
  { kind: "off_page", label: "Off-Page Ref", w: 100, h: 68, group: "flow" },
  { kind: "connector_circle", label: "Connector", w: 56, h: 56, group: "flow" },
  { kind: "callout", label: "Annotation", w: 155, h: 68, group: "flow" },
  // Lean VSM
  { kind: "vsm_process", label: "VSM Process+Box", w: 152, h: 106, group: "vsm" },
  { kind: "vsm_workcell", label: "Workcell", w: 152, h: 106, group: "vsm" },
  { kind: "vsm_inventory", label: "Inventory Δ", w: 72, h: 64, group: "vsm" },
  { kind: "vsm_supermarket", label: "Supermarket", w: 68, h: 78, group: "vsm" },
  { kind: "vsm_fifo", label: "FIFO Lane", w: 105, h: 40, group: "vsm" },
  { kind: "vsm_kaizen_burst", label: "Kaizen Burst", w: 120, h: 54, group: "vsm" },
  { kind: "vsm_customer", label: "Customer", w: 140, h: 74, group: "vsm" },
  { kind: "vsm_supplier", label: "Supplier", w: 130, h: 74, group: "vsm" },
  { kind: "vsm_prod_control", label: "Prod Control", w: 185, h: 72, group: "vsm" },
  { kind: "vsm_go_see", label: "Go-See Gemba", w: 92, h: 48, group: "vsm" },
  { kind: "vsm_kanban_post", label: "Kanban Post", w: 84, h: 48, group: "vsm" },
  { kind: "vsm_prod_kanban", label: "Prod Kanban", w: 94, h: 48, group: "vsm" },
  { kind: "vsm_withdraw_kanban", label: "Withdr. Kanban", w: 104, h: 48, group: "vsm" },
  { kind: "vsm_signal_kanban", label: "Signal Kanban", w: 66, h: 58, group: "vsm" },
  { kind: "vsm_pull_ball", label: "Pull Ball", w: 60, h: 60, group: "vsm" },
  { kind: "vsm_truck", label: "Freight Truck", w: 105, h: 56, group: "vsm" },
  // Brainstorming & RCA
  { kind: "brain_root", label: "Root / Effect", w: 195, h: 70, group: "brain" },
  { kind: "brain_category", label: "Affinity / Cat", w: 165, h: 48, group: "brain" },
  { kind: "brain_cause", label: "Sub-Cause", w: 165, h: 38, group: "brain" },
  { kind: "brain_node", label: "Why / Idea Node", w: 180, h: 56, group: "brain" },
];

function portCoords(shape: CanvasShape, port: PortAnchor, other?: CanvasShape): { x: number; y: number } {
  const cx = shape.x + shape.width / 2;
  const cy = shape.y + shape.height / 2;
  let eff = port;
  if (eff === "AUTO" && other) {
    const ox = other.x + other.width / 2;
    const oy = other.y + other.height / 2;
    const dx = ox - cx;
    const dy = oy - cy;
    if (Math.abs(dx) >= Math.abs(dy)) eff = dx >= 0 ? "E" : "W";
    else eff = dy >= 0 ? "S" : "N";
  }
  switch (eff) {
    case "N":
      return { x: cx, y: shape.y };
    case "S":
      return { x: cx, y: shape.y + shape.height };
    case "W":
      return { x: shape.x, y: cy };
    case "E":
    default:
      return { x: shape.x + shape.width, y: cy };
  }
}

function buildConnectorPath(
  c: CanvasConnector,
  from: CanvasShape,
  to: CanvasShape
): { d: string; mx: number; my: number } {
  const p1 = portCoords(from, c.fromPort, to);
  const p2 = portCoords(to, c.toPort, from);
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;

  if (c.lineStyle === "lightning") {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 9;
    const ny = (dx / len) * 9;
    const q1x = p1.x + dx * 0.38 + nx;
    const q1y = p1.y + dy * 0.38 + ny;
    const q2x = p1.x + dx * 0.62 - nx;
    const q2y = p1.y + dy * 0.62 - ny;
    return { d: `M ${p1.x} ${p1.y} L ${q1x} ${q1y} L ${q2x} ${q2y} L ${p2.x} ${p2.y}`, mx, my };
  }
  if (c.routing === "straight") {
    return { d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`, mx, my };
  }
  if (c.routing === "curve") {
    const c1x = c.fromPort === "N" || c.fromPort === "S" ? p1.x : mx;
    const c1y = c.fromPort === "N" || c.fromPort === "S" ? my : p1.y;
    const c2x = c.toPort === "N" || c.toPort === "S" ? p2.x : mx;
    const c2y = c.toPort === "N" || c.toPort === "S" ? my : p2.y;
    return { d: `M ${p1.x} ${p1.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`, mx, my };
  }
  // Orthogonal elbow
  const horizStart = c.fromPort === "E" || c.fromPort === "W" || c.fromPort === "AUTO";
  if (horizStart) {
    return { d: `M ${p1.x} ${p1.y} H ${mx} V ${p2.y} H ${p2.x}`, mx, my };
  }
  return { d: `M ${p1.x} ${p1.y} V ${my} H ${p2.x} V ${p2.y}`, mx, my };
}

interface WorkspaceCanvasProps {
  doc: DiagramDoc;
  readOnly: boolean;
  theme?: "light" | "dark";
  showInspector?: boolean;
  onToggleInspector?: () => void;
  actionSignal?: { id: number; type: string } | null;
  onChange: (next: DiagramDoc) => void;
  onPromoteToForm?: (sourceTitle: string, targetTemplateId: string, rows: Record<string, unknown>[]) => void;
  onCloneFutureVsm?: (doc: DiagramDoc) => void;
  svgRef?: React.RefObject<SVGSVGElement>;
}

export const WorkspaceCanvas: React.FC<WorkspaceCanvasProps> = ({
  doc,
  readOnly,
  theme = "light",
  showInspector: showInspectorProp,
  onToggleInspector,
  actionSignal,
  onChange,
  onPromoteToForm,
  onCloneFutureVsm,
  svgRef,
}) => {
  const isDark = theme === "dark";
  const [localInspector, setLocalInspector] = useState<boolean>(false);
  const showInspector = showInspectorProp ?? localInspector;
  const toggleInspector = onToggleInspector || (() => setLocalInspector((v) => !v));
  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const effectiveSvgRef = svgRef || localSvgRef;

  const isVsm = doc.diagramKind.startsWith("vsm_");
  const isCrossFunc = doc.diagramKind === "cross_functional_map";
  const isBrain = [
    "fishbone_6m",
    "fishbone_4s",
    "fishbone_8p",
    "fishbone_simple",
    "why_why_tree",
    "ctq_tree",
    "idea_map",
    "mind_map",
    "affinity_diagram",
    "org_chart",
  ].includes(doc.diagramKind);

  const [paletteGroup, setPaletteGroup] = useState<"all" | "flow" | "vsm" | "brain">(
    isVsm ? "vsm" : isBrain ? "brain" : "flow"
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<"select" | "connect">("select");
  const [connectStart, setConnectStart] = useState<{ shapeId: string; port: PortAnchor } | null>(null);
  const [connectLineStyle, setConnectLineStyle] = useState<ConnectorLineStyle>(isVsm ? "push_striped" : "solid");
  const [connectRouting, setConnectRouting] = useState<ConnectorRouting>(isBrain ? "straight" : "elbow");

  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [showBrainSync, setShowBrainSync] = useState<boolean>(false);
  const [newCommentDraft, setNewCommentDraft] = useState<string>("");

  // 50-step Undo / Redo
  const [undoStack, setUndoStack] = useState<DiagramDoc[]>([]);
  const [redoStack, setRedoStack] = useState<DiagramDoc[]>([]);

  const commitChange = useCallback(
    (updater: (cur: DiagramDoc) => DiagramDoc) => {
      if (readOnly) return;
      setUndoStack((prev) => [...prev.slice(-49), doc]);
      setRedoStack([]);
      const next = updater(doc);
      onChange({ ...next, updatedAt: new Date().toISOString() });
    },
    [doc, onChange, readOnly]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || readOnly) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, doc]);
    onChange(prev);
  }, [doc, onChange, readOnly, undoStack]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0 || readOnly) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, doc]);
    onChange(next);
  }, [doc, onChange, readOnly, redoStack]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.type === "undo") handleUndo();
    else if (actionSignal.type === "redo") handleRedo();
    else if (actionSignal.type === "zoom_fit" || actionSignal.type === "zoom_100") {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else if (actionSignal.type === "toggle_grid") {
      onChange({ ...doc, showGrid: !doc.showGrid });
    } else if (actionSignal.type === "toggle_snap") {
      onChange({ ...doc, snapToGrid: !doc.snapToGrid });
    } else if (actionSignal.type === "toggle_brain_sync") {
      setShowBrainSync((s) => !s);
    }
  }, [actionSignal?.id]);

  // Dragging & Resizing State
  const dragStateRef = useRef<{
    kind: "shape" | "pan" | "resize";
    startX: number;
    startY: number;
    origPositions: Record<string, { x: number; y: number; w: number; h: number }>;
    origPan: { x: number; y: number };
    resizeHandle?: string;
    resizeShapeId?: string;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});

  useEffect(() => {
    setPaletteGroup(isVsm ? "vsm" : isBrain ? "brain" : "flow");
    setSelectedIds([]);
    setSelectedConnectorId(null);
  }, [doc.id, isVsm, isBrain]);

  const primarySelectedShape = useMemo(
    () => (selectedIds.length === 1 ? doc.shapes.find((s) => s.id === selectedIds[0]) || null : null),
    [doc.shapes, selectedIds]
  );

  const selectedConnector = useMemo(
    () => (selectedConnectorId ? doc.connectors.find((c) => c.id === selectedConnectorId) || null : null),
    [doc.connectors, selectedConnectorId]
  );

  // Live metrics
  const vsmMetrics = useMemo(
    () => (isVsm ? calculateVsmMetricsLocal(doc.shapes, doc.vsmMeta) : null),
    [isVsm, doc.shapes, doc.vsmMeta]
  );

  const processMetrics = useMemo(() => {
    let rty = 1;
    let hasYield = false;
    let totalCt = 0;
    let totalVa = 0;
    let bottleneckId = "";
    let maxCt = 0;
    for (const s of doc.shapes) {
      const y = s.shapeData?.process?.yieldPct;
      if (y !== undefined && y >= 0 && y <= 100) {
        rty *= y / 100;
        hasYield = true;
      }
      const ct = Number(s.shapeData?.lean?.cycleTime ?? 0);
      const va = Number(s.shapeData?.lean?.vaTime ?? 0);
      totalCt += ct;
      totalVa += va;
      if (ct > maxCt) {
        maxCt = ct;
        bottleneckId = s.id;
      }
    }
    return {
      rtyPct: hasYield ? (rty * 100).toFixed(2) : "-",
      totalCt: totalCt.toFixed(1),
      vaRatio: totalCt > 0 ? ((100 * totalVa) / totalCt).toFixed(1) : "0.0",
      bottleneckId,
    };
  }, [doc.shapes]);

  const swimlaneTotalWidth = useMemo(() => {
    if (!doc.phases || doc.phases.length === 0) return 1240;
    return 150 + doc.phases.reduce((acc, p) => acc + p.width, 0);
  }, [doc.phases]);

  const fitViewBox = useMemo(() => {
    if (doc.shapes.length === 0) return { minX: 0, minY: 0, width: 1200, height: 620 };
    const minX = Math.min(...doc.shapes.map((s) => s.x), isCrossFunc ? 0 : 40) - 40;
    const minY = Math.min(...doc.shapes.map((s) => s.y), 12) - 32;
    const maxX = Math.max(...doc.shapes.map((s) => s.x + s.width), isCrossFunc ? swimlaneTotalWidth + 24 : 980) + (isVsm ? 250 : 60);
    const maxY = Math.max(...doc.shapes.map((s) => s.y + s.height), isVsm ? 510 : 420) + 45;
    return {
      minX: Math.round(minX),
      minY: Math.round(minY),
      width: Math.max(820, Math.round(maxX - minX)),
      height: Math.max(460, Math.round(maxY - minY)),
    };
  }, [doc.shapes, isCrossFunc, isVsm, swimlaneTotalWidth]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const el = effectiveSvgRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const st = dragStateRef.current;
    if (!st) return;

    if (st.kind === "pan") {
      setPan({
        x: st.origPan.x + (e.clientX - st.startX),
        y: st.origPan.y + (e.clientY - st.startY),
      });
      return;
    }

    const dx = (e.clientX - st.startX) / zoom;
    const dy = (e.clientY - st.startY) / zoom;

    if (st.kind === "resize" && st.resizeShapeId) {
      const orig = st.origPositions[st.resizeShapeId];
      if (!orig) return;
      const g = doc.snapToGrid ? doc.gridSize : 1;
      const nw = Math.max(48, Math.round((orig.w + (st.resizeHandle?.includes("e") ? dx : -dx)) / g) * g);
      const nh = Math.max(32, Math.round((orig.h + (st.resizeHandle?.includes("s") ? dy : -dy)) / g) * g);
      const nx = st.resizeHandle?.includes("w") ? orig.x + (orig.w - nw) : orig.x;
      const ny = st.resizeHandle?.includes("n") ? orig.y + (orig.h - nh) : orig.y;
      onChange({
        ...doc,
        shapes: doc.shapes.map((s) => (s.id === st.resizeShapeId ? { ...s, x: nx, y: ny, width: nw, height: nh } : s)),
      });
      return;
    }

    if (st.kind === "shape") {
      const g = doc.snapToGrid ? doc.gridSize : 1;
      let guideX: number | undefined;
      let guideY: number | undefined;

      const updatedShapes = doc.shapes.map((s) => {
        const orig = st.origPositions[s.id];
        if (!orig || s.locked) return s;
        let nx = Math.max(8, Math.round((orig.x + dx) / g) * g);
        let ny = Math.max(8, Math.round((orig.y + dy) / g) * g);

        // Magnetic center alignment against nearest sibling shape
        const cx = nx + orig.w / 2;
        const cy = ny + orig.h / 2;
        for (const other of doc.shapes) {
          if (st.origPositions[other.id]) continue;
          const ocx = other.x + other.width / 2;
          const ocy = other.y + other.height / 2;
          if (Math.abs(cx - ocx) <= 7) {
            nx = ocx - orig.w / 2;
            guideX = ocx;
          }
          if (Math.abs(cy - ocy) <= 7) {
            ny = ocy - orig.h / 2;
            guideY = ocy;
          }
        }

        // Cross-functional swimlane & phase auto-reparenting
        let laneId = s.laneId;
        let phaseId = s.phaseId;
        if (isCrossFunc && doc.swimlanes) {
          let ly = 44;
          for (const ln of doc.swimlanes) {
            if (cy >= ly && cy <= ly + ln.height) {
              laneId = ln.id;
              break;
            }
            ly += ln.height;
          }
        }
        if (isCrossFunc && doc.phases) {
          let px = 150;
          for (const ph of doc.phases) {
            if (cx >= px && cx <= px + ph.width) {
              phaseId = ph.id;
              break;
            }
            px += ph.width;
          }
        }

        return { ...s, x: nx, y: ny, laneId, phaseId };
      });
      setSnapGuides({ x: guideX, y: guideY });
      onChange({ ...doc, shapes: updatedShapes });
    }
  };

  const handleCanvasMouseUp = () => {
    dragStateRef.current = null;
    setSnapGuides({});
  };

  const addShapeToCanvas = (item: PaletteItem, x = 220, y = 180) => {
    if (readOnly) return;
    const offset = (doc.shapes.length % 6) * 18;
    const newShape: CanvasShape = {
      id: uid("shp"),
      shapeType: item.kind,
      x: x + offset,
      y: y + offset,
      width: item.w,
      height: item.h,
      text: item.label,
      shapeData:
        item.group === "flow" || item.kind === "vsm_process" || item.kind === "vsm_workcell"
          ? { inputs: [], outputs: [], process: { yieldPct: 99 }, lean: { cycleTime: 30, vaTime: 25, fte: 1, uptimePct: 98 } }
          : undefined,
      visibleDataBadges: item.kind === "process" ? ["ct", "yield"] : undefined,
    };
    commitChange((cur) => ({ ...cur, shapes: [...cur.shapes, newShape] }));
    setSelectedIds([newShape.id]);
    setSelectedConnectorId(null);
  };

  const deleteSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedConnectorId) {
      commitChange((cur) => ({
        ...cur,
        connectors: cur.connectors.filter((c) => c.id !== selectedConnectorId),
      }));
      setSelectedConnectorId(null);
      return;
    }
    if (selectedIds.length > 0) {
      const selSet = new Set(selectedIds);
      commitChange((cur) => ({
        ...cur,
        shapes: cur.shapes.filter((s) => !selSet.has(s.id) || s.locked),
        connectors: cur.connectors.filter((c) => !selSet.has(c.fromShapeId) && !selSet.has(c.toShapeId)),
      }));
      setSelectedIds([]);
    }
  }, [commitChange, readOnly, selectedConnectorId, selectedIds]);

  const alignSelected = (mode: "left" | "centerX" | "right" | "top" | "centerY" | "bottom") => {
    if (selectedIds.length < 2 || readOnly) return;
    const sel = doc.shapes.filter((s) => selectedIds.includes(s.id));
    const minX = Math.min(...sel.map((s) => s.x));
    const maxR = Math.max(...sel.map((s) => s.x + s.width));
    const minY = Math.min(...sel.map((s) => s.y));
    const maxB = Math.max(...sel.map((s) => s.y + s.height));
    const avgCx = sel.reduce((a, s) => a + s.x + s.width / 2, 0) / sel.length;
    const avgCy = sel.reduce((a, s) => a + s.y + s.height / 2, 0) / sel.length;

    commitChange((cur) => ({
      ...cur,
      shapes: cur.shapes.map((s) => {
        if (!selectedIds.includes(s.id) || s.locked) return s;
        if (mode === "left") return { ...s, x: minX };
        if (mode === "right") return { ...s, x: maxR - s.width };
        if (mode === "centerX") return { ...s, x: Math.round(avgCx - s.width / 2) };
        if (mode === "top") return { ...s, y: minY };
        if (mode === "bottom") return { ...s, y: maxB - s.height };
        return { ...s, y: Math.round(avgCy - s.height / 2) };
      }),
    }));
  };

  const distributeSelected = (axis: "h" | "v") => {
    if (selectedIds.length < 3 || readOnly) return;
    const sel = [...doc.shapes.filter((s) => selectedIds.includes(s.id))].sort((a, b) =>
      axis === "h" ? a.x - b.x : a.y - b.y
    );
    const first = sel[0];
    const last = sel[sel.length - 1];
    const span = axis === "h" ? last.x - first.x : last.y - first.y;
    const step = span / (sel.length - 1);
    const posMap = new Map<string, number>();
    sel.forEach((s, i) => posMap.set(s.id, Math.round((axis === "h" ? first.x : first.y) + i * step)));
    commitChange((cur) => ({
      ...cur,
      shapes: cur.shapes.map((s) =>
        posMap.has(s.id)
          ? axis === "h"
            ? { ...s, x: posMap.get(s.id)! }
            : { ...s, y: posMap.get(s.id)! }
          : s
      ),
    }));
  };

  const handlePortClick = (shapeId: string, port: PortAnchor) => {
    if (readOnly) return;
    if (!connectStart) {
      setConnectStart({ shapeId, port });
      setToolMode("connect");
      return;
    }
    if (connectStart.shapeId === shapeId) {
      setConnectStart(null);
      return;
    }
    const newConn: CanvasConnector = {
      id: uid("conn"),
      fromShapeId: connectStart.shapeId,
      toShapeId: shapeId,
      fromPort: connectStart.port,
      toPort: port,
      routing: connectRouting,
      lineStyle: connectLineStyle,
      arrowEnd: "arrow",
    };
    commitChange((cur) => ({ ...cur, connectors: [...cur.connectors, newConn] }));
    setConnectStart(null);
    setToolMode("select");
    setSelectedConnectorId(newConn.id);
  };

  const handleExportSvgFile = () => {
    const svg = effectiveSvgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
    styleEl.textContent = `:root { --mt-text: #0F172A; --mt-muted: #475569; --mt-surface: #FFFFFF; --mt-surface-alt: #F8FAFC; --mt-border-strong: #CBD5E1; --mt-accent: #4F46E5; --mt-font: "Segoe UI", system-ui, sans-serif; --mt-mono: monospace; }`;
    clone.insertBefore(styleEl, clone.firstChild);
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${doc.title.replace(/[^a-z0-9_-]+/gi, "_")}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const updateSelectedShape = (patch: Partial<CanvasShape>) => {
    if (!primarySelectedShape || readOnly) return;
    commitChange((cur) => ({
      ...cur,
      shapes: cur.shapes.map((s) => (s.id === primarySelectedShape.id ? { ...s, ...patch } : s)),
    }));
  };

  const visiblePalette = useMemo(
    () => (paletteGroup === "all" ? PALETTE_ITEMS : PALETTE_ITEMS.filter((i) => i.group === paletteGroup)),
    [paletteGroup]
  );

  // Fishbone central horizontal spine when fishbone diagram is active
  const isFishbone = doc.diagramKind.startsWith("fishbone_");

  return (
    <div className="ws-canvas-shell" tabIndex={0} onKeyDown={(e) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        if (document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
          deleteSelection();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    }}>
      {/* Top Vector Studio Ribbon */}
      <div className="ws-canvas-toolbar">
        <div className="ws-tb-group">
          <button
            type="button"
            className={`ws-tb-btn ${toolMode === "select" ? "active" : ""}`}
            onClick={() => { setToolMode("select"); setConnectStart(null); }}
            title="Select & Move"
          >
            <MousePointer size={14} /> <span>Select</span>
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${toolMode === "connect" ? "active" : ""}`}
            onClick={() => setToolMode((m) => (m === "connect" ? "select" : "connect"))}
            title="Connect Shapes (click source port then target port)"
          >
            <ArrowRight size={14} /> <span>{connectStart ? "Click Target Port..." : "Connect"}</span>
          </button>
          <select
            className="ws-tb-select"
            value={connectRouting}
            onChange={(e) => setConnectRouting(e.target.value as ConnectorRouting)}
            title="Connector Routing Style"
          >
            <option value="elbow">Elbow</option>
            <option value="straight">Straight</option>
            <option value="curve">Curved</option>
          </select>
          <select
            className="ws-tb-select"
            value={connectLineStyle}
            onChange={(e) => setConnectLineStyle(e.target.value as ConnectorLineStyle)}
            title="Connector Line Style"
          >
            <option value="solid">Solid Flow</option>
            <option value="dashed">Dashed / Pull</option>
            <option value="push_striped">VSM Push Striped</option>
            <option value="lightning">VSM Electronic Info</option>
          </select>
        </div>

        <div className="ws-tb-group">
          <button type="button" className="ws-tb-btn" disabled={undoStack.length === 0 || readOnly} onClick={handleUndo} title="Undo (Ctrl+Z)"><Undo2 size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={redoStack.length === 0 || readOnly} onClick={handleRedo} title="Redo (Ctrl+Y)"><Redo2 size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 2} onClick={() => alignSelected("left")} title="Align Left"><AlignLeft size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 2} onClick={() => alignSelected("centerX")} title="Align Center X"><AlignCenterHorizontal size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 2} onClick={() => alignSelected("right")} title="Align Right"><AlignRight size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 2} onClick={() => alignSelected("top")} title="Align Top"><AlignStartVertical size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 2} onClick={() => alignSelected("centerY")} title="Align Middle Y"><AlignCenterVertical size={14} /></button>
          <button type="button" className="ws-tb-btn" disabled={selectedIds.length < 3} onClick={() => distributeSelected("h")} title="Distribute Horizontally"><AlignHorizontalJustifyCenter size={14} /></button>
          <button type="button" className="ws-tb-btn danger" disabled={readOnly || (!selectedIds.length && !selectedConnectorId)} onClick={deleteSelection} title="Delete Selected"><Trash2 size={14} /></button>
        </div>

        <div className="ws-tb-group">
          <button
            type="button"
            className={`ws-tb-btn ${doc.showGrid ? "active" : ""}`}
            onClick={() => onChange({ ...doc, showGrid: !doc.showGrid })}
            title="Toggle Grid"
          >
            <Grid size={14} />
          </button>
          <button type="button" className="ws-tb-btn" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))} title="Zoom Out"><ZoomOut size={14} /></button>
          <span className="ws-zoom-pill">{Math.round(zoom * 100)}%</span>
          <button type="button" className="ws-tb-btn" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))} title="Zoom In"><ZoomIn size={14} /></button>
          <button type="button" className="ws-tb-btn" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} title="Reset 100%"><Maximize2 size={14} /></button>
        </div>

        <div className="ws-tb-group">
          {isCrossFunc && !readOnly && (
            <>
              <button
                type="button"
                className="ws-tb-btn"
                onClick={() =>
                  commitChange((cur) => ({
                    ...cur,
                    swimlanes: [...(cur.swimlanes || []), { id: uid("lane"), label: `Lane ${(cur.swimlanes?.length || 0) + 1}`, height: 125 }],
                  }))
                }
              >
                <Plus size={13} /> Lane
              </button>
              <button
                type="button"
                className="ws-tb-btn"
                onClick={() =>
                  commitChange((cur) => ({
                    ...cur,
                    phases: [...(cur.phases || []), { id: uid("ph"), label: `Phase ${(cur.phases?.length || 0) + 1}`, width: 320 }],
                  }))
                }
              >
                <Plus size={13} /> Phase
              </button>
            </>
          )}
          {isVsm && onCloneFutureVsm && (
            <button type="button" className="ws-tb-btn accent" onClick={() => onCloneFutureVsm(doc)}>
              <Copy size={13} /> Create Future State
            </button>
          )}
          {isBrain && (
            <button
              type="button"
              className={`ws-tb-btn ${showBrainSync ? "active" : ""}`}
              onClick={() => setShowBrainSync((s) => !s)}
            >
              <ListTree size={14} /> <span>Brainstorm List</span>
            </button>
          )}
          {onPromoteToForm && (
            <button
              type="button"
              className="ws-tb-btn"
              onClick={() => {
                const rows = doc.shapes
                  .filter((s) => (s.shapeData?.inputs?.length || 0) > 0 || s.isConfirmedRootCause || s.shapeType === "brain_cause")
                  .map((s) => ({
                    process_step: s.text,
                    x_var: s.shapeData?.inputs.map((i) => i.name).join(", ") || s.text,
                    c1: 9,
                    c2: 9,
                    c3: 3,
                    c4: 3,
                  }));
                onPromoteToForm(doc.title, isBrain ? "five_whys" : "ce_matrix", rows);
              }}
              title={isBrain ? "Promote Causes -> Five Whys" : "Send X's & Y's -> C&E Matrix"}
            >
              <GitBranch size={13} /> <span>{isBrain ? "Promote -> 5 Whys" : "Send X/Y -> C&E"}</span>
            </button>
          )}
          <button type="button" className="ws-tb-btn" onClick={handleExportSvgFile} title="Download Crisp SVG">
            <Download size={14} /> SVG
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${showInspector ? "active" : ""}`}
            onClick={toggleInspector}
            title={showInspector ? "Hide Shape Data Inspector" : "Show Shape Data Inspector"}
          >
            <PanelRight size={14} /> <span>Inspector</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="ws-canvas-body">
        {/* Left Symbol Palette (Modern 2-Column SVG Grid) */}
        <aside className="ws-palette">
          <div className="ws-palette-tabs">
            {(
              [
                ["flow", "Flow"],
                ["vsm", "VSM"],
                ["brain", "RCA"],
                ["all", "All"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={paletteGroup === k ? "active" : ""}
                onClick={() => setPaletteGroup(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="ws-palette-list">
            {visiblePalette.map((item) => (
              <button
                key={item.kind}
                type="button"
                className="ws-palette-chip"
                disabled={readOnly}
                draggable={!readOnly}
                onDragStart={(e) => e.dataTransfer.setData("application/x-ws-shape", JSON.stringify(item))}
                onClick={() => addShapeToCanvas(item)}
                title={`Click or drag to add ${item.label}`}
              >
                <span className="ws-palette-glyph"><ShapeMiniIcon kind={item.kind} /></span>
                <span className="ws-palette-lbl">{item.label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Center Interactive SVG Artboard */}
        <div
          className="ws-svg-viewport"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const raw = e.dataTransfer.getData("application/x-ws-shape");
            if (!raw) return;
            try {
              const item = JSON.parse(raw) as PaletteItem;
              const pt = toCanvasCoords(e.clientX, e.clientY);
              addShapeToCanvas(item, Math.round(pt.x - item.w / 2), Math.round(pt.y - item.h / 2));
            } catch {
              // ignore invalid drop
            }
          }}
        >
          <svg
            ref={effectiveSvgRef}
            className="ws-svg-board"
            width="100%"
            height="100%"
            viewBox={`${fitViewBox.minX} ${fitViewBox.minY} ${fitViewBox.width} ${fitViewBox.height}`}
            preserveAspectRatio="xMidYMid meet"
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseDown={(e) => {
              if (e.target === effectiveSvgRef.current || (e.target as SVGElement).classList?.contains("ws-bg-rect")) {
                setSelectedIds([]);
                setSelectedConnectorId(null);
                setConnectStart(null);
                if (e.button === 1 || e.shiftKey) {
                  dragStateRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origPositions: {}, origPan: { ...pan } };
                }
              }
            }}
          >
            <defs>
              <pattern id="ws-grid-pat" width={doc.gridSize} height={doc.gridSize} patternUnits="userSpaceOnUse">
                <circle cx={2} cy={2} r={1.15} fill={isDark ? "rgba(148,163,184,0.22)" : "rgba(100,116,139,0.28)"} />
              </pattern>
              <filter id="ws-node-shadow" x="-10%" y="-10%" width="120%" height="125%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor={isDark ? "#000000" : "#0F172A"} floodOpacity={isDark ? "0.45" : "0.08"} />
              </filter>
              <marker id="ws-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="context-stroke" />
              </marker>
            </defs>

            <rect
              className="ws-bg-rect"
              x={-2000}
              y={-2000}
              width={8000}
              height={6000}
              fill={doc.showGrid ? "url(#ws-grid-pat)" : "transparent"}
            />

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Cross-Functional Swimlanes + Phases Backdrop */}
              {isCrossFunc && doc.swimlanes && (
                <g className="ws-swimlanes-layer">
                  {/* Vertical Phase Column Headers */}
                  {(() => {
                    let px = 150;
                    const totalH = doc.swimlanes.reduce((a, l) => a + l.height, 0);
                    return (doc.phases || []).map((ph) => {
                      const x0 = px;
                      px += ph.width;
                      return (
                        <g key={ph.id}>
                          <rect x={x0} y={8} width={ph.width} height={36} fill="rgba(79,70,229,0.08)" stroke="rgba(100,116,139,0.35)" />
                          <text x={x0 + ph.width / 2} y={27} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={700} fill="var(--mt-text)">
                            {ph.label}
                          </text>
                          <line x1={x0 + ph.width} y1={44} x2={x0 + ph.width} y2={44 + totalH} stroke="rgba(100,116,139,0.22)" strokeDasharray="4 4" />
                        </g>
                      );
                    });
                  })()}
                  {/* Horizontal Swimlane Rows */}
                  {(() => {
                    let ly = 44;
                    return doc.swimlanes.map((ln) => {
                      const y0 = ly;
                      ly += ln.height;
                      return (
                        <g key={ln.id}>
                          <rect x={12} y={y0} width={swimlaneTotalWidth} height={ln.height} fill="transparent" stroke="rgba(100,116,139,0.35)" />
                          <rect x={12} y={y0} width={138} height={ln.height} fill="rgba(148,163,184,0.10)" stroke="rgba(100,116,139,0.35)" />
                          <text x={81} y={y0 + ln.height / 2} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill="var(--mt-text)">
                            {ln.label}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </g>
              )}

              {/* Fishbone Central Backbone Spine */}
              {isFishbone && (
                <g style={{ pointerEvents: "none" }}>
                  <line x1={80} y1={290} x2={930} y2={290} stroke="#475569" strokeWidth={3} />
                  <polygon points="922,282 934,290 922,298" fill="#475569" />
                </g>
              )}

              {/* Connectors */}
              {doc.connectors.map((c) => {
                const from = doc.shapes.find((s) => s.id === c.fromShapeId);
                const to = doc.shapes.find((s) => s.id === c.toShapeId);
                if (!from || !to) return null;
                const { d, mx, my } = buildConnectorPath(c, from, to);
                const isSel = selectedConnectorId === c.id;
                const strokeCol = isSel
                  ? "#4F46E5"
                  : c.lineStyle === "lightning"
                    ? "#0284C7"
                    : c.lineStyle === "push_striped"
                      ? "#1E293B"
                      : c.stroke || "#64748B";
                return (
                  <g
                    key={c.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedConnectorId(c.id);
                      setSelectedIds([]);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      d={d}
                      fill="none"
                      stroke={strokeCol}
                      strokeWidth={c.lineStyle === "push_striped" ? 4.5 : isSel ? 2.6 : 1.8}
                      strokeDasharray={
                        c.lineStyle === "dashed"
                          ? "6 4"
                          : c.lineStyle === "dotted"
                            ? "2 4"
                            : c.lineStyle === "push_striped"
                              ? "8 5"
                              : undefined
                      }
                      markerEnd={c.arrowEnd === "none" ? undefined : "url(#ws-arrow)"}
                    />
                    {c.label && (
                      <g transform={`translate(${mx}, ${my})`}>
                        <rect x={-38} y={-10} width={76} height={18} rx={4} fill="var(--mt-surface)" stroke="var(--mt-border-strong)" />
                        <text x={0} y={0} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="var(--mt-text)">
                          {c.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Shapes */}
              {doc.shapes.map((s) => (
                <ShapeSvg
                  key={s.id}
                  shape={s}
                  isDark={isDark}
                  isSelected={selectedIds.includes(s.id)}
                  isOverTakt={Boolean(vsmMetrics?.bottleneckIds.includes(s.id))}
                  isBottleneck={!isVsm && processMetrics.bottleneckId === s.id}
                  isEditingText={editingShapeId === s.id}
                  editDraft={editDraft}
                  onEditDraftChange={setEditDraft}
                  onCommitEdit={() => {
                    if (editDraft.trim()) {
                      commitChange((cur) => ({
                        ...cur,
                        shapes: cur.shapes.map((it) => (it.id === s.id ? { ...it, text: editDraft.trim() } : it)),
                      }));
                    }
                    setEditingShapeId(null);
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (toolMode === "connect") {
                      handlePortClick(s.id, "AUTO");
                      return;
                    }
                    const nextSel = e.shiftKey
                      ? selectedIds.includes(s.id)
                        ? selectedIds.filter((x) => x !== s.id)
                        : [...selectedIds, s.id]
                      : selectedIds.includes(s.id)
                        ? selectedIds
                        : [s.id];
                    setSelectedIds(nextSel);
                    setSelectedConnectorId(null);
                    if (!readOnly) {
                      const origPositions: Record<string, { x: number; y: number; w: number; h: number }> = {};
                      doc.shapes.forEach((sh) => {
                        if (nextSel.includes(sh.id)) {
                          origPositions[sh.id] = { x: sh.x, y: sh.y, w: sh.width, h: sh.height };
                        }
                      });
                      setUndoStack((u) => [...u.slice(-49), doc]);
                      dragStateRef.current = {
                        kind: "shape",
                        startX: e.clientX,
                        startY: e.clientY,
                        origPositions,
                        origPan: { ...pan },
                      };
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (readOnly) return;
                    setEditingShapeId(s.id);
                    setEditDraft(s.text);
                  }}
                  onPortClick={(port) => handlePortClick(s.id, port)}
                  onStartResize={(handle, e) => {
                    dragStateRef.current = {
                      kind: "resize",
                      startX: e.clientX,
                      startY: e.clientY,
                      origPositions: { [s.id]: { x: s.x, y: s.y, w: s.width, h: s.height } },
                      origPan: { ...pan },
                      resizeHandle: handle,
                      resizeShapeId: s.id,
                    };
                  }}
                />
              ))}

              {/* Automated VSM Takt & Sawtooth Ladder */}
              {isVsm && <VsmSvgTimelineLayer shapes={doc.shapes} meta={doc.vsmMeta} isDark={isDark} />}

              {/* Dynamic Snap Lines */}
              {snapGuides.x !== undefined && (
                <line x1={snapGuides.x} y1={-500} x2={snapGuides.x} y2={2000} stroke="#EF4444" strokeWidth={1} strokeDasharray="4 3" />
              )}
              {snapGuides.y !== undefined && (
                <line x1={-500} y1={snapGuides.y} x2={2500} y2={snapGuides.y} stroke="#EF4444" strokeWidth={1} strokeDasharray="4 3" />
              )}
            </g>
          </svg>

          {/* Brainstorm Live Outliner Drawer */}
          {showBrainSync && (
            <div className="ws-brain-drawer">
              <div className="ws-drawer-hdr">
                <span>Brainstorming Sync List</span>
                <button type="button" onClick={() => setShowBrainSync(false)}>✕</button>
              </div>
              <p className="ws-drawer-hint">Edit cause labels directly or flag Confirmed Root Causes.</p>
              <div className="ws-brain-list">
                {doc.shapes.map((s) => (
                  <div key={s.id} className="ws-brain-row">
                    <input
                      value={s.text}
                      disabled={readOnly}
                      onChange={(e) =>
                        onChange({
                          ...doc,
                          shapes: doc.shapes.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className={s.isConfirmedRootCause ? "active" : ""}
                      title="Mark Confirmed Root Cause"
                      onClick={() =>
                        commitChange((cur) => ({
                          ...cur,
                          shapes: cur.shapes.map((x) => (x.id === s.id ? { ...x, isConfirmedRootCause: !x.isConfirmedRootCause } : x)),
                        }))
                      }
                    >
                      RCA
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Inspector Panel: VSM Settings / Shape Data / Connector */}
        {showInspector && (
        <aside className="ws-inspector">
          {isVsm && (
            <div className="ws-insp-section">
              <div className="ws-insp-title">VSM Demand & Takt Settings</div>
              <label className="ws-fld">
                <span>Customer Demand (units/day)</span>
                <input
                  type="number"
                  disabled={readOnly}
                  value={doc.vsmMeta?.customerDemandPerDay ?? 450}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      vsmMeta: {
                        customerDemandPerDay: Number(e.target.value),
                        availableProductionSeconds: doc.vsmMeta?.availableProductionSeconds ?? 27000,
                      },
                    })
                  }
                />
              </label>
              <label className="ws-fld">
                <span>Available Production Time (sec/day)</span>
                <input
                  type="number"
                  disabled={readOnly}
                  value={doc.vsmMeta?.availableProductionSeconds ?? 27000}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      vsmMeta: {
                        customerDemandPerDay: doc.vsmMeta?.customerDemandPerDay ?? 450,
                        availableProductionSeconds: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>
            </div>
          )}

          {primarySelectedShape ? (
            <>
              <div className="ws-insp-section">
                <div className="ws-insp-title">
                  <span>Selected Shape</span>
                  <button
                    type="button"
                    className="ws-icon-btn"
                    onClick={() => updateSelectedShape({ locked: !primarySelectedShape.locked })}
                    title={primarySelectedShape.locked ? "Unlock Shape" : "Lock Shape"}
                  >
                    {primarySelectedShape.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                </div>
                <label className="ws-fld">
                  <span>Label</span>
                  <input
                    disabled={readOnly || primarySelectedShape.locked}
                    value={primarySelectedShape.text}
                    onChange={(e) => updateSelectedShape({ text: e.target.value })}
                  />
                </label>
                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>Priority</span>
                    <select
                      disabled={readOnly}
                      value={primarySelectedShape.priority || ""}
                      onChange={(e) => updateSelectedShape({ priority: (e.target.value || null) as ShapePriority })}
                    >
                      <option value="">None</option>
                      <option value="H">H — High</option>
                      <option value="M">M — Medium</option>
                      <option value="L">L — Low</option>
                    </select>
                  </label>
                  <label className="ws-fld">
                    <span>RCA Flag</span>
                    <button
                      type="button"
                      className={`ws-pill-toggle ${primarySelectedShape.isConfirmedRootCause ? "active" : ""}`}
                      onClick={() => updateSelectedShape({ isConfirmedRootCause: !primarySelectedShape.isConfirmedRootCause })}
                    >
                      {primarySelectedShape.isConfirmedRootCause ? "Confirmed Root Cause" : "Mark Root Cause"}
                    </button>
                  </label>
                </div>
              </div>

              <div className="ws-insp-section">
                <div className="ws-insp-title">Shape Data (Process & Lean)</div>
                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>Yield %</span>
                    <input
                      type="number"
                      step="0.1"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.process?.yieldPct ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            lean: primarySelectedShape.shapeData?.lean || {},
                            process: { ...primarySelectedShape.shapeData?.process, yieldPct: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="ws-fld">
                    <span>DPMO</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.process?.dpmo ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            lean: primarySelectedShape.shapeData?.lean || {},
                            process: { ...primarySelectedShape.shapeData?.process, dpmo: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Cycle Time (s)</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.lean?.cycleTime ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            process: primarySelectedShape.shapeData?.process || {},
                            lean: { ...primarySelectedShape.shapeData?.lean, cycleTime: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="ws-fld">
                    <span>VA Time (s)</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.lean?.vaTime ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            process: primarySelectedShape.shapeData?.process || {},
                            lean: { ...primarySelectedShape.shapeData?.lean, vaTime: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Setup C/O (m)</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.lean?.setupTime ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            process: primarySelectedShape.shapeData?.process || {},
                            lean: { ...primarySelectedShape.shapeData?.lean, setupTime: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Wait Days</span>
                    <input
                      type="number"
                      step="0.5"
                      disabled={readOnly}
                      value={primarySelectedShape.shapeData?.lean?.waitDays ?? ""}
                      onChange={(e) =>
                        updateSelectedShape({
                          shapeData: {
                            inputs: primarySelectedShape.shapeData?.inputs || [],
                            outputs: primarySelectedShape.shapeData?.outputs || [],
                            process: primarySelectedShape.shapeData?.process || {},
                            lean: { ...primarySelectedShape.shapeData?.lean, waitDays: e.target.value === "" ? undefined : Number(e.target.value) },
                          },
                        })
                      }
                    />
                  </label>
                </div>

                {/* Arrange Shape Data Badges */}
                <div className="ws-subhead">Arrange Shape Data Badges</div>
                <div className="ws-badge-checks">
                  {(
                    [
                      ["ct", "CT"],
                      ["va", "VA"],
                      ["yield", "Yield"],
                      ["dpmo", "DPMO"],
                      ["xy", "X/Y"],
                    ] as const
                  ).map(([k, lbl]) => {
                    const cur = primarySelectedShape.visibleDataBadges || [];
                    const checked = cur.includes(k);
                    return (
                      <label key={k} className="ws-chk-chip">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            updateSelectedShape({
                              visibleDataBadges: checked ? cur.filter((x) => x !== k) : [...cur, k],
                            })
                          }
                        />
                        <span>{lbl}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* X & Y Variables */}
              <div className="ws-insp-section">
                <div className="ws-insp-title">
                  <span>X Inputs ({primarySelectedShape.shapeData?.inputs?.length || 0})</span>
                  <button
                    type="button"
                    className="ws-mini-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const name = prompt("Enter X input variable name:");
                      if (!name?.trim()) return;
                      updateSelectedShape({
                        shapeData: {
                          inputs: [...(primarySelectedShape.shapeData?.inputs || []), { id: uid("x"), name: name.trim(), kind: "Controllable" }],
                          outputs: primarySelectedShape.shapeData?.outputs || [],
                          process: primarySelectedShape.shapeData?.process || {},
                          lean: primarySelectedShape.shapeData?.lean || {},
                        },
                      });
                    }}
                  >
                    + X
                  </button>
                </div>
                {(primarySelectedShape.shapeData?.inputs || []).map((iv) => (
                  <div key={iv.id} className="ws-xy-pill" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{iv.name} <em>({iv.kind})</em></span>
                    {!readOnly && (
                      <button
                        type="button"
                        className="ws-tree-del"
                        onClick={() =>
                          updateSelectedShape({
                            shapeData: {
                              inputs: (primarySelectedShape.shapeData?.inputs || []).filter((x) => x.id !== iv.id),
                              outputs: primarySelectedShape.shapeData?.outputs || [],
                              process: primarySelectedShape.shapeData?.process || {},
                              lean: primarySelectedShape.shapeData?.lean || {},
                            },
                          })
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <div className="ws-insp-title" style={{ marginTop: 8 }}>
                  <span>Y Outputs ({primarySelectedShape.shapeData?.outputs?.length || 0})</span>
                  <button
                    type="button"
                    className="ws-mini-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const name = prompt("Enter Y output variable name:");
                      if (!name?.trim()) return;
                      updateSelectedShape({
                        shapeData: {
                          inputs: primarySelectedShape.shapeData?.inputs || [],
                          outputs: [...(primarySelectedShape.shapeData?.outputs || []), { id: uid("y"), name: name.trim() }],
                          process: primarySelectedShape.shapeData?.process || {},
                          lean: primarySelectedShape.shapeData?.lean || {},
                        },
                      });
                    }}
                  >
                    + Y
                  </button>
                </div>
                {(primarySelectedShape.shapeData?.outputs || []).map((ov) => (
                  <div key={ov.id} className="ws-xy-pill" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{ov.name}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        className="ws-tree-del"
                        onClick={() =>
                          updateSelectedShape({
                            shapeData: {
                              inputs: primarySelectedShape.shapeData?.inputs || [],
                              outputs: (primarySelectedShape.shapeData?.outputs || []).filter((y) => y.id !== ov.id),
                              process: primarySelectedShape.shapeData?.process || {},
                              lean: primarySelectedShape.shapeData?.lean || {},
                            },
                          })
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Comments */}
              <div className="ws-insp-section">
                <div className="ws-insp-title">
                  <span><MessageSquare size={12} /> Comments ({primarySelectedShape.comments?.length || 0})</span>
                </div>
                {(primarySelectedShape.comments || []).map((cm) => (
                  <div key={cm.id} className="ws-comment-item">{cm.text}</div>
                ))}
                {!readOnly && (
                  <div className="ws-comment-add">
                    <input
                      placeholder="Add shape comment..."
                      value={newCommentDraft}
                      onChange={(e) => setNewCommentDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newCommentDraft.trim()) return;
                        updateSelectedShape({
                          comments: [
                            ...(primarySelectedShape.comments || []),
                            { id: uid("c"), author: "User", text: newCommentDraft.trim(), timestamp: new Date().toLocaleTimeString() },
                          ],
                        });
                        setNewCommentDraft("");
                      }}
                    >
                      Post
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : selectedConnector ? (
            <div className="ws-insp-section">
              <div className="ws-insp-title">Connector Properties</div>
              <label className="ws-fld">
                <span>Label</span>
                <input
                  disabled={readOnly}
                  value={selectedConnector.label || ""}
                  onChange={(e) =>
                    commitChange((cur) => ({
                      ...cur,
                      connectors: cur.connectors.map((c) => (c.id === selectedConnector.id ? { ...c, label: e.target.value } : c)),
                    }))
                  }
                />
              </label>
              <label className="ws-fld">
                <span>Routing</span>
                <select
                  disabled={readOnly}
                  value={selectedConnector.routing}
                  onChange={(e) =>
                    commitChange((cur) => ({
                      ...cur,
                      connectors: cur.connectors.map((c) => (c.id === selectedConnector.id ? { ...c, routing: e.target.value as ConnectorRouting } : c)),
                    }))
                  }
                >
                  <option value="elbow">Orthogonal Elbow</option>
                  <option value="straight">Straight</option>
                  <option value="curve">Curved Bezier</option>
                </select>
              </label>
              <label className="ws-fld">
                <span>Line Style</span>
                <select
                  disabled={readOnly}
                  value={selectedConnector.lineStyle}
                  onChange={(e) =>
                    commitChange((cur) => ({
                      ...cur,
                      connectors: cur.connectors.map((c) => (c.id === selectedConnector.id ? { ...c, lineStyle: e.target.value as ConnectorLineStyle } : c)),
                    }))
                  }
                >
                  <option value="solid">Solid Flow</option>
                  <option value="dashed">Dashed / Pull</option>
                  <option value="push_striped">Push Striped</option>
                  <option value="lightning">Electronic Info (EDI)</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="ws-insp-empty">
              Select any shape or connector to inspect properties, attach <strong>Shape Data</strong> (X/Y, Yield, DPMO, Cycle Time), arrange badges, or add comments.
              <div className="ws-insp-hint">Tip: Double-click any shape to rename inline. Shift+Drag empty space to pan.</div>
            </div>
          )}
        </aside>
        )}
      </div>

      {/* Live Map Metrics Status Bar */}
      <div className="ws-canvas-metrics-bar">
        {isVsm && vsmMetrics ? (
          <>
            <span><strong>Takt Time:</strong> {vsmMetrics.taktTimeSec > 0 ? `${vsmMetrics.taktTimeSec.toFixed(1)}s` : "-"}</span>
            <span><strong>Total VA Time:</strong> {vsmMetrics.totalVaSec.toFixed(1)}s</span>
            <span><strong>Total Cycle Time:</strong> {vsmMetrics.totalCtSec.toFixed(1)}s</span>
            <span><strong>Process Cycle Efficiency (PCE):</strong> {vsmMetrics.pcePct.toFixed(2)}%</span>
            <span>
              <strong>Over-Takt Bottlenecks:</strong>{" "}
              {vsmMetrics.bottleneckIds.length > 0 ? (
                <em className="ws-bad">{vsmMetrics.bottleneckIds.length} step(s) &gt; Takt</em>
              ) : (
                <em className="ws-good">Balanced (&le; Takt)</em>
              )}
            </span>
          </>
        ) : (
          <>
            <span><strong>Shapes:</strong> {doc.shapes.length}</span>
            <span><strong>Connectors:</strong> {doc.connectors.length}</span>
            <span><strong>Rolled Throughput Yield (RTY):</strong> {processMetrics.rtyPct}%</span>
            <span><strong>Cumulative Cycle Time:</strong> {processMetrics.totalCt}s</span>
            <span><strong>VA Ratio:</strong> {processMetrics.vaRatio}%</span>
          </>
        )}
      </div>
    </div>
  );
};
