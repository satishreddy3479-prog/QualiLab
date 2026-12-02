import React, { useMemo, useState } from "react";
import { postStat } from "../utils/api";

interface CatFactorMeta {
  name: string;
  levels: string[];
  reference?: string;
}

interface PredictionRowResult {
  row: number;
  fit: number;
  se_fit: number;
  ci_low: number;
  ci_high: number;
  pi_low: number;
  pi_high: number;
  original_scale_fit?: number | null;
  original_scale_median_ci_low?: number | null;
  original_scale_median_ci_high?: number | null;
  original_scale_pi_low?: number | null;
  original_scale_pi_high?: number | null;
}

interface PredictResponse {
  response: string;
  equation: string;
  confidence: number;
  boxcox_info?: { mode: string; lambda: number } | null;
  original_scale_note?: string;
  predictions: PredictionRowResult[];
}

function fmt(v: unknown, digits = 4): string {
  if (v === null || v === undefined) return "*";
  const num = Number(v);
  if (!Number.isFinite(num)) return String(v);
  return Number(num.toFixed(digits)).toString();
}

export const RegressionPredictModal: React.FC<{
  payload: Record<string, any>;
  onClose: () => void;
}> = ({ payload, onClose }) => {
  const spec = (payload._modelSpec ?? {}) as Record<string, any>;
  const fittedSpec = (payload.fitted_spec ?? spec.fitted_spec ?? null) as Record<string, any> | null;
  const contNames: string[] = Array.isArray(fittedSpec?.predictor_names)
    ? fittedSpec.predictor_names
    : Array.isArray(spec.predictor_names)
      ? spec.predictor_names
      : [];
  const catFactors: CatFactorMeta[] = useMemo(() => {
    const rawCats = Array.isArray(payload.categorical_factors)
      ? payload.categorical_factors
      : Array.isArray(fittedSpec?.categorical_meta)
        ? fittedSpec.categorical_meta
        : [];
    if (rawCats.length > 0) return rawCats;
    const names: string[] = Array.isArray(spec.categorical_names) ? spec.categorical_names : [];
    const cols: unknown[][] = Array.isArray(spec.categorical_predictors) ? spec.categorical_predictors : [];
    return names.map((nm, idx) => {
      const levels = Array.from(
        new Set(
          (cols[idx] ?? [])
            .map((v) => String(v ?? "").trim())
            .filter((s) => s !== "" && s !== "*" && s.toLowerCase() !== "nan")
        )
      ).sort();
      return { name: nm, levels };
    });
  }, [payload.categorical_factors, fittedSpec, spec.categorical_names, spec.categorical_predictors]);

  const [contRows, setContRows] = useState<string[][]>(() => [
    contNames.map((_, ci) => {
      const meanPreset = fittedSpec?.predictor_means?.[ci];
      if (typeof meanPreset === "number" && Number.isFinite(meanPreset)) {
        return String(Number(meanPreset.toFixed(4)));
      }
      const col = (spec.predictors?.[ci] ?? []) as unknown[];
      const nums = col.map(Number).filter((x) => Number.isFinite(x));
      if (nums.length === 0) return "0";
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return String(Number(mean.toFixed(4)));
    }),
  ]);
  const [catRows, setCatRows] = useState<string[][]>(() => [
    catFactors.map((cf) => cf.levels[0] ?? ""),
  ]);
  const [confidencePct, setConfidencePct] = useState<string>(
    String(Math.round(Number(spec.confidence ?? payload.confidence ?? 0.95) * 100))
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);

  const addRow = () => {
    setContRows((prev) => [...prev, prev[prev.length - 1] ? [...prev[prev.length - 1]] : contNames.map(() => "0")]);
    setCatRows((prev) => [...prev, prev[prev.length - 1] ? [...prev[prev.length - 1]] : catFactors.map((c) => c.levels[0] ?? "")]);
  };

  const removeRow = (idx: number) => {
    if (contRows.length <= 1) return;
    setContRows((prev) => prev.filter((_, i) => i !== idx));
    setCatRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const confVal = Number(confidencePct) / 100.0;
      if (!Number.isFinite(confVal) || confVal < 0.5 || confVal >= 1.0) {
        throw new Error("Confidence level must be between 50% and 99.9%.");
      }
      const nRows = contRows.length;
      const new_continuous: number[][] = contNames.map((pname, ci) =>
        Array.from({ length: nRows }, (_, rIdx) => {
          const raw = (contRows[rIdx]?.[ci] ?? "").trim();
          const num = Number(raw);
          if (raw === "" || !Number.isFinite(num)) {
            throw new Error(`Row ${rIdx + 1}: enter a finite numeric value for '${pname}'.`);
          }
          return num;
        })
      );
      const new_categorical: string[][] = catFactors.map((cf, ci) =>
        Array.from({ length: nRows }, (_, rIdx) => {
          const val = (catRows[rIdx]?.[ci] ?? "").trim();
          if (!val || (cf.levels.length > 0 && !cf.levels.includes(val))) {
            throw new Error(`Row ${rIdx + 1}: select a valid fitted level for '${cf.name}'.`);
          }
          return val;
        })
      );

      const res = await postStat<PredictResponse>("/api/regression/predict", {
        ...(fittedSpec
          ? {
              fitted_spec: fittedSpec,
              response_name: spec.response_name ?? payload.response ?? "Y",
              ...(spec.reference_levels ? { reference_levels: spec.reference_levels } : {}),
            }
          : spec),
        confidence: confVal,
        new_continuous,
        new_categorical,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const confDisplay = result ? Math.round(result.confidence * 100) : Math.round(Number(confidencePct) || 95);

  return (
    <div className="modal-backdrop floating-tool-backdrop" onClick={onClose}>
      <div className="mt-dialog" style={{ width: 720, maxWidth: "96vw" }} onClick={(e) => e.stopPropagation()}>
        <div className="mt-dialog-header">
          <span>Predict Response — {String(payload.response ?? "Y")}</span>
          <button type="button" className="icon-btn" onClick={onClose}>×</button>
        </div>
        <form onSubmit={handlePredict} className="mt-dialog-body" style={{ display: "grid", gap: 10 }}>
          {payload.equation && (
            <div className="subdialog-result-note" style={{ fontSize: 12 }}>
              <strong>Fitted Model:</strong> {String(payload.equation)}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div className="field-row" style={{ margin: 0, maxWidth: 220 }}>
              <label>Confidence level (%):</label>
              <input
                type="number"
                step="0.1"
                min={50}
                max={99.9}
                className="mt-input"
                value={confidencePct}
                onChange={(e) => setConfidencePct(e.target.value)}
              />
            </div>
            <button type="button" className="tool-btn compact" onClick={addRow}>
              + Add Prediction Row
            </button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="mt-table">
              <thead>
                <tr>
                  <th>Row</th>
                  {contNames.map((nm) => (
                    <th key={nm}>{nm}</th>
                  ))}
                  {catFactors.map((cf) => (
                    <th key={cf.name}>{cf.name} (Factor)</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {contRows.map((cVals, rIdx) => (
                  <tr key={rIdx}>
                    <td>{rIdx + 1}</td>
                    {contNames.map((nm, ci) => (
                      <td key={nm}>
                        <input
                          className="mt-input"
                          style={{ minWidth: 85 }}
                          value={cVals[ci] ?? ""}
                          onChange={(e) =>
                            setContRows((prev) =>
                              prev.map((row, ri) =>
                                ri === rIdx ? row.map((v, j) => (j === ci ? e.target.value : v)) : row
                              )
                            )
                          }
                        />
                      </td>
                    ))}
                    {catFactors.map((cf, ci) => (
                      <td key={cf.name}>
                        <select
                          className="mt-select"
                          value={catRows[rIdx]?.[ci] ?? ""}
                          onChange={(e) =>
                            setCatRows((prev) =>
                              prev.map((row, ri) =>
                                ri === rIdx ? row.map((v, j) => (j === ci ? e.target.value : v)) : row
                              )
                            )
                          }
                        >
                          {cf.levels.map((lv) => (
                            <option key={lv} value={lv}>{lv}</option>
                          ))}
                        </select>
                      </td>
                    ))}
                    <td>
                      <button
                        type="button"
                        className="tool-btn compact"
                        disabled={contRows.length <= 1}
                        onClick={() => removeRow(rIdx)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {error && <div className="err-banner">{error}</div>}

          {result && Array.isArray(result.predictions) && (
            <div>
              <div className="mt-section-title">Predicted Values ({confDisplay}% Intervals)</div>
              {result.original_scale_note && (
                <div className="subdialog-result-note" style={{ fontSize: 11.5, marginBottom: 6 }}>
                  {result.original_scale_note}
                </div>
              )}
              <table className="mt-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th className="num">Fit</th>
                    <th className="num">SE Fit</th>
                    <th className="num">{confDisplay}% CI</th>
                    <th className="num">{confDisplay}% PI</th>
                    {result.boxcox_info && <th className="num">Orig Fit (Med)</th>}
                    {result.boxcox_info && <th className="num">Orig {confDisplay}% Med CI</th>}
                    {result.boxcox_info && <th className="num">Orig {confDisplay}% PI</th>}
                  </tr>
                </thead>
                <tbody>
                  {result.predictions.map((pr) => (
                    <tr key={pr.row}>
                      <td>{pr.row}</td>
                      <td className="num">{fmt(pr.fit)}</td>
                      <td className="num">{fmt(pr.se_fit)}</td>
                      <td className="num">({fmt(pr.ci_low)}, {fmt(pr.ci_high)})</td>
                      <td className="num">({fmt(pr.pi_low)}, {fmt(pr.pi_high)})</td>
                      {result.boxcox_info && <td className="num">{fmt(pr.original_scale_fit)}</td>}
                      {result.boxcox_info && (
                        <td className="num">
                          {pr.original_scale_median_ci_low != null && pr.original_scale_median_ci_high != null
                            ? `(${fmt(pr.original_scale_median_ci_low)}, ${fmt(pr.original_scale_median_ci_high)})`
                            : "*"}
                        </td>
                      )}
                      {result.boxcox_info && (
                        <td className="num">
                          {pr.original_scale_pi_low != null && pr.original_scale_pi_high != null
                            ? `(${fmt(pr.original_scale_pi_low)}, ${fmt(pr.original_scale_pi_high)})`
                            : "*"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-dialog-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>Close</button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Predicting..." : "Compute Prediction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
