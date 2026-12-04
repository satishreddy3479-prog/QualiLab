import React from "react";
import { CanvasShape } from "../types";

interface ShapeSvgProps {
  shape: CanvasShape;
  isDark: boolean;
  isFishbone?: boolean;
  isSelected: boolean;
  showPorts?: boolean;
  showBadges?: boolean;
  showComments?: boolean;
  isResizing?: boolean;
  isRotating?: boolean;
  isOverTakt?: boolean;
  isBottleneck?: boolean;
  isEditingText: boolean;
  editDraft: string;
  onEditDraftChange: (val: string) => void;
  onCommitEdit: () => void;
  onMouseDown: (e: React.MouseEvent) => void;
  onDoubleClick: (e: React.MouseEvent) => void;
  onPortClick?: (port: "N" | "E" | "S" | "W", e: React.MouseEvent) => void;
  onStartResize?: (handle: string, e: React.MouseEvent) => void;
  onStartRotate?: (e: React.MouseEvent) => void;
  onAddSubCause?: (shape: CanvasShape) => void;
  childCount?: number;
  onToggleCollapse?: (shapeId: string) => void;
  onQuickSpawn?: (shape: CanvasShape, dir: "N" | "E" | "S" | "W") => void;
  onHoverQuickSpawn?: (shape: CanvasShape, dir: "N" | "E" | "S" | "W") => void;
}

function wrapSvgLines(text: string, maxW: number, fontSize: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return [""];
  const maxChars = Math.max(7, Math.floor(maxW / Math.max(5.5, fontSize * 0.56)));
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const cand = cur ? `${cur} ${word}` : word;
    if (cand.length <= maxChars) {
      cur = cand;
    } else {
      if (cur) lines.push(cur);
      cur = word.length > maxChars ? `${word.slice(0, Math.max(4, maxChars - 1))}…` : word;
    }
    if (lines.length >= maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 1) {
    const last = lines[maxLines - 1];
    if (!last.endsWith("…")) {
      lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, last.length - 1)}…` : `${last}…`;
    }
  }
  return lines.length > 0 ? lines : [text];
}

function renderGeometry(shape: CanvasShape, isDark: boolean, isFishbone: boolean) {
  const { width: w, height: h, shapeType } = shape;
  const fill = shape.fill || (isDark ? "#182338" : "#FFFFFF");
  const stroke = shape.stroke || (isDark ? "#64748B" : "#334155");
  const sw = 1.6;

  switch (shapeType) {
    case "terminator":
      return <rect x={0} y={0} width={w} height={h} rx={h / 2} ry={h / 2} fill={shape.fill || (isDark ? "#1E293B" : "#EEF2FF")} stroke={shape.stroke || "#4F46E5"} strokeWidth={sw} />;
    case "decision":
      return (
        <polygon
          points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`}
          fill={shape.fill || (isDark ? "#231E3A" : "#FEF3C7")}
          stroke={shape.stroke || "#D97706"}
          strokeWidth={sw}
        />
      );
    case "subprocess":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={12} y1={0} x2={12} y2={h} stroke={stroke} strokeWidth={1.3} />
          <line x1={w - 12} y1={0} x2={w - 12} y2={h} stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    case "document":
      return (
        <path
          d={`M0,0 H${w} V${h - 10} Q${w * 0.75},${h + 4} ${w * 0.5},${h - 8} T0,${h - 8} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "multi_document":
      return (
        <g>
          <rect x={8} y={0} width={w - 8} height={h - 10} rx={2} fill={fill} stroke={stroke} strokeWidth={1.2} />
          <path
            d={`M0,8 H${w - 8} V${h - 8} Q${w * 0.65},${h + 3} ${w * 0.45},${h - 6} T0,${h - 6} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
        </g>
      );
    case "data_io":
      return (
        <polygon
          points={`16,0 ${w},0 ${w - 16},${h} 0,${h}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "manual_op":
      return (
        <polygon
          points={`0,0 ${w},0 ${w - 14},${h} 14,${h}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "manual_input":
      return (
        <polygon
          points={`0,12 ${w},0 ${w},${h} 0,${h}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "delay":
      return (
        <path
          d={`M0,0 H${w - h / 2} A${h / 2},${h / 2} 0 0,1 ${w - h / 2},${h} H0 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "database":
      return (
        <g>
          <path d={`M0,10 A${w / 2},10 0 0,1 ${w},10 V${h - 10} A${w / 2},10 0 0,1 0,${h - 10} Z`} fill={fill} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w / 2} cy={10} rx={w / 2} ry={10} fill={fill} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    case "stored_data":
      return (
        <path
          d={`M14,0 H${w} Q${w - 14},${h / 2} ${w},${h} H14 Q0,${h / 2} 14,0 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "internal_storage":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={14} y1={0} x2={14} y2={h} stroke={stroke} strokeWidth={1.2} />
          <line x1={0} y1={14} x2={w} y2={14} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case "preparation":
      return (
        <polygon
          points={`16,0 ${w - 16},0 ${w},${h / 2} ${w - 16},${h} 16,${h} 0,${h / 2}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "inspection":
      return <rect x={w * 0.15} y={0} width={w * 0.7} height={h} rx={2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "transport":
      return (
        <polygon
          points={`0,${h * 0.25} ${w * 0.65},${h * 0.25} ${w * 0.65},0 ${w},${h / 2} ${w * 0.65},${h} ${w * 0.65},${h * 0.75} 0,${h * 0.75}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "storage":
      return (
        <polygon
          points={`0,0 ${w},0 ${w / 2},${h}`}
          fill={shape.fill || (isDark ? "#2E2216" : "#FFF7ED")}
          stroke={shape.stroke || "#EA580C"}
          strokeWidth={sw}
        />
      );
    case "off_page":
      return (
        <polygon
          points={`0,0 ${w},0 ${w},${h * 0.65} ${w / 2},${h} 0,${h * 0.65}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "connector_circle":
      return <ellipse cx={w / 2} cy={h / 2} rx={Math.min(w, h) / 2} ry={Math.min(w, h) / 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "callout":
      return (
        <path
          d={`M0,6 Q0,0 6,0 H${w - 6} Q${w},0 ${w},6 V${h - 14} Q${w},${h - 8} ${w - 6},${h - 8} H28 L14,${h} L18,${h - 8} H6 Q0,${h - 8} 0,${h - 14} Z`}
          fill={shape.fill || (isDark ? "#1E293B" : "#FEFCE8")}
          stroke={shape.stroke || "#CA8A04"}
          strokeWidth={sw}
        />
      );
    // --- Lean VSM Shapes ---
    case "vsm_customer":
    case "vsm_supplier": {
      const vStroke = shape.stroke || "#1D4ED8";
      const vFill =
        shape.fill ||
        (shapeType === "vsm_customer"
          ? isDark
            ? "#172554"
            : "#DBEAFE"
          : isDark
            ? "#1E293B"
            : "#F1F5F9");
      return (
        <g>
          <path
            d={`M0,22 L${w * 0.33},6 V22 L${w * 0.66},6 V22 L${w},6 V${h} H0 Z`}
            fill={vFill}
            stroke={vStroke}
            strokeWidth={sw}
          />
        </g>
      );
    }
    case "vsm_prod_control": {
      const pStroke = shape.stroke || "#2563EB";
      const pFill = shape.fill || (isDark ? "#1E293B" : "#EFF6FF");
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={pFill} stroke={pStroke} strokeWidth={sw} />
          <line x1={0} y1={22} x2={w} y2={22} stroke={pStroke} strokeWidth={1.2} />
        </g>
      );
    }
    case "vsm_process":
    case "vsm_workcell": {
      const lean = shape.shapeData?.lean;
      const proc = shape.shapeData?.process;
      const procStroke = shape.stroke || "#0F766E";
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} stroke={procStroke} strokeWidth={sw} />
          <rect x={0} y={0} width={w} height={26} rx={3} fill={shape.fill || (isDark ? "#0F3D3E" : "#CCFBF1")} stroke={procStroke} strokeWidth={1.2} />
          {/* Operator eye icon bottom-left of header */}
          <circle cx={14} cy={38} r={4} fill="none" stroke={stroke} strokeWidth={1.2} />
          <path d="M8,49 Q14,43 20,49" fill="none" stroke={stroke} strokeWidth={1.2} />
          {/* Attached VSM Data Box metrics inside lower half */}
          <line x1={0} y1={54} x2={w} y2={54} stroke={stroke} strokeWidth={1} strokeOpacity={0.35} />
          <text x={8} y={68} fontSize={9.5} fill={isDark ? "#CBD5E1" : "#334155"} fontFamily="var(--mt-mono)">
            {`C/T:${lean?.cycleTime ?? "-"}s  VA:${lean?.vaTime ?? "-"}s`}
          </text>
          <text x={8} y={82} fontSize={9.5} fill={isDark ? "#CBD5E1" : "#334155"} fontFamily="var(--mt-mono)">
            {`C/O:${lean?.setupTime ?? "-"}m  Up:${lean?.uptimePct ?? 100}%`}
          </text>
          <text x={8} y={96} fontSize={9.5} fill={isDark ? "#CBD5E1" : "#334155"} fontFamily="var(--mt-mono)">
            {`Yld:${proc?.yieldPct ?? 100}%  Op:${lean?.fte ?? 1}`}
          </text>
        </g>
      );
    }
    case "vsm_inventory":
    case "vsm_safety_stock": {
      const days = shape.shapeData?.lean?.waitDays;
      const qty = shape.shapeData?.lean?.wipQty;
      const invStroke = shape.stroke || "#D97706";
      const invFill = shape.fill || (isDark ? "#3B2810" : "#FEF3C7");
      return (
        <g>
          <polygon points={`${w / 2},4 ${w - 4},${h - 18} 4,${h - 18}`} fill={invFill} stroke={invStroke} strokeWidth={sw} />
          <text x={w / 2} y={h * 0.56} textAnchor="middle" fontSize={12} fontWeight={700} fill={invStroke}>
            I
          </text>
          <text x={w / 2} y={h - 4} textAnchor="middle" fontSize={9.5} fill={isDark ? "#FCD34D" : "#78350F"} fontFamily="var(--mt-mono)">
            {`${qty ?? 0}u · ${days ?? 0}d`}
          </text>
        </g>
      );
    }
    case "vsm_supermarket": {
      const smStroke = shape.stroke || "#059669";
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} fill={fill} stroke={smStroke} strokeWidth={sw} />
          <line x1={w * 0.5} y1={0} x2={w * 0.5} y2={h} stroke={smStroke} strokeWidth={1.2} />
          <line x1={0} y1={h * 0.33} x2={w} y2={h * 0.33} stroke={smStroke} strokeWidth={1.2} />
          <line x1={0} y1={h * 0.66} x2={w} y2={h * 0.66} stroke={smStroke} strokeWidth={1.2} />
        </g>
      );
    }
    case "vsm_fifo": {
      const fStroke = shape.stroke || "#0284C7";
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} fill={shape.fill || (isDark ? "#1E293B" : "#F8FAFC")} stroke={fStroke} strokeWidth={sw} />
          <text x={w / 2} y={h * 0.62} textAnchor="middle" fontSize={11} fontWeight={700} fill={fStroke}>
            FIFO →
          </text>
        </g>
      );
    }
    case "vsm_kaizen_burst":
      return (
        <polygon
          points={`0,${h * 0.5} ${w * 0.16},${h * 0.25} ${w * 0.12},0 ${w * 0.38},${h * 0.18} ${w * 0.55},0 ${w * 0.68},${h * 0.2} ${w * 0.92},4 ${w * 0.84},${h * 0.38} ${w},${h * 0.55} ${w * 0.8},${h * 0.72} ${w * 0.88},${h} ${w * 0.6},${h * 0.84} ${w * 0.42},${h} ${w * 0.3},${h * 0.8} ${w * 0.08},${h * 0.94} ${w * 0.18},${h * 0.65}`}
          fill={shape.fill || (isDark ? "#451A03" : "#FEF08A")}
          stroke={shape.stroke || "#DC2626"}
          strokeWidth={1.5}
        />
      );
    case "vsm_go_see":
      return (
        <g>
          <circle cx={w * 0.3} cy={h / 2} r={Math.min(w, h) * 0.26} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={w * 0.7} cy={h / 2} r={Math.min(w, h) * 0.26} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={w * 0.45} y1={h / 2} x2={w * 0.55} y2={h / 2} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    case "vsm_truck":
      return (
        <g>
          <rect x={0} y={4} width={w * 0.68} height={h - 14} rx={2} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points={`${w * 0.68},12 ${w * 0.92},12 ${w},${h * 0.48} ${w},${h - 10} ${w * 0.68},${h - 10}`} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={w * 0.22} cy={h - 7} r={6} fill={stroke} />
          <circle cx={w * 0.82} cy={h - 7} r={6} fill={stroke} />
        </g>
      );
    case "vsm_kanban_post":
    case "vsm_prod_kanban":
    case "vsm_withdraw_kanban":
      return (
        <rect
          x={0}
          y={0}
          width={w}
          height={h}
          rx={3}
          fill={shape.fill || (isDark ? "#1E3A8A" : "#E0E7FF")}
          stroke={shape.stroke || "#4338CA"}
          strokeWidth={sw}
        />
      );
    case "vsm_signal_kanban":
      return (
        <polygon
          points={`0,0 ${w},0 ${w / 2},${h}`}
          fill={shape.fill || (isDark ? "#451A03" : "#FEF3C7")}
          stroke={shape.stroke || "#D97706"}
          strokeWidth={sw}
        />
      );
    case "vsm_pull_ball":
      return (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2}
          ry={h / 2}
          fill={shape.fill || (isDark ? "#064E3B" : "#D1FAE5")}
          stroke={shape.stroke || "#059669"}
          strokeWidth={sw}
        />
      );
    // --- Brainstorming / SIPOC ---
    case "brain_root":
      if (isFishbone) {
        return (
          <rect
            x={0}
            y={0}
            width={w}
            height={h}
            rx={12}
            fill={shape.fill || (isDark ? "#3F1D2B" : "#FFE4E6")}
            stroke={shape.stroke || "#E11D48"}
            strokeWidth={2.2}
          />
        );
      }
      return <rect x={0} y={0} width={w} height={h} rx={10} fill={shape.fill || (isDark ? "#312E81" : "#EEF2FF")} stroke={shape.stroke || "#4F46E5"} strokeWidth={2} />;
    case "brain_category":
      if (isFishbone) {
        return (
          <rect
            x={0}
            y={0}
            width={w}
            height={h}
            rx={5}
            fill={shape.fill || (isDark ? "#422006" : "#FEF08A")}
            stroke={shape.stroke || (isDark ? "#FACC15" : "#CA8A04")}
            strokeWidth={1.8}
          />
        );
      }
      return <rect x={0} y={0} width={w} height={h} rx={8} fill={shape.fill || (isDark ? "#0F3D3E" : "#ECFEFF")} stroke={shape.stroke || "#0891B2"} strokeWidth={1.6} />;
    case "brain_cause": {
      if (isFishbone) {
        const lvl = Number(shape.extra?.level ?? 1);
        const defaultStroke = lvl >= 2 ? "#EC4899" : "#10B981";
        return (
          <g>
            <rect
              x={0}
              y={0}
              width={w}
              height={h}
              rx={5}
              fill={shape.fill || (isDark ? "#0F172A" : "#FFFFFF")}
              stroke={shape.isConfirmedRootCause ? "#DC2626" : (shape.stroke || defaultStroke)}
              strokeWidth={shape.isConfirmedRootCause ? 2.2 : 1.3}
            />
          </g>
        );
      }
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={fill} stroke={shape.isConfirmedRootCause ? "#DC2626" : stroke} strokeWidth={shape.isConfirmedRootCause ? 2.2 : 1.2} />
          <line x1={0} y1={h} x2={w} y2={h} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    }
    case "brain_node":
      return <rect x={0} y={0} width={w} height={h} rx={8} fill={fill} stroke={shape.isConfirmedRootCause ? "#DC2626" : (shape.stroke || stroke)} strokeWidth={shape.isConfirmedRootCause ? 2.2 : 1.4} />;
    case "sipoc_col":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <rect x={0} y={0} width={w} height={36} rx={8} fill={isDark ? "#1E293B" : "#EEF2FF"} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case "geo_triangle":
    case "fta_transfer":
      return <polygon points={`${w / 2},2 ${w - 2},${h - 2} 2,${h - 2}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "geo_hexagon":
      return <polygon points={`${w * 0.22},2 ${w * 0.78},2 ${w - 2},${h / 2} ${w * 0.78},${h - 2} ${w * 0.22},${h - 2} 2,${h / 2}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "geo_circle":
    case "fta_basic_event":
      return <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 2} ry={h / 2 - 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "geo_star":
      return (
        <polygon
          points={`${w * 0.5},2 ${w * 0.62},${h * 0.36} ${w - 2},${h * 0.36} ${w * 0.7},${h * 0.58} ${w * 0.8},${h - 2} ${w * 0.5},${h * 0.74} ${w * 0.2},${h - 2} ${w * 0.3},${h * 0.58} 2,${h * 0.36} ${w * 0.38},${h * 0.36}`}
          fill={shape.fill || "#FEF08A"}
          stroke={shape.stroke || "#CA8A04"}
          strokeWidth={sw}
        />
      );
    case "geo_cloud":
      return (
        <path
          d={`M${w * 0.24},${h * 0.78} C${w * 0.06},${h * 0.78} 2,${h * 0.62} ${w * 0.1},${h * 0.46} C${w * 0.08},${h * 0.22} ${w * 0.28},${h * 0.12} ${w * 0.44},${h * 0.24} C${w * 0.56},${h * 0.06} ${w * 0.8},${h * 0.14} ${w * 0.82},${h * 0.38} C${w - 2},${h * 0.44} ${w * 0.96},${h * 0.78} ${w * 0.78},${h * 0.78} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "geo_cube":
      return (
        <g>
          <polygon points={`10,2 ${w - 2},2 ${w - 10},12 2,12`} fill={isDark ? "#334155" : "#E2E8F0"} stroke={stroke} strokeWidth={1.3} />
          <rect x={2} y={12} width={w - 12} height={h - 14} fill={fill} stroke={stroke} strokeWidth={1.4} />
          <polygon points={`${w - 10},12 ${w - 2},2 ${w - 2},${h - 12} ${w - 10},${h - 2}`} fill={isDark ? "#1E293B" : "#CBD5E1"} stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    case "fta_and":
      return <path d={`M2,${h - 2} V${h * 0.45} A${(w - 4) / 2},${h * 0.43} 0 0,1 ${w - 2},${h * 0.45} V${h - 2} Z`} fill={shape.fill || "#EEF2FF"} stroke={shape.stroke || "#4F46E5"} strokeWidth={sw} />;
    case "fta_or":
    case "fta_xor":
      return (
        <g>
          <path d={`M2,${h - 2} Q2,${h * 0.2} ${w / 2},2 Q${w - 2},${h * 0.2} ${w - 2},${h - 2} Q${w / 2},${h * 0.74} 2,${h - 2} Z`} fill={shape.fill || "#FEF3C7"} stroke={shape.stroke || "#D97706"} strokeWidth={sw} />
          {shapeType === "fta_xor" && <path d={`M4,${h - 8} Q${w / 2},${h * 0.66} ${w - 4},${h - 8}`} fill="none" stroke={shape.stroke || "#D97706"} strokeWidth={1.2} />}
        </g>
      );
    case "fta_undeveloped":
      return <polygon points={`${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "tqm_operation":
    case "tqm_metric":
    case "tqm_external":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={shapeType === "tqm_metric" ? 12 : 4} fill={shape.fill || (shapeType === "tqm_external" ? "#F8FAFC" : "#FFFFFF")} stroke={stroke} strokeWidth={sw} strokeDasharray={shapeType === "tqm_external" ? "5 3" : undefined} />
          <line x1={0} y1={18} x2={w} y2={18} stroke={stroke} strokeWidth={1} />
        </g>
      );
    case "lss_waste":
    case "lss_cycletime":
    case "lss_complicated":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={shape.fill || (shapeType === "lss_waste" ? "#FEF2F2" : "#ECFDF5")} stroke={shape.stroke || (shapeType === "lss_waste" ? "#DC2626" : "#059669")} strokeWidth={sw} />
        </g>
      );
    case "arr_right":
      return <polygon points={`2,${h * 0.28} ${w * 0.68},${h * 0.28} ${w * 0.68},2 ${w - 2},${h / 2} ${w * 0.68},${h - 2} ${w * 0.68},${h * 0.72} 2,${h * 0.72}`} fill={shape.fill || "#DBEAFE"} stroke={shape.stroke || "#2563EB"} strokeWidth={sw} />;
    case "arr_double":
      return <polygon points={`2,${h / 2} ${w * 0.24},2 ${w * 0.24},${h * 0.3} ${w * 0.76},${h * 0.3} ${w * 0.76},2 ${w - 2},${h / 2} ${w * 0.76},${h - 2} ${w * 0.76},${h * 0.7} ${w * 0.24},${h * 0.7} ${w * 0.24},${h - 2}`} fill={shape.fill || "#DBEAFE"} stroke={shape.stroke || "#2563EB"} strokeWidth={sw} />;
    case "arr_curved":
    case "arr_circular":
      return (
        <g>
          <path d={`M10,${h * 0.7} C10,${h * 0.15} ${w - 18},${h * 0.15} ${w - 14},${h * 0.68}`} fill="none" stroke={shape.stroke || "#2563EB"} strokeWidth={4} />
          <polygon points={`${w - 22},${h * 0.62} ${w - 6},${h * 0.62} ${w - 14},${h - 4}`} fill={shape.stroke || "#2563EB"} />
        </g>
      );
    case "pe_tank":
      return (
        <g>
          <rect x={4} y={10} width={w - 8} height={h - 20} rx={12} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={12} y1={10} x2={12} y2={h - 10} stroke={stroke} strokeWidth={1} strokeOpacity={0.45} />
        </g>
      );
    case "pe_mixer":
    case "pe_exchanger":
      return (
        <g>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 4} ry={h / 2 - 4} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d={`M8,${h / 2} L${w * 0.35},${h * 0.28} L${w * 0.65},${h * 0.72} L${w - 8},${h / 2}`} fill="none" stroke={stroke} strokeWidth={1.5} />
        </g>
      );
    case "pe_pump":
      return (
        <g>
          <circle cx={w * 0.45} cy={h / 2} r={Math.min(w, h) * 0.36} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={w * 0.45} y1={h * 0.14} x2={w - 4} y2={h * 0.14} stroke={stroke} strokeWidth={2} />
        </g>
      );
    case "pe_valve":
      return <polygon points={`4,6 ${w / 2},${h / 2} 4,${h - 6}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case "pe_conveyor":
      return (
        <g>
          <rect x={4} y={h * 0.32} width={w - 8} height={h * 0.36} rx={h * 0.18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={18} cy={h / 2} r={5} fill="none" stroke={stroke} strokeWidth={1.4} />
          <circle cx={w - 18} cy={h / 2} r={5} fill="none" stroke={stroke} strokeWidth={1.4} />
        </g>
      );
    case "text_box":
      return <rect x={0} y={0} width={w} height={h} rx={3} fill="transparent" stroke={shape.stroke || stroke} strokeWidth={1} strokeDasharray="3 3" />;
    case "image_placeholder":
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={isDark ? "#0F172A" : "#F8FAFC"} stroke={stroke} strokeWidth={1.4} strokeDasharray="5 3" />
          <polygon points={`10,${h - 10} ${w * 0.38},${h * 0.45} ${w * 0.62},${h - 10}`} fill="rgba(148,163,184,0.35)" />
        </g>
      );
    case "sticky_note":
      return (
        <g>
          <polygon points={`0,0 ${w},0 ${w},${h - 14} ${w - 14},${h} 0,${h}`} fill={shape.fill || "#FEF08A"} stroke={shape.stroke || "#CA8A04"} strokeWidth={1.4} />
          <polygon points={`${w - 14},${h} ${w - 14},${h - 14} ${w},${h - 14}`} fill="#EAB308" />
        </g>
      );
    case "speech_bubble":
      return (
        <path
          d={`M8,2 H${w - 8} Q${w - 2},2 ${w - 2},8 V${h - 16} Q${w - 2},${h - 10} ${w - 8},${h - 10} H${w * 0.38} L${w * 0.22},${h - 2} L${w * 0.26},${h - 10} H8 Q2,${h - 10} 2,${h - 16} V8 Q2,2 8,2 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    case "process":
    default:
      return <rect x={0} y={0} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />;
  }
}

export const ShapeSvg: React.FC<ShapeSvgProps> = ({
  shape,
  isDark,
  isFishbone = false,
  isSelected,
  showPorts = false,
  showBadges = true,
  showComments = true,
  isResizing = false,
  isRotating = false,
  isOverTakt = false,
  isBottleneck = false,
  isEditingText,
  editDraft,
  onEditDraftChange,
  onCommitEdit,
  onMouseDown,
  onDoubleClick,
  onPortClick,
  onStartResize,
  onStartRotate,
  onAddSubCause,
  childCount = 0,
  onToggleCollapse,
  onQuickSpawn,
  onHoverQuickSpawn,
}) => {
  const textColor = shape.textColor || (isDark ? "#F1F5F9" : "#0F172A");
  const { width: w, height: h } = shape;
  const rot = shape.rotation || 0;
  const hasAttachedData = Boolean(
    (shape.shapeData?.inputs?.length || 0) > 0 ||
      (shape.shapeData?.outputs?.length || 0) > 0 ||
      shape.shapeData?.process?.yieldPct !== undefined ||
      shape.shapeData?.process?.dpmo !== undefined ||
      shape.shapeData?.lean?.cycleTime !== undefined ||
      shape.shapeData?.lean?.vaTime !== undefined
  );

  const badgePills: string[] = [];
  const badges = shape.visibleDataBadges || [];
  if (badges.includes("ct") && shape.shapeData?.lean?.cycleTime !== undefined) {
    badgePills.push(`CT: ${shape.shapeData.lean.cycleTime}s`);
  }
  if (badges.includes("va") && shape.shapeData?.lean?.vaTime !== undefined) {
    badgePills.push(`VA: ${shape.shapeData.lean.vaTime}s`);
  }
  if (badges.includes("yield") && shape.shapeData?.process?.yieldPct !== undefined) {
    badgePills.push(`Y: ${shape.shapeData.process.yieldPct}%`);
  }
  if (badges.includes("dpmo") && shape.shapeData?.process?.dpmo !== undefined) {
    badgePills.push(`DPMO: ${shape.shapeData.process.dpmo}`);
  }
  if (badges.includes("xy") && ((shape.shapeData?.inputs?.length || 0) > 0 || (shape.shapeData?.outputs?.length || 0) > 0)) {
    badgePills.push(`X:${shape.shapeData?.inputs?.length || 0} Y:${shape.shapeData?.outputs?.length || 0}`);
  }

  const labelY =
    shape.shapeType === "vsm_process" || shape.shapeType === "vsm_workcell"
      ? 14
      : shape.shapeType === "sipoc_col"
        ? 20
        : shape.shapeType === "vsm_inventory" || shape.shapeType === "vsm_safety_stock"
          ? -10
          : h / 2;

  return (
    <g
      transform={`translate(${shape.x}, ${shape.y})${rot ? ` rotate(${rot}, ${w / 2}, ${h / 2})` : ""}`}
      className="ws-shape-group"
      data-shape-id={shape.id}
      data-shape-type={shape.shapeType}
      data-rect-x={shape.x}
      data-rect-y={shape.y}
      data-rect-w={w}
      data-rect-h={h}
      filter="url(#ws-node-shadow)"
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
      style={{ cursor: shape.locked ? "default" : "move" }}
    >
      {renderGeometry(shape, isDark, isFishbone)}

      {/* Over-Takt or Bottleneck glow outline */}
      {(isOverTakt || isBottleneck) && (
        <rect
          x={-3}
          y={-3}
          width={w + 6}
          height={h + 6}
          rx={8}
          fill="none"
          stroke="#EF4444"
          strokeWidth={2}
          strokeDasharray="5 3"
        />
      )}

      {/* Label / Inline Edit */}
      {isEditingText ? (
        <foreignObject x={4} y={Math.max(2, labelY - 14)} width={w - 8} height={Math.max(28, h - 8)}>
          <input
            autoFocus
            className="ws-inline-edit"
            value={editDraft}
            onChange={(e) => onEditDraftChange(e.target.value)}
            onBlur={onCommitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") onCommitEdit();
              e.stopPropagation();
            }}
          />
        </foreignObject>
      ) : (
        <g style={{ pointerEvents: "none" }}>
          {(() => {
            const fs = shape.fontSize || 12;
            const maxLines = shape.shapeType === "vsm_process" ? 1 : Math.max(1, Math.min(4, Math.floor((h - 8) / (fs * 1.25))));
            const lines = wrapSvgLines(shape.text, Math.max(40, w - 16), fs, maxLines);
            const lineH = fs * 1.22;
            const hasSub = Boolean(shape.subtitle && shape.shapeType !== "vsm_process" && shape.shapeType !== "sipoc_col");
            const startY = labelY - ((lines.length - 1) * lineH) / 2 - (hasSub ? 7 : 0);
            return (
              <text
                x={w / 2}
                y={startY}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                fontSize={fs}
                fontWeight={shape.shapeType === "brain_root" || shape.shapeType === "vsm_process" ? 600 : 500}
                fontFamily="var(--mt-font)"
              >
                {lines.map((ln, idx) => (
                  <tspan key={idx} x={w / 2} y={startY + idx * lineH}>
                    {idx < lines.length - 1 ? `${ln} ` : ln}
                  </tspan>
                ))}
              </text>
            );
          })()}
          {shape.subtitle && shape.shapeType !== "vsm_process" && (
            <text
              x={w / 2}
              y={shape.shapeType === "sipoc_col" ? 68 : Math.min(h - 8, labelY + 14)}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={isDark ? "#94A3B8" : "#475569"}
              fontSize={10.5}
              fontFamily="var(--mt-font)"
            >
              {shape.subtitle.length > Math.max(18, Math.floor(w / 5.5)) ? `${shape.subtitle.slice(0, Math.max(16, Math.floor(w / 5.5) - 2))}…` : shape.subtitle}
            </text>
          )}
        </g>
      )}

      {/* Priority Badge */}
      {showBadges && shape.priority && (
        <g transform={`translate(${w - 18}, -8)`}>
          <circle
            cx={9}
            cy={9}
            r={9}
            fill={shape.priority === "H" ? "#DC2626" : shape.priority === "M" ? "#D97706" : "#059669"}
          />
          <text x={9} y={9.5} textAnchor="middle" dominantBaseline="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">
            {shape.priority}
          </text>
        </g>
      )}

      {/* Confirmed Root Cause X Tag */}
      {showBadges && shape.isConfirmedRootCause && (
        <g transform="translate(-8, -8)">
          <rect x={0} y={0} width={22} height={16} rx={4} fill="#DC2626" />
          <text x={11} y={8.5} textAnchor="middle" dominantBaseline="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            RCA
          </text>
        </g>
      )}

      {/* Comment Indicator */}
      {showComments && (shape.comments?.length || 0) > 0 && (
        <g transform={`translate(-6, ${h - 10})`}>
          <circle cx={7} cy={7} r={7} fill="#4F46E5" />
          <text x={7} y={7.5} textAnchor="middle" dominantBaseline="middle" fontSize={9} fontWeight={700} fill="#FFFFFF">
            {shape.comments?.length}
          </text>
        </g>
      )}

      {/* Data Cylinder Indicator Badge */}
      {showBadges && hasAttachedData && !isFishbone && (
        <g transform={`translate(${w - 15}, ${h - 14})`} className="ws-data-cyl-badge" style={{ pointerEvents: "none" }}>
          <ellipse cx={6} cy={3} rx={5.5} ry={2.2} fill="#0EA5E9" stroke="#FFFFFF" strokeWidth={0.9} />
          <path d="M0.5,3 V9.5 A5.5,2.2 0 0,0 11.5,9.5 V3" fill="#0284C7" stroke="#FFFFFF" strokeWidth={0.9} />
          <ellipse cx={6} cy={3} rx={5.5} ry={2.2} fill="#38BDF8" stroke="#FFFFFF" strokeWidth={0.8} />
        </g>
      )}

      {/* Arrange Shape Data Badges */}
      {showBadges && badgePills.length > 0 && (
        <g transform={`translate(0, ${h + 6})`} style={{ pointerEvents: "none" }}>
          <rect
            x={Math.max(0, w / 2 - 72)}
            y={0}
            width={Math.max(w, 144)}
            height={17}
            rx={4}
            fill={isDark ? "#0F172A" : "#F1F5F9"}
            stroke={isDark ? "#334155" : "#CBD5E1"}
            strokeWidth={0.9}
          />
          <text
            x={w / 2}
            y={9}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={9.5}
            fontFamily="var(--mt-mono)"
            fill={isDark ? "#CBD5E1" : "#334155"}
          >
            {badgePills.join(" | ")}
          </text>
        </g>
      )}

      {/* Brainstorm Branch Expand / Collapse Toggle (-) / (+) */}
      {childCount > 0 && onToggleCollapse && shape.shapeType !== "brain_root" && (
        <g
          className="ws-no-export"
          data-collapse-toggle={shape.id}
          transform={`translate(${w / 2}, ${shape.shapeType === "brain_category" ? h + 11 : h / 2}) translate(${shape.shapeType === "brain_category" ? 0 : w / 2 + 9}, 0)`}
          style={{ cursor: "pointer" }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(shape.id);
          }}
        >
          <circle cx={0} cy={0} r={7.5} fill="var(--mt-surface)" stroke="var(--mt-border-strong)" strokeWidth={1.3} />
          <text x={0} y={0.8} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={700} fill="var(--mt-text)">
            {shape.collapsed ? "+" : "−"}
          </text>
        </g>
      )}

      {/* Quick + Sub-Cause Trigger on Selected Fishbone Category or Cause */}
      {isSelected && isFishbone && (shape.shapeType === "brain_category" || shape.shapeType === "brain_cause") && onAddSubCause && (
        <g
          className="ws-no-export"
          transform={`translate(${w + 6}, ${h / 2 - 10})`}
          style={{ cursor: "pointer" }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onAddSubCause(shape);
          }}
        >
          <rect x={0} y={0} width={44} height={20} rx={10} fill="var(--mt-accent)" />
          <text x={22} y={10.5} textAnchor="middle" dominantBaseline="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            + Sub
          </text>
        </g>
      )}

      {/* Intelligent Directional Quick-Add (+) Arrows on Selected Flowchart / VSM Shape */}
      {isSelected && !isFishbone && !isResizing && !shape.locked && onQuickSpawn && (
        <g className="ws-no-export">
          {[
            { d: "N" as const, tx: w / 2, ty: -22 },
            { d: "E" as const, tx: w + 22, ty: h / 2 },
            { d: "S" as const, tx: w / 2, ty: h + 22 },
            { d: "W" as const, tx: -22, ty: h / 2 },
          ].map((dir) => (
            <g
              key={dir.d}
              data-quick-spawn={dir.d}
              transform={`translate(${dir.tx}, ${dir.ty})`}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseEnter={() => onHoverQuickSpawn?.(shape, dir.d)}
              onClick={(e) => {
                e.stopPropagation();
                onQuickSpawn(shape, dir.d);
              }}
            >
              <circle cx={0} cy={0} r={8.5} fill="var(--mt-surface)" stroke="var(--mt-accent)" strokeWidth={1.3} />
              <text x={0} y={0.8} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={700} fill="var(--mt-accent)">
                +
              </text>
            </g>
          ))}
        </g>
      )}

      {/* 4 Connection Ports (visible in Connect mode so Resize Handles stay unobstructed in Select mode) */}
      {showPorts && onPortClick &&
        [
          { p: "N" as const, cx: w / 2, cy: 0 },
          { p: "E" as const, cx: w, cy: h / 2 },
          { p: "S" as const, cx: w / 2, cy: h },
          { p: "W" as const, cx: 0, cy: h / 2 },
        ].map((pt) => (
          <circle
            key={pt.p}
            cx={pt.cx}
            cy={pt.cy}
            r={4.5}
            className="ws-port-dot ws-no-export"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPortClick(pt.p, e);
            }}
          />
        ))}

      {/* Selection ring & 8-way resize handles (rendered LAST = topmost z-order!) */}
      {isSelected && (
        <g className="ws-no-export">
          <rect
            x={-4}
            y={-4}
            width={w + 8}
            height={h + 8}
            rx={6}
            fill="none"
            stroke="#4F46E5"
            strokeWidth={1.6}
            strokeDasharray="4 2"
            style={{ pointerEvents: "none" }}
          />
          {!shape.locked && onStartResize &&
            [
              { k: "nw", cx: -4, cy: -4, cursor: "nwse-resize" },
              { k: "n", cx: w / 2, cy: -5, cursor: "ns-resize" },
              { k: "ne", cx: w + 4, cy: -4, cursor: "nesw-resize" },
              { k: "e", cx: w + 5, cy: h / 2, cursor: "ew-resize" },
              { k: "se", cx: w + 4, cy: h + 4, cursor: "nwse-resize" },
              { k: "s", cx: w / 2, cy: h + 5, cursor: "ns-resize" },
              { k: "sw", cx: -4, cy: h + 4, cursor: "nesw-resize" },
              { k: "w", cx: -5, cy: h / 2, cursor: "ew-resize" },
            ].map((hd) => (
              <rect
                key={hd.k}
                data-resize-handle={hd.k}
                x={hd.cx - 5}
                y={hd.cy - 5}
                width={10}
                height={10}
                rx={2}
                fill="#FFFFFF"
                stroke="#4F46E5"
                strokeWidth={1.6}
                style={{ cursor: hd.cursor }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onStartResize(hd.k, e);
                }}
              />
            ))}
          {!shape.locked && onStartRotate && !isFishbone && (
            <g className="ws-rotate-handle">
              <line x1={-4} y1={h + 4} x2={-15} y2={h + 15} stroke="#4F46E5" strokeWidth={1.4} />
              <circle
                data-rotate-handle="true"
                cx={-17}
                cy={h + 17}
                r={6}
                fill="#FFFFFF"
                stroke="#4F46E5"
                strokeWidth={1.5}
                style={{ cursor: "grab" }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onStartRotate(e);
                }}
              />
              <path d={`M -19.5 ${h + 16.5} A 3 3 0 1 1 -15.5 ${h + 19}`} fill="none" stroke="#4F46E5" strokeWidth={1.2} style={{ pointerEvents: "none" }} />
            </g>
          )}
          {isRotating && (
            <g transform={`translate(${w / 2}, ${-20})`} style={{ pointerEvents: "none" }}>
              <rect x={-26} y={-9} width={52} height={18} rx={5} fill="#0F172A" />
              <text x={0} y={0.5} textAnchor="middle" dominantBaseline="middle" fontSize={10} fontWeight={600} fill="#FFFFFF" fontFamily="var(--mt-mono)">
                {Math.round(rot)}°
              </text>
            </g>
          )}
          {isResizing && (
            <g transform={`translate(${w / 2}, ${h + 18})`} style={{ pointerEvents: "none" }}>
              <rect x={-36} y={-9} width={72} height={18} rx={5} fill="#0F172A" />
              <text x={0} y={0.5} textAnchor="middle" dominantBaseline="middle" fontSize={10} fontWeight={600} fill="#FFFFFF" fontFamily="var(--mt-mono)">
                {Math.round(w)} × {Math.round(h)}
              </text>
            </g>
          )}
        </g>
      )}
    </g>
  );
};
