import React, { useEffect, useState } from "react";
import { Activity, Play, Plus, Sliders, Sparkles, Trash2, Upload } from "lucide-react";
import { OutputItem, Worksheet } from "../../types/minitab";
import { MonteCarloDoc, MonteCarloInputVar } from "../types";
import { uid } from "../templates/diagramStarters";
import {
  optimizeMonteCarlo,
  runMonteCarloSensitivity,
  runMonteCarloSim,
  suggestMcDistribution,
} from "../workspaceApi";

interface MonteCarloWorkbenchProps {
  doc: MonteCarloDoc;
  readOnly: boolean;
  worksheets: Worksheet[];
  statOutputs: OutputItem[];
  onChange: (next: MonteCarloDoc) => void;
  actionSignal?: { id: number; type: string } | null;
}

const DIST_OPTIONS: { id: MonteCarloInputVar["distribution"]; label: string; keys: string[] }[] = [
  { id: "normal", label: "Normal (mean, stdev)", keys: ["mean", "stdev"] },
  { id: "uniform", label: "Uniform (low, high)", keys: ["low", "high"] },
  { id: "triangular", label: "Triangular (low, mode, high)", keys: ["low", "mode", "high"] },
  { id: "lognormal", label: "Lognormal (location, scale)", keys: ["location", "scale"] },
  { id: "weibull", label: "Weibull (shape, scale)", keys: ["shape", "scale"] },
  { id: "exponential", label: "Exponential (scale)", keys: ["scale"] },
  { id: "gamma", label: "Gamma (shape, scale)", keys: ["shape", "scale"] },
  { id: "beta", label: "Beta (alpha, beta)", keys: ["alpha", "beta"] },
  { id: "logistic", label: "Logistic (location, scale)", keys: ["location", "scale"] },
  { id: "loglogistic", label: "Loglogistic (location, scale)", keys: ["location", "scale"] },
  { id: "largest_extreme_value", label: "Largest Extreme Value", keys: ["location", "scale"] },
  { id: "smallest_extreme_value", label: "Smallest Extreme Value", keys: ["location", "scale"] },
  { id: "bernoulli", label: "Bernoulli (p)", keys: ["p"] },
  { id: "binomial", label: "Binomial (n, p)", keys: ["n", "p"] },
  { id: "poisson", label: "Poisson (mean)", keys: ["mean"] },
  { id: "constant", label: "Constant (value)", keys: ["value"] },
];

export const MonteCarloWorkbench: React.FC<MonteCarloWorkbenchProps> = ({
  doc,
  readOnly,
  worksheets,
  statOutputs,
  onChange,
  actionSignal,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [optGoal, setOptGoal] = useState("minimize_oos");
  const [suggestTargetVarId, setSuggestTargetVarId] = useState<string | null>(null);
  const [suggestColId, setSuggestColId] = useState<string>("");
  const [suggestCandidates, setSuggestCandidates] = useState<{ distribution: string; label?: string; params: Record<string, number>; aic: number; ks_pvalue: number }[]>([]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.type === "run") void runSim();
    else if (actionSignal.type === "sensitivity") void runSens();
    else if (actionSignal.type === "optimize") void runOpt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionSignal?.id]);

  const runSim = async () => {
    setBusy("sim");
    setError(null);
    try {
      const res = await runMonteCarloSim({
        inputs: doc.inputs.map((i) => ({ name: i.name, distribution: i.distribution, params: i.params })),
        outputs: doc.outputs.map((o) => ({ name: o.name, equation: o.equation, lsl: o.lsl, target: o.target, usl: o.usl })),
        n_trials: doc.nTrials,
        seed: doc.seed ?? null,
      });
      onChange({ ...doc, lastResult: res, updatedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const runOpt = async () => {
    const ctrl = doc.inputs.filter((i) => i.isControllable && i.lowBound !== undefined && i.highBound !== undefined);
    if (ctrl.length === 0) {
      setError("Check 'Controllable' and set [Low, High] bounds on at least one X input before Optimizing.");
      return;
    }
    setBusy("opt");
    setError(null);
    try {
      const res = await optimizeMonteCarlo({
        inputs: doc.inputs.map((i) => ({ name: i.name, distribution: i.distribution, params: i.params })),
        outputs: doc.outputs.map((o) => ({ name: o.name, equation: o.equation, lsl: o.lsl, target: o.target, usl: o.usl })),
        controllable_bounds: ctrl.map((c) => ({ name: c.name, low: c.lowBound, high: c.highBound })),
        goal: optGoal,
        n_trials: Math.min(25_000, Math.max(5_000, doc.nTrials)),
        seed: doc.seed ?? 42,
      });
      onChange({ ...doc, lastOptimization: res, updatedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const runSens = async () => {
    setBusy("sens");
    setError(null);
    try {
      const res = await runMonteCarloSensitivity({
        inputs: doc.inputs.map((i) => ({ name: i.name, distribution: i.distribution, params: i.params })),
        outputs: doc.outputs.map((o) => ({ name: o.name, equation: o.equation, lsl: o.lsl, target: o.target, usl: o.usl })),
        n_trials: Math.min(25_000, doc.nTrials),
        seed: doc.seed ?? 2026,
      });
      onChange({ ...doc, lastSensitivity: res, updatedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSuggestFromWs = async () => {
    const ws = worksheets[0];
    if (!ws || !suggestColId) return;
    const col = ws.columns.find((c) => c.id === suggestColId);
    if (!col) return;
    const nums = col.values.map((v) => Number(v)).filter((n) => Number.isFinite(n));
    setBusy("suggest");
    setError(null);
    try {
      const res = await suggestMcDistribution(nums);
      setSuggestCandidates(res.candidates || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const importEquationFromStatCard = (outId: string) => {
    const card = statOutputs.find((o) => o.id === outId);
    if (!card || readOnly) return;
    const payload = card.payload as Record<string, unknown>;
    const rawEq = String(payload.equation || "");
    if (!rawEq) {
      setError("Selected Stat Studio card does not contain a regression/DOE equation.");
      return;
    }
    const rhs = rawEq.includes("=") ? rawEq.split("=").slice(1).join("=").trim() : rawEq;
    // Extract tokens resembling variable names from rhs
    const tokens = Array.from(new Set((rhs.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) || []).filter((t) => !["exp", "log", "sqrt", "sin", "cos", "pi", "abs"].includes(t))));
    const nextInputs: MonteCarloInputVar[] =
      tokens.length > 0
        ? tokens.map((t, idx) => ({
            id: uid("mcx"),
            name: t,
            distribution: "normal",
            params: { mean: 0, stdev: 1 },
            isControllable: idx === 0,
            lowBound: -2,
            highBound: 2,
          }))
        : doc.inputs;

    onChange({
      ...doc,
      inputs: nextInputs,
      outputs: [{ id: uid("mcy"), name: card.title.slice(0, 20).replace(/\s+/g, "_"), equation: rhs, lsl: null, target: null, usl: null }],
      updatedAt: new Date().toISOString(),
    });
  };

  const simOut = ((doc.lastResult?.outputs as Record<string, unknown>[] | undefined) || [])[0];
  const bins = (simOut?.histogram as { x0: number; x1: number; count: number }[] | undefined) || [];
  const maxBin = Math.max(1, ...bins.map((b) => b.count));

  const optOptimalSettings = doc.lastOptimization?.optimal_settings as Record<string, number> | undefined;
  const sensTornado = (doc.lastSensitivity?.tornado as { name: string; spearman_rho: number; variance_contribution_pct: number }[] | undefined) || [];

  return (
    <div className="ws-mc-page">
      <div className="ws-form-hdr">
        <div>
          <div className="ws-form-breadcrumb">Simulation &amp; Robust Design Optimization (PCG64)</div>
          <input
            className="ws-form-title-input"
            disabled={readOnly}
            value={doc.title}
            onChange={(e) => onChange({ ...doc, title: e.target.value })}
          />
        </div>
        <div className="ws-form-actions">
          <label className="ws-inline-ctrl">
            <span>Trials:</span>
            <input type="number" min={1000} max={200000} step={5000} disabled={readOnly} value={doc.nTrials} onChange={(e) => onChange({ ...doc, nTrials: Number(e.target.value) })} />
          </label>
          <label className="ws-inline-ctrl">
            <span>Seed:</span>
            <input type="number" placeholder="Auto" disabled={readOnly} value={doc.seed ?? ""} onChange={(e) => onChange({ ...doc, seed: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <button type="button" className="ws-btn-accent" disabled={readOnly || busy !== null} onClick={() => void runSim()}>
            <Play size={14} /> {busy === "sim" ? "Simulating..." : "Run Simulation"}
          </button>
        </div>
      </div>

      {error && <div className="ws-error-banner">{error}</div>}

      {/* Inputs X Section */}
      <section className="ws-form-card">
        <div className="ws-form-card-hdr">
          <h4>Input Variables (X) &amp; Probability Distributions</h4>
          <div style={{ display: "flex", gap: 8 }}>
            {statOutputs.length > 0 && (
              <select className="ws-tb-select" defaultValue="" onChange={(e) => importEquationFromStatCard(e.target.value)}>
                <option value="" disabled>Import Model from Stat Studio...</option>
                {statOutputs.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
              </select>
            )}
            {!readOnly && (
              <button
                type="button"
                className="ws-mini-btn"
                onClick={() =>
                  onChange({
                    ...doc,
                    inputs: [...doc.inputs, { id: uid("mcx"), name: `X${doc.inputs.length + 1}`, distribution: "normal", params: { mean: 10, stdev: 0.5 } }],
                  })
                }
              >
                <Plus size={12} /> Add X
              </button>
            )}
          </div>
        </div>

        <div className="ws-table-scroll">
          <table className="ws-edit-table">
            <thead>
              <tr>
                <th>Variable</th>
                <th>Distribution</th>
                <th>Parameters</th>
                <th>Controllable?</th>
                <th>Bounds [Low, High]</th>
                <th>Data Fit</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {doc.inputs.map((inp) => {
                const distSpec = DIST_OPTIONS.find((d) => d.id === inp.distribution) || DIST_OPTIONS[0];
                return (
                  <tr key={inp.id}>
                    <td>
                      <input
                        disabled={readOnly}
                        value={inp.name}
                        onChange={(e) =>
                          onChange({ ...doc, inputs: doc.inputs.map((x) => (x.id === inp.id ? { ...x, name: e.target.value } : x)) })
                        }
                      />
                    </td>
                    <td>
                      <select
                        disabled={readOnly}
                        value={inp.distribution}
                        onChange={(e) => {
                          const nextDist = e.target.value as MonteCarloInputVar["distribution"];
                          const spec = DIST_OPTIONS.find((d) => d.id === nextDist)!;
                          const defParams: Record<string, number> = {};
                          spec.keys.forEach((k, i) => {
                            defParams[k] = k === "mean" || k === "location" ? 10 : k === "high" ? 11 : k === "mode" ? 10 : k === "low" ? 9 : k === "p" ? 0.5 : k === "n" ? 10 : i === 0 ? 2 : 1;
                          });
                          onChange({ ...doc, inputs: doc.inputs.map((x) => (x.id === inp.id ? { ...x, distribution: nextDist, params: defParams } : x)) });
                        }}
                      >
                        {DIST_OPTIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        {distSpec.keys.map((k) => (
                          <label key={k} className="ws-param-chip">
                            <span>{k}</span>
                            <input
                              type="number"
                              step="any"
                              disabled={readOnly}
                              value={inp.params[k] ?? 0}
                              onChange={(e) =>
                                onChange({
                                  ...doc,
                                  inputs: doc.inputs.map((x) =>
                                    x.id === inp.id ? { ...x, params: { ...x.params, [k]: Number(e.target.value) } } : x
                                  ),
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={Boolean(inp.isControllable)}
                        onChange={(e) =>
                          onChange({ ...doc, inputs: doc.inputs.map((x) => (x.id === inp.id ? { ...x, isControllable: e.target.checked } : x)) })
                        }
                      />
                    </td>
                    <td>
                      {inp.isControllable ? (
                        <div style={{ display: "flex", gap: 4 }}>
                          <input
                            type="number"
                            placeholder="Low"
                            disabled={readOnly}
                            style={{ width: 62 }}
                            value={inp.lowBound ?? ""}
                            onChange={(e) =>
                              onChange({ ...doc, inputs: doc.inputs.map((x) => (x.id === inp.id ? { ...x, lowBound: Number(e.target.value) } : x)) })
                            }
                          />
                          <input
                            type="number"
                            placeholder="High"
                            disabled={readOnly}
                            style={{ width: 62 }}
                            value={inp.highBound ?? ""}
                            onChange={(e) =>
                              onChange({ ...doc, inputs: doc.inputs.map((x) => (x.id === inp.id ? { ...x, highBound: Number(e.target.value) } : x)) })
                            }
                          />
                        </div>
                      ) : (
                        <span className="ws-muted-note">Noise / Fixed</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ws-mini-btn"
                        disabled={readOnly || worksheets.length === 0}
                        onClick={() => {
                          setSuggestTargetVarId(inp.id);
                          setSuggestColId(worksheets[0]?.columns[0]?.id || "");
                          setSuggestCandidates([]);
                        }}
                      >
                        <Upload size={11} /> Fit Data
                      </button>
                    </td>
                    <td>
                      {!readOnly && doc.inputs.length > 1 && (
                        <button
                          type="button"
                          className="ws-del-row-btn"
                          onClick={() => onChange({ ...doc, inputs: doc.inputs.filter((x) => x.id !== inp.id) })}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Suggest Distribution Drawer */}
        {suggestTargetVarId && worksheets[0] && (
          <div className="ws-suggest-drawer">
            <div className="ws-drawer-hdr">
              <strong>Suggest Distribution Based on Worksheet Data</strong>
              <button type="button" onClick={() => setSuggestTargetVarId(null)}>✕</button>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
              <select value={suggestColId} onChange={(e) => setSuggestColId(e.target.value)}>
                {worksheets[0].columns.map((c) => <option key={c.id} value={c.id}>{`${c.id}${c.name ? ` — ${c.name}` : ""}`}</option>)}
              </select>
              <button type="button" className="ws-btn-accent" onClick={() => void handleSuggestFromWs()} disabled={busy === "suggest"}>
                Fit Candidate Distributions
              </button>
            </div>
            {suggestCandidates.length > 0 && (
              <div className="ws-cand-list">
                {suggestCandidates.map((c) => (
                  <button
                    key={c.distribution}
                    type="button"
                    className="ws-cand-btn"
                    onClick={() => {
                      onChange({
                        ...doc,
                        inputs: doc.inputs.map((x) =>
                          x.id === suggestTargetVarId ? { ...x, distribution: c.distribution as MonteCarloInputVar["distribution"], params: c.params } : x
                        ),
                      });
                      setSuggestTargetVarId(null);
                    }}
                  >
                    <strong>{c.label || c.distribution}</strong> (AIC: {c.aic}, KS p={c.ks_pvalue}) — Apply
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Output Equations Y Section */}
      <section className="ws-form-card">
        <div className="ws-form-card-hdr">
          <h4>Transfer Equations (Y = f(X)) &amp; Spec Limits</h4>
          {!readOnly && (
            <button
              type="button"
              className="ws-mini-btn"
              onClick={() =>
                onChange({
                  ...doc,
                  outputs: [
                    ...doc.outputs,
                    { id: uid("mcy"), name: `Y${doc.outputs.length + 1}`, equation: `${doc.inputs[0]?.name || "X1"} * 1.0`, lsl: null, target: null, usl: null },
                  ],
                })
              }
            >
              <Plus size={12} /> Add Y
            </button>
          )}
        </div>
        {doc.outputs.map((out) => (
          <div key={out.id} className="ws-mc-eq-row">
            <label><span>Name</span><input value={out.name} disabled={readOnly} onChange={(e) => onChange({ ...doc, outputs: doc.outputs.map((o) => (o.id === out.id ? { ...o, name: e.target.value } : o)) })} /></label>
            <label style={{ flex: 2 }}><span>Equation (e.g. 2*X1 + 1.5*X2)</span><input value={out.equation} disabled={readOnly} onChange={(e) => onChange({ ...doc, outputs: doc.outputs.map((o) => (o.id === out.id ? { ...o, equation: e.target.value } : o)) })} /></label>
            <label><span>LSL</span><input type="number" step="any" disabled={readOnly} value={out.lsl ?? ""} onChange={(e) => onChange({ ...doc, outputs: doc.outputs.map((o) => (o.id === out.id ? { ...o, lsl: e.target.value === "" ? null : Number(e.target.value) } : o)) })} /></label>
            <label><span>Target</span><input type="number" step="any" disabled={readOnly} value={out.target ?? ""} onChange={(e) => onChange({ ...doc, outputs: doc.outputs.map((o) => (o.id === out.id ? { ...o, target: e.target.value === "" ? null : Number(e.target.value) } : o)) })} /></label>
            <label><span>USL</span><input type="number" step="any" disabled={readOnly} value={out.usl ?? ""} onChange={(e) => onChange({ ...doc, outputs: doc.outputs.map((o) => (o.id === out.id ? { ...o, usl: e.target.value === "" ? null : Number(e.target.value) } : o)) })} /></label>
            {!readOnly && doc.outputs.length > 1 && (
              <button type="button" className="ws-del-row-btn" style={{ alignSelf: "flex-end", marginBottom: 4 }} onClick={() => onChange({ ...doc, outputs: doc.outputs.filter((o) => o.id !== out.id) })}>
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </section>

      {/* Simulation Results + Optimization + Sensitivity */}
      {simOut && (
        <section className="ws-form-card">
          <div className="ws-form-card-hdr">
            <h4>Simulation Results — {String(simOut.name)}</h4>
            <div style={{ display: "flex", gap: 8 }}>
              <select className="ws-tb-select" value={optGoal} onChange={(e) => setOptGoal(e.target.value)}>
                <option value="minimize_oos">Minimize % Out of Spec</option>
                <option value="maximize_ppk">Maximize Ppk</option>
                <option value="hit_target">Hit Target</option>
                <option value="minimize_mean">Minimize Mean</option>
                <option value="maximize_mean">Maximize Mean</option>
              </select>
              <button type="button" className="ws-btn-soft" disabled={busy !== null} onClick={() => void runOpt()}>
                <Sliders size={13} /> {busy === "opt" ? "Optimizing..." : "Parameter Optimization (CRN)"}
              </button>
              <button type="button" className="ws-btn-soft" disabled={busy !== null} onClick={() => void runSens()}>
                <Activity size={13} /> {busy === "sens" ? "Analyzing..." : "Sensitivity Analysis"}
              </button>
            </div>
          </div>

          <div className="ws-mc-kpis">
            <div className="ws-mc-kpi"><span>Mean</span><strong>{String(simOut.mean)}</strong></div>
            <div className="ws-mc-kpi"><span>StDev</span><strong>{String(simOut.stdev)}</strong></div>
            <div className="ws-mc-kpi"><span>Ppk</span><strong>{String(simOut.ppk ?? "-")}</strong></div>
            <div className="ws-mc-kpi"><span>% Out of Spec</span><strong>{String(simOut.pct_out_of_spec)}%</strong></div>
            <div className="ws-mc-kpi"><span>DPMO</span><strong>{String(simOut.dpmo)}</strong></div>
            <div className="ws-mc-kpi"><span>Z.bench</span><strong>{String(simOut.z_bench ?? "-")}</strong></div>
          </div>

          {bins.length > 0 && (
            <svg viewBox="0 0 720 190" className="ws-inline-svg">
              {bins.map((b, i) => {
                const bw = 640 / bins.length;
                const bh = (b.count / maxBin) * 135;
                const mid = 0.5 * (b.x0 + b.x1);
                const lsl = simOut.lsl as number | null | undefined;
                const usl = simOut.usl as number | null | undefined;
                const oos = (lsl != null && mid < lsl) || (usl != null && mid > usl);
                return (
                  <rect
                    key={i}
                    x={40 + i * bw}
                    y={155 - bh}
                    width={Math.max(2, bw - 1.5)}
                    height={bh}
                    fill={oos ? "#EF4444" : "#4F46E5"}
                    opacity={0.85}
                  />
                );
              })}
              <text x={40} y={175} fontSize={10} fill="var(--mt-muted)">{bins[0]?.x0.toFixed(2)}</text>
              <text x={680} y={175} textAnchor="end" fontSize={10} fill="var(--mt-muted)">{bins[bins.length - 1]?.x1.toFixed(2)}</text>
            </svg>
          )}
        </section>
      )}

      {optOptimalSettings && (
        <section className="ws-form-card">
          <div className="ws-form-card-hdr">
            <h4><Sparkles size={14} /> Optimal Parameter Settings (CRN)</h4>
            {!readOnly && (
              <button
                type="button"
                className="ws-btn-accent"
                onClick={() =>
                  onChange({
                    ...doc,
                    inputs: doc.inputs.map((x) =>
                      optOptimalSettings[x.name] !== undefined
                        ? { ...x, params: { ...x.params, mean: optOptimalSettings[x.name], location: optOptimalSettings[x.name] } }
                        : x
                    ),
                  })
                }
              >
                Apply Optimal Settings to Inputs
              </button>
            )}
          </div>
          <div className="ws-mc-kpis">
            {Object.entries(optOptimalSettings).map(([k, val]) => (
              <div key={k} className="ws-mc-kpi"><span>Optimal {k}</span><strong>{val}</strong></div>
            ))}
          </div>
        </section>
      )}

      {sensTornado.length > 0 && (
        <section className="ws-form-card">
          <h4>Sensitivity Analysis — % Variance Contribution &amp; StDev Variation Sweep (0.5×–1.5×)</h4>
          <div className="ws-pdca-kpi-bars">
            {sensTornado.map((t) => (
              <div key={t.name} className="ws-kpi-bar-row">
                <span>{t.name} (r={t.spearman_rho})</span>
                <div className="ws-kpi-track"><div style={{ width: `${Math.min(100, t.variance_contribution_pct)}%`, background: "#4F46E5" }} /></div>
                <strong>{t.variance_contribution_pct}%</strong>
              </div>
            ))}
          </div>
          {Array.isArray(doc.lastSensitivity?.variation_sweeps) && (doc.lastSensitivity!.variation_sweeps as { input_name: string; points: { pct_change_stdev: number; output_stdev: number }[] }[]).length > 0 && (() => {
            const sweeps = doc.lastSensitivity!.variation_sweeps as { input_name: string; points: { pct_change_stdev: number; output_stdev: number }[] }[];
            const allSd = sweeps.flatMap((s) => s.points.map((p) => p.output_stdev));
            const minSd = Math.min(...allSd);
            const maxSd = Math.max(minSd + 1e-6, ...allSd);
            const cols = ["#4F46E5", "#059669", "#EA580C", "#0284C7", "#DC2626"];
            return (
              <svg viewBox="0 0 680 180" className="ws-inline-svg" style={{ marginTop: 10 }}>
                <line x1={60} y1={145} x2={600} y2={145} stroke="var(--mt-border-strong)" />
                <line x1={60} y1={20} x2={60} y2={145} stroke="var(--mt-border-strong)" />
                {sweeps.map((sw, sIdx) => {
                  const pts = sw.points.map((p, i) => `${60 + (i / Math.max(1, sw.points.length - 1)) * 520},${145 - ((p.output_stdev - minSd) / (maxSd - minSd)) * 115}`).join(" ");
                  const col = cols[sIdx % cols.length];
                  return (
                    <g key={sw.input_name}>
                      <polyline fill="none" stroke={col} strokeWidth={2.2} points={pts} />
                      <text x={592} y={32 + sIdx * 16} fontSize={10.5} fontWeight={700} fill={col}>{sw.input_name}</text>
                    </g>
                  );
                })}
                <text x={60} y={165} fontSize={10} fill="var(--mt-muted)">-50% StDev</text>
                <text x={320} y={165} textAnchor="middle" fontSize={10} fill="var(--mt-muted)">0% (Baseline)</text>
                <text x={580} y={165} textAnchor="end" fontSize={10} fill="var(--mt-muted)">+50% StDev</text>
              </svg>
            );
          })()}
        </section>
      )}
    </div>
  );
};
