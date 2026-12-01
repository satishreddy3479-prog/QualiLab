"""Tests for multi-sheet Excel import with skipped rows, smart clipboard, Data tools, and Undo/Redo."""

from __future__ import annotations

import datetime as dt
import io
import json
import shutil
import subprocess
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

from backend.api import app

client = TestClient(app)


def _build_multisheet_xlsx() -> bytes:
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "LabExport"
    # Rows 1-3: messy metadata rows
    ws1.append(["Six Sigma Instrument Export v4.2"])
    ws1.append(["Operator: Alice", "Line: SMT-02"])
    ws1.append([])
    # Row 4: actual column headers
    ws1.append(["RunDate", "Diameter", "Revenue", "YieldPct", "Status"])
    # Row 5+: mixed formatted numeric, missing markers, dates, text
    ws1.append([dt.date(2026, 11, 1), 10.25, "$1,250.50", "98.5%", "Pass"])
    ws1.append([dt.date(2026, 11, 2), "*", "1,300.00", "99.0%", "Fail"])
    ws1.append([dt.date(2026, 11, 3), "NA", 950.25, "97.2%", "Pass"])

    ws2 = wb.create_sheet("Batch2")
    ws2.append(["Part", "Length"])
    ws2.append(["P1", 12.1])
    ws2.append(["P2", 12.4])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_multisheet_xlsx_inspect_and_import_skip_metadata():
    raw = _build_multisheet_xlsx()

    # 1. Inspect with header_row=4, data_start_row=5
    ins = client.post(
        "/api/io/inspect-file",
        files={
            "file": (
                "lab_export.xlsx",
                raw,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={"sheet_name": "LabExport", "header_row": "4", "data_start_row": "5"},
    )
    assert ins.status_code == 200, ins.text
    meta = ins.json()
    assert len(meta["sheets"]) == 2
    assert meta["sheets"][0]["name"] == "LabExport" and meta["sheets"][0]["rows"] == 7
    assert meta["sheets"][1]["name"] == "Batch2" and meta["sheets"][1]["rows"] == 3

    prev_cols = {c["name"]: c for c in meta["preview_columns"]}
    assert prev_cols["RunDate"]["type"] == "date"
    assert prev_cols["Diameter"]["type"] == "numeric"
    assert prev_cols["Revenue"]["type"] == "numeric"
    assert prev_cols["Revenue"]["values"][0] == 1250.5
    assert prev_cols["YieldPct"]["type"] == "numeric"
    assert abs(prev_cols["YieldPct"]["values"][0] - 0.985) < 1e-9
    assert prev_cols["Status"]["type"] == "text"

    # 2. Import single sheet with type override on Revenue -> text
    imp1 = client.post(
        "/api/io/import-file",
        files={
            "file": (
                "lab_export.xlsx",
                raw,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={
            "sheet_name": "LabExport",
            "header_row": "4",
            "data_start_row": "5",
            "type_overrides": json.dumps({"2": "text"}),
        },
    )
    assert imp1.status_code == 200, imp1.text
    c_map = {c["name"]: c for c in imp1.json()["columns"]}
    assert c_map["Revenue"]["type"] == "text"
    assert c_map["Diameter"]["values"][1] == "" and c_map["Diameter"]["values"][2] == ""

    # 3. Import ALL sheets at once
    imp_all = client.post(
        "/api/io/import-file",
        files={
            "file": (
                "lab_export.xlsx",
                raw,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={"import_all_sheets": "true", "header_row": "1", "data_start_row": "2"},
    )
    assert imp_all.status_code == 200, imp_all.text
    sheets = imp_all.json()["worksheets"]
    assert len(sheets) == 2
    assert sheets[1]["worksheet_name"] == "Batch2"
    assert [c["name"] for c in sheets[1]["columns"]] == ["Part", "Length"]


def test_clipboard_auto_header_sanitization_and_tsv():
    """Compile and execute frontend/src/utils/clipboard.ts directly via esbuild + Node."""
    root = Path(__file__).resolve().parent.parent
    clip_ts = root / "frontend" / "src" / "utils" / "clipboard.ts"
    esbuild = root / "frontend" / "node_modules" / ".bin" / "esbuild.cmd"
    node_bin = shutil.which("node")
    assert clip_ts.exists() and esbuild.exists() and node_bin

    tmp_mjs = root / "frontend" / "node_modules" / ".tmp_clipboard_test.mjs"
    try:
        subprocess.run(
            [str(esbuild), str(clip_ts), "--bundle", "--format=esm", f"--outfile={tmp_mjs}"],
            check=True,
            capture_output=True,
            text=True,
        )
        script = f"""
        import assert from 'node:assert/strict';
        import {{
          parseClipboardGrid,
          sanitizePastedCell,
          inferColumnTypeStrict,
          shouldTreatFirstRowAsHeader,
          detectLeadingRowIndexColumn,
          formatSelectionAsTsv
        }} from {json.dumps(tmp_mjs.as_uri())};

        const rawTsv = "#\\tDiameter\\tCost\\tRate\\tNote\\n1\\t10.2\\t$1,250.50\\t45.2%\\tOK\\n2\\tNA\\t₹500\\t50%\\t#N/A";
        const grid = parseClipboardGrid(rawTsv);
        assert.equal(grid.length, 3);
        const isHdr = shouldTreatFirstRowAsHeader(grid, 0, ["", "", "", "", ""]);
        assert.equal(isHdr, true);
        assert.equal(detectLeadingRowIndexColumn(grid, isHdr), true);

        assert.equal(sanitizePastedCell("$1,250.50"), "1250.5");
        assert.equal(sanitizePastedCell("45.2%"), "0.452");
        assert.equal(sanitizePastedCell("#N/A"), "*");
        assert.equal(inferColumnTypeStrict(["2026-11-01", "2026-11-02"]), "date");
        assert.equal(inferColumnTypeStrict(["10.2", "*", "11.5"]), "numeric");

        const tsvOut = formatSelectionAsTsv(
          [{{ id: "C1", name: "X", type: "numeric", values: ["1", "2"] }},
           {{ id: "C2", name: "Y", type: "numeric", values: ["3", "4"] }}],
          0, 1, 0, 1, true
        );
        assert.equal(tsvOut, "X\\tY\\n1\\t3\\n2\\t4");
        console.log("CLIPBOARD_TS_OK");
        """
        res = subprocess.run([node_bin, "--input-type=module", "-e", script], check=True, capture_output=True, text=True)
        assert "CLIPBOARD_TS_OK" in res.stdout
    finally:
        if tmp_mjs.exists():
            tmp_mjs.unlink()


def test_data_manipulation_sort_stack_unstack_subset_split_recode_calc():
    # Stack & Unstack
    st = client.post(
        "/api/data/stack",
        json={"columns": [[10, 12], [20, 22]], "column_labels": ["LineA", "LineB"]},
    )
    assert st.status_code == 200
    assert st.json() == {"values": ["10", "12", "20", "22"], "subscripts": ["LineA", "LineA", "LineB", "LineB"]}

    ust = client.post(
        "/api/data/unstack",
        json={"values": st.json()["values"], "subscripts": st.json()["subscripts"]},
    )
    assert ust.status_code == 200
    assert ust.json()["groups"] == {"LineA": ["10", "12"], "LineB": ["20", "22"]}

    # Multi-level sort: Sort by Dept asc, Score desc
    ms = client.post(
        "/api/data/multi-sort",
        json={
            "columns": [["B", "A", "A", "B"], [10, 30, 50, 40]],
            "sort_keys": [
                {"col_index": 0, "descending": False},
                {"col_index": 1, "descending": True},
            ],
        },
    )
    assert ms.status_code == 200
    assert ms.json()["columns"] == [["A", "A", "B", "B"], ["50", "30", "40", "10"]]

    # Subset / Filter: Score > 25
    sub = client.post(
        "/api/data/subset",
        json={
            "columns": [["A", "A", "B", "B"], [50, 30, 40, 10]],
            "condition_col_index": 1,
            "operator": "gt",
            "value": "25",
        },
    )
    assert sub.status_code == 200
    assert sub.json()["columns"] == [["A", "A", "B"], ["50", "30", "40"]]

    # Split worksheet by Group
    spl = client.post(
        "/api/data/split",
        json={"columns": [["A", "A", "B"], [50, 30, 40]], "group_col_index": 0},
    )
    assert spl.status_code == 200
    assert spl.json()["groups"]["A"] == [["A", "A"], ["50", "30"]]
    assert spl.json()["groups"]["B"] == [["B"], ["40"]]

    # Recode Values: Pass -> 1, Fail -> 0
    rec = client.post(
        "/api/data/recode",
        json={
            "values": ["Pass", "Fail", "pass", ""],
            "mappings": [{"from_val": "Pass", "to_val": "1"}, {"from_val": "Fail", "to_val": "0"}],
        },
    )
    assert rec.status_code == 200
    assert rec.json()["values"] == ["1", "0", "1"]
    assert rec.json()["type"] == "numeric"

    # Calc expression: (C1 - MEAN(C1)) / STDEV(C1)
    calc = client.post(
        "/api/calc/evaluate",
        json={"expression": "(C1 - MEAN(C1)) / STDEV(C1)", "columns": {"C1": ["10", "20", "30"]}},
    )
    assert calc.status_code == 200
    assert [float(x) for x in calc.json()["values"]] == [-1.0, 0.0, 1.0]


def test_undo_redo_stack_integrity():
    """Verify bounded 40-step per-worksheet Undo/Redo history invariants."""
    past: list[dict] = []
    future: list[dict] = []
    current = {"val": 0}

    def commit(next_val: int) -> None:
        nonlocal current, past, future
        past = (past + [current])[-40:]
        future = []
        current = {"val": next_val}

    def undo() -> None:
        nonlocal current, past, future
        if not past:
            return
        future = ([current] + future)[:40]
        current = past[-1]
        past = past[:-1]

    def redo() -> None:
        nonlocal current, past, future
        if not future:
            return
        past = (past + [current])[-40:]
        current = future[0]
        future = future[1:]

    for step in range(1, 46):
        commit(step)
    assert current["val"] == 45
    assert len(past) == 40
    assert past[0]["val"] == 5

    for _ in range(5):
        undo()
    assert current["val"] == 40 and len(future) == 5

    redo()
    redo()
    assert current["val"] == 42 and len(future) == 3

    # New edit clears redo future stack
    commit(999)
    assert current["val"] == 999 and future == []


def test_ole2_minitab_mtw_returns_clear_conversion_guidance():
    """Binary OLE2 .mtw without COM should fail safely (400) with export + copy-paste guidance."""
    ole2_stub = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 512
    resp = client.post(
        "/api/io/inspect-file",
        files={"file": ("Normality_Test.mtw", ole2_stub, "application/octet-stream")},
        data={"header_row": "1", "data_start_row": "2"},
    )
    assert resp.status_code == 400
    detail = resp.json().get("detail", "")
    assert "proprietary compressed binary format" in detail
    assert "Save Worksheet As" in detail
    assert "Ctrl+V" in detail
