import React, { useEffect, useMemo, useRef, useState } from "react";
import { Command, Search } from "lucide-react";
import { ToolMiniIcon } from "./MenuIcons";

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  iconKey?: string;
  keywords?: string;
  run: () => void;
}

interface CommandPaletteProps {
  actions: PaletteAction[];
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ actions, onClose }) => {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 18);
    const terms = q.split(/\s+/).filter(Boolean);
    return actions
      .filter((a) => {
        const hay = `${a.label} ${a.category} ${a.keywords ?? ""}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 24);
  }, [actions, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
      return;
    }
    if (e.key === "Enter" && filtered[activeIdx]) {
      e.preventDefault();
      filtered[activeIdx].run();
      onClose();
    }
  };

  return (
    <div className="cmdk-backdrop" onClick={onClose}>
      <div className="cmdk-dialog" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="cmdk-input-row">
          <Search size={16} className="cmdk-search-icon" />
          <input
            ref={inputRef}
            className="cmdk-input"
            placeholder="Search any tool, chart, or workspace command (e.g. Gage R&R, ARIMA, Capability, PDF)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="cmdk-kbd">ESC</span>
        </div>

        <div className="cmdk-list">
          {filtered.length === 0 ? (
            <div className="cmdk-empty">No matching tools found for "{query}".</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={`${item.category}-${item.id}`}
                type="button"
                className={`cmdk-item ${idx === activeIdx ? "active" : ""}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <div className="cmdk-item-left">
                  <span className="menu-icon-slot">
                    <ToolMiniIcon id={item.iconKey ?? item.id} category={item.category} />
                  </span>
                  <span className="cmdk-item-label">{item.label}</span>
                </div>
                <span className="cmdk-cat-pill">{item.category}</span>
              </button>
            ))
          )}
        </div>

        <div className="cmdk-footer">
          <span>
            <Command size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
            Quick Launcher • {actions.length} tools indexed
          </span>
          <span>↑↓ Navigate • ↵ Launch • Esc Close</span>
        </div>
      </div>
    </div>
  );
};
