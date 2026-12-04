import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookmarkPlus, Calculator, Copy, Eye, Link2, Plus, Settings2, Trash2, Unlink } from "lucide-react";
import { OutputItem } from "../../types/minitab";
import {
  DataDefinitionsState,
  DiagramDoc,
  FormDoc,
  FormTemplateSchema,
} from "../types";
import { evaluateWorkspaceForm } from "../workspaceApi";
import { uid } from "../templates/diagramStarters";
import { SpecializedFormHeaderWidgets } from "./SpecializedFormViews";

interface FormRendererProps {
  form: FormDoc;
  schema: FormTemplateSchema;
  readOnly: boolean;
  dataDefinitions: DataDefinitionsState;
  diagrams: DiagramDoc[];
  otherForms: FormDoc[];
  statOutputs: OutputItem[];
  trizParameters: { id: number; name: string }[];
  onChange: (next: FormDoc) => void;
  onUpdateDataField: (fieldId: string, value: string | number) => void;
  onSaveAsTemplate: (form: FormDoc) => void;
  onStartNextPdcaCycle?: (form: FormDoc) => void;
  onCascadeFmeaToControlPlan?: (targetFormId: string) => void;
  onLaunchStatStudio?: (toolId: string) => void;
  onOpenDiagram?: (diagId: string) => void;
  onPromoteToActionPlan?: (title: string) => void;
  actionSignal?: { id: number; type: string } | null;
}

function getToneForCell(
  colKey: string,
  val: unknown,
  rules: { field: string; op: string; value: unknown; tone: string }[] | undefined
): string {
  if (!rules || rules.length === 0) return "";
  for (const r of rules) {
    if (r.field !== colKey) continue;
    if (r.op === "==" && String(val) === String(r.value)) return r.tone;
    if (r.op === ">=" && Number(val) >= Number(r.value)) return r.tone;
    if (r.op === "<" && Number(val) < Number(r.value)) return r.tone;
    if (r.op === ">" && Number(val) > Number(r.value)) return r.tone;
  }
  return "";
}

export const FormRenderer: React.FC<FormRendererProps> = ({
  form,
  schema,
  readOnly,
  dataDefinitions,
  diagrams,
  otherForms,
  statOutputs,
  trizParameters,
  onChange,
  onUpdateDataField,
  onSaveAsTemplate,
  onStartNextPdcaCycle,
  onCascadeFmeaToControlPlan,
  onLaunchStatStudio,
  onOpenDiagram,
  onPromoteToActionPlan,
  actionSignal,
}) => {
  const effectiveSchema = form.customSchema || schema;
  const [designMode, setDesignMode] = useState(Boolean(form.designMode));
  const [freezeHeaders, setFreezeHeaders] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [disconnectedIds, setDisconnectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.type === "toggle_design") {
      setDesignMode((d) => !d);
    } else if (actionSignal.type === "freeze_headers") {
      setFreezeHeaders((f) => !f);
    }
  }, [actionSignal?.id, actionSignal?.type]);

  // Design Mode new field draft
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<"text" | "memo" | "numeric" | "date">("text");

  const resolvedValues = useMemo(() => {
    const out: Record<string, unknown> = { ...(form.values || {}) };
    for (const sec of effectiveSchema.sections) {
      for (const f of sec.fields) {
        if (f.connectedFieldId && !disconnectedIds.includes(f.id)) {
          const match = dataDefinitions.singleValues.find((dv) => dv.id === f.connectedFieldId);
          if (match) out[f.id] = match.value;
        }
      }
    }
    return out;
  }, [dataDefinitions.singleValues, disconnectedIds, effectiveSchema.sections, form.values]);

  const latestValuesRef = useRef(resolvedValues);
  latestValuesRef.current = resolvedValues;
  const evalSeqRef = useRef(0);
  const inFlightRef = useRef(0);

  const recalcWithBackend = async (nextValues: Record<string, unknown>) => {
    const seq = ++evalSeqRef.current;
    inFlightRef.current += 1;
    setEvaluating(true);
    try {
      const res = await evaluateWorkspaceForm(form.templateId, nextValues);
      if (seq !== evalSeqRef.current) return;
      onChange({
        ...form,
        values: res.values,
        derived: res.derived,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      if (seq !== evalSeqRef.current) return;
      onChange({
        ...form,
        values: nextValues,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      inFlightRef.current = Math.max(0, inFlightRef.current - 1);
      if (inFlightRef.current === 0) setEvaluating(false);
    }
  };

  const patchValues = (patch: Record<string, unknown>, triggerEval = false) => {
    if (readOnly) return;
    const next = { ...latestValuesRef.current, ...patch };
    latestValuesRef.current = next;
    // Propagate connected Data Definitions changes globally
    for (const sec of effectiveSchema.sections) {
      for (const f of sec.fields) {
        if (f.connectedFieldId && f.id in patch && !disconnectedIds.includes(f.id)) {
          const val = patch[f.id];
          if (typeof val === "string" || typeof val === "number") {
            onUpdateDataField(f.connectedFieldId, val);
          }
        }
      }
    }
    if (triggerEval) {
      void recalcWithBackend(next);
    } else {
      evalSeqRef.current += 1;
      onChange({ ...form, values: next, updatedAt: new Date().toISOString() });
    }
  };

  const addCustomDesignField = (secId: string) => {
    if (!newFieldLabel.trim() || readOnly) return;
    const nextSchema: FormTemplateSchema = {
      ...effectiveSchema,
      sections: effectiveSchema.sections.map((sec) =>
        sec.id === secId
          ? {
              ...sec,
              fields: [
                ...sec.fields,
                { id: uid("cf"), label: newFieldLabel.trim(), type: newFieldType },
              ],
            }
          : sec
      ),
    };
    setNewFieldLabel("");
    onChange({
      ...form,
      customSchema: nextSchema,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleLinkStatOutput = (outId: string) => {
    const out = statOutputs.find((o) => o.id === outId);
    if (!out || readOnly) return;
    const payload = out.payload as Record<string, unknown>;
    const pVal = typeof payload.p_value === "number" ? payload.p_value : undefined;
    const eq = typeof payload.equation === "string" ? payload.equation : undefined;
    const r2 = typeof payload.r_sq_adj === "number" ? payload.r_sq_adj : typeof payload.r_sq === "number" ? payload.r_sq : undefined;
    const cpk = typeof payload.cpk === "number" ? payload.cpk : typeof payload.ppk === "number" ? payload.ppk : undefined;
    patchValues({
      linked_output_id: out.id,
      ...(pVal !== undefined ? { p_value: pVal } : {}),
      ...(eq ? { equation: eq } : {}),
      ...(r2 !== undefined ? { r_sq_adj: r2 } : {}),
      ...(cpk !== undefined ? { cpk } : {}),
      practical_conclusion: `${out.title}: Linked automatically from Stat Studio (${out.worksheetName}).`,
    });
  };

  return (
    <div className="ws-form-page">
      {/* Header Bar */}
      <div className="ws-form-hdr">
        <div>
          <div className="ws-form-breadcrumb">
            <span>{effectiveSchema.category}</span>
            {effectiveSchema.extensionBadge && <span className="ws-ext-badge">{effectiveSchema.extensionBadge}</span>}
          </div>
          <input
            className="ws-form-title-input"
            disabled={readOnly}
            value={form.title}
            onChange={(e) => onChange({ ...form, title: e.target.value, updatedAt: new Date().toISOString() })}
          />
          <p className="ws-form-desc">{effectiveSchema.description}</p>
        </div>

        <div className="ws-form-actions">
          <button
            type="button"
            className="ws-tb-btn"
            disabled={readOnly || evaluating}
            onClick={() => void recalcWithBackend(latestValuesRef.current)}
            title="Evaluate Formulas & Summary Scores"
          >
            <Calculator size={14} /> <span>{evaluating ? "Calculating..." : "Recalculate"}</span>
          </button>
          <button
            type="button"
            className={`ws-tb-btn ${designMode ? "active" : ""}`}
            disabled={readOnly}
            onClick={() => setDesignMode((d) => !d)}
            title="Switch between Fill-Out Mode and Form Design Mode"
          >
            {designMode ? <Eye size={14} /> : <Settings2 size={14} />}
            <span>{designMode ? "Fill-Out Mode" : "Design Mode"}</span>
          </button>
          <button
            type="button"
            className="ws-tb-btn"
            onClick={() => onSaveAsTemplate(form)}
            title="Save Form Layout as Reusable Template"
          >
            <BookmarkPlus size={14} /> <span>Save As Template</span>
          </button>
        </div>
      </div>

      {/* Stat Studio Output Linker for Category 6 Forms */}
      {effectiveSchema.category === "Statistical Analysis Capture" && statOutputs.length > 0 && (
        <div className="ws-stat-linker">
          <Link2 size={14} />
          <span>Link Existing Stat Studio Result:</span>
          <select
            disabled={readOnly}
            value={String(resolvedValues.linked_output_id || "")}
            onChange={(e) => handleLinkStatOutput(e.target.value)}
          >
            <option value="">Select Output Card...</option>
            {statOutputs.map((o) => (
              <option key={o.id} value={o.id}>{`${o.title} (${o.worksheetName})`}</option>
            ))}
          </select>
        </div>
      )}

      {/* Specialized Interactive Visual Widgets (A3 / PDCA / SWOT / TOWS / Force Field / QFD / TRIZ / Charts) */}
      <SpecializedFormHeaderWidgets
        form={{ ...form, values: resolvedValues }}
        readOnly={readOnly}
        diagrams={diagrams}
        otherForms={otherForms}
        trizParameters={trizParameters}
        onPatchValues={(p) => patchValues(p, true)}
        onStartNextPdcaCycle={onStartNextPdcaCycle}
        onCascadeFmeaToControlPlan={onCascadeFmeaToControlPlan}
        onLaunchStatStudio={onLaunchStatStudio}
        onOpenDiagram={onOpenDiagram}
        onPromoteToActionPlan={onPromoteToActionPlan}
      />

      {/* Sections & Controls */}
      <div className="ws-form-sections">
        {effectiveSchema.sections.map((sec) => (
          <section key={sec.id} className="ws-form-card">
            <div className="ws-form-card-hdr">
              <h4>{sec.title}</h4>
              {designMode && (
                <div className="ws-design-add-row">
                  <input
                    placeholder="New custom field label..."
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                  />
                  <select value={newFieldType} onChange={(e) => setNewFieldType(e.target.value as "text" | "memo" | "numeric" | "date")}>
                    <option value="text">Text</option>
                    <option value="numeric">Numeric</option>
                    <option value="date">Date</option>
                    <option value="memo">Memo</option>
                  </select>
                  <button type="button" onClick={() => addCustomDesignField(sec.id)}>+ Add Field</button>
                </div>
              )}
            </div>

            <div className="ws-fields-grid">
              {sec.fields.map((fld) => {
                const val = resolvedValues[fld.id];
                const isConnected = Boolean(fld.connectedFieldId && !disconnectedIds.includes(fld.id));

                if (fld.type === "repeating_table") {
                  const rows = Array.isArray(val) ? (val as Record<string, unknown>[]) : [];
                  const cols = fld.columns || [];
                  return (
                    <div key={fld.id} className="ws-field-full">
                      <div className="ws-tbl-hdr">
                        <span>{fld.label}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className={`ws-mini-btn ${freezeHeaders ? "active" : ""}`}
                            onClick={() => setFreezeHeaders((f) => !f)}
                            title="Freeze table header row while scrolling"
                          >
                            {freezeHeaders ? "Headers Frozen" : "Freeze Headers"}
                          </button>
                          {!readOnly && (
                            <button
                              type="button"
                              className="ws-mini-btn"
                              onClick={() => {
                                const blank: Record<string, unknown> = {};
                                cols.forEach((c) => {
                                  if (c.type === "numeric") {
                                    blank[c.key] = ["sev", "occ", "det", "s", "o", "d"].includes(c.key.toLowerCase()) ? 1 : 0;
                                  } else {
                                    blank[c.key] = c.options?.[0] ?? "";
                                  }
                                });
                                patchValues({ [fld.id]: [...rows, blank] }, true);
                              }}
                            >
                              <Plus size={12} /> Add Row
                            </button>
                          )}
                        </div>
                      </div>
                      <div className={`ws-table-scroll ${freezeHeaders ? "frozen" : ""}`}>
                        <table className="ws-edit-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              {cols.map((c) => <th key={c.key}>{c.label}</th>)}
                              {!readOnly && <th></th>}
                            </tr>
                          </thead>
                          <tbody>
                            {rows.length === 0 ? (
                              <tr>
                                <td colSpan={cols.length + 2} className="ws-empty-row">
                                  No rows yet — click &ldquo;+ Add Row&rdquo; to populate.
                                </td>
                              </tr>
                            ) : (
                              rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  <td className="ws-row-num">{rIdx + 1}</td>
                                  {cols.map((c) => {
                                    const cellVal = row[c.key];
                                    const tone = getToneForCell(c.key, cellVal, effectiveSchema.conditionalRules);
                                    return (
                                      <td key={c.key} className={tone ? `ws-tone-${tone}` : undefined}>
                                        {c.type === "formula" ? (
                                          <span className="ws-formula-pill">{String(cellVal ?? "-")}</span>
                                        ) : c.type === "dropdown" && c.options ? (
                                          <select
                                            disabled={readOnly}
                                            value={String(cellVal ?? "")}
                                            onChange={(e) => {
                                              const nextRows = rows.map((r, i) => (i === rIdx ? { ...r, [c.key]: e.target.value } : r));
                                              patchValues({ [fld.id]: nextRows }, true);
                                            }}
                                          >
                                            {c.options.map((op) => <option key={op} value={op}>{op}</option>)}
                                          </select>
                                        ) : (
                                          <input
                                            type={c.type === "numeric" ? "number" : c.type === "date" ? "date" : "text"}
                                            disabled={readOnly}
                                            value={String(cellVal ?? "")}
                                            onChange={(e) => {
                                              const parsed = c.type === "numeric" && e.target.value !== "" ? Number(e.target.value) : e.target.value;
                                              const nextRows = rows.map((r, i) => (i === rIdx ? { ...r, [c.key]: parsed } : r));
                                              patchValues({ [fld.id]: nextRows }, false);
                                            }}
                                            onBlur={() => void recalcWithBackend(latestValuesRef.current)}
                                          />
                                        )}
                                      </td>
                                    );
                                  })}
                                  {!readOnly && (
                                    <td className="ws-row-actions">
                                      <button
                                        type="button"
                                        className="ws-row-mini-btn"
                                        title="Move Row Up"
                                        disabled={rIdx === 0}
                                        onClick={() => {
                                          if (rIdx === 0) return;
                                          const nextRows = [...rows];
                                          [nextRows[rIdx - 1], nextRows[rIdx]] = [nextRows[rIdx], nextRows[rIdx - 1]];
                                          patchValues({ [fld.id]: nextRows }, true);
                                        }}
                                      >
                                        <ArrowUp size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        className="ws-row-mini-btn"
                                        title="Move Row Down"
                                        disabled={rIdx === rows.length - 1}
                                        onClick={() => {
                                          if (rIdx === rows.length - 1) return;
                                          const nextRows = [...rows];
                                          [nextRows[rIdx + 1], nextRows[rIdx]] = [nextRows[rIdx], nextRows[rIdx + 1]];
                                          patchValues({ [fld.id]: nextRows }, true);
                                        }}
                                      >
                                        <ArrowDown size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        className="ws-row-mini-btn"
                                        title="Duplicate Row"
                                        onClick={() => {
                                          const copyRow = { ...row };
                                          const nextRows = [...rows.slice(0, rIdx + 1), copyRow, ...rows.slice(rIdx + 1)];
                                          patchValues({ [fld.id]: nextRows }, true);
                                        }}
                                      >
                                        <Copy size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        className="ws-del-row-btn"
                                        title="Delete Row"
                                        onClick={() => {
                                          const nextRows = rows.filter((_, i) => i !== rIdx);
                                          patchValues({ [fld.id]: nextRows }, true);
                                        }}
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                }

                const fieldClass = fld.type === "memo" || fld.type === "richtext" ? "ws-field-full" : "ws-field-half";
                const scalarTone = getToneForCell(fld.id, val, effectiveSchema.conditionalRules);

                return (
                  <div key={fld.id} className={fieldClass}>
                    <div className="ws-fld-lbl-row">
                      {designMode ? (
                        <div style={{ display: "flex", gap: 6, flex: 1, alignItems: "center" }}>
                          <input
                            style={{ fontSize: 11.5, padding: "2px 6px", fontWeight: 600 }}
                            value={fld.label}
                            onChange={(e) => {
                              const nextSchema: FormTemplateSchema = {
                                ...effectiveSchema,
                                sections: effectiveSchema.sections.map((s) =>
                                  s.id === sec.id
                                    ? { ...s, fields: s.fields.map((x) => (x.id === fld.id ? { ...x, label: e.target.value } : x)) }
                                    : s
                                ),
                              };
                              onChange({ ...form, customSchema: nextSchema, updatedAt: new Date().toISOString() });
                            }}
                          />
                          <button
                            type="button"
                            className="ws-del-row-btn"
                            title="Delete Field in Design Mode"
                            onClick={() => {
                              const nextSchema: FormTemplateSchema = {
                                ...effectiveSchema,
                                sections: effectiveSchema.sections.map((s) =>
                                  s.id === sec.id
                                    ? { ...s, fields: s.fields.filter((x) => x.id !== fld.id) }
                                    : s
                                ),
                              };
                              onChange({ ...form, customSchema: nextSchema, updatedAt: new Date().toISOString() });
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ) : (
                        <label>{fld.label}</label>
                      )}
                      {fld.connectedFieldId && (
                        <button
                          type="button"
                          className={`ws-link-badge ${isConnected ? "linked" : ""}`}
                          title={isConnected ? "Connected to Project Data Definitions (click to disconnect locally)" : "Disconnected locally"}
                          onClick={() =>
                            setDisconnectedIds((cur) =>
                              cur.includes(fld.id) ? cur.filter((x) => x !== fld.id) : [...cur, fld.id]
                            )
                          }
                        >
                          {isConnected ? <><Link2 size={11} /> Synced</> : <><Unlink size={11} /> Local</>}
                        </button>
                      )}
                    </div>
                    {fld.type === "formula" ? (
                      <div className={`ws-formula-box ${scalarTone ? `ws-tone-${scalarTone}` : ""}`}>
                        <span>{String(val ?? "Click Recalculate")}</span>
                        <code>{fld.formula}</code>
                      </div>
                    ) : fld.type === "memo" || fld.type === "richtext" ? (
                      <textarea
                        rows={3}
                        disabled={readOnly || fld.readOnly}
                        value={String(val ?? "")}
                        onChange={(e) => patchValues({ [fld.id]: e.target.value })}
                      />
                    ) : fld.type === "dropdown" && fld.options ? (
                      <select
                        disabled={readOnly || fld.readOnly}
                        value={String(val ?? "")}
                        onChange={(e) => patchValues({ [fld.id]: e.target.value }, true)}
                      >
                        <option value="">Select...</option>
                        {fld.options.map((op) => <option key={op} value={op}>{op}</option>)}
                      </select>
                    ) : (
                      <input
                        type={fld.type === "numeric" ? "number" : fld.type === "date" ? "date" : "text"}
                        disabled={readOnly || fld.readOnly}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          patchValues({
                            [fld.id]: fld.type === "numeric" && e.target.value !== "" ? Number(e.target.value) : e.target.value,
                          })
                        }
                        onBlur={() => {
                          if (fld.type === "numeric") void recalcWithBackend(resolvedValues);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
