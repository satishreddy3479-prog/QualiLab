import React, { useState } from "react";
import {
  ArrowLeftRight,
  BringToFront,
  Check,
  Copy,
  Layers,
  Lock,
  MessageSquare,
  Palette,
  SendToBack,
  Sliders,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  CanvasConnector,
  CanvasShape,
  CanvasShapeKind,
  ConnectorLineStyle,
  ConnectorRouting,
  DiagramDoc,
  PortAnchor,
  ShapeDataPayload,
  ShapeInputVar,
  ShapePriority,
} from "../types";
import { uid } from "../templates/diagramStarters";
import { BrainDensity, BrainViewMode } from "./fishboneLayout";

const FILL_SWATCHES = [
  "#FFFFFF",
  "#EEF2FF",
  "#DBEAFE",
  "#CCFBF1",
  "#D1FAE5",
  "#FEF3C7",
  "#FEE2E2",
  "#F3E8FF",
  "#1E293B",
];

const STROKE_SWATCHES = [
  "#334155",
  "#4F46E5",
  "#2563EB",
  "#0F766E",
  "#059669",
  "#D97706",
  "#DC2626",
  "#7C3AED",
  "#94A3B8",
];

const TEXT_SWATCHES = ["#0F172A", "#1E293B", "#4F46E5", "#DC2626", "#059669", "#F1F5F9"];

interface CanvasInspectorProps {
  doc: DiagramDoc;
  isVsm: boolean;
  isCrossFunc: boolean;
  isFishbone?: boolean;
  isBrain?: boolean;
  readOnly: boolean;
  selectedShape: CanvasShape | null;
  selectedConnector: CanvasConnector | null;
  shapePaletteOptions: { kind: CanvasShapeKind; label: string }[];
  onUpdateDoc: (patch: Partial<DiagramDoc>) => void;
  onSwitchBrainView?: (view: BrainViewMode) => void;
  onExpandCollapseAll?: (collapse: boolean) => void;
  onAddBrainSibling?: (refId: string) => void;
  onUpdateShape: (patch: Partial<CanvasShape>) => void;
  onUpdateConnector: (patch: Partial<CanvasConnector>) => void;
  onDuplicateShape: () => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onReverseConnector: () => void;
  onDeleteSelection: () => void;
  onAddFishboneChild?: (parentId: string) => void;
  onClose: () => void;
}

export const CanvasInspector: React.FC<CanvasInspectorProps> = ({
  doc,
  isVsm,
  isCrossFunc,
  isFishbone = false,
  isBrain = false,
  readOnly,
  selectedShape,
  selectedConnector,
  shapePaletteOptions,
  onUpdateDoc,
  onSwitchBrainView,
  onExpandCollapseAll,
  onAddBrainSibling,
  onUpdateShape,
  onUpdateConnector,
  onDuplicateShape,
  onBringFront,
  onSendBack,
  onReverseConnector,
  onDeleteSelection,
  onAddFishboneChild,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"design" | "data" | "notes">("design");
  const [newXName, setNewXName] = useState("");
  const [newXKind, setNewXKind] = useState<ShapeInputVar["kind"]>("Controllable");
  const [newYName, setNewYName] = useState("");
  const [newYSpec, setNewYSpec] = useState("");
  const [newCommentDraft, setNewCommentDraft] = useState("");

  const ensureShapeData = (shape: CanvasShape): ShapeDataPayload => ({
    inputs: shape.shapeData?.inputs || [],
    outputs: shape.shapeData?.outputs || [],
    process: shape.shapeData?.process || {},
    lean: shape.shapeData?.lean || {},
  });

  const patchProcess = (shape: CanvasShape, field: keyof ShapeDataPayload["process"], raw: string) => {
    const cur = ensureShapeData(shape);
    const val = raw === "" ? undefined : Number(raw);
    onUpdateShape({
      shapeData: {
        ...cur,
        process: { ...cur.process, [field]: val !== undefined && Number.isFinite(val) ? val : undefined },
      },
    });
  };

  const patchLean = (shape: CanvasShape, field: keyof ShapeDataPayload["lean"], raw: string) => {
    const cur = ensureShapeData(shape);
    const val = raw === "" ? undefined : Number(raw);
    onUpdateShape({
      shapeData: {
        ...cur,
        lean: { ...cur.lean, [field]: val !== undefined && Number.isFinite(val) ? val : undefined },
      },
    });
  };

  const handleAddX = (shape: CanvasShape) => {
    if (!newXName.trim() || readOnly) return;
    const cur = ensureShapeData(shape);
    onUpdateShape({
      shapeData: {
        ...cur,
        inputs: [...cur.inputs, { id: uid("x"), name: newXName.trim(), kind: newXKind }],
      },
    });
    setNewXName("");
  };

  const handleAddY = (shape: CanvasShape) => {
    if (!newYName.trim() || readOnly) return;
    const cur = ensureShapeData(shape);
    onUpdateShape({
      shapeData: {
        ...cur,
        outputs: [
          ...cur.outputs,
          { id: uid("y"), name: newYName.trim(), targetSpec: newYSpec.trim() || undefined },
        ],
      },
    });
    setNewYName("");
    setNewYSpec("");
  };

  const handlePostComment = (shape: CanvasShape) => {
    if (!newCommentDraft.trim() || readOnly) return;
    onUpdateShape({
      comments: [
        ...(shape.comments || []),
        {
          id: uid("c"),
          author: "Analyst",
          text: newCommentDraft.trim(),
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          resolved: false,
        },
      ],
    });
    setNewCommentDraft("");
  };

  return (
    <aside className="ws-inspector">
      <div className="ws-insp-hdr">
        <span className="ws-insp-hdr-title">
          <Sliders size={13} />
          <span>
            {selectedShape
              ? "Shape Editor"
              : selectedConnector
                ? "Connector Editor"
                : "Diagram Properties"}
          </span>
        </span>
        <button type="button" className="ws-icon-btn" onClick={onClose} title="Close Editor Panel">
          <X size={14} />
        </button>
      </div>

      {isVsm && (
        <div className="ws-insp-section">
          <div className="ws-insp-title">VSM Demand &amp; Takt</div>
          <div className="ws-row-2">
            <label className="ws-fld">
              <span>Demand / Day</span>
              <input
                type="number"
                disabled={readOnly}
                value={doc.vsmMeta?.customerDemandPerDay ?? 450}
                onChange={(e) =>
                  onUpdateDoc({
                    vsmMeta: {
                      customerDemandPerDay: Number(e.target.value),
                      availableProductionSeconds: doc.vsmMeta?.availableProductionSeconds ?? 27000,
                    },
                  })
                }
              />
            </label>
            <label className="ws-fld">
              <span>Avail. Sec / Day</span>
              <input
                type="number"
                disabled={readOnly}
                value={doc.vsmMeta?.availableProductionSeconds ?? 27000}
                onChange={(e) =>
                  onUpdateDoc({
                    vsmMeta: {
                      customerDemandPerDay: doc.vsmMeta?.customerDemandPerDay ?? 450,
                      availableProductionSeconds: Number(e.target.value),
                    },
                  })
                }
              />
            </label>
          </div>
        </div>
      )}

      {isBrain && (
        <div className="ws-insp-section">
          <div className="ws-insp-title">Brainstorm &amp; Display</div>
          <label className="ws-fld">
            <span>Brainstorm Type (6 Views)</span>
            <div className="ws-brain-type-grid">
              {(
                [
                  ["fishbone", "Fishbone"],
                  ["mind_map", "Mind Map"],
                  ["idea_map", "Idea Map"],
                  ["ct_tree", "CT Tree"],
                  ["right_tree", "Right Tree"],
                  ["left_tree", "Left Tree"],
                ] as const
              ).map(([mode, label]) => {
                const curMode =
                  doc.brainView ||
                  (doc.diagramKind.startsWith("fishbone_")
                    ? "fishbone"
                    : doc.diagramKind === "ctq_tree"
                      ? "ct_tree"
                      : doc.diagramKind === "idea_map"
                        ? "idea_map"
                        : doc.diagramKind === "mind_map"
                          ? "mind_map"
                          : "right_tree");
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={readOnly}
                    className={`ws-pill-toggle ${curMode === mode ? "active" : ""}`}
                    onClick={() => onSwitchBrainView?.(mode)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </label>
          <div className="ws-row-2">
            <label className="ws-chk-chip">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(doc.diagramTitleVisible)}
                onChange={(e) => onUpdateDoc({ diagramTitleVisible: e.target.checked })}
              />
              <span>Show Title Banner</span>
            </label>
            <label className="ws-fld" style={{ marginBottom: 0 }}>
              <span>Density</span>
              <select
                disabled={readOnly}
                value={doc.brainDensity || "default"}
                onChange={(e) => onUpdateDoc({ brainDensity: e.target.value as BrainDensity })}
              >
                <option value="comfortable">Comfortable</option>
                <option value="default">Default</option>
                <option value="compact">Compact</option>
              </select>
            </label>
          </div>
          <div className="ws-row-2" style={{ marginTop: 6 }}>
            <label className="ws-fld">
              <span>Display Levels</span>
              <select
                disabled={readOnly}
                value={String(doc.brainMaxLevel || 0)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateDoc({ brainMaxLevel: val > 0 ? val : undefined });
                }}
              >
                <option value="0">All Levels</option>
                <option value="1">Level 1 Only</option>
                <option value="2">Up to Level 2</option>
                <option value="3">Up to Level 3</option>
              </select>
            </label>
            <div className="ws-fld" style={{ justifyContent: "flex-end", gap: 4 }}>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  type="button"
                  className="ws-mini-btn"
                  disabled={readOnly}
                  onClick={() => onExpandCollapseAll?.(false)}
                >
                  Expand All
                </button>
                <button
                  type="button"
                  className="ws-mini-btn"
                  disabled={readOnly}
                  onClick={() => onExpandCollapseAll?.(true)}
                >
                  Collapse All
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedShape ? (
        <>
          {/* Quick Shape Action Bar + Segmented Tabs */}
          <div className="ws-insp-actionbar">
            <button
              type="button"
              className={`ws-icon-btn ${selectedShape.locked ? "active" : ""}`}
              onClick={() => onUpdateShape({ locked: !selectedShape.locked })}
              title={selectedShape.locked ? "Unlock Shape" : "Lock Position & Text"}
            >
              {selectedShape.locked ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
            <button
              type="button"
              className="ws-icon-btn"
              disabled={readOnly}
              onClick={onDuplicateShape}
              title="Duplicate Shape"
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              className="ws-icon-btn"
              disabled={readOnly}
              onClick={onBringFront}
              title="Bring to Front"
            >
              <BringToFront size={13} />
            </button>
            <button
              type="button"
              className="ws-icon-btn"
              disabled={readOnly}
              onClick={onSendBack}
              title="Send to Back"
            >
              <SendToBack size={13} />
            </button>
            <button
              type="button"
              className="ws-icon-btn danger"
              disabled={readOnly || selectedShape.locked}
              onClick={onDeleteSelection}
              title="Delete Shape"
            >
              <Trash2 size={13} />
            </button>
          </div>

          {isBrain &&
            !readOnly &&
            (selectedShape.shapeType === "brain_category" ||
              selectedShape.shapeType === "brain_cause" ||
              selectedShape.shapeType === "brain_node") && (
              <div className="ws-row-2" style={{ gap: 6 }}>
                {onAddBrainSibling && (
                  <button
                    type="button"
                    className="ws-tb-btn"
                    style={{ justifyContent: "center" }}
                    onClick={() => onAddBrainSibling(selectedShape.id)}
                  >
                    + Add Sibling
                  </button>
                )}
                {onAddFishboneChild && (
                  <button
                    type="button"
                    className="ws-btn-accent"
                    style={{ justifyContent: "center" }}
                    onClick={() => onAddFishboneChild(selectedShape.id)}
                  >
                    + Add Child
                  </button>
                )}
              </div>
            )}

          <div className="ws-insp-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "design"}
              className={activeTab === "design" ? "active" : ""}
              onClick={() => setActiveTab("design")}
            >
              <Palette size={12} /> Design
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "data"}
              className={activeTab === "data" ? "active" : ""}
              onClick={() => setActiveTab("data")}
            >
              <Layers size={12} /> Data / X-Y
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "notes"}
              className={activeTab === "notes" ? "active" : ""}
              onClick={() => setActiveTab("notes")}
            >
              <MessageSquare size={12} /> Notes ({selectedShape.comments?.length || 0})
            </button>
          </div>

          {activeTab === "design" && (
            <>
              <div className="ws-insp-section">
                <div className="ws-insp-title">Identity &amp; Shape</div>
                <label className="ws-fld">
                  <span>Label</span>
                  <input
                    disabled={readOnly || selectedShape.locked}
                    value={selectedShape.text}
                    onChange={(e) => onUpdateShape({ text: e.target.value })}
                  />
                </label>
                <label className="ws-fld">
                  <span>Subtitle / Secondary Note</span>
                  <input
                    placeholder="e.g. Mon / Thu Deliveries..."
                    disabled={readOnly || selectedShape.locked}
                    value={selectedShape.subtitle || ""}
                    onChange={(e) => onUpdateShape({ subtitle: e.target.value })}
                  />
                </label>
                <label className="ws-fld">
                  <span>Shape Geometry</span>
                  <select
                    disabled={readOnly || selectedShape.locked}
                    value={selectedShape.shapeType}
                    onChange={(e) => onUpdateShape({ shapeType: e.target.value as CanvasShapeKind })}
                  >
                    {shapePaletteOptions.map((opt) => (
                      <option key={opt.kind} value={opt.kind}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>Priority Badge</span>
                    <select
                      disabled={readOnly}
                      value={selectedShape.priority || ""}
                      onChange={(e) => onUpdateShape({ priority: (e.target.value || null) as ShapePriority })}
                    >
                      <option value="">None</option>
                      <option value="H">H — High</option>
                      <option value="M">M — Medium</option>
                      <option value="L">L — Low</option>
                    </select>
                  </label>
                  <label className="ws-fld">
                    <span>Font Size (px)</span>
                    <input
                      type="number"
                      min={9}
                      max={24}
                      disabled={readOnly}
                      value={selectedShape.fontSize ?? 12}
                      onChange={(e) =>
                        onUpdateShape({ fontSize: Math.max(9, Math.min(24, Number(e.target.value) || 12)) })
                      }
                    />
                  </label>
                </div>

                <div className="ws-row-2" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="ws-mini-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const cur = ensureShapeData(selectedShape);
                      if (!cur.inputs.some((i) => i.name.toLowerCase() === selectedShape.text.toLowerCase())) {
                        onUpdateShape({
                          shapeData: {
                            ...cur,
                            inputs: [...cur.inputs, { id: uid("x"), name: selectedShape.text, kind: "Controllable" }],
                          },
                          visibleDataBadges: Array.from(new Set([...(selectedShape.visibleDataBadges || []), "xy"])),
                        });
                      }
                    }}
                  >
                    Make X Variable
                  </button>
                  <button
                    type="button"
                    className="ws-mini-btn"
                    disabled={readOnly}
                    onClick={() => {
                      const cur = ensureShapeData(selectedShape);
                      if (!cur.outputs.some((o) => o.name.toLowerCase() === selectedShape.text.toLowerCase())) {
                        onUpdateShape({
                          shapeData: {
                            ...cur,
                            outputs: [...cur.outputs, { id: uid("y"), name: selectedShape.text }],
                          },
                          visibleDataBadges: Array.from(new Set([...(selectedShape.visibleDataBadges || []), "xy"])),
                        });
                      }
                    }}
                  >
                    Make Y Variable
                  </button>
                </div>

                <label className="ws-fld">
                  <span>RCA Status</span>
                  <button
                    type="button"
                    disabled={readOnly}
                    className={`ws-pill-toggle ${selectedShape.isConfirmedRootCause ? "active" : ""}`}
                    onClick={() =>
                      onUpdateShape({ isConfirmedRootCause: !selectedShape.isConfirmedRootCause })
                    }
                  >
                    {selectedShape.isConfirmedRootCause ? "Confirmed Root Cause (RCA)" : "Mark as Root Cause"}
                  </button>
                </label>
              </div>

              <div className="ws-insp-section">
                <div className="ws-insp-title">
                  <span>Colors &amp; Styling</span>
                  {(selectedShape.fill || selectedShape.stroke || selectedShape.textColor) && (
                    <button
                      type="button"
                      className="ws-mini-btn"
                      disabled={readOnly}
                      onClick={() => onUpdateShape({ fill: undefined, stroke: undefined, textColor: undefined })}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="ws-subhead">Fill Color</div>
                <div className="ws-swatch-row">
                  {FILL_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={readOnly}
                      className={`ws-swatch-dot ${selectedShape.fill === hex ? "active" : ""}`}
                      style={{ background: hex }}
                      onClick={() => onUpdateShape({ fill: hex })}
                      title={`Fill ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    className="ws-color-input"
                    disabled={readOnly}
                    value={selectedShape.fill || "#FFFFFF"}
                    onChange={(e) => onUpdateShape({ fill: e.target.value })}
                    title="Custom Fill Color"
                  />
                </div>

                <div className="ws-subhead">Border / Stroke Color</div>
                <div className="ws-swatch-row">
                  {STROKE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={readOnly}
                      className={`ws-swatch-dot ${selectedShape.stroke === hex ? "active" : ""}`}
                      style={{ background: hex }}
                      onClick={() => onUpdateShape({ stroke: hex })}
                      title={`Border ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    className="ws-color-input"
                    disabled={readOnly}
                    value={selectedShape.stroke || "#334155"}
                    onChange={(e) => onUpdateShape({ stroke: e.target.value })}
                    title="Custom Border Color"
                  />
                </div>

                <div className="ws-subhead">Text Color</div>
                <div className="ws-swatch-row">
                  {TEXT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={readOnly}
                      className={`ws-swatch-dot ${selectedShape.textColor === hex ? "active" : ""}`}
                      style={{ background: hex }}
                      onClick={() => onUpdateShape({ textColor: hex })}
                      title={`Text ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    className="ws-color-input"
                    disabled={readOnly}
                    value={selectedShape.textColor || "#0F172A"}
                    onChange={(e) => onUpdateShape({ textColor: e.target.value })}
                    title="Custom Text Color"
                  />
                </div>
              </div>

              <div className="ws-insp-section">
                <div className="ws-insp-title">Layout &amp; Geometry</div>
                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>X Pos</span>
                    <input
                      type="number"
                      disabled={readOnly || selectedShape.locked}
                      value={Math.round(selectedShape.x)}
                      onChange={(e) => onUpdateShape({ x: Number(e.target.value) || 0 })}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Y Pos</span>
                    <input
                      type="number"
                      disabled={readOnly || selectedShape.locked}
                      value={Math.round(selectedShape.y)}
                      onChange={(e) => onUpdateShape({ y: Number(e.target.value) || 0 })}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Width</span>
                    <input
                      type="number"
                      min={48}
                      disabled={readOnly || selectedShape.locked}
                      value={Math.round(selectedShape.width)}
                      onChange={(e) => onUpdateShape({ width: Math.max(48, Number(e.target.value) || 48) })}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Height</span>
                    <input
                      type="number"
                      min={32}
                      disabled={readOnly || selectedShape.locked}
                      value={Math.round(selectedShape.height)}
                      onChange={(e) => onUpdateShape({ height: Math.max(32, Number(e.target.value) || 32) })}
                    />
                  </label>
                </div>
                {!isFishbone && (
                  <div className="ws-row-2" style={{ marginTop: 4 }}>
                    <label className="ws-fld">
                      <span>Rotation (°)</span>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        step={15}
                        disabled={readOnly || selectedShape.locked}
                        value={Math.round(selectedShape.rotation || 0)}
                        onChange={(e) => onUpdateShape({ rotation: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <div className="ws-fld" style={{ justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="ws-mini-btn"
                        disabled={readOnly || selectedShape.locked || !(selectedShape.rotation)}
                        onClick={() => onUpdateShape({ rotation: 0 })}
                      >
                        Reset 0°
                      </button>
                    </div>
                  </div>
                )}

                {isCrossFunc && (doc.swimlanes?.length || doc.phases?.length) ? (
                  <div className="ws-row-2" style={{ marginTop: 4 }}>
                    {doc.swimlanes && (
                      <label className="ws-fld">
                        <span>Swimlane</span>
                        <select
                          disabled={readOnly}
                          value={selectedShape.laneId || ""}
                          onChange={(e) => onUpdateShape({ laneId: e.target.value || undefined })}
                        >
                          <option value="">Unassigned</option>
                          {doc.swimlanes.map((l) => (
                            <option key={l.id} value={l.id}>{l.label}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {doc.phases && (
                      <label className="ws-fld">
                        <span>Phase</span>
                        <select
                          disabled={readOnly}
                          value={selectedShape.phaseId || ""}
                          onChange={(e) => onUpdateShape({ phaseId: e.target.value || undefined })}
                        >
                          <option value="">Unassigned</option>
                          {doc.phases.map((p) => (
                            <option key={p.id} value={p.id}>{p.label}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                ) : null}
              </div>
            </>
          )}

          {activeTab === "data" && (
            <>
              <div className="ws-insp-section">
                <div className="ws-insp-title">Process &amp; Quality Metrics</div>
                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>Yield %</span>
                    <input
                      type="number"
                      step="0.1"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.process?.yieldPct ?? ""}
                      onChange={(e) => patchProcess(selectedShape, "yieldPct", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>DPMO</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.process?.dpmo ?? ""}
                      onChange={(e) => patchProcess(selectedShape, "dpmo", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Defect Rate %</span>
                    <input
                      type="number"
                      step="0.1"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.process?.defectRatePct ?? ""}
                      onChange={(e) => patchProcess(selectedShape, "defectRatePct", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Rework %</span>
                    <input
                      type="number"
                      step="0.1"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.process?.reworkPct ?? ""}
                      onChange={(e) => patchProcess(selectedShape, "reworkPct", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Scrap Cost ($)</span>
                    <input
                      type="number"
                      step="1"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.process?.scrapCost ?? ""}
                      onChange={(e) => patchProcess(selectedShape, "scrapCost", e.target.value)}
                    />
                  </label>
                </div>
              </div>

              <div className="ws-insp-section">
                <div className="ws-insp-title">Lean &amp; VSM Flow Parameters</div>
                <div className="ws-row-2">
                  <label className="ws-fld">
                    <span>Cycle Time</span>
                    <div className="ws-unit-row">
                      <input
                        type="number"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.cycleTime ?? ""}
                        onChange={(e) => patchLean(selectedShape, "cycleTime", e.target.value)}
                      />
                      <select
                        aria-label="Cycle Time Unit"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.cycleTimeUnit || "sec"}
                        onChange={(e) => {
                          const cur = ensureShapeData(selectedShape);
                          onUpdateShape({ shapeData: { ...cur, lean: { ...cur.lean, cycleTimeUnit: e.target.value as "sec" | "min" | "hr" } } });
                        }}
                      >
                        <option value="sec">sec</option>
                        <option value="min">min</option>
                        <option value="hr">hr</option>
                      </select>
                    </div>
                  </label>
                  <label className="ws-fld">
                    <span>VA Time</span>
                    <div className="ws-unit-row">
                      <input
                        type="number"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.vaTime ?? ""}
                        onChange={(e) => patchLean(selectedShape, "vaTime", e.target.value)}
                      />
                      <select
                        aria-label="VA Time Unit"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.vaTimeUnit || "sec"}
                        onChange={(e) => {
                          const cur = ensureShapeData(selectedShape);
                          onUpdateShape({ shapeData: { ...cur, lean: { ...cur.lean, vaTimeUnit: e.target.value as "sec" | "min" | "hr" } } });
                        }}
                      >
                        <option value="sec">sec</option>
                        <option value="min">min</option>
                        <option value="hr">hr</option>
                      </select>
                    </div>
                  </label>
                  <label className="ws-fld">
                    <span>NVA Time (s)</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.nvaTime ?? ""}
                      onChange={(e) => patchLean(selectedShape, "nvaTime", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Setup C/O</span>
                    <div className="ws-unit-row">
                      <input
                        type="number"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.setupTime ?? ""}
                        onChange={(e) => patchLean(selectedShape, "setupTime", e.target.value)}
                      />
                      <select
                        aria-label="Setup Time Unit"
                        disabled={readOnly}
                        value={selectedShape.shapeData?.lean?.setupTimeUnit || "min"}
                        onChange={(e) => {
                          const cur = ensureShapeData(selectedShape);
                          onUpdateShape({ shapeData: { ...cur, lean: { ...cur.lean, setupTimeUnit: e.target.value as "sec" | "min" | "hr" } } });
                        }}
                      >
                        <option value="sec">sec</option>
                        <option value="min">min</option>
                        <option value="hr">hr</option>
                      </select>
                    </div>
                  </label>
                  <label className="ws-fld">
                    <span>Uptime %</span>
                    <input
                      type="number"
                      step="0.5"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.uptimePct ?? ""}
                      onChange={(e) => patchLean(selectedShape, "uptimePct", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Operators (FTE)</span>
                    <input
                      type="number"
                      step="0.5"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.fte ?? ""}
                      onChange={(e) => patchLean(selectedShape, "fte", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Batch Size</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.batchSize ?? ""}
                      onChange={(e) => patchLean(selectedShape, "batchSize", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>WIP Qty</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.wipQty ?? ""}
                      onChange={(e) => patchLean(selectedShape, "wipQty", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Wait Days</span>
                    <input
                      type="number"
                      step="0.25"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.waitDays ?? ""}
                      onChange={(e) => patchLean(selectedShape, "waitDays", e.target.value)}
                    />
                  </label>
                  <label className="ws-fld">
                    <span>Shifts / Day</span>
                    <input
                      type="number"
                      disabled={readOnly}
                      value={selectedShape.shapeData?.lean?.shifts ?? ""}
                      onChange={(e) => patchLean(selectedShape, "shifts", e.target.value)}
                    />
                  </label>
                </div>

                <div className="ws-subhead">Canvas Data Badges</div>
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
                    const cur = selectedShape.visibleDataBadges || [];
                    const checked = cur.includes(k);
                    return (
                      <label key={k} className="ws-chk-chip">
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={checked}
                          onChange={() =>
                            onUpdateShape({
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

              <div className="ws-insp-section">
                <div className="ws-insp-title">
                  <span>X Input Variables ({selectedShape.shapeData?.inputs?.length || 0})</span>
                </div>
                {(selectedShape.shapeData?.inputs || []).map((iv) => (
                  <div key={iv.id} className="ws-xy-row">
                    <input
                      className="ws-xy-name"
                      disabled={readOnly}
                      value={iv.name}
                      onChange={(e) => {
                        const sd = ensureShapeData(selectedShape);
                        onUpdateShape({
                          shapeData: {
                            ...sd,
                            inputs: sd.inputs.map((x) => (x.id === iv.id ? { ...x, name: e.target.value } : x)),
                          },
                        });
                      }}
                    />
                    <select
                      className="ws-xy-kind"
                      disabled={readOnly}
                      value={iv.kind}
                      onChange={(e) => {
                        const sd = ensureShapeData(selectedShape);
                        onUpdateShape({
                          shapeData: {
                            ...sd,
                            inputs: sd.inputs.map((x) =>
                              x.id === iv.id ? { ...x, kind: e.target.value as ShapeInputVar["kind"] } : x
                            ),
                          },
                        });
                      }}
                    >
                      <option value="Controllable">C</option>
                      <option value="Noise">N</option>
                      <option value="SOP">SOP</option>
                      <option value="Critical">Crit</option>
                    </select>
                    {!readOnly && (
                      <button
                        type="button"
                        className="ws-tree-del"
                        onClick={() => {
                          const sd = ensureShapeData(selectedShape);
                          onUpdateShape({
                            shapeData: { ...sd, inputs: sd.inputs.filter((x) => x.id !== iv.id) },
                          });
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {!readOnly && (
                  <div className="ws-inline-add">
                    <input
                      placeholder="New X variable..."
                      value={newXName}
                      onChange={(e) => setNewXName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddX(selectedShape)}
                    />
                    <select value={newXKind} onChange={(e) => setNewXKind(e.target.value as ShapeInputVar["kind"])}>
                      <option value="Controllable">Ctrl</option>
                      <option value="Noise">Noise</option>
                      <option value="SOP">SOP</option>
                      <option value="Critical">Crit</option>
                    </select>
                    <button type="button" onClick={() => handleAddX(selectedShape)}>
                      + X
                    </button>
                  </div>
                )}

                <div className="ws-insp-title" style={{ marginTop: 10 }}>
                  <span>Y Output Variables ({selectedShape.shapeData?.outputs?.length || 0})</span>
                </div>
                {(selectedShape.shapeData?.outputs || []).map((ov) => (
                  <div key={ov.id} className="ws-xy-row">
                    <input
                      className="ws-xy-name"
                      disabled={readOnly}
                      value={ov.name}
                      onChange={(e) => {
                        const sd = ensureShapeData(selectedShape);
                        onUpdateShape({
                          shapeData: {
                            ...sd,
                            outputs: sd.outputs.map((y) => (y.id === ov.id ? { ...y, name: e.target.value } : y)),
                          },
                        });
                      }}
                    />
                    <input
                      className="ws-xy-spec"
                      placeholder="Spec"
                      disabled={readOnly}
                      value={ov.targetSpec || ""}
                      onChange={(e) => {
                        const sd = ensureShapeData(selectedShape);
                        onUpdateShape({
                          shapeData: {
                            ...sd,
                            outputs: sd.outputs.map((y) => (y.id === ov.id ? { ...y, targetSpec: e.target.value } : y)),
                          },
                        });
                      }}
                    />
                    {!readOnly && (
                      <button
                        type="button"
                        className="ws-tree-del"
                        onClick={() => {
                          const sd = ensureShapeData(selectedShape);
                          onUpdateShape({
                            shapeData: { ...sd, outputs: sd.outputs.filter((y) => y.id !== ov.id) },
                          });
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {!readOnly && (
                  <div className="ws-inline-add">
                    <input
                      placeholder="New Y output..."
                      value={newYName}
                      onChange={(e) => setNewYName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddY(selectedShape)}
                    />
                    <input
                      style={{ maxWidth: 62 }}
                      placeholder="Spec"
                      value={newYSpec}
                      onChange={(e) => setNewYSpec(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddY(selectedShape)}
                    />
                    <button type="button" onClick={() => handleAddY(selectedShape)}>
                      + Y
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "notes" && (
            <div className="ws-insp-section">
              <div className="ws-insp-title">
                <span>Comments &amp; Review Log</span>
              </div>
              {(selectedShape.comments || []).length === 0 ? (
                <div className="ws-insp-empty" style={{ padding: "6px 0" }}>
                  No notes attached to this step yet.
                </div>
              ) : (
                (selectedShape.comments || []).map((cm) => (
                  <div key={cm.id} className={`ws-comment-item ${cm.resolved ? "resolved" : ""}`}>
                    <div className="ws-comment-top">
                      <span>{cm.author} · {cm.timestamp}</span>
                      {!readOnly && (
                        <span style={{ display: "inline-flex", gap: 4 }}>
                          <button
                            type="button"
                            className="ws-tree-del"
                            title={cm.resolved ? "Reopen Note" : "Resolve Note"}
                            onClick={() =>
                              onUpdateShape({
                                comments: (selectedShape.comments || []).map((c) =>
                                  c.id === cm.id ? { ...c, resolved: !c.resolved } : c
                                ),
                              })
                            }
                          >
                            <Check size={11} />
                          </button>
                          <button
                            type="button"
                            className="ws-tree-del"
                            title="Delete Note"
                            onClick={() =>
                              onUpdateShape({
                                comments: (selectedShape.comments || []).filter((c) => c.id !== cm.id),
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      )}
                    </div>
                    <div className="ws-comment-body">{cm.text}</div>
                  </div>
                ))
              )}
              {!readOnly && (
                <div className="ws-comment-add" style={{ marginTop: 8 }}>
                  <input
                    placeholder="Add review note (Enter to post)..."
                    value={newCommentDraft}
                    onChange={(e) => setNewCommentDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handlePostComment(selectedShape)}
                  />
                  <button type="button" onClick={() => handlePostComment(selectedShape)}>
                    Post
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      ) : selectedConnector ? (
        <div className="ws-insp-section">
          <div className="ws-insp-title">
            <span>Connector Styling &amp; Routing</span>
            {!readOnly && (
              <button
                type="button"
                className="ws-icon-btn danger"
                onClick={onDeleteSelection}
                title="Delete Connector"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
          <label className="ws-fld">
            <span>Label</span>
            <input
              placeholder="e.g. Yes, 2x/Wk Truck..."
              disabled={readOnly}
              value={selectedConnector.label || ""}
              onChange={(e) => onUpdateConnector({ label: e.target.value })}
            />
          </label>
          <div className="ws-row-2">
            <label className="ws-fld">
              <span>Routing</span>
              <select
                disabled={readOnly}
                value={selectedConnector.routing}
                onChange={(e) => onUpdateConnector({ routing: e.target.value as ConnectorRouting })}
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
                onChange={(e) => onUpdateConnector({ lineStyle: e.target.value as ConnectorLineStyle })}
              >
                <option value="solid">Solid Flow</option>
                <option value="dashed">Dashed / Pull</option>
                <option value="dotted">Dotted</option>
                <option value="push_striped">Push Striped</option>
                <option value="lightning">Electronic (EDI)</option>
              </select>
            </label>
            <label className="ws-fld">
              <span>From Port</span>
              <select
                disabled={readOnly}
                value={selectedConnector.fromPort}
                onChange={(e) => onUpdateConnector({ fromPort: e.target.value as PortAnchor })}
              >
                <option value="AUTO">AUTO</option>
                <option value="N">North (Top)</option>
                <option value="E">East (Right)</option>
                <option value="S">South (Bottom)</option>
                <option value="W">West (Left)</option>
              </select>
            </label>
            <label className="ws-fld">
              <span>To Port</span>
              <select
                disabled={readOnly}
                value={selectedConnector.toPort}
                onChange={(e) => onUpdateConnector({ toPort: e.target.value as PortAnchor })}
              >
                <option value="AUTO">AUTO</option>
                <option value="N">North (Top)</option>
                <option value="E">East (Right)</option>
                <option value="S">South (Bottom)</option>
                <option value="W">West (Left)</option>
              </select>
            </label>
          </div>
          <label className="ws-fld">
            <span>Arrowhead</span>
            <select
              disabled={readOnly}
              value={selectedConnector.arrowEnd || "arrow"}
              onChange={(e) =>
                onUpdateConnector({ arrowEnd: e.target.value as "arrow" | "open" | "none" })
              }
            >
              <option value="arrow">Filled Arrow</option>
              <option value="none">No Arrow</option>
            </select>
          </label>
          <div className="ws-subhead">Connector Color</div>
          <div className="ws-swatch-row">
            {STROKE_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                disabled={readOnly}
                className={`ws-swatch-dot ${selectedConnector.stroke === hex ? "active" : ""}`}
                style={{ background: hex }}
                onClick={() => onUpdateConnector({ stroke: hex })}
              />
            ))}
            <input
              type="color"
              className="ws-color-input"
              disabled={readOnly}
              value={selectedConnector.stroke || "#64748B"}
              onChange={(e) => onUpdateConnector({ stroke: e.target.value })}
            />
          </div>
          {!readOnly && (
            <button
              type="button"
              className="ws-tb-btn"
              style={{ marginTop: 10, width: "100%", justifyContent: "center" }}
              onClick={onReverseConnector}
            >
              <ArrowLeftRight size={13} /> Reverse Flow Direction
            </button>
          )}
        </div>
      ) : (
        <div className="ws-insp-empty">
          Click any <strong>shape</strong> or <strong>connector</strong> to open its full Design, Lean/Process Data, X/Y Variables, and Comments editor.
          <div className="ws-insp-hint">
            Navigation: Scroll / Trackpad or Space+Drag to pan • Ctrl+Scroll to zoom • Drag Minimap or edge scrollbars.
          </div>
        </div>
      )}
    </aside>
  );
};
