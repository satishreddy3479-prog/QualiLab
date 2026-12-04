import React, { useState } from "react";
import { ChartVariation } from "../utils/chartStatsHelper";
import { GraphBuilderType, VariationCardDef, getVariationsForChart, GRAPH_MENU_GROUPS } from "../utils/graphMenu";
import { useEscapeToClose } from "../utils/useDraggableDialog";

interface GraphVariationPickerModalProps {
  chartType: GraphBuilderType | null;
  onSelect: (chartType: GraphBuilderType, variation: ChartVariation) => void;
  onClose: () => void;
}

const MiniChartIcon: React.FC<{ chartType: GraphBuilderType; varId: ChartVariation }> = ({ chartType, varId }) => {
  const isGrouped = varId.includes("group") || varId.includes("clustered") || varId.includes("stacked") || varId === "prob-two" || varId === "prob-vary";
  const isMulti = varId.startsWith("multi-") || varId === "pareto-by";
  if (chartType === "histogram" || chartType === "bar" || chartType === "pareto") {
    return (
      <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
        <rect x="2" y="13" width="5" height="9" fill="#3B82F6" rx="1" />
        <rect x="8" y="6" width="5" height="16" fill="#2563EB" rx="1" />
        <rect x="14" y="3" width="5" height="19" fill={isGrouped ? "#DC2626" : "#3B82F6"} rx="1" />
        <rect x="20" y="9" width="5" height="13" fill={isGrouped ? "#EF4444" : "#2563EB"} rx="1" />
        <rect x="26" y="15" width="5" height="7" fill={isMulti ? "#F59E0B" : "#60A5FA"} rx="1" />
      </svg>
    );
  }
  if (chartType === "boxplot" || chartType === "interval" || chartType === "individual-value") {
    return (
      <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
        <line x1="9" y1="3" x2="9" y2="21" stroke="#2563EB" strokeWidth="1.5" />
        <rect x="5" y="7" width="8" height="10" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.4" rx="1" />
        <line x1="23" y1="5" x2="23" y2="20" stroke={isGrouped ? "#DC2626" : "#2563EB"} strokeWidth="1.5" />
        <rect x="19" y="9" width="8" height="8" fill={isGrouped ? "#FEE2E2" : "#DBEAFE"} stroke={isGrouped ? "#DC2626" : "#2563EB"} strokeWidth="1.4" rx="1" />
      </svg>
    );
  }
  if (chartType === "pie") {
    return (
      <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
        <circle cx="17" cy="12" r="9" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.4" />
        <path d="M17,12 L17,3 A9,9 0 0,1 26,12 Z" fill="#2563EB" />
        <path d="M17,12 L26,12 A9,9 0 0,1 12,19.5 Z" fill="#60A5FA" />
      </svg>
    );
  }
  return (
    <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
      <line x1="3" y1="20" x2="31" y2="20" stroke="#94A3B8" strokeWidth="1.2" />
      <line x1="3" y1="3" x2="3" y2="20" stroke="#94A3B8" strokeWidth="1.2" />
      <circle cx="8" cy="15" r="2.2" fill="#2563EB" />
      <circle cx="14" cy="11" r="2.2" fill={isGrouped ? "#DC2626" : "#2563EB"} />
      <circle cx="20" cy="9" r="2.2" fill="#2563EB" />
      <circle cx="26" cy="6" r="2.2" fill={isGrouped ? "#DC2626" : "#2563EB"} />
      {(varId.includes("reg") || varId === "prob-single" || varId === "prob-shaded") && (
        <line x1="5" y1="17" x2="29" y2="5" stroke="#DC2626" strokeWidth="1.4" />
      )}
    </svg>
  );
};

export const GraphVariationPickerModal: React.FC<GraphVariationPickerModalProps> = ({
  chartType,
  onSelect,
  onClose,
}) => {
  useEscapeToClose(onClose, Boolean(chartType));
  const cards: VariationCardDef[] = chartType ? getVariationsForChart(chartType) : [];
  const [selected, setSelected] = useState<ChartVariation | null>(cards[0]?.id ?? null);

  if (!chartType || cards.length === 0) return null;

  const meta = GRAPH_MENU_GROUPS.flatMap((g) => g.items).find((it) => it.id === chartType);
  const activeVar = selected && cards.some((c) => c.id === selected) ? selected : cards[0].id;

  const oneYCards = cards.filter((c) => !c.id.startsWith("multi-"));
  const multiYCards = cards.filter((c) => c.id.startsWith("multi-"));

  return (
    <div className="modal-backdrop floating-tool-backdrop" onClick={onClose}>
      <div
        className="mt-dialog"
        style={{ width: 420, maxWidth: "94vw", padding: 0, overflow: "hidden" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mt-dialog-header" style={{ background: "#1E293B", color: "#FFFFFF" }}>
          <span>{meta?.label || "Select Graph Variation"}</span>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "2px 8px", color: "#FFFFFF", background: "transparent", borderColor: "rgba(255,255,255,0.25)" }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div style={{ padding: "14px 16px", display: "grid", gap: 10 }}>
          {multiYCards.length > 0 && (
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--mt-text)" }}>One Y Variable</div>
          )}
          <div style={{ display: "grid", gap: 8 }}>
            {oneYCards.map((c) => {
              const isSel = activeVar === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c.id)}
                  onDoubleClick={() => onSelect(chartType, c.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 12px",
                    borderRadius: 6,
                    border: isSel ? "2px solid var(--mt-accent)" : "1px solid var(--mt-border)",
                    background: isSel ? "var(--mt-accent-soft)" : "var(--mt-surface)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <MiniChartIcon chartType={chartType} varId={c.id} />
                  <div style={{ display: "grid", gap: 2 }}>
                    <span style={{ fontWeight: 600, fontSize: 13, color: "var(--mt-text)" }}>{c.title}</span>
                    <span style={{ fontSize: 11.5, color: "var(--mt-muted)" }}>{c.sub}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {multiYCards.length > 0 && (
            <>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--mt-text)", marginTop: 4 }}>Multiple Y Variables</div>
              <div style={{ display: "grid", gap: 8 }}>
                {multiYCards.map((c) => {
                  const isSel = activeVar === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelected(c.id)}
                      onDoubleClick={() => onSelect(chartType, c.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 6,
                        border: isSel ? "2px solid var(--mt-accent)" : "1px solid var(--mt-border)",
                        background: isSel ? "var(--mt-accent-soft)" : "var(--mt-surface)",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <MiniChartIcon chartType={chartType} varId={c.id} />
                      <div style={{ display: "grid", gap: 2 }}>
                        <span style={{ fontWeight: 600, fontSize: 13, color: "var(--mt-text)" }}>{c.title}</span>
                        <span style={{ fontSize: 11.5, color: "var(--mt-muted)" }}>{c.sub}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "10px 16px", borderTop: "1px solid var(--mt-border)", background: "var(--mt-surface-alt)" }}>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => onSelect(chartType, activeVar)}>OK</button>
        </div>
      </div>
    </div>
  );
};
