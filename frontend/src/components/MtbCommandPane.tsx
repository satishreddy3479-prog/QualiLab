import React, { useState } from "react";
import { Play, Trash2, Terminal, History } from "lucide-react";

export interface MtbHistoryEntry {
  id: string;
  timestamp: string;
  command: string;
  status: "ok" | "error";
  note?: string;
}

interface MtbCommandPaneProps {
  isOpen: boolean;
  history: MtbHistoryEntry[];
  onExecute: (rawCommand: string) => Promise<{ ok: boolean; message: string }>;
  onClearHistory: () => void;
  onClose: () => void;
}

export const MtbCommandPane: React.FC<MtbCommandPaneProps> = ({
  isOpen,
  history,
  onExecute,
  onClearHistory,
  onClose,
}) => {
  const [tab, setTab] = useState<"command" | "history">("command");
  const [cmdText, setCmdText] = useState<string>("");
  const [running, setRunning] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const handleRun = async () => {
    const trimmed = cmdText.trim();
    if (!trimmed || running) return;
    setRunning(true);
    setFeedback(null);
    try {
      const res = await onExecute(trimmed);
      setFeedback({ ok: res.ok, text: res.message });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="no-print"
      style={{
        borderTop: "1px solid var(--mt-border-strong)",
        background: "var(--mt-surface)",
        display: "flex",
        flexDirection: "column",
        height: 178,
        minHeight: 140,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px 10px",
          borderBottom: "1px solid var(--mt-border)",
          background: "var(--mt-surface-alt)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className={`tool-btn compact ${tab === "command" ? "active-subtle" : ""}`}
            onClick={() => setTab("command")}
          >
            <Terminal size={12} />
            <span>Command Line</span>
          </button>
          <button
            type="button"
            className={`tool-btn compact ${tab === "history" ? "active-subtle" : ""}`}
            onClick={() => setTab("history")}
          >
            <History size={12} />
            <span>History ({history.length})</span>
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {feedback && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: feedback.ok ? "var(--mt-good, #059669)" : "var(--mt-bad, #DC2626)",
                maxWidth: 380,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={feedback.text}
            >
              {feedback.text}
            </span>
          )}
          <button type="button" className="tool-btn compact" onClick={onClose} title="Close Command Line & History">
            ×
          </button>
        </div>
      </div>

      {tab === "command" ? (
        <div style={{ flex: 1, display: "flex", gap: 8, padding: 8 }}>
          <textarea
            className="mt-input"
            value={cmdText}
            onChange={(e) => setCmdText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleRun();
              }
            }}
            placeholder={"MTB > DESCRIBE C1.\nSupported: DESCRIBE C1 | CORRELATE C1 C2 | REGRESS C2 C1 | ONEWAY C1 C2 | IMR C1 | HISTOGRAM C1 | BOXPLOT C1 | SCATTER C2 C1 | RANDOM 30 C1; NORMAL 50 5. | FORMULA C3 = C1 * 2 | ERASE C3"}
            style={{
              flex: 1,
              fontFamily: "var(--mt-mono, monospace)",
              fontSize: 12,
              resize: "none",
              padding: "6px 8px",
            }}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 92 }}>
            <button
              type="button"
              className="btn-primary"
              disabled={running || !cmdText.trim()}
              onClick={() => void handleRun()}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "6px 10px" }}
            >
              <Play size={12} />
              <span>{running ? "Running" : "Run"}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setCmdText("");
                setFeedback(null);
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "6px 10px" }}
            >
              <Trash2 size={12} />
              <span>Clear</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: "auto", padding: "6px 10px", fontFamily: "var(--mt-mono, monospace)", fontSize: 11.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ color: "var(--mt-muted)" }}>Session Command Log (click any entry to load into Command Line)</span>
            {history.length > 0 && (
              <button type="button" className="tool-btn compact" onClick={onClearHistory}>Clear History</button>
            )}
          </div>
          {history.length === 0 ? (
            <div style={{ color: "var(--mt-muted)", padding: "8px 0" }}>No commands recorded yet.</div>
          ) : (
            history.map((h) => (
              <div
                key={h.id}
                onClick={() => {
                  setCmdText(h.command);
                  setTab("command");
                }}
                style={{
                  padding: "3px 6px",
                  borderRadius: 4,
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  color: h.status === "error" ? "var(--mt-bad, #DC2626)" : "var(--mt-text)",
                }}
                title={h.note || "Click to copy to Command Line"}
              >
                <span>{h.command}</span>
                <span style={{ color: "var(--mt-muted)", fontSize: 10.5, flexShrink: 0 }}>{h.timestamp}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
