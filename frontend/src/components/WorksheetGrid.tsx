import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Lock, Redo2, Undo2 } from "lucide-react";
import { ColumnType, Worksheet, WorksheetColumn, formatColumnBadge } from "../types/minitab";
import { downloadBackendFile } from "../utils/exportReport";
import { ViewportFlyout } from "./ViewportFlyout";
import {
  detectLeadingRowIndexColumn,
  formatSelectionAsTsv,
  inferColumnTypeStrict,
  parseClipboardGrid,
  sanitizePastedCell,
  shouldTreatFirstRowAsHeader,
} from "../utils/clipboard";

interface CellCoord {
  c: number;
  r: number;
}

interface PasteBannerState {
  prevWs: Worksheet;
  rawText: string;
  startCol: number;
  startRow: number;
  strippedIndex: boolean;
}

type ContextMenuState =
  | { kind: "col"; colIdx: number; x: number; y: number }
  | { kind: "row"; rowIdx: number; x: number; y: number }
  | { kind: "tab"; wsId: string; wsIdx: number; x: number; y: number };

function countPopulatedRowsAndCols(ws: Worksheet): { rows: number; cols: number } {
  let maxRow = 0;
  for (const col of ws.columns) {
    let end = col.values.length;
    while (end > 0 && (col.values[end - 1] ?? "").trim() === "") {
      end -= 1;
    }
    if (end > maxRow) maxRow = end;
  }
  return { rows: maxRow, cols: ws.columns.length };
}

function computeColumnSparkline(values: string[]): {
  bins: number[];
  n: number;
  mean: number;
  min: number;
  max: number;
} | null {
  const nums: number[] = [];
  const step = Math.max(1, Math.floor(values.length / 1500));
  for (let i = 0; i < values.length; i += step) {
    const raw = (values[i] ?? "").trim();
    if (raw === "" || raw === "*") continue;
    const v = Number(raw);
    if (Number.isFinite(v)) nums.push(v);
  }
  if (nums.length < 2) return null;
  let min = nums[0];
  let max = nums[0];
  let sum = 0;
  for (const v of nums) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  const nBins = 9;
  const bins = Array(nBins).fill(0);
  if (max === min) {
    bins[Math.floor(nBins / 2)] = nums.length;
  } else {
    const span = max - min;
    for (const v of nums) {
      const idx = Math.min(nBins - 1, Math.floor(((v - min) / span) * nBins));
      bins[idx] += 1;
    }
  }
  return { bins, n: nums.length, mean: sum / nums.length, min, max };
}

const HeaderSparkline: React.FC<{ col: WorksheetColumn }> = React.memo(({ col }) => {
  const stats = useMemo(() => {
    if (col.type !== "numeric") return null;
    return computeColumnSparkline(col.values);
  }, [col.type, col.values]);

  if (!stats) return null;
  const maxCount = Math.max(...stats.bins, 1);
  return (
    <div
      className="ws-spark-wrap"
      title={`N≈${stats.n} | Mean=${stats.mean.toPrecision(4)} | Range=[${stats.min.toPrecision(4)}, ${stats.max.toPrecision(4)}]`}
    >
      <svg width="38" height="13" viewBox="0 0 38 13" style={{ display: "block" }}>
        {stats.bins.map((cnt, i) => {
          const h = Math.max(1.5, (cnt / maxCount) * 11);
          return (
            <rect
              key={i}
              x={i * 4.2 + 0.4}
              y={12.5 - h}
              width={3.2}
              height={h}
              rx={0.7}
              fill="var(--mt-accent)"
              opacity={0.8}
            />
          );
        })}
      </svg>
    </div>
  );
});

function reindexColumnIds(cols: WorksheetColumn[]): WorksheetColumn[] {
  return cols.map((c, idx) => ({ ...c, id: `C${idx + 1}` }));
}

function generateFillSequence(seed: string[], targetLen: number): string[] {
  if (seed.length === 0 || targetLen <= 0) return Array(targetLen).fill("");
  const cleaned = seed.map((v) => v.trim());

  // Arithmetic numeric progression?
  const nums = cleaned.map((v) => (v !== "" && v !== "*" && Number.isFinite(Number(v)) ? Number(v) : null));
  if (nums.every((v): v is number => v !== null)) {
    const step = nums.length >= 2 ? nums[1] - nums[0] : 0;
    const isLinear =
      nums.length < 3 ||
      nums.every((v, idx) => idx === 0 || Math.abs(v - nums[idx - 1] - step) < 1e-9);
    if (isLinear) {
      return Array.from({ length: targetLen }, (_, idx) => {
        const val = nums[0] + idx * step;
        return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(8)));
      });
    }
  }

  // ISO Date progression (YYYY-MM-DD)?
  if (cleaned.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))) {
    const dates = cleaned.map((v) => Date.parse(`${v}T00:00:00Z`));
    const dayMs = 86_400_000;
    const stepDays = dates.length >= 2 ? Math.round((dates[1] - dates[0]) / dayMs) : 1;
    return Array.from({ length: targetLen }, (_, idx) => {
      const d = new Date(dates[0] + idx * stepDays * dayMs);
      return d.toISOString().slice(0, 10);
    });
  }

  // Fallback: cycle seed strings
  return Array.from({ length: targetLen }, (_, idx) => seed[idx % seed.length]);
}

function formatCellDisplay(
  raw: string,
  colType: ColumnType,
  decimals?: number,
  displayFormat?: string
): string {
  if (colType !== "numeric") return raw;
  const s = raw.trim();
  if (s === "" || s === "*") return raw;
  const num = Number(s);
  if (!Number.isFinite(num)) return raw;
  if (displayFormat === "currency") return "$" + num.toFixed(decimals ?? 2);
  if (displayFormat === "percentage") return (num * 100).toFixed(decimals ?? 1) + "%";
  if (displayFormat === "exponential") return num.toExponential(decimals ?? 3);
  if (displayFormat === "integer") return Math.round(num).toString();
  if (decimals === undefined) return raw;
  return num.toFixed(decimals);
}

export const WorksheetGrid: React.FC<{
  worksheets: Worksheet[];
  activeWorksheetId: string;
  canUndo?: boolean;
  canRedo?: boolean;
  readOnly?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onSelectWorksheet: (id: string) => void;
  onAddWorksheet: () => void;
  onUpdateWorksheet: (ws: Worksheet, recordHistory?: boolean) => void;
  onRenameWorksheet?: (id: string, name: string) => void;
  onDuplicateWorksheet?: (id: string) => void;
  onMoveWorksheet?: (id: string, direction: "left" | "right") => void;
  onDeleteWorksheet?: (id: string) => void;
  onStatus?: (msg: string) => void;
}> = ({
  worksheets,
  activeWorksheetId,
  canUndo = false,
  canRedo = false,
  readOnly = false,
  onUndo,
  onRedo,
  onSelectWorksheet,
  onAddWorksheet,
  onUpdateWorksheet,
  onRenameWorksheet,
  onDuplicateWorksheet,
  onMoveWorksheet,
  onDeleteWorksheet,
  onStatus,
}) => {
  const activeWs = worksheets.find((w) => w.id === activeWorksheetId) ?? worksheets[0];
  const activeWsIdx = Math.max(0, worksheets.findIndex((w) => w.id === activeWs.id));
  const [selectedColIdx, setSelectedColIdx] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<CellCoord | null>({ c: 0, r: 0 });
  const [focusCell, setFocusCell] = useState<CellCoord | null>({ c: 0, r: 0 });
  const [editingCell, setEditingCell] = useState<CellCoord | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [isDraggingSelect, setIsDraggingSelect] = useState<boolean>(false);
  const [fillTargetRow, setFillTargetRow] = useState<number | null>(null);
  const [pasteBanner, setPasteBanner] = useState<PasteBannerState | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [entryDirection, setEntryDirection] = useState<"down" | "right">("down");
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [showAllSheets, setShowAllSheets] = useState<boolean>(false);
  const [sheetSearch, setSheetSearch] = useState<string>("");

  const editInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const lastDragClientRef = useRef<{ x: number; y: number } | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const rowCount = Math.max(25, ...activeWs.columns.map((c) => c.values.length));
  const colCount = activeWs.columns.length;
  const frozenCols = Math.min(activeWs.frozenCols ?? 0, Math.max(0, colCount - 1));

  const getColWidth = (id: string) => activeWs.colWidths?.[id] ?? 132;

  const colOffsets = useMemo(() => {
    const offsets: number[] = [48]; // row number column = 48px
    let acc = 48;
    for (let c = 0; c < colCount; c += 1) {
      acc += getColWidth(activeWs.columns[c].id);
      offsets.push(acc);
    }
    return offsets;
  }, [activeWs.columns, activeWs.colWidths, colCount]);

  const frozenLeftOffsets = useMemo(() => colOffsets.slice(0, colCount), [colOffsets, colCount]);
  const frozenWidth = frozenCols > 0 ? colOffsets[frozenCols] : 48;

  const selBounds = useMemo(() => {
    if (!anchor || !focusCell) return null;
    return {
      minCol: Math.max(0, Math.min(anchor.c, focusCell.c)),
      maxCol: Math.min(colCount - 1, Math.max(anchor.c, focusCell.c)),
      minRow: Math.max(-1, Math.min(anchor.r, focusCell.r)),
      maxRow: Math.min(rowCount - 1, Math.max(anchor.r, focusCell.r)),
    };
  }, [anchor, focusCell, colCount, rowCount]);

  // Real-time Summary Stats Bar when >= 2 cells highlighted
  const selectionStats = useMemo(() => {
    if (!selBounds || selBounds.maxRow < 0) return null;
    const dataMinRow = Math.max(0, selBounds.minRow);
    const totalCells =
      (selBounds.maxCol - selBounds.minCol + 1) * (selBounds.maxRow - dataMinRow + 1);
    if (totalCells < 2) return null;

    const nums: number[] = [];
    let nonEmptyCount = 0;
    for (let c = selBounds.minCol; c <= selBounds.maxCol; c += 1) {
      const col = activeWs.columns[c];
      if (!col) continue;
      for (let r = dataMinRow; r <= selBounds.maxRow; r += 1) {
        const raw = (col.values[r] ?? "").trim();
        if (raw !== "") nonEmptyCount += 1;
        if (raw !== "" && raw !== "*" && Number.isFinite(Number(raw))) {
          nums.push(Number(raw));
        }
      }
    }
    if (nums.length < 2) {
      return { count: totalCells, nonEmptyCount, numericCount: nums.length, sum: null, mean: null, min: null, max: null };
    }
    let sum = 0;
    let min = nums[0];
    let max = nums[0];
    for (const v of nums) {
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return {
      count: totalCells,
      nonEmptyCount,
      numericCount: nums.length,
      sum,
      mean: sum / nums.length,
      min,
      max,
    };
  }, [selBounds, activeWs.columns]);

  useEffect(() => {
    if (editingCell) {
      editInputRef.current?.focus();
    }
  }, [editingCell]);

  useEffect(() => {
    if (renamingTabId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingTabId]);

  useEffect(() => {
    tabRefs.current[activeWs.id]?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
  }, [activeWs.id]);

  useEffect(() => {
    const closeMenus = () => {
      setCtxMenu(null);
      setShowAllSheets(false);
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, []);

  const cellFromClientPoint = (clientX: number, clientY: number): CellCoord | null => {
    const scroller = gridScrollRef.current;
    if (!scroller || colCount <= 0 || rowCount <= 0) return null;
    const rect = scroller.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;

    let r: number;
    if (relY > 28 && relY <= 56 && anchor?.r === -1) {
      r = -1;
    } else if (relY <= 56) {
      r = Math.max(0, Math.floor(scroller.scrollTop / 28));
    } else {
      const tableY = relY - 56 + scroller.scrollTop;
      r = Math.max(0, Math.min(rowCount - 1, Math.floor(tableY / 28)));
    }

    let c = colCount - 1;
    if (relX <= 48) {
      c = 0;
    } else if (frozenCols > 0 && relX < frozenWidth) {
      for (let i = 0; i < frozenCols; i += 1) {
        if (relX < colOffsets[i + 1]) {
          c = i;
          break;
        }
      }
    } else {
      const tableX = relX + scroller.scrollLeft;
      if (tableX < colOffsets[0]) {
        c = 0;
      } else {
        for (let i = 0; i < colCount; i += 1) {
          if (tableX < colOffsets[i + 1]) {
            c = i;
            break;
          }
        }
      }
    }
    return { c, r };
  };

  const scrollCellIntoView = (c: number, r: number) => {
    const scroller = gridScrollRef.current;
    if (!scroller || colCount <= 0 || rowCount <= 0) return;
    if (r >= 0) {
      const ROW_H = 28;
      const HEADER_H = 56;
      const cellTop = HEADER_H + r * ROW_H;
      const cellBottom = cellTop + ROW_H;
      const viewTop = scroller.scrollTop + HEADER_H;
      const viewBottom = scroller.scrollTop + scroller.clientHeight;
      if (cellTop < viewTop) {
        scroller.scrollTop = Math.max(0, cellTop - HEADER_H);
      } else if (cellBottom > viewBottom) {
        scroller.scrollTop = Math.max(0, cellBottom - scroller.clientHeight);
      }
    }

    if (c >= frozenCols) {
      const cellLeft = colOffsets[c];
      const cellRight = colOffsets[c + 1];
      const viewLeft = scroller.scrollLeft + frozenWidth;
      const viewRight = scroller.scrollLeft + scroller.clientWidth;
      if (cellLeft < viewLeft) {
        scroller.scrollLeft = Math.max(0, cellLeft - frozenWidth);
      } else if (cellRight > viewRight) {
        scroller.scrollLeft = Math.max(0, cellRight - scroller.clientWidth);
      }
    }
  };

  const commitFillToRow = (targetRow: number) => {
    if (!selBounds || selBounds.maxRow < 0 || targetRow <= selBounds.maxRow) return;
    const minDataRow = Math.max(0, selBounds.minRow);
    const cols = activeWs.columns.map((col, idx) => {
      if (idx < selBounds.minCol || idx > selBounds.maxCol) return col;
      const seed: string[] = [];
      for (let r = minDataRow; r <= selBounds.maxRow; r += 1) {
        seed.push(col.values[r] ?? "");
      }
      const fillLen = targetRow - minDataRow + 1;
      const filled = generateFillSequence(seed, fillLen);
      const nextVals = [...col.values];
      while (nextVals.length <= targetRow) nextVals.push("");
      for (let offset = 0; offset < filled.length; offset += 1) {
        nextVals[minDataRow + offset] = filled[offset];
      }
      return { ...col, values: nextVals, type: inferColumnTypeStrict(nextVals) };
    });
    onUpdateWorksheet({ ...activeWs, columns: cols }, true);
    setFocusCell({ c: selBounds.maxCol, r: targetRow });
    onStatus?.(`Filled range down to Row ${targetRow + 1}.`);
  };

  useEffect(() => {
    const onMouseUp = () => {
      lastDragClientRef.current = null;
      if (isDraggingSelect) setIsDraggingSelect(false);
      if (fillTargetRow !== null && selBounds) {
        if (fillTargetRow > selBounds.maxRow) {
          commitFillToRow(fillTargetRow);
        }
        setFillTargetRow(null);
      }
    };
    window.addEventListener("mouseup", onMouseUp);
    return () => window.removeEventListener("mouseup", onMouseUp);
  }, [isDraggingSelect, fillTargetRow, selBounds, activeWs, onUpdateWorksheet, onStatus]);

  useEffect(() => {
    if (!isDraggingSelect && fillTargetRow === null) return;

    const updateHit = (clientX: number, clientY: number) => {
      const hit = cellFromClientPoint(clientX, clientY);
      if (!hit) return;
      if (isDraggingSelect) {
        setFocusCell(hit);
      } else if (fillTargetRow !== null) {
        setFillTargetRow(hit.r);
      }
    };

    const onMouseMove = (ev: MouseEvent) => {
      lastDragClientRef.current = { x: ev.clientX, y: ev.clientY };
      updateHit(ev.clientX, ev.clientY);
    };

    let rafId = 0;
    const tickAutoScroll = () => {
      const scroller = gridScrollRef.current;
      const pt = lastDragClientRef.current;
      if (scroller && pt) {
        const rect = scroller.getBoundingClientRect();
        let dx = 0;
        let dy = 0;
        const topEdge = rect.top + 68;
        const bottomEdge = rect.bottom - 20;
        const leftEdge = rect.left + frozenWidth + 12;
        const rightEdge = rect.right - 20;

        if (pt.y < topEdge && scroller.scrollTop > 0) {
          dy = -Math.min(32, Math.max(4, Math.ceil((topEdge - pt.y) * 0.35)));
        } else if (pt.y > bottomEdge && scroller.scrollTop < scroller.scrollHeight - scroller.clientHeight) {
          dy = Math.min(32, Math.max(4, Math.ceil((pt.y - bottomEdge) * 0.35)));
        }

        if (pt.x < leftEdge && scroller.scrollLeft > 0) {
          dx = -Math.min(32, Math.max(4, Math.ceil((leftEdge - pt.x) * 0.35)));
        } else if (pt.x > rightEdge && scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth) {
          dx = Math.min(32, Math.max(4, Math.ceil((pt.x - rightEdge) * 0.35)));
        }

        if (dx !== 0 || dy !== 0) {
          if (dy !== 0) scroller.scrollTop += dy;
          if (dx !== 0) scroller.scrollLeft += dx;
          updateHit(pt.x, pt.y);
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    window.addEventListener("mousemove", onMouseMove);
    rafId = window.requestAnimationFrame(tickAutoScroll);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [isDraggingSelect, fillTargetRow !== null, colOffsets, frozenCols, frozenWidth, colCount, rowCount]);

  const startResizeCol = (e: React.MouseEvent, colId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = getColWidth(colId);
    const onMove = (ev: MouseEvent) => {
      const nextW = Math.min(380, Math.max(82, startW + (ev.clientX - startX)));
      onUpdateWorksheet(
        {
          ...activeWs,
          colWidths: { ...(activeWs.colWidths ?? {}), [colId]: nextW },
        },
        false
      );
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const guardReadOnly = (): boolean => {
    if (!readOnly) return false;
    onStatus?.("Study is locked (Read-Only). Unlock via Study Sign-Off to edit.");
    return true;
  };

  const beginEdit = (c: number, r: number, initialChar?: string) => {
    if (guardReadOnly()) return;
    const curVal =
      r === -1
        ? (activeWs.columns[c]?.name ?? "")
        : (activeWs.columns[c]?.values[r] ?? "");
    setEditingCell({ c, r });
    setEditDraft(initialChar !== undefined ? initialChar : curVal);
  };

  const commitEdit = (moveDir?: "down" | "up" | "right" | "left") => {
    if (!editingCell) return;
    const { c, r } = editingCell;
    if (r === -1) {
      const nextName = editDraft.replace(/[\r\n\t]+/g, " ").trim();
      const prevName = activeWs.columns[c]?.name ?? "";
      if (nextName !== prevName) {
        updateColName(c, nextName);
      }
    } else {
      const sanitized = sanitizePastedCell(editDraft);
      const prevVal = activeWs.columns[c]?.values[r] ?? "";
      if (sanitized !== prevVal) {
        const cols = activeWs.columns.map((col, idx) => {
          if (idx !== c) return col;
          const nextVals = [...col.values];
          while (nextVals.length <= r) nextVals.push("");
          nextVals[r] = sanitized;
          return { ...col, values: nextVals, type: inferColumnTypeStrict(nextVals) };
        });
        onUpdateWorksheet({ ...activeWs, columns: cols }, true);
      }
    }
    setEditingCell(null);
    if (moveDir) {
      const dc = moveDir === "right" ? 1 : moveDir === "left" ? -1 : 0;
      const dr = moveDir === "down" ? 1 : moveDir === "up" ? -1 : 0;
      const nc = Math.max(0, Math.min(colCount - 1, c + dc));
      const nr = Math.max(-1, Math.min(rowCount - 1, r + dr));
      setAnchor({ c: nc, r: nr });
      setFocusCell({ c: nc, r: nr });
      setSelectedColIdx(nc);
      scrollCellIntoView(nc, nr);
      gridContainerRef.current?.focus();
    }
  };

  const clearSelectedRange = () => {
    if (guardReadOnly()) return;
    if (!selBounds) return;
    const cols = activeWs.columns.map((col, cIdx) => {
      if (cIdx < selBounds.minCol || cIdx > selBounds.maxCol) return col;
      const nextName = selBounds.minRow === -1 ? "" : col.name;
      const nextVals = [...col.values];
      const dataStart = Math.max(0, selBounds.minRow);
      for (let r = dataStart; r <= selBounds.maxRow; r += 1) {
        if (r < nextVals.length) nextVals[r] = "";
      }
      return { ...col, name: nextName, values: nextVals, type: inferColumnTypeStrict(nextVals) };
    });
    onUpdateWorksheet({ ...activeWs, columns: cols }, true);
    onStatus?.("Cleared selected cells.");
  };

  const writeClipboardTsv = async (includeHeaders: boolean) => {
    if (!selBounds) return;
    let tsv = "";
    if (selBounds.minRow === -1) {
      const sliceCols = activeWs.columns.slice(selBounds.minCol, selBounds.maxCol + 1);
      const nameLine = sliceCols.map((c) => c.name).join("\t");
      if (selBounds.maxRow < 0) {
        tsv = nameLine;
      } else {
        const body = formatSelectionAsTsv(
          activeWs.columns,
          selBounds.minCol,
          selBounds.maxCol,
          0,
          selBounds.maxRow,
          false
        );
        tsv = body ? `${nameLine}\n${body}` : nameLine;
      }
    } else {
      tsv = formatSelectionAsTsv(
        activeWs.columns,
        selBounds.minCol,
        selBounds.maxCol,
        selBounds.minRow,
        selBounds.maxRow,
        includeHeaders
      );
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tsv);
      } else {
        const ta = document.createElement("textarea");
        ta.value = tsv;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      onStatus?.(
        includeHeaders
          ? "Copied selected range with headers to clipboard."
          : "Copied selected range to clipboard."
      );
    } catch {
      onStatus?.("Unable to write to clipboard.");
    }
  };

  const applyPastedText = (
    rawText: string,
    startCol: number,
    startRow: number,
    forceKeepRow1AsData = false,
    baseWs: Worksheet = activeWs
  ) => {
    if (guardReadOnly()) return;
    let pastedRows = parseClipboardGrid(rawText);
    if (pastedRows.length === 0) return;

    const existingHeaders = baseWs.columns.slice(startCol).map((c) => c.name);
    const firstRowIsHeader = forceKeepRow1AsData
      ? false
      : startRow === -1
        ? true
        : shouldTreatFirstRowAsHeader(pastedRows, startRow, existingHeaders);

    const strippedIndex = detectLeadingRowIndexColumn(pastedRows, firstRowIsHeader);
    if (strippedIndex) {
      pastedRows = pastedRows.map((row) => row.slice(1));
    }

    const neededCols = startCol + Math.max(...pastedRows.map((r) => r.length));
    const cols: WorksheetColumn[] = baseWs.columns.map((c) => ({
      ...c,
      values: [...c.values],
    }));
    while (cols.length < neededCols) {
      const nextNum = cols.length + 1;
      cols.push({ id: `C${nextNum}`, name: "", type: "numeric", values: [] });
    }

    const dataStartOffset = firstRowIsHeader ? 1 : 0;
    const targetDataStartRow = startRow <= 0 ? 0 : startRow;

    if (firstRowIsHeader) {
      pastedRows[0].forEach((cellVal, cOffset) => {
        const cIdx = startCol + cOffset;
        const clean = cellVal.trim();
        if (clean !== "") cols[cIdx].name = clean;
      });
    }

    for (let rOffset = dataStartOffset; rOffset < pastedRows.length; rOffset += 1) {
      const rowCells = pastedRows[rOffset];
      const targetRow = targetDataStartRow + (rOffset - dataStartOffset);
      rowCells.forEach((cellVal, cOffset) => {
        const cIdx = startCol + cOffset;
        while (cols[cIdx].values.length <= targetRow) cols[cIdx].values.push("");
        cols[cIdx].values[targetRow] = sanitizePastedCell(cellVal);
      });
    }

    const updated = cols.map((col) => ({
      ...col,
      type: inferColumnTypeStrict(col.values),
    }));

    const snapshotBefore = baseWs;
    onUpdateWorksheet({ ...baseWs, columns: updated }, true);
    setEditingCell(null);

    if (firstRowIsHeader && startRow === 0 && !forceKeepRow1AsData) {
      setPasteBanner({
        prevWs: snapshotBefore,
        rawText,
        startCol,
        startRow,
        strippedIndex,
      });
    } else {
      setPasteBanner(null);
    }

    onStatus?.(
      `Pasted ${pastedRows.length - dataStartOffset} row(s)${firstRowIsHeader ? " with auto-headers" : ""}${strippedIndex ? " (stripped Excel index column)" : ""}.`
    );
  };

  const handlePasteEvent = (
    e: React.ClipboardEvent<HTMLElement>,
    startCol: number,
    startRow: number
  ) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    if (
      editingCell &&
      !text.includes("\t") &&
      !text.includes("\n") &&
      !text.includes("\r")
    ) {
      return;
    }
    e.preventDefault();
    applyPastedText(text, startCol, startRow, false, activeWs);
  };

  const isCellNonEmpty = (c: number, r: number): boolean =>
    r === -1
      ? (activeWs.columns[c]?.name ?? "").trim() !== ""
      : (activeWs.columns[c]?.values[r] ?? "").trim() !== "";

  const findCtrlJumpTarget = (startC: number, startR: number, dc: number, dr: number): CellCoord => {
    if (dr !== 0) {
      const nextR = startR + dr;
      if (nextR < -1 || nextR >= rowCount) return { c: startC, r: startR };
      if (isCellNonEmpty(startC, startR) && isCellNonEmpty(startC, nextR)) {
        let r = nextR;
        while (r + dr >= -1 && r + dr < rowCount && isCellNonEmpty(startC, r + dr)) {
          r += dr;
        }
        return { c: startC, r };
      }
      let r = nextR;
      while (r >= -1 && r < rowCount && !isCellNonEmpty(startC, r)) {
        r += dr;
      }
      if (r < -1) return { c: startC, r: -1 };
      if (r >= rowCount) return { c: startC, r: rowCount - 1 };
      return { c: startC, r };
    }
    if (dc !== 0) {
      const nextC = startC + dc;
      if (nextC < 0 || nextC >= colCount) return { c: startC, r: startR };
      if (isCellNonEmpty(startC, startR) && isCellNonEmpty(nextC, startR)) {
        let c = nextC;
        while (c + dc >= 0 && c + dc < colCount && isCellNonEmpty(c + dc, startR)) {
          c += dc;
        }
        return { c, r: startR };
      }
      let c = nextC;
      while (c >= 0 && c < colCount && !isCellNonEmpty(c, startR)) {
        c += dc;
      }
      if (c < 0) return { c: 0, r: startR };
      if (c >= colCount) return { c: colCount - 1, r: startR };
      return { c, r: startR };
    }
    return { c: startC, r: startR };
  };

  const findPopulatedBounds = (): { maxCol: number; maxRow: number } => {
    let maxCol = 0;
    let maxRow = 0;
    let found = false;
    activeWs.columns.forEach((col, cIdx) => {
      for (let r = col.values.length - 1; r >= 0; r -= 1) {
        if ((col.values[r] ?? "").trim() !== "") {
          found = true;
          if (cIdx > maxCol) maxCol = cIdx;
          if (r > maxRow) maxRow = r;
          break;
        }
      }
    });
    return found ? { maxCol, maxRow } : { maxCol: Math.max(0, colCount - 1), maxRow: Math.max(0, rowCount - 1) };
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingCell) return; // handled by active input

    // Undo / Redo
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      if (guardReadOnly()) return;
      onUndo?.();
      return;
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))
    ) {
      e.preventDefault();
      if (guardReadOnly()) return;
      onRedo?.();
      return;
    }

    // Copy (Ctrl+C / Ctrl+Shift+C) & Cut (Ctrl+X)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      e.preventDefault();
      void writeClipboardTsv(e.shiftKey);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
      e.preventDefault();
      if (guardReadOnly()) return;
      void writeClipboardTsv(false);
      clearSelectedRange();
      return;
    }

    // Select All (Ctrl+A): first press selects populated region, second press selects full sheet
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      const pop = findPopulatedBounds();
      const alreadyPopSelected =
        selBounds &&
        selBounds.minCol === 0 &&
        selBounds.minRow === 0 &&
        selBounds.maxCol === pop.maxCol &&
        selBounds.maxRow === pop.maxRow;
      setAnchor({ c: 0, r: 0 });
      if (alreadyPopSelected) {
        setFocusCell({ c: Math.max(0, colCount - 1), r: Math.max(0, rowCount - 1) });
      } else {
        setFocusCell({ c: pop.maxCol, r: pop.maxRow });
      }
      return;
    }

    if (!focusCell) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      clearSelectedRange();
      return;
    }

    if (e.key === "F2") {
      e.preventDefault();
      beginEdit(focusCell.c, focusCell.r);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (entryDirection === "right") {
        const nc = Math.max(0, Math.min(colCount - 1, focusCell.c + (e.shiftKey ? -1 : 1)));
        setAnchor({ c: nc, r: focusCell.r });
        setFocusCell({ c: nc, r: focusCell.r });
        scrollCellIntoView(nc, focusCell.r);
      } else {
        const nr = Math.max(-1, Math.min(rowCount - 1, focusCell.r + (e.shiftKey ? -1 : 1)));
        setAnchor({ c: focusCell.c, r: nr });
        setFocusCell({ c: focusCell.c, r: nr });
        scrollCellIntoView(focusCell.c, nr);
      }
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const nc = Math.max(0, Math.min(colCount - 1, focusCell.c + (e.shiftKey ? -1 : 1)));
      setAnchor({ c: nc, r: focusCell.r });
      setFocusCell({ c: nc, r: focusCell.r });
      scrollCellIntoView(nc, focusCell.r);
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      const dc = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const dr = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      const target =
        e.ctrlKey || e.metaKey
          ? findCtrlJumpTarget(focusCell.c, focusCell.r, dc, dr)
          : {
              c: Math.max(0, Math.min(colCount - 1, focusCell.c + dc)),
              r: Math.max(-1, Math.min(rowCount - 1, focusCell.r + dr)),
            };
      setFocusCell(target);
      setSelectedColIdx(target.c);
      if (!e.shiftKey) {
        setAnchor(target);
      }
      scrollCellIntoView(target.c, target.r);
      return;
    }

    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      let target: CellCoord;
      if (e.key === "Home") {
        target = e.ctrlKey || e.metaKey ? { c: 0, r: 0 } : { c: 0, r: focusCell.r };
      } else if (e.ctrlKey || e.metaKey) {
        const pop = findPopulatedBounds();
        target = { c: pop.maxCol, r: pop.maxRow };
      } else {
        let lastPopC = 0;
        for (let c = colCount - 1; c >= 0; c -= 1) {
          if (isCellNonEmpty(c, focusCell.r)) {
            lastPopC = c;
            break;
          }
        }
        target = { c: lastPopC, r: focusCell.r };
      }
      setFocusCell(target);
      if (!e.shiftKey) {
        setAnchor(target);
      }
      scrollCellIntoView(target.c, target.r);
      return;
    }

    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const viewRows = Math.max(
        5,
        Math.floor(((gridScrollRef.current?.clientHeight ?? 340) - 56) / 28) - 1
      );
      const delta = e.key === "PageDown" ? viewRows : -viewRows;
      const nr = Math.max(0, Math.min(rowCount - 1, focusCell.r + delta));
      const target = { c: focusCell.c, r: nr };
      setFocusCell(target);
      if (!e.shiftKey) {
        setAnchor(target);
      }
      scrollCellIntoView(target.c, target.r);
      return;
    }

    // Printable char -> start editing cell immediately
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      beginEdit(focusCell.c, focusCell.r, e.key);
    }
  };

  // Column & Row Context Menu Mutations
  const insertColumnAt = (index: number) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    const nextCols = [...activeWs.columns];
    nextCols.splice(index, 0, { id: "C?", name: "", type: "numeric", values: Array(25).fill("") });
    onUpdateWorksheet({ ...activeWs, columns: reindexColumnIds(nextCols) }, true);
    setCtxMenu(null);
  };

  const deleteColumnAt = (index: number) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    if (activeWs.columns.length <= 1) {
      onStatus?.("Cannot delete the last remaining column.");
      setCtxMenu(null);
      return;
    }
    const nextCols = activeWs.columns.filter((_, i) => i !== index);
    onUpdateWorksheet({ ...activeWs, columns: reindexColumnIds(nextCols) }, true);
    setCtxMenu(null);
  };

  const clearColumnAt = (index: number) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    const nextCols = activeWs.columns.map((c, i) =>
      i === index ? { ...c, values: Array(25).fill(""), type: "numeric" as ColumnType } : c
    );
    onUpdateWorksheet({ ...activeWs, columns: nextCols }, true);
    setCtxMenu(null);
  };

  const setColDecimalsAt = (colId: string, dec: number | undefined) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    const next = { ...(activeWs.colDecimals ?? {}) };
    if (dec === undefined) delete next[colId];
    else next[colId] = dec;
    onUpdateWorksheet({ ...activeWs, colDecimals: next }, true);
    setCtxMenu(null);
  };

  const insertRowAt = (rowIdx: number) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    const nextCols = activeWs.columns.map((c) => {
      const vals = [...c.values];
      while (vals.length < rowIdx) vals.push("");
      vals.splice(rowIdx, 0, "");
      return { ...c, values: vals };
    });
    onUpdateWorksheet({ ...activeWs, columns: nextCols }, true);
    setCtxMenu(null);
  };

  const deleteSelectedRows = (fallbackRow: number) => {
    if (guardReadOnly()) {
      setCtxMenu(null);
      return;
    }
    const rMin = selBounds ? selBounds.minRow : fallbackRow;
    const rMax = selBounds ? selBounds.maxRow : fallbackRow;
    const nextCols = activeWs.columns.map((c) => {
      const vals = c.values.filter((_, idx) => idx < rMin || idx > rMax);
      return { ...c, values: vals, type: inferColumnTypeStrict(vals) };
    });
    onUpdateWorksheet({ ...activeWs, columns: nextCols }, true);
    setCtxMenu(null);
  };

  const updateColName = (colIdx: number, name: string) => {
    if (guardReadOnly()) return;
    const cols = activeWs.columns.map((col, idx) => (idx === colIdx ? { ...col, name } : col));
    onUpdateWorksheet({ ...activeWs, columns: cols }, true);
  };

  const updateColType = (colIdx: number, type: ColumnType) => {
    if (guardReadOnly()) return;
    const cols = activeWs.columns.map((col, idx) => (idx === colIdx ? { ...col, type } : col));
    onUpdateWorksheet({ ...activeWs, columns: cols }, true);
  };

  const handleExportWs = async (fmt: "xlsx" | "csv") => {
    try {
      const res = await downloadBackendFile(
        "/api/export/worksheet",
        { worksheet_name: activeWs.name, format: fmt, columns: activeWs.columns },
        `${activeWs.name.replace(/[^a-z0-9_-]+/gi, "_")}.${fmt}`
      );
      onStatus?.(res.saved ? `Saved ${activeWs.name} to ${res.path}` : "Export cancelled.");
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : "Worksheet export failed.");
    }
  };

  return (
    <div
      className="worksheet-pane"
      ref={gridContainerRef}
      tabIndex={0}
      onKeyDown={handleGridKeyDown}
      onPaste={(e) => {
        if (document.activeElement?.tagName === "INPUT") return;
        const c = focusCell?.c ?? 0;
        const r = focusCell?.r ?? 0;
        handlePasteEvent(e, c, r);
      }}
    >
      <div className="pane-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span>Data — {activeWs.name}</span>
          {readOnly && (
            <span
              className="sel-stat-pill"
              style={{
                background: "rgba(245, 158, 11, 0.14)",
                borderColor: "rgba(217, 119, 6, 0.45)",
                color: "#b45309",
                fontWeight: 600,
              }}
              title="This study is finalized and locked as Read-Only for IATF/PPAP traceability."
            >
              <Lock size={10} style={{ marginRight: 4, verticalAlign: "-1px" }} />
              LOCKED (READ-ONLY)
            </span>
          )}
          {frozenCols > 0 && (
            <button
              className="tool-btn compact"
              disabled={readOnly}
              title={readOnly ? "Locked (Read-Only)" : "Unfreeze locked columns"}
              onClick={() => {
                if (guardReadOnly()) return;
                onUpdateWorksheet({ ...activeWs, frozenCols: 0 }, true);
              }}
            >
              <Lock size={10} /> Frozen: C1{frozenCols > 1 ? `..C${frozenCols}` : ""} ✕
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            className="tool-btn compact"
            disabled={readOnly || !canUndo}
            title={readOnly ? "Study is locked (Read-Only)" : "Undo (Ctrl+Z)"}
            onClick={() => {
              if (guardReadOnly()) return;
              onUndo?.();
            }}
          >
            <Undo2 size={11} />
          </button>
          <button
            className="tool-btn compact"
            disabled={readOnly || !canRedo}
            title={readOnly ? "Study is locked (Read-Only)" : "Redo (Ctrl+Y)"}
            onClick={() => {
              if (guardReadOnly()) return;
              onRedo?.();
            }}
          >
            <Redo2 size={11} />
          </button>
          <button className="tool-btn compact" onClick={() => handleExportWs("csv")} title="Export worksheet to CSV">
            <Download size={11} /> CSV
          </button>
          <button className="tool-btn compact" onClick={() => handleExportWs("xlsx")} title="Export worksheet to Excel">
            <Download size={11} /> Excel
          </button>
          <button
            className="tool-btn compact"
            disabled={readOnly}
            title={readOnly ? "Study is locked (Read-Only)" : "Add Column"}
            onClick={() => {
              if (guardReadOnly()) return;
              const nextNum = activeWs.columns.length + 1;
              onUpdateWorksheet(
                {
                  ...activeWs,
                  columns: [...activeWs.columns, { id: `C${nextNum}`, name: "", type: "numeric", values: [] }],
                },
                true
              );
            }}
          >
            + Column
          </button>
          <button
            className="tool-btn compact"
            disabled={readOnly}
            title={readOnly ? "Study is locked (Read-Only)" : "Append 25 rows"}
            onClick={() => {
              if (guardReadOnly()) return;
              const nextRows = rowCount + 25;
              const cols = activeWs.columns.map((col) => {
                const vals = [...col.values];
                while (vals.length < nextRows) vals.push("");
                return { ...col, values: vals };
              });
              onUpdateWorksheet({ ...activeWs, columns: cols }, true);
            }}
          >
            +25 Rows
          </button>
        </div>
      </div>

      {pasteBanner && (
        <div className="paste-toast-bar">
          <span>
            Detected column headers from pasted data
            {pasteBanner.strippedIndex ? " & stripped Excel row-index column" : ""}.
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="tool-btn compact"
              onClick={() => {
                onUpdateWorksheet(pasteBanner.prevWs, true);
                setPasteBanner(null);
                onStatus?.("Reverted paste.");
              }}
            >
              Undo
            </button>
            <button
              className="tool-btn compact"
              onClick={() => {
                applyPastedText(
                  pasteBanner.rawText,
                  pasteBanner.startCol,
                  pasteBanner.startRow,
                  true,
                  pasteBanner.prevWs
                );
                setPasteBanner(null);
              }}
            >
              Keep as Row 1
            </button>
            <button className="tool-btn compact" onClick={() => setPasteBanner(null)}>
              ✕
            </button>
          </div>
        </div>
      )}

      {activeWs.columns.some((c) => c.hidden) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "4px 10px",
            background: "#f8fafc",
            borderBottom: "1px solid #e2e8f0",
            fontSize: 11.5,
            color: "#475569",
          }}
        >
          <span>{activeWs.columns.filter((c) => c.hidden).length} column(s) hidden</span>
          <button
            type="button"
            className="tool-btn compact"
            onClick={() =>
              onUpdateWorksheet({
                ...activeWs,
                columns: activeWs.columns.map((c) => ({ ...c, hidden: false })),
              })
            }
          >
            Unhide All
          </button>
        </div>
      )}

      <div className="grid-scroll" ref={gridScrollRef}>
        <table className="ws-table">
          <thead>
            <tr>
              <th className="ws-corner">
                <button
                  type="button"
                  className="ws-dir-toggle"
                  onClick={() => {
                    const next = entryDirection === "down" ? "right" : "down";
                    setEntryDirection(next);
                    onStatus?.(
                      next === "down"
                        ? "Data-entry direction: Move Down (↓ rows) on Enter"
                        : "Data-entry direction: Move Right (→ columns) on Enter"
                    );
                  }}
                  title={`Data-entry direction (Enter key): ${entryDirection === "down" ? "Move Down (rows)" : "Move Right (columns)"} — click to toggle`}
                >
                  {entryDirection === "down" ? "↓" : "→"}
                </button>
              </th>
              {activeWs.columns.map((col, cIdx) => {
                if (col.hidden) return null;
                const w = getColWidth(col.id);
                const isFrozen = cIdx < frozenCols;
                return (
                  <th
                    key={col.id}
                    tabIndex={0}
                    style={{
                      width: w,
                      minWidth: w,
                      ...(isFrozen ? { left: frozenLeftOffsets[cIdx], zIndex: 8 } : {}),
                    }}
                    title="Click to select, Right-click for column options, Ctrl+V to paste"
                    className={`ws-col-id ${selectedColIdx === cIdx ? "selected-col" : ""} ${isFrozen ? "ws-frozen-col" : ""}`}
                    onClick={(e) => {
                      gridContainerRef.current?.focus();
                      setSelectedColIdx(cIdx);
                      if (e.shiftKey && anchor) {
                        setFocusCell({ c: cIdx, r: Math.max(0, rowCount - 1) });
                      } else {
                        setAnchor({ c: cIdx, r: 0 });
                        setFocusCell({ c: cIdx, r: Math.max(0, rowCount - 1) });
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (guardReadOnly()) return;
                      setCtxMenu({ kind: "col", colIdx: cIdx, x: e.clientX, y: e.clientY });
                    }}
                    onPaste={(e) => handlePasteEvent(e, cIdx, -1)}
                  >
                    <div className="ws-col-id-inner">
                      <span className="ws-col-badge">{formatColumnBadge(col)}</span>
                      <HeaderSparkline col={col} />
                      <select
                        className={`ws-type-select ws-type-${col.type}`}
                        value={col.type}
                        disabled={readOnly}
                        title={readOnly ? "Locked (Read-Only)" : "Column data type"}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateColType(cIdx, e.target.value as ColumnType)}
                      >
                        <option value="numeric">Num</option>
                        <option value="text">Txt</option>
                        <option value="date">Date</option>
                      </select>
                      <div
                        className="ws-col-resizer"
                        onMouseDown={(e) => startResizeCol(e, col.id)}
                        title="Drag to resize column width"
                      />
                    </div>
                  </th>
                );
              })}
            </tr>
            <tr className="ws-name-row">
              <th
                className="ws-row-num"
                title="Click to select Name row"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  gridContainerRef.current?.focus();
                  setEditingCell(null);
                  setAnchor({ c: 0, r: -1 });
                  setFocusCell({ c: Math.max(0, colCount - 1), r: -1 });
                }}
              >
                Name
              </th>
              {activeWs.columns.map((col, cIdx) => {
                if (col.hidden) return null;
                const w = getColWidth(col.id);
                const isFrozen = cIdx < frozenCols;
                const isNameEditing = editingCell?.c === cIdx && editingCell?.r === -1;
                const inSel =
                  selBounds !== null &&
                  cIdx >= selBounds.minCol &&
                  cIdx <= selBounds.maxCol &&
                  -1 >= selBounds.minRow &&
                  -1 <= selBounds.maxRow;
                const isFocus = focusCell?.c === cIdx && focusCell?.r === -1;
                return (
                  <th
                    key={`${col.id}-name`}
                    style={{
                      width: w,
                      minWidth: w,
                      ...(isFrozen ? { position: "sticky", left: frozenLeftOffsets[cIdx], zIndex: 8 } : {}),
                    }}
                    title={readOnly ? `${col.name || col.id} (Read-Only)` : "Click to select cell; double-click or type to edit column name"}
                    className={[
                      inSel ? "ws-cell-selected" : "",
                      isFocus ? "ws-cell-focused" : "",
                      isFrozen ? "ws-frozen-col" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onMouseDown={(e) => {
                      if (e.button !== 0 || isNameEditing) return;
                      e.preventDefault();
                      if (editingCell) {
                        commitEdit();
                      }
                      gridContainerRef.current?.focus();
                      setSelectedColIdx(cIdx);
                      if (e.shiftKey && anchor) {
                        setFocusCell({ c: cIdx, r: -1 });
                      } else {
                        setAnchor({ c: cIdx, r: -1 });
                        setFocusCell({ c: cIdx, r: -1 });
                        setIsDraggingSelect(true);
                        lastDragClientRef.current = { x: e.clientX, y: e.clientY };
                      }
                    }}
                    onMouseEnter={() => {
                      if (isDraggingSelect) {
                        setFocusCell({ c: cIdx, r: -1 });
                      }
                    }}
                    onDoubleClick={() => beginEdit(cIdx, -1)}
                  >
                    {isNameEditing ? (
                      <input
                        ref={editInputRef}
                        className="ws-cell-input ws-name-input"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onBlur={() => commitEdit()}
                        onPaste={(e) => handlePasteEvent(e, cIdx, -1)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit(entryDirection === "right" ? (e.shiftKey ? "left" : "right") : (e.shiftKey ? "up" : "down"));
                          } else if (e.key === "Tab") {
                            e.preventDefault();
                            commitEdit(e.shiftKey ? "left" : "right");
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setEditingCell(null);
                            gridContainerRef.current?.focus();
                          }
                        }}
                      />
                    ) : (
                      <div className="ws-cell-display ws-name-display">
                        {col.name}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rowCount }).map((_, rIdx) => (
              <tr key={rIdx}>
                <td
                  className="ws-row-num"
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    gridContainerRef.current?.focus();
                    if (e.shiftKey && anchor) {
                      setFocusCell({ c: Math.max(0, colCount - 1), r: rIdx });
                    } else {
                      setAnchor({ c: 0, r: rIdx });
                      setFocusCell({ c: Math.max(0, colCount - 1), r: rIdx });
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (guardReadOnly()) return;
                    setCtxMenu({ kind: "row", rowIdx: rIdx, x: e.clientX, y: e.clientY });
                  }}
                  title="Click to select row, Right-click row options"
                >
                  {rIdx + 1}
                </td>
                {activeWs.columns.map((col, cIdx) => {
                  if (col.hidden) return null;
                  const w = getColWidth(col.id);
                  const isFrozen = cIdx < frozenCols;
                  const isEditing = editingCell?.c === cIdx && editingCell?.r === rIdx;
                  const inSel =
                    selBounds !== null &&
                    cIdx >= selBounds.minCol &&
                    cIdx <= selBounds.maxCol &&
                    rIdx >= selBounds.minRow &&
                    rIdx <= selBounds.maxRow;
                  const inFillPreview =
                    fillTargetRow !== null &&
                    selBounds !== null &&
                    cIdx >= selBounds.minCol &&
                    cIdx <= selBounds.maxCol &&
                    rIdx > selBounds.maxRow &&
                    rIdx <= fillTargetRow;
                  const isFocus = focusCell?.c === cIdx && focusCell?.r === rIdx;
                  const showFillHandle =
                    !readOnly &&
                    !isEditing &&
                    selBounds !== null &&
                    cIdx === selBounds.maxCol &&
                    rIdx === selBounds.maxRow;

                  const rawVal = col.values[rIdx] ?? "";
                  const dec = activeWs.colDecimals?.[col.id];
                  const shown = formatCellDisplay(rawVal, col.type, dec, col.displayFormat);

                  return (
                    <td
                      key={`${col.id}-${rIdx}`}
                      style={{
                        width: w,
                        minWidth: w,
                        position: isFrozen ? "sticky" : "relative",
                        ...(isFrozen ? { left: frozenLeftOffsets[cIdx], zIndex: 2 } : {}),
                      }}
                      className={[
                        inSel ? "ws-cell-selected" : "",
                        isFocus ? "ws-cell-focused" : "",
                        inFillPreview ? "ws-cell-fill-preview" : "",
                        isFrozen ? "ws-frozen-col" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onMouseDown={(e) => {
                        if (e.button !== 0 || isEditing) return;
                        e.preventDefault();
                        gridContainerRef.current?.focus();
                        setSelectedColIdx(cIdx);
                        if (e.shiftKey && anchor) {
                          setFocusCell({ c: cIdx, r: rIdx });
                        } else {
                          setAnchor({ c: cIdx, r: rIdx });
                          setFocusCell({ c: cIdx, r: rIdx });
                          setEditingCell(null);
                          setIsDraggingSelect(true);
                          lastDragClientRef.current = { x: e.clientX, y: e.clientY };
                        }
                      }}
                      onMouseEnter={() => {
                        if (isDraggingSelect) {
                          setFocusCell({ c: cIdx, r: rIdx });
                        } else if (fillTargetRow !== null) {
                          setFillTargetRow(rIdx);
                        }
                      }}
                      onDoubleClick={() => beginEdit(cIdx, rIdx)}
                    >
                      {isEditing ? (
                        <input
                          ref={editInputRef}
                          className={`ws-cell-input ${col.type === "numeric" ? "ws-num-cell" : ""}`}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onBlur={() => commitEdit()}
                          onPaste={(e) => handlePasteEvent(e, cIdx, rIdx)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const move =
                                entryDirection === "right"
                                  ? e.shiftKey
                                    ? "left"
                                    : "right"
                                  : e.shiftKey
                                    ? "up"
                                    : "down";
                              commitEdit(move);
                              gridContainerRef.current?.focus();
                            } else if (e.key === "Tab") {
                              e.preventDefault();
                              commitEdit(e.shiftKey ? "left" : "right");
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              setEditingCell(null);
                              gridContainerRef.current?.focus();
                            }
                          }}
                        />
                      ) : (
                        <div className={`ws-cell-display ${col.type === "numeric" ? "ws-num-cell" : ""}`}>
                          {shown}
                        </div>
                      )}
                      {showFillHandle && (
                        <div
                          className="ws-fill-handle"
                          title="Drag or double-click to auto-fill sequence or repeat values"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            lastDragClientRef.current = { x: e.clientX, y: e.clientY };
                            setFillTargetRow(rIdx);
                          }}
                          onDoubleClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!selBounds) return;
                            let targetRow = -1;
                            for (const adj of [selBounds.minCol - 1, selBounds.maxCol + 1]) {
                              const adjCol = activeWs.columns[adj];
                              if (!adjCol) continue;
                              for (let r = adjCol.values.length - 1; r > selBounds.maxRow; r -= 1) {
                                if ((adjCol.values[r] ?? "").trim() !== "") {
                                  if (r > targetRow) targetRow = r;
                                  break;
                                }
                              }
                            }
                            if (targetRow > selBounds.maxRow) {
                              setFillTargetRow(null);
                              commitFillToRow(targetRow);
                            }
                          }}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Worksheet Navigation Bar + Tabs + Live Selection Summary Stats */}
      <div className="ws-bottom-bar">
        <div className="ws-nav-and-tabs">
          <div className="ws-nav-controls" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`ws-nav-btn ${showAllSheets ? "active" : ""}`}
              title="All Worksheets (Search & Switch)"
              onClick={() => {
                setSheetSearch("");
                setShowAllSheets((s) => !s);
              }}
            >
              ⊞
            </button>
            <button
              type="button"
              className="ws-nav-btn"
              title="First Worksheet"
              disabled={activeWsIdx <= 0}
              onClick={() => worksheets[0] && onSelectWorksheet(worksheets[0].id)}
            >
              |&lt;
            </button>
            <button
              type="button"
              className="ws-nav-btn"
              title="Previous Worksheet"
              disabled={activeWsIdx <= 0}
              onClick={() => worksheets[activeWsIdx - 1] && onSelectWorksheet(worksheets[activeWsIdx - 1].id)}
            >
              &lt;
            </button>
            <button
              type="button"
              className="ws-nav-btn"
              title="Next Worksheet"
              disabled={activeWsIdx >= worksheets.length - 1}
              onClick={() => worksheets[activeWsIdx + 1] && onSelectWorksheet(worksheets[activeWsIdx + 1].id)}
            >
              &gt;
            </button>
            <button
              type="button"
              className="ws-nav-btn"
              title="Last Worksheet"
              disabled={activeWsIdx >= worksheets.length - 1}
              onClick={() =>
                worksheets[worksheets.length - 1] &&
                onSelectWorksheet(worksheets[worksheets.length - 1].id)
              }
            >
              &gt;|
            </button>
            <button
              type="button"
              className="ws-nav-btn ws-nav-add"
              disabled={readOnly}
              title={readOnly ? "Study is locked (Read-Only)" : "Add New Blank Worksheet"}
              onClick={() => {
                if (guardReadOnly()) return;
                onAddWorksheet();
              }}
            >
              +
            </button>

            {showAllSheets && (
              <div className="ws-sheets-popover">
                <div className="ws-sheets-pop-hdr">All Worksheets ({worksheets.length})</div>
                <input
                  className="mt-input ws-sheets-search"
                  autoFocus
                  placeholder="Filter worksheets..."
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                />
                <div className="ws-sheets-list">
                  {worksheets
                    .filter((ws) => ws.name.toLowerCase().includes(sheetSearch.trim().toLowerCase()))
                    .map((ws) => {
                      const dims = countPopulatedRowsAndCols(ws);
                      const isCur = ws.id === activeWs.id;
                      return (
                        <div
                          key={ws.id}
                          className={`ws-sheets-row ${isCur ? "active" : ""}`}
                          onClick={() => {
                            onSelectWorksheet(ws.id);
                            setShowAllSheets(false);
                          }}
                        >
                          <div className="ws-sheets-row-main">
                            <span className="ws-sheets-row-name">{ws.name}</span>
                            <span className="ws-sheets-row-dims">
                              {dims.rows} × {dims.cols}
                            </span>
                          </div>
                          {!readOnly && worksheets.length > 1 && onDeleteWorksheet && (
                            <button
                              type="button"
                              className="ws-sheets-row-del"
                              title={`Delete ${ws.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteWorksheet(ws.id);
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          <div className="ws-tabs-scroll">
            {worksheets.map((ws, wsIdx) => {
              const isRenaming = renamingTabId === ws.id;
              return isRenaming ? (
                <input
                  key={ws.id}
                  ref={renameInputRef}
                  className="ws-tab-rename-input"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => {
                    const trimmed = renameDraft.trim();
                    if (trimmed && trimmed !== ws.name) {
                      onRenameWorksheet?.(ws.id, trimmed);
                    }
                    setRenamingTabId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const trimmed = renameDraft.trim();
                      if (trimmed && trimmed !== ws.name) {
                        onRenameWorksheet?.(ws.id, trimmed);
                      }
                      setRenamingTabId(null);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setRenamingTabId(null);
                    }
                  }}
                />
              ) : (
                <button
                  key={ws.id}
                  ref={(el) => {
                    tabRefs.current[ws.id] = el;
                  }}
                  type="button"
                  className={`ws-tab ${ws.id === activeWs.id ? "active" : ""}`}
                  title={
                    readOnly
                      ? "Click to switch worksheet (Study is Read-Only)"
                      : "Click to switch, Double-click to rename, Right-click for sheet options"
                  }
                  onClick={() => onSelectWorksheet(ws.id)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (guardReadOnly()) return;
                    setRenamingTabId(ws.id);
                    setRenameDraft(ws.name);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowAllSheets(false);
                    if (readOnly) {
                      guardReadOnly();
                      return;
                    }
                    setCtxMenu({ kind: "tab", wsId: ws.id, wsIdx, x: e.clientX, y: e.clientY });
                  }}
                >
                  <span>{ws.name}</span>
                  {!readOnly && worksheets.length > 1 && onDeleteWorksheet && (
                    <span
                      className="ws-tab-close"
                      title={`Delete ${ws.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteWorksheet(ws.id);
                      }}
                    >
                      ×
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {selectionStats && (
          <div className="ws-sel-stats">
            <span className="sel-stat-pill">Count: <b>{selectionStats.count}</b></span>
            <span className="sel-stat-pill">Numeric: <b>{selectionStats.numericCount}</b></span>
            {selectionStats.sum !== null && (
              <>
                <span className="sel-stat-pill">Sum: <b>{Number(selectionStats.sum.toFixed(4))}</b></span>
                <span className="sel-stat-pill">Mean: <b>{Number(selectionStats.mean!.toFixed(4))}</b></span>
                <span className="sel-stat-pill">Min: <b>{Number(selectionStats.min!.toFixed(4))}</b></span>
                <span className="sel-stat-pill">Max: <b>{Number(selectionStats.max!.toFixed(4))}</b></span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Context Menus */}
      {ctxMenu && ctxMenu.kind === "tab" && (
        <ViewportFlyout
          align="point"
          anchorRect={{ top: ctxMenu.y, bottom: ctxMenu.y, left: ctxMenu.x, right: ctxMenu.x }}
          minWidth={195}
          zIndex={150}
          className="ws-ctx-menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="ws-ctx-item"
            onClick={() => {
              const target = worksheets.find((w) => w.id === ctxMenu.wsId);
              if (target) {
                setRenamingTabId(target.id);
                setRenameDraft(target.name);
              }
              setCtxMenu(null);
            }}
          >
            Rename
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => {
              onDuplicateWorksheet?.(ctxMenu.wsId);
              setCtxMenu(null);
            }}
          >
            Duplicate
          </button>
          <div className="menu-divider" />
          <button
            className="ws-ctx-item"
            disabled={ctxMenu.wsIdx <= 0}
            onClick={() => {
              onMoveWorksheet?.(ctxMenu.wsId, "left");
              setCtxMenu(null);
            }}
          >
            Move Left
          </button>
          <button
            className="ws-ctx-item"
            disabled={ctxMenu.wsIdx >= worksheets.length - 1}
            onClick={() => {
              onMoveWorksheet?.(ctxMenu.wsId, "right");
              setCtxMenu(null);
            }}
          >
            Move Right
          </button>
          <div className="menu-divider" />
          <button
            className="ws-ctx-item ws-ctx-danger"
            disabled={worksheets.length <= 1}
            title={worksheets.length <= 1 ? "At least one worksheet must remain open" : "Delete worksheet"}
            onClick={() => {
              onDeleteWorksheet?.(ctxMenu.wsId);
              setCtxMenu(null);
            }}
          >
            Delete
          </button>
        </ViewportFlyout>
      )}
      {ctxMenu && ctxMenu.kind === "col" && (
        <ViewportFlyout
          align="point"
          anchorRect={{ top: ctxMenu.y, bottom: ctxMenu.y, left: ctxMenu.x, right: ctxMenu.x }}
          minWidth={195}
          zIndex={150}
          className="ws-ctx-menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button className="ws-ctx-item" onClick={() => insertColumnAt(ctxMenu.colIdx)}>
            Insert Column Left
          </button>
          <button className="ws-ctx-item" onClick={() => insertColumnAt(ctxMenu.colIdx + 1)}>
            Insert Column Right
          </button>
          <button className="ws-ctx-item" onClick={() => clearColumnAt(ctxMenu.colIdx)}>
            Clear Column Data
          </button>
          <button className="ws-ctx-item" onClick={() => deleteColumnAt(ctxMenu.colIdx)}>
            Delete Column
          </button>
          <div className="menu-divider" />
          <button
            className="ws-ctx-item"
            onClick={() => {
              const cur = activeWs.columns[ctxMenu.colIdx];
              const nextName = window.prompt(`Rename ${cur.id}:`, cur.name);
              if (nextName !== null) updateColName(ctxMenu.colIdx, nextName);
              setCtxMenu(null);
            }}
          >
            Rename Column...
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => setColDecimalsAt(activeWs.columns[ctxMenu.colIdx].id, undefined)}
          >
            Format Decimals: Auto
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => setColDecimalsAt(activeWs.columns[ctxMenu.colIdx].id, 2)}
          >
            Format Decimals: 2 Places
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => setColDecimalsAt(activeWs.columns[ctxMenu.colIdx].id, 4)}
          >
            Format Decimals: 4 Places
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => {
              const cur = activeWs.columns[ctxMenu.colIdx];
              const nextDesc = window.prompt(`Column Description for ${cur.id} (${cur.name || "unnamed"}):`, cur.description ?? "");
              if (nextDesc !== null) {
                onUpdateWorksheet({
                  ...activeWs,
                  columns: activeWs.columns.map((c, idx) => (idx === ctxMenu.colIdx ? { ...c, description: nextDesc } : c)),
                }, true);
              }
              setCtxMenu(null);
            }}
          >
            Column Description...
          </button>
          <button
            className="ws-ctx-item"
            onClick={() => {
              onUpdateWorksheet({
                ...activeWs,
                columns: activeWs.columns.map((c, idx) => (idx === ctxMenu.colIdx ? { ...c, hidden: !c.hidden } : c)),
              }, true);
              setCtxMenu(null);
            }}
          >
            {activeWs.columns[ctxMenu.colIdx]?.hidden ? "Unhide Column" : "Hide Column"}
          </button>
          {activeWs.columns.some((c) => c.hidden) && (
            <button
              className="ws-ctx-item"
              onClick={() => {
                onUpdateWorksheet({
                  ...activeWs,
                  columns: activeWs.columns.map((c) => ({ ...c, hidden: false })),
                }, true);
                setCtxMenu(null);
              }}
            >
              Unhide All Columns
            </button>
          )}
          <div className="menu-divider" />
          <button
            className="ws-ctx-item"
            onClick={() => {
              const targetFreeze = ctxMenu.colIdx + 1;
              onUpdateWorksheet(
                { ...activeWs, frozenCols: frozenCols === targetFreeze ? 0 : targetFreeze },
                true
              );
              setCtxMenu(null);
            }}
          >
            {frozenCols === ctxMenu.colIdx + 1
              ? "Unfreeze Columns"
              : `Freeze Up To ${activeWs.columns[ctxMenu.colIdx].id}`}
          </button>
        </ViewportFlyout>
      )}

      {ctxMenu && ctxMenu.kind === "row" && (
        <ViewportFlyout
          align="point"
          anchorRect={{ top: ctxMenu.y, bottom: ctxMenu.y, left: ctxMenu.x, right: ctxMenu.x }}
          minWidth={195}
          zIndex={150}
          className="ws-ctx-menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button className="ws-ctx-item" onClick={() => insertRowAt(ctxMenu.rowIdx)}>
            Insert Row Above
          </button>
          <button className="ws-ctx-item" onClick={() => insertRowAt(ctxMenu.rowIdx + 1)}>
            Insert Row Below
          </button>
          <button className="ws-ctx-item" onClick={() => deleteSelectedRows(ctxMenu.rowIdx)}>
            Delete Selected Row(s)
          </button>
        </ViewportFlyout>
      )}
    </div>
  );
};
