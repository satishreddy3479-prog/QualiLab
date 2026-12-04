import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignStartVertical,
  ArrowRight,
  BringToFront,
  Copy,
  Download,
  GitBranch,
  Grid,
  Hand,
  LayoutGrid,
  ListTree,
  Map as MapIcon,
  Maximize2,
  MousePointer,
  PanelRight,
  Plus,
  Redo2,
  Search,
  SendToBack,
  Shapes,
  Sliders,
  Trash2,
  Type,
  Undo2,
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
} from "../types";
import { uid } from "../templates/diagramStarters";
import { ShapeSvg } from "./ShapeSvg";
import { CanvasInspector } from "./CanvasInspector";
import { CanvasMinimap } from "./CanvasMinimap";
import { calculateVsmMetricsLocal, VsmSvgTimelineLayer } from "./VsmTimelineFooter";
import {
  BrainViewMode,
  computeFishboneLayout,
  computeVisibleBrainIds,
  transformBrainstormView,
} from "./fishboneLayout";
import { FishboneSvgLayer } from "./FishboneSvgLayer";
import { buildCleanPrintSvgMarkup } from "../workspaceExport";

interface PaletteItem {
  kind: CanvasShapeKind;
  label: string;
  w: number;
  h: number;
  group: "flow" | "vsm" | "brain" | "ext";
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
  // Minitab Add Shape Groups (Geometric, FTA, TQM/LSS, Arrows, Process Eng, Insert)
  { kind: "geo_circle", label: "Circle / Oval", w: 96, h: 72, group: "ext" },
  { kind: "geo_triangle", label: "Triangle", w: 100, h: 82, group: "ext" },
  { kind: "geo_hexagon", label: "Hexagon", w: 120, h: 68, group: "ext" },
  { kind: "geo_star", label: "Star Callout", w: 88, h: 84, group: "ext" },
  { kind: "geo_cloud", label: "Cloud", w: 135, h: 78, group: "ext" },
  { kind: "geo_cube", label: "3D Cube", w: 96, h: 82, group: "ext" },
  { kind: "arr_right", label: "Block Arrow", w: 135, h: 52, group: "ext" },
  { kind: "arr_double", label: "Double Arrow", w: 145, h: 52, group: "ext" },
  { kind: "arr_curved", label: "Curved Arrow", w: 120, h: 64, group: "ext" },
  { kind: "fta_and", label: "FTA AND Gate", w: 86, h: 76, group: "ext" },
  { kind: "fta_or", label: "FTA OR Gate", w: 86, h: 76, group: "ext" },
  { kind: "fta_xor", label: "FTA XOR Gate", w: 86, h: 76, group: "ext" },
  { kind: "fta_basic_event", label: "FTA Basic Event", w: 92, h: 72, group: "ext" },
  { kind: "fta_undeveloped", label: "FTA Undevel.", w: 112, h: 72, group: "ext" },
  { kind: "fta_transfer", label: "FTA Transfer", w: 84, h: 72, group: "ext" },
  { kind: "tqm_operation", label: "TQM Operation", w: 148, h: 68, group: "ext" },
  { kind: "tqm_metric", label: "TQM Metric", w: 148, h: 66, group: "ext" },
  { kind: "tqm_external", label: "TQM External", w: 148, h: 68, group: "ext" },
  { kind: "lss_waste", label: "LSS Waste Alert", w: 142, h: 58, group: "ext" },
  { kind: "lss_cycletime", label: "LSS Cycle Clock", w: 136, h: 58, group: "ext" },
  { kind: "lss_complicated", label: "LSS Complex", w: 136, h: 58, group: "ext" },
  { kind: "pe_tank", label: "Process Tank", w: 112, h: 82, group: "ext" },
  { kind: "pe_mixer", label: "Mixer / Agitator", w: 96, h: 76, group: "ext" },
  { kind: "pe_pump", label: "Centrifugal Pump", w: 96, h: 74, group: "ext" },
  { kind: "pe_valve", label: "Control Valve", w: 92, h: 64, group: "ext" },
  { kind: "pe_exchanger", label: "Heat Exchanger", w: 118, h: 74, group: "ext" },
  { kind: "pe_conveyor", label: "Conveyor", w: 148, h: 58, group: "ext" },
  { kind: "text_box", label: "Text Box", w: 155, h: 52, group: "ext" },
  { kind: "image_placeholder", label: "Image Slot", w: 150, h: 96, group: "ext" },
  { kind: "sticky_note", label: "Sticky Note", w: 135, h: 92, group: "ext" },
  { kind: "speech_bubble", label: "Speech Bubble", w: 155, h: 72, group: "ext" },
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
  onOpenInspector?: () => void;
  onCloseInspector?: () => void;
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
  onOpenInspector,
  onCloseInspector,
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
  const openInspector = useCallback(() => {
    if (onOpenInspector) onOpenInspector();
    else if (showInspectorProp === undefined) setLocalInspector(true);
  }, [onOpenInspector, showInspectorProp]);
  const closeInspector = useCallback(() => {
    if (onCloseInspector) onCloseInspector();
    else if (onToggleInspector && showInspectorProp) onToggleInspector();
    else setLocalInspector(false);
  }, [onCloseInspector, onToggleInspector, showInspectorProp]);

  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const effectiveSvgRef = svgRef || localSvgRef;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [vpSize, setVpSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [isDraggingPan, setIsDraggingPan] = useState<boolean>(false);
  const userMovedCameraRef = useRef<boolean>(false);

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
  const isFishbone = doc.brainView ? doc.brainView === "fishbone" : doc.diagramKind.startsWith("fishbone_");
  const fishboneComputed = useMemo(
    () => (isFishbone ? computeFishboneLayout(doc) : null),
    [doc, isFishbone]
  );
  const brainVis = useMemo(
    () => (fishboneComputed ? { visibleIds: fishboneComputed.visibleIds, childCountById: fishboneComputed.childCountById } : isBrain ? computeVisibleBrainIds(doc) : null),
    [doc, fishboneComputed, isBrain]
  );
  const renderShapes = useMemo(() => {
    const baseShapes = fishboneComputed ? fishboneComputed.doc.shapes : doc.shapes;
    if (!brainVis) return baseShapes;
    return baseShapes.filter((s) => brainVis.visibleIds.has(s.id));
  }, [brainVis, doc.shapes, fishboneComputed]);
  const fishHeadShape = fishboneComputed
    ? renderShapes.find((s) => s.shapeType === "brain_root")
    : undefined;

  const [paletteGroup, setPaletteGroup] = useState<"all" | "flow" | "vsm" | "brain" | "ext">(
    isVsm ? "vsm" : isBrain ? "brain" : "flow"
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<"select" | "pan" | "connect">("select");
  const [connectStart, setConnectStart] = useState<{ shapeId: string; port: PortAnchor } | null>(null);
  const [connectLineStyle, setConnectLineStyle] = useState<ConnectorLineStyle>(isVsm ? "push_striped" : "solid");
  const [connectRouting, setConnectRouting] = useState<ConnectorRouting>(isBrain ? "straight" : "elbow");

  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [showBrainSync, setShowBrainSync] = useState<boolean>(false);
  const [showShapesDrawer, setShowShapesDrawer] = useState<boolean>(false);
  const [paletteWidth, setPaletteWidth] = useState<number>(168);
  const [inspectorWidth, setInspectorWidth] = useState<number>(280);
  const [resizingShapeId, setResizingShapeId] = useState<string | null>(null);
  const [rotatingShapeId, setRotatingShapeId] = useState<string | null>(null);
  const [quickAddMenu, setQuickAddMenu] = useState<{ shapeId: string; dir: "N" | "E" | "S" | "W" } | null>(null);
  const [floatingFillOpen, setFloatingFillOpen] = useState<boolean>(false);
  const [marqueeBox, setMarqueeBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [showFindBar, setShowFindBar] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>("");
  const [showDisplayMenu, setShowDisplayMenu] = useState<boolean>(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; shapeId: string } | null>(null);
  const clipboardRef = useRef<{ shapes: CanvasShape[]; connectors: CanvasConnector[] } | null>(null);

  const showRuler = doc.showRuler !== false;
  const showBadges = doc.showBadges !== false;
  const showComments = doc.showComments !== false;

  // 50-step Undo / Redo
  const [undoStack, setUndoStack] = useState<DiagramDoc[]>([]);
  const [redoStack, setRedoStack] = useState<DiagramDoc[]>([]);

  const commitChange = useCallback(
    (updater: (cur: DiagramDoc) => DiagramDoc) => {
      if (readOnly) return;
      setUndoStack((prev) => [...prev.slice(-49), doc]);
      setRedoStack([]);
      const next = updater(doc);
      const useFb = next.brainView ? next.brainView === "fishbone" : next.diagramKind.startsWith("fishbone_");
      const normalized = useFb
        ? computeFishboneLayout(next).doc
        : next;
      onChange({ ...normalized, updatedAt: new Date().toISOString() });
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

  // actionSignal handled cleanly after all canvas helper callbacks are defined

  // Dragging, Resizing & Marquee Selection State
  const dragStateRef = useRef<{
    kind: "shape" | "pan" | "resize" | "marquee";
    startX: number;
    startY: number;
    origPositions: Record<string, { x: number; y: number; w: number; h: number }>;
    origPan: { x: number; y: number };
    resizeHandle?: string;
    resizeShapeId?: string;
    pushedUndo?: boolean;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});

  useEffect(() => {
    setPaletteGroup(isVsm ? "vsm" : isBrain ? "brain" : "flow");
    setSelectedIds([]);
    setSelectedConnectorId(null);
    userMovedCameraRef.current = false;
  }, [doc.id, isVsm, isBrain]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.round(entry.contentRect.width));
        const h = Math.max(240, Math.round(entry.contentRect.height));
        setVpSize({ w, h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const isTypingTarget = (t: EventTarget | null) => {
      const tag = (t as HTMLElement | null)?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isTypingTarget(e.target)) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const primarySelectedShape = useMemo(
    () => (selectedIds.length === 1 ? renderShapes.find((s) => s.id === selectedIds[0]) || null : null),
    [renderShapes, selectedIds]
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

  const worldBounds = useMemo(() => {
    if (renderShapes.length === 0) return { minX: 0, minY: 0, maxX: 960, maxY: 540 };
    const fbMinX = fishboneComputed ? fishboneComputed.geometry.tailX - 74 : Infinity;
    const fbMaxX = fishboneComputed
      ? fishboneComputed.geometry.headX + (fishHeadShape?.width || 190) + 84
      : -Infinity;
    const fbMinY = fishboneComputed ? fishboneComputed.geometry.spineY - 120 : Infinity;
    const fbMaxY = fishboneComputed ? fishboneComputed.geometry.spineY + 130 : -Infinity;
    const minX = Math.min(...renderShapes.map((s) => s.x), isCrossFunc ? 0 : 40, fbMinX) - 48;
    const minY = Math.min(...renderShapes.map((s) => s.y), 12, fbMinY) - 36;
    const maxX = Math.max(...renderShapes.map((s) => s.x + s.width), isCrossFunc ? swimlaneTotalWidth + 24 : 960, fbMaxX) + (isVsm ? 240 : 64);
    const maxY = Math.max(...renderShapes.map((s) => s.y + s.height), isVsm ? 510 : 420, fbMaxY) + 56;
    return {
      minX: Math.round(minX),
      minY: Math.round(minY),
      maxX: Math.round(maxX),
      maxY: Math.round(maxY),
    };
  }, [fishHeadShape?.width, fishboneComputed, isCrossFunc, isVsm, renderShapes, swimlaneTotalWidth]);

  const worldBoundsRef = useRef(worldBounds);
  worldBoundsRef.current = worldBounds;

  const applyFitCanvas = useCallback(() => {
    const b = worldBoundsRef.current;
    const contentW = Math.max(360, b.maxX - b.minX);
    const contentH = Math.max(240, b.maxY - b.minY);
    const z = Math.max(0.28, Math.min(1.12, Math.min((vpSize.w - 36) / contentW, (vpSize.h - 36) / contentH)));
    const nextZ = +z.toFixed(2);
    const nextX = Math.round((vpSize.w - contentW * nextZ) / 2 - b.minX * nextZ);
    const nextY = Math.round((vpSize.h - contentH * nextZ) / 2 - b.minY * nextZ);
    setZoom(nextZ);
    setPan({ x: nextX, y: nextY });
  }, [vpSize.h, vpSize.w]);

  const applyReset100 = useCallback(() => {
    userMovedCameraRef.current = true;
    const b = worldBoundsRef.current;
    setZoom(1);
    setPan({ x: Math.round(32 - b.minX), y: Math.round(28 - b.minY) });
  }, []);

  useEffect(() => {
    if (!userMovedCameraRef.current) {
      applyFitCanvas();
    }
  }, [applyFitCanvas, doc.id]);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const zoomAroundScreenPoint = useCallback((nextZoomRaw: number, sx?: number, sy?: number) => {
    userMovedCameraRef.current = true;
    const curZ = zoomRef.current;
    const curP = panRef.current;
    const nextZ = Math.max(0.25, Math.min(3.0, +nextZoomRaw.toFixed(2)));
    const cx = sx ?? vpSize.w / 2;
    const cy = sy ?? vpSize.h / 2;
    const wx = (cx - curP.x) / curZ;
    const wy = (cy - curP.y) / curZ;
    setZoom(nextZ);
    setPan({ x: Math.round(cx - wx * nextZ), y: Math.round(cy - wy * nextZ) });
  }, [vpSize.h, vpSize.w]);

  const centerWorldAt = useCallback((wx: number, wy: number) => {
    userMovedCameraRef.current = true;
    const curZ = zoomRef.current;
    setPan({
      x: Math.round(vpSize.w / 2 - wx * curZ),
      y: Math.round(vpSize.h / 2 - wy * curZ),
    });
  }, [vpSize.h, vpSize.w]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userMovedCameraRef.current = true;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        zoomAroundScreenPoint(zoomRef.current * factor, e.clientX - rect.left, e.clientY - rect.top);
      } else if (e.shiftKey) {
        const curP = panRef.current;
        setPan({ x: Math.round(curP.x - (e.deltaY || e.deltaX)), y: curP.y });
      } else {
        const curP = panRef.current;
        setPan({ x: Math.round(curP.x - e.deltaX), y: Math.round(curP.y - e.deltaY) });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAroundScreenPoint]);

  // Computed edge scrollbar geometry
  const camMinX = -pan.x / zoom;
  const camMinY = -pan.y / zoom;
  const camW = vpSize.w / zoom;
  const camH = vpSize.h / zoom;
  const navMinX = Math.min(worldBounds.minX, camMinX);
  const navMaxX = Math.max(worldBounds.maxX, camMinX + camW);
  const navMinY = Math.min(worldBounds.minY, camMinY);
  const navMaxY = Math.max(worldBounds.maxY, camMinY + camH);
  const navW = Math.max(1, navMaxX - navMinX);
  const navH = Math.max(1, navMaxY - navMinY);
  const showHScroll = camW < navW - 2;
  const showVScroll = camH < navH - 2;
  const hThumbPct = Math.min(100, Math.max(10, (camW / navW) * 100));
  const hLeftPct = Math.min(100 - hThumbPct, Math.max(0, ((camMinX - navMinX) / navW) * 100));
  const vThumbPct = Math.min(100, Math.max(10, (camH / navH) * 100));
  const vTopPct = Math.min(100 - vThumbPct, Math.max(0, ((camMinY - navMinY) / navH) * 100));

  const startScrollbarDrag = (axis: "x" | "y", e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    userMovedCameraRef.current = true;
    const trackEl = e.currentTarget.parentElement;
    if (!trackEl) return;
    const trackLen = axis === "x" ? trackEl.clientWidth : trackEl.clientHeight;
    const startClient = axis === "x" ? e.clientX : e.clientY;
    const startCamMin = axis === "x" ? camMinX : camMinY;
    const totalNavSpan = axis === "x" ? navW : navH;
    const minBound = axis === "x" ? navMinX : navMinY;
    const maxBound = (axis === "x" ? navMaxX - camW : navMaxY - camH);
    const curZ = zoom;

    const onMove = (ev: MouseEvent) => {
      const deltaPx = (axis === "x" ? ev.clientX : ev.clientY) - startClient;
      const deltaWorld = (deltaPx / Math.max(40, trackLen)) * totalNavSpan;
      const nextCamMin = Math.max(minBound, Math.min(maxBound, startCamMin + deltaWorld));
      if (axis === "x") {
        setPan((p) => ({ ...p, x: Math.round(-nextCamMin * curZ) }));
      } else {
        setPan((p) => ({ ...p, y: Math.round(-nextCamMin * curZ) }));
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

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
      userMovedCameraRef.current = true;
      setPan({
        x: Math.round(st.origPan.x + (e.clientX - st.startX)),
        y: Math.round(st.origPan.y + (e.clientY - st.startY)),
      });
      return;
    }

    if (st.kind === "marquee") {
      const p0 = toCanvasCoords(st.startX, st.startY);
      const p1 = toCanvasCoords(e.clientX, e.clientY);
      const bx = Math.min(p0.x, p1.x);
      const by = Math.min(p0.y, p1.y);
      const bw = Math.abs(p1.x - p0.x);
      const bh = Math.abs(p1.y - p0.y);
      setMarqueeBox({ x: bx, y: by, w: bw, h: bh });
      if (bw > 4 || bh > 4) {
        const hits = renderShapes
          .filter((s) => s.x + s.width >= bx && s.x <= bx + bw && s.y + s.height >= by && s.y <= by + bh)
          .map((s) => s.id);
        setSelectedIds(hits);
        setSelectedConnectorId(null);
      }
      return;
    }

    const dx = (e.clientX - st.startX) / zoom;
    const dy = (e.clientY - st.startY) / zoom;

    if (!st.pushedUndo && (Math.abs(e.clientX - st.startX) > 2 || Math.abs(e.clientY - st.startY) > 2)) {
      st.pushedUndo = true;
      setUndoStack((u) => [...u.slice(-49), doc]);
      setRedoStack([]);
    }

    if (st.kind === "resize" && st.resizeShapeId) {
      const orig = st.origPositions[st.resizeShapeId];
      if (!orig) return;
      const h = st.resizeHandle || "se";
      const g = doc.snapToGrid ? doc.gridSize : 1;
      let dw = 0;
      let dh = 0;
      if (h.includes("e")) dw = dx;
      else if (h.includes("w")) dw = -dx;
      if (h.includes("s")) dh = dy;
      else if (h.includes("n")) dh = -dy;
      if (e.shiftKey && (h.includes("e") || h.includes("w")) && (h.includes("n") || h.includes("s"))) {
        const ratio = orig.w / Math.max(24, orig.h);
        dh = dw / ratio;
      }
      const nw = Math.max(48, Math.round((orig.w + dw) / g) * g);
      const nh = Math.max(24, Math.round((orig.h + dh) / g) * g);
      const nx = h.includes("w") ? orig.x + (orig.w - nw) : orig.x;
      const ny = h.includes("n") ? orig.y + (orig.h - nh) : orig.y;
      onChange({
        ...doc,
        shapes: doc.shapes.map((s) =>
          s.id === st.resizeShapeId
            ? {
                ...s,
                x: nx,
                y: ny,
                width: nw,
                height: nh,
                extra: { ...(s.extra || {}), customWidth: nw, customHeight: nh },
              }
            : s
        ),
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

        // Magnetic center & edge alignment against sibling shapes
        const cx = nx + orig.w / 2;
        const cy = ny + orig.h / 2;
        for (const other of doc.shapes) {
          if (st.origPositions[other.id]) continue;
          const ocx = other.x + other.width / 2;
          const ocy = other.y + other.height / 2;
          if (Math.abs(cx - ocx) <= 7) {
            nx = ocx - orig.w / 2;
            guideX = ocx;
          } else if (Math.abs(nx - other.x) <= 6) {
            nx = other.x;
            guideX = other.x;
          } else if (Math.abs(nx + orig.w - (other.x + other.width)) <= 6) {
            nx = other.x + other.width - orig.w;
            guideX = other.x + other.width;
          }
          if (Math.abs(cy - ocy) <= 7) {
            ny = ocy - orig.h / 2;
            guideY = ocy;
          } else if (Math.abs(ny - other.y) <= 6) {
            ny = other.y;
            guideY = other.y;
          } else if (Math.abs(ny + orig.h - (other.y + other.height)) <= 6) {
            ny = other.y + other.height - orig.h;
            guideY = other.y + other.height;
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
    setIsDraggingPan(false);
    setResizingShapeId(null);
    setMarqueeBox(null);
    setSnapGuides({});
  };

  const addFishboneCategory = useCallback(
    (label?: string) => {
      if (readOnly || !isFishbone) return;
      const catCount = doc.shapes.filter((s) => s.shapeType === "brain_category").length;
      const newCat: CanvasShape = {
        id: uid("fb-cat"),
        shapeType: "brain_category",
        x: 200,
        y: 80,
        width: 140,
        height: 36,
        text: label || `Category ${catCount + 1}`,
        fill: "#FEF08A",
        stroke: "#CA8A04",
      };
      commitChange((cur) => ({ ...cur, shapes: [...cur.shapes, newCat] }));
      setSelectedIds([newCat.id]);
      setSelectedConnectorId(null);
      openInspector();
    },
    [commitChange, doc.shapes, isFishbone, openInspector, readOnly]
  );

  const addFishboneCause = useCallback(
    (explicitParentId?: string, label?: string) => {
      if (readOnly || !isBrain) return;
      const shapesList = fishboneComputed ? fishboneComputed.doc.shapes : doc.shapes;
      const selectedPrimary =
        selectedIds.length > 0 ? shapesList.find((s) => s.id === selectedIds[0]) : undefined;
      const fallbackCat = shapesList.find((s) => s.shapeType === "brain_category");
      let parent = explicitParentId ? shapesList.find((s) => s.id === explicitParentId) : undefined;
      if (!parent) {
        if (
          selectedPrimary &&
          (selectedPrimary.shapeType === "brain_category" ||
            selectedPrimary.shapeType === "brain_cause" ||
            selectedPrimary.shapeType === "brain_node")
        ) {
          parent = selectedPrimary;
        } else {
          parent = fallbackCat || shapesList.find((s) => s.shapeType === "brain_root");
        }
      }
      if (!parent) {
        addFishboneCategory(label);
        return;
      }
      const siblingCount = shapesList.filter((s) => s.parentId === parent!.id).length;
      const newCause: CanvasShape = {
        id: uid("fb-c"),
        shapeType: isFishbone ? "brain_cause" : "brain_node",
        x: parent.x + 210,
        y: parent.y + (siblingCount % 2 === 0 ? -42 : 42),
        width: 148,
        height: isFishbone ? 28 : 44,
        text: label || `Sub-cause ${siblingCount + 1}`,
        parentId: parent.id,
        fill: "#FFFFFF",
        stroke: parent.shapeType === "brain_category" ? "#16A34A" : "#DB2777",
      };
      commitChange((cur) => {
        const activeView = cur.brainView || (cur.diagramKind.startsWith("fishbone_") ? "fishbone" : undefined);
        const nextDoc: DiagramDoc = {
          ...cur,
          shapes: cur.shapes.map((s) => (s.id === parent!.id && s.collapsed ? { ...s, collapsed: false } : s)).concat(newCause),
          connectors: !isFishbone
            ? [
                ...cur.connectors,
                {
                  id: uid("br-c"),
                  fromShapeId: parent!.id,
                  toShapeId: newCause.id,
                  fromPort: "E",
                  toPort: "W",
                  routing: cur.diagramKind === "mind_map" ? "curve" : "elbow",
                  lineStyle: "solid",
                  arrowEnd: "none",
                },
              ]
            : cur.connectors,
        };
        return activeView && activeView !== "fishbone" ? transformBrainstormView(nextDoc, activeView) : nextDoc;
      });
      setSelectedIds([newCause.id]);
      setSelectedConnectorId(null);
      openInspector();
    },
    [addFishboneCategory, commitChange, doc.shapes, fishboneComputed, isBrain, isFishbone, openInspector, readOnly, selectedIds]
  );

  const addBrainSibling = useCallback(
    (refShapeId: string) => {
      if (readOnly || !isBrain) return;
      const ref = doc.shapes.find((s) => s.id === refShapeId);
      if (!ref || ref.shapeType === "brain_root") return;
      if (!ref.parentId && ref.shapeType === "brain_category") {
        addFishboneCategory();
        return;
      }
      addFishboneCause(ref.parentId, "Sibling Idea / Cause");
    },
    [addFishboneCategory, addFishboneCause, doc.shapes, isBrain, readOnly]
  );

  const toggleBrainCollapse = useCallback(
    (shapeId: string) => {
      if (readOnly) return;
      commitChange((cur) => ({
        ...cur,
        shapes: cur.shapes.map((s) => (s.id === shapeId ? { ...s, collapsed: !s.collapsed } : s)),
      }));
    },
    [commitChange, readOnly]
  );

  const expandCollapseAll = useCallback(
    (collapse: boolean) => {
      if (readOnly) return;
      commitChange((cur) => ({
        ...cur,
        shapes: cur.shapes.map((s) =>
          s.shapeType === "brain_category" || s.shapeType === "brain_cause" || s.shapeType === "brain_node"
            ? { ...s, collapsed: collapse }
            : s
        ),
      }));
    },
    [commitChange, readOnly]
  );

  const switchBrainView = useCallback(
    (nextView: BrainViewMode) => {
      if (readOnly) return;
      commitChange((cur) => transformBrainstormView(cur, nextView));
      userMovedCameraRef.current = false;
      requestAnimationFrame(() => applyFitCanvas());
    },
    [applyFitCanvas, commitChange, readOnly]
  );

  const deleteFishboneSubtreeById = useCallback(
    (targetId: string) => {
      if (readOnly) return;
      commitChange((cur) => {
        const delSet = new Set<string>([targetId]);
        let added = true;
        while (added) {
          added = false;
          for (const sh of cur.shapes) {
            if (sh.parentId && delSet.has(sh.parentId) && !delSet.has(sh.id)) {
              delSet.add(sh.id);
              added = true;
            }
          }
        }
        return {
          ...cur,
          shapes: cur.shapes.filter((s) => !delSet.has(s.id) || s.locked),
          connectors: cur.connectors.filter((c) => !delSet.has(c.fromShapeId) && !delSet.has(c.toShapeId)),
        };
      });
      setSelectedIds((prev) => prev.filter((id) => id !== targetId));
    },
    [commitChange, readOnly]
  );

  const addShapeToCanvas = (item: PaletteItem, x?: number, y?: number) => {
    if (readOnly) return;
    if (isFishbone) {
      if (item.kind === "brain_category") {
        addFishboneCategory();
        return;
      }
      if (item.kind === "brain_cause" || item.kind === "brain_node") {
        addFishboneCause();
        return;
      }
    }
    const offset = (doc.shapes.length % 6) * 18;
    const cx = x ?? Math.round((-pan.x + vpSize.w / 2) / zoom - item.w / 2);
    const cy = y ?? Math.round((-pan.y + vpSize.h / 2) / zoom - item.h / 2);
    const newShape: CanvasShape = {
      id: uid("shp"),
      shapeType: item.kind,
      x: cx + (x === undefined ? offset : 0),
      y: cy + (y === undefined ? offset : 0),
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
    openInspector();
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
      commitChange((cur) => {
        const selSet = new Set<string>(selectedIds);
        if (cur.diagramKind.startsWith("fishbone_")) {
          let added = true;
          while (added) {
            added = false;
            for (const sh of cur.shapes) {
              if (sh.parentId && selSet.has(sh.parentId) && !selSet.has(sh.id)) {
                selSet.add(sh.id);
                added = true;
              }
            }
          }
        }
        return {
          ...cur,
          shapes: cur.shapes.filter((s) => !selSet.has(s.id) || s.locked),
          connectors: cur.connectors.filter((c) => !selSet.has(c.fromShapeId) && !selSet.has(c.toShapeId)),
        };
      });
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
    setSelectedIds([]);
    openInspector();
  };

  const handleExportSvgFile = () => {
    const svg = effectiveSvgRef.current;
    if (!svg) return;
    const { markup } = buildCleanPrintSvgMarkup(svg);
    const blob = new Blob([markup], { type: "image/svg+xml" });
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
      shapes: cur.shapes.map((s) => {
        if (s.id !== primarySelectedShape.id) return s;
        const nextExtra =
          patch.width !== undefined || patch.height !== undefined
            ? {
                ...(s.extra || {}),
                ...(patch.extra || {}),
                ...(patch.width !== undefined ? { customWidth: patch.width } : {}),
                ...(patch.height !== undefined ? { customHeight: patch.height } : {}),
              }
            : patch.extra !== undefined
              ? patch.extra
              : s.extra;
        return { ...s, ...patch, ...(nextExtra !== undefined ? { extra: nextExtra } : {}) };
      }),
    }));
  };

  const quickSpawnFromShape = (src: CanvasShape, dir: "N" | "E" | "S" | "W", kindOverride?: CanvasShapeKind) => {
    if (readOnly) return;
    const spawnType: CanvasShapeKind = kindOverride || (isVsm ? "vsm_process" : "process");
    const palMeta = PALETTE_ITEMS.find((p) => p.kind === spawnType);
    const nw = kindOverride && palMeta ? palMeta.w : src.width;
    const nh = kindOverride && palMeta ? palMeta.h : src.height;
    const gap = 88;
    const nx =
      dir === "E" ? Math.round(src.x + src.width + gap) : dir === "W" ? Math.max(16, Math.round(src.x - gap - nw)) : Math.round(src.x + (src.width - nw) / 2);
    const ny =
      dir === "S" ? Math.round(src.y + src.height + gap) : dir === "N" ? Math.max(16, Math.round(src.y - gap - nh)) : Math.round(src.y + (src.height - nh) / 2);
    const labelMap: Partial<Record<CanvasShapeKind, string>> = {
      decision: "Decision?",
      terminator: "End",
      vsm_process: "Next Process",
      process: "Next Step",
    };
    const newShape: CanvasShape = {
      id: uid("shp"),
      shapeType: spawnType,
      x: nx,
      y: ny,
      width: nw,
      height: nh,
      text: labelMap[spawnType] || palMeta?.label || "Next Step",
      shapeData: { inputs: [], outputs: [], process: { yieldPct: 99 }, lean: { cycleTime: 30, vaTime: 25, fte: 1, uptimePct: 98 } },
      visibleDataBadges: spawnType === "process" ? ["ct", "yield"] : undefined,
      laneId: src.laneId,
      phaseId: src.phaseId,
    };
    const oppPort: PortAnchor = dir === "E" ? "W" : dir === "W" ? "E" : dir === "S" ? "N" : "S";
    const newConn: CanvasConnector = {
      id: uid("conn"),
      fromShapeId: dir === "W" || dir === "N" ? newShape.id : src.id,
      toShapeId: dir === "W" || dir === "N" ? src.id : newShape.id,
      fromPort: dir === "W" || dir === "N" ? oppPort : dir,
      toPort: dir === "W" || dir === "N" ? dir : oppPort,
      routing: connectRouting,
      lineStyle: connectLineStyle,
      arrowEnd: "arrow",
    };
    commitChange((cur) => ({
      ...cur,
      shapes: [...cur.shapes, newShape],
      connectors: [...cur.connectors, newConn],
    }));
    setSelectedIds([newShape.id]);
    setSelectedConnectorId(null);
    openInspector();
  };

  const copySelection = () => {
    if (selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    const copiedShapes = JSON.parse(JSON.stringify(renderShapes.filter((s) => selSet.has(s.id)))) as CanvasShape[];
    const copiedConns = JSON.parse(
      JSON.stringify(doc.connectors.filter((c) => selSet.has(c.fromShapeId) && selSet.has(c.toShapeId)))
    ) as CanvasConnector[];
    clipboardRef.current = { shapes: copiedShapes, connectors: copiedConns };
  };

  const pasteClipboard = () => {
    if (readOnly || !clipboardRef.current || clipboardRef.current.shapes.length === 0) return;
    const idMap = new Map<string, string>();
    const newShapes = clipboardRef.current.shapes.map((s) => {
      const nid = uid("shp");
      idMap.set(s.id, nid);
      return { ...s, id: nid, x: s.x + 36, y: s.y + 36, locked: false };
    });
    const newConns = clipboardRef.current.connectors
      .map((c) => ({
        ...c,
        id: uid("conn"),
        fromShapeId: idMap.get(c.fromShapeId) || c.fromShapeId,
        toShapeId: idMap.get(c.toShapeId) || c.toShapeId,
      }))
      .filter((c) => idMap.has(c.fromShapeId) || newShapes.some((s) => s.id === c.fromShapeId));
    commitChange((cur) => ({
      ...cur,
      shapes: [...cur.shapes, ...newShapes],
      connectors: [...cur.connectors, ...newConns],
    }));
    setSelectedIds(newShapes.map((s) => s.id));
    setSelectedConnectorId(null);
  };

  const autoArrangeDiagram = () => {
    if (readOnly) return;
    if (isFishbone) {
      commitChange((cur) => computeFishboneLayout(cur).doc);
      userMovedCameraRef.current = false;
      requestAnimationFrame(() => applyFitCanvas());
      return;
    }
    if (doc.shapes.length === 0) return;
    // Topological BFS rank layout left-to-right
    const inDeg = new Map<string, number>();
    const adj = new Map<string, string[]>();
    doc.shapes.forEach((s) => {
      inDeg.set(s.id, 0);
      adj.set(s.id, []);
    });
    doc.connectors.forEach((c) => {
      if (adj.has(c.fromShapeId) && inDeg.has(c.toShapeId)) {
        adj.get(c.fromShapeId)!.push(c.toShapeId);
        inDeg.set(c.toShapeId, (inDeg.get(c.toShapeId) || 0) + 1);
      }
    });
    const rank = new Map<string, number>();
    const queue = doc.shapes.filter((s) => (inDeg.get(s.id) || 0) === 0).map((s) => s.id);
    if (queue.length === 0) queue.push(doc.shapes[0].id);
    queue.forEach((id) => rank.set(id, 0));
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const ru = rank.get(u) || 0;
      for (const v of adj.get(u) || []) {
        if (!rank.has(v)) {
          rank.set(v, ru + 1);
          queue.push(v);
        }
      }
    }
    doc.shapes.forEach((s) => {
      if (!rank.has(s.id)) rank.set(s.id, 0);
    });
    const byRank = new Map<number, CanvasShape[]>();
    doc.shapes.forEach((s) => {
      const r = rank.get(s.id) || 0;
      const arr = byRank.get(r) || [];
      arr.push(s);
      byRank.set(r, arr);
    });
    const nextPos = new Map<string, { x: number; y: number }>();
    let curX = 64;
    const sortedRanks = Array.from(byRank.keys()).sort((a, b) => a - b);
    for (const r of sortedRanks) {
      const col = byRank.get(r) || [];
      const maxW = Math.max(...col.map((s) => s.width), 140);
      let curY = isVsm ? 185 : 90;
      for (const s of col) {
        if (!s.locked) {
          nextPos.set(s.id, { x: Math.round(curX), y: Math.round(curY) });
        }
        curY += s.height + 48;
      }
      curX += maxW + 78;
    }
    commitChange((cur) => ({
      ...cur,
      shapes: cur.shapes.map((s) => (nextPos.has(s.id) ? { ...s, ...nextPos.get(s.id)! } : s)),
    }));
    userMovedCameraRef.current = false;
    requestAnimationFrame(() => applyFitCanvas());
  };

  const startWindowResizeDrag = (shape: CanvasShape, handle: string, startEvent: React.MouseEvent) => {
    if (readOnly || shape.locked) return;
    startEvent.stopPropagation();
    startEvent.preventDefault();
    setResizingShapeId(shape.id);
    setUndoStack((u) => [...u.slice(-49), doc]);
    setRedoStack([]);
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    const orig = { x: shape.x, y: shape.y, w: shape.width, h: shape.height };
    const curZoom = zoom;
    const gridSnap = doc.snapToGrid ? doc.gridSize : 1;
    const docSnapshot = doc;

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / curZoom;
      const dy = (ev.clientY - startY) / curZoom;
      const hasX = handle.includes("e") || handle.includes("w");
      const hasY = handle.includes("n") || handle.includes("s");
      let dw = 0;
      let dh = 0;
      if (handle.includes("e")) dw = dx;
      else if (handle.includes("w")) dw = -dx;
      if (handle.includes("s")) dh = dy;
      else if (handle.includes("n")) dh = -dy;
      if (ev.shiftKey && hasX && hasY) {
        const ratio = orig.w / Math.max(24, orig.h);
        dh = dw / ratio;
      }
      const nw = hasX ? Math.max(48, Math.round((orig.w + dw) / gridSnap) * gridSnap) : orig.w;
      const nh = hasY ? Math.max(24, Math.round((orig.h + dh) / gridSnap) * gridSnap) : orig.h;
      const nx = handle.includes("w") ? orig.x + (orig.w - nw) : orig.x;
      const ny = handle.includes("n") ? orig.y + (orig.h - nh) : orig.y;
      onChange({
        ...docSnapshot,
        shapes: docSnapshot.shapes.map((it) =>
          it.id === shape.id
            ? {
                ...it,
                x: nx,
                y: ny,
                width: nw,
                height: nh,
                extra: { ...(it.extra || {}), customWidth: nw, customHeight: nh },
              }
            : it
        ),
      });
    };
    const onUp = () => {
      setResizingShapeId(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startWindowRotateDrag = (shape: CanvasShape, startEvent: React.MouseEvent) => {
    if (readOnly || shape.locked) return;
    startEvent.stopPropagation();
    startEvent.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    setRotatingShapeId(shape.id);
    setUndoStack((u) => [...u.slice(-49), doc]);
    setRedoStack([]);
    const centerScreenX = rect.left + (shape.x + shape.width / 2) * zoom + pan.x;
    const centerScreenY = rect.top + (shape.y + shape.height / 2) * zoom + pan.y;
    const startAngle = Math.atan2(startEvent.clientY - centerScreenY, startEvent.clientX - centerScreenX) * (180 / Math.PI);
    const origRot = shape.rotation || 0;
    const docSnapshot = doc;

    const onMove = (ev: MouseEvent) => {
      const curAngle = Math.atan2(ev.clientY - centerScreenY, ev.clientX - centerScreenX) * (180 / Math.PI);
      let nextRot = origRot + (curAngle - startAngle);
      while (nextRot > 180) nextRot -= 360;
      while (nextRot < -180) nextRot += 360;
      if (ev.shiftKey) nextRot = Math.round(nextRot / 15) * 15;
      else nextRot = Math.round(nextRot);
      onChange({
        ...docSnapshot,
        shapes: docSnapshot.shapes.map((it) => (it.id === shape.id ? { ...it, rotation: nextRot } : it)),
      });
    };
    const onUp = () => {
      setRotatingShapeId(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startSidePanelResize = (side: "palette" | "inspector", startClientX: number) => {
    const startW = side === "palette" ? paletteWidth : inspectorWidth;
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startClientX;
      if (side === "palette") {
        setPaletteWidth(Math.max(132, Math.min(280, startW + dx)));
      } else {
        setInspectorWidth(Math.max(240, Math.min(480, startW - dx)));
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const duplicateSelectedShape = () => {
    if (!primarySelectedShape || readOnly) return;
    const copy: CanvasShape = {
      ...JSON.parse(JSON.stringify(primarySelectedShape)),
      id: uid("shp"),
      x: primarySelectedShape.x + 28,
      y: primarySelectedShape.y + 28,
      locked: false,
    };
    commitChange((cur) => ({ ...cur, shapes: [...cur.shapes, copy] }));
    setSelectedIds([copy.id]);
    setSelectedConnectorId(null);
  };

  const bringSelectedFront = () => {
    if (!primarySelectedShape || readOnly) return;
    commitChange((cur) => ({
      ...cur,
      shapes: [...cur.shapes.filter((s) => s.id !== primarySelectedShape.id), primarySelectedShape],
    }));
  };

  const sendSelectedBack = () => {
    if (!primarySelectedShape || readOnly) return;
    commitChange((cur) => ({
      ...cur,
      shapes: [primarySelectedShape, ...cur.shapes.filter((s) => s.id !== primarySelectedShape.id)],
    }));
  };

  const reverseSelectedConnector = () => {
    if (!selectedConnector || readOnly) return;
    commitChange((cur) => ({
      ...cur,
      connectors: cur.connectors.map((c) =>
        c.id === selectedConnector.id
          ? { ...c, fromShapeId: c.toShapeId, toShapeId: c.fromShapeId, fromPort: c.toPort, toPort: c.fromPort }
          : c
      ),
    }));
  };

  const visiblePalette = useMemo(
    () => (paletteGroup === "all" ? PALETTE_ITEMS : PALETTE_ITEMS.filter((i) => i.group === paletteGroup)),
    [paletteGroup]
  );

  const shapePaletteOptions = useMemo(
    () => PALETTE_ITEMS.map((i) => ({ kind: i.kind, label: i.label })),
    []
  );

  const isPanCursor = toolMode === "pan" || spacePressed;

  useEffect(() => {
    if (!actionSignal) return;
    const cmd = actionSignal.type;
    if (cmd.startsWith("insert_shape:")) {
      const kind = cmd.slice("insert_shape:".length);
      const found =
        PALETTE_ITEMS.find((p) => p.kind === kind) ||
        (kind === "sticky_note" ? PALETTE_ITEMS.find((p) => p.kind === "callout") : undefined);
      if (found) addShapeToCanvas(found);
      return;
    }
    if (cmd === "undo") handleUndo();
    else if (cmd === "redo") handleRedo();
    else if (cmd === "copy") copySelection();
    else if (cmd === "paste") pasteClipboard();
    else if (cmd === "duplicate") duplicateSelectedShape();
    else if (cmd === "select_all") {
      setSelectedIds(renderShapes.map((s) => s.id));
      setSelectedConnectorId(null);
    } else if (cmd === "delete") deleteSelection();
    else if (cmd === "find_node") setShowFindBar((s) => !s);
    else if (cmd === "auto_layout") autoArrangeDiagram();
    else if (cmd === "zoom_fit") {
      userMovedCameraRef.current = false;
      applyFitCanvas();
    } else if (cmd === "zoom_100") applyReset100();
    else if (cmd === "zoom_in") zoomAroundScreenPoint(zoom + 0.15);
    else if (cmd === "zoom_out") zoomAroundScreenPoint(zoom - 0.15);
    else if (cmd === "toggle_grid") onChange({ ...doc, showGrid: !doc.showGrid });
    else if (cmd === "toggle_snap") onChange({ ...doc, snapToGrid: !doc.snapToGrid });
    else if (cmd === "toggle_minimap") setShowMinimap((m) => !m);
    else if (cmd === "toggle_brain_sync") setShowBrainSync((s) => !s);
    else if (cmd === "toggle_shapes_drawer") setShowShapesDrawer((s) => !s);
    else if (cmd === "mode_select") { setToolMode("select"); setConnectStart(null); }
    else if (cmd === "mode_pan") { setToolMode("pan"); setConnectStart(null); }
    else if (cmd === "mode_connect") { setToolMode("connect"); }
    else if (cmd === "route_elbow") setConnectRouting("elbow");
    else if (cmd === "route_straight") setConnectRouting("straight");
    else if (cmd === "route_curve") setConnectRouting("curve");
    else if (cmd === "style_solid") setConnectLineStyle("solid");
    else if (cmd === "style_dashed") setConnectLineStyle("dashed");
    else if (cmd === "style_push_striped") setConnectLineStyle("push_striped");
    else if (cmd === "style_lightning") setConnectLineStyle("lightning");
    else if (cmd === "align_left") alignSelected("left");
    else if (cmd === "align_centerX") alignSelected("centerX");
    else if (cmd === "align_right") alignSelected("right");
    else if (cmd === "align_top") alignSelected("top");
    else if (cmd === "align_centerY") alignSelected("centerY");
    else if (cmd === "align_bottom") alignSelected("bottom");
    else if (cmd === "dist_h") distributeSelected("h");
    else if (cmd === "dist_v") distributeSelected("v");
    else if (cmd === "bring_front") bringSelectedFront();
    else if (cmd === "send_back") sendSelectedBack();
    else if (cmd === "fb_add_cat") addFishboneCategory();
    else if (cmd === "fb_add_cause") addFishboneCause();
    else if (cmd === "fb_toggle_rca" && primarySelectedShape) {
      updateSelectedShape({ isConfirmedRootCause: !primarySelectedShape.isConfirmedRootCause });
    } else if (cmd === "export_svg") handleExportSvgFile();
    else if (cmd === "cf_add_lane" && isCrossFunc) {
      commitChange((cur) => ({
        ...cur,
        swimlanes: [...(cur.swimlanes || []), { id: uid("lane"), label: `Lane ${(cur.swimlanes?.length || 0) + 1}`, height: 125 }],
      }));
    } else if (cmd === "cf_add_phase" && isCrossFunc) {
      commitChange((cur) => ({
        ...cur,
        phases: [...(cur.phases || []), { id: uid("ph"), label: `Phase ${(cur.phases?.length || 0) + 1}`, width: 320 }],
      }));
    } else if (cmd === "promote_form" && onPromoteToForm) {
      const rows = renderShapes
        .filter((s) => (s.shapeData?.inputs?.length || 0) > 0 || s.isConfirmedRootCause || s.shapeType === "brain_cause")
        .map((s) => ({
          _sourceShapeId: s.id,
          process_step: s.text,
          x_var: s.shapeData?.inputs.map((i) => i.name).join(", ") || s.text,
          c1: 9,
          c2: 9,
          c3: 3,
          c4: 3,
        }));
      onPromoteToForm(doc.title, isBrain ? "five_whys" : "ce_matrix", rows);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionSignal?.id]);

  return (
    <div
      className="ws-canvas-shell"
      tabIndex={0}
      onClick={() => ctxMenu && setCtxMenu(null)}
      onKeyDown={(e) => {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        const isEditingInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
        if ((e.key === "Delete" || e.key === "Backspace") && !isEditingInput) {
          deleteSelection();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          handleUndo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
          e.preventDefault();
          handleRedo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && !isEditingInput) {
          e.preventDefault();
          copySelection();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && !isEditingInput) {
          e.preventDefault();
          pasteClipboard();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && !isEditingInput) {
          e.preventDefault();
          duplicateSelectedShape();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && !isEditingInput) {
          e.preventDefault();
          setSelectedIds(renderShapes.map((s) => s.id));
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
          e.preventDefault();
          setShowFindBar(true);
        } else if (e.key === "Escape") {
          setShowFindBar(false);
          setCtxMenu(null);
          setConnectStart(null);
        } else if (!isEditingInput && e.key.toLowerCase() === "h") {
          setToolMode("pan");
        } else if (!isEditingInput && e.key.toLowerCase() === "v") {
          setToolMode("select");
        }
      }}
    >
      {/* Slim Single-Row Vector Studio Ribbon */}
      <div className="ws-canvas-toolbar">
        <div className="ws-tb-group">
          <button
            type="button"
            className={`ws-tb-btn ${showShapesDrawer ? "active" : ""}`}
            onClick={() => setShowShapesDrawer((s) => !s)}
            title="Show / Hide Stencil Shapes Drawer (all shapes also in Insert -> Shapes)"
          >
            <Shapes size={14} /> <span>Shapes</span>
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${toolMode === "select" && !spacePressed ? "active" : ""}`}
            onClick={() => { setToolMode("select"); setConnectStart(null); }}
            title="Select & Marquee (V)"
          >
            <MousePointer size={14} />
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${isPanCursor ? "active" : ""}`}
            onClick={() => { setToolMode((m) => (m === "pan" ? "select" : "pan")); setConnectStart(null); }}
            title="Pan Canvas (H or Space+Drag)"
          >
            <Hand size={14} /> <span>Pan</span>
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${toolMode === "connect" ? "active" : ""}`}
            onClick={() => setToolMode((m) => (m === "connect" ? "select" : "connect"))}
            title="Connect Shapes (click source port then target)"
          >
            <ArrowRight size={14} /> <span>{connectStart ? "Target..." : "Connect"}</span>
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
          <button type="button" className="ws-tb-btn" disabled={readOnly} onClick={autoArrangeDiagram} title="Smart Auto-Arrange Layout"><LayoutGrid size={14} /></button>
          <button type="button" className="ws-tb-btn danger" disabled={readOnly || (!selectedIds.length && !selectedConnectorId)} onClick={deleteSelection} title="Delete Selected"><Trash2 size={14} /></button>
        </div>

        <div className="ws-tb-group">
          <button type="button" className={`ws-tb-btn ${doc.showGrid ? "active" : ""}`} onClick={() => onChange({ ...doc, showGrid: !doc.showGrid })} title="Toggle Dot Grid"><Grid size={14} /></button>
          <button type="button" className="ws-tb-btn" onClick={() => zoomAroundScreenPoint(zoom - 0.15)} title="Zoom Out"><ZoomOut size={14} /></button>
          <select
            className="ws-tb-select ws-zoom-select"
            aria-label="Zoom Level"
            value={String(Math.round(zoom * 100))}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "fit") {
                userMovedCameraRef.current = false;
                applyFitCanvas();
              } else {
                zoomAroundScreenPoint(Number(v) / 100);
              }
            }}
            title="Zoom Level"
          >
            {![50, 75, 100, 125, 150, 200, 250].includes(Math.round(zoom * 100)) && (
              <option value={String(Math.round(zoom * 100))}>{Math.round(zoom * 100)}%</option>
            )}
            <option value="fit">Fit</option>
            <option value="50">50%</option>
            <option value="75">75%</option>
            <option value="100">100%</option>
            <option value="125">125%</option>
            <option value="150">150%</option>
            <option value="200">200%</option>
            <option value="250">250%</option>
          </select>
          <button type="button" className="ws-tb-btn" onClick={() => zoomAroundScreenPoint(zoom + 0.15)} title="Zoom In"><ZoomIn size={14} /></button>
          <button type="button" className="ws-tb-btn" onClick={() => { userMovedCameraRef.current = false; applyFitCanvas(); }} title="Fit diagram to screen"><Maximize2 size={14} /></button>
          <button type="button" className={`ws-tb-btn ${showFindBar ? "active" : ""}`} onClick={() => setShowFindBar((s) => !s)} title="Find Shape on Canvas (Ctrl+F)"><Search size={14} /></button>
          <button type="button" className={`ws-tb-btn ${showMinimap ? "active" : ""}`} onClick={() => setShowMinimap((m) => !m)} title="Toggle Canvas Navigator Minimap"><MapIcon size={14} /></button>
          {isFishbone && !readOnly && (
            <>
              <button type="button" className="ws-tb-btn" onClick={() => addFishboneCategory()} title="Add Fishbone Category Bone"><Plus size={13} /> <span>Category</span></button>
              <button type="button" className="ws-tb-btn accent" onClick={() => addFishboneCause()} title="Add Cause / Nested Sub-Cause under selected bone"><Plus size={13} /> <span>Sub-Cause</span></button>
            </>
          )}
          {isBrain && (
            <button type="button" className={`ws-tb-btn ${showBrainSync ? "active" : ""}`} onClick={() => setShowBrainSync((s) => !s)}><ListTree size={14} /> <span>Brainstorm List</span></button>
          )}
          {isVsm && onCloneFutureVsm && (
            <button type="button" className="ws-tb-btn accent" onClick={() => onCloneFutureVsm(doc)} title="Clone Current -> Future State VSM"><Copy size={13} /> <span>Future State</span></button>
          )}
          {onPromoteToForm && (
            <button
              type="button"
              className="ws-tb-btn"
              onClick={() => {
                const rows = renderShapes
                  .filter((s) => (s.shapeData?.inputs?.length || 0) > 0 || s.isConfirmedRootCause || s.shapeType === "brain_cause")
                  .map((s) => ({
                    _sourceShapeId: s.id,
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
              <GitBranch size={13} />
            </button>
          )}
          <button type="button" className="ws-tb-btn" onClick={handleExportSvgFile} title="Download Crisp White SVG"><Download size={14} /></button>
          <button type="button" className={`ws-tb-btn ${showInspector ? "active" : ""}`} onClick={toggleInspector} title={showInspector ? "Hide Shape Data Inspector" : "Show Shape Data Inspector"}><PanelRight size={14} /></button>
        </div>
      </div>

      {/* Main Studio Body (Collapsible Resizable Shapes Drawer + Wide Interactive Canvas + Resizable Inspector) */}
      <div className="ws-canvas-body">
        {showShapesDrawer && (
          <>
            <aside className="ws-palette" style={{ width: paletteWidth }}>
              <div className="ws-palette-tabs">
                {(
                  [
                    ["flow", "Flow"],
                    ["vsm", "VSM"],
                    ["brain", "RCA"],
                    ["ext", "Packs"],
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
            <div
              className="ws-splitter-v no-print"
              title="Drag to resize Shapes Drawer"
              onMouseDown={(e) => startSidePanelResize("palette", e.clientX)}
            />
          </>
        )}

        {/* Center Interactive SVG Artboard with Top & Left Coordinate Rulers */}
        <div className="ws-artboard-grid" onClick={() => setShowDisplayMenu(false)}>
          {showRuler && <div className="ws-ruler-corner no-print" title="Origin (px)" />}
          {showRuler && (
            <svg className="ws-ruler-top no-print" width={vpSize.w} height={20} viewBox={`0 0 ${vpSize.w} 20`} aria-label="Horizontal Canvas Ruler">
              {primarySelectedShape && (
                <rect
                  x={primarySelectedShape.x * zoom + pan.x}
                  y={0}
                  width={Math.max(2, primarySelectedShape.width * zoom)}
                  height={20}
                  fill="rgba(79, 70, 229, 0.16)"
                />
              )}
              {(() => {
                const startWorld = Math.floor((-pan.x / zoom) / 100) * 100;
                const endWorld = Math.ceil(((vpSize.w - pan.x) / zoom) / 100) * 100;
                const ticks: React.ReactNode[] = [];
                for (let wx = startWorld; wx <= endWorld; wx += 20) {
                  const sx = wx * zoom + pan.x;
                  if (sx < -4 || sx > vpSize.w + 4) continue;
                  const major = wx % 100 === 0;
                  ticks.push(
                    <g key={wx}>
                      <line x1={sx} y1={major ? 4 : 13} x2={sx} y2={20} stroke={major ? "var(--mt-text)" : "var(--mt-border-strong)"} strokeWidth={major ? 1 : 0.7} opacity={major ? 0.65 : 0.7} />
                      {major && (
                        <text x={sx + 3} y={11} fontSize={9} fontFamily="var(--mt-mono)" fill="var(--mt-muted)">
                          {wx}
                        </text>
                      )}
                    </g>
                  );
                }
                return ticks;
              })()}
            </svg>
          )}
          {showRuler && (
            <svg className="ws-ruler-left no-print" width={22} height={vpSize.h} viewBox={`0 0 22 ${vpSize.h}`} aria-label="Vertical Canvas Ruler">
              {primarySelectedShape && (
                <rect
                  x={0}
                  y={primarySelectedShape.y * zoom + pan.y}
                  width={22}
                  height={Math.max(2, primarySelectedShape.height * zoom)}
                  fill="rgba(79, 70, 229, 0.16)"
                />
              )}
              {(() => {
                const startWorld = Math.floor((-pan.y / zoom) / 100) * 100;
                const endWorld = Math.ceil(((vpSize.h - pan.y) / zoom) / 100) * 100;
                const ticks: React.ReactNode[] = [];
                for (let wy = startWorld; wy <= endWorld; wy += 20) {
                  const sy = wy * zoom + pan.y;
                  if (sy < -4 || sy > vpSize.h + 4) continue;
                  const major = wy % 100 === 0;
                  ticks.push(
                    <g key={wy}>
                      <line x1={major ? 4 : 14} y1={sy} x2={22} y2={sy} stroke={major ? "var(--mt-text)" : "var(--mt-border-strong)"} strokeWidth={major ? 1 : 0.7} opacity={major ? 0.65 : 0.7} />
                      {major && (
                        <text x={11} y={sy + 9} fontSize={8.5} fontFamily="var(--mt-mono)" fill="var(--mt-muted)" textAnchor="middle">
                          {wy}
                        </text>
                      )}
                    </g>
                  );
                }
                return ticks;
              })()}
            </svg>
          )}
          <div
            ref={viewportRef}
            className={`ws-svg-viewport ${isPanCursor ? (isDraggingPan ? "panning" : "pan-ready") : ""}`}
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
            viewBox={`0 0 ${vpSize.w} ${vpSize.h}`}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            onMouseDown={(e) => {
              setCtxMenu(null);
              setQuickAddMenu(null);
              setFloatingFillOpen(false);
              if (isPanCursor || e.button === 1) {
                e.preventDefault();
                setIsDraggingPan(true);
                dragStateRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origPositions: {}, origPan: { ...pan } };
                return;
              }
              if (e.target === effectiveSvgRef.current || (e.target as SVGElement).classList?.contains("ws-bg-rect")) {
                setSelectedIds([]);
                setSelectedConnectorId(null);
                setConnectStart(null);
                if (e.shiftKey) {
                  setIsDraggingPan(true);
                  dragStateRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origPositions: {}, origPan: { ...pan } };
                } else if (toolMode === "select" && e.button === 0) {
                  dragStateRef.current = { kind: "marquee", startX: e.clientX, startY: e.clientY, origPositions: {}, origPan: { ...pan } };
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

            <g className="ws-export-world" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              <rect
                className="ws-bg-rect ws-no-export"
                x={-3000}
                y={-3000}
                width={10000}
                height={8000}
                fill={doc.showGrid ? "url(#ws-grid-pat)" : "transparent"}
              />
              <g className="ws-export-content">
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

              {/* Authentic Ishikawa Fishbone Anatomy (Tail, Spine, Slanted Ribs, Level-1/2/3 Twigs, Head) */}
              {isFishbone && fishboneComputed && (
                <FishboneSvgLayer
                  geometry={fishboneComputed.geometry}
                  isDark={isDark}
                  headWidth={fishHeadShape?.width || 190}
                  headHeight={fishHeadShape?.height || 76}
                />
              )}

              {/* Diagram Title Banner (when toggled on) */}
              {doc.diagramTitleVisible && (
                <text
                  x={(worldBounds.minX + worldBounds.maxX) / 2}
                  y={Math.max(24, worldBounds.minY + 18)}
                  textAnchor="middle"
                  fontSize={18}
                  fontWeight={700}
                  fill="var(--mt-text-strong)"
                >
                  {doc.title}
                </text>
              )}

              {/* Connectors */}
              {!isFishbone &&
                doc.connectors.map((c) => {
                const from = renderShapes.find((s) => s.id === c.fromShapeId);
                const to = renderShapes.find((s) => s.id === c.toShapeId);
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
                      if (isPanCursor) return;
                      setSelectedConnectorId(c.id);
                      setSelectedIds([]);
                      openInspector();
                    }}
                    style={{ cursor: isPanCursor ? "grab" : "pointer" }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      className="ws-conn-path"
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
              {renderShapes.map((s) => (
                <ShapeSvg
                  key={s.id}
                  shape={s}
                  isDark={isDark}
                  isFishbone={isFishbone}
                  isSelected={selectedIds.includes(s.id)}
                  showPorts={toolMode === "connect"}
                  showBadges={showBadges}
                  showComments={showComments}
                  isResizing={resizingShapeId === s.id}
                  isRotating={rotatingShapeId === s.id}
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
                  onAddSubCause={(targetShape) => addFishboneCause(targetShape.id)}
                  childCount={brainVis ? brainVis.childCountById.get(s.id) || 0 : 0}
                  onToggleCollapse={(sid) => toggleBrainCollapse(sid)}
                  onQuickSpawn={(targetShape, dir) => {
                    setQuickAddMenu(null);
                    quickSpawnFromShape(targetShape, dir);
                  }}
                  onHoverQuickSpawn={(targetShape, dir) => {
                    if (!readOnly && !isFishbone) {
                      setQuickAddMenu({ shapeId: targetShape.id, dir });
                    }
                  }}
                  onMouseDown={(e) => {
                    setCtxMenu(null);
                    setQuickAddMenu(null);
                    setFloatingFillOpen(false);
                    if (e.button === 2) {
                      e.stopPropagation();
                      e.preventDefault();
                      setSelectedIds([s.id]);
                      setSelectedConnectorId(null);
                      const rect = viewportRef.current?.getBoundingClientRect();
                      setCtxMenu({
                        x: rect ? e.clientX - rect.left : e.clientX,
                        y: rect ? e.clientY - rect.top : e.clientY,
                        shapeId: s.id,
                      });
                      return;
                    }
                    if (isPanCursor || e.button === 1) {
                      e.stopPropagation();
                      e.preventDefault();
                      setIsDraggingPan(true);
                      dragStateRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origPositions: {}, origPan: { ...pan } };
                      return;
                    }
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
                    openInspector();
                    if (!readOnly && !isFishbone) {
                      const origPositions: Record<string, { x: number; y: number; w: number; h: number }> = {};
                      renderShapes.forEach((sh) => {
                        if (nextSel.includes(sh.id)) {
                          origPositions[sh.id] = { x: sh.x, y: sh.y, w: sh.width, h: sh.height };
                        }
                      });
                      dragStateRef.current = {
                        kind: "shape",
                        startX: e.clientX,
                        startY: e.clientY,
                        origPositions,
                        origPan: { ...pan },
                        pushedUndo: false,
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
                  onStartResize={(handle, e) => startWindowResizeDrag(s, handle, e)}
                  onStartRotate={(e) => startWindowRotateDrag(s, e)}
                />
              ))}

              {/* Automated VSM Takt & Sawtooth Ladder */}
              {isVsm && <VsmSvgTimelineLayer shapes={doc.shapes} meta={doc.vsmMeta} isDark={isDark} />}
              </g>

              {/* Marquee Rubberband Box Selection */}
              {marqueeBox && marqueeBox.w > 2 && marqueeBox.h > 2 && (
                <rect
                  className="ws-no-export ws-marquee-rect"
                  x={marqueeBox.x}
                  y={marqueeBox.y}
                  width={marqueeBox.w}
                  height={marqueeBox.h}
                  fill="rgba(79, 70, 229, 0.08)"
                  stroke="#4F46E5"
                  strokeWidth={1.4}
                  strokeDasharray="4 3"
                />
              )}

              {/* Dynamic Snap Lines */}
              {snapGuides.x !== undefined && (
                <line className="ws-no-export" x1={snapGuides.x} y1={-500} x2={snapGuides.x} y2={2000} stroke="#EF4444" strokeWidth={1} strokeDasharray="4 3" />
              )}
              {snapGuides.y !== undefined && (
                <line className="ws-no-export" x1={-500} y1={snapGuides.y} x2={2500} y2={snapGuides.y} stroke="#EF4444" strokeWidth={1} strokeDasharray="4 3" />
              )}
            </g>
          </svg>

          {/* Interactive Overlay Edge Scrollbars when Zoomed / Panned */}
          {showHScroll && (
            <div
              className="ws-scrollbar-h no-print"
              onMouseDown={(e) => {
                if (e.target !== e.currentTarget) return;
                userMovedCameraRef.current = true;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                const targetWorldCenterX = navMinX + ratio * navW;
                setPan((p) => ({ ...p, x: Math.round(vpSize.w / 2 - targetWorldCenterX * zoom) }));
              }}
            >
              <div
                className="ws-scroll-thumb-h"
                style={{ left: `${hLeftPct}%`, width: `${hThumbPct}%` }}
                onMouseDown={(e) => startScrollbarDrag("x", e)}
              />
            </div>
          )}
          {showVScroll && (
            <div
              className="ws-scrollbar-v no-print"
              onMouseDown={(e) => {
                if (e.target !== e.currentTarget) return;
                userMovedCameraRef.current = true;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
                const targetWorldCenterY = navMinY + ratio * navH;
                setPan((p) => ({ ...p, y: Math.round(vpSize.h / 2 - targetWorldCenterY * zoom) }));
              }}
            >
              <div
                className="ws-scroll-thumb-v"
                style={{ top: `${vTopPct}%`, height: `${vThumbPct}%` }}
                onMouseDown={(e) => startScrollbarDrag("y", e)}
              />
            </div>
          )}

          {/* Floating Context Pill Toolbar above Single Selected Shape */}
          {selectedIds.length === 1 &&
            primarySelectedShape &&
            !editingShapeId &&
            !resizingShapeId &&
            !rotatingShapeId &&
            !readOnly &&
            (() => {
              const s = primarySelectedShape;
              const pillLeft = Math.max(8, Math.min(vpSize.w - 280, (s.x + s.width / 2) * zoom + pan.x - 135));
              const pillTop = Math.max(8, s.y * zoom + pan.y - 44);
              return (
                <div
                  className="ws-floating-pill no-print"
                  style={{ left: pillLeft, top: pillTop }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    title="Edit Text"
                    onClick={() => {
                      setEditingShapeId(s.id);
                      setEditDraft(s.text);
                    }}
                  >
                    <Type size={13} />
                  </button>
                  {!isFishbone ? (
                    <button
                      type="button"
                      title="Connect from this shape"
                      onClick={() => {
                        setToolMode("connect");
                        setConnectStart({ shapeId: s.id, port: "E" });
                      }}
                    >
                      <ArrowRight size={13} />
                    </button>
                  ) : (
                    (s.shapeType === "brain_category" || s.shapeType === "brain_cause" || s.shapeType === "brain_root") && (
                      <button
                        type="button"
                        title="Add Child / Sub-Cause"
                        onClick={() =>
                          s.shapeType === "brain_root" ? addFishboneCategory() : addFishboneCause(s.id)
                        }
                      >
                        <Plus size={13} />
                      </button>
                    )
                  )}
                  <div className="ws-floating-swatch-wrap">
                    <button
                      type="button"
                      title="Quick Fill Color"
                      onClick={() => setFloatingFillOpen((o) => !o)}
                    >
                      <span className="ws-mini-swatch" style={{ background: s.fill || "#EEF2FF" }} />
                    </button>
                    {floatingFillOpen && (
                      <div className="ws-floating-swatches">
                        {["#FFFFFF", "#EEF2FF", "#CCFBF1", "#FEF3C7", "#FEE2E2", "#F3E8FF", "#1E293B"].map((c) => (
                          <button
                            key={c}
                            type="button"
                            className="ws-swatch-dot"
                            style={{ background: c }}
                            onClick={() => {
                              updateSelectedShape({ fill: c });
                              setFloatingFillOpen(false);
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  {!isFishbone && (
                    <>
                      <button type="button" title="Bring Forward" onClick={bringSelectedFront}>
                        <BringToFront size={13} />
                      </button>
                      <button type="button" title="Send Back" onClick={sendSelectedBack}>
                        <SendToBack size={13} />
                      </button>
                      <button
                        type="button"
                        title="5-Choice Quick Add"
                        onClick={() => setQuickAddMenu((m) => (m ? null : { shapeId: s.id, dir: "E" }))}
                      >
                        + ▾
                      </button>
                    </>
                  )}
                  <button type="button" title="Open Shape Inspector" onClick={openInspector}>
                    <Sliders size={13} />
                  </button>
                </div>
              );
            })()}

          {/* 5-Choice Quick-Add Popover for Directional (+) Triggers */}
          {quickAddMenu &&
            !isFishbone &&
            !readOnly &&
            (() => {
              const target = renderShapes.find((sh) => sh.id === quickAddMenu.shapeId);
              if (!target) return null;
              const anchorX =
                quickAddMenu.dir === "E"
                  ? (target.x + target.width + 32) * zoom + pan.x
                  : quickAddMenu.dir === "W"
                    ? Math.max(8, target.x * zoom + pan.x - 168)
                    : (target.x + target.width / 2) * zoom + pan.x - 75;
              const anchorY =
                quickAddMenu.dir === "S"
                  ? (target.y + target.height + 32) * zoom + pan.y
                  : quickAddMenu.dir === "N"
                    ? Math.max(8, target.y * zoom + pan.y - 160)
                    : (target.y + target.height / 2) * zoom + pan.y - 50;
              return (
                <div
                  className="ws-quick-add-menu no-print"
                  style={{ left: Math.max(8, Math.min(vpSize.w - 175, anchorX)), top: Math.max(8, Math.min(vpSize.h - 190, anchorY)) }}
                  onMouseLeave={() => setQuickAddMenu(null)}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="ws-qa-title">Quick Add ({quickAddMenu.dir})</div>
                  <button type="button" onClick={() => { quickSpawnFromShape(target, quickAddMenu.dir, "process"); setQuickAddMenu(null); }}>
                    Process Step
                  </button>
                  <button type="button" onClick={() => { quickSpawnFromShape(target, quickAddMenu.dir, "decision"); setQuickAddMenu(null); }}>
                    Decision Diamond
                  </button>
                  <button type="button" onClick={() => { quickSpawnFromShape(target, quickAddMenu.dir, "terminator"); setQuickAddMenu(null); }}>
                    Start / End
                  </button>
                  <button type="button" onClick={() => { quickSpawnFromShape(target, quickAddMenu.dir, "vsm_process"); setQuickAddMenu(null); }}>
                    VSM Process Box
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolMode("connect");
                      setConnectStart({ shapeId: target.id, port: quickAddMenu.dir });
                      setQuickAddMenu(null);
                    }}
                  >
                    Connector Line
                  </button>
                </div>
              );
            })()}

          {/* Bottom-Left Smart Navigation Hint + Fit Quick Action */}
          <div className="ws-canvas-nav-pill no-print">
            <span>{isPanCursor ? "Drag canvas to pan" : "Scroll to pan · Ctrl+Scroll to zoom · Space+Drag"}</span>
            {userMovedCameraRef.current && (
              <button
                type="button"
                className="ws-nav-fit-btn"
                onClick={() => {
                  userMovedCameraRef.current = false;
                  applyFitCanvas();
                }}
              >
                Fit View
              </button>
            )}
          </div>

          {/* Bottom-Right Interactive Canvas Minimap */}
          <CanvasMinimap
            shapes={renderShapes}
            selectedIds={selectedIds}
            worldBounds={worldBounds}
            pan={pan}
            zoom={zoom}
            viewportSize={vpSize}
            isOpen={showMinimap}
            onToggleOpen={() => setShowMinimap((m) => !m)}
            onCenterWorldAt={centerWorldAt}
          />

          {/* Floating Find-on-Canvas Search Bar (Ctrl+F) */}
          {showFindBar && (
            <div className="ws-find-bar no-print" onClick={(e) => e.stopPropagation()}>
              <Search size={13} />
              <input
                autoFocus
                placeholder="Find node / step label..."
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && findQuery.trim()) {
                    const hit = renderShapes.find((s) => s.text.toLowerCase().includes(findQuery.trim().toLowerCase()));
                    if (hit) {
                      setSelectedIds([hit.id]);
                      centerWorldAt(hit.x + hit.width / 2, hit.y + hit.height / 2);
                    }
                  } else if (e.key === "Escape") {
                    setShowFindBar(false);
                  }
                }}
              />
              {findQuery.trim() && (
                <span className="ws-find-count">
                  {renderShapes.filter((s) => s.text.toLowerCase().includes(findQuery.trim().toLowerCase())).length} match
                </span>
              )}
              <button type="button" onClick={() => setShowFindBar(false)}>✕</button>
            </div>
          )}

          {/* Right-Click Intelligent Shape Context Menu */}
          {ctxMenu && (() => {
            const targetShape = renderShapes.find((s) => s.id === ctxMenu.shapeId);
            if (!targetShape) return null;
            return (
              <div
                className="ws-ctx-menu no-print"
                style={{ left: ctxMenu.x, top: ctxMenu.y }}
                onClick={(e) => e.stopPropagation()}
              >
                <button type="button" disabled={readOnly} onClick={() => { setEditingShapeId(targetShape.id); setEditDraft(targetShape.text); setCtxMenu(null); }}>
                  Edit Label
                </button>
                {!isFishbone ? (
                  <button type="button" disabled={readOnly || targetShape.locked} onClick={() => { quickSpawnFromShape(targetShape, "E"); setCtxMenu(null); }}>
                    Add Connected Next Step (&rarr;)
                  </button>
                ) : (
                  (targetShape.shapeType === "brain_category" || targetShape.shapeType === "brain_cause") && (
                    <button type="button" disabled={readOnly} onClick={() => { addFishboneCause(targetShape.id); setCtxMenu(null); }}>
                      Add Nested Sub-Cause (+ Sub)
                    </button>
                  )
                )}
                <button type="button" disabled={readOnly} onClick={() => { updateSelectedShape({ isConfirmedRootCause: !targetShape.isConfirmedRootCause }); setCtxMenu(null); }}>
                  {targetShape.isConfirmedRootCause ? "Unmark Root Cause (RCA)" : "Mark Confirmed Root Cause (RCA)"}
                </button>
                <div className="ws-ctx-div" />
                <button type="button" disabled={readOnly} onClick={() => { duplicateSelectedShape(); setCtxMenu(null); }}>
                  Duplicate (Ctrl+D)
                </button>
                <button type="button" onClick={() => { copySelection(); setCtxMenu(null); }}>
                  Copy (Ctrl+C)
                </button>
                <button type="button" disabled={readOnly} onClick={() => { bringSelectedFront(); setCtxMenu(null); }}>
                  Bring to Front
                </button>
                <button type="button" disabled={readOnly} onClick={() => { sendSelectedBack(); setCtxMenu(null); }}>
                  Send to Back
                </button>
                <button type="button" disabled={readOnly} onClick={() => { updateSelectedShape({ locked: !targetShape.locked }); setCtxMenu(null); }}>
                  {targetShape.locked ? "Unlock Shape" : "Lock Shape"}
                </button>
                <div className="ws-ctx-div" />
                <button type="button" className="danger" disabled={readOnly || targetShape.locked} onClick={() => { deleteSelection(); setCtxMenu(null); }}>
                  Delete Shape
                </button>
              </div>
            );
          })()}

          {/* Brainstorm Live Outliner Drawer */}
          {showBrainSync && (
            <div className="ws-brain-drawer">
              <div className="ws-drawer-hdr">
                <span>Brainstorming Sync List</span>
                <button type="button" onClick={() => setShowBrainSync(false)}>✕</button>
              </div>
              <p className="ws-drawer-hint">Edit cause labels directly or flag Confirmed Root Causes.</p>
              <div className="ws-brain-list">
                {(() => {
                  const orderedRows: Array<{ shape: CanvasShape; depth: number; badge: string }> = [];
                  if (isFishbone) {
                    const visited = new Set<string>();
                    const byParent = new Map<string, CanvasShape[]>();
                    renderShapes.forEach((sh) => {
                      if (sh.parentId) {
                        const arr = byParent.get(sh.parentId) || [];
                        arr.push(sh);
                        byParent.set(sh.parentId, arr);
                      }
                    });
                    const root = renderShapes.find((sh) => sh.shapeType === "brain_root");
                    if (root) {
                      visited.add(root.id);
                      orderedRows.push({ shape: root, depth: 0, badge: "EFF" });
                    }
                    const walk = (node: CanvasShape, depth: number) => {
                      visited.add(node.id);
                      const badge =
                        node.shapeType === "brain_category" ? "Cat" : `L${Math.max(1, depth)}`;
                      orderedRows.push({ shape: node, depth, badge });
                      for (const ch of byParent.get(node.id) || []) {
                        if (!visited.has(ch.id)) walk(ch, depth + 1);
                      }
                    };
                    renderShapes
                      .filter((sh) => sh.shapeType === "brain_category")
                      .forEach((cat) => walk(cat, 0));
                    renderShapes.forEach((sh) => {
                      if (!visited.has(sh.id)) {
                        orderedRows.push({ shape: sh, depth: 1, badge: "Node" });
                      }
                    });
                  } else {
                    renderShapes.forEach((sh) => {
                      orderedRows.push({ shape: sh, depth: 0, badge: "" });
                    });
                  }
                  return orderedRows.map(({ shape: s, depth, badge }) => (
                    <div
                      key={s.id}
                      className="ws-brain-row"
                      style={depth > 0 ? { paddingLeft: Math.min(48, depth * 14) } : undefined}
                    >
                      {badge && <span className="ws-brain-lvl">{badge}</span>}
                      <input
                        value={s.text}
                        disabled={readOnly}
                        onFocus={() => {
                          setSelectedIds([s.id]);
                          setSelectedConnectorId(null);
                        }}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            shapes: doc.shapes.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)),
                          })
                        }
                      />
                      {isFishbone && !readOnly && s.shapeType !== "brain_root" && (
                        <button
                          type="button"
                          title="Add Sub-Cause under this bone"
                          onClick={() => addFishboneCause(s.id)}
                        >
                          + Sub
                        </button>
                      )}
                      <button
                        type="button"
                        className={s.isConfirmedRootCause ? "active" : ""}
                        title="Mark Confirmed Root Cause"
                        disabled={readOnly}
                        onClick={() =>
                          commitChange((cur) => ({
                            ...cur,
                            shapes: cur.shapes.map((x) =>
                              x.id === s.id ? { ...x, isConfirmedRootCause: !x.isConfirmedRootCause } : x
                            ),
                          }))
                        }
                      >
                        RCA
                      </button>
                      {isFishbone && !readOnly && !s.locked && s.shapeType !== "brain_root" && (
                        <button
                          type="button"
                          title="Delete Bone & Sub-causes"
                          onClick={() => deleteFishboneSubtreeById(s.id)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
        </div>{/* close ws-artboard-grid */}

        {/* Right Inspector Panel: Resizable Shape & Connector Studio */}
        {showInspector && (
          <>
            <div
              className="ws-splitter-v no-print"
              title="Drag to resize Inspector Panel"
              onMouseDown={(e) => startSidePanelResize("inspector", e.clientX)}
            />
            <div className="ws-inspector-wrap" style={{ width: inspectorWidth, display: "flex", minHeight: 0, flexShrink: 0 }}>
              <CanvasInspector
                doc={doc}
                isVsm={isVsm}
                isCrossFunc={isCrossFunc}
                isFishbone={isFishbone}
                isBrain={isBrain}
                readOnly={readOnly}
                selectedShape={primarySelectedShape}
                selectedConnector={selectedConnector}
                shapePaletteOptions={shapePaletteOptions}
                onUpdateDoc={(patch) => {
                  const nextDoc = { ...doc, ...patch };
                  const activeView = nextDoc.brainView;
                  const finalDoc =
                    patch.brainDensity && activeView && activeView !== "fishbone"
                      ? transformBrainstormView(nextDoc, activeView)
                      : nextDoc;
                  onChange(finalDoc);
                }}
                onSwitchBrainView={switchBrainView}
                onExpandCollapseAll={expandCollapseAll}
                onAddBrainSibling={addBrainSibling}
                onUpdateShape={updateSelectedShape}
                onUpdateConnector={(patch) => {
                  if (!selectedConnector || readOnly) return;
                  commitChange((cur) => ({
                    ...cur,
                    connectors: cur.connectors.map((c) =>
                      c.id === selectedConnector.id ? { ...c, ...patch } : c
                    ),
                  }));
                }}
                onDuplicateShape={duplicateSelectedShape}
                onBringFront={bringSelectedFront}
                onSendBack={sendSelectedBack}
                onReverseConnector={reverseSelectedConnector}
                onAddFishboneChild={(parentId) => addFishboneCause(parentId)}
                onDeleteSelection={deleteSelection}
                onClose={closeInspector}
              />
            </div>
          </>
        )}
      </div>

      {/* Live Map Metrics + Minitab-Style Bottom View & Zoom Bar */}
      <div className="ws-canvas-metrics-bar">
        <div className="ws-metrics-left">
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
        <div className="ws-bottom-controls no-print" onClick={(e) => e.stopPropagation()}>
          <div className="ws-show-wrap">
            <button
              type="button"
              className={`ws-tb-btn ${showDisplayMenu ? "active" : ""}`}
              onClick={() => setShowDisplayMenu((s) => !s)}
              title="Toggle Ruler, Grid, Snap, Badges & Comments"
            >
              Show ▾
            </button>
            {showDisplayMenu && (
              <div className="ws-show-popover">
                <label>
                  <input type="checkbox" checked={showRuler} onChange={(e) => onChange({ ...doc, showRuler: e.target.checked })} />
                  <span>Ruler</span>
                </label>
                <label>
                  <input type="checkbox" checked={doc.showGrid} onChange={(e) => onChange({ ...doc, showGrid: e.target.checked })} />
                  <span>Grid</span>
                </label>
                <label>
                  <input type="checkbox" checked={doc.snapToGrid} onChange={(e) => onChange({ ...doc, snapToGrid: e.target.checked })} />
                  <span>Snap to Grid</span>
                </label>
                <label>
                  <input type="checkbox" checked={showBadges} onChange={(e) => onChange({ ...doc, showBadges: e.target.checked })} />
                  <span>Priority &amp; Data Badges</span>
                </label>
                <label>
                  <input type="checkbox" checked={showComments} onChange={(e) => onChange({ ...doc, showComments: e.target.checked })} />
                  <span>Comments</span>
                </label>
              </div>
            )}
          </div>
          <div className="ws-bottom-zoom">
            <button type="button" className="ws-tb-btn" onClick={() => zoomAroundScreenPoint(zoom - 0.15)} title="Zoom Out">-</button>
            <input
              type="range"
              aria-label="Zoom Slider"
              className="ws-zoom-slider"
              min={25}
              max={250}
              step={5}
              value={Math.round(zoom * 100)}
              onChange={(e) => zoomAroundScreenPoint(Number(e.target.value) / 100)}
            />
            <button type="button" className="ws-tb-btn" onClick={() => zoomAroundScreenPoint(zoom + 0.15)} title="Zoom In">+</button>
            <span className="ws-zoom-readout">{Math.round(zoom * 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
