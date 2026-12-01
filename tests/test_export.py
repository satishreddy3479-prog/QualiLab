"""Tests for Worksheet and Report export endpoints (.xlsx, .csv, .docx)."""

from __future__ import annotations

import base64
import io

from docx import Document
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from backend.api import app

client = TestClient(app)

# Valid 1x1 transparent PNG
PNG_1X1_B64 = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)


def test_export_worksheet_xlsx_and_csv():
    payload = {
        "worksheet_name": "Parts",
        "format": "xlsx",
        "columns": [
            {"id": "C1", "name": "Diameter", "type": "numeric", "values": ["10.5", "11.2", "*"]},
            {"id": "C2", "name": "Operator", "type": "text", "values": ["Alice", "Bob", "Alice"]},
        ],
    }
    res_xlsx = client.post("/api/export/worksheet", json=payload)
    assert res_xlsx.status_code == 200
    wb = load_workbook(io.BytesIO(res_xlsx.content))
    ws = wb["Parts"]
    assert ws["A1"].value == "Diameter"
    assert ws["A2"].value == 10.5
    assert ws["A4"].value is None  # missing * left empty
    assert ws["B2"].value == "Alice"

    res_csv = client.post("/api/export/worksheet", json={**payload, "format": "csv"})
    assert res_csv.status_code == 200
    text = res_csv.content.decode("utf-8-sig")
    assert "Diameter,Operator" in text
    assert "10.5,Alice" in text


def test_export_report_docx_and_xlsx():
    report_req = {
        "report_title": "Mounting Height Study",
        "author": "QA Engineer",
        "project_notes": "Baseline capability verified.",
        "format": "docx",
        "items": [
            {
                "title": "Process Capability Report for Mounting height",
                "worksheet_name": "Worksheet 1",
                "timestamp": "12:00:00",
                "notes": "Cpk = 1.25 meets baseline target.",
                "chart_images_b64": [PNG_1X1_B64],
                "tables": [
                    {
                        "heading": "Capability Indices",
                        "headers": ["Index", "Value"],
                        "rows": [["Cp", "1.41"], ["Cpk", "1.25"]],
                    }
                ],
            }
        ],
    }
    res_docx = client.post("/api/export/report", json=report_req)
    assert res_docx.status_code == 200
    doc = Document(io.BytesIO(res_docx.content))
    full_text = "\n".join(p.text for p in doc.paragraphs)
    assert "Mounting Height Study" in full_text
    assert "Cpk = 1.25 meets baseline target." in full_text
    assert "Software Validation Summary" in full_text
    # 1 analysis table + Verification Certificate table + Pinned Analysis Audit Trail table
    assert len(doc.tables) == 3

    res_xlsx = client.post("/api/export/report", json={**report_req, "format": "xlsx"})
    assert res_xlsx.status_code == 200
    wb = load_workbook(io.BytesIO(res_xlsx.content))
    assert "Summary" in wb.sheetnames
    assert "Validation Audit" in wb.sheetnames
    assert len(wb.sheetnames) == 3

    res_pdf = client.post(
        "/api/export/report",
        json={
            **report_req,
            "report_title": "Executive Report (Cpk ≥ 1.33, R² = 99%)",
            "format": "pdf",
        },
    )
    assert res_pdf.status_code == 200
    assert res_pdf.headers.get("content-type", "").startswith("application/pdf")
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 800


def test_export_validation_package_pdf_and_json():
    res_json = client.post("/api/export/validation-package", json={"format": "json"})
    assert res_json.status_code == 200
    assert res_json.headers.get("content-type", "").startswith("application/json")
    data = res_json.json()
    assert "validation_status" in data
    assert "manifest" in data
    # During generate_validation_manifest.py, the stale manifest file is temporarily removed;
    # whenever validation_manifest.json is present, verify full 31-dataset NIST StRD payload.
    if data["manifest"]:
        nist_results = data["manifest"]["nist_strd"]["results"]
        assert isinstance(nist_results, list)
        assert len(nist_results) == 31

    res_pdf = client.post("/api/export/validation-package", json={"format": "pdf"})
    assert res_pdf.status_code == 200
    assert res_pdf.headers.get("content-type", "").startswith("application/pdf")
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 2000


def test_export_report_with_raw_audit_and_study_lock():
    raw_audit = {
        "worksheet_name": "PPAP_Bore",
        "dataset_sha256": "a" * 64,
        "total_rows": 4,
        "populated_rows": 3,
        "missing_cell_count": 1,
        "omitted_points": [2],
        "skipped_subgroups": [],
        "columns": [
            {"id": "C1", "name": "Diameter", "type": "numeric", "values": ["10.01", "*", "10.02", "10.00"]},
        ],
        "excluded_rows": [
            {"row_index": 2, "reasons": ["Missing value (*)", "Excluded via omit_points"]},
        ],
    }
    study_lock = {
        "locked": True,
        "analystName": "Jane Doe (SQE)",
        "partNumber": "PN-44201-REV-C",
        "lockedAtUtc": "2026-11-29T06:00:00.000Z",
    }
    report_req = {
        "report_title": "PPAP Capability Traceability Study",
        "author": "Jane Doe",
        "project_notes": "IATF 16949 Sign-off Package.",
        "include_raw_data": True,
        "study_lock": study_lock,
        "items": [
            {
                "title": "Process Capability Report for Diameter",
                "worksheet_name": "PPAP_Bore",
                "timestamp": "12:05:00",
                "notes": "Approved for PPAP Level 3.",
                "chart_images_b64": [PNG_1X1_B64],
                "tables": [
                    {
                        "heading": "Capability Indices",
                        "headers": ["Index", "Value"],
                        "rows": [["Cpk", "1.45"]],
                    }
                ],
                "raw_audit": raw_audit,
            }
        ],
    }

    res_docx = client.post("/api/export/report", json={**report_req, "format": "docx"})
    assert res_docx.status_code == 200
    doc = Document(io.BytesIO(res_docx.content))
    docx_text = "\n".join(p.text for p in doc.paragraphs) + "\n" + "\n".join(
        cell.text for t in doc.tables for row in t.rows for cell in row.cells
    )
    assert "PN-44201-REV-C" in docx_text
    assert "Jane Doe (SQE)" in docx_text
    assert "a" * 64 in docx_text

    res_xlsx = client.post("/api/export/report", json={**report_req, "format": "xlsx"})
    assert res_xlsx.status_code == 200
    wb = load_workbook(io.BytesIO(res_xlsx.content))
    xlsx_text = "\n".join(
        str(val)
        for name in wb.sheetnames
        for row in wb[name].iter_rows(values_only=True)
        for val in row
        if val is not None
    )
    assert "PN-44201-REV-C" in xlsx_text
    assert "Jane Doe (SQE)" in xlsx_text
    assert "a" * 64 in xlsx_text

    res_pdf = client.post("/api/export/report", json={**report_req, "format": "pdf"})
    assert res_pdf.status_code == 200
    assert res_pdf.headers.get("content-type", "").startswith("application/pdf")
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 1500


def test_export_full_capability_plate_hd_png_pdf_docx():
    """Verify full-plate HD PNG (4x) and PDF/DOCX exports preserve dimensions, 6-dec StDev, and PPM Total."""
    import zipfile
    from PIL import Image, ImageDraw

    # Synthesize a full 300-DPI Capability Report Plate PNG (1600x920) via PIL
    plate_w, plate_h = 1600, 920
    im = Image.new("RGB", (plate_w, plate_h), "#FFFFFF")
    draw = ImageDraw.Draw(im)
    draw.rectangle([2, 2, plate_w - 3, plate_h - 3], outline="#CBD5E1", width=2)
    draw.text((24, 24), "Process Capability Report for Mounting height", fill="#0F172A")
    draw.text((24, 60), "StDev(Overall)  0.232251   |   StDev(Within)  0.236148", fill="#0F172A")
    draw.text((24, 860), "PPM Total Observed: 0.00   |   Expected Overall: 148.87   |   300 DPI Publication Plate", fill="#475569")
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    plate_b64 = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    req = {
        "report_title": "Full-Plate Capability Report",
        "author": "Quality Lab",
        "project_notes": "Full 3-column plate & 6-panel parity export verification.",
        "items": [
            {
                "title": "Process Capability Report for Mounting height",
                "worksheet_name": "MountingHeight",
                "timestamp": "12:15:00",
                "notes": "Confirmed 6-decimal StDev and Performance PPM Total.",
                "chart_images_b64": [plate_b64],
                "tables": [
                    {
                        "heading": "Process Data",
                        "headers": [],
                        "rows": [
                            ["LSL", "146.5"],
                            ["USL", "148.5"],
                            ["Sample Mean", "147.615"],
                            ["Sample N", "100"],
                            ["StDev(Overall)", "0.232251"],
                            ["StDev(Within)", "0.236148"],
                        ],
                    },
                    {
                        "heading": "Performance",
                        "headers": ["", "Observed", "Expected Overall", "Expected Within"],
                        "rows": [
                            ["PPM < LSL", "0.00", "0.78", "1.17"],
                            ["PPM > USL", "0.00", "68.59", "88.01"],
                            ["PPM Total", "0.00", "69.37", "89.18"],
                        ],
                    },
                ],
            }
        ],
    }

    res_docx = client.post("/api/export/report", json={**req, "format": "docx"})
    assert res_docx.status_code == 200
    docx_bytes = io.BytesIO(res_docx.content)
    with zipfile.ZipFile(docx_bytes, "r") as zf:
        media_files = [n for n in zf.namelist() if n.startswith("word/media/") and n.endswith(".png")]
        assert len(media_files) == 1
        with Image.open(io.BytesIO(zf.read(media_files[0]))) as embedded:
            assert embedded.size == (plate_w, plate_h)

    docx_bytes.seek(0)
    doc = Document(docx_bytes)
    table_text = "\n".join(c.text for t in doc.tables for row in t.rows for c in row.cells)
    assert "0.232251" in table_text
    assert "0.236148" in table_text
    assert "PPM Total" in table_text
    assert "69.37" in table_text
    assert "89.18" in table_text

    res_pdf = client.post("/api/export/report", json={**req, "format": "pdf"})
    assert res_pdf.status_code == 200
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 6000


def test_histogram_nice_interval_granular_binning():
    """Verify Minitab-style midpoint binning produces step=0.05 (~16-18 bars) and midpoint-aligned edges."""
    import numpy as np
    from stat_engine.core.histogram import compute_pretty_histogram

    rng = np.random.default_rng(123)
    # Typical N=100 sample around 147.6 with span ~ 0.85
    arr = np.clip(rng.normal(147.615, 0.21, 100), 147.20, 148.03)
    counts, edges, step = compute_pretty_histogram(arr)
    assert abs(step - 0.05) < 1e-9
    assert 15 <= len(counts) <= 20
    assert int(counts.sum()) == 100
    midpoints = 0.5 * (edges[:-1] + edges[1:])
    for mid in midpoints:
        assert abs(mid / step - round(mid / step)) < 1e-6

    # Minitab midpoint alignment check on [146.5, 148.5] (Mounting Height range):
    # midpoints sit on 146.6, 146.8, ..., 148.6 with edges [146.5, 146.7, ..., 148.5, 148.7]
    bounded = np.linspace(146.5, 148.5, 100)
    b_counts, b_edges, b_step = compute_pretty_histogram(bounded)
    assert abs(b_step - 0.2) < 1e-9
    assert len(b_counts) == 11
    assert abs(b_edges[0] - 146.5) < 1e-9 and abs(b_edges[-1] - 148.7) < 1e-9
    assert int(b_counts[-1]) == 1  # value 148.5 enters [148.5, 148.7) just like Minitab
