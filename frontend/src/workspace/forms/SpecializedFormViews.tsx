import React, { useState } from "react";
import { ArrowUpRight, Copy, Lightbulb, Link2, RefreshCw } from "lucide-react";
import { DiagramDoc, FormDoc } from "../types";
import { lookupTrizContradiction } from "../workspaceApi";

interface SpecializedProps {
  form: FormDoc;
  readOnly: boolean;
  diagrams: DiagramDoc[];
  otherForms: FormDoc[];
  trizParameters: { id: number; name: string }[];
  onPatchValues: (patch: Record<string, unknown>) => void;
  onStartNextPdcaCycle?: (form: FormDoc) => void;
  onCascadeFmeaToControlPlan?: (targetFormId: string) => void;
  onLaunchStatStudio?: (toolId: string) => void;
  onOpenDiagram?: (diagId: string) => void;
  onPromoteToActionPlan?: (title: string) => void;
}

export const SpecializedFormHeaderWidgets: React.FC<SpecializedProps> = ({
  form,
  readOnly,
  diagrams,
  otherForms,
  trizParameters,
  onPatchValues,
  onStartNextPdcaCycle,
  onCascadeFmeaToControlPlan,
  onLaunchStatStudio,
  onOpenDiagram,
  onPromoteToActionPlan,
}) => {
  const v = form.values || {};
  const derived = form.derived || {};
  const tid = form.templateId;

  // --- 1. A3 One-Page Storyboard w/ Nested Subforms & Diagram Slots ---
  if (tid === "a3_form") {
    const curDiag = diagrams.find((d) => d.id === v.current_diagram_id) || diagrams[0];
    const rcaDiag = diagrams.find((d) => d.id === v.rca_diagram_id) || diagrams.find((d) => d.diagramKind.startsWith("fishbone_")) || diagrams[0];
    return (
      <div className="ws-a3-board">
        <div className="ws-a3-banner">
          <div>
            <strong>A3 STORYBOARD:</strong> {String(v.title || form.title)}
          </div>
          <div className="ws-a3-meta">
            <span>Owner: {String(v.owner || "-")}</span>
            <span>Sponsor: {String(v.mentor || "-")}</span>
            <span>Date: {String(v.date || "-")}</span>
          </div>
        </div>
        <div className="ws-a3-grid">
          <div className="ws-a3-col">
            <div className="ws-a3-card">
              <h5>1. Background &amp; Problem Statement</h5>
              <textarea disabled={readOnly} value={String(v.background || "")} onChange={(e) => onPatchValues({ background: e.target.value })} placeholder="Why are we talking about this?" />
            </div>
            <div className="ws-a3-card">
              <div className="ws-a3-card-hdr">
                <h5>2. Current State Subform</h5>
                <select disabled={readOnly} value={String(v.current_diagram_id || "")} onChange={(e) => onPatchValues({ current_diagram_id: e.target.value })}>
                  <option value="">Link Process/VSM Diagram...</option>
                  {diagrams.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </div>
              <textarea disabled={readOnly} value={String(v.current_state || "")} onChange={(e) => onPatchValues({ current_state: e.target.value })} placeholder="Document baseline metric, process gaps, and deficiencies..." />
              {curDiag && (
                <div className="ws-a3-embed-pill">
                  <span>Embedded Visual: <strong>{curDiag.title}</strong> ({curDiag.shapes.length} shapes)</span>
                  {onOpenDiagram && <button type="button" onClick={() => onOpenDiagram(curDiag.id)}><ArrowUpRight size={12} /> Open</button>}
                </div>
              )}
            </div>
            <div className="ws-a3-card">
              <h5>3. Target Condition / SMART Goal</h5>
              <textarea disabled={readOnly} value={String(v.target_condition || "")} onChange={(e) => onPatchValues({ target_condition: e.target.value })} placeholder="Quantified baseline -> target & due date..." />
            </div>
            <div className="ws-a3-card">
              <div className="ws-a3-card-hdr">
                <h5>4. Root Cause Analysis Subform</h5>
                <select disabled={readOnly} value={String(v.rca_diagram_id || "")} onChange={(e) => onPatchValues({ rca_diagram_id: e.target.value })}>
                  <option value="">Link Fishbone / Why Tree...</option>
                  {diagrams.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </div>
              <textarea disabled={readOnly} value={String(v.root_cause || "")} onChange={(e) => onPatchValues({ root_cause: e.target.value })} placeholder="Summarize verified root causes & 5-Whys..." />
              {rcaDiag && (
                <div className="ws-a3-embed-pill">
                  <span>Linked RCA: <strong>{rcaDiag.title}</strong> ({rcaDiag.shapes.length} nodes)</span>
                  {onOpenDiagram && <button type="button" onClick={() => onOpenDiagram(rcaDiag.id)}><ArrowUpRight size={12} /> Open</button>}
                </div>
              )}
            </div>
          </div>

          <div className="ws-a3-col">
            <div className="ws-a3-card">
              <h5>5. Proposed Countermeasures</h5>
              <textarea disabled={readOnly} value={String(v.countermeasures || "")} onChange={(e) => onPatchValues({ countermeasures: e.target.value })} placeholder="Link countermeasures directly to root causes..." />
            </div>
            <div className="ws-a3-card">
              <h5>6. Implementation Plan Summary</h5>
              <div className="ws-mini-summary-table">
                {Array.isArray(v.action_plan) && v.action_plan.length > 0 ? (
                  <table>
                    <thead><tr><th>Action</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead>
                    <tbody>
                      {(v.action_plan as Record<string, unknown>[]).map((r, i) => (
                        <tr key={i}><td>{String(r.what || "-")}</td><td>{String(r.who || "-")}</td><td>{String(r.when || "-")}</td><td>{String(r.status || "-")}</td></tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="ws-muted-note">Add tasks in Section "Action Plan" below to populate this A3 block.</p>
                )}
              </div>
            </div>
            <div className="ws-a3-card">
              <h5>7. Effect Confirmation (Before vs. After)</h5>
              <textarea disabled={readOnly} value={String(v.effect_confirmation || "")} onChange={(e) => onPatchValues({ effect_confirmation: e.target.value })} placeholder="Compare baseline vs pilot metrics and statistical significance..." />
            </div>
            <div className="ws-a3-card">
              <h5>8. Follow-Up, Control Plan &amp; Yokoten</h5>
              <textarea disabled={readOnly} value={String(v.follow_up || "")} onChange={(e) => onPatchValues({ follow_up: e.target.value })} placeholder="Standard work updates, audits & cross-line replication..." />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- 2. PDCA Cycle Tracking Board + Next Cycle Cloner ---
  if (tid === "pdca_tracking") {
    const base = Number(v.baseline_val ?? 0);
    const targ = Number(v.target_val ?? 0);
    const act = Number(v.actual_val ?? 0);
    const maxV = Math.max(1, Math.abs(base), Math.abs(targ), Math.abs(act));
    return (
      <div className="ws-pdca-wrap">
        <div className="ws-pdca-bar">
          <div>
            <strong>PDCA Cycle #{String(v.cycle_no ?? 1)}</strong> · Metric: <em>{String(v.target_metric || "-")}</em>
          </div>
          {!readOnly && onStartNextPdcaCycle && (
            <button type="button" className="ws-btn-accent" onClick={() => onStartNextPdcaCycle(form)}>
              <Copy size={13} /> Start Next PDCA Cycle (#{Number(v.cycle_no ?? 1) + 1})
            </button>
          )}
        </div>
        <div className="ws-pdca-kpi-bars">
          {[
            { label: "Baseline", val: base, col: "#64748B" },
            { label: "Target", val: targ, col: "#4F46E5" },
            { label: "Actual", val: act, col: "#059669" },
          ].map((b) => (
            <div key={b.label} className="ws-kpi-bar-row">
              <span>{b.label}</span>
              <div className="ws-kpi-track"><div style={{ width: `${Math.min(100, (Math.abs(b.val) / maxV) * 100)}%`, background: b.col }} /></div>
              <strong>{b.val}</strong>
            </div>
          ))}
        </div>
        <div className="ws-pdca-grid">
          <div className="ws-pdca-q plan"><strong>P — PLAN</strong><p>{String(v.plan || "Define problem, root cause & target below...")}</p></div>
          <div className="ws-pdca-q do"><strong>D — DO</strong><p>{String(v.do_notes || "Document pilot countermeasures...")}</p></div>
          <div className="ws-pdca-q check"><strong>C — CHECK</strong><p>{String(v.check_notes || "Verify Check metrics vs Plan...")}</p></div>
          <div className="ws-pdca-q act"><strong>A — ACT</strong><p>{String(v.act_decision || "")} — {String(v.act_notes || "")}</p></div>
        </div>
      </div>
    );
  }

  // --- 3. SWOT & SWOT with Strategy (3x3 TOWS) ---
  if (tid === "swot_analysis") {
    const quad = [
      { key: "strengths", title: "Strengths (Internal +)", cls: "s" },
      { key: "weaknesses", title: "Weaknesses (Internal -)", cls: "w" },
      { key: "opportunities", title: "Opportunities (External +)", cls: "o" },
      { key: "threats", title: "Threats (External -)", cls: "t" },
    ];
    return (
      <div className="ws-swot-grid">
        {quad.map((q) => {
          const rows = Array.isArray(v[q.key]) ? (v[q.key] as Record<string, unknown>[]) : [];
          return (
            <div key={q.key} className={`ws-swot-cell ${q.cls}`}>
              <h5>{q.title}</h5>
              <ul>
                {rows.length === 0 ? <li className="ws-muted-note">Add items in table below</li> : rows.map((r, i) => <li key={i}><span>{String(r.item || "")}</span> <em>{String(r.impact || "")}</em></li>)}
              </ul>
            </div>
          );
        })}
      </div>
    );
  }

  if (tid === "swot_strategy") {
    return (
      <div className="ws-tows-grid">
        <div className="ws-tows-corner">3×3 TOWS Matrix</div>
        <div className="ws-tows-hdr"><strong>Strengths (S)</strong><p>{String(v.strengths || "-")}</p></div>
        <div className="ws-tows-hdr"><strong>Weaknesses (W)</strong><p>{String(v.weaknesses || "-")}</p></div>
        <div className="ws-tows-hdr"><strong>Opportunities (O)</strong><p>{String(v.opportunities || "-")}</p></div>
        <div className="ws-tows-strat so">
          <div className="ws-tows-title"><strong>SO Growth (Maxi-Maxi)</strong>{onPromoteToActionPlan && !readOnly && <button type="button" onClick={() => onPromoteToActionPlan(`SO: ${String(v.so_strategy || "Growth Strategy").slice(0, 60)}`)}>+ Task</button>}</div>
          <p>{String(v.so_strategy || "Edit SO Strategy below...")}</p>
        </div>
        <div className="ws-tows-strat wo">
          <div className="ws-tows-title"><strong>WO Turnaround (Mini-Maxi)</strong>{onPromoteToActionPlan && !readOnly && <button type="button" onClick={() => onPromoteToActionPlan(`WO: ${String(v.wo_strategy || "Turnaround").slice(0, 60)}`)}>+ Task</button>}</div>
          <p>{String(v.wo_strategy || "Edit WO Strategy below...")}</p>
        </div>
        <div className="ws-tows-hdr"><strong>Threats (T)</strong><p>{String(v.threats || "-")}</p></div>
        <div className="ws-tows-strat st">
          <div className="ws-tows-title"><strong>ST Defensive (Maxi-Mini)</strong>{onPromoteToActionPlan && !readOnly && <button type="button" onClick={() => onPromoteToActionPlan(`ST: ${String(v.st_strategy || "Defensive").slice(0, 60)}`)}>+ Task</button>}</div>
          <p>{String(v.st_strategy || "Edit ST Strategy below...")}</p>
        </div>
        <div className="ws-tows-strat wt">
          <div className="ws-tows-title"><strong>WT Contingency (Mini-Mini)</strong>{onPromoteToActionPlan && !readOnly && <button type="button" onClick={() => onPromoteToActionPlan(`WT: ${String(v.wt_strategy || "Contingency").slice(0, 60)}`)}>+ Task</button>}</div>
          <p>{String(v.wt_strategy || "Edit WT Strategy below...")}</p>
        </div>
      </div>
    );
  }

  // --- 4. Force Field Analysis SVG Balance Visual ---
  if (tid === "force_field") {
    const driving = Array.isArray(v.driving) ? (v.driving as Record<string, unknown>[]) : [];
    const restraining = Array.isArray(v.restraining) ? (v.restraining as Record<string, unknown>[]) : [];
    const dTot = driving.reduce((a, r) => a + Number(r.score || 0), 0);
    const rTot = restraining.reduce((a, r) => a + Number(r.score || 0), 0);
    const net = dTot - rTot;
    const rows = Math.max(driving.length, restraining.length, 1);
    return (
      <div className="ws-ff-wrap">
        <div className="ws-ff-summary">
          <span className="good">Driving (+): <strong>{dTot}</strong></span>
          <span className="bad">Restraining (−): <strong>{rTot}</strong></span>
          <span className={net >= 0 ? "good" : "bad"}>Net Force Balance: <strong>{net >= 0 ? `+${net}` : net}</strong></span>
        </div>
        <svg viewBox={`0 0 760 ${rows * 34 + 30}`} className="ws-inline-svg">
          <line x1={380} y1={10} x2={380} y2={rows * 34 + 20} stroke="var(--mt-text)" strokeWidth={2.2} />
          {Array.from({ length: rows }).map((_, idx) => {
            const dRow = driving[idx];
            const rRow = restraining[idx];
            const y = 24 + idx * 34;
            const dW = Math.min(5, Math.max(0, Number(dRow?.score || 0))) * 46;
            const rW = Math.min(5, Math.max(0, Number(rRow?.score || 0))) * 46;
            return (
              <g key={idx}>
                {dRow && (
                  <>
                    <rect x={376 - dW} y={y - 10} width={dW} height={18} rx={3} fill="#10B981" />
                    <text x={370 - dW} y={y + 3} textAnchor="end" fontSize={10.5} fill="var(--mt-text)">{`${String(dRow.force || "")} (${dRow.score ?? 0})`}</text>
                  </>
                )}
                {rRow && (
                  <>
                    <rect x={384} y={y - 10} width={rW} height={18} rx={3} fill="#EF4444" />
                    <text x={390 + rW} y={y + 3} textAnchor="start" fontSize={10.5} fill="var(--mt-text)">{`(${rRow.score ?? 0}) ${String(rRow.force || "")}`}</text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // --- 5. Control Plan Cascade from FMEA & Stat Studio Launch ---
  if (tid === "control_plan") {
    const hasFmea = otherForms.some((f) => f.templateId.includes("fmea"));
    return (
      <div className="ws-special-actions">
        {!readOnly && hasFmea && onCascadeFmeaToControlPlan && (
          <button type="button" className="ws-btn-accent" onClick={() => onCascadeFmeaToControlPlan(form.id)}>
            <RefreshCw size={13} /> Import High AP / High RPN Items from FMEA
          </button>
        )}
        {onLaunchStatStudio && (
          <>
            <button type="button" className="ws-btn-soft" onClick={() => onLaunchStatStudio("capability-normal")}>
              <ArrowUpRight size={13} /> Run Capability Study in Stat Studio
            </button>
            <button type="button" className="ws-btn-soft" onClick={() => onLaunchStatStudio("spc-xbar-r")}>
              <ArrowUpRight size={13} /> Run Xbar-R Chart in Stat Studio
            </button>
          </>
        )}
      </div>
    );
  }

  // --- 6. QFD House of Quality SVG Visualization ---
  if (tid.startsWith("qfd_phase")) {
    const key = tid === "qfd_phase1" ? "whats" : "rows";
    const rows = Array.isArray(v[key]) ? (v[key] as Record<string, unknown>[]) : [];
    const weightsObj = (derived.qfd_weights as { technical_weights?: number[]; relative_weights_pct?: number[] } | undefined);
    const weights = weightsObj?.technical_weights || [1, 2, 3, 4].map((h) =>
      rows.reduce((acc, r) => acc + Number(r[tid === "qfd_phase1" ? "importance" : "imp"] || 0) * Number(r[`h${h}`] || 0), 0)
    );
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    return (
      <div className="ws-qfd-visual">
        <svg viewBox="0 0 680 175" className="ws-inline-svg">
          {/* Correlation Roof */}
          <polygon points="220,65 340,12 460,65" fill="rgba(79,70,229,0.08)" stroke="#4F46E5" strokeWidth={1.3} />
          <line x1={280} y1={39} x2={340} y2={65} stroke="#4F46E5" strokeOpacity={0.45} />
          <line x1={400} y1={39} x2={340} y2={65} stroke="#4F46E5" strokeOpacity={0.45} />
          <text x={340} y={44} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#4F46E5">QFD Roof (++ / −−)</text>
          {/* Technical Weight Bars */}
          {weights.map((w, idx) => {
            const pct = (100 * w) / totalW;
            return (
              <g key={idx} transform={`translate(${220 + idx * 62}, 75)`}>
                <rect x={0} y={0} width={54} height={24} fill="var(--mt-surface-alt)" stroke="var(--mt-border-strong)" />
                <text x={27} y={15} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="var(--mt-text)">{`HOW ${idx + 1}`}</text>
                <rect x={6} y={32} width={42} height={Math.max(4, (pct / 100) * 52)} fill="#4F46E5" rx={3} />
                <text x={27} y={100} textAnchor="middle" fontSize={10} fill="var(--mt-text)" fontFamily="var(--mt-mono)">{`${w.toFixed(0)} (${pct.toFixed(0)}%)`}</text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // --- 7. TRIZ Interactive 39x39 Matrix Lookup ---
  if (tid === "triz_matrix") {
    return <TrizLookupWidget form={form} parameters={trizParameters} onPatchValues={onPatchValues} />;
  }

  // --- 8. Charts / Kano / C&E / 5S / Matrix Visuals ---
  if (
    [
      "pareto_worksheet",
      "ce_matrix",
      "bar_chart_worksheet",
      "cycle_time_bar_chart",
      "gantt_chart",
      "tasks_gantt_chart",
      "scatterplot_worksheet",
      "histogram_worksheet",
      "time_series_worksheet",
      "risk_matrix_5x5",
      "impact_effort_matrix",
      "five_s_audit",
      "kano_model",
    ].includes(tid)
  ) {
    return <EmbeddedChartPanel form={form} />;
  }

  // --- 9. 8D Internal vs Customer Report Banner ---
  if (tid === "eight_d_internal_report" || tid === "eight_d_customer_report") {
    return (
      <div className="ws-8d-banner">
        <strong>{tid === "eight_d_customer_report" ? "CUSTOMER-FACING 8D REPORT (Redacted)" : "INTERNAL ENGINEERING 8D REPORT (Full Record)"}</strong>
        <span>Auto-structured across D0 Prepare &rarr; D8 Closure. Use Executive Report Studio to export formal PDF/DOCX.</span>
      </div>
    );
  }

  // --- 10. Stat Studio Bridge Banner for Statistical Analysis Capture Forms ---
  if (form.values?.stat_tool_id && onLaunchStatStudio) {
    return (
      <div className="ws-special-actions">
        <button type="button" className="ws-btn-accent" onClick={() => onLaunchStatStudio(String(form.values.stat_tool_id))}>
          <Link2 size={13} /> Open {form.title} in Stat Studio
        </button>
      </div>
    );
  }

  return null;
};

const TrizLookupWidget: React.FC<{
  form: FormDoc;
  parameters: { id: number; name: string }[];
  onPatchValues: (patch: Record<string, unknown>) => void;
}> = ({ form, parameters, onPatchValues }) => {
  const imp = Number(form.values?.improving_id ?? 9);
  const wor = Number(form.values?.worsening_id ?? 1);
  const [result, setResult] = useState<{ principles: { id: number; name: string; description: string }[]; note?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLookup = async () => {
    setLoading(true);
    try {
      const res = await lookupTrizContradiction(imp, wor);
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ws-triz-box">
      <div className="ws-triz-controls">
        <label>
          <span>Improving Parameter:</span>
          <select value={imp} onChange={(e) => onPatchValues({ improving_id: Number(e.target.value) })}>
            {parameters.map((p) => <option key={p.id} value={p.id}>{`${p.id}. ${p.name}`}</option>)}
          </select>
        </label>
        <label>
          <span>Worsening Parameter:</span>
          <select value={wor} onChange={(e) => onPatchValues({ worsening_id: Number(e.target.value) })}>
            {parameters.map((p) => <option key={p.id} value={p.id}>{`${p.id}. ${p.name}`}</option>)}
          </select>
        </label>
        <button type="button" className="ws-btn-accent" onClick={handleLookup} disabled={loading}>
          <Lightbulb size={13} /> {loading ? "Looking up..." : "Find Inventive Principles"}
        </button>
      </div>
      {result && (
        <div className="ws-triz-results">
          {result.note && <div className="ws-muted-note">{result.note}</div>}
          {result.principles.map((pr) => (
            <div key={pr.id} className="ws-triz-card">
              <strong>#{pr.id} — {pr.name}</strong>
              <p>{pr.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const EmbeddedChartPanel: React.FC<{ form: FormDoc }> = ({ form }) => {
  const tid = form.templateId;
  const rows = Array.isArray(form.values?.rows) ? (form.values.rows as Record<string, unknown>[]) : [];

  if (tid === "pareto_worksheet" || tid === "ce_matrix") {
    const items = rows
      .map((r) => ({
        label: String(r.category || r.x_var || r.process_step || "-"),
        val: Number(tid === "ce_matrix" ? r.total_score ?? 0 : r.count ?? 0),
      }))
      .sort((a, b) => b.val - a.val);
    if (items.length === 0) return null;
    const maxV = Math.max(1, ...items.map((i) => i.val));
    const total = items.reduce((a, b) => a + b.val, 0) || 1;
    let cum = 0;
    const pts = items.map((it, idx) => {
      cum += it.val;
      const x = 60 + idx * 96 + 32;
      const y = 160 - (cum / total) * 130;
      return `${x},${y}`;
    });
    return (
      <div className="ws-chart-card">
        <svg viewBox="0 0 640 195" className="ws-inline-svg">
          {items.slice(0, 6).map((it, idx) => {
            const bh = (it.val / maxV) * 130;
            const x = 60 + idx * 96;
            const netPct = ((it.val / total) * 100).toFixed(1);
            return (
              <g key={idx}>
                <rect x={x} y={160 - bh} width={64} height={bh} rx={4} fill="#4F46E5" />
                <text x={x + 32} y={154 - bh} textAnchor="middle" fontSize={10} fill="var(--mt-text)">
                  {tid === "ce_matrix" ? `${it.val} (${netPct}%)` : it.val}
                </text>
                <text x={x + 32} y={176} textAnchor="middle" fontSize={10} fill="var(--mt-muted)">{it.label.slice(0, 12)}</text>
              </g>
            );
          })}
          <polyline fill="none" stroke="#EA580C" strokeWidth={2} points={pts.slice(0, 6).join(" ")} />
        </svg>
      </div>
    );
  }

  if (tid === "bar_chart_worksheet" || tid === "cycle_time_bar_chart") {
    if (rows.length === 0) return null;
    const takt = tid === "cycle_time_bar_chart" ? Number(form.values?.takt_sec ?? 0) : 0;
    const maxV = Math.max(1, takt, ...rows.flatMap((r) => [Number(r.baseline || 0), Number(r.improved || 0)]));
    const taktY = takt > 0 ? 150 - (takt / maxV) * 125 : null;
    return (
      <svg viewBox="0 0 640 185" className="ws-inline-svg">
        {rows.slice(0, 6).map((r, idx) => {
          const x = 55 + idx * 95;
          const h1 = (Number(r.baseline || 0) / maxV) * 125;
          const h2 = (Number(r.improved || 0) / maxV) * 125;
          return (
            <g key={idx}>
              <rect x={x} y={150 - h1} width={28} height={h1} rx={3} fill={takt > 0 && Number(r.baseline || 0) > takt ? "#EF4444" : "#94A3B8"} />
              <rect x={x + 32} y={150 - h2} width={28} height={h2} rx={3} fill="#10B981" />
              <text x={x + 30} y={170} textAnchor="middle" fontSize={10} fill="var(--mt-text)">{String(r.category || "").slice(0, 12)}</text>
            </g>
          );
        })}
        {taktY !== null && (
          <>
            <line x1={35} y1={taktY} x2={615} y2={taktY} stroke="#DC2626" strokeWidth={1.6} strokeDasharray="5 3" />
            <text x={615} y={taktY - 5} textAnchor="end" fontSize={10} fontWeight={700} fill="#DC2626">{`Takt: ${takt}s`}</text>
          </>
        )}
      </svg>
    );
  }

  if (tid === "scatterplot_worksheet") {
    const pts = rows.map((r) => ({ x: Number(r.x), y: Number(r.y) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length === 0) return null;
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(minX + 1e-6, ...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(minY + 1e-6, ...pts.map((p) => p.y));
    const mapX = (vx: number) => 55 + ((vx - minX) / (maxX - minX)) * 540;
    const mapY = (vy: number) => 155 - ((vy - minY) / (maxY - minY)) * 125;
    let regLine: { x1: number; y1: number; x2: number; y2: number } | null = null;
    if (pts.length >= 2) {
      const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const num = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
      const den = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
      if (den > 0) {
        const slope = num / den;
        const intercept = my - slope * mx;
        regLine = { x1: mapX(minX), y1: mapY(slope * minX + intercept), x2: mapX(maxX), y2: mapY(slope * maxX + intercept) };
      }
    }
    return (
      <svg viewBox="0 0 640 185" className="ws-inline-svg">
        <line x1={55} y1={155} x2={595} y2={155} stroke="var(--mt-border-strong)" />
        <line x1={55} y1={25} x2={55} y2={155} stroke="var(--mt-border-strong)" />
        {regLine && <line {...regLine} stroke="#EA580C" strokeWidth={1.8} strokeDasharray="4 3" />}
        {pts.map((p, i) => <circle key={i} cx={mapX(p.x)} cy={mapY(p.y)} r={4.5} fill="#4F46E5" />)}
      </svg>
    );
  }

  if (tid === "time_series_worksheet") {
    if (rows.length === 0) return null;
    const vals = rows.map((r) => Number(r.value || 0));
    const targs = rows.map((r) => Number(r.target || 0)).filter((n) => n > 0);
    const maxV = Math.max(1, ...vals, ...targs);
    const minV = Math.min(0, ...vals);
    const span = Math.max(1e-6, maxV - minV);
    const pts = rows.map((r, idx) => `${60 + idx * (520 / Math.max(1, rows.length - 1))},${155 - ((Number(r.value || 0) - minV) / span) * 125}`);
    return (
      <svg viewBox="0 0 640 185" className="ws-inline-svg">
        <polyline fill="none" stroke="#4F46E5" strokeWidth={2.2} points={pts.join(" ")} />
        {rows.map((r, idx) => {
          const cx = 60 + idx * (520 / Math.max(1, rows.length - 1));
          const cy = 155 - ((Number(r.value || 0) - minV) / span) * 125;
          return <circle key={idx} cx={cx} cy={cy} r={4} fill="#4F46E5" />;
        })}
      </svg>
    );
  }

  if (tid === "histogram_worksheet") {
    const vals = rows.map((r) => Number(r.val)).filter((n) => Number.isFinite(n));
    if (vals.length < 2) return null;
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const nBins = 8;
    const step = Math.max(1e-6, (maxV - minV) / nBins);
    const counts = new Array(nBins).fill(0);
    vals.forEach((v) => {
      const idx = Math.min(nBins - 1, Math.floor((v - minV) / step));
      counts[idx] += 1;
    });
    const maxC = Math.max(1, ...counts);
    return (
      <svg viewBox="0 0 640 175" className="ws-inline-svg">
        {counts.map((c, i) => {
          const bh = (c / maxC) * 125;
          return <rect key={i} x={60 + i * 65} y={145 - bh} width={60} height={bh} rx={3} fill="#4F46E5" />;
        })}
      </svg>
    );
  }

  if (tid === "five_s_audit") {
    const pillars = [
      { lbl: "Sort", val: Number(form.values?.sort_score ?? 0) },
      { lbl: "Set", val: Number(form.values?.set_score ?? 0) },
      { lbl: "Shine", val: Number(form.values?.shine_score ?? 0) },
      { lbl: "Standardize", val: Number(form.values?.std_score ?? 0) },
      { lbl: "Sustain", val: Number(form.values?.sustain_score ?? 0) },
    ];
    return (
      <svg viewBox="0 0 640 165" className="ws-inline-svg">
        <line x1={40} y1={135 - (3.5 / 5) * 105} x2={600} y2={135 - (3.5 / 5) * 105} stroke="#D97706" strokeDasharray="4 3" />
        {pillars.map((p, idx) => {
          const bh = (Math.min(5, Math.max(0, p.val)) / 5) * 105;
          const x = 60 + idx * 108;
          return (
            <g key={p.lbl}>
              <rect x={x} y={135 - bh} width={62} height={bh} rx={4} fill={p.val >= 3.5 ? "#10B981" : "#F59E0B"} />
              <text x={x + 31} y={153} textAnchor="middle" fontSize={10.5} fill="var(--mt-text)">{`${p.lbl} (${p.val})`}</text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (tid === "risk_matrix_5x5") {
    return (
      <svg viewBox="0 0 340 210" className="ws-inline-svg" style={{ maxHeight: 190 }}>
        {[5, 4, 3, 2, 1].map((l, rIdx) =>
          [1, 2, 3, 4, 5].map((s, cIdx) => {
            const sc = l * s;
            const bg = sc >= 15 ? "#FCA5A5" : sc >= 8 ? "#FCD34D" : "#A7F3D0";
            const count = rows.filter((r) => Number(r.l) === l && Number(r.s) === s).length;
            return (
              <g key={`${l}-${s}`} transform={`translate(${45 + cIdx * 52}, ${12 + rIdx * 34})`}>
                <rect width={48} height={30} rx={4} fill={bg} stroke="#FFFFFF" />
                <text x={24} y={18} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#0F172A">
                  {count > 0 ? `${sc} (${count})` : String(sc)}
                </text>
              </g>
            );
          })
        )}
      </svg>
    );
  }

  if (tid === "impact_effort_matrix") {
    return (
      <svg viewBox="0 0 420 200" className="ws-inline-svg" style={{ maxHeight: 190 }}>
        <rect x={40} y={10} width={340} height={160} fill="var(--mt-surface-alt)" stroke="var(--mt-border-strong)" />
        <line x1={210} y1={10} x2={210} y2={170} stroke="var(--mt-border-strong)" strokeDasharray="4 3" />
        <line x1={40} y1={90} x2={380} y2={90} stroke="var(--mt-border-strong)" strokeDasharray="4 3" />
        <text x={125} y={28} textAnchor="middle" fontSize={10} fontWeight={700} fill="#059669">QUICK WINS</text>
        <text x={295} y={28} textAnchor="middle" fontSize={10} fontWeight={700} fill="#4F46E5">MAJOR PROJECTS</text>
        {rows.map((r, idx) => {
          const cx = 40 + (Math.min(10, Math.max(0, Number(r.effort || 5))) / 10) * 340;
          const cy = 170 - (Math.min(10, Math.max(0, Number(r.impact || 5))) / 10) * 160;
          return <circle key={idx} cx={cx} cy={cy} r={5} fill="#4F46E5" />;
        })}
      </svg>
    );
  }

  if (tid === "gantt_chart" || tid === "tasks_gantt_chart") {
    if (rows.length === 0) return null;
    return (
      <div className="ws-gantt-visual">
        {rows.map((r, idx) => {
          const pct = Math.min(100, Math.max(0, Number(r.pct ?? 0)));
          return (
            <div key={idx} className="ws-gantt-row">
              <span className="ws-gantt-lbl">{String(r.task || `Task ${idx + 1}`)}</span>
              <div className="ws-gantt-track">
                <div className="ws-gantt-bar" style={{ width: `${Math.max(8, pct)}%` }}>{`${pct}%`}</div>
              </div>
              <span className="ws-gantt-dates">{`${String(r.start || "")} -> ${String(r.end || "")}`}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (tid === "kano_model") {
    const summary = form.derived?.kano_summary as { better_satisfaction?: number; worse_dissatisfaction?: number; dominant?: string } | undefined;
    if (!summary) return null;
    const x = 60 + ((summary.better_satisfaction ?? 0) * 180);
    const y = 90 + (Math.abs(summary.worse_dissatisfaction ?? 0) * 80);
    return (
      <div className="ws-kano-summary">
        <span>Dominant Kano Class: <strong>{summary.dominant}</strong></span>
        <span>Satisfaction (+): <strong>{summary.better_satisfaction}</strong></span>
        <span>Dissatisfaction (−): <strong>{summary.worse_dissatisfaction}</strong></span>
        <svg viewBox="0 0 280 180" className="ws-inline-svg" style={{ maxHeight: 130 }}>
          <rect x={40} y={10} width={210} height={155} fill="var(--mt-surface-alt)" stroke="var(--mt-border-strong)" />
          <line x1={145} y1={10} x2={145} y2={165} stroke="var(--mt-border-strong)" strokeDasharray="3 3" />
          <line x1={40} y1={87} x2={250} y2={87} stroke="var(--mt-border-strong)" strokeDasharray="3 3" />
          <circle cx={Math.min(242, Math.max(48, x))} cy={Math.min(158, Math.max(18, y))} r={7} fill="#4F46E5" />
        </svg>
      </div>
    );
  }

  return null;
};
