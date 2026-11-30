import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Download, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { downloadBlob } from "../utils/exportReport";
import { AspectPreset, computeAspectHeight } from "../utils/chartEngine";
import { getThemePalette, useThemeTokens } from "./EChartBox";
import {
  buildWatermarkText,
  canonicalStringify,
  sha256Hex,
  stampExportedSvg,
  useValidationStatus,
} from "../utils/chartVerification";
import {
  copyChartHdPng,
  exportablePlateElement,
  exportChartHdPng,
  HdResolutionPreset,
  serializeDomPlateSvg,
  SummaryStatsSpec,
} from "../utils/hdExport";
import { ChartVerificationBadge } from "./ChartVerificationBadge";

export interface Plot3DPoint {
  x: number;
  y: number;
  z: number;
  group?: string;
}

export interface Plot3DSurfaceGrid {
  x_grid: number[];
  y_grid: number[];
  z_matrix: number[][];
}

interface Plot3DCardProps {
  mode: "scatter3d" | "surface3d";
  title: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  xLabel: string;
  yLabel: string;
  zLabel: string;
  points?: Plot3DPoint[];
  surface?: Plot3DSurfaceGrid | null;
  height?: number;
  filename?: string;
  compact?: boolean;
}

const GROUP_COLORS = ["#4F46E5", "#E11D48", "#059669", "#D97706", "#7C3AED", "#0284C7"];

function lerpColor(stops: [number, number, number][], t: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const lo = Math.floor(scaled);
  const hi = Math.min(stops.length - 1, lo + 1);
  const frac = scaled - lo;
  return [
    Math.round(stops[lo][0] + frac * (stops[hi][0] - stops[lo][0])),
    Math.round(stops[lo][1] + frac * (stops[hi][1] - stops[lo][1])),
    Math.round(stops[lo][2] + frac * (stops[hi][2] - stops[lo][2])),
  ];
}

const VIRIDIS_RGB: [number, number, number][] = [
  [68, 1, 84],
  [59, 82, 139],
  [33, 145, 140],
  [94, 201, 98],
  [253, 231, 37],
];

function fmtTick(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.01)) {
    return v.toPrecision(3);
  }
  return Number(v.toFixed(2)).toString();
}

interface ProjPt {
  sx: number;
  sy: number;
  depth: number;
}

function project3D(
  nx: number,
  ny: number,
  nz: number,
  azDeg: number,
  elDeg: number,
  scale: number,
  cx: number,
  cy: number
): ProjPt {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  // Rotate around Z (azimuth), then tilt around X (elevation)
  const x1 = nx * Math.cos(az) - ny * Math.sin(az);
  const y1 = nx * Math.sin(az) + ny * Math.cos(az);
  const z1 = nz;

  const y2 = y1 * Math.cos(el) - z1 * Math.sin(el);
  const z2 = y1 * Math.sin(el) + z1 * Math.cos(el);

  const fov = 3.6;
  const factor = (fov / (fov - y2 * 0.45)) * scale;
  return {
    sx: cx + x1 * factor,
    sy: cy - z2 * factor,
    depth: y2,
  };
}

export const Plot3DCard: React.FC<Plot3DCardProps> = ({
  mode,
  title,
  subtitle,
  summaryStats,
  xLabel,
  yLabel,
  zLabel,
  points = [],
  surface = null,
  height = 340,
  filename = "plot-3d",
  compact = false,
}) => {
  const { isDark, accentKey } = useThemeTokens();
  const pal = useMemo(() => getThemePalette(isDark, accentKey), [isDark, accentKey]);

  const [az, setAz] = useState<number>(38);
  const [el, setEl] = useState<number>(26);
  const [zoom, setZoom] = useState<number>(1.0);
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>("auto");
  const [customHeight, setCustomHeight] = useState<number | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [showChartMenu, setShowChartMenu] = useState<boolean>(false);
  const [hdPreset, setHdPreset] = useState<HdResolutionPreset>("print");
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const validationStatus = useValidationStatus();

  useEffect(() => {
    if (!showChartMenu) return;
    const close = () => setShowChartMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [showChartMenu]);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragState = useRef<{ active: boolean; x: number; y: number; az0: number; el0: number }>({
    active: false,
    x: 0,
    y: 0,
    az0: 38,
    el0: 26,
  });

  const viewW = 640;
  const viewH = customHeight ?? computeAspectHeight(aspectPreset, 640, height);

  const bounds = useMemo(() => {
    if (mode === "surface3d" && surface && surface.x_grid.length > 0 && surface.y_grid.length > 0) {
      const xs = surface.x_grid;
      const ys = surface.y_grid;
      const zs = surface.z_matrix.flat().filter((v) => Number.isFinite(v));
      return {
        xMin: Math.min(...xs),
        xMax: Math.max(...xs),
        yMin: Math.min(...ys),
        yMax: Math.max(...ys),
        zMin: zs.length ? Math.min(...zs) : 0,
        zMax: zs.length ? Math.max(...zs) : 1,
      };
    }
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const zs = points.map((p) => p.z);
    return {
      xMin: xs.length ? Math.min(...xs) : 0,
      xMax: xs.length ? Math.max(...xs) : 1,
      yMin: ys.length ? Math.min(...ys) : 0,
      yMax: ys.length ? Math.max(...ys) : 1,
      zMin: zs.length ? Math.min(...zs) : 0,
      zMax: zs.length ? Math.max(...zs) : 1,
    };
  }, [mode, points, surface]);

  const norm = (v: number, lo: number, hi: number) =>
    hi > lo ? ((v - lo) / (hi - lo)) * 2 - 1 : 0;

  const scene = useMemo(() => {
    const baseScale = Math.min(viewW, viewH) * 0.28 * zoom;
    const cx = viewW * 0.47;
    const cy = viewH * 0.53;

    const proj = (x: number, y: number, z: number) =>
      project3D(x, y, z, az, el, baseScale, cx, cy);

    // Bounding cube corners [-1, 1]^3
    const corners = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    ].map(([cx0, cy0, cz0]) => proj(cx0, cy0, cz0));

    const edges: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];

    const quads: { pts: string; fill: string; stroke: string; depth: number }[] = [];
    if (mode === "surface3d" && surface && surface.x_grid.length >= 2 && surface.y_grid.length >= 2) {
      const ny = surface.y_grid.length;
      const nx = surface.x_grid.length;
      for (let yi = 0; yi < ny - 1; yi += 1) {
        for (let xi = 0; xi < nx - 1; xi += 1) {
          const z00 = surface.z_matrix[yi][xi];
          const z10 = surface.z_matrix[yi][xi + 1];
          const z11 = surface.z_matrix[yi + 1][xi + 1];
          const z01 = surface.z_matrix[yi + 1][xi];
          if (![z00, z10, z11, z01].every(Number.isFinite)) continue;

          const x0 = norm(surface.x_grid[xi], bounds.xMin, bounds.xMax);
          const x1 = norm(surface.x_grid[xi + 1], bounds.xMin, bounds.xMax);
          const y0 = norm(surface.y_grid[yi], bounds.yMin, bounds.yMax);
          const y1 = norm(surface.y_grid[yi + 1], bounds.yMin, bounds.yMax);
          const nz00 = norm(z00, bounds.zMin, bounds.zMax);
          const nz10 = norm(z10, bounds.zMin, bounds.zMax);
          const nz11 = norm(z11, bounds.zMin, bounds.zMax);
          const nz01 = norm(z01, bounds.zMin, bounds.zMax);

          const p00 = proj(x0, y0, nz00);
          const p10 = proj(x1, y0, nz10);
          const p11 = proj(x1, y1, nz11);
          const p01 = proj(x0, y1, nz01);

          // Directional Lambertian shading from slope normal
          const dzdx = (nz10 - nz00 + (nz11 - nz01)) * 0.5;
          const dzdy = (nz01 - nz00 + (nz11 - nz10)) * 0.5;
          const len = Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1);
          const light = Math.max(0.45, Math.min(1.15, 0.72 + (-dzdx * 0.45 - dzdy * 0.35 + 0.35) / len));

          const avgT = ((nz00 + nz10 + nz11 + nz01) / 4 + 1) * 0.5;
          const [r, g, b] = lerpColor(VIRIDIS_RGB, avgT);
          const sr = Math.min(255, Math.round(r * light));
          const sg = Math.min(255, Math.round(g * light));
          const sb = Math.min(255, Math.round(b * light));

          quads.push({
            pts: `${p00.sx.toFixed(1)},${p00.sy.toFixed(1)} ${p10.sx.toFixed(1)},${p10.sy.toFixed(1)} ${p11.sx.toFixed(1)},${p11.sy.toFixed(1)} ${p01.sx.toFixed(1)},${p01.sy.toFixed(1)}`,
            fill: `rgb(${sr},${sg},${sb})`,
            stroke: isDark ? "rgba(15,23,42,0.45)" : "rgba(255,255,255,0.4)",
            depth: (p00.depth + p10.depth + p11.depth + p01.depth) / 4,
          });
        }
      }
      quads.sort((a, b) => a.depth - b.depth);
    }

    const groups = Array.from(new Set(points.map((p) => p.group || ""))).filter(Boolean).sort();
    const hasGroups = groups.length > 0;

    const dots =
      mode === "scatter3d"
        ? points
            .slice(0, 2500)
            .map((pt, idx) => {
              const p = proj(
                norm(pt.x, bounds.xMin, bounds.xMax),
                norm(pt.y, bounds.yMin, bounds.yMax),
                norm(pt.z, bounds.zMin, bounds.zMax)
              );
              const t = (norm(pt.z, bounds.zMin, bounds.zMax) + 1) * 0.5;
              const [r, g, b] = lerpColor(VIRIDIS_RGB, t);
              const color = hasGroups
                ? GROUP_COLORS[Math.max(0, groups.indexOf(pt.group || "")) % GROUP_COLORS.length]
                : `rgb(${r},${g},${b})`;
              return { ...p, color, raw: pt, idx };
            })
            .sort((a, b) => a.depth - b.depth)
        : [];

    const xLblPos = proj(0, -1.25, -1.05);
    const yLblPos = proj(1.28, 0, -1.05);
    const zLblPos = proj(-1.28, -1.15, 0);

    return { corners, edges, quads, dots, groups, hasGroups, xLblPos, yLblPos, zLblPos };
  }, [az, el, zoom, viewW, viewH, mode, surface, points, bounds, isDark]);

  const renderSvg = (w: number, h: number, interactiveRef?: React.Ref<SVGSVGElement>) => (
    <svg
      ref={interactiveRef}
      viewBox={`0 0 ${viewW} ${viewH}`}
      width="100%"
      height={h}
      data-export-width={w}
      data-export-height={h}
      style={{
        display: "block",
        background: pal.bg,
        borderRadius: 6,
        cursor: "grab",
        touchAction: "none",
      }}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        dragState.current = { active: true, x: e.clientX, y: e.clientY, az0: az, el0: el };
      }}
      onPointerMove={(e) => {
        if (!dragState.current.active) return;
        const dx = e.clientX - dragState.current.x;
        const dy = e.clientY - dragState.current.y;
        setAz(dragState.current.az0 + dx * 0.55);
        setEl(Math.max(-85, Math.min(85, dragState.current.el0 + dy * 0.45)));
      }}
      onPointerUp={() => {
        dragState.current.active = false;
      }}
    >
      <rect x={0} y={0} width={viewW} height={viewH} fill={pal.bg} />
      <text x={viewW / 2} y={22} fontSize={compact ? 12 : 15} fontWeight={600} fill={pal.text} textAnchor="middle">
        {title}
      </text>
      <text x={viewW / 2} y={38} fontSize={10.5} fill={pal.muted} textAnchor="middle">
        {subtitle || `Drag to rotate 3D view • Azimuth ${Math.round(az)}° • Elevation ${Math.round(el)}°`}
      </text>

      {/* Wireframe Cube */}
      {scene.edges.map(([i, j], k) => (
        <line
          key={k}
          x1={scene.corners[i].sx}
          y1={scene.corners[i].sy}
          x2={scene.corners[j].sx}
          y2={scene.corners[j].sy}
          stroke={pal.border}
          strokeWidth={1}
          strokeDasharray={k >= 4 ? "3 3" : undefined}
        />
      ))}

      {/* Surface Quads */}
      {scene.quads.map((q, k) => (
        <polygon key={k} points={q.pts} fill={q.fill} stroke={q.stroke} strokeWidth={0.6} />
      ))}

      {/* 3D Scatter Points */}
      {scene.dots.map((d) => (
        <circle
          key={d.idx}
          cx={d.sx}
          cy={d.sy}
          r={4.2 + (d.depth + 1) * 0.8}
          fill={d.color}
          fillOpacity={0.88}
          stroke={pal.bg}
          strokeWidth={0.8}
        >
          <title>{`${xLabel}: ${fmtTick(d.raw.x)}, ${yLabel}: ${fmtTick(d.raw.y)}, ${zLabel}: ${fmtTick(d.raw.z)}${d.raw.group ? ` (${d.raw.group})` : ""}`}</title>
        </circle>
      ))}

      {/* Axis Labels */}
      <text x={scene.xLblPos.sx} y={scene.xLblPos.sy} fontSize={10.5} fontWeight={600} fill={pal.text} textAnchor="middle">
        {xLabel} ({fmtTick(bounds.xMin)}..{fmtTick(bounds.xMax)})
      </text>
      <text x={scene.yLblPos.sx} y={scene.yLblPos.sy} fontSize={10.5} fontWeight={600} fill={pal.text} textAnchor="middle">
        {yLabel} ({fmtTick(bounds.yMin)}..{fmtTick(bounds.yMax)})
      </text>
      <text x={scene.zLblPos.sx} y={scene.zLblPos.sy} fontSize={10.5} fontWeight={600} fill={pal.text} textAnchor="middle">
        {zLabel} ({fmtTick(bounds.zMin)}..{fmtTick(bounds.zMax)})
      </text>

      {/* Z Colorbar / Group Legend */}
      <defs>
        <linearGradient id="zGrad3d" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="rgb(68,1,84)" />
          <stop offset="35%" stopColor="rgb(33,145,140)" />
          <stop offset="70%" stopColor="rgb(94,201,98)" />
          <stop offset="100%" stopColor="rgb(253,231,37)" />
        </linearGradient>
      </defs>
      {!scene.hasGroups ? (
        <g transform={`translate(${viewW - 56}, 64)`}>
          <rect x={0} y={0} width={12} height={120} rx={3} fill="url(#zGrad3d)" stroke={pal.border} />
          <text x={16} y={9} fontSize={9.5} fill={pal.muted}>{fmtTick(bounds.zMax)}</text>
          <text x={16} y={120} fontSize={9.5} fill={pal.muted}>{fmtTick(bounds.zMin)}</text>
        </g>
      ) : (
        <g transform={`translate(${viewW - 110}, 56)`}>
          {scene.groups.slice(0, 6).map((g, gi) => (
            <g key={g} transform={`translate(0, ${gi * 16})`}>
              <circle cx={6} cy={6} r={4.5} fill={GROUP_COLORS[gi % GROUP_COLORS.length]} />
              <text x={15} y={9.5} fontSize={10} fill={pal.text}>{g}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );

  const plotFallbackHash = useMemo(
    () => sha256Hex(canonicalStringify({ mode, title, bounds, count: points.length })),
    [mode, title, bounds, points.length]
  );

  const handleSaveSvg = async () => {
    const plateEl = exportablePlateElement(frameRef.current);
    const safe = filename.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
    if (plateEl) {
      const { markup } = await serializeDomPlateSvg(plateEl);
      await downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), `${safe}.svg`);
      return;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    stampExportedSvg(clone, buildWatermarkText(validationStatus), pal.muted, pal.bg);
    const xml = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    await downloadBlob(blob, `${safe}.svg`);
  };

  const getPlateInput = (presetOverride?: HdResolutionPreset) => ({
    getPlateElement: () => exportablePlateElement(frameRef.current),
    getSvgElement: () => svgRef.current,
    fallbackWidth: viewW,
    fallbackHeight: viewH,
    summaryStats,
    preset: presetOverride ?? hdPreset,
    darkBgColor: pal.bg,
  });

  const handleDownloadPng = async (presetOverride?: HdResolutionPreset) => {
    const chosen = presetOverride ?? hdPreset;
    setHdPreset(chosen);
    await exportChartHdPng(getPlateInput(chosen), filename);
  };

  const handleCopyHd = async () => {
    try {
      const { dpi } = await copyChartHdPng(getPlateInput("print"));
      setCopyToast(`Copied ${dpi} DPI HD Chart to Clipboard`);
      window.setTimeout(() => setCopyToast(null), 2200);
    } catch {
      setCopyToast("Copy failed — use PNG HD");
      window.setTimeout(() => setCopyToast(null), 2200);
    }
  };

  return (
    <div ref={frameRef} className={`echart-frame plot3d-frame ${compact ? "is-compact" : ""}`}>
      {!compact && copyToast && (
        <span className="hd-copy-toast floating-copy-toast no-print">
          <Check size={10} /> {copyToast}
        </span>
      )}

      {!compact && (
        <div className="chart-corner-menu-wrap no-print" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`chart-corner-trigger ${showChartMenu ? "active" : ""}`}
            title="3D Chart Actions & Export Menu"
            aria-label="3D Chart Actions & Export Menu"
            onClick={() => setShowChartMenu((s) => !s)}
          >
            <ChevronDown size={14} />
          </button>

          {showChartMenu && (
            <div className="chart-corner-dropdown">
              <button
                type="button"
                className="chart-menu-item"
                onClick={() => {
                  setShowChartMenu(false);
                  void handleCopyHd();
                }}
              >
                <Copy size={12} /> Copy HD Graph (300 DPI)
              </button>

              <div className="chart-menu-section-hdr">Download PNG (Report Plate)</div>
              <div className="chart-menu-pill-row">
                {(
                  [
                    { key: "standard", label: "150 DPI" },
                    { key: "print", label: "300 DPI Print" },
                    { key: "poster", label: "600 DPI Poster" },
                  ] as { key: HdResolutionPreset; label: string }[]
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`chart-menu-pill ${hdPreset === item.key ? "active" : ""}`}
                    onClick={() => {
                      setShowChartMenu(false);
                      void handleDownloadPng(item.key);
                    }}
                  >
                    <Download size={10} /> {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="chart-menu-item"
                onClick={() => {
                  setShowChartMenu(false);
                  void handleSaveSvg();
                }}
              >
                <Download size={12} /> Download Vector (SVG)
              </button>

              <div className="menu-divider" />
              <div className="chart-menu-section-hdr">Aspect Ratio &amp; 3D View</div>
              <div className="chart-menu-pill-row">
                {(
                  [
                    { key: "auto", label: "Auto" },
                    { key: "16:9", label: "16:9 Wide" },
                    { key: "4:3", label: "4:3 Std" },
                    { key: "tall", label: "Tall" },
                  ] as { key: AspectPreset; label: string }[]
                ).map((pr) => (
                  <button
                    key={pr.key}
                    type="button"
                    className={`chart-menu-pill ${aspectPreset === pr.key && customHeight === null ? "active" : ""}`}
                    onClick={() => {
                      setAspectPreset(pr.key);
                      setCustomHeight(null);
                    }}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              <div className="chart-menu-pill-row" style={{ marginTop: 4 }}>
                <button type="button" className="chart-menu-pill" onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))}>
                  <ZoomIn size={11} /> Zoom In
                </button>
                <button type="button" className="chart-menu-pill" onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}>
                  <ZoomOut size={11} /> Zoom Out
                </button>
              </div>

              <div className="menu-divider" />
              <button
                type="button"
                className="chart-menu-item"
                onClick={() => {
                  setAz(38);
                  setEl(26);
                  setZoom(1);
                  setShowChartMenu(false);
                }}
              >
                <RotateCcw size={12} /> Reset Zoom &amp; 3D Camera
              </button>
              <button
                type="button"
                className="chart-menu-item"
                onClick={() => {
                  setShowChartMenu(false);
                  setLightboxOpen(true);
                }}
              >
                <Maximize2 size={12} /> Full-Screen Lightbox
              </button>
            </div>
          )}
        </div>
      )}

      <div className="report-plate-body">
        <div className="report-plate-canvas" style={{ flex: 1, minWidth: 0 }}>
          {renderSvg(viewW, viewH, svgRef)}
        </div>
        {summaryStats && summaryStats.rows.length > 0 && !compact && (
          <aside className="report-plate-stats-box" aria-label="Summary Statistics">
            <div className="report-plate-stats-hdr">
              {summaryStats.heading || "Summary Statistics"}
            </div>
            <div className="report-plate-stats-rows">
              {summaryStats.rows.map((r, idx) => (
                <div key={`${r.label}-${idx}`} className="report-plate-stat-row">
                  <span className="report-plate-stat-lbl">{r.label}</span>
                  <span className={`report-plate-stat-val tone-${r.tone ?? "neutral"}`}>
                    {r.value}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      <ChartVerificationBadge fallbackDatasetHash={plotFallbackHash} compact={compact} />

      {!compact && (
        <div
          className="echart-resize-handle no-print"
          title="Drag vertically to resize chart height"
          onMouseDown={(e) => {
            e.preventDefault();
            const startY = e.clientY;
            const startH = viewH;
            const onMove = (ev: MouseEvent) => {
              setCustomHeight(Math.max(200, Math.min(960, Math.round(startH + ev.clientY - startY))));
            };
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          }}
        >
          ⋮⋮
        </div>
      )}

      {lightboxOpen && (
        <div className="chart-lightbox-backdrop" onClick={() => setLightboxOpen(false)}>
          <div className="chart-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="chart-lightbox-header">
              <span>{title}</span>
              <button type="button" className="echart-mini-btn" onClick={() => setLightboxOpen(false)}>
                <X size={13} /> Close
              </button>
            </div>
            <div className="chart-lightbox-body">{renderSvg(960, 560)}</div>
          </div>
        </div>
      )}
    </div>
  );
};
