"""Robust multi-sheet Excel (.xlsx/.xls), messy CSV/TSV, and Minitab (.mtp/.mwx/.mpx/.mtw/.mpj) import helpers."""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import math
import os
import re
import shlex
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Mapping, Sequence

from stat_engine.core.validation import ValidationError, is_missing

_DATE_RE = re.compile(
    r"^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$"
)
_CURRENCY_RE = re.compile(r"^[\$\u20b9\u20ac\u00a3]\s*")


def _cell_to_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float):
        if math.isnan(val) or math.isinf(val):
            return ""
        if val.is_integer():
            return str(int(val))
        return str(val)
    if isinstance(val, (dt.datetime, dt.date)) or type(val).__name__ == "Timestamp":
        if val is not None and type(val).__name__ == "NaTType":
            return ""
        if isinstance(val, dt.datetime) and val.hour == 0 and val.minute == 0 and val.second == 0:
            return val.date().isoformat()
        return val.isoformat()
    if is_missing(val):
        return ""
    return str(val)


def _try_clean_numeric_token(raw: str) -> str | None:
    """Parse human-formatted numeric tokens ($1,250.50, 45.2%, ₹500) to plain numeric strings."""
    s = raw.strip()
    if s == "" or s in {"*", "na", "NA", "n/a", "N/A", "#N/A", "NaN", "nan", "null", "NULL", "None"}:
        return ""
    pct = False
    if s.endswith("%"):
        pct = True
        s = s[:-1].strip()
    s = _CURRENCY_RE.sub("", s)
    s_no_comma = s.replace(",", "")
    try:
        num = float(s_no_comma)
    except ValueError:
        return None
    if not math.isfinite(num):
        return ""
    if pct:
        num = num / 100.0
    if num.is_integer() and "." not in s_no_comma and not pct:
        return str(int(num))
    return str(num)


def infer_column_type_from_cells(raw_vals: Sequence[Any]) -> str:
    non_empty = [v for v in raw_vals if not is_missing(v) and str(v).strip() != ""]
    if not non_empty:
        return "numeric"
    all_num = True
    all_date = True
    for val in non_empty:
        if isinstance(val, bool):
            return "text"
        if isinstance(val, (dt.datetime, dt.date)) or type(val).__name__ == "Timestamp":
            all_num = False
            continue
        s = str(val).strip()
        if not _DATE_RE.match(s):
            all_date = False
        if _try_clean_numeric_token(s) is None:
            all_num = False
        if not all_num and not all_date:
            return "text"
    if all_num:
        return "numeric"
    if all_date:
        return "date"
    return "text"


_OLE2_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_MINITAB_MISSING_SENTINEL = 1.23775e30


def _is_minitab_missing_float(val: float) -> bool:
    return not math.isfinite(val) or abs(val - _MINITAB_MISSING_SENTINEL) < 1e25


def _rows_from_columns_map(col_headers: list[str], col_values: list[list[Any]]) -> list[list[Any]]:
    if not col_headers:
        return []
    max_rows = max((len(v) for v in col_values), default=0)
    grid: list[list[Any]] = [list(col_headers)]
    for r in range(max_rows):
        grid.append([col_values[c][r] if r < len(col_values[c]) else "" for c in range(len(col_headers))])
    return grid


def _parse_mtp_text_to_grid(text: str, fallback_name: str = "Worksheet") -> list[list[Any]]:
    """Parse ASCII Minitab Portable Worksheet (.mtp) into a header+rows grid."""
    lines = text.splitlines()
    if not lines:
        return []

    # Format A: Standard Minitab Portable Worksheet ('% ...' record descriptors)
    has_pct_records = any(ln.lstrip().startswith("%") for ln in lines[:40])
    if has_pct_records:
        headers: list[str] = []
        col_data: list[list[Any]] = []
        idx = 0
        n_lines = len(lines)
        while idx < n_lines:
            ln = lines[idx].strip()
            idx += 1
            if not ln.startswith("%"):
                continue
            parts = ln[1:].strip().split()
            if len(parts) < 4:
                continue
            try:
                rec_type = int(parts[0])
                # rec_type 3 (or 1 in older specs) = Column; 2 = Constant; 4 = Matrix
                col_len = int(parts[2])
                dtype = int(parts[3])
            except ValueError:
                continue

            # Column name sits after dtype; trailing '.' marks end of record header
            name_tokens = parts[4:]
            if name_tokens and name_tokens[-1] == ".":
                name_tokens = name_tokens[:-1]
            col_name = " ".join(name_tokens).strip().strip("'\"") or f"C{len(headers) + 1}"

            if rec_type not in (1, 3):
                # Skip constants / matrices data until next '%' record
                while idx < n_lines and not lines[idx].lstrip().startswith("%"):
                    idx += 1
                continue

            raw_lines: list[str] = []
            while idx < n_lines and not lines[idx].lstrip().startswith("%"):
                raw_lines.append(lines[idx])
                idx += 1

            vals: list[Any] = []
            if dtype == 1:
                # Alpha / text column: either quoted tokens or line/whitespace values
                joined = "\n".join(raw_lines)
                if "'" in joined or '"' in joined:
                    try:
                        vals = shlex.split(joined)
                    except ValueError:
                        vals = [t for r in raw_lines for t in r.split()]
                else:
                    # Non-quoted fixed/line text entries
                    for r in raw_lines:
                        s = r.rstrip("\r\n")
                        if s.strip() != "":
                            vals.append(s.strip())
            else:
                # Numeric (dtype == 0) or Date/Time (dtype == 2)
                for tok in " ".join(raw_lines).split():
                    if tok in {"*", ".", "na", "NA"}:
                        vals.append("")
                        continue
                    try:
                        num = float(tok)
                        if _is_minitab_missing_float(num):
                            vals.append("")
                        else:
                            vals.append(int(num) if num.is_integer() and "." not in tok and "e" not in tok.lower() else num)
                    except ValueError:
                        vals.append(tok)

            if col_len > 0 and len(vals) > col_len:
                vals = vals[:col_len]
            headers.append(col_name)
            col_data.append(vals)

        if headers:
            return _rows_from_columns_map(headers, col_data)

    # Format B: Tabular portable ASCII ('Col1''Col2' + data lines ... END)
    quoted_hdr_idx = -1
    for i, ln in enumerate(lines[:30]):
        s = ln.strip()
        if s.startswith("'") and "'" in s[1:]:
            quoted_hdr_idx = i
            break

    if quoted_hdr_idx >= 0:
        hdr_line = lines[quoted_hdr_idx].strip()
        headers = [h.strip() or f"C{k + 1}" for k, h in enumerate(re.findall(r"'([^']*)'", hdr_line))]
        grid: list[list[Any]] = [headers]
        for ln in lines[quoted_hdr_idx + 1 :]:
            s = ln.strip()
            if not s or s.upper() == "END":
                if s.upper() == "END":
                    break
                continue
            try:
                toks = shlex.split(s)
            except ValueError:
                toks = s.split()
            grid.append(["" if t == "*" else t for t in toks])
        if len(grid) > 0 and headers:
            return grid

    raise ValidationError(
        f"Could not locate Minitab Portable Worksheet columns in '{fallback_name}'."
    )


def _extract_grid_from_json_obj(obj: Any) -> list[list[Any]] | None:
    if isinstance(obj, dict):
        cols = obj.get("columns") or obj.get("Columns")
        if isinstance(cols, list) and cols:
            headers: list[str] = []
            col_vals: list[list[Any]] = []
            for idx, c in enumerate(cols, start=1):
                if isinstance(c, dict):
                    cname = str(c.get("name") or c.get("Name") or c.get("id") or f"C{idx}").strip()
                    vals = c.get("values") or c.get("Values") or c.get("data") or c.get("Data") or []
                    if isinstance(vals, list):
                        headers.append(cname)
                        col_vals.append(["" if v is None else v for v in vals])
            if headers:
                return _rows_from_columns_map(headers, col_vals)
        for v in obj.values():
            found = _extract_grid_from_json_obj(v)
            if found:
                return found
    elif isinstance(obj, list):
        for item in obj:
            found = _extract_grid_from_json_obj(item)
            if found:
                return found
    return None


def _extract_grid_from_xml_bytes(xml_bytes: bytes) -> list[list[Any]] | None:
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return None
    headers: list[str] = []
    col_vals: list[list[Any]] = []
    for elem in root.iter():
        tag = elem.tag.split("}")[-1].lower()
        if tag in ("column", "col", "variable"):
            cname = (
                elem.attrib.get("name")
                or elem.attrib.get("Name")
                or elem.attrib.get("title")
                or elem.attrib.get("id")
                or f"C{len(headers) + 1}"
            )
            vals: list[Any] = []
            for child in elem:
                ctag = child.tag.split("}")[-1].lower()
                if ctag in ("name", "title", "label") and child.text:
                    cname = child.text.strip()
                elif ctag in ("cell", "value", "v", "item", "datum"):
                    vals.append("" if child.text is None or child.text.strip() == "*" else child.text.strip())
                elif ctag in ("data", "values", "rows"):
                    sub_vals = [
                        ("" if sub.text is None or sub.text.strip() == "*" else sub.text.strip())
                        for sub in child
                    ]
                    if sub_vals:
                        vals.extend(sub_vals)
                    elif child.text and child.text.strip():
                        vals.extend(t if t != "*" else "" for t in child.text.split())
            if vals:
                headers.append(str(cname).strip() or f"C{len(headers) + 1}")
                col_vals.append(vals)
    if headers:
        return _rows_from_columns_map(headers, col_vals)
    return None


def _minitab_binary_error_msg(filename: str, kind: str) -> str:
    env_hint = (
        "Web servers cannot run local desktop Minitab COM automation."
        if os.name != "nt"
        else "Legacy Mtb.Application COM automation is unavailable on this machine."
    )
    return (
        f"'{filename}' is a {kind} using Minitab's proprietary compressed binary format. "
        f"{env_hint} To import your data cleanly: in Minitab, export via "
        "File -> Save Worksheet As -> Excel (*.xlsx), CSV (*.csv), or Portable Worksheet (*.mtp), "
        "or copy the columns in Minitab (Ctrl+C) and paste directly into the Six Sigma worksheet (Ctrl+V)."
    )


def _extract_minitab_zip_worksheets(raw: bytes, filename: str) -> dict[str, list[list[Any]]]:
    """Extract worksheets from ZIP-based Minitab containers (.mwx / .mpx / ZIP .mtw)."""
    sheets: dict[str, list[list[Any]]] = {}
    with zipfile.ZipFile(io.BytesIO(raw), "r") as zf:
        for member in zf.namelist():
            ml = member.lower()
            if member.endswith("/"):
                continue
            data = zf.read(member)
            stem = Path(member).stem or "Worksheet"
            if ml.endswith(".mwx"):
                try:
                    sub = _extract_minitab_zip_worksheets(data, member)
                    for k, g in sub.items():
                        sheets[f"{stem}:{k}" if len(sub) > 1 else stem] = g
                    continue
                except ValidationError:
                    pass
            if ml.endswith(".mtp"):
                try:
                    sheets[stem] = _parse_mtp_text_to_grid(data.decode("utf-8-sig", errors="replace"), member)
                    continue
                except ValidationError:
                    pass
            if ml.endswith(".csv") or ml.endswith(".tsv"):
                sep = "\t" if ml.endswith(".tsv") else ","
                rows = [r for r in csv.reader(io.StringIO(data.decode("utf-8-sig", errors="replace")), delimiter=sep)]
                if rows:
                    sheets[stem] = rows
                    continue
            if ml.endswith(".json"):
                try:
                    parsed = json.loads(data.decode("utf-8-sig"))
                    g = _extract_grid_from_json_obj(parsed)
                    if g:
                        sheets[stem] = g
                        continue
                except (ValueError, UnicodeDecodeError):
                    pass
            if ml.endswith(".xml"):
                g = _extract_grid_from_xml_bytes(data)
                if g:
                    sheets[stem] = g
                    continue
    if not sheets:
        raise ValidationError(
            _minitab_binary_error_msg(filename, "Minitab ZIP container (.mwx/.mpx)")
        )
    return sheets


def _try_minitab_com_export(raw: bytes, filename: str) -> dict[str, list[list[Any]]] | None:
    """When Minitab Desktop COM (Mtb.Application) is installed on Windows, convert .mtw/.mpj/.mwx/.mpx via COM."""
    if os.name != "nt":
        return None
    suffix = Path(filename or "minitab.mtw").suffix or ".mtw"
    try:
        import winreg  # type: ignore

        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, "Mtb.Application"):
            pass
    except OSError:
        return None

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = Path(tmpdir) / f"input{suffix}"
        out_dir = Path(tmpdir) / "out"
        out_dir.mkdir(parents=True, exist_ok=True)
        in_path.write_bytes(raw)
        ps_script = (
            "$ErrorActionPreference = 'Stop'; "
            "$app = New-Object -ComObject Mtb.Application; "
            "try { "
            "$app.UserInterface.Visible = $false; "
            f"$app.Open('{str(in_path).replace(chr(39), chr(39)*2)}'); "
            "$proj = $app.ActiveProject; "
            "$wsList = $proj.Worksheets; "
            "for ($i = 1; $i -le $wsList.Count; $i++) { "
            "$ws = $wsList.Item($i); "
            "$safe = ($ws.Name -replace '[\\\\/:*?\"<>|]', '_'); "
            f"$csvPath = Join-Path '{str(out_dir).replace(chr(39), chr(39)*2)}' ($i.ToString() + '_' + $safe + '.csv'); "
            "$ws.SaveAs($csvPath); "
            "} "
            "} finally { try { $app.Quit() } catch {} }"
        )
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            text=True,
            timeout=25,
            check=False,
        )
        if proc.returncode != 0:
            return None
        sheets: dict[str, list[list[Any]]] = {}
        for csv_file in sorted(out_dir.glob("*.csv")):
            txt = csv_file.read_text(encoding="utf-8-sig", errors="replace")
            rows = [r for r in csv.reader(io.StringIO(txt))]
            if rows:
                sname = csv_file.stem.split("_", 1)[1] if "_" in csv_file.stem else csv_file.stem
                sheets[sname] = rows
        return sheets or None


def _read_minitab_sheets(raw: bytes, filename: str) -> dict[str, list[list[Any]]]:
    lower = (filename or "").lower()
    base_name = Path(filename or "MinitabWorksheet").stem or "Worksheet"

    if lower.endswith(".mtp"):
        text = raw.decode("utf-8-sig", errors="replace")
        return {base_name: _parse_mtp_text_to_grid(text, filename)}

    if zipfile.is_zipfile(io.BytesIO(raw)):
        try:
            return _extract_minitab_zip_worksheets(raw, filename)
        except ValidationError:
            com_sheets = _try_minitab_com_export(raw, filename)
            if com_sheets:
                return com_sheets
            raise

    if raw.startswith(_OLE2_MAGIC):
        com_sheets = _try_minitab_com_export(raw, filename)
        if com_sheets:
            return com_sheets
        raise ValidationError(
            _minitab_binary_error_msg(filename, "binary Minitab file (OLE2 Compound format)")
        )

    # Check if an .mtw/.mpj file is actually plain-text portable or XML exported with .mtw extension
    head_text = raw[:256].decode("utf-8-sig", errors="ignore")
    if "Minitab Portable Worksheet" in head_text or "%" in head_text[:40]:
        return {base_name: _parse_mtp_text_to_grid(raw.decode("utf-8-sig", errors="replace"), filename)}
    if head_text.lstrip().startswith("<"):
        xml_grid = _extract_grid_from_xml_bytes(raw)
        if xml_grid:
            return {base_name: xml_grid}

    raise ValidationError(f"Unrecognized Minitab file encoding in '{filename}'.")


def _read_raw_grid(raw: bytes, filename: str, sheet_name: str | None = None) -> tuple[list[list[Any]], list[dict[str, Any]], str]:
    lower = (filename or "imported.csv").lower()
    if lower.endswith(".csv") or lower.endswith(".tsv") or lower.endswith(".txt"):
        sep = "\t" if lower.endswith(".tsv") else ","
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text), delimiter=sep)
        grid = [row for row in reader]
        max_cols = max((len(r) for r in grid), default=0)
        sheets = [{"name": Path(filename or "Sheet1").stem or "Sheet1", "rows": len(grid), "cols": max_cols}]
        return grid, sheets, sheets[0]["name"]

    if lower.endswith(".xlsx") or lower.endswith(".xls"):
        import pandas as pd

        xl = pd.ExcelFile(io.BytesIO(raw))
        sheet_names = list(xl.sheet_names)
        if not sheet_names:
            raise ValidationError("Workbook contains no sheets.")
        target = sheet_name if (sheet_name and sheet_name in sheet_names) else sheet_names[0]
        sheets_meta: list[dict[str, Any]] = []
        grids: dict[str, list[list[Any]]] = {}
        for sname in sheet_names:
            df = pd.read_excel(xl, sheet_name=sname, header=None, keep_default_na=False)
            g = df.values.tolist()
            grids[sname] = g
            n_cols = max((len(r) for r in g), default=0)
            sheets_meta.append({"name": str(sname), "rows": len(g), "cols": n_cols})
        return grids[target], sheets_meta, str(target)

    if lower.endswith((".mtp", ".mwx", ".mpx", ".mtw", ".mpj")):
        mt_sheets = _read_minitab_sheets(raw, filename)
        sheet_names = list(mt_sheets.keys())
        target = sheet_name if (sheet_name and sheet_name in mt_sheets) else sheet_names[0]
        sheets_meta = [
            {"name": sname, "rows": len(g), "cols": max((len(r) for r in g), default=0)}
            for sname, g in mt_sheets.items()
        ]
        return mt_sheets[target], sheets_meta, target

    raise ValidationError(
        "Unsupported file format. Use .csv, .tsv, .txt, .xlsx, .xls, or Minitab (.mtp, .mwx, .mpx, .mtw, .mpj)."
    )


def parse_grid_to_columns(
    grid: list[list[Any]],
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides: Mapping[str, str] | None = None,
    max_data_rows: int | None = None,
) -> list[dict[str, Any]]:
    if not grid:
        return []
    n_cols = max((len(r) for r in grid), default=0)
    if n_cols == 0:
        return []

    hdr_idx = header_row - 1 if header_row >= 1 else -1
    if 0 <= hdr_idx < len(grid):
        raw_headers = [
            _cell_to_str(grid[hdr_idx][c] if c < len(grid[hdr_idx]) else "").strip()
            for c in range(n_cols)
        ]
    else:
        raw_headers = ["" for _ in range(n_cols)]

    start_idx = max(0, data_start_row - 1)
    if hdr_idx >= 0 and start_idx <= hdr_idx:
        start_idx = hdr_idx + 1

    data_slice = grid[start_idx:]
    if max_data_rows is not None:
        data_slice = data_slice[:max_data_rows]

    columns: list[dict[str, Any]] = []
    for c_idx in range(n_cols):
        raw_col_vals = [row[c_idx] if c_idx < len(row) else "" for row in data_slice]
        override = (type_overrides or {}).get(str(c_idx))
        col_type = override if override in ("numeric", "text", "date") else infer_column_type_from_cells(raw_col_vals)

        out_vals: list[Any] = []
        for rv in raw_col_vals:
            if col_type == "numeric":
                cleaned_str = _cell_to_str(rv)
                if cleaned_str == "":
                    out_vals.append("")
                else:
                    tok = _try_clean_numeric_token(cleaned_str)
                    if tok is None:
                        out_vals.append(cleaned_str)
                    elif tok == "":
                        out_vals.append("")
                    else:
                        try:
                            num = float(tok)
                            out_vals.append(int(num) if num.is_integer() and "." not in tok else num)
                        except ValueError:
                            out_vals.append(cleaned_str)
            else:
                out_vals.append(_cell_to_str(rv))

        col_name = raw_headers[c_idx] or f"C{c_idx + 1}"
        columns.append(
            {
                "id": f"C{c_idx + 1}",
                "name": col_name,
                "type": col_type,
                "values": out_vals,
            }
        )
    return columns


def inspect_uploaded_file(
    raw: bytes,
    filename: str,
    sheet_name: str | None = None,
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    grid, sheets, active_sheet = _read_raw_grid(raw, filename, sheet_name=sheet_name)
    raw_preview = [[_cell_to_str(v) for v in row[:20]] for row in grid[:25]]
    preview_cols = parse_grid_to_columns(
        grid,
        header_row=header_row,
        data_start_row=data_start_row,
        type_overrides=type_overrides,
        max_data_rows=10,
    )
    return {
        "filename": filename,
        "sheets": sheets,
        "active_sheet": active_sheet,
        "raw_rows": raw_preview,
        "preview_columns": preview_cols,
    }


def import_uploaded_file(
    raw: bytes,
    filename: str,
    sheet_name: str | None = None,
    import_all_sheets: bool = False,
    header_row: int = 1,
    data_start_row: int = 2,
    type_overrides_json: str | None = None,
) -> dict[str, Any]:
    overrides: dict[str, str] = {}
    if type_overrides_json:
        try:
            loaded = json.loads(type_overrides_json)
            if isinstance(loaded, dict):
                overrides = {str(k): str(v) for k, v in loaded.items()}
        except ValueError:
            pass

    lower = (filename or "imported.csv").lower()
    if (lower.endswith(".xlsx") or lower.endswith(".xls")) and import_all_sheets:
        import pandas as pd

        xl = pd.ExcelFile(io.BytesIO(raw))
        worksheets = []
        for sname in xl.sheet_names:
            df = pd.read_excel(xl, sheet_name=sname, header=None, keep_default_na=False)
            cols = parse_grid_to_columns(
                df.values.tolist(),
                header_row=header_row,
                data_start_row=data_start_row,
                type_overrides=None,
            )
            worksheets.append({"worksheet_name": str(sname), "columns": cols})
        first = worksheets[0] if worksheets else {"worksheet_name": Path(filename).stem, "columns": []}
        return {
            "worksheet_name": first["worksheet_name"],
            "columns": first["columns"],
            "worksheets": worksheets,
        }

    if lower.endswith((".mtp", ".mwx", ".mpx", ".mtw", ".mpj")) and import_all_sheets:
        mt_sheets = _read_minitab_sheets(raw, filename)
        worksheets = []
        for sname, g in mt_sheets.items():
            cols = parse_grid_to_columns(
                g,
                header_row=header_row,
                data_start_row=data_start_row,
                type_overrides=None,
            )
            worksheets.append({"worksheet_name": str(sname), "columns": cols})
        first = worksheets[0] if worksheets else {"worksheet_name": Path(filename).stem, "columns": []}
        return {
            "worksheet_name": first["worksheet_name"],
            "columns": first["columns"],
            "worksheets": worksheets,
        }

    grid, _sheets, active_sheet = _read_raw_grid(raw, filename, sheet_name=sheet_name)
    cols = parse_grid_to_columns(
        grid,
        header_row=header_row,
        data_start_row=data_start_row,
        type_overrides=overrides,
    )
    ws_name = active_sheet if lower.endswith((".xlsx", ".xls", ".mtp", ".mwx", ".mpx", ".mtw", ".mpj")) else Path(filename or "Worksheet").stem
    return {
        "worksheet_name": ws_name,
        "columns": cols,
        "worksheets": [{"worksheet_name": ws_name, "columns": cols}],
    }


def multi_level_sort_columns(
    columns: Sequence[Sequence[Any]],
    sort_keys: Sequence[tuple[int, bool]],
    subset_col_indices: Sequence[int] | None = None,
) -> list[list[str]]:
    if not columns:
        return []
    if not sort_keys:
        raise ValidationError("Provide at least one sort key column.")
    for col_idx, _ in sort_keys:
        if col_idx < 0 or col_idx >= len(columns):
            raise ValidationError(f"Invalid sort column index {col_idx}.")

    target_set = set(subset_col_indices) if subset_col_indices else set(range(len(columns)))
    max_len = max((len(c) for c in columns), default=0)
    if max_len == 0:
        return [list(str(v) for v in c) for c in columns]

    indices = list(range(max_len))
    # Python's Timsort is stable, so apply sort keys from least significant to most significant
    for col_idx, descending in reversed(sort_keys):
        key_col = columns[col_idx]
        non_missing = [i for i in indices if i < len(key_col) and not is_missing(key_col[i]) and str(key_col[i]).strip() != ""]
        missing = [i for i in indices if not (i < len(key_col) and not is_missing(key_col[i]) and str(key_col[i]).strip() != "")]

        def _row_val(i: int) -> tuple[int, float | str]:
            raw = str(key_col[i]).strip()
            tok = _try_clean_numeric_token(raw)
            if tok not in (None, ""):
                return (0, float(tok))
            return (1, raw.lower())

        non_missing.sort(key=_row_val, reverse=descending)
        indices = non_missing + missing

    out: list[list[str]] = []
    for c_idx, col in enumerate(columns):
        if c_idx in target_set:
            out.append([str(col[i]) if i < len(col) else "" for i in indices])
        else:
            out.append([str(col[i]) if i < len(col) else "" for i in range(max_len)])
    return out


def subset_worksheet_rows(
    columns: Sequence[Sequence[Any]],
    condition_col_index: int,
    op: str,
    target_value: str = "",
) -> list[list[str]]:
    if not columns or condition_col_index < 0 or condition_col_index >= len(columns):
        raise ValidationError("Invalid condition column index.")
    max_len = max((len(c) for c in columns), default=0)
    cond_col = columns[condition_col_index]

    kept_rows: list[int] = []
    target_num = _try_clean_numeric_token(target_value)
    target_f = float(target_num) if target_num not in (None, "") else None

    for i in range(max_len):
        raw = cond_col[i] if i < len(cond_col) else ""
        missing = is_missing(raw) or str(raw).strip() == ""
        if op == "not_missing":
            if not missing:
                kept_rows.append(i)
            continue
        if missing:
            continue
        s = str(raw).strip()
        row_num_tok = _try_clean_numeric_token(s)
        row_f = float(row_num_tok) if row_num_tok not in (None, "") else None

        if op == "gt" and row_f is not None and target_f is not None and row_f > target_f:
            kept_rows.append(i)
        elif op == "lt" and row_f is not None and target_f is not None and row_f < target_f:
            kept_rows.append(i)
        elif op == "eq":
            if row_f is not None and target_f is not None:
                if math.isclose(row_f, target_f, rel_tol=1e-9, abs_tol=1e-12):
                    kept_rows.append(i)
            elif s.lower() == target_value.strip().lower():
                kept_rows.append(i)
        elif op == "neq":
            if row_f is not None and target_f is not None:
                if not math.isclose(row_f, target_f, rel_tol=1e-9, abs_tol=1e-12):
                    kept_rows.append(i)
            elif s.lower() != target_value.strip().lower():
                kept_rows.append(i)
        elif op == "contains":
            if target_value.strip().lower() in s.lower():
                kept_rows.append(i)

    return [[str(col[i]) if i < len(col) else "" for i in kept_rows] for col in columns]


def split_worksheet_by_group(
    columns: Sequence[Sequence[Any]],
    group_col_index: int,
) -> dict[str, list[list[str]]]:
    if not columns or group_col_index < 0 or group_col_index >= len(columns):
        raise ValidationError("Invalid grouping column index.")
    max_len = max((len(c) for c in columns), default=0)
    grp_col = columns[group_col_index]
    groups: dict[str, list[int]] = {}
    for i in range(max_len):
        raw = grp_col[i] if i < len(grp_col) else ""
        if is_missing(raw) or str(raw).strip() == "":
            continue
        key = str(raw).strip()
        groups.setdefault(key, []).append(i)
    if not groups:
        raise ValidationError("Grouping column contains no non-missing values.")
    return {
        g: [[str(col[i]) if i < len(col) else "" for i in row_ids] for col in columns]
        for g, row_ids in groups.items()
    }


def recode_values(
    values: Sequence[Any],
    mappings: Sequence[tuple[str, str]],
) -> tuple[list[str], str]:
    exact_map = {src.strip().lower(): dst for src, dst in mappings if src.strip() != ""}
    out: list[str] = []
    for raw in values:
        s = "" if raw is None else str(raw).strip()
        if s.lower() in exact_map:
            out.append(exact_map[s.lower()])
        else:
            out.append(s)
    # Trim trailing empties cleanly
    end = len(out)
    while end > 0 and out[end - 1] == "":
        end -= 1
    trimmed = out[:end]
    inferred = infer_column_type_from_cells(trimmed)
    return trimmed, inferred
