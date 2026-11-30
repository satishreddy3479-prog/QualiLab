import React, { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, X } from "lucide-react";
import {
  useChartAuth,
  useValidationStatus,
} from "../utils/chartVerification";

interface ChartVerificationBadgeProps {
  fallbackDatasetHash: string;
  compact?: boolean;
}

export const ChartVerificationBadge: React.FC<ChartVerificationBadgeProps> = ({
  fallbackDatasetHash,
  compact = false,
}) => {
  const status = useValidationStatus();
  const auth = useChartAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [open]);

  if (compact) return null;

  const isVerified = status.verified;
  const datasetHash = auth.datasetHash || fallbackDatasetHash;
  const methodSpec =
    auth.methodSpec ||
    (auth.toolId && status.method_specs?.[auth.toolId]) ||
    status.method_specs?.default ||
    "Deterministic IEEE-754 numerical engine";

  const fullPassLabel = status.verified
    ? `${status.status_label ?? "VALIDATED BUILD"} — ${status.benchmark_summary ?? ""}`
    : status.status_label ?? status.status;

  return (
    <>
      <button
        type="button"
        className={`chart-verify-pill no-print ${isVerified ? "verified" : "unverified"}`}
        title="Click to inspect mathematical verification & SHA-256 dataset audit trail"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {isVerified ? <ShieldCheck size={11} /> : <ShieldAlert size={11} />}
        <span>{isVerified ? "✓ Validated" : "Audit"}</span>
        <span className="chart-verify-hash">• {status.short_hash}</span>
      </button>

      {open && (
        <div
          className="chart-audit-popover no-print"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="chart-audit-hdr">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {isVerified ? (
                <ShieldCheck size={14} className="chart-audit-icon-ok" />
              ) : (
                <ShieldAlert size={14} className="chart-audit-icon-warn" />
              )}
              <span>Statistical Verification &amp; Audit Proof</span>
            </div>
            <button
              type="button"
              className="echart-mini-btn"
              onClick={() => setOpen(false)}
            >
              <X size={10} />
            </button>
          </div>
          <div className="chart-audit-body">
            <div className="chart-audit-row">
              <span className="chart-audit-key">Engine Integrity</span>
              <span className={`chart-audit-val ${isVerified ? "ok" : "warn"}`}>
                {fullPassLabel}
              </span>
            </div>
            <div className="chart-audit-row">
              <span className="chart-audit-key">Engine SHA-256</span>
              <code className="chart-audit-code">{status.engine_hash}</code>
            </div>
            <div className="chart-audit-row">
              <span className="chart-audit-key">Dataset SHA-256</span>
              <code className="chart-audit-code">{datasetHash}</code>
            </div>
            <div className="chart-audit-row">
              <span className="chart-audit-key">Method &amp; Formula</span>
              <span className="chart-audit-val">{methodSpec}</span>
            </div>
            {auth.parametersSummary && auth.parametersSummary !== methodSpec && (
              <div className="chart-audit-row">
                <span className="chart-audit-key">Parameters</span>
                <span className="chart-audit-val">{auth.parametersSummary}</span>
              </div>
            )}
            <div className="chart-audit-foot">
              Build {status.build_id} • Tolerance ≤ {status.tolerance}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
