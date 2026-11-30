import { ColumnType, WorksheetColumn } from "../types/minitab";

const MISSING_TOKENS = new Set([
  "*",
  "na",
  "n/a",
  "#n/a",
  "#na",
  "nan",
  "null",
  "none",
  "-",
]);

const DATE_PATTERN =
  /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$/;

const CURRENCY_PREFIX = /^[\$\u20b9\u20ac\u00a3]\s*/;

export function sanitizePastedCell(raw: string): string {
  const s = raw.trim();
  if (s === "") return "";
  if (MISSING_TOKENS.has(s.toLowerCase())) return "*";

  let pct = false;
  let core = s;
  if (core.endsWith("%")) {
    pct = true;
    core = core.slice(0, -1).trim();
  }
  core = core.replace(CURRENCY_PREFIX, "");
  const noComma = core.replace(/,/g, "");
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(noComma)) {
    const num = Number(noComma);
    if (Number.isFinite(num)) {
      const scaled = pct ? num / 100 : num;
      return String(scaled);
    }
  }
  return s;
}

export function isNumericToken(raw: string): boolean {
  const s = raw.trim();
  if (s === "" || s === "*") return false;
  return Number.isFinite(Number(s));
}

export function inferColumnTypeStrict(values: string[]): ColumnType {
  const nonEmpty = values.map((v) => v.trim()).filter((v) => v !== "" && v !== "*");
  if (nonEmpty.length === 0) return "numeric";

  let allNum = true;
  let allDate = true;
  for (const val of nonEmpty) {
    if (!DATE_PATTERN.test(val)) allDate = false;
    if (!Number.isFinite(Number(val))) allNum = false;
    if (!allNum && !allDate) return "text";
  }
  if (allNum) return "numeric";
  if (allDate) return "date";
  return "text";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseClipboardGrid(rawText: string): string[][] {
  const lines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  let lastNonEmptyRow = lines.length - 1;
  while (lastNonEmptyRow >= 0 && lines[lastNonEmptyRow].replace(/[\t,]/g, "").trim() === "") {
    lastNonEmptyRow -= 1;
  }
  if (lastNonEmptyRow < 0) return [];

  const slice = lines.slice(0, lastNonEmptyRow + 1);
  const useTabs = slice.some((l) => l.includes("\t"));
  const grid = slice.map((line) => (useTabs ? line.split("\t") : splitCsvLine(line)));

  let maxUsedCol = 0;
  for (const row of grid) {
    for (let c = row.length - 1; c >= 0; c -= 1) {
      if (row[c].trim() !== "") {
        if (c + 1 > maxUsedCol) maxUsedCol = c + 1;
        break;
      }
    }
  }
  if (maxUsedCol === 0) return [];
  return grid.map((row) => row.slice(0, maxUsedCol));
}

export function shouldTreatFirstRowAsHeader(
  pastedRows: string[][],
  startRow: number,
  existingHeaders: string[]
): boolean {
  if (startRow === -1) return true;
  if (pastedRows.length < 2 || startRow > 0) return false;

  const firstRow = pastedRows[0];
  let hasLabelWithNumericBelow = false;
  let allUnnamed = true;
  for (let c = 0; c < firstRow.length; c += 1) {
    if ((existingHeaders[c] ?? "").trim() !== "") allUnnamed = false;
    const cell0 = sanitizePastedCell(firstRow[c] ?? "");
    if (!cell0 || cell0 === "*") continue;
    if (!isNumericToken(cell0)) {
      const belowNum = pastedRows
        .slice(1, Math.min(pastedRows.length, 25))
        .some((r) => isNumericToken(sanitizePastedCell(r[c] ?? "")));
      if (belowNum) hasLabelWithNumericBelow = true;
    }
  }
  if (hasLabelWithNumericBelow) return true;
  if (startRow === 0 && allUnnamed) {
    const firstAllText = firstRow.some((v) => {
      const s = sanitizePastedCell(v);
      return s !== "" && s !== "*" && !isNumericToken(s);
    });
    const row1HasData = pastedRows[1].some((v) => v.trim() !== "");
    return firstAllText && row1HasData;
  }
  return false;
}

export function detectLeadingRowIndexColumn(
  pastedRows: string[][],
  firstRowIsHeader: boolean
): boolean {
  if (pastedRows.length < 3 || pastedRows[0].length < 2) return false;
  const dataRows = firstRowIsHeader ? pastedRows.slice(1) : pastedRows;
  if (dataRows.length < 2) return false;

  if (firstRowIsHeader) {
    const h0 = (pastedRows[0][0] ?? "").trim().toLowerCase();
    const rowLabels = new Set(["", "#", "row", "idx", "index", "sr", "sr.", "s.no", "no", "id"]);
    if (!rowLabels.has(h0)) return false;
  }

  for (let i = 0; i < dataRows.length; i += 1) {
    const v = Number((dataRows[i][0] ?? "").trim());
    if (!Number.isInteger(v) || v !== i + 1) return false;
  }
  return true;
}

export function formatSelectionAsTsv(
  columns: WorksheetColumn[],
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  includeHeaders: boolean
): string {
  const cols = columns.slice(minCol, maxCol + 1);
  const lines: string[] = [];
  if (includeHeaders) {
    lines.push(cols.map((c) => c.name.trim() || c.id).join("\t"));
  }
  for (let r = minRow; r <= maxRow; r += 1) {
    lines.push(cols.map((c) => c.values[r] ?? "").join("\t"));
  }
  return lines.join("\n");
}
