import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FileSpreadsheet, FileText, Globe, Lock, Pin, Printer, ShieldCheck } from "lucide-react";
import { OutputItem, StudyLockMetadata, Worksheet } from "../types/minitab";
import { useValidationStatus } from "../utils/chartVerification";
import {
  downloadBackendFile,
  exportStandaloneHtmlReport,
  extractStructuredItemForExport,
  withLightPrintTheme,
} from "../utils/exportReport";
import { useDraggableDialog, useEscapeToClose } from "../utils/useDraggableDialog";

interface ExportDialogProps {
  outputs: OutputItem[];
  pinnedIds: string[];
  worksheets?: Worksheet[];
  studyLock?: StudyLockMetadata;
  reportTitle: string;
  author: string;
  projectNotes: string;
  onChangeMetadata: (meta: { reportTitle: string; author: string; projectNotes: string }) => void;
  onTogglePin?: (id: string) => void;
  onClose: () => void;
  onStatus: (msg: string) => void;
  isPopoutWindow?: boolean;
  onPopoutWindow?: () => void;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  outputs,
  pinnedIds,
  worksheets,
  studyLock,
  reportTitle,
  author,
  projectNotes,
  onChangeMetadata,
  onTogglePin,
  onClose,
  onStatus,
  isPopoutWindow = false,
  onPopoutWindow,
}) => {
  const { dragStyle, onHeaderMouseDown } = useDraggableDialog(isPopoutWindow);
  useEscapeToClose(onClose, !isPopoutWindow);
  // Ordered list of included item IDs: start with pinned order if any, else all outputs
  const [orderedIds, setOrderedIds] = useState<string[]>(() => {
    const validPinned = pinnedIds.filter((id) => outputs.some((o) => o.id === id));
    return validPinned.length > 0 ? validPinned : outputs.map((o) => o.id);
  });
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [lightPrintTheme, setLightPrintTheme] = useState<boolean>(true);
  const [includeRawData, setIncludeRawData] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const validationStatus = useValidationStatus();

  useEffect(() => {
    setOrderedIds((prev) => prev.filter((id) => outputs.some((o) => o.id === id)));
  }, [outputs]);

  const selectedItems = orderedIds
    .map((id) => outputs.find((o) => o.id === id))
    .filter((x): x is OutputItem => Boolean(x));

  const toggleId = (id: string) => {
    setOrderedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveOrder = (id: string, dir: -1 | 1) => {
    setOrderedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleExport = async (fmt: "pdf" | "docx" | "xlsx" | "html" | "print") => {
    if (selectedItems.length === 0) {
      setError("Select or pin at least one analysis item to include in the report.");
      return;
    }
    setError(null);
    setBusyFormat(fmt);
    try {
      if (fmt === "print") {
        onClose();
        setTimeout(() => {
          void withLightPrintTheme(lightPrintTheme, async () => {
            window.print();
          });
        }, 120);
        return;
      }
      if (fmt === "html") {
        const res = await exportStandaloneHtmlReport(
          reportTitle,
          author,
          projectNotes,
          selectedItems,
          lightPrintTheme,
          includeRawData,
          studyLock,
          worksheets
        );
        onStatus(res.saved ? `Saved HTML report to ${res.path}` : "HTML export cancelled.");
        if (res.saved) onClose();
        return;
      }
      const structured = await withLightPrintTheme(lightPrintTheme, () =>
        Promise.all(
          selectedItems.map((it) => {
            const wsMatch = worksheets?.find((w) => w.id === it.worksheetId);
            return extractStructuredItemForExport(it, includeRawData, wsMatch);
          })
        )
      );
      const extMap: Record<"pdf" | "docx" | "xlsx", string> = {
        pdf: "sixsigma-executive-report.pdf",
        docx: "sixsigma-executive-report.docx",
        xlsx: "sixsigma-executive-report.xlsx",
      };
      const res = await downloadBackendFile(
        "/api/export/report",
        {
          report_title: reportTitle,
          author,
          project_notes: projectNotes,
          format: fmt,
          items: structured,
          include_raw_data: includeRawData,
          study_lock: studyLock?.locked ? studyLock : null,
        },
        extMap[fmt]
      );
      onStatus(res.saved ? `Saved .${fmt} report to ${res.path}` : "Export cancelled.");
      if (res.saved) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className={isPopoutWindow ? "popout-host-wrap" : "modal-backdrop floating-tool-backdrop"}>
      <div className="mt-dialog report-studio-dialog" style={dragStyle} onClick={(e) => e.stopPropagation()}>
        <div className={`mt-dialog-header ${isPopoutWindow ? "" : "draggable-dialog-header"}`} onMouseDown={onHeaderMouseDown}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileText size={15} />
            <span>Executive Report Studio &amp; Multi-Format Builder</span>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {!isPopoutWindow && onPopoutWindow && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "2px 8px", fontSize: 11.5 }}
                onClick={onPopoutWindow}
                title="Open in separate Six Sigma window"
              >
                ↗ Pop Out
              </button>
            )}
            <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="mt-dialog-body" style={{ gridTemplateColumns: "1fr" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <div className="field-row">
              <label>Report Title:</label>
              <input
                className="mt-input"
                value={reportTitle}
                onChange={(e) => onChangeMetadata({ reportTitle: e.target.value, author, projectNotes })}
              />
            </div>
            <div className="field-row">
              <label>Author / Engineer:</label>
              <input
                className="mt-input"
                value={author}
                placeholder="Quality / Process Engineer"
                onChange={(e) => onChangeMetadata({ reportTitle, author: e.target.value, projectNotes })}
              />
            </div>
          </div>

          <div className="field-row">
            <label>Executive Summary &amp; Key Recommendations:</label>
            <textarea
              className="mt-input"
              rows={2}
              value={projectNotes}
              placeholder="Summarize capability verdicts, hypothesis conclusions, root causes, and corrective actions..."
              onChange={(e) => onChangeMetadata({ reportTitle, author, projectNotes: e.target.value })}
            />
          </div>

          <div className="field-row">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
              <label>
                Report Basket Sequence ({selectedItems.length} included • {pinnedIds.length} pinned):
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  className="tool-btn compact"
                  onClick={() => setOrderedIds(pinnedIds.filter((id) => outputs.some((o) => o.id === id)))}
                >
                  <Pin size={11} /> Use Pinned ({pinnedIds.length})
                </button>
                <button className="tool-btn compact" onClick={() => setOrderedIds(outputs.map((o) => o.id))}>
                  Select All
                </button>
                <button className="tool-btn compact" onClick={() => setOrderedIds([])}>
                  Clear
                </button>
              </div>
            </div>

            <div className="col-listbox" style={{ height: 175 }}>
              {outputs.length === 0 ? (
                <div style={{ padding: 10, color: "var(--mt-muted)" }}>
                  Run an analysis first and click "Pin to Report" on any output card.
                </div>
              ) : (
                <>
                  {selectedItems.map((o, idx) => (
                    <div key={o.id} className="export-check-item studio-row">
                      <input
                        type="checkbox"
                        checked
                        onChange={() => toggleId(o.id)}
                      />
                      <span className="studio-order-badge">{idx + 1}</span>
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {o.title}
                      </span>
                      {pinnedIds.includes(o.id) && <span className="pin-pill-mini">Pinned</span>}
                      <span className="export-check-meta">{o.worksheetName}</span>
                      <div style={{ display: "flex", gap: 2 }}>
                        <button
                          type="button"
                          className="tool-btn compact"
                          disabled={idx === 0}
                          title="Move up"
                          onClick={() => moveOrder(o.id, -1)}
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          className="tool-btn compact"
                          disabled={idx === selectedItems.length - 1}
                          title="Move down"
                          onClick={() => moveOrder(o.id, 1)}
                        >
                          <ArrowDown size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {outputs
                    .filter((o) => !orderedIds.includes(o.id))
                    .map((o) => (
                      <div key={o.id} className="export-check-item studio-row unchecked">
                        <input
                          type="checkbox"
                          checked={false}
                          onChange={() => toggleId(o.id)}
                        />
                        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {o.title}
                        </span>
                        {onTogglePin && (
                          <button
                            type="button"
                            className="tool-btn compact"
                            onClick={() => {
                              onTogglePin(o.id);
                              toggleId(o.id);
                            }}
                          >
                            <Pin size={10} /> Pin
                          </button>
                        )}
                        <span className="export-check-meta">{o.worksheetName}</span>
                      </div>
                    ))}
                </>
              )}
            </div>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {studyLock?.locked && (
          <div className="report-cert-banner ok" style={{ marginBottom: 8 }}>
            <Lock size={14} />
            <span>
              <strong>FINALIZED STUDY SIGN-OFF:</strong> Part / Char <code>{studyLock.partNumber || "-"}</code>
              {" • "}Analyst <strong>{studyLock.analystName || "-"}</strong>
              {" • "}UTC <code>{studyLock.lockedAtUtc || "-"}</code>
            </span>
          </div>
        )}

        <div className={`report-cert-banner ${validationStatus.verified ? "ok" : "warn"}`}>
          <ShieldCheck size={14} />
          <span>
            <strong>{validationStatus.verified ? "VALIDATED BUILD" : validationStatus.status_label ?? validationStatus.status}</strong>
            {" • "}Build <code>{validationStatus.build_id}</code>
            {" • "}SHA-256 <code>{validationStatus.short_hash}</code>
            {validationStatus.total_checks > 0 && (
              <>
                {" • "}
                {validationStatus.benchmark_summary}
              </>
            )}
          </span>
        </div>

        <div className="mt-dialog-footer" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button className="btn-secondary" onClick={onClose}>Close</button>
            <label className="print-theme-toggle" title="Force white-background Daylight charts during PDF/Word/HTML export even when Night Mode is active">
              <input
                type="checkbox"
                checked={lightPrintTheme}
                onChange={(e) => setLightPrintTheme(e.target.checked)}
              />
              Export Charts in Light Print Theme
            </label>
            <label className="print-theme-toggle" title="Appends the full input dataset table, dataset SHA-256 hash, and omitted/missing row audit log to PDF, Word, Excel, and HTML reports">
              <input
                type="checkbox"
                checked={includeRawData}
                onChange={(e) => setIncludeRawData(e.target.checked)}
              />
              Include Raw Input Data &amp; Excluded-Row Audit Log for PPAP/IATF Traceability
            </label>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn-secondary" disabled={busyFormat !== null} onClick={() => handleExport("html")}>
              <Globe size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              HTML
            </button>
            <button className="btn-secondary" disabled={busyFormat !== null} onClick={() => handleExport("print")}>
              <Printer size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Print
            </button>
            <button className="btn-secondary" disabled={busyFormat !== null} onClick={() => handleExport("xlsx")}>
              <FileSpreadsheet size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              {busyFormat === "xlsx" ? "Exporting..." : "Excel (.xlsx)"}
            </button>
            <button className="btn-secondary" disabled={busyFormat !== null} onClick={() => handleExport("docx")}>
              <FileText size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              {busyFormat === "docx" ? "Exporting..." : "Word (.docx)"}
            </button>
            <button className="btn-primary" disabled={busyFormat !== null} onClick={() => handleExport("pdf")}>
              <FileText size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              {busyFormat === "pdf" ? "Generating PDF..." : "Export PDF (.pdf)"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
