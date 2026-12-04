export type AppWorkspaceMode = "stat" | "workspace";

export type PhaseStatus = "Not Started" | "In Progress" | "Complete" | "Blocked";

export type ShapePriority = "H" | "M" | "L" | null;

export interface ShapeInputVar {
  id: string;
  name: string;
  kind: "Controllable" | "Noise" | "SOP" | "Critical";
}

export interface ShapeOutputVar {
  id: string;
  name: string;
  targetSpec?: string;
}

export interface ShapeComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
  resolved?: boolean;
}

export interface ShapeDataPayload {
  inputs: ShapeInputVar[];
  outputs: ShapeOutputVar[];
  process: {
    yieldPct?: number;
    dpmo?: number;
    defectRatePct?: number;
    reworkPct?: number;
    scrapCost?: number;
  };
  lean: {
    cycleTime?: number;
    cycleTimeUnit?: "sec" | "min" | "hr";
    vaTime?: number;
    vaTimeUnit?: "sec" | "min" | "hr";
    nvaTime?: number;
    waitTime?: number;
    waitDays?: number;
    setupTime?: number;
    setupTimeUnit?: "sec" | "min" | "hr";
    uptimePct?: number;
    fte?: number;
    batchSize?: number;
    wipQty?: number;
    shifts?: number;
  };
}

export type CanvasShapeKind =
  // Process Flow (20 Six Sigma / ASME shapes)
  | "terminator"
  | "process"
  | "decision"
  | "subprocess"
  | "document"
  | "multi_document"
  | "data_io"
  | "manual_op"
  | "manual_input"
  | "delay"
  | "stored_data"
  | "database"
  | "internal_storage"
  | "preparation"
  | "inspection"
  | "transport"
  | "storage"
  | "off_page"
  | "connector_circle"
  | "callout"
  // Lean VSM (24 icons -> shapes + cards)
  | "vsm_customer"
  | "vsm_supplier"
  | "vsm_prod_control"
  | "vsm_go_see"
  | "vsm_process"
  | "vsm_workcell"
  | "vsm_inventory"
  | "vsm_supermarket"
  | "vsm_safety_stock"
  | "vsm_fifo"
  | "vsm_kanban_post"
  | "vsm_prod_kanban"
  | "vsm_withdraw_kanban"
  | "vsm_signal_kanban"
  | "vsm_pull_ball"
  | "vsm_kaizen_burst"
  | "vsm_truck"
  // Brainstorming & RCA
  | "brain_root"
  | "brain_category"
  | "brain_cause"
  | "brain_node"
  | "sipoc_col"
  // Minitab Add Shape Groups (Geometric, FTA, TQM/LSS, Arrows, Process Eng, Insert Notes)
  | "geo_triangle"
  | "geo_hexagon"
  | "geo_star"
  | "geo_cloud"
  | "geo_circle"
  | "geo_cube"
  | "fta_and"
  | "fta_or"
  | "fta_xor"
  | "fta_basic_event"
  | "fta_undeveloped"
  | "fta_transfer"
  | "tqm_operation"
  | "tqm_metric"
  | "tqm_external"
  | "lss_waste"
  | "lss_cycletime"
  | "lss_complicated"
  | "arr_right"
  | "arr_double"
  | "arr_curved"
  | "arr_circular"
  | "pe_tank"
  | "pe_mixer"
  | "pe_pump"
  | "pe_valve"
  | "pe_exchanger"
  | "pe_conveyor"
  | "text_box"
  | "image_placeholder"
  | "sticky_note"
  | "speech_bubble";

export interface CanvasShape {
  id: string;
  shapeType: CanvasShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  text: string;
  subtitle?: string;
  fill?: string;
  stroke?: string;
  textColor?: string;
  fontSize?: number;
  laneId?: string;
  phaseId?: string;
  parentId?: string;
  priority?: ShapePriority;
  isConfirmedRootCause?: boolean;
  collapsed?: boolean;
  locked?: boolean;
  comments?: ShapeComment[];
  shapeData?: ShapeDataPayload;
  visibleDataBadges?: string[]; // e.g. ["ct", "va", "yield", "xy"]
  extra?: Record<string, unknown>;
}

export type ConnectorRouting = "elbow" | "straight" | "curve";
export type ConnectorLineStyle = "solid" | "dashed" | "dotted" | "push_striped" | "lightning";
export type PortAnchor = "N" | "E" | "S" | "W" | "AUTO";

export interface CanvasConnector {
  id: string;
  fromShapeId: string;
  toShapeId: string;
  fromPort: PortAnchor;
  toPort: PortAnchor;
  routing: ConnectorRouting;
  lineStyle: ConnectorLineStyle;
  label?: string;
  arrowEnd?: "arrow" | "open" | "none";
  stroke?: string;
}

export interface SwimlaneDef {
  id: string;
  label: string;
  height: number;
  color?: string;
}

export interface PhaseBandDef {
  id: string;
  label: string;
  width: number;
}

export interface VsmMapMeta {
  customerDemandPerDay: number;
  availableProductionSeconds: number;
  shiftSummary?: string;
}

export type DiagramKind =
  | "process_map"
  | "cross_functional_map"
  | "macro_process_map"
  | "sipoc_diagram"
  | "vsm_blank"
  | "vsm_4_process"
  | "vsm_7_process"
  | "fishbone_6m"
  | "fishbone_4s"
  | "fishbone_8p"
  | "fishbone_simple"
  | "why_why_tree"
  | "ctq_tree"
  | "idea_map"
  | "mind_map"
  | "affinity_diagram"
  | "org_chart"
  | "customer_journey";

export interface DiagramDoc {
  kind: "diagram";
  id: string;
  title: string;
  diagramKind: DiagramKind;
  phaseId?: string;
  shapes: CanvasShape[];
  connectors: CanvasConnector[];
  swimlanes?: SwimlaneDef[];
  phases?: PhaseBandDef[];
  vsmMeta?: VsmMapMeta;
  gridSize: number;
  snapToGrid: boolean;
  showGrid: boolean;
  showRuler?: boolean;
  showBadges?: boolean;
  showComments?: boolean;
  brainView?: "fishbone" | "mind_map" | "idea_map" | "ct_tree" | "right_tree" | "left_tree";
  brainDensity?: "comfortable" | "default" | "compact";
  brainMaxLevel?: number;
  diagramTitleVisible?: boolean;
  updatedAt: string;
}

export interface FormDoc {
  kind: "form";
  id: string;
  title: string;
  templateId: string;
  phaseId?: string;
  values: Record<string, unknown>;
  derived?: Record<string, unknown>;
  customSchema?: FormTemplateSchema;
  designMode?: boolean;
  updatedAt: string;
}

export interface MonteCarloInputVar {
  id: string;
  name: string;
  distribution:
    | "normal"
    | "uniform"
    | "triangular"
    | "lognormal"
    | "weibull"
    | "exponential"
    | "gamma"
    | "beta"
    | "logistic"
    | "loglogistic"
    | "largest_extreme_value"
    | "smallest_extreme_value"
    | "bernoulli"
    | "binomial"
    | "poisson"
    | "discrete_empirical"
    | "constant";
  params: Record<string, number>;
  isControllable?: boolean;
  lowBound?: number;
  highBound?: number;
}

export interface MonteCarloOutputSpec {
  id: string;
  name: string;
  equation: string;
  lsl?: number | null;
  target?: number | null;
  usl?: number | null;
}

export interface MonteCarloDoc {
  kind: "monte_carlo";
  id: string;
  title: string;
  phaseId?: string;
  inputs: MonteCarloInputVar[];
  outputs: MonteCarloOutputSpec[];
  nTrials: number;
  seed?: number | null;
  lastResult?: Record<string, unknown> | null;
  lastOptimization?: Record<string, unknown> | null;
  lastSensitivity?: Record<string, unknown> | null;
  updatedAt: string;
}

export type WorkspaceItem = DiagramDoc | FormDoc | MonteCarloDoc;

export interface WorkspacePhase {
  id: string;
  name: string;
  status: PhaseStatus;
  recommendedTools: string[];
}

export interface DataDefField {
  id: string;
  label: string;
  type: "text" | "memo" | "richtext" | "numeric" | "date" | "list";
  value: string | number;
  options?: string[];
}

export interface DataDefTable {
  id: string;
  name: string;
  columns: { key: string; label: string; type: "text" | "numeric" | "date" }[];
  rows: Record<string, string | number>[];
}

export interface DataDefinitionsState {
  singleValues: DataDefField[];
  tables: DataDefTable[];
}

export interface WorkspaceCustomTemplate {
  id: string;
  name: string;
  category: string;
  itemKind: "diagram" | "form";
  snapshot: WorkspaceItem;
  savedAt: string;
}

export interface WorkspaceProjectState {
  projectName: string;
  roadmapId: string;
  toolsOnly: boolean;
  phases: WorkspacePhase[];
  items: WorkspaceItem[];
  activeItemId: string | null;
  dataDefinitions: DataDefinitionsState;
  customTemplates: WorkspaceCustomTemplate[];
}

// --- Catalog Metadata Types ---

export interface FormColSchema {
  key: string;
  label: string;
  type: string;
  options?: string[];
  formula?: string;
}

export interface FormFieldSchema {
  id: string;
  label: string;
  type: string;
  defaultValue?: unknown;
  options?: string[];
  formula?: string;
  columns?: FormColSchema[];
  connectedFieldId?: string;
  readOnly?: boolean;
}

export interface FormSectionSchema {
  id: string;
  title: string;
  fields: FormFieldSchema[];
}

export interface FormTemplateSchema {
  id: string;
  name: string;
  category: string;
  description: string;
  pinned?: boolean;
  specializedView?: string | null;
  extensionBadge?: string | null;
  sections: FormSectionSchema[];
  conditionalRules?: { field: string; op: string; value: unknown; tone: string }[];
}

export interface RoadmapMeta {
  id: string;
  name: string;
  description: string;
  phases: { id: string; name: string; recommendedTools: string[] }[];
}

export interface DiagramMeta {
  id: DiagramKind;
  name: string;
  category: string;
  pinned?: boolean;
  description: string;
}

export interface WorkspaceCatalogResponse {
  roadmaps: RoadmapMeta[];
  diagrams: DiagramMeta[];
  forms: FormTemplateSchema[];
  triz_parameters: { id: number; name: string }[];
  triz_principles: { id: number; name: string; description: string }[];
  counts: { roadmaps: number; diagrams: number; forms: number };
}
