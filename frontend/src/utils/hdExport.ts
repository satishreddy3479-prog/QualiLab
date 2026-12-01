import {
  buildWatermarkText,
  fetchValidationStatus,
  getCachedValidationStatus,
  ValidationStatus,
} from "./chartVerification";

export type HdResolutionPreset = "standard" | "print" | "poster";

export const HD_RESOLUTION_PRESETS: Record<
  HdResolutionPreset,
  { dpi: number; scale: number; label: string; shortLabel: string }
> = {
  standard: { dpi: 150, scale: 2, label: "Standard (150 DPI / 2x)", shortLabel: "150 DPI" },
  print: { dpi: 300, scale: 4, label: "Print HD (300 DPI / 4x)", shortLabel: "300 DPI" },
  poster: { dpi: 600, scale: 6, label: "Ultra Poster HD (600 DPI / 6x)", shortLabel: "600 DPI" },
};

export interface SummaryStatRow {
  label: string;
  value: string;
  tone?: "good" | "warn" | "bad" | "neutral";
}

export interface SummaryStatsSpec {
  heading?: string;
  rows: SummaryStatRow[];
}

export interface HdPlateRenderInput {
  getPlateElement?: () => HTMLElement | null;
  getSvgElement: () => SVGSVGElement | null;
  fallbackWidth: number;
  fallbackHeight: number;
  title?: string;
  subtitle?: string;
  summaryStats?: SummaryStatsSpec;
  preset?: HdResolutionPreset;
  preserveDarkTheme?: boolean;
  darkBgColor?: string;
}

export interface PyWebViewSaveResult {
  saved: boolean;
  cancelled: boolean;
  path: string | null;
}

declare global {
  interface Window {
    __sixsigmaOnCloseRequest?: () => void;
    __sixsigmaOnBridgeMessage?: (rawJson: string) => void;
    pywebview?: {
      api?: {
        set_dirty?: (dirty: boolean) => Promise<void>;
        force_close?: () => Promise<void>;
        set_theme_dark?: (isDark: boolean) => Promise<void>;
        update_workspace_snapshot?: (snapshotJson: string) => Promise<void>;
        get_workspace_snapshot?: () => Promise<string>;
        relay_to_main?: (payloadJson: string) => Promise<boolean>;
        relay_to_children?: (payloadJson: string) => Promise<number>;
        open_tool_window?: (
          windowKey: string,
          queryParams: string,
          title: string,
          width?: number,
          height?: number,
          alwaysOnTop?: boolean
        ) => Promise<{ opened: boolean; reused?: boolean; reason?: string; window_key?: string }>;
        close_tool_window?: (windowKey: string) => Promise<boolean>;
        close_self?: () => Promise<void>;
        set_window_on_top?: (
          onTop: boolean,
          windowKey?: string
        ) => Promise<boolean>;
        focus_main_window?: () => Promise<boolean>;
        cascade_windows?: () => Promise<number>;
        copy_image?: (base64Png: string) => Promise<{ copied: boolean }>;
        save_file: (
          filename: string,
          base64Content: string,
          fileFilter?: string
        ) => Promise<PyWebViewSaveResult>;
      };
    };
  }
}

function getFileFilter(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF Report (*.pdf)";
  if (lower.endsWith(".docx")) return "Word Document (*.docx)";
  if (lower.endsWith(".xlsx")) return "Excel Workbook (*.xlsx)";
  if (lower.endsWith(".csv")) return "CSV File (*.csv)";
  if (lower.endsWith(".png")) return "PNG Image (*.png)";
  if (lower.endsWith(".svg")) return "SVG Vector Image (*.svg)";
  if (lower.endsWith(".html")) return "HTML Report (*.html)";
  if (lower.endsWith(".qlab")) return "Six Sigma Project (*.qlab)";
  if (lower.endsWith(".qprj")) return "Six Sigma Project (*.qprj)";
  return "All files (*.*)";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result ?? "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read export buffer."));
    reader.readAsDataURL(blob);
  });
}

export async function downloadBlob(
  blob: Blob,
  filename: string
): Promise<{ saved: boolean; path?: string }> {
  const nativeSave = window.pywebview?.api?.save_file;
  if (nativeSave) {
    const b64 = await blobToBase64(blob);
    const result = await nativeSave(filename, b64, getFileFilter(filename));
    if (result.cancelled || !result.saved) {
      return { saved: false };
    }
    return { saved: true, path: result.path ?? filename };
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true, path: filename };
}

export async function withLightPrintTheme<T>(
  enabled: boolean,
  fn: () => Promise<T>
): Promise<T> {
  const root = document.documentElement;
  const prevTheme = root.getAttribute("data-theme");
  const shouldSwitch = enabled && prevTheme === "dark";
  if (shouldSwitch) {
    root.setAttribute("data-theme", "light");
    // Allow ECharts MutationObserver + animation cycle to repaint SVGs cleanly on light paper
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 260))
    );
  }
  try {
    return await fn();
  } finally {
    if (shouldSwitch && prevTheme) {
      root.setAttribute("data-theme", prevTheme);
    }
  }
}

export function exportablePlateElement(startEl: HTMLElement | null): HTMLElement | null {
  if (!startEl) return null;
  return (startEl.closest('[data-export-plate="true"]') as HTMLElement | null) ?? startEl;
}

export function getCardExportPlateElements(card: HTMLElement): HTMLElement[] {
  const plates: HTMLElement[] = [];
  const tagged = Array.from(card.querySelectorAll<HTMLElement>('[data-export-plate="true"]'));
  for (const el of tagged) {
    const parentPlate = el.parentElement?.closest('[data-export-plate="true"]');
    if (!parentPlate || !card.contains(parentPlate)) {
      plates.push(el);
    }
  }

  const standalones = Array.from(card.querySelectorAll<HTMLElement>(".echart-frame, .plot3d-frame"));
  for (const frame of standalones) {
    if (!plates.some((p) => p === frame || p.contains(frame))) {
      plates.push(frame);
    }
  }

  plates.sort((a, b) => {
    const pos = a.compareDocumentPosition(b);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  });
  return plates;
}

const CHART_VAR_LIGHT_MAP: Record<string, string> = {
  "var(--chart-bg)": "#ffffff",
  "var(--chart-border)": "#94a3b8",
  "var(--chart-grid)": "#eef2f6",
  "var(--chart-text)": "#0f172a",
  "var(--chart-muted)": "#475569",
  "var(--chart-bar)": "#6c99cb",
  "var(--chart-bar-stroke)": "#3a5d85",
  "var(--chart-curve)": "#0f172a",
  "var(--chart-spec)": "#8b1a1a",
  "var(--chart-target)": "#15803d",
  "var(--chart-limit-red)": "#dc2626",
  "var(--chart-limit-green)": "#15803d",
  "var(--chart-data)": "#1d5b9b",
};

function resolveSvgLightMarkup(svgEl: SVGSVGElement): {
  markup: string;
  innerSvg: string;
  width: number;
  height: number;
  viewBox: string;
} {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const rect = svgEl.getBoundingClientRect();
  const vb = svgEl.viewBox?.baseVal;
  const attrW = Number(svgEl.getAttribute("data-export-width"));
  const attrH = Number(svgEl.getAttribute("data-export-height"));

  const width = Math.max(
    40,
    Math.round(
      rect.width > 10
        ? rect.width
        : Number.isFinite(attrW) && attrW > 0
        ? attrW
        : vb && vb.width > 0
        ? vb.width
        : 600
    )
  );
  const height = Math.max(
    40,
    Math.round(
      rect.height > 10
        ? rect.height
        : Number.isFinite(attrH) && attrH > 0
        ? attrH
        : vb && vb.height > 0
        ? vb.height
        : 320
    )
  );

  const viewBox = clone.getAttribute("viewBox") || `0 0 ${width} ${height}`;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", viewBox);

  let markup = new XMLSerializer().serializeToString(clone);
  Object.entries(CHART_VAR_LIGHT_MAP).forEach(([token, hex]) => {
    markup = markup.split(token).join(hex);
  });

  // Extract inner children for clean nested <svg> composition
  const openEnd = markup.indexOf(">");
  const closeStart = markup.lastIndexOf("</svg>");
  const innerSvg = openEnd >= 0 && closeStart > openEnd ? markup.slice(openEnd + 1, closeStart) : "";
  return { markup, innerSvg, width, height, viewBox };
}

function isTransparentColor(color: string | null | undefined): boolean {
  if (!color) return true;
  const c = color.trim().toLowerCase();
  if (c === "transparent" || c === "none") return true;
  if (c.startsWith("rgba(") || c.startsWith("hsla(")) {
    const parts = c.slice(c.indexOf("(") + 1, c.lastIndexOf(")")).split(",");
    if (parts.length >= 4 && Number(parts[3].trim()) <= 0.005) return true;
  }
  return false;
}

function isIgnoredExportNode(el: Element): boolean {
  if (el.classList.contains("no-print")) return true;
  if (
    el.classList.contains("chart-corner-menu-wrap") ||
    el.classList.contains("chart-gear-popover") ||
    el.classList.contains("chart-verify-pill") ||
    el.classList.contains("chart-audit-popover") ||
    el.classList.contains("echart-resize-handle") ||
    el.classList.contains("hd-copy-toast") ||
    el.classList.contains("chart-lightbox-backdrop")
  ) {
    return true;
  }
  return false;
}

interface CapturedBoxOp {
  kind: "box";
  x: number;
  y: number;
  w: number;
  h: number;
  bg: string | null;
  radius: number;
  borders: {
    top: { w: number; style: string; color: string };
    right: { w: number; style: string; color: string };
    bottom: { w: number; style: string; color: string };
    left: { w: number; style: string; color: string };
  };
}

interface CapturedSvgOp {
  kind: "svg";
  x: number;
  y: number;
  w: number;
  h: number;
  markup: string;
  innerSvg: string;
  viewBox: string;
}

interface CapturedCanvasOp {
  kind: "canvas";
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
}

interface CapturedTextOp {
  kind: "text";
  text: string;
  x: number;
  yMid: number;
  fontCss: string;
  fontFamily: string;
  fontSizePx: number;
  fontWeight: string;
  fontStyle: string;
  color: string;
}

type CapturedOp = CapturedBoxOp | CapturedSvgOp | CapturedCanvasOp | CapturedTextOp;

interface CapturedDomPlateSnapshot {
  logicalW: number;
  logicalH: number;
  plateW: number;
  plateH: number;
  outerPad: number;
  footerH: number;
  isDarkSurface: boolean;
  darkBgColor?: string;
  ops: CapturedOp[];
}

function captureDomPlateSnapshot(
  plateEl: HTMLElement,
  useLightPaper: boolean,
  darkBgColor?: string
): CapturedDomPlateSnapshot {
  const pr = plateEl.getBoundingClientRect();
  if (pr.width < 10 || pr.height < 10) {
    throw new Error("Report plate is not visible on screen.");
  }

  const outerPad = 14;
  const footerH = 24;
  const plateW = Math.ceil(pr.width);
  const plateH = Math.ceil(pr.height);
  const logicalW = plateW + outerPad * 2;
  const logicalH = plateH + outerPad * 2 + footerH;
  const isDarkSurface = !useLightPaper && document.documentElement.getAttribute("data-theme") === "dark";

  const ops: CapturedOp[] = [];
  const range = document.createRange();

  const walkElement = (el: Element, isRoot: boolean) => {
    if (!isRoot && isIgnoredExportNode(el)) return;
    const cs = window.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;

    const r = el.getBoundingClientRect();
    if (r.width <= 0 && r.height <= 0) return;

    const tag = el.tagName.toLowerCase();
    if (tag === "svg") {
      const resolved = resolveSvgLightMarkup(el as SVGSVGElement);
      ops.push({
        kind: "svg",
        x: r.left - pr.left + outerPad,
        y: r.top - pr.top + outerPad,
        w: r.width,
        h: r.height,
        markup: resolved.markup,
        innerSvg: resolved.innerSvg,
        viewBox: resolved.viewBox,
      });
      return;
    }

    if (tag === "canvas") {
      try {
        const dataUrl = (el as HTMLCanvasElement).toDataURL("image/png");
        ops.push({
          kind: "canvas",
          x: r.left - pr.left + outerPad,
          y: r.top - pr.top + outerPad,
          w: r.width,
          h: r.height,
          dataUrl,
        });
      } catch {
        // Ignore tainted canvas
      }
      return;
    }

    const bg = !isRoot && !isTransparentColor(cs.backgroundColor) ? cs.backgroundColor : null;
    const btW = parseFloat(cs.borderTopWidth) || 0;
    const brW = parseFloat(cs.borderRightWidth) || 0;
    const bbW = parseFloat(cs.borderBottomWidth) || 0;
    const blW = parseFloat(cs.borderLeftWidth) || 0;
    const hasBorder =
      !isRoot &&
      ((btW > 0 && !isTransparentColor(cs.borderTopColor) && cs.borderTopStyle !== "none") ||
        (brW > 0 && !isTransparentColor(cs.borderRightColor) && cs.borderRightStyle !== "none") ||
        (bbW > 0 && !isTransparentColor(cs.borderBottomColor) && cs.borderBottomStyle !== "none") ||
        (blW > 0 && !isTransparentColor(cs.borderLeftColor) && cs.borderLeftStyle !== "none"));

    if (bg || hasBorder) {
      ops.push({
        kind: "box",
        x: r.left - pr.left + outerPad,
        y: r.top - pr.top + outerPad,
        w: r.width,
        h: r.height,
        bg,
        radius: Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2),
        borders: {
          top: { w: btW, style: cs.borderTopStyle, color: cs.borderTopColor },
          right: { w: brW, style: cs.borderRightStyle, color: cs.borderRightColor },
          bottom: { w: bbW, style: cs.borderBottomStyle, color: cs.borderBottomColor },
          left: { w: blW, style: cs.borderLeftStyle, color: cs.borderLeftColor },
        },
      });
    }

    const fontSizePx = parseFloat(cs.fontSize) || 12;
    const fontWeight = cs.fontWeight || "400";
    const fontStyle = cs.fontStyle === "italic" ? "italic" : "normal";
    const fontFamily = cs.fontFamily || 'Inter, "Segoe UI", sans-serif';
    const fontCss = `${fontStyle} ${fontWeight} ${fontSizePx}px ${fontFamily}`;
    const color = cs.color || "#0f172a";

    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.textContent ?? "";
        if (!raw.trim()) continue;
        range.selectNodeContents(child);
        const lineRects = Array.from(range.getClientRects()).filter((cr) => cr.width > 0.3 && cr.height > 0.3);
        if (lineRects.length === 0) continue;

        if (lineRects.length === 1) {
          const lr = lineRects[0];
          ops.push({
            kind: "text",
            text: raw.replace(/\s+/g, " ").trim(),
            x: lr.left - pr.left + outerPad,
            yMid: lr.top - pr.top + outerPad + lr.height / 2,
            fontCss,
            fontFamily,
            fontSizePx,
            fontWeight,
            fontStyle,
            color,
          });
        } else {
          // Wrapped multi-line text node: group characters/tokens by visual baseline Y
          const lines: { yMid: number; x: number; text: string }[] = [];
          const tokenRegex = /\S+\s*/g;
          let match: RegExpExecArray | null;
          while ((match = tokenRegex.exec(raw)) !== null) {
            const start = match.index;
            const end = start + match[0].length;
            range.setStart(child, start);
            range.setEnd(child, end);
            const tr = range.getBoundingClientRect();
            if (tr.width <= 0 || tr.height <= 0) continue;
            const x = tr.left - pr.left + outerPad;
            const yMid = tr.top - pr.top + outerPad + tr.height / 2;
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.yMid - yMid) <= Math.max(3, fontSizePx * 0.45)) {
              last.text += match[0];
            } else {
              lines.push({ x, yMid, text: match[0] });
            }
          }
          for (const ln of lines) {
            const clean = ln.text.replace(/\s+$/, "");
            if (clean) {
              ops.push({
                kind: "text",
                text: clean,
                x: ln.x,
                yMid: ln.yMid,
                fontCss,
                fontFamily,
                fontSizePx,
                fontWeight,
                fontStyle,
                color,
              });
            }
          }
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walkElement(child as Element, false);
      }
    }
  };

  walkElement(plateEl, true);
  return { logicalW, logicalH, plateW, plateH, outerPad, footerH, isDarkSurface, darkBgColor, ops };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (rad <= 0.5) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function loadImageUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to rasterize vector plate element."));
    img.src = url;
  });
}

function strokeSideLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
  style: string,
  color: string
): void {
  if (w <= 0 || style === "none" || isTransparentColor(color)) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  if (style === "dashed") ctx.setLineDash([4, 3]);
  else if (style === "dotted") ctx.setLineDash([1.5, 2]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export async function compositeDomPlateBlob(
  plateEl: HTMLElement,
  options?: {
    preset?: HdResolutionPreset;
    preserveDarkTheme?: boolean;
    darkBgColor?: string;
    skipThemeSwitch?: boolean;
  }
): Promise<{ blob: Blob; dpi: number; width: number; height: number; status: ValidationStatus }> {
  const preset = options?.preset ?? "print";
  const { dpi, scale } = HD_RESOLUTION_PRESETS[preset];
  const useLightPaper = !options?.preserveDarkTheme;
  const status = getCachedValidationStatus() ?? (await fetchValidationStatus());

  const snap = options?.skipThemeSwitch
    ? captureDomPlateSnapshot(plateEl, useLightPaper, options?.darkBgColor)
    : await withLightPrintTheme(useLightPaper, async () =>
        captureDomPlateSnapshot(plateEl, useLightPaper, options?.darkBgColor)
      );

  const blobUrls: string[] = [];
  try {
    // Rasterize all captured vector SVGs + canvases concurrently before painting
    const loadedAssets = new Map<CapturedOp, HTMLImageElement>();
    await Promise.all(
      snap.ops.map(async (op) => {
        if (op.kind === "svg") {
          const svgBlob = new Blob([op.markup], { type: "image/svg+xml;charset=utf-8" });
          const url = URL.createObjectURL(svgBlob);
          blobUrls.push(url);
          const img = await loadImageUrl(url);
          loadedAssets.set(op, img);
        } else if (op.kind === "canvas") {
          const img = await loadImageUrl(op.dataUrl);
          loadedAssets.set(op, img);
        }
      })
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(snap.logicalW * scale);
    canvas.height = Math.round(snap.logicalH * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.scale(scale, scale);

    const paperBg = snap.isDarkSurface ? snap.darkBgColor || "#111827" : "#FFFFFF";
    const plateBorder = snap.isDarkSurface ? "#334155" : "#CBD5E1";
    const textMuted = snap.isDarkSurface ? "#94A3B8" : "#475569";

    ctx.fillStyle = paperBg;
    ctx.fillRect(0, 0, snap.logicalW, snap.logicalH);
    ctx.strokeStyle = plateBorder;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(1, 1, snap.logicalW - 2, snap.logicalH - 2);

    for (const op of snap.ops) {
      if (op.kind === "box") {
        if (op.bg) {
          ctx.fillStyle = op.bg;
          drawRoundedRectPath(ctx, op.x, op.y, op.w, op.h, op.radius);
          ctx.fill();
        }
        const { top, right, bottom, left } = op.borders;
        const uniform =
          top.w > 0 &&
          top.w === right.w &&
          top.w === bottom.w &&
          top.w === left.w &&
          top.style === "solid" &&
          right.style === "solid" &&
          bottom.style === "solid" &&
          left.style === "solid" &&
          top.color === right.color &&
          top.color === bottom.color &&
          top.color === left.color &&
          !isTransparentColor(top.color);
        if (uniform) {
          ctx.strokeStyle = top.color;
          ctx.lineWidth = top.w;
          drawRoundedRectPath(ctx, op.x, op.y, op.w, op.h, op.radius);
          ctx.stroke();
        } else {
          strokeSideLine(ctx, op.x, op.y, op.x + op.w, op.y, top.w, top.style, top.color);
          strokeSideLine(ctx, op.x + op.w, op.y, op.x + op.w, op.y + op.h, right.w, right.style, right.color);
          strokeSideLine(ctx, op.x, op.y + op.h, op.x + op.w, op.y + op.h, bottom.w, bottom.style, bottom.color);
          strokeSideLine(ctx, op.x, op.y, op.x, op.y + op.h, left.w, left.style, left.color);
        }
      } else if (op.kind === "svg" || op.kind === "canvas") {
        const img = loadedAssets.get(op);
        if (img) {
          ctx.drawImage(img, op.x, op.y, op.w, op.h);
        }
      } else if (op.kind === "text") {
        ctx.font = op.fontCss;
        ctx.fillStyle = op.color;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(op.text, op.x, op.yMid);
      }
    }

    // Bottom verification footer
    const footY = snap.logicalH - 8;
    ctx.strokeStyle = snap.isDarkSurface ? "rgba(148,163,184,0.22)" : "#E2E8F0";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(snap.outerPad, footY - 13);
    ctx.lineTo(snap.logicalW - snap.outerPad, footY - 13);
    ctx.stroke();

    ctx.fillStyle = textMuted;
    ctx.font = '600 9.5px Inter, "Segoe UI", sans-serif';
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText(`${dpi} DPI Publication Plate`, snap.outerPad, footY);

    ctx.textAlign = "right";
    ctx.fillText(buildWatermarkText(status), snap.logicalW - snap.outerPad, footY);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Failed to encode HD PNG image.");
    return { blob, dpi, width: canvas.width, height: canvas.height, status };
  } finally {
    blobUrls.forEach((u) => URL.revokeObjectURL(u));
  }
}

function escapeXmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function prefixSvgIds(innerSvg: string, prefix: string): string {
  // Prevent clipPath/gradient ID collisions across panels in composite multi-panel SVGs
  const ids = new Set<string>();
  const idRegex = /\bid="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = idRegex.exec(innerSvg)) !== null) {
    ids.add(m[1]);
  }
  if (ids.size === 0) return innerSvg;
  let out = innerSvg;
  ids.forEach((id) => {
    const next = `${prefix}${id}`;
    out = out.split(`id="${id}"`).join(`id="${next}"`);
    out = out.split(`url(#${id})`).join(`url(#${next})`);
    out = out.split(`href="#${id}"`).join(`href="#${next}"`);
  });
  return out;
}

export async function serializeDomPlateSvg(
  plateEl: HTMLElement,
  options?: { preserveDarkTheme?: boolean; darkBgColor?: string; skipThemeSwitch?: boolean }
): Promise<{ markup: string; width: number; height: number }> {
  const useLightPaper = !options?.preserveDarkTheme;
  const status = getCachedValidationStatus() ?? (await fetchValidationStatus());
  const snap = options?.skipThemeSwitch
    ? captureDomPlateSnapshot(plateEl, useLightPaper, options?.darkBgColor)
    : await withLightPrintTheme(useLightPaper, async () =>
        captureDomPlateSnapshot(plateEl, useLightPaper, options?.darkBgColor)
      );

  const paperBg = snap.isDarkSurface ? snap.darkBgColor || "#111827" : "#FFFFFF";
  const plateBorder = snap.isDarkSurface ? "#334155" : "#CBD5E1";
  const textMuted = snap.isDarkSurface ? "#94A3B8" : "#475569";

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${snap.logicalW}" height="${snap.logicalH}" viewBox="0 0 ${snap.logicalW} ${snap.logicalH}">`,
    `<rect x="0" y="0" width="${snap.logicalW}" height="${snap.logicalH}" fill="${escapeXmlAttr(paperBg)}"/>`,
    `<rect x="1" y="1" width="${snap.logicalW - 2}" height="${snap.logicalH - 2}" fill="none" stroke="${escapeXmlAttr(plateBorder)}" stroke-width="1.25"/>`,
  ];

  let svgIdx = 0;
  for (const op of snap.ops) {
    if (op.kind === "box") {
      if (op.bg) {
        parts.push(
          `<rect x="${op.x.toFixed(1)}" y="${op.y.toFixed(1)}" width="${op.w.toFixed(1)}" height="${op.h.toFixed(1)}" rx="${op.radius.toFixed(1)}" fill="${escapeXmlAttr(op.bg)}"/>`
        );
      }
      const { top, right, bottom, left } = op.borders;
      const lineTag = (x1: number, y1: number, x2: number, y2: number, w: number, style: string, col: string) => {
        if (w <= 0 || style === "none" || isTransparentColor(col)) return;
        const dash = style === "dashed" ? ' stroke-dasharray="4 3"' : style === "dotted" ? ' stroke-dasharray="1.5 2"' : "";
        parts.push(
          `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${escapeXmlAttr(col)}" stroke-width="${w}"${dash}/>`
        );
      };
      lineTag(op.x, op.y, op.x + op.w, op.y, top.w, top.style, top.color);
      lineTag(op.x + op.w, op.y, op.x + op.w, op.y + op.h, right.w, right.style, right.color);
      lineTag(op.x, op.y + op.h, op.x + op.w, op.y + op.h, bottom.w, bottom.style, bottom.color);
      lineTag(op.x, op.y, op.x, op.y + op.h, left.w, left.style, left.color);
    } else if (op.kind === "svg") {
      svgIdx += 1;
      const safeInner = prefixSvgIds(op.innerSvg, `p${svgIdx}-`);
      parts.push(
        `<svg x="${op.x.toFixed(1)}" y="${op.y.toFixed(1)}" width="${op.w.toFixed(1)}" height="${op.h.toFixed(1)}" viewBox="${escapeXmlAttr(op.viewBox)}">${safeInner}</svg>`
      );
    } else if (op.kind === "canvas") {
      parts.push(
        `<image x="${op.x.toFixed(1)}" y="${op.y.toFixed(1)}" width="${op.w.toFixed(1)}" height="${op.h.toFixed(1)}" href="${escapeXmlAttr(op.dataUrl)}"/>`
      );
    } else if (op.kind === "text") {
      parts.push(
        `<text x="${op.x.toFixed(1)}" y="${op.yMid.toFixed(1)}" dominant-baseline="central" font-family="${escapeXmlAttr(op.fontFamily)}" font-size="${op.fontSizePx}" font-weight="${escapeXmlAttr(op.fontWeight)}" font-style="${op.fontStyle}" fill="${escapeXmlAttr(op.color)}">${escapeXmlAttr(op.text)}</text>`
      );
    }
  }

  const footY = snap.logicalH - 8;
  parts.push(
    `<line x1="${snap.outerPad}" y1="${footY - 13}" x2="${snap.logicalW - snap.outerPad}" y2="${footY - 13}" stroke="${snap.isDarkSurface ? "rgba(148,163,184,0.22)" : "#E2E8F0"}" stroke-width="0.85"/>`,
    `<text x="${snap.outerPad}" y="${footY}" font-family="Inter, Segoe UI, sans-serif" font-size="9.5" font-weight="600" fill="${textMuted}">Publication Vector Plate (SVG)</text>`,
    `<text x="${snap.logicalW - snap.outerPad}" y="${footY}" text-anchor="end" font-family="Inter, Segoe UI, sans-serif" font-size="9.5" font-weight="600" fill="${textMuted}">${escapeXmlAttr(buildWatermarkText(status))}</text>`,
    "</svg>"
  );
  return { markup: parts.join(""), width: snap.logicalW, height: snap.logicalH };
}

export async function compositeHdReportPlateBlob(
  input: HdPlateRenderInput
): Promise<{ blob: Blob; dpi: number; status: ValidationStatus }> {
  const plateEl = input.getPlateElement?.() ?? exportablePlateElement(input.getSvgElement()?.closest(".echart-frame, .plot3d-frame") as HTMLElement | null);
  if (plateEl) {
    const res = await compositeDomPlateBlob(plateEl, {
      preset: input.preset,
      preserveDarkTheme: input.preserveDarkTheme,
      darkBgColor: input.darkBgColor,
    });
    return { blob: res.blob, dpi: res.dpi, status: res.status };
  }
  const svg = input.getSvgElement();
  if (!svg || !svg.parentElement) {
    throw new Error("Chart element is not mounted.");
  }
  const res = await compositeDomPlateBlob(svg.parentElement, {
    preset: input.preset,
    preserveDarkTheme: input.preserveDarkTheme,
    darkBgColor: input.darkBgColor,
  });
  return { blob: res.blob, dpi: res.dpi, status: res.status };
}

export async function exportChartHdPng(
  input: HdPlateRenderInput,
  filename: string
): Promise<{ saved: boolean; path?: string; dpi: number }> {
  const { blob, dpi } = await compositeHdReportPlateBlob(input);
  const safe = filename.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 48) || "chart";
  const res = await downloadBlob(blob, `${safe}-${dpi}dpi.png`);
  return { ...res, dpi };
}

export async function copyChartHdPng(input: HdPlateRenderInput): Promise<{ dpi: number }> {
  const hdInput: HdPlateRenderInput = { ...input, preset: input.preset ?? "print" };
  const { blob, dpi } = await compositeHdReportPlateBlob(hdInput);
  await copyPngBlobToClipboard(blob);
  return { dpi };
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<void> {
  if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return;
    } catch {
      // Fallback to native Windows clipboard bridge in PyWebView
    }
  }

  const nativeCopy = window.pywebview?.api?.copy_image;
  if (nativeCopy) {
    const b64 = await blobToBase64(blob);
    const res = await nativeCopy(b64);
    if (res.copied) return;
  }

  throw new Error("Clipboard image copy failed or was blocked.");
}
