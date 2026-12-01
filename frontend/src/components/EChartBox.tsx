import React, { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import { Check, ChevronDown, Copy, Download, Maximize2, Plus, RotateCcw, Settings, X } from "lucide-react";
import { downloadBlob } from "../utils/exportReport";
import {
  applyChartCustomizations,
  applyPublicationPlateDefaults,
  AspectPreset,
  buildWideDataZoom,
  ChartCustomConfig,
  computeAspectHeight,
  PALETTE_SETS,
  PaletteId,
} from "../utils/chartEngine";
import {
  buildWatermarkText,
  canonicalStringify,
  getCachedValidationStatus,
  sha256Hex,
  stampExportedSvg,
  useChartAuth,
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

export interface ChartThemePalette {
  bg: string;
  border: string;
  grid: string;
  text: string;
  muted: string;
  accent: string;
  bar: string;
  barBorder: string;
  curve: string;
  danger: string;
  success: string;
  amber: string;
}

export function getThemePalette(isDark: boolean, accentKey?: string): ChartThemePalette {
  const accentDefaults: Record<string, { light: string; lightBar: string; lightStroke: string; dark: string; darkBar: string; darkStroke: string }> = {
    indigo: { light: "#2563EB", lightBar: "rgba(37, 99, 235, 0.78)", lightStroke: "#1E40AF", dark: "#818CF8", darkBar: "rgba(129, 140, 248, 0.76)", darkStroke: "#A5B4FC" },
    emerald: { light: "#059669", lightBar: "rgba(5, 150, 105, 0.78)", lightStroke: "#047857", dark: "#34D399", darkBar: "rgba(52, 211, 153, 0.76)", darkStroke: "#6EE7B7" },
    cyan: { light: "#0284C7", lightBar: "rgba(2, 132, 199, 0.78)", lightStroke: "#0369A1", dark: "#38BDF8", darkBar: "rgba(56, 189, 248, 0.76)", darkStroke: "#7DD3FC" },
    coral: { light: "#E11D48", lightBar: "rgba(225, 29, 72, 0.78)", lightStroke: "#BE123C", dark: "#FB7185", darkBar: "rgba(251, 113, 133, 0.76)", darkStroke: "#FDA4AF" },
  };
  const ac = accentDefaults[accentKey || "indigo"] || accentDefaults.indigo;
  if (isDark) {
    return {
      bg: "#111827",
      border: "rgba(148, 163, 184, 0.24)",
      grid: "rgba(148, 163, 184, 0.14)",
      text: "#F1F5F9",
      muted: "#94A3B8",
      accent: ac.dark,
      bar: ac.darkBar,
      barBorder: ac.darkStroke,
      curve: "#F8FAFC",
      danger: "#FB7185",
      success: "#34D399",
      amber: "#FBBF24",
    };
  }
  return {
    bg: "#FFFFFF",
    border: "#CBD5E1",
    grid: "rgba(148, 163, 184, 0.20)",
    text: "#0F172A",
    muted: "#475569",
    accent: ac.light,
    bar: ac.lightBar,
    barBorder: ac.lightStroke,
    curve: "#0F172A",
    danger: "#E11D48",
    success: "#059669",
    amber: "#D97706",
  };
}

export function useThemeTokens(): { isDark: boolean; accentKey: string } {
  const [tokens, setTokens] = useState<{ isDark: boolean; accentKey: string }>(() => ({
    isDark: document.documentElement.getAttribute("data-theme") === "dark",
    accentKey: document.documentElement.getAttribute("data-accent") || "indigo",
  }));

  useEffect(() => {
    const update = () => {
      setTokens({
        isDark: document.documentElement.getAttribute("data-theme") === "dark",
        accentKey: document.documentElement.getAttribute("data-accent") || "indigo",
      });
    };
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
    });
    return () => obs.disconnect();
  }, []);
  return tokens;
}

interface EChartBoxProps {
  buildOption: (palette: ChartThemePalette, containerWidth: number) => EChartsOption;
  height?: number;
  pointCount?: number;
  filename?: string;
  exportTitle?: string;
  exportSubtitle?: string;
  zoomable?: boolean;
  compact?: boolean;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
}

export const EChartBox: React.FC<EChartBoxProps> = React.memo(({
  buildOption,
  height = 360,
  pointCount = 0,
  filename = "sixsigma-chart",
  exportTitle,
  exportSubtitle,
  zoomable = true,
  compact = false,
  subtitle,
  summaryStats,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const lbChartRef = useRef<echarts.ECharts | null>(null);

  const { isDark, accentKey } = useThemeTokens();
  const palette = useMemo(() => getThemePalette(isDark, accentKey), [isDark, accentKey]);

  const [containerWidth, setContainerWidth] = useState<number>(640);
  const widthRef = useRef<number>(640);
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>("auto");
  const [customHeight, setCustomHeight] = useState<number | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [showChartMenu, setShowChartMenu] = useState<boolean>(false);
  const [showGear, setShowGear] = useState<boolean>(false);
  const [customConfig, setCustomConfig] = useState<ChartCustomConfig>({});
  const [hdPreset, setHdPreset] = useState<HdResolutionPreset>("print");
  const [preserveDark, setPreserveDark] = useState<boolean>(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const chartAuth = useChartAuth();

  useEffect(() => {
    if (!showChartMenu) return;
    const close = () => setShowChartMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [showChartMenu]);

  // Temp form states for adding a reference line inside popover
  const [refAxis, setRefAxis] = useState<"y" | "x">("y");
  const [refVal, setRefVal] = useState<string>("");
  const [refLbl, setRefLbl] = useState<string>("Target");

  const effectiveHeight =
    customHeight ?? computeAspectHeight(aspectPreset, containerWidth, height);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, undefined, { renderer: "svg" });
    chartRef.current = instance;
    let rafId: number | null = null;
    let widthTimer: ReturnType<typeof setTimeout> | null = null;

    const initialW = Math.round(el.getBoundingClientRect().width || 640);
    if (initialW > 0 && Math.abs(initialW - widthRef.current) > 8) {
      widthRef.current = initialW;
      setContainerWidth(initialW);
    }

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) {
        const rounded = Math.round(w);
        if (Math.abs(rounded - widthRef.current) > 8) {
          widthRef.current = rounded;
          if (widthTimer) clearTimeout(widthTimer);
          widthTimer = setTimeout(() => setContainerWidth(rounded), 80);
        }
      }
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (chartRef.current && !chartRef.current.isDisposed()) {
            chartRef.current.resize();
          }
        });
      }
    });
    ro.observe(el);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (widthTimer) clearTimeout(widthTimer);
      ro.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const inst = chartRef.current;
    if (!inst || inst.isDisposed()) return;
    inst.resize({ height: effectiveHeight });
  }, [effectiveHeight]);

  const finalOption = useMemo(() => {
    const baseOption = buildOption(palette, containerWidth);
    const customized = applyChartCustomizations(baseOption, customConfig, palette.text, palette.muted);
    const plated = applyPublicationPlateDefaults(
      customized,
      palette.text,
      palette.muted,
      isDark,
      compact,
      customConfig.subtitle ?? subtitle
    );
    const dz = zoomable ? buildWideDataZoom(pointCount, plated.dataZoom) : undefined;
    const needsSliderSpace = zoomable && pointCount > 60 && plated.grid && !Array.isArray(plated.grid);
    const hasBottomLeg = Boolean(
      plated.legend && !Array.isArray(plated.legend) && (plated.legend as Record<string, any>).bottom !== undefined
    );
    const animateFast = !compact && pointCount <= 350;
    return {
      animation: animateFast,
      animationDuration: animateFast ? 80 : 0,
      animationDurationUpdate: 0,
      backgroundColor: palette.bg,
      textStyle: {
        fontFamily: 'Inter, "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',
        color: palette.text,
      },
      tooltip: {
        confine: true,
        backgroundColor: isDark ? "rgba(15, 23, 42, 0.96)" : "rgba(255, 255, 255, 0.97)",
        borderColor: palette.border,
        borderWidth: 1,
        textStyle: { color: palette.text, fontSize: 11.5 },
        ...(typeof plated.tooltip === "object" && plated.tooltip ? plated.tooltip : {}),
      },
      ...plated,
      ...(needsSliderSpace && hasBottomLeg
        ? {
            legend: {
              ...(plated.legend as Record<string, any>),
              bottom: 26,
            },
          }
        : {}),
      ...(needsSliderSpace
        ? {
            grid: {
              ...(plated.grid as Record<string, any>),
              bottom: Math.max(
                Number((plated.grid as Record<string, any>).bottom ?? 34),
                hasBottomLeg ? 82 : 56
              ),
            },
          }
        : {}),
      ...(dz ? { dataZoom: dz } : {}),
    } as EChartsOption;
  }, [buildOption, palette, containerWidth, customConfig, isDark, compact, subtitle, zoomable, pointCount]);

  const chartSeriesRef = (finalOption as Record<string, unknown>).series;
  const chartFallbackHash = useMemo(() => {
    if (compact || chartAuth.datasetHash) return "";
    return sha256Hex(canonicalStringify(chartSeriesRef ?? finalOption));
  }, [compact, chartAuth.datasetHash, chartSeriesRef]);

  useEffect(() => {
    const inst = chartRef.current;
    if (!inst || inst.isDisposed()) return;
    inst.setOption(finalOption, { notMerge: true });
    // Persist exact rendered dimensions onto the SVG element so DOCX/PDF/PNG exports honor user resizing
    const svg = containerRef.current?.querySelector("svg");
    if (svg) {
      svg.setAttribute("data-export-width", String(Math.round(containerWidth)));
      svg.setAttribute("data-export-height", String(Math.round(effectiveHeight)));
    }
  }, [finalOption, containerWidth, effectiveHeight]);

  // Lightbox full-screen instance sync
  useEffect(() => {
    if (!lightboxOpen || !lightboxRef.current) return;
    const inst = echarts.init(lightboxRef.current, undefined, { renderer: "svg" });
    lbChartRef.current = inst;
    inst.setOption(finalOption, { notMerge: true });
    const ro = new ResizeObserver(() => {
      if (!inst.isDisposed()) inst.resize();
    });
    ro.observe(lightboxRef.current);
    return () => {
      ro.disconnect();
      inst.dispose();
      lbChartRef.current = null;
    };
  }, [lightboxOpen, finalOption]);

  const startDragResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = effectiveHeight;
    const onMove = (ev: MouseEvent) => {
      const nextH = Math.max(170, Math.min(980, Math.round(startH + (ev.clientY - startY))));
      setCustomHeight(nextH);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleDownloadSvg = async () => {
    const plateEl = exportablePlateElement(frameRef.current);
    const safe = filename.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 48) || "chart";
    if (plateEl) {
      const { markup } = await serializeDomPlateSvg(plateEl, { preserveDarkTheme: preserveDark });
      await downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), `${safe}.svg`);
      return;
    }
    const svg = containerRef.current?.querySelector("svg");
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    stampExportedSvg(clone, buildWatermarkText(getCachedValidationStatus()), palette.muted, palette.bg);
    const markup = new XMLSerializer().serializeToString(clone);
    await downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), `${safe}.svg`);
  };

  const getPlateInput = (presetOverride?: HdResolutionPreset) => {
    const rawTitle =
      typeof (finalOption as Record<string, any>).title === "object"
        ? String((finalOption as Record<string, any>).title?.text ?? "")
        : "";
    return {
      getPlateElement: () => exportablePlateElement(frameRef.current),
      getSvgElement: () => containerRef.current?.querySelector("svg") ?? null,
      fallbackWidth: Math.max(600, Math.round(containerWidth || 640)),
      fallbackHeight: Math.max(200, Math.round(effectiveHeight)),
      // ECharts renders its own centered title inside the SVG when title is present; only pass fallback title if missing
      title: rawTitle ? undefined : exportTitle ?? filename,
      subtitle: rawTitle ? undefined : customConfig.subtitle ?? subtitle ?? exportSubtitle,
      summaryStats,
      preset: presetOverride ?? hdPreset,
      preserveDarkTheme: preserveDark,
      darkBgColor: palette.bg,
    };
  };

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

  const handleResetZoom = () => {
    const inst = chartRef.current;
    if (!inst || inst.isDisposed()) return;
    inst.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
  };

  const addRefLine = () => {
    const num = Number(refVal);
    if (!Number.isFinite(num)) return;
    setCustomConfig((prev) => ({
      ...prev,
      referenceLines: [
        ...(prev.referenceLines ?? []),
        { id: `rl-${Date.now()}`, axis: refAxis, value: num, label: refLbl.trim() || String(num) },
      ],
    }));
    setRefVal("");
  };

  return (
    <div className={`echart-frame ${compact ? "is-compact" : ""}`} ref={frameRef}>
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
            title="Chart Actions & Export Menu"
            aria-label="Chart Actions & Export Menu"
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
                  void handleDownloadSvg();
                }}
              >
                <Download size={12} /> Download Vector (SVG)
              </button>

              <div className="menu-divider" />
              <div className="chart-menu-section-hdr">Aspect Ratio</div>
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
                    className={`chart-menu-pill ${customHeight === null && aspectPreset === pr.key ? "active" : ""}`}
                    onClick={() => {
                      setCustomHeight(null);
                      setAspectPreset(pr.key);
                    }}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              <div className="menu-divider" />
              {zoomable && (
                <button
                  type="button"
                  className="chart-menu-item"
                  onClick={() => {
                    handleResetZoom();
                    setShowChartMenu(false);
                  }}
                >
                  <RotateCcw size={12} /> Reset Zoom
                </button>
              )}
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
              <button
                type="button"
                className="chart-menu-item"
                onClick={() => {
                  setShowChartMenu(false);
                  setShowGear((s) => !s);
                }}
              >
                <Settings size={12} /> Customize Chart &amp; Print Theme...
              </button>
            </div>
          )}
        </div>
      )}

      {showGear && (
        <div className="chart-gear-popover no-print" onClick={(e) => e.stopPropagation()}>
          <div className="chart-gear-hdr">
            <span>Customize Chart</span>
            <button type="button" className="echart-mini-btn" onClick={() => setShowGear(false)}>
              <X size={10} />
            </button>
          </div>
          <div className="chart-gear-body">
            <label>Title Override</label>
            <input
              className="mt-input"
              placeholder="(Default chart title)"
              value={customConfig.title ?? ""}
              onChange={(e) => setCustomConfig((p) => ({ ...p, title: e.target.value || undefined }))}
            />
            <label>Subtitle</label>
            <input
              className="mt-input"
              placeholder="Optional subtitle"
              value={customConfig.subtitle ?? ""}
              onChange={(e) => setCustomConfig((p) => ({ ...p, subtitle: e.target.value || undefined }))}
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <div>
                <label>X Axis Label</label>
                <input
                  className="mt-input"
                  value={customConfig.xLabel ?? ""}
                  onChange={(e) => setCustomConfig((p) => ({ ...p, xLabel: e.target.value || undefined }))}
                />
              </div>
              <div>
                <label>Y Axis Label</label>
                <input
                  className="mt-input"
                  value={customConfig.yLabel ?? ""}
                  onChange={(e) => setCustomConfig((p) => ({ ...p, yLabel: e.target.value || undefined }))}
                />
              </div>
              <div>
                <label>Y Min</label>
                <input
                  className="mt-input"
                  placeholder="Auto"
                  value={customConfig.yMin ?? ""}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    setCustomConfig((p) => ({ ...p, yMin: v === "" ? null : Number(v) }));
                  }}
                />
              </div>
              <div>
                <label>Y Max</label>
                <input
                  className="mt-input"
                  placeholder="Auto"
                  value={customConfig.yMax ?? ""}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    setCustomConfig((p) => ({ ...p, yMax: v === "" ? null : Number(v) }));
                  }}
                />
              </div>
            </div>

            <label>Color Palette</label>
            <select
              className="mt-select"
              value={customConfig.paletteId ?? "minitab"}
              onChange={(e) => setCustomConfig((p) => ({ ...p, paletteId: e.target.value as PaletteId }))}
            >
              {Object.entries(PALETTE_SETS).map(([id, info]) => (
                <option key={id} value={id}>{info.name}</option>
              ))}
            </select>

            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={Boolean(customConfig.showDataLabels)}
                onChange={(e) => setCustomConfig((p) => ({ ...p, showDataLabels: e.target.checked }))}
              />
              <span>Show Data Labels (auto hide-overlap)</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
              <input
                type="checkbox"
                checked={customConfig.showVerificationStamp !== false}
                onChange={(e) => setCustomConfig((p) => ({ ...p, showVerificationStamp: e.target.checked }))}
              />
              <span>Show Verification Stamp</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
              <input
                type="checkbox"
                checked={preserveDark}
                onChange={(e) => setPreserveDark(e.target.checked)}
              />
              <span>Preserve Dark Theme (PNG Export)</span>
            </label>

            <label style={{ marginTop: 4 }}>Add Reference Line</label>
            <div style={{ display: "flex", gap: 4 }}>
              <select className="mt-select" style={{ width: 52 }} value={refAxis} onChange={(e) => setRefAxis(e.target.value as "x" | "y")}>
                <option value="y">Y</option>
                <option value="x">X</option>
              </select>
              <input className="mt-input" style={{ width: 68 }} placeholder="Value" value={refVal} onChange={(e) => setRefVal(e.target.value)} />
              <input className="mt-input" placeholder="Label" value={refLbl} onChange={(e) => setRefLbl(e.target.value)} />
              <button type="button" className="btn-secondary" style={{ padding: "2px 6px" }} onClick={addRefLine}>
                <Plus size={12} />
              </button>
            </div>
            {(customConfig.referenceLines?.length ?? 0) > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                {customConfig.referenceLines!.map((rl) => (
                  <button
                    key={rl.id}
                    type="button"
                    className="echart-mini-btn"
                    onClick={() =>
                      setCustomConfig((p) => ({
                        ...p,
                        referenceLines: (p.referenceLines ?? []).filter((x) => x.id !== rl.id),
                      }))
                    }
                  >
                    {rl.axis.toUpperCase()}={rl.value} ({rl.label}) ✕
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              className="btn-secondary"
              style={{ marginTop: 6, fontSize: 11 }}
              onClick={() => {
                setCustomConfig({});
                setCustomHeight(null);
                setAspectPreset("auto");
              }}
            >
              Reset All Customizations
            </button>
          </div>
        </div>
      )}

      <div className="report-plate-body">
        <div
          ref={containerRef}
          className="report-plate-canvas"
          style={{ flex: 1, minWidth: 0, height: `${effectiveHeight}px` }}
        />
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

      {!compact && customConfig.showVerificationStamp !== false && (
        <ChartVerificationBadge fallbackDatasetHash={chartFallbackHash} compact={compact} />
      )}

      {!compact && (
        <div
          className="echart-resize-handle no-print"
          onMouseDown={startDragResize}
          title="Drag vertically to resize chart"
        />
      )}

      {lightboxOpen && (
        <div className="modal-backdrop" onClick={() => setLightboxOpen(false)}>
          <div className="chart-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="mt-dialog-header">
              <span>{customConfig.title || filename}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={handleCopyHd}>
                  Copy HD
                </button>
                <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={() => handleDownloadPng()}>
                  PNG HD
                </button>
                <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={() => setLightboxOpen(false)}>
                  ✕
                </button>
              </div>
            </div>
            <div ref={lightboxRef} style={{ width: "100%", height: "74vh" }} />
          </div>
        </div>
      )}
    </div>
  );
});
