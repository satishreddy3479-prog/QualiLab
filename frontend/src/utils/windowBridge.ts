import {
  AnalysisToolId,
  OutputItem,
  StudyLockMetadata,
  Worksheet,
  WorksheetToolId,
} from "../types/minitab";
import type { ChartVariation } from "./chartStatsHelper";
import type { GraphBuilderType } from "./graphMenu";
import type { StoredColumnEntry } from "./worksheetStorage";

export interface WorkspaceBridgeSnapshot {
  worksheets: Worksheet[];
  activeWsId: string;
  outputs: OutputItem[];
  pinnedIds: string[];
  reportMeta: {
    reportTitle: string;
    author: string;
    projectNotes: string;
  };
  studyLock: StudyLockMetadata;
  theme: "light" | "dark";
  accentPreset: string;
  calcSeed?: number | null;
}

export type BridgeMessage =
  | {
      id: string;
      type: "SYNC_STATE";
      snapshot: WorkspaceBridgeSnapshot;
    }
  | {
      id: string;
      type: "REQUEST_SYNC";
    }
  | {
      id: string;
      type: "TOOL_RESULT";
      title: string;
      toolId: AnalysisToolId;
      payload: Record<string, unknown>;
      worksheetId?: string;
    }
  | {
      id: string;
      type: "STORE_COLUMNS";
      worksheetId?: string;
      entries: StoredColumnEntry[];
    }
  | {
      id: string;
      type: "UPDATE_WORKSHEET";
      worksheet: Worksheet;
    }
  | {
      id: string;
      type: "ADD_WORKSHEET";
      name: string;
      cols: { name: string; type: "numeric" | "text"; values: unknown[] }[];
    }
  | {
      id: string;
      type: "TOGGLE_PIN";
      outputId: string;
    }
  | {
      id: string;
      type: "REPORT_META_CHANGE";
      meta: { reportTitle: string; author: string; projectNotes: string };
    }
  | {
      id: string;
      type: "STATUS_MSG";
      msg: string;
    }
  | {
      id: string;
      type: "DOCK_TO_MAIN";
      kind: "analysis" | "worksheet-tool" | "graph-builder" | "export";
      toolId?: AnalysisToolId;
      wsToolId?: WorksheetToolId;
      chartType?: GraphBuilderType | null;
      chartVariation?: ChartVariation | null;
    }
  | {
      id: string;
      type: "SET_GRAPH_TYPE";
      windowKey: string;
      chartType: GraphBuilderType;
      chartVariation?: ChartVariation | null;
    }
  | {
      id: string;
      type: "SET_CALC_SEED";
      seed: number | null;
    };

const CHANNEL_NAME = "sixsigma-desktop-sync";
const SNAPSHOT_KEY = "sixsigma_desktop_bridge_snapshot";
const SEEN_MSG_IDS = new Set<string>();

export function makeBridgeMsgId(): string {
  return `msg-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function markSeen(id: string): boolean {
  if (!id) return false;
  if (SEEN_MSG_IDS.has(id)) return true;
  SEEN_MSG_IDS.add(id);
  if (SEEN_MSG_IDS.size > 300) {
    const oldest = SEEN_MSG_IDS.values().next().value;
    if (oldest) SEEN_MSG_IDS.delete(oldest);
  }
  return false;
}

export function saveBridgeSnapshot(snapshot: WorkspaceBridgeSnapshot): void {
  try {
    const raw = JSON.stringify(snapshot);
    localStorage.setItem(SNAPSHOT_KEY, raw);
    void window.pywebview?.api?.update_workspace_snapshot?.(raw);
  } catch {
    // Ignore storage quota or serialization edge cases
  }
}

export async function loadBridgeSnapshot(): Promise<WorkspaceBridgeSnapshot | null> {
  try {
    const pyRaw = await window.pywebview?.api?.get_workspace_snapshot?.();
    if (pyRaw && pyRaw.trim()) {
      return JSON.parse(pyRaw) as WorkspaceBridgeSnapshot;
    }
  } catch {
    // Fallback to localStorage below
  }
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (raw && raw.trim()) {
      return JSON.parse(raw) as WorkspaceBridgeSnapshot;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function postBridgeMessage(
  msg: BridgeMessage,
  direction: "to-main" | "to-children" | "both" = "both"
): void {
  markSeen(msg.id);
  const raw = JSON.stringify(msg);
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(raw);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel restriction
  }
  try {
    if (direction === "to-main" || direction === "both") {
      void window.pywebview?.api?.relay_to_main?.(raw);
    }
    if (direction === "to-children" || direction === "both") {
      void window.pywebview?.api?.relay_to_children?.(raw);
    }
  } catch {
    // Ignore bridge unavailability
  }
}

export function subscribeBridgeMessages(handler: (msg: BridgeMessage) => void): () => void {
  const dispatchRaw = (raw: unknown) => {
    if (typeof raw !== "string" || !raw.trim()) return;
    try {
      const parsed = JSON.parse(raw) as BridgeMessage;
      if (!parsed || typeof parsed.type !== "string" || !parsed.id) return;
      if (markSeen(parsed.id)) return;
      handler(parsed);
    } catch {
      // Ignore malformed payloads
    }
  };

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev) => dispatchRaw(ev.data);
    } catch {
      ch = null;
    }
  }

  const prevHook = window.__sixsigmaOnBridgeMessage;
  window.__sixsigmaOnBridgeMessage = (rawJson: string) => {
    dispatchRaw(rawJson);
    if (prevHook && prevHook !== window.__sixsigmaOnBridgeMessage) {
      prevHook(rawJson);
    }
  };

  return () => {
    if (ch) {
      try {
        ch.close();
      } catch {}
    }
    if (window.__sixsigmaOnBridgeMessage) {
      window.__sixsigmaOnBridgeMessage = prevHook;
    }
  };
}

export async function openToolInSeparateWindow(opts: {
  windowKey: string;
  queryParams: string;
  title: string;
  width?: number;
  height?: number;
  alwaysOnTop?: boolean;
}): Promise<{ opened: boolean; mode: "pywebview" | "browser" | "blocked" }> {
  const openPy = window.pywebview?.api?.open_tool_window;
  if (openPy) {
    try {
      const res = await openPy(
        opts.windowKey,
        opts.queryParams,
        opts.title,
        opts.width ?? 760,
        opts.height ?? 620,
        Boolean(opts.alwaysOnTop)
      );
      if (res?.opened) {
        if (res.reused && opts.windowKey === "graph-builder") {
          const sp = new URLSearchParams(opts.queryParams);
          const ct = sp.get("chart") as GraphBuilderType | null;
          if (ct) {
            postBridgeMessage(
              { id: makeBridgeMsgId(), type: "SET_GRAPH_TYPE", windowKey: opts.windowKey, chartType: ct },
              "to-children"
            );
          }
        }
        return { opened: true, mode: "pywebview" };
      }
    } catch {
      // Fall through to browser popup fallback
    }
  }

  const url = `${window.location.origin}/?${opts.queryParams.replace(/^\?/, "")}`;
  const w = opts.width ?? 760;
  const h = opts.height ?? 620;
  const left = Math.max(40, Math.round(window.screenX + (window.outerWidth - w) / 2));
  const top = Math.max(40, Math.round(window.screenY + (window.outerHeight - h) / 2));
  const features = `popup=yes,width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`;
  const win = window.open(url, `sixsigma_${opts.windowKey.replace(/[^a-zA-Z0-9_]/g, "_")}`, features);
  if (win) {
    try {
      win.focus();
    } catch {}
    return { opened: true, mode: "browser" };
  }
  return { opened: false, mode: "blocked" };
}
