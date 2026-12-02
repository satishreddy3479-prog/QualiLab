import React, { useEffect, useState } from "react";
import { FileSpreadsheet, Layers } from "lucide-react";
import {
  importWorksheetFile,
  InspectFileResponse,
  inspectWorksheetFile,
  ImportedColSpec,
} from "../utils/api";
import { ColumnType } from "../types/minitab";
import { useEscapeToClose } from "../utils/useDraggableDialog";

interface ImportPreviewDialogProps {
  file: File;
  onClose: () => void;
  onImportSheets: (sheets: { name: string; cols: ImportedColSpec[] }[]) => void;
  onStatus: (msg: string) => void;
}

export const ImportPreviewDialog: React.FC<ImportPreviewDialogProps> = ({
  file,
  onClose,
  onImportSheets,
  onStatus,
}) => {
  useEscapeToClose(onClose, true);
  const [inspectData, setInspectData] = useState<InspectFileResponse | null>(null);
  const [sheetName, setSheetName] = useState<string>("");
  const [importAllSheets, setImportAllSheets] = useState<boolean>(false);
  const [headerRow, setHeaderRow] = useState<number>(1);
  const [dataStartRow, setDataStartRow] = useState<number>(2);
  const [typeOverrides, setTypeOverrides] = useState<Record<string, ColumnType>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [importing, setImporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    inspectWorksheetFile(file, {
      sheetName: sheetName || undefined,
      headerRow,
      dataStartRow,
      typeOverrides,
    })
      .then((res) => {
        if (cancelled) return;
        setInspectData(res);
        if (!sheetName && res.active_sheet) {
          setSheetName(res.active_sheet);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to inspect file.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, sheetName, headerRow, dataStartRow, typeOverrides]);

  const handleConfirmImport = async () => {
    setImporting(true);
    setError(null);
    try {
      const res = await importWorksheetFile(file, {
        sheetName: sheetName || undefined,
        importAllSheets,
        headerRow,
        dataStartRow,
        typeOverrides,
      });
      const list =
        res.worksheets && res.worksheets.length > 0
          ? res.worksheets.map((w) => ({ name: w.worksheet_name, cols: w.columns }))
          : [{ name: res.worksheet_name, cols: res.columns }];
      onImportSheets(list);
      onStatus(
        list.length > 1
          ? `Imported ${list.length} sheets from ${file.name}.`
          : `Imported ${list[0].name} (${list[0].cols.length} cols) from ${file.name}.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import file.");
    } finally {
      setImporting(false);
    }
  };

  const previewCols = inspectData?.preview_columns ?? [];
  const previewRowCount = Math.min(
    10,
    Math.max(0, ...previewCols.map((c) => c.values.length))
  );

  return (
    <div className="modal-backdrop">
      <div className="mt-dialog import-preview-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="mt-dialog-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileSpreadsheet size={15} />
            <span>Import Preview — {file.name}</span>
          </div>
          <button className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="mt-dialog-body" style={{ gridTemplateColumns: "1fr", gap: 12 }}>
          {!(error && !inspectData && !loading) && (
            <>
              <div className="import-controls-grid">
                {inspectData && inspectData.sheets.length > 0 && (
                  <div className="field-row">
                    <label>Worksheet / Tab:</label>
                    <select
                      className="mt-select"
                      value={sheetName}
                      disabled={importAllSheets}
                      onChange={(e) => {
                        setTypeOverrides({});
                        setSheetName(e.target.value);
                      }}
                    >
                      {inspectData.sheets.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} ({s.rows} rows × {s.cols} cols)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="field-row">
                  <label>Header Row # (0 = none):</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    className="mt-input"
                    value={headerRow}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setHeaderRow(v);
                      if (dataStartRow <= v) setDataStartRow(v + 1);
                    }}
                  />
                </div>

                <div className="field-row">
                  <label>Data Start Row #:</label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    className="mt-input"
                    value={dataStartRow}
                    onChange={(e) => setDataStartRow(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
              </div>

              {inspectData && inspectData.sheets.length > 1 && (
                <label className="import-all-check">
                  <input
                    type="checkbox"
                    checked={importAllSheets}
                    onChange={(e) => setImportAllSheets(e.target.checked)}
                  />
                  <Layers size={13} />
                  <span>
                    Import all {inspectData.sheets.length} Excel sheets as separate worksheets
                  </span>
                </label>
              )}

              {inspectData && inspectData.raw_rows.length > 0 && headerRow > 1 && (
                <div className="import-raw-hint">
                  Skipping rows 1–{headerRow - 1} ({inspectData.raw_rows[0]?.slice(0, 3).join(" | ")})
                </div>
              )}

              <div className="field-row">
                <label>
                  Live Preview (First {previewRowCount} Data Rows) — Click type pills to override:
                </label>
                <div className="import-preview-scroll">
                  {loading ? (
                    <div style={{ padding: 16, color: "var(--mt-muted)" }}>Inspecting file...</div>
                  ) : previewCols.length === 0 ? (
                    <div style={{ padding: 16, color: "var(--mt-muted)" }}>No data found with current row offsets.</div>
                  ) : (
                    <table className="mt-table" style={{ width: "100%", margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ width: 38 }}>#</th>
                          {previewCols.map((c, idx) => (
                            <th key={c.id} style={{ textAlign: "left" }}>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                <span>{c.name}</span>
                                <select
                                  className="ws-type-select"
                                  value={typeOverrides[String(idx)] ?? c.type}
                                  onChange={(e) =>
                                    setTypeOverrides((prev) => ({
                                      ...prev,
                                      [String(idx)]: e.target.value as ColumnType,
                                    }))
                                  }
                                >
                                  <option value="numeric">Num</option>
                                  <option value="text">Txt</option>
                                  <option value="date">Date</option>
                                </select>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: previewRowCount }).map((_, rIdx) => (
                          <tr key={rIdx}>
                            <td style={{ textAlign: "center", color: "var(--mt-muted)" }}>{rIdx + 1}</td>
                            {previewCols.map((c) => (
                              <td key={`${c.id}-${rIdx}`} style={{ textAlign: c.type === "numeric" ? "right" : "left" }}>
                                {String(c.values[rIdx] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="mt-dialog-footer">
          <button className="btn-secondary" onClick={onClose}>
            {error && !inspectData ? "Close" : "Cancel"}
          </button>
          <button
            className="btn-primary"
            disabled={loading || importing || Boolean(error) || previewCols.length === 0}
            onClick={handleConfirmImport}
          >
            {importing
              ? "Importing..."
              : importAllSheets && inspectData
                ? `Import All ${inspectData.sheets.length} Sheets`
                : `Import ${sheetName || "Worksheet"}`}
          </button>
        </div>
      </div>
    </div>
  );
};
