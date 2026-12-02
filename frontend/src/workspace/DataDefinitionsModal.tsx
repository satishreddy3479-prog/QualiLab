import React, { useState } from "react";
import { Link2, Plus, Trash2 } from "lucide-react";
import { DataDefinitionsState } from "./types";
import { uid } from "./templates/diagramStarters";

interface DataDefinitionsModalProps {
  data: DataDefinitionsState;
  readOnly: boolean;
  onChange: (next: DataDefinitionsState) => void;
  onClose: () => void;
}

export const DataDefinitionsModal: React.FC<DataDefinitionsModalProps> = ({
  data,
  readOnly,
  onChange,
  onClose,
}) => {
  const [newLabel, setNewLabel] = useState("");
  const [newType, setNewType] = useState<"text" | "memo" | "numeric" | "date">("text");

  return (
    <div className="modal-backdrop floating-tool-backdrop" onClick={onClose}>
      <div className="mt-dialog ws-datadef-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mt-dialog-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Link2 size={15} />
            <span>Data Definitions — Project-Wide Connected Data Fields</span>
          </div>
          <button type="button" className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>✕</button>
        </div>

        <div className="ws-datadef-body">
          <p className="ws-muted-note">
            Updating any Single-Value field here synchronizes automatically across Project Charter, A3, PDCA, FMEA, Control Plan &amp; 8D Reports.
          </p>

          <div className="ws-table-scroll">
            <table className="ws-edit-table">
              <thead>
                <tr>
                  <th>Field ID</th>
                  <th>Label</th>
                  <th>Type</th>
                  <th>Current Value</th>
                </tr>
              </thead>
              <tbody>
                {data.singleValues.map((sv) => (
                  <tr key={sv.id}>
                    <td><code>{sv.id}</code></td>
                    <td>{sv.label}</td>
                    <td>{sv.type}</td>
                    <td>
                      <input
                        type={sv.type === "numeric" ? "number" : sv.type === "date" ? "date" : "text"}
                        disabled={readOnly}
                        value={String(sv.value)}
                        onChange={(e) =>
                          onChange({
                            ...data,
                            singleValues: data.singleValues.map((it) =>
                              it.id === sv.id
                                ? { ...it, value: sv.type === "numeric" ? Number(e.target.value) : e.target.value }
                                : it
                            ),
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!readOnly && (
            <div className="ws-datadef-add">
              <input placeholder="New custom field label..." value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
              <select value={newType} onChange={(e) => setNewType(e.target.value as "text" | "memo" | "numeric" | "date")}>
                <option value="text">Text</option>
                <option value="numeric">Numeric</option>
                <option value="date">Date</option>
                <option value="memo">Memo</option>
              </select>
              <button
                type="button"
                className="ws-btn-accent"
                onClick={() => {
                  if (!newLabel.trim()) return;
                  onChange({
                    ...data,
                    singleValues: [
                      ...data.singleValues,
                      {
                        id: uid("df").replace(/-/g, "_"),
                        label: newLabel.trim(),
                        type: newType,
                        value: newType === "numeric" ? 0 : "",
                      },
                    ],
                  });
                  setNewLabel("");
                }}
              >
                <Plus size={13} /> Add Field
              </button>
            </div>
          )}

          {data.tables.map((tbl) => (
            <div key={tbl.id} className="ws-datadef-tbl">
              <div className="ws-tbl-hdr">
                <strong>Data Table: {tbl.name}</strong>
                {!readOnly && (
                  <button
                    type="button"
                    className="ws-mini-btn"
                    onClick={() => {
                      const row: Record<string, string | number> = {};
                      tbl.columns.forEach((c) => { row[c.key] = c.type === "numeric" ? 0 : ""; });
                      onChange({
                        ...data,
                        tables: data.tables.map((t) => (t.id === tbl.id ? { ...t, rows: [...t.rows, row] } : t)),
                      });
                    }}
                  >
                    <Plus size={12} /> Add Row
                  </button>
                )}
              </div>
              <table className="ws-edit-table">
                <thead>
                  <tr>
                    {tbl.columns.map((c) => <th key={c.key}>{c.label}</th>)}
                    {!readOnly && <th></th>}
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((r, rIdx) => (
                    <tr key={rIdx}>
                      {tbl.columns.map((c) => (
                        <td key={c.key}>
                          <input
                            disabled={readOnly}
                            value={String(r[c.key] ?? "")}
                            onChange={(e) =>
                              onChange({
                                ...data,
                                tables: data.tables.map((t) =>
                                  t.id === tbl.id
                                    ? {
                                        ...t,
                                        rows: t.rows.map((rr, i) => (i === rIdx ? { ...rr, [c.key]: e.target.value } : rr)),
                                      }
                                    : t
                                ),
                              })
                            }
                          />
                        </td>
                      ))}
                      {!readOnly && (
                        <td>
                          <button
                            type="button"
                            className="ws-del-row-btn"
                            onClick={() =>
                              onChange({
                                ...data,
                                tables: data.tables.map((t) =>
                                  t.id === tbl.id ? { ...t, rows: t.rows.filter((_, i) => i !== rIdx) } : t
                                ),
                              })
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
