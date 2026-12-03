import React from "react";
import { CanvasShape } from "../types";

interface ShapeSvgProps {
  shape: CanvasShape;
  isDark: boolean;
  isFishbone?: boolean;
  isSelected: boolean;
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
  onAddSubCause?: (shape: CanvasShape) => void;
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
  onAddSubCause,
}) => {
  const textColor = shape.textColor || (isDark ? "#F1F5F9" : "#0F172A");
  const { width: w, height: h } = shape;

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
      transform={`translate(${shape.x}, ${shape.y})`}
      className="ws-shape-group"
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

      {/* Selection ring & 8 resize handles */}
      {isSelected && (
        <g>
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
          />
          {!shape.locked && onStartResize &&
            [
              { k: "nw", cx: -4, cy: -4, cursor: "nwse-resize" },
              { k: "ne", cx: w + 4, cy: -4, cursor: "nesw-resize" },
              { k: "se", cx: w + 4, cy: h + 4, cursor: "nwse-resize" },
              { k: "sw", cx: -4, cy: h + 4, cursor: "nesw-resize" },
            ].map((hd) => (
              <rect
                key={hd.k}
                x={hd.cx - 4}
                y={hd.cy - 4}
                width={8}
                height={8}
                rx={1.5}
                fill="#FFFFFF"
                stroke="#4F46E5"
                strokeWidth={1.5}
                style={{ cursor: hd.cursor }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onStartResize(hd.k, e);
                }}
              />
            ))}
        </g>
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
          <text
            x={w / 2}
            y={labelY}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={textColor}
            fontSize={shape.fontSize || 12}
            fontWeight={shape.shapeType === "brain_root" || shape.shapeType === "vsm_process" ? 600 : 500}
            fontFamily="var(--mt-font)"
          >
            {shape.text.length > 30 ? `${shape.text.slice(0, 28)}…` : shape.text}
          </text>
          {shape.subtitle && shape.shapeType !== "vsm_process" && (
            <text
              x={w / 2}
              y={shape.shapeType === "sipoc_col" ? 68 : labelY + 17}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={isDark ? "#94A3B8" : "#475569"}
              fontSize={10.5}
              fontFamily="var(--mt-font)"
            >
              {shape.subtitle.length > 34 ? `${shape.subtitle.slice(0, 32)}…` : shape.subtitle}
            </text>
          )}
        </g>
      )}

      {/* Priority Badge */}
      {shape.priority && (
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
      {shape.isConfirmedRootCause && (
        <g transform="translate(-8, -8)">
          <rect x={0} y={0} width={22} height={16} rx={4} fill="#DC2626" />
          <text x={11} y={8.5} textAnchor="middle" dominantBaseline="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">
            RCA
          </text>
        </g>
      )}

      {/* Comment Indicator */}
      {(shape.comments?.length || 0) > 0 && (
        <g transform={`translate(-6, ${h - 10})`}>
          <circle cx={7} cy={7} r={7} fill="#4F46E5" />
          <text x={7} y={7.5} textAnchor="middle" dominantBaseline="middle" fontSize={9} fontWeight={700} fill="#FFFFFF">
            {shape.comments?.length}
          </text>
        </g>
      )}

      {/* Arrange Shape Data Badges */}
      {badgePills.length > 0 && (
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

      {/* Quick + Sub-Cause Trigger on Selected Fishbone Category or Cause */}
      {isSelected && isFishbone && (shape.shapeType === "brain_category" || shape.shapeType === "brain_cause") && onAddSubCause && (
        <g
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

      {/* 4 Connection Ports */}
      {onPortClick &&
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
            className="ws-port-dot"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPortClick(pt.p, e);
            }}
          />
        ))}
    </g>
  );
};
