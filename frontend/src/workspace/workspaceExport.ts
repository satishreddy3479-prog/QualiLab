import { DiagramDoc, FormDoc, FormTemplateSchema, MonteCarloDoc, WorkspaceProjectState } from "./types";
import { downloadBackendFile, downloadBlob } from "../utils/exportReport";

export function buildCleanPrintSvgMarkup(svg: SVGSVGElement): { markup: string; width: number; height: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  // Compute tight content bounds from live SVG (excluding background grid rect & UI handles)
  const contentLive = svg.querySelector(".ws-export-content") as SVGGElement | null;
  let bx = 0;
  let by = 0;
  let bw = 1200;
  let bh = 680;
  if (contentLive) {
    try {
      const box = contentLive.getBBox();
      if (box.width > 8 && box.height > 8) {
        bx = box.x;
        by = box.y;
        bw = box.width;
        bh = box.height;
      }
    } catch {
      // Fallback to default dimensions if detached
    }
  }

  const pad = 36;
  const vx = Math.floor(bx - pad);
  const vy = Math.floor(by - pad);
  const vw = Math.max(480, Math.ceil(bw + pad * 2));
  const vh = Math.max(300, Math.ceil(bh + pad * 2));

  // Strip canvas viewport grid, screen pan/zoom transforms, selection rings, resize handles & quick-add controls
  clone.querySelectorAll(".ws-bg-rect, #ws-grid-pat, .ws-no-export, .ws-port-dot").forEach((el) => el.remove());
  const worldClone = clone.querySelector(".ws-export-world");
  if (worldClone) {
    worldClone.removeAttribute("transform");
  }

  // Enforce clean crisp white paper styling even if user exported while in Night Theme
  clone.querySelectorAll("[fill]").forEach((el) => {
    const cls = el.getAttribute("class") || "";
    if (cls.includes("ws-fishbone-tail") || cls.includes("ws-fishbone-head")) return;
    const f = (el.getAttribute("fill") || "").trim().toLowerCase();
    if (f === "#0b1120" || f === "#131c31" || f === "#182338" || f === "#1e293b") {
      el.setAttribute("fill", "#FFFFFF");
    } else if (f === "#e2e8f0" || f === "#f8fafc" || f === "#cbd5e1") {
      if (el.tagName.toLowerCase() === "text") {
        el.setAttribute("fill", "#0F172A");
      }
    }
  });

  // Ensure crisp plain white paper background rect sits cleanly behind everything
  const bgWhite = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bgWhite.setAttribute("x", String(vx));
  bgWhite.setAttribute("y", String(vy));
  bgWhite.setAttribute("width", String(vw));
  bgWhite.setAttribute("height", String(vh));
  bgWhite.setAttribute("fill", "#FFFFFF");

  const defs = clone.querySelector("defs");
  if (defs && defs.nextSibling) {
    clone.insertBefore(bgWhite, defs.nextSibling);
  } else {
    clone.insertBefore(bgWhite, clone.firstChild);
  }

  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = `:root { --mt-text: #0F172A; --mt-text-strong: #0F172A; --mt-muted: #475569; --mt-surface: #FFFFFF; --mt-surface-alt: #F8FAFC; --mt-bg: #FFFFFF; --mt-border-strong: #CBD5E1; --mt-accent: #4F46E5; --mt-font: "Segoe UI", system-ui, sans-serif; --mt-mono: monospace; } svg { background: #FFFFFF !important; }`;
  clone.insertBefore(styleEl, clone.firstChild);

  clone.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
  clone.setAttribute("width", String(vw));
  clone.setAttribute("height", String(vh));

  return {
    markup: new XMLSerializer().serializeToString(clone),
    width: vw,
    height: vh,
  };
}

export async function renderSvgToPngBase64(svg: SVGSVGElement): Promise<string> {
  const { markup, width: vw, height: vh } = buildCleanPrintSvgMarkup(svg);
  const svgBlob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("SVG rasterization failed"));
      im.src = url;
    });
    const maxW = 1800;
    const scale = Math.min(2.2, Math.max(1.4, maxW / Math.max(480, vw)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(800, Math.round(vw * scale));
    canvas.height = Math.max(480, Math.round(vh * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function buildWorkspaceReportItems(
  project: WorkspaceProjectState,
  formsCatalog: FormTemplateSchema[],
  activeDiagramPng?: string | null
): Record<string, unknown>[] {
  const items: Record<string, unknown>[] = [];
  const now = new Date().toLocaleString();

  for (const item of project.items) {
    if (item.kind === "diagram") {
      const diag = item as DiagramDoc;
      const rows = diag.shapes.map((s) => [
        s.text,
        s.shapeType,
        String(s.shapeData?.process?.yieldPct ?? "-"),
        String(s.shapeData?.lean?.cycleTime ?? "-"),
        String(s.shapeData?.lean?.vaTime ?? "-"),
        s.priority || "-",
      ]);
      const usePng = diag.id === project.activeItemId && activeDiagramPng ? [activeDiagramPng] : [];
      items.push({
        title: `Diagram: ${diag.title}`,
        worksheet_name: project.projectName,
        timestamp: diag.updatedAt || now,
        notes: `Type: ${diag.diagramKind} | Shapes: ${diag.shapes.length} | Connectors: ${diag.connectors.length}`,
        dataset_checksum: "",
        chart_images_b64: usePng,
        tables: rows.length > 0
          ? [{ heading: "Process / Diagram Elements", headers: ["Step / Node", "Shape", "Yield %", "Cycle Time (s)", "VA Time (s)", "Priority"], rows }]
          : [],
      });
    } else if (item.kind === "form") {
      const form = item as FormDoc;
      const schema = form.customSchema || formsCatalog.find((f) => f.id === form.templateId);
      const scalarRows: string[][] = [];
      const tables: { heading: string; headers: string[]; rows: string[][] }[] = [];

      if (schema) {
        for (const sec of schema.sections) {
          for (const f of sec.fields) {
            const val = form.values?.[f.id];
            if (f.type === "repeating_table" && Array.isArray(val) && val.length > 0) {
              const cols = f.columns || [];
              tables.push({
                heading: f.label,
                headers: cols.map((c) => c.label),
                rows: (val as Record<string, unknown>[]).map((r) => cols.map((c) => String(r[c.key] ?? ""))),
              });
            } else if (f.type !== "repeating_table" && val !== undefined && String(val).trim() !== "") {
              scalarRows.push([f.label, String(val)]);
            }
          }
        }
      }

      if (scalarRows.length > 0) {
        tables.unshift({ heading: "Form Summary Fields", headers: ["Field", "Value"], rows: scalarRows });
      }

      items.push({
        title: `Form: ${form.title}`,
        worksheet_name: project.projectName,
        timestamp: form.updatedAt || now,
        notes: schema?.description || "",
        dataset_checksum: "",
        chart_images_b64: [],
        tables,
      });
    } else if (item.kind === "monte_carlo") {
      const mc = item as MonteCarloDoc;
      const simOut = ((mc.lastResult?.outputs as Record<string, unknown>[] | undefined) || [])[0];
      const tables: { heading: string; headers: string[]; rows: string[][] }[] = [
        {
          heading: "Monte Carlo Inputs (X)",
          headers: ["Input", "Distribution", "Parameters"],
          rows: mc.inputs.map((x) => [x.name, x.distribution, JSON.stringify(x.params)]),
        },
      ];
      if (simOut) {
        tables.push({
          heading: `Simulation Results (${mc.nTrials.toLocaleString()} trials)`,
          headers: ["Metric", "Value"],
          rows: [
            ["Output", String(simOut.name)],
            ["Mean", String(simOut.mean)],
            ["StDev", String(simOut.stdev)],
            ["Ppk", String(simOut.ppk ?? "-")],
            ["% Out of Spec", `${simOut.pct_out_of_spec}%`],
            ["DPMO", String(simOut.dpmo)],
          ],
        });
      }
      items.push({
        title: `Monte Carlo: ${mc.title}`,
        worksheet_name: project.projectName,
        timestamp: mc.updatedAt || now,
        notes: `Equations: ${mc.outputs.map((o) => `${o.name} = ${o.equation}`).join("; ")}`,
        dataset_checksum: "",
        chart_images_b64: [],
        tables,
      });
    }
  }

  return items;
}

export async function exportWorkspaceReport(
  fmt: "pdf" | "docx" | "xlsx" | "png" | "json",
  project: WorkspaceProjectState,
  formsCatalog: FormTemplateSchema[],
  activeSvgEl: SVGSVGElement | null
) {
  if (fmt === "png") {
    if (!activeSvgEl) {
      throw new Error("Select a diagram canvas before exporting PNG.");
    }
    const dataUrl = await renderSvgToPngBase64(activeSvgEl);
    if (!dataUrl) throw new Error("Failed to render diagram PNG.");
    const b64 = dataUrl.split(",")[1] || "";
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: "image/png" });
    return downloadBlob(blob, `${project.projectName.replace(/[^a-z0-9_-]+/gi, "_") || "workspace"}-diagram.png`);
  }
  const png = activeSvgEl ? await renderSvgToPngBase64(activeSvgEl) : null;
  const items = buildWorkspaceReportItems(project, formsCatalog, png);
  if (fmt === "json") {
    const payload = {
      exported_at_utc: new Date().toISOString(),
      project,
      report_items: items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    return downloadBlob(blob, `${project.projectName.replace(/[^a-z0-9_-]+/gi, "_") || "workspace"}-report.json`);
  }
  const ext = fmt === "pdf" ? "pdf" : fmt === "docx" ? "docx" : "xlsx";
  return downloadBackendFile(
    "/api/export/report",
    {
      report_title: `${project.projectName} — Workspace Report`,
      author: String(project.dataDefinitions.singleValues.find((d) => d.id === "project_lead")?.value || ""),
      project_notes: `Roadmap: ${project.roadmapId.toUpperCase()} | Total Tools: ${project.items.length}`,
      format: fmt,
      items,
      include_raw_data: false,
      study_lock: null,
    },
    `sixsigma-workspace-report.${ext}`
  );
}
