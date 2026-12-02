import React, { useEffect, useState } from "react";
import { ArrowDownLeft, ExternalLink, Layers, Pin } from "lucide-react";
import { AnalysisToolId, CalcToolId, Worksheet, WorksheetToolId } from "../types/minitab";
import { AnalysisDialog } from "./AnalysisDialog";
import { CalcToolDialog } from "./CalcToolDialog";
import { WorksheetToolDialog } from "./WorksheetToolDialog";
import { GraphBuilderDialog } from "./GraphBuilderDialog";
import { ExportDialog } from "./ExportDialog";
import type { GraphBuilderType } from "../utils/graphMenu";
import type { ChartVariation } from "../utils/chartStatsHelper";
import {
  loadBridgeSnapshot,
  makeBridgeMsgId,
  postBridgeMessage,
  subscribeBridgeMessages,
  WorkspaceBridgeSnapshot,
} from "../utils/windowBridge";

const EMPTY_WS: Worksheet = {
  id: "ws-1",
  name: "Worksheet 1",
  columns: [],
};

export const ToolWindowApp: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const popoutKind = params.get("popout") as "analysis" | "worksheet-tool" | "graph-builder" | "export";
  const paramTool = params.get("tool") || "";
  const [graphType, setGraphType] = useState<GraphBuilderType | null>(
    (params.get("chart") as GraphBuilderType | null) || "scatter"
  );
  const [graphVariation, setGraphVariation] = useState<ChartVariation | null>(
    (params.get("var") as ChartVariation | null) || null
  );
  const windowKey = params.get("wkey") || `${popoutKind}:${paramTool || graphType || "main"}`;

  const [snapshot, setSnapshot] = useState<WorkspaceBridgeSnapshot | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(false);
  const [keepOpen, setKeepOpen] = useState<boolean>(popoutKind === "graph-builder");
  const [localMsg, setLocalMsg] = useState<string>("");

  useEffect(() => {
    let active = true;
    void loadBridgeSnapshot().then((loaded) => {
      if (active && loaded) {
        setSnapshot(loaded);
      }
    });
    postBridgeMessage({ id: makeBridgeMsgId(), type: "REQUEST_SYNC" }, "to-main");

    const unsub = subscribeBridgeMessages((msg) => {
      if (msg.type === "SYNC_STATE") {
        setSnapshot(msg.snapshot);
      } else if (msg.type === "SET_GRAPH_TYPE" && msg.windowKey === windowKey) {
        setGraphType(msg.chartType);
        setGraphVariation(msg.chartVariation ?? null);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [windowKey]);

  useEffect(() => {
    if (!snapshot) return;
    document.documentElement.setAttribute("data-theme", snapshot.theme);
    document.documentElement.setAttribute("data-accent", snapshot.accentPreset);
  }, [snapshot?.theme, snapshot?.accentPreset]);

  const worksheets = snapshot?.worksheets ?? [EMPTY_WS];
  const activeWs =
    worksheets.find((w) => w.id === snapshot?.activeWsId) ?? worksheets[0] ?? EMPTY_WS;

  const closeCurrentWindow = () => {
    if (window.pywebview?.api?.close_self) {
      void window.pywebview.api.close_self();
    } else {
      window.close();
    }
  };

  const handleToggleOnTop = async () => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    await window.pywebview?.api?.set_window_on_top?.(next, windowKey);
  };

  const handleDockToMain = () => {
    postBridgeMessage(
      {
        id: makeBridgeMsgId(),
        type: "DOCK_TO_MAIN",
        kind: popoutKind,
        toolId: popoutKind === "analysis" ? (paramTool as AnalysisToolId) : undefined,
        wsToolId: popoutKind === "worksheet-tool" ? (paramTool as WorksheetToolId) : undefined,
        chartType: popoutKind === "graph-builder" ? graphType : undefined,
        chartVariation: popoutKind === "graph-builder" ? graphVariation : undefined,
      },
      "to-main"
    );
    void window.pywebview?.api?.focus_main_window?.();
    setTimeout(closeCurrentWindow, 60);
  };

  if (!snapshot) {
    return (
      <div className="tool-window-shell">
        <div className="empty-state" style={{ margin: 32 }}>
          Connecting to Six Sigma Workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="tool-window-shell">
      <div className="tool-window-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <Layers size={14} style={{ color: "var(--mt-accent)", flexShrink: 0 }} />
          <span style={{ fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>
            Active Sheet:
          </span>
          <span className="badge badge-info" style={{ fontSize: 11 }}>
            {activeWs.name}
          </span>
          {localMsg && (
            <span style={{ fontSize: 11.5, color: "var(--mt-accent)", fontWeight: 600 }}>
              • {localMsg}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {popoutKind !== "export" && (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 11.5,
                color: "var(--mt-muted)",
                cursor: "pointer",
              }}
              title="Keep this Six Sigma tool window open after running an analysis"
            >
              <input
                type="checkbox"
                checked={keepOpen}
                onChange={(e) => setKeepOpen(e.target.checked)}
              />
              Keep Window Open
            </label>
          )}
          {window.pywebview?.api?.set_window_on_top && (
            <button
              type="button"
              className={`tool-btn compact ${alwaysOnTop ? "active-subtle" : ""}`}
              onClick={() => void handleToggleOnTop()}
              title="Pin this window Always on Top of the spreadsheet"
            >
              <Pin size={11} /> {alwaysOnTop ? "Pinned On Top" : "Pin Top"}
            </button>
          )}
          {window.pywebview?.api?.focus_main_window && (
            <button
              type="button"
              className="tool-btn compact"
              onClick={() => void window.pywebview?.api?.focus_main_window?.()}
              title="Bring main Six Sigma Spreadsheet & Chart window to front"
            >
              <ExternalLink size={11} /> Main Window
            </button>
          )}
          <button
            type="button"
            className="tool-btn compact"
            onClick={handleDockToMain}
            title="Move this tool back inside the main Six Sigma window"
          >
            <ArrowDownLeft size={11} /> Dock In App
          </button>
        </div>
      </div>

      <div className="tool-window-content">
        {popoutKind === "analysis" && paramTool && (
          <AnalysisDialog
            toolId={paramTool as AnalysisToolId}
            worksheet={activeWs}
            isPopoutWindow
            onClose={closeCurrentWindow}
            onResult={(title, toolId, payload) => {
              postBridgeMessage(
                {
                  id: makeBridgeMsgId(),
                  type: "TOOL_RESULT",
                  title,
                  toolId,
                  payload,
                  worksheetId: activeWs.id,
                },
                "to-main"
              );
              setLocalMsg(`Sent "${title}" to ${activeWs.name}`);
              if (!keepOpen) closeCurrentWindow();
            }}
            onStoreColumns={(entries) => {
              postBridgeMessage(
                {
                  id: makeBridgeMsgId(),
                  type: "STORE_COLUMNS",
                  worksheetId: activeWs.id,
                  entries,
                },
                "to-main"
              );
            }}
          />
        )}

        {popoutKind === "worksheet-tool" && paramTool && (
          paramTool.startsWith("calc-") ? (
            <CalcToolDialog
              toolId={paramTool as CalcToolId}
              worksheet={activeWs}
              calcSeed={snapshot.calcSeed ?? null}
              readOnly={snapshot.studyLock.locked}
              isPopoutWindow
              onSetCalcSeed={(seed) => {
                postBridgeMessage(
                  { id: makeBridgeMsgId(), type: "SET_CALC_SEED", seed },
                  "to-main"
                );
              }}
              onClose={closeCurrentWindow}
              onUpdateWorksheet={(ws) => {
                postBridgeMessage(
                  { id: makeBridgeMsgId(), type: "UPDATE_WORKSHEET", worksheet: ws },
                  "to-main"
                );
                if (!keepOpen) closeCurrentWindow();
              }}
              onAddOutput={(title, toolId, payload) => {
                postBridgeMessage(
                  {
                    id: makeBridgeMsgId(),
                    type: "TOOL_RESULT",
                    title,
                    toolId,
                    payload,
                    worksheetId: activeWs.id,
                  },
                  "to-main"
                );
                setLocalMsg(`Added "${title}" to ${activeWs.name}`);
                if (!keepOpen) closeCurrentWindow();
              }}
              onStatus={(msg) => {
                setLocalMsg(msg);
                postBridgeMessage({ id: makeBridgeMsgId(), type: "STATUS_MSG", msg }, "to-main");
              }}
            />
          ) : (
            <WorksheetToolDialog
              toolId={paramTool as WorksheetToolId}
              worksheet={activeWs}
              isPopoutWindow
              onClose={closeCurrentWindow}
              onUpdateWorksheet={(ws) => {
                postBridgeMessage(
                  { id: makeBridgeMsgId(), type: "UPDATE_WORKSHEET", worksheet: ws },
                  "to-main"
                );
                if (!keepOpen) closeCurrentWindow();
              }}
              onAddPopulatedWorksheet={(name, cols) => {
                postBridgeMessage(
                  { id: makeBridgeMsgId(), type: "ADD_WORKSHEET", name, cols },
                  "to-main"
                );
                if (!keepOpen) closeCurrentWindow();
              }}
              onStatus={(msg) => {
                setLocalMsg(msg);
                postBridgeMessage({ id: makeBridgeMsgId(), type: "STATUS_MSG", msg }, "to-main");
              }}
            />
          )
        )}

        {popoutKind === "graph-builder" && (
          <GraphBuilderDialog
            isOpen
            isPopoutWindow
            initialType={graphType}
            initialVariation={graphVariation}
            columns={activeWs.columns}
            onClose={closeCurrentWindow}
            onAddOutput={(title, spec) => {
              postBridgeMessage(
                {
                  id: makeBridgeMsgId(),
                  type: "TOOL_RESULT",
                  title,
                  toolId: "graph-builder",
                  payload: spec as unknown as Record<string, unknown>,
                  worksheetId: activeWs.id,
                },
                "to-main"
              );
              setLocalMsg(`Added "${title}" to ${activeWs.name}`);
              if (!keepOpen) closeCurrentWindow();
            }}
          />
        )}

        {popoutKind === "export" && (
          <ExportDialog
            isPopoutWindow
            outputs={snapshot.outputs}
            pinnedIds={snapshot.pinnedIds}
            worksheets={snapshot.worksheets}
            studyLock={snapshot.studyLock}
            reportTitle={snapshot.reportMeta.reportTitle}
            author={snapshot.reportMeta.author}
            projectNotes={snapshot.reportMeta.projectNotes}
            onChangeMetadata={(meta) => {
              postBridgeMessage(
                { id: makeBridgeMsgId(), type: "REPORT_META_CHANGE", meta },
                "to-main"
              );
            }}
            onTogglePin={(id) => {
              postBridgeMessage(
                { id: makeBridgeMsgId(), type: "TOGGLE_PIN", outputId: id },
                "to-main"
              );
            }}
            onClose={closeCurrentWindow}
            onStatus={(msg) => {
              setLocalMsg(msg);
              postBridgeMessage({ id: makeBridgeMsgId(), type: "STATUS_MSG", msg }, "to-main");
            }}
          />
        )}
      </div>
    </div>
  );
};
