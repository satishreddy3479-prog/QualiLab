import React, { useRef } from "react";
import { ChevronDown, Map as MapIcon } from "lucide-react";
import { CanvasShape } from "../types";

interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface CanvasMinimapProps {
  shapes: CanvasShape[];
  selectedIds: string[];
  worldBounds: WorldBounds;
  pan: { x: number; y: number };
  zoom: number;
  viewportSize: { w: number; h: number };
  isOpen: boolean;
  onToggleOpen: () => void;
  onCenterWorldAt: (wx: number, wy: number) => void;
}

const MINI_W = 168;
const MINI_H = 108;

export const CanvasMinimap: React.FC<CanvasMinimapProps> = ({
  shapes,
  selectedIds,
  worldBounds,
  pan,
  zoom,
  viewportSize,
  isOpen,
  onToggleOpen,
  onCenterWorldAt,
}) => {
  const draggingRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  if (!isOpen) {
    return (
      <button
        type="button"
        className="ws-minimap-collapsed no-print"
        onClick={onToggleOpen}
        title="Show Canvas Minimap Navigator"
      >
        <MapIcon size={13} />
        <span>Minimap</span>
      </button>
    );
  }

  const worldW = Math.max(400, worldBounds.maxX - worldBounds.minX);
  const worldH = Math.max(260, worldBounds.maxY - worldBounds.minY);
  const scale = Math.min((MINI_W - 12) / worldW, (MINI_H - 12) / worldH);
  const padX = (MINI_W - worldW * scale) / 2;
  const padY = (MINI_H - worldH * scale) / 2;

  // Visible camera window in world coordinates
  const camX = -pan.x / zoom;
  const camY = -pan.y / zoom;
  const camW = viewportSize.w / zoom;
  const camH = viewportSize.h / zoom;

  const toMiniX = (wx: number) => padX + (wx - worldBounds.minX) * scale;
  const toMiniY = (wy: number) => padY + (wy - worldBounds.minY) * scale;

  const moveFromEvent = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const wx = worldBounds.minX + (mx - padX) / scale;
    const wy = worldBounds.minY + (my - padY) / scale;
    onCenterWorldAt(wx, wy);
  };

  return (
    <div className="ws-minimap-card no-print">
      <div className="ws-minimap-hdr">
        <span>Navigator</span>
        <button type="button" onClick={onToggleOpen} title="Minimize Minimap">
          <ChevronDown size={13} />
        </button>
      </div>
      <svg
        ref={svgRef}
        width={MINI_W}
        height={MINI_H}
        className="ws-minimap-svg"
        onMouseDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          moveFromEvent(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (!draggingRef.current) return;
          moveFromEvent(e.clientX, e.clientY);
        }}
        onMouseUp={() => {
          draggingRef.current = false;
        }}
        onMouseLeave={() => {
          draggingRef.current = false;
        }}
      >
        {shapes.map((s) => (
          <rect
            key={s.id}
            x={toMiniX(s.x)}
            y={toMiniY(s.y)}
            width={Math.max(3, s.width * scale)}
            height={Math.max(2, s.height * scale)}
            rx={1}
            fill={selectedIds.includes(s.id) ? "var(--mt-accent)" : "var(--mt-muted)"}
            fillOpacity={selectedIds.includes(s.id) ? 0.9 : 0.45}
          />
        ))}
        <rect
          x={toMiniX(camX)}
          y={toMiniY(camY)}
          width={Math.max(10, camW * scale)}
          height={Math.max(8, camH * scale)}
          fill="var(--mt-accent)"
          fillOpacity={0.12}
          stroke="var(--mt-accent)"
          strokeWidth={1.4}
          rx={2}
        />
      </svg>
    </div>
  );
};
