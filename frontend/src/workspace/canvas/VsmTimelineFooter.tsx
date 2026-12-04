import React from "react";
import { CanvasShape, VsmMapMeta } from "../types";

export interface VsmComputedMetrics {
  taktTimeSec: number;
  totalVaSec: number;
  totalCtSec: number;
  totalWaitSec: number;
  totalLeadSec: number;
  pcePct: number;
  bottleneckIds: string[];
}

export function toSeconds(val: number, unit?: "sec" | "min" | "hr"): number {
  if (!Number.isFinite(val)) return 0;
  if (unit === "min") return val * 60;
  if (unit === "hr") return val * 3600;
  return val;
}

export function calculateVsmMetricsLocal(shapes: CanvasShape[], meta?: VsmMapMeta): VsmComputedMetrics {
  const demand = Math.max(0, Number(meta?.customerDemandPerDay ?? 0));
  const availSec = Math.max(0, Number(meta?.availableProductionSeconds ?? 0));
  const taktTimeSec = demand > 0 ? availSec / demand : 0;

  const sorted = [...shapes]
    .filter((s) => ["vsm_process", "vsm_workcell", "vsm_inventory", "vsm_safety_stock", "vsm_supermarket"].includes(s.shapeType))
    .sort((a, b) => a.x - b.x);

  let totalVaSec = 0;
  let totalCtSec = 0;
  let totalWaitSec = 0;
  const bottleneckIds: string[] = [];

  for (const s of sorted) {
    const lean = s.shapeData?.lean;
    if (s.shapeType === "vsm_inventory" || s.shapeType === "vsm_safety_stock" || s.shapeType === "vsm_supermarket") {
      const waitDays = Number(lean?.waitDays ?? 0);
      totalWaitSec += waitDays * (availSec > 0 ? availSec : 28800);
    } else {
      const ct = toSeconds(Number(lean?.cycleTime ?? 0), lean?.cycleTimeUnit);
      const va =
        lean?.vaTime !== undefined
          ? toSeconds(Number(lean.vaTime), lean.vaTimeUnit)
          : ct;
      totalCtSec += ct;
      totalVaSec += va;
      totalWaitSec += Math.max(0, ct - va);
      if (taktTimeSec > 0 && ct > taktTimeSec) {
        bottleneckIds.push(s.id);
      }
    }
  }

  const totalLeadSec = totalVaSec + totalWaitSec;
  const pcePct = totalLeadSec > 0 ? (100 * totalVaSec) / totalLeadSec : 0;
  return { taktTimeSec, totalVaSec, totalCtSec, totalWaitSec, totalLeadSec, pcePct, bottleneckIds };
}

interface VsmSvgTimelineLayerProps {
  shapes: CanvasShape[];
  meta?: VsmMapMeta;
  yOffset?: number;
  isDark?: boolean;
}

export const VsmSvgTimelineLayer: React.FC<VsmSvgTimelineLayerProps> = ({
  shapes,
  meta,
  yOffset = 420,
  isDark: isDarkProp,
}) => {
  const isDark = isDarkProp ?? (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark");
  const m = calculateVsmMetricsLocal(shapes, meta);
  const availSec = Math.max(1, Number(meta?.availableProductionSeconds ?? 27000));
  const steps = [...shapes]
    .filter((s) => ["vsm_process", "vsm_workcell", "vsm_inventory", "vsm_safety_stock"].includes(s.shapeType))
    .sort((a, b) => a.x - b.x);

  if (steps.length === 0) return null;

  const lineCol = isDark ? "#64748B" : "#334155";
  const textCol = isDark ? "#E2E8F0" : "#0F172A";
  const upperY = yOffset;
  const lowerY = yOffset + 42;

  // Build crisp sawtooth polyline walking left to right
  let d = `M ${Math.max(40, steps[0].x)} ${upperY}`;
  steps.forEach((s) => {
    const isInv = s.shapeType === "vsm_inventory" || s.shapeType === "vsm_safety_stock";
    const x0 = s.x;
    const x1 = s.x + s.width;
    if (isInv) {
      d += ` L ${x0} ${upperY} L ${x1} ${upperY}`;
    } else {
      d += ` L ${x0} ${upperY} L ${x0} ${lowerY} L ${x1} ${lowerY} L ${x1} ${upperY}`;
    }
  });

  const maxRight = Math.max(...steps.map((s) => s.x + s.width)) + 20;
  const leadDays = m.totalLeadSec / availSec;

  return (
    <g className="ws-vsm-timeline" style={{ pointerEvents: "none" }}>
      {/* Takt Time summary box top-right */}
      <g transform={`translate(${Math.max(920, maxRight - 220)}, 14)`}>
        <rect
          x={0}
          y={0}
          width={215}
          height={42}
          rx={6}
          fill={isDark ? "#1E293B" : "#EEF2FF"}
          stroke="#4F46E5"
          strokeWidth={1.3}
        />
        <text x={12} y={17} fontSize={11} fontWeight={700} fill="#4F46E5">
          {`Takt Time: ${m.taktTimeSec > 0 ? m.taktTimeSec.toFixed(1) + " sec" : "-"}`}
        </text>
        <text x={12} y={33} fontSize={10} fill={textCol}>
          {`Demand: ${meta?.customerDemandPerDay ?? 0}/d · Avail: ${Math.round(availSec / 60)}m`}
        </text>
      </g>

      {/* Sawtooth Timeline Ladder */}
      <path d={d} fill="none" stroke={lineCol} strokeWidth={2} />
      {steps.map((s) => {
        const isInv = s.shapeType === "vsm_inventory" || s.shapeType === "vsm_safety_stock";
        const midX = s.x + s.width / 2;
        if (isInv) {
          return (
            <text
              key={`tl-${s.id}`}
              x={midX}
              y={upperY - 8}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={600}
              fill="#D97706"
              fontFamily="var(--mt-mono)"
            >
              {`${s.shapeData?.lean?.waitDays ?? 0} d`}
            </text>
          );
        }
        return (
          <text
            key={`tl-${s.id}`}
            x={midX}
            y={lowerY + 15}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={600}
            fill="#059669"
            fontFamily="var(--mt-mono)"
          >
            {`VA ${toSeconds(Number(s.shapeData?.lean?.vaTime ?? s.shapeData?.lean?.cycleTime ?? 0), s.shapeData?.lean?.vaTime !== undefined ? s.shapeData?.lean?.vaTimeUnit : s.shapeData?.lean?.cycleTimeUnit)}s`}
          </text>
        );
      })}

      {/* Timeline Summary Box */}
      <g transform={`translate(${maxRight + 12}, ${upperY - 6})`}>
        <rect
          x={0}
          y={0}
          width={210}
          height={64}
          rx={6}
          fill={isDark ? "#0F172A" : "#F8FAFC"}
          stroke={lineCol}
          strokeWidth={1.3}
        />
        <text x={10} y={17} fontSize={10.5} fontWeight={700} fill={textCol}>
          {`Total Lead Time: ${leadDays.toFixed(2)} days`}
        </text>
        <text x={10} y={35} fontSize={10.5} fontWeight={600} fill="#059669">
          {`Value-Added Time: ${m.totalVaSec.toFixed(1)} sec`}
        </text>
        <text x={10} y={53} fontSize={10.5} fontWeight={700} fill="#4F46E5">
          {`Process Cycle Eff (PCE): ${m.pcePct.toFixed(2)}%`}
        </text>
      </g>
    </g>
  );
};
