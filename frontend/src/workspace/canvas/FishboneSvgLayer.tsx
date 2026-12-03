import React from "react";
import { FishboneGeometry } from "./fishboneLayout";

interface FishboneSvgLayerProps {
  geometry: FishboneGeometry;
  isDark: boolean;
  headWidth?: number;
  headHeight?: number;
}

export const FishboneSvgLayer: React.FC<FishboneSvgLayerProps> = ({
  geometry,
  isDark,
  headWidth = 190,
  headHeight = 76,
}) => {
  const { tailX, headX, spineY, ribs, twigs } = geometry;
  const spineCol = isDark ? "#E2E8F0" : "#0F172A";
  const ribCol = isDark ? "#60A5FA" : "#2563EB";
  const l1Col = isDark ? "#34D399" : "#16A34A";
  const l2Col = isDark ? "#F472B6" : "#DB2777";
  const l3Col = isDark ? "#A78BFA" : "#7C3AED";
  const tailFill = isDark ? "#1E293B" : "#0F172A";
  const headFill = isDark ? "#1E293B" : "#0F172A";
  const headNoseX = headX + headWidth + 68;
  const dividerX = headX - 10;

  return (
    <g className="ws-fishbone-skeleton" style={{ pointerEvents: "none" }}>
      <defs>
        <marker id="fb-arr-spine" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={spineCol} />
        </marker>
        <marker id="fb-arr-l1" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={l1Col} />
        </marker>
        <marker id="fb-arr-l2" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={l2Col} />
        </marker>
        <marker id="fb-arr-l3" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={l3Col} />
        </marker>
      </defs>

      {/* Stylized Left Fish Tail Fin */}
      <path
        className="ws-fishbone-tail"
        d={`M ${tailX + 10},${spineY} Q ${tailX - 24},${spineY - 46} ${tailX - 58},${spineY - 58} Q ${tailX - 38},${spineY - 12} ${tailX - 28},${spineY} Q ${tailX - 38},${spineY + 12} ${tailX - 58},${spineY + 58} Q ${tailX - 24},${spineY + 46} ${tailX + 10},${spineY} Z`}
        fill={tailFill}
        fillOpacity={isDark ? 0.9 : 0.88}
      />
      <text
        x={tailX - 26}
        y={spineY + 96}
        textAnchor="middle"
        fontSize={16}
        fontWeight={800}
        letterSpacing={1.5}
        fill="#E11D48"
        fontFamily="Georgia, serif"
      >
        CAUSE
      </text>

      {/* Dashed Vertical Separator + Stylized Right Fish Head */}
      <line
        x1={dividerX}
        y1={spineY - 110}
        x2={dividerX}
        y2={spineY + 110}
        stroke="#E11D48"
        strokeWidth={2.2}
        strokeDasharray="8 6"
        strokeOpacity={0.78}
      />
      <path
        className="ws-fishbone-head"
        d={`M ${headX + 2},${spineY - headHeight / 2 - 28} Q ${headX + headWidth * 0.65},${spineY - headHeight / 2 - 44} ${headNoseX},${spineY} Q ${headX + headWidth * 0.65},${spineY + headHeight / 2 + 44} ${headX + 2},${spineY + headHeight / 2 + 28} Q ${headX - 6},${spineY} ${headX + 2},${spineY - headHeight / 2 - 28} Z`}
        fill={headFill}
        fillOpacity={isDark ? 0.85 : 0.88}
      />
      {/* Eye & Smile accents on the Fish Head */}
      <circle cx={headNoseX - 32} cy={spineY - 18} r={5.5} fill="none" stroke="#FFFFFF" strokeWidth={2} />
      <circle cx={headNoseX - 31} cy={spineY - 18} r={2} fill="#FFFFFF" />
      <path
        d={`M ${headNoseX - 4},${spineY + 6} Q ${headNoseX - 22},${spineY + 20} ${headNoseX - 42},${spineY + 18}`}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <text
        x={headX + headWidth / 2 + 18}
        y={spineY + headHeight / 2 + 64}
        textAnchor="middle"
        fontSize={16}
        fontWeight={800}
        letterSpacing={1.5}
        fill="#E11D48"
        fontFamily="Georgia, serif"
      >
        EFFECT
      </text>

      {/* Main Horizontal Central Spine Arrow */}
      <line
        x1={tailX - 18}
        y1={spineY}
        x2={headX - 2}
        y2={spineY}
        stroke={spineCol}
        strokeWidth={3.6}
        strokeLinecap="round"
        markerEnd="url(#fb-arr-spine)"
      />

      {/* Slanted Blue Primary Category Ribs */}
      {ribs.map((r) => (
        <line
          key={r.catId}
          x1={r.x1}
          y1={r.y1}
          x2={r.x2}
          y2={r.y2}
          stroke={ribCol}
          strokeWidth={3.4}
          strokeLinecap="round"
        />
      ))}

      {/* Level-1 (Green) Horizontal Twigs & Level-2/3 (Magenta/Violet) Sub-Cause Twigs */}
      {twigs.map((t) => {
        const stroke = t.level === 1 ? l1Col : t.level === 2 ? l2Col : l3Col;
        const marker = t.level === 1 ? "url(#fb-arr-l1)" : t.level === 2 ? "url(#fb-arr-l2)" : "url(#fb-arr-l3)";
        return (
          <line
            key={t.id}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={stroke}
            strokeWidth={t.level === 1 ? 2.1 : 1.7}
            strokeLinecap="round"
            markerEnd={marker}
          />
        );
      })}
    </g>
  );
};
