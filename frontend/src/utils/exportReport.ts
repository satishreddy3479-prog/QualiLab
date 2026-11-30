import {
  OutputItem,
  RawAuditSnapshot,
  StudyLockMetadata,
  Worksheet,
  formatColumnDisplay,
} from "../types/minitab";
import {
  canonicalStringify,
  extractAuditMetadata,
  fetchValidationStatus,
  sha256Hex,
} from "./chartVerification";
import {
  blobToBase64,
  compositeDomPlateBlob,
  copyPngBlobToClipboard,
  downloadBlob,
  getCardExportPlateElements,
  HdResolutionPreset,
  serializeDomPlateSvg,
  withLightPrintTheme,
} from "./hdExport";

export { downloadBlob, withLightPrintTheme };

const AUDIT_MISSING_TOKENS = new Set(["", "*", "na", "n/a", "nan", "null", "none"]);

export function buildRawAuditSnapshot(
  ws: Worksheet,
  payload: Record<string, unknown>
): RawAuditSnapshot {
  const activeCols = ws.columns.filter(
    (col) => col.name.trim() !== "" || col.values.some((v) => String(v ?? "").trim() !== "")
  );
  const colsToUse = activeCols.length > 0 ? activeCols : ws.columns.slice(0, 1);

  let maxPopRow = 0;
  for (const col of colsToUse) {
    for (let r = col.values.length - 1; r >= 0; r -= 1) {
      if (String(col.values[r] ?? "").trim() !== "") {
        if (r + 1 > maxPopRow) maxPopRow = r + 1;
        break;
      }
    }
  }

  const headers = ["Row #", ...colsToUse.map((c) => formatColumnDisplay(c))];
  const rows: string[][] = [];
  const excluded_rows: { row: number; reason: string; detail: string }[] = [];

  const uiOpts =
    payload._uiOptions && typeof payload._uiOptions === "object"
      ? (payload._uiOptions as Record<string, unknown>)
      : {};
  const rawOmitStr = typeof uiOpts.omitPoints === "string" ? uiOpts.omitPoints : "";
  const omitPoints: number[] = Array.from(
    new Set(
      rawOmitStr
        .split(/[\s,;]+/)
        .map((t) => Number(t.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1)
    )
  );
  const omitSet = new Set(omitPoints);

  for (let r = 0; r < maxPopRow; r += 1) {
    const rowNum = r + 1;
    const cellVals = colsToUse.map((c) => String(c.values[r] ?? ""));
    rows.push([String(rowNum), ...cellVals]);

    const missingCols: string[] = [];
    colsToUse.forEach((c, idx) => {
      const tok = cellVals[idx].trim().toLowerCase();
      if (AUDIT_MISSING_TOKENS.has(tok)) {
        missingCols.push(`${formatColumnDisplay(c)}=${cellVals[idx].trim() || "(blank)"}`);
      }
    });
    if (missingCols.length > 0) {
      excluded_rows.push({
        row: rowNum,
        reason: "Missing / Blank Cell",
        detail: missingCols.join("; "),
      });
    } else if (omitSet.has(rowNum)) {
      excluded_rows.push({
        row: rowNum,
        reason: "Omitted via Options",
        detail: "Excluded from control/capability parameter estimation",
      });
    }
  }

  for (const pt of omitPoints) {
    if (pt > maxPopRow) {
      excluded_rows.push({
        row: pt,
        reason: "Omitted via Options",
        detail: "Subgroup / point index omitted from parameter estimation",
      });
    }
  }

  const skippedSg = Array.isArray(payload.skipped_subgroups)
    ? payload.skipped_subgroups.map(String)
    : payload.spc &&
        typeof payload.spc === "object" &&
        Array.isArray((payload.spc as Record<string, unknown>).skipped_subgroups)
      ? ((payload.spc as Record<string, unknown>).skipped_subgroups as unknown[]).map(String)
      : undefined;

  const nMissing =
    typeof payload.n_missing === "number"
      ? payload.n_missing
      : typeof payload.n_missing_pairs === "number"
        ? payload.n_missing_pairs
        : payload.descriptive &&
            typeof payload.descriptive === "object" &&
            typeof (payload.descriptive as Record<string, unknown>).n_missing === "number"
          ? Number((payload.descriptive as Record<string, unknown>).n_missing)
          : excluded_rows.length;

  const dataset_sha256 = sha256Hex(canonicalStringify({ worksheet: ws.name, headers, rows }));

  return {
    dataset_sha256,
    worksheet_name: ws.name,
    headers,
    rows,
    excluded_rows,
    ...(omitPoints.length > 0 ? { omit_points: omitPoints } : {}),
    ...(skippedSg && skippedSg.length > 0 ? { skipped_subgroups: skippedSg } : {}),
    n_missing: nMissing,
  };
}

export async function downloadBackendFile(
  endpoint: string,
  body: Record<string, unknown>,
  filename: string
): Promise<{ saved: boolean; path?: string }> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail ?? `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  return downloadBlob(blob, filename);
}

function loadPngBlobImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode exported PNG buffer."));
    };
    img.src = url;
  });
}

async function renderCardCompositePngBlob(
  item: OutputItem,
  preset: HdResolutionPreset = "print"
): Promise<Blob> {
  const card = document.getElementById(`output-${item.id}`);
  if (!card) throw new Error("Output card not rendered.");

  return withLightPrintTheme(true, async () => {
    const plates = getCardExportPlateElements(card);
    if (plates.length === 0) {
      throw new Error("This output card contains no charts or visual plates to export as PNG.");
    }

    if (plates.length === 1) {
      const { blob } = await compositeDomPlateBlob(plates[0], {
        preset,
        preserveDarkTheme: false,
        skipThemeSwitch: true,
      });
      return blob;
    }

    const rendered = await Promise.all(
      plates.map(async (pl) => {
        const res = await compositeDomPlateBlob(pl, {
          preset,
          preserveDarkTheme: false,
          skipThemeSwitch: true,
        });
        const img = await loadPngBlobImage(res.blob);
        return { img, width: res.width, height: res.height };
      })
    );

    const gap = 36;
    const maxW = Math.max(...rendered.map((r) => r.width));
    const totalH = rendered.reduce((acc, r) => acc + r.height, 0) + gap * (rendered.length - 1);
    const canvas = document.createElement("canvas");
    canvas.width = maxW;
    canvas.height = totalH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let yCursor = 0;
    for (const r of rendered) {
      ctx.drawImage(r.img, Math.round((maxW - r.width) / 2), yCursor);
      yCursor += r.height + gap;
    }

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode PNG image."));
      }, "image/png");
    });
  });
}

export async function exportCardChartPng(
  item: OutputItem
): Promise<{ saved: boolean; path?: string }> {
  const pngBlob = await renderCardCompositePngBlob(item, "print");
  const safeName = item.title.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 50);
  return downloadBlob(pngBlob, `${safeName}-300dpi.png`);
}

export async function copyCardChartPng(item: OutputItem): Promise<boolean> {
  const pngBlob = await renderCardCompositePngBlob(item, "print");
  await copyPngBlobToClipboard(pngBlob);
  return true;
}

export async function extractStructuredItemForExport(
  item: OutputItem,
  includeRawData = false,
  fallbackWs?: Worksheet
): Promise<{
  title: string;
  worksheet_name: string;
  timestamp: string;
  notes: string;
  dataset_checksum: string;
  method_spec: string;
  parameters_summary: string;
  tables: { heading: string; headers: string[]; rows: string[][] }[];
  chart_images_b64: string[];
  svg_markups: string[];
  raw_audit?: RawAuditSnapshot;
}> {
  const status = await fetchValidationStatus();
  const auditMeta = extractAuditMetadata(item.toolId, item.payload, status.method_specs);
  const card = document.getElementById(`output-${item.id}`);
  const tables: { heading: string; headers: string[]; rows: string[][] }[] = [];
  const chart_images_b64: string[] = [];
  const svg_markups: string[] = [];

  if (card) {
    const tableEls = Array.from(card.querySelectorAll("table"));
    for (const tbl of tableEls) {
      const prev = tbl.previousElementSibling;
      const heading =
        prev &&
        (prev.classList.contains("mt-section-title") ||
          prev.classList.contains("cap-block-heading"))
          ? (prev.textContent ?? "").trim()
          : "";
      const headRow = tbl.querySelector("thead tr");
      const headers = headRow
        ? Array.from(headRow.querySelectorAll("th")).map((th) =>
            (th.textContent ?? "").trim()
          )
        : [];
      const bodyRows = Array.from(tbl.querySelectorAll("tbody tr")).map((tr) =>
        Array.from(tr.querySelectorAll("td,th")).map((cell) =>
          (cell.textContent ?? "").trim()
        )
      );
      tables.push({ heading, headers, rows: bodyRows });
    }

    await withLightPrintTheme(true, async () => {
      const plates = getCardExportPlateElements(card);
      for (const plateEl of plates) {
        const [{ markup }, { blob }] = await Promise.all([
          serializeDomPlateSvg(plateEl, { preserveDarkTheme: false, skipThemeSwitch: true }),
          compositeDomPlateBlob(plateEl, { preset: "print", preserveDarkTheme: false, skipThemeSwitch: true }),
        ]);
        svg_markups.push(markup);
        const b64 = await blobToBase64(blob);
        chart_images_b64.push(`data:image/png;base64,${b64}`);
      }
    });
  }

  const rawAudit = includeRawData
    ? item.rawAudit ?? (fallbackWs ? buildRawAuditSnapshot(fallbackWs, item.payload) : undefined)
    : undefined;

  return {
    title: item.title,
    worksheet_name: item.worksheetName,
    timestamp: item.timestamp,
    notes: item.notes ?? "",
    dataset_checksum: auditMeta.datasetHash,
    method_spec: auditMeta.methodSpec,
    parameters_summary: auditMeta.parametersSummary,
    tables,
    chart_images_b64,
    svg_markups,
    ...(rawAudit ? { raw_audit: rawAudit } : {}),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function exportStandaloneHtmlReport(
  reportTitle: string,
  author: string,
  projectNotes: string,
  items: OutputItem[],
  lightPrint = true,
  includeRawData = false,
  studyLock?: StudyLockMetadata,
  worksheets?: Worksheet[]
): Promise<{ saved: boolean; path?: string }> {
  const status = await fetchValidationStatus();
  const extracted = await withLightPrintTheme(lightPrint, () =>
    Promise.all(
      items.map((it) => {
        const wsMatch = worksheets?.find((w) => w.id === it.worksheetId);
        return extractStructuredItemForExport(it, includeRawData, wsMatch);
      })
    )
  );
  const lockBannerHtml =
    studyLock && studyLock.locked
      ? `<div style="background:#eff6ff;border:1px solid #93c5fd;border-radius:6px;padding:10px 14px;margin-bottom:16px;font-size:12.5px;color:#1e3a5f;">
          <strong>FINALIZED / READ-ONLY STUDY SIGN-OFF:</strong>
          Part / Characteristic: <code>${escapeHtml(studyLock.partNumber || "-")}</code> &nbsp;|&nbsp;
          Analyst: <strong>${escapeHtml(studyLock.analystName || "-")}</strong> &nbsp;|&nbsp;
          UTC Timestamp: <code>${escapeHtml(studyLock.lockedAtUtc || "-")}</code>
        </div>`
      : "";
  const certSectionHtml = `
    <section class="card" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:14px 16px;">
      <h2 style="margin-top:0;color:#065f46;">Validation &amp; Audit Summary — Software Verification Certificate</h2>
      <div style="font-size:12px;line-height:1.6;">
        <div><strong>Engine Integrity:</strong> ${escapeHtml(status.status_label ?? status.status)}</div>
        <div><strong>Checks Passed:</strong> ${escapeHtml(status.benchmark_summary ?? "")}</div>
        <div><strong>Build / Version:</strong> ${escapeHtml(status.build_id)} (v${escapeHtml(status.app_version)}) &nbsp;|&nbsp; <strong>Engine SHA-256:</strong> <code>${escapeHtml(status.engine_hash)}</code></div>
        <div><strong>Basis:</strong> ${escapeHtml(status.standards.join("; "))}</div>
      </div>
      <table>
        <thead><tr><th>#</th><th>Analysis</th><th>Worksheet</th><th>Dataset SHA-256</th><th>Sub-Dialog &amp; Method Parameters</th></tr></thead>
        <tbody>
          ${extracted
            .map(
              (it, i) =>
                `<tr><td style="text-align:center">${i + 1}</td><td style="text-align:left">${escapeHtml(it.title)}</td><td style="text-align:left">${escapeHtml(it.worksheet_name)}</td><td style="text-align:left"><code>${escapeHtml(it.dataset_checksum.slice(0, 16))}</code></td><td style="text-align:left">${escapeHtml(it.parameters_summary)}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </section>`;
  const sectionsHtml = extracted
    .map((item) => {
      const chartsHtml = item.svg_markups
        .map((svg) => `<div class="chart-wrap">${svg}</div>`)
        .join("\n");
      const tablesHtml = item.tables
        .map((t) => {
          const hRow = t.headers.length
            ? `<thead><tr>${t.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>`
            : "";
          const bRows = t.rows
            .map(
              (r) =>
                `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`
            )
            .join("");
          return `${t.heading ? `<h3>${escapeHtml(t.heading)}</h3>` : ""}<table>${hRow}<tbody>${bRows}</tbody></table>`;
        })
        .join("\n");
      const notesHtml = item.notes.trim()
        ? `<div class="notes"><strong>Analyst Notes:</strong> ${escapeHtml(item.notes)}</div>`
        : "";
      let rawAuditHtml = "";
      if (includeRawData && item.raw_audit) {
        const ra = item.raw_audit;
        const exclHtml =
          ra.excluded_rows.length > 0
            ? `<table><thead><tr><th>Row #</th><th>Reason</th><th>Details</th></tr></thead><tbody>${ra.excluded_rows
                .map(
                  (ex) =>
                    `<tr><td style="text-align:center">${ex.row}</td><td style="text-align:left">${escapeHtml(ex.reason)}</td><td style="text-align:left">${escapeHtml(ex.detail)}</td></tr>`
                )
                .join("")}</tbody></table>`
            : `<div style="font-size:12px;color:#475569;margin-bottom:8px;">Excluded Rows: None (0 missing or omitted rows).</div>`;
        const rawTblHtml =
          ra.headers.length > 0 && ra.rows.length > 0
            ? `<table><thead><tr>${ra.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${ra.rows
                .map((rv) => `<tr>${rv.map((cv) => `<td>${escapeHtml(cv)}</td>`).join("")}</tr>`)
                .join("")}</tbody></table>`
            : "";
        rawAuditHtml = `
          <div style="margin-top:12px;padding-top:10px;border-top:1px dashed #cbd5e1;">
            <h3>PPAP / IATF Raw Input Data &amp; Excluded-Row Audit Log</h3>
            <div style="font-size:11.5px;color:#475569;margin-bottom:6px;">
              <strong>Raw Worksheet SHA-256:</strong> <code>${escapeHtml(ra.dataset_sha256)}</code> &nbsp;|&nbsp;
              <strong>Missing / Excluded Count:</strong> ${ra.n_missing ?? ra.excluded_rows.length}
              ${ra.omit_points?.length ? ` &nbsp;|&nbsp; <strong>Omitted Points:</strong> ${escapeHtml(ra.omit_points.join(", "))}` : ""}
            </div>
            ${exclHtml}
            ${rawTblHtml}
          </div>`;
      }
      return `
        <section class="card">
          <div class="meta">${escapeHtml(item.worksheet_name)} • ${escapeHtml(item.timestamp)}</div>
          <h2>${escapeHtml(item.title)}</h2>
          <div class="charts">${chartsHtml}</div>
          ${tablesHtml}
          ${notesHtml}
          ${rawAuditHtml}
        </section>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(reportTitle)}</title>
<style>
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1e293b; background: #f8fafc; margin: 0; padding: 28px; }
  .container { max-width: 960px; margin: 0 auto; background: #fff; padding: 32px 40px; border: 1px solid #cbd5e1; border-radius: 6px; }
  h1 { color: #163b65; margin: 0 0 6px; font-size: 24px; }
  .doc-meta { color: #64748b; font-size: 13px; margin-bottom: 18px; }
  .exec-notes { background: #f1f5f9; border-left: 4px solid #1d5b9b; padding: 10px 14px; margin-bottom: 22px; font-size: 13.5px; }
  .card { border-top: 2px solid #e2e8f0; padding-top: 18px; margin-top: 22px; page-break-inside: avoid; }
  .meta { font-size: 11.5px; color: #64748b; text-transform: uppercase; }
  h2 { color: #0f172a; margin: 4px 0 12px; font-size: 18px; }
  h3 { color: #1e3a5f; margin: 12px 0 4px; font-size: 13px; }
  .charts { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
  .chart-wrap { max-width: 100%; border: 1px solid #e2e8f0; padding: 6px; border-radius: 4px; }
  table { border-collapse: collapse; font-size: 12px; margin-bottom: 10px; min-width: 360px; }
  th, td { padding: 4px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; }
  th:first-child, td:first-child { text-align: left; }
  th { background: #f8fafc; border-top: 1.5px solid #475569; border-bottom: 1px solid #94a3b8; }
  .notes { margin-top: 8px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 12.5px; }
  @media print { body { background: #fff; padding: 0; } .container { border: none; padding: 0; } }
</style>
</head>
<body>
  <div class="container">
    <h1>${escapeHtml(reportTitle)}</h1>
    <div class="doc-meta">${author ? `Prepared by ${escapeHtml(author)} • ` : ""}Generated ${new Date().toLocaleString()}</div>
    ${lockBannerHtml}
    ${projectNotes.trim() ? `<div class="exec-notes">${escapeHtml(projectNotes)}</div>` : ""}
    ${sectionsHtml}
    ${certSectionHtml}
  </div>
</body>
</html>`;

  return downloadBlob(
    new Blob([html], { type: "text/html;charset=utf-8" }),
    "qualilab-report.html"
  );
}
