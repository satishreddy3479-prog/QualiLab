"""Export helpers for Worksheets (.xlsx/.csv) and Quality Reports (.docx/.xlsx)."""

from __future__ import annotations

import base64
import csv
import io
import re
from typing import Any, Sequence


def _sanitize_sheet_title(name: str, existing: set[str]) -> str:
    clean = re.sub(r"[\\/*?:\[\]]", "_", name).strip() or "Sheet"
    base = clean[:27]
    cand = clean[:31]
    idx = 2
    while cand in existing:
        cand = f"{base}_{idx}"[:31]
        idx += 1
    existing.add(cand)
    return cand


def export_worksheet_xlsx(
    worksheet_name: str,
    columns: Sequence[dict[str, Any]],
) -> bytes:
    """Export worksheet columns to a formatted .xlsx workbook with native numeric cells."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = _sanitize_sheet_title(worksheet_name, set())

    header_fill = PatternFill(start_color="E7EEF6", end_color="E7EEF6", fill_type="solid")
    header_font = Font(name="Segoe UI", size=10, bold=True, color="1E3A5F")

    headers = []
    max_rows = 0
    for col in columns:
        name = str(col.get("name") or "").strip()
        cid = str(col.get("id") or "")
        headers.append(name if name else cid)
        vals = list(col.get("values") or [])
        end = len(vals)
        while end > 0 and str(vals[end - 1]).strip() == "":
            end -= 1
        max_rows = max(max_rows, end)

    for c_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=c_idx, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")

    for r_idx in range(max_rows):
        for c_idx, col in enumerate(columns, start=1):
            vals = col.get("values") or []
            raw = str(vals[r_idx]).strip() if r_idx < len(vals) else ""
            if raw == "" or raw == "*":
                continue
            if col.get("type") == "numeric":
                try:
                    num = float(raw)
                    ws.cell(row=r_idx + 2, column=c_idx, value=num)
                    continue
                except ValueError:
                    pass
            ws.cell(row=r_idx + 2, column=c_idx, value=raw)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def export_worksheet_csv(columns: Sequence[dict[str, Any]]) -> bytes:
    """Export worksheet columns to UTF-8 CSV."""
    headers = []
    max_rows = 0
    for col in columns:
        name = str(col.get("name") or "").strip()
        cid = str(col.get("id") or "")
        headers.append(name if name else cid)
        vals = list(col.get("values") or [])
        end = len(vals)
        while end > 0 and str(vals[end - 1]).strip() == "":
            end -= 1
        max_rows = max(max_rows, end)

    s_buf = io.StringIO()
    writer = csv.writer(s_buf)
    writer.writerow(headers)
    for r_idx in range(max_rows):
        row = []
        for col in columns:
            vals = col.get("values") or []
            raw = str(vals[r_idx]).strip() if r_idx < len(vals) else ""
            row.append("" if raw == "*" else raw)
        writer.writerow(row)
    return s_buf.getvalue().encode("utf-8-sig")


def export_report_docx(
    report_title: str,
    author: str,
    project_notes: str,
    items: Sequence[dict[str, Any]],
    validation_info: dict[str, Any] | None = None,
    include_raw_data: bool = False,
    study_lock: dict[str, Any] | None = None,
) -> bytes:
    """Generate a polished Microsoft Word (.docx) Quality Analysis Report."""
    from docx import Document
    from docx.shared import Inches, Pt, RGBColor

    doc = Document()

    title_p = doc.add_heading(report_title or "Six Sigma Quality & Statistical Analysis Report", level=0)
    if title_p.runs:
        title_p.runs[0].font.color.rgb = RGBColor(0x16, 0x3B, 0x65)

    if author.strip():
        meta = doc.add_paragraph(f"Prepared by: {author.strip()}")
        meta.runs[0].font.size = Pt(10)
        meta.runs[0].font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    if study_lock and study_lock.get("locked"):
        lock_tbl = doc.add_table(rows=4, cols=2)
        lock_tbl.style = "Table Grid"
        lock_rows = [
            ("Study Status", "FINALIZED / READ-ONLY SIGN-OFF"),
            ("Part Number / Characteristic ID", str(study_lock.get("partNumber") or study_lock.get("part_number") or "-")),
            ("Signed Off By (Analyst)", str(study_lock.get("analystName") or study_lock.get("analyst_name") or "-")),
            ("Sign-Off Timestamp (UTC)", str(study_lock.get("lockedAtUtc") or study_lock.get("locked_at_utc") or "-")),
        ]
        for r_idx, (k_lbl, v_lbl) in enumerate(lock_rows):
            r0 = lock_tbl.cell(r_idx, 0).paragraphs[0].add_run(k_lbl)
            r0.bold = True
            r0.font.size = Pt(9)
            r1 = lock_tbl.cell(r_idx, 1).paragraphs[0].add_run(v_lbl)
            r1.font.size = Pt(9)
        doc.add_paragraph("")

    if project_notes.strip():
        doc.add_heading("Executive Summary / Notes", level=2)
        doc.add_paragraph(project_notes.strip())

    for item in items:
        doc.add_heading(str(item.get("title") or "Analysis"), level=1)
        sub = f"Worksheet: {item.get('worksheet_name', '')}  |  Time: {item.get('timestamp', '')}"
        ds_hash = str(item.get("dataset_checksum") or "").strip()
        if ds_hash:
            sub += f"  |  Dataset SHA-256: {ds_hash[:12]}"
        sub_p = doc.add_paragraph(sub)
        if sub_p.runs:
            sub_p.runs[0].font.size = Pt(9.5)
            sub_p.runs[0].font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

        for b64_img in item.get("chart_images_b64") or []:
            payload = b64_img.split(",", 1)[1] if "," in b64_img else b64_img
            if not payload.strip():
                continue
            img_bytes = base64.b64decode(payload)
            doc.add_picture(io.BytesIO(img_bytes), width=Inches(6.3))

        for tbl_spec in item.get("tables") or []:
            heading = str(tbl_spec.get("heading") or "").strip()
            if heading:
                h = doc.add_paragraph()
                run = h.add_run(heading)
                run.bold = True
                run.font.size = Pt(10.5)
                run.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)

            headers = [str(x) for x in (tbl_spec.get("headers") or [])]
            rows = tbl_spec.get("rows") or []
            n_cols = max(len(headers), max((len(r) for r in rows), default=0))
            if n_cols == 0:
                continue

            table = doc.add_table(rows=(1 if headers else 0) + len(rows), cols=n_cols)
            table.style = "Table Grid"
            r_cursor = 0
            if headers:
                for c_idx, h_text in enumerate(headers):
                    cell = table.cell(0, c_idx)
                    p = cell.paragraphs[0]
                    run = p.add_run(h_text)
                    run.bold = True
                    run.font.size = Pt(9)
                r_cursor = 1

            for row_vals in rows:
                for c_idx in range(n_cols):
                    val = str(row_vals[c_idx]) if c_idx < len(row_vals) else ""
                    cell = table.cell(r_cursor, c_idx)
                    p = cell.paragraphs[0]
                    run = p.add_run(val)
                    run.font.size = Pt(9)
                r_cursor += 1
            doc.add_paragraph("")

        item_notes = str(item.get("notes") or "").strip()
        if item_notes:
            np_p = doc.add_paragraph()
            r_lbl = np_p.add_run("Analyst Notes: ")
            r_lbl.bold = True
            r_lbl.font.size = Pt(10)
            r_body = np_p.add_run(item_notes)
            r_body.font.size = Pt(10)

        if include_raw_data and isinstance(item.get("raw_audit"), dict):
            raw_aud = item["raw_audit"]
            aud_p = doc.add_paragraph()
            ar = aud_p.add_run("PPAP / IATF Raw Dataset & Excluded-Row Audit Log")
            ar.bold = True
            ar.font.size = Pt(10)
            ar.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)
            raw_sha = str(raw_aud.get("dataset_sha256") or item.get("dataset_checksum") or "-")
            n_miss = raw_aud.get("n_missing")
            omit_pts = raw_aud.get("omit_points") or []
            skipped_sg = raw_aud.get("skipped_subgroups") or []
            excl_rows = raw_aud.get("excluded_rows") or []
            meta_line = f"Raw Worksheet SHA-256: {raw_sha}  |  Missing/Excluded Count: {n_miss if n_miss is not None else len(excl_rows)}"
            if omit_pts:
                meta_line += f"  |  Omitted Points: {', '.join(str(x) for x in omit_pts)}"
            if skipped_sg:
                meta_line += f"  |  Skipped Subgroups: {', '.join(str(x) for x in skipped_sg)}"
            mp = doc.add_paragraph(meta_line)
            if mp.runs:
                mp.runs[0].font.size = Pt(8.5)
                mp.runs[0].font.color.rgb = RGBColor(0x47, 0x55, 0x69)

            if excl_rows:
                ex_tbl = doc.add_table(rows=1 + len(excl_rows), cols=3)
                ex_tbl.style = "Table Grid"
                for c_idx, ht in enumerate(["Row #", "Reason", "Affected Columns / Values"]):
                    rr = ex_tbl.cell(0, c_idx).paragraphs[0].add_run(ht)
                    rr.bold = True
                    rr.font.size = Pt(8.5)
                for e_idx, ex in enumerate(excl_rows, start=1):
                    ex_vals = [str(ex.get("row", "")), str(ex.get("reason", "")), str(ex.get("detail", ""))]
                    for c_idx, ev in enumerate(ex_vals):
                        rr = ex_tbl.cell(e_idx, c_idx).paragraphs[0].add_run(ev)
                        rr.font.size = Pt(8.5)
                doc.add_paragraph("")
            else:
                ep = doc.add_paragraph("Excluded Rows: None (0 missing or manually omitted rows).")
                if ep.runs:
                    ep.runs[0].font.size = Pt(8.5)

            r_headers = [str(x) for x in (raw_aud.get("headers") or [])]
            r_rows = raw_aud.get("rows") or []
            if r_headers and r_rows:
                n_rc = len(r_headers)
                dtbl = doc.add_table(rows=1 + len(r_rows), cols=n_rc)
                dtbl.style = "Table Grid"
                for c_idx, h_txt in enumerate(r_headers):
                    rr = dtbl.cell(0, c_idx).paragraphs[0].add_run(h_txt)
                    rr.bold = True
                    rr.font.size = Pt(8)
                for r_idx, r_vals in enumerate(r_rows, start=1):
                    for c_idx in range(n_rc):
                        val = str(r_vals[c_idx]) if c_idx < len(r_vals) else ""
                        rr = dtbl.cell(r_idx, c_idx).paragraphs[0].add_run(val)
                        rr.font.size = Pt(8)
                doc.add_paragraph("")

    # Software Validation & Audit Certificate
    if validation_info:
        doc.add_heading("Software Validation Summary", level=1)
        is_ver = bool(validation_info.get("verified"))
        status_txt = str(validation_info.get("status_label") or validation_info.get("status") or "NOT VALIDATED")
        cert_rows = [
            ("Engine Integrity Status", status_txt),
            ("Software Build / Version", f"{validation_info.get('build_id', '')} (v{validation_info.get('app_version', '0.1.0')})"),
            ("stat_engine/ SHA-256", str(validation_info.get("engine_hash") or "")),
            ("Checks Passed at Validation", str(validation_info.get("benchmark_summary") or "")),
            ("Reference Standards", ", ".join(validation_info.get("standards") or [])),
        ]
        cert_tbl = doc.add_table(rows=len(cert_rows), cols=2)
        cert_tbl.style = "Table Grid"
        for r_idx, (k_lbl, v_lbl) in enumerate(cert_rows):
            c0 = cert_tbl.cell(r_idx, 0).paragraphs[0].add_run(k_lbl)
            c0.bold = True
            c0.font.size = Pt(9)
            c1 = cert_tbl.cell(r_idx, 1).paragraphs[0].add_run(str(v_lbl))
            c1.font.size = Pt(9)

        doc.add_paragraph("")
        aud_hdr = doc.add_paragraph()
        aud_run = aud_hdr.add_run("Pinned Analysis Audit Trail & Dataset Checksums")
        aud_run.bold = True
        aud_run.font.size = Pt(10.5)
        aud_run.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)

        audit_tbl = doc.add_table(rows=1 + len(items), cols=5)
        audit_tbl.style = "Table Grid"
        for c_idx, h_txt in enumerate(["#", "Analysis Title", "Worksheet", "Dataset SHA-256", "Sub-Dialog & Method Parameters"]):
            rr = audit_tbl.cell(0, c_idx).paragraphs[0].add_run(h_txt)
            rr.bold = True
            rr.font.size = Pt(8.5)
        for idx, item in enumerate(items, start=1):
            params_str = str(item.get("parameters_summary") or item.get("method_spec") or "Default parameters")
            ds_chk = str(item.get("dataset_checksum") or "-")
            vals = [str(idx), str(item.get("title") or ""), str(item.get("worksheet_name") or ""), ds_chk[:16], params_str]
            for c_idx, val in enumerate(vals):
                rr = audit_tbl.cell(idx, c_idx).paragraphs[0].add_run(val)
                rr.font.size = Pt(8.5)

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def export_report_xlsx(
    report_title: str,
    items: Sequence[dict[str, Any]],
    validation_info: dict[str, Any] | None = None,
    include_raw_data: bool = False,
    study_lock: dict[str, Any] | None = None,
) -> bytes:
    """Export all analysis report tables into a multi-sheet .xlsx workbook."""
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    summary = wb.active
    summary.title = "Summary"
    used_names = {"Summary"}

    title_font = Font(name="Segoe UI", size=12, bold=True, color="163B65")
    hdr_fill = PatternFill(start_color="E7EEF6", end_color="E7EEF6", fill_type="solid")
    hdr_font = Font(name="Segoe UI", size=10, bold=True, color="1E3A5F")

    summary.cell(row=1, column=1, value=report_title or "Six Sigma Report").font = title_font
    if study_lock and study_lock.get("locked"):
        summary.cell(
            row=2,
            column=1,
            value=(
                f"LOCKED (READ-ONLY) | Part/Char: {study_lock.get('partNumber', '')} | "
                f"Analyst: {study_lock.get('analystName', '')} | UTC: {study_lock.get('lockedAtUtc', '')}"
            ),
        ).font = hdr_font
    summary.cell(row=3, column=1, value="#").font = hdr_font
    summary.cell(row=3, column=2, value="Analysis Title").font = hdr_font
    summary.cell(row=3, column=3, value="Worksheet").font = hdr_font
    summary.cell(row=3, column=4, value="Timestamp").font = hdr_font
    summary.cell(row=3, column=5, value="Analyst Notes").font = hdr_font

    for idx, item in enumerate(items, start=1):
        summary.cell(row=3 + idx, column=1, value=idx)
        summary.cell(row=3 + idx, column=2, value=str(item.get("title") or ""))
        summary.cell(row=3 + idx, column=3, value=str(item.get("worksheet_name") or ""))
        summary.cell(row=3 + idx, column=4, value=str(item.get("timestamp") or ""))
        summary.cell(row=3 + idx, column=5, value=str(item.get("notes") or ""))

        sheet_name = _sanitize_sheet_title(f"{idx}_{item.get('title', 'Report')}", used_names)
        ws = wb.create_sheet(title=sheet_name)
        ws.cell(row=1, column=1, value=str(item.get("title") or "")).font = title_font
        r_cursor = 3

        for tbl_spec in item.get("tables") or []:
            heading = str(tbl_spec.get("heading") or "").strip()
            if heading:
                ws.cell(row=r_cursor, column=1, value=heading).font = Font(bold=True)
                r_cursor += 1
            headers = [str(x) for x in (tbl_spec.get("headers") or [])]
            if headers:
                for c_idx, h in enumerate(headers, start=1):
                    c = ws.cell(row=r_cursor, column=c_idx, value=h)
                    c.fill = hdr_fill
                    c.font = hdr_font
                r_cursor += 1
            for row_vals in tbl_spec.get("rows") or []:
                for c_idx, val in enumerate(row_vals, start=1):
                    ws.cell(row=r_cursor, column=c_idx, value=str(val))
                r_cursor += 1
            r_cursor += 1

    if validation_info:
        v_ws = wb.create_sheet(title="Validation Audit")
        v_ws.cell(row=1, column=1, value="Validation & Audit Summary (Verification Certificate)").font = title_font
        v_ws.cell(row=3, column=1, value="Status").font = hdr_font
        v_ws.cell(row=3, column=2, value=str(validation_info.get("status_label") or validation_info.get("status") or ""))
        v_ws.cell(row=4, column=1, value="Build ID").font = hdr_font
        v_ws.cell(row=4, column=2, value=str(validation_info.get("build_id") or ""))
        v_ws.cell(row=5, column=1, value="stat_engine/ SHA-256").font = hdr_font
        v_ws.cell(row=5, column=2, value=str(validation_info.get("engine_hash") or ""))
        v_ws.cell(row=6, column=1, value="Verified Checks").font = hdr_font
        v_ws.cell(row=6, column=2, value=str(validation_info.get("benchmark_summary") or ""))
        v_ws.cell(row=8, column=1, value="#").font = hdr_font
        v_ws.cell(row=8, column=2, value="Analysis Title").font = hdr_font
        v_ws.cell(row=8, column=3, value="Dataset SHA-256").font = hdr_font
        v_ws.cell(row=8, column=4, value="Sub-Dialog & Method Parameters").font = hdr_font
        for idx, item in enumerate(items, start=1):
            v_ws.cell(row=8 + idx, column=1, value=idx)
            v_ws.cell(row=8 + idx, column=2, value=str(item.get("title") or ""))
            v_ws.cell(row=8 + idx, column=3, value=str(item.get("dataset_checksum") or "-"))
            v_ws.cell(row=8 + idx, column=4, value=str(item.get("parameters_summary") or item.get("method_spec") or "Default parameters"))

    if include_raw_data:
        for idx, item in enumerate(items, start=1):
            raw_aud = item.get("raw_audit")
            if not isinstance(raw_aud, dict):
                continue
            r_ws = wb.create_sheet(title=_sanitize_sheet_title(f"{idx}_RawAudit", used_names))
            r_ws.cell(row=1, column=1, value=f"Raw Data & Audit Log - {item.get('title', '')}").font = title_font
            r_ws.cell(row=2, column=1, value=f"Dataset SHA-256: {raw_aud.get('dataset_sha256', '-')}")
            excl_rows = raw_aud.get("excluded_rows") or []
            r_cursor = 4
            r_ws.cell(row=r_cursor, column=1, value="Excluded / Omitted Row Audit Log").font = hdr_font
            r_cursor += 1
            if excl_rows:
                for c_idx, ht in enumerate(["Row #", "Reason", "Details"], start=1):
                    r_ws.cell(row=r_cursor, column=c_idx, value=ht).font = hdr_font
                r_cursor += 1
                for ex in excl_rows:
                    r_ws.cell(row=r_cursor, column=1, value=str(ex.get("row", "")))
                    r_ws.cell(row=r_cursor, column=2, value=str(ex.get("reason", "")))
                    r_ws.cell(row=r_cursor, column=3, value=str(ex.get("detail", "")))
                    r_cursor += 1
            else:
                r_ws.cell(row=r_cursor, column=1, value="None (0 missing or manually omitted rows)")
                r_cursor += 1
            r_cursor += 1
            r_headers = [str(x) for x in (raw_aud.get("headers") or [])]
            if r_headers:
                for c_idx, ht in enumerate(r_headers, start=1):
                    c = r_ws.cell(row=r_cursor, column=c_idx, value=ht)
                    c.fill = hdr_fill
                    c.font = hdr_font
                r_cursor += 1
                for rv in raw_aud.get("rows") or []:
                    for c_idx, val in enumerate(rv, start=1):
                        r_ws.cell(row=r_cursor, column=c_idx, value=str(val))
                    r_cursor += 1

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _pdf_safe(text: Any) -> str:
    """Normalize text for built-in PDF Helvetica font (latin-1) without dropping key math symbols."""
    s = str(text or "")
    replacements = {
        "\u2265": ">=",
        "\u2264": "<=",
        "\u2260": "!=",
        "\u00b1": "+/-",
        "\u00d7": "x",
        "\u03bc": "u",
        "\u03c3": "sigma",
        "\u03b1": "alpha",
        "\u03b2": "beta",
        "\u03c7": "chi",
        "\u00b2": "^2",
        "\u2014": "-",
        "\u2013": "-",
        "\u2022": "*",
        "\u2192": "->",
        "\u2248": "~=",
    }
    for src, dst in replacements.items():
        s = s.replace(src, dst)
    return s.encode("latin-1", errors="replace").decode("latin-1")


def export_report_pdf(
    report_title: str,
    author: str,
    project_notes: str,
    items: Sequence[dict[str, Any]],
    validation_info: dict[str, Any] | None = None,
    include_raw_data: bool = False,
    study_lock: dict[str, Any] | None = None,
) -> bytes:
    """Generate an executive-grade formatted PDF Quality & Statistical Report."""
    from fpdf import FPDF
    from PIL import Image

    class _SixSigmaPDF(FPDF):
        def header(self) -> None:
            if self.page_no() == 1:
                return
            self.set_font("Helvetica", "B", 8)
            self.set_text_color(100, 116, 139)
            self.cell(0, 6, _pdf_safe(report_title or "Six Sigma Analytics Report"), align="L")
            self.ln(5)
            self.set_draw_color(226, 232, 240)
            self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
            self.ln(4)

        def footer(self) -> None:
            self.set_y(-13)
            self.set_font("Helvetica", "", 8)
            self.set_text_color(100, 116, 139)
            self.cell(0, 8, f"Six Sigma Statistical Desk  |  Page {self.page_no()}/{{nb}}", align="R")

    pdf = _SixSigmaPDF(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.set_margins(14, 14, 14)
    pdf.add_page()
    usable_w = pdf.w - pdf.l_margin - pdf.r_margin

    # Executive Title Banner
    pdf.set_fill_color(22, 59, 101)
    pdf.rect(pdf.l_margin, pdf.get_y(), usable_w, 2.2, style="F")
    pdf.ln(5)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(15, 23, 42)
    pdf.multi_cell(usable_w, 8.5, _pdf_safe(report_title or "Six Sigma Quality & Statistical Analysis Report"))

    if author.strip():
        pdf.ln(1)
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(usable_w, 5.5, _pdf_safe(f"Prepared by: {author.strip()}"), new_x="LMARGIN", new_y="NEXT")

    if study_lock and study_lock.get("locked"):
        pdf.ln(2)
        pdf.set_fill_color(239, 246, 255)
        pdf.set_draw_color(59, 130, 246)
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_text_color(30, 58, 95)
        lock_line = (
            f"FINALIZED / READ-ONLY SIGN-OFF  |  Part/Char: {study_lock.get('partNumber', '-')}  |  "
            f"Analyst: {study_lock.get('analystName', '-')}  |  UTC: {study_lock.get('lockedAtUtc', '-')}"
        )
        pdf.multi_cell(usable_w, 5.5, _pdf_safe(lock_line), border=1, fill=True)

    if project_notes.strip():
        pdf.ln(3)
        pdf.set_fill_color(244, 247, 251)
        pdf.set_draw_color(203, 213, 225)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(30, 58, 95)
        pdf.cell(usable_w, 6, "Executive Summary / Notes", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9.5)
        pdf.set_text_color(30, 41, 59)
        pdf.multi_cell(usable_w, 5, _pdf_safe(project_notes.strip()), border=1, fill=True)

    pdf.ln(4)

    for idx, item in enumerate(items):
        if idx > 0 and pdf.get_y() > pdf.h - 65:
            pdf.add_page()

        # Section Heading
        pdf.set_fill_color(231, 238, 246)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(22, 59, 101)
        pdf.cell(usable_w, 7.5, _pdf_safe(f"{idx + 1}. {item.get('title') or 'Analysis'}"), fill=True, new_x="LMARGIN", new_y="NEXT")

        meta = f"Worksheet: {item.get('worksheet_name', '')}   |   Time: {item.get('timestamp', '')}"
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(usable_w, 5.5, _pdf_safe(meta), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2)

        # Embedded High-Res Chart Images
        for b64_img in item.get("chart_images_b64") or []:
            payload = b64_img.split(",", 1)[1] if "," in b64_img else b64_img
            if not payload.strip():
                continue
            img_bytes = base64.b64decode(payload)
            with Image.open(io.BytesIO(img_bytes)) as im:
                iw, ih = im.size
            if iw <= 0 or ih <= 0:
                continue
            render_w = min(usable_w, 178.0)
            render_h = render_w * (ih / iw)
            max_img_h = pdf.h - pdf.b_margin - pdf.t_margin - 12
            if render_h > max_img_h:
                render_h = max_img_h
                render_w = render_h * (iw / ih)
            if pdf.get_y() + render_h > pdf.h - pdf.b_margin:
                pdf.add_page()
            pdf.image(io.BytesIO(img_bytes), x=pdf.l_margin, y=pdf.get_y(), w=render_w, h=render_h)
            pdf.set_y(pdf.get_y() + render_h + 3)

        # Styled Tables
        for tbl_spec in item.get("tables") or []:
            heading = str(tbl_spec.get("heading") or "").strip()
            headers = [str(x) for x in (tbl_spec.get("headers") or [])]
            rows = tbl_spec.get("rows") or []
            n_cols = max(len(headers), max((len(r) for r in rows), default=0))
            if n_cols == 0:
                continue

            if pdf.get_y() > pdf.h - 32:
                pdf.add_page()
            if heading:
                pdf.set_font("Helvetica", "B", 9.5)
                pdf.set_text_color(30, 58, 95)
                pdf.cell(usable_w, 5.5, _pdf_safe(heading), new_x="LMARGIN", new_y="NEXT")

            col_w = usable_w / n_cols
            font_sz = 8.0 if n_cols <= 6 else (7.0 if n_cols <= 10 else 6.0)
            row_h = 5.2

            if headers:
                pdf.set_fill_color(30, 58, 95)
                pdf.set_text_color(255, 255, 255)
                pdf.set_font("Helvetica", "B", font_sz)
                for c_idx in range(n_cols):
                    h_txt = headers[c_idx] if c_idx < len(headers) else ""
                    pdf.cell(col_w, row_h, _pdf_safe(h_txt)[:28], border=1, fill=True, align="C")
                pdf.ln(row_h)

            pdf.set_font("Helvetica", "", font_sz)
            for r_idx, r_vals in enumerate(rows):
                if pdf.get_y() + row_h > pdf.h - pdf.b_margin:
                    pdf.add_page()
                if r_idx % 2 == 1:
                    pdf.set_fill_color(248, 250, 252)
                    fill = True
                else:
                    pdf.set_fill_color(255, 255, 255)
                    fill = False
                pdf.set_text_color(30, 41, 59)
                for c_idx in range(n_cols):
                    val = str(r_vals[c_idx]) if c_idx < len(r_vals) else ""
                    pdf.cell(col_w, row_h, _pdf_safe(val)[:28], border=1, fill=fill, align="L" if c_idx == 0 else "R")
                pdf.ln(row_h)
            pdf.ln(3)

        item_notes = str(item.get("notes") or "").strip()
        if item_notes:
            pdf.set_font("Helvetica", "B", 9)
            pdf.set_text_color(30, 58, 95)
            pdf.write(5, "Analyst Notes: ")
            pdf.set_font("Helvetica", "", 9)
            pdf.set_text_color(51, 65, 85)
            pdf.write(5, _pdf_safe(item_notes))
            pdf.ln(7)

        if include_raw_data and isinstance(item.get("raw_audit"), dict):
            raw_aud = item["raw_audit"]
            if pdf.get_y() > pdf.h - 45:
                pdf.add_page()
            pdf.set_font("Helvetica", "B", 9.5)
            pdf.set_text_color(30, 58, 95)
            pdf.cell(usable_w, 5.5, "PPAP / IATF Raw Dataset & Excluded-Row Audit Log", new_x="LMARGIN", new_y="NEXT")
            raw_sha = str(raw_aud.get("dataset_sha256") or item.get("dataset_checksum") or "-")
            n_miss = raw_aud.get("n_missing")
            omit_pts = raw_aud.get("omit_points") or []
            skipped_sg = raw_aud.get("skipped_subgroups") or []
            excl_rows = raw_aud.get("excluded_rows") or []
            meta_txt = f"Dataset SHA-256: {raw_sha}  |  Missing/Excluded Count: {n_miss if n_miss is not None else len(excl_rows)}"
            if omit_pts:
                meta_txt += f"  |  Omitted Points: {', '.join(str(x) for x in omit_pts)}"
            if skipped_sg:
                meta_txt += f"  |  Skipped Subgroups: {', '.join(str(x) for x in skipped_sg)}"
            pdf.set_font("Helvetica", "", 8.0)
            pdf.set_text_color(71, 85, 105)
            pdf.multi_cell(usable_w, 4.5, _pdf_safe(meta_txt), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1)

            if excl_rows:
                ex_ws = [16.0, 44.0, usable_w - 60.0]
                pdf.set_fill_color(30, 58, 95)
                pdf.set_text_color(255, 255, 255)
                pdf.set_font("Helvetica", "B", 7.5)
                for cw, ht in zip(ex_ws, ["Row #", "Reason", "Affected Columns / Values"]):
                    pdf.cell(cw, 4.8, ht, border=1, fill=True, align="C")
                pdf.ln(4.8)
                pdf.set_font("Helvetica", "", 7.2)
                for e_idx, ex in enumerate(excl_rows):
                    if pdf.get_y() + 5 > pdf.h - pdf.b_margin:
                        pdf.add_page()
                    fill = e_idx % 2 == 1
                    pdf.set_fill_color(248, 250, 252) if fill else pdf.set_fill_color(255, 255, 255)
                    pdf.set_text_color(30, 41, 59)
                    vals = [str(ex.get("row", "")), str(ex.get("reason", ""))[:26], str(ex.get("detail", ""))[:72]]
                    for cw, ev in zip(ex_ws, vals):
                        pdf.cell(cw, 4.6, _pdf_safe(ev), border=1, fill=fill, align="L")
                    pdf.ln(4.6)
                pdf.ln(2)
            else:
                pdf.set_font("Helvetica", "", 8.0)
                pdf.cell(usable_w, 4.6, "Excluded Rows: None (0 missing or manually omitted rows).", new_x="LMARGIN", new_y="NEXT")
                pdf.ln(1)

            r_headers = [str(x) for x in (raw_aud.get("headers") or [])]
            r_rows = raw_aud.get("rows") or []
            if r_headers and r_rows:
                n_rc = len(r_headers)
                cw = usable_w / n_rc
                f_sz = 7.5 if n_rc <= 6 else (6.5 if n_rc <= 10 else 5.5)
                pdf.set_fill_color(30, 58, 95)
                pdf.set_text_color(255, 255, 255)
                pdf.set_font("Helvetica", "B", f_sz)
                for ht in r_headers:
                    pdf.cell(cw, 4.6, _pdf_safe(ht)[:20], border=1, fill=True, align="C")
                pdf.ln(4.6)
                pdf.set_font("Helvetica", "", f_sz)
                for r_idx, rv in enumerate(r_rows):
                    if pdf.get_y() + 4.5 > pdf.h - pdf.b_margin:
                        pdf.add_page()
                        pdf.set_fill_color(30, 58, 95)
                        pdf.set_text_color(255, 255, 255)
                        pdf.set_font("Helvetica", "B", f_sz)
                        for ht in r_headers:
                            pdf.cell(cw, 4.6, _pdf_safe(ht)[:20], border=1, fill=True, align="C")
                        pdf.ln(4.6)
                        pdf.set_font("Helvetica", "", f_sz)
                    fill = r_idx % 2 == 1
                    pdf.set_fill_color(248, 250, 252) if fill else pdf.set_fill_color(255, 255, 255)
                    pdf.set_text_color(30, 41, 59)
                    for c_idx in range(n_rc):
                        val = str(rv[c_idx]) if c_idx < len(rv) else ""
                        pdf.cell(cw, 4.4, _pdf_safe(val)[:20], border=1, fill=fill, align="C" if c_idx == 0 else "R")
                    pdf.ln(4.4)
                pdf.ln(3)

        pdf.ln(3)

    if validation_info:
        if pdf.get_y() > pdf.h - 85:
            pdf.add_page()
        pdf.set_fill_color(236, 253, 245) if validation_info.get("verified") else pdf.set_fill_color(254, 243, 199)
        pdf.set_draw_color(16, 185, 129) if validation_info.get("verified") else pdf.set_draw_color(217, 119, 6)
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(
            usable_w,
            7.5,
            _pdf_safe("Validation & Audit Summary - Software Verification Certificate"),
            border=1,
            fill=True,
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.ln(2)

        is_ver = bool(validation_info.get("verified"))
        status_txt = str(validation_info.get("status_label") or validation_info.get("status") or "NOT VALIDATED")
        cert_pairs = [
            ("Engine Integrity", status_txt),
            ("Build ID / Version", f"{validation_info.get('build_id', '')}  (v{validation_info.get('app_version', '0.1.0')})"),
            ("stat_engine/ SHA-256", str(validation_info.get("engine_hash") or "")),
            ("Checks Passed", str(validation_info.get("benchmark_summary") or "")),
            ("Standards", ", ".join(validation_info.get("standards") or [])),
        ]
        for k_lbl, v_lbl in cert_pairs:
            pdf.set_font("Helvetica", "B", 8.5)
            pdf.set_text_color(30, 58, 95)
            pdf.cell(38, 5, _pdf_safe(f"{k_lbl}:"), border=0)
            pdf.set_font("Helvetica", "", 8.5)
            pdf.set_text_color(30, 41, 59)
            pdf.multi_cell(usable_w - 38, 5, _pdf_safe(v_lbl), new_x="LMARGIN", new_y="NEXT")

        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(30, 58, 95)
        pdf.cell(usable_w, 6, "Pinned Analysis Audit Trail & Dataset Checksums", new_x="LMARGIN", new_y="NEXT")

        col_ws = [10.0, 46.0, 26.0, 32.0, usable_w - 114.0]
        aud_headers = ["#", "Analysis", "Worksheet", "Dataset SHA-256", "Sub-Dialog & Method Parameters"]
        pdf.set_fill_color(30, 58, 95)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 7.5)
        for cw, ht in zip(col_ws, aud_headers):
            pdf.cell(cw, 5.2, _pdf_safe(ht), border=1, fill=True, align="C")
        pdf.ln(5.2)

        pdf.set_font("Helvetica", "", 7.2)
        for idx, item in enumerate(items, start=1):
            if pdf.get_y() + 6 > pdf.h - pdf.b_margin:
                pdf.add_page()
            fill = idx % 2 == 0
            pdf.set_fill_color(248, 250, 252) if fill else pdf.set_fill_color(255, 255, 255)
            pdf.set_text_color(30, 41, 59)
            params_s = str(item.get("parameters_summary") or item.get("method_spec") or "Default parameters")
            ds_chk = str(item.get("dataset_checksum") or "-")[:16]
            row_cells = [
                str(idx),
                str(item.get("title") or "")[:30],
                str(item.get("worksheet_name") or "")[:16],
                ds_chk,
                params_s[:64],
            ]
            for c_i, (cw, val) in enumerate(zip(col_ws, row_cells)):
                pdf.cell(cw, 5.0, _pdf_safe(val), border=1, fill=fill, align="C" if c_i == 0 else "L")
            pdf.ln(5.0)

    raw_out = pdf.output()
    return bytes(raw_out)


def export_validation_package_pdf(
    validation_info: dict[str, Any],
    manifest: dict[str, Any] | None = None,
) -> bytes:
    """Generate a standalone IATF 16949 / AIAG QMS Software Validation Certificate PDF."""
    from fpdf import FPDF

    class _CertPDF(FPDF):
        def header(self) -> None:
            if self.page_no() == 1:
                return
            self.set_font("Helvetica", "B", 8)
            self.set_text_color(100, 116, 139)
            self.cell(0, 6, "Six Sigma Desktop - IATF 16949 / AIAG QMS Software Validation Certificate", align="L")
            self.ln(5)
            self.set_draw_color(226, 232, 240)
            self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
            self.ln(4)

        def footer(self) -> None:
            self.set_y(-13)
            self.set_font("Helvetica", "", 8)
            self.set_text_color(100, 116, 139)
            self.cell(0, 8, f"Six Sigma QMS Validation Record  |  Page {self.page_no()}/{{nb}}", align="R")

    pdf = _CertPDF(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.set_margins(14, 14, 14)
    pdf.add_page()
    usable_w = pdf.w - pdf.l_margin - pdf.r_margin

    # Header banner
    pdf.set_fill_color(22, 59, 101)
    pdf.rect(pdf.l_margin, pdf.get_y(), usable_w, 2.4, style="F")
    pdf.ln(5)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(15, 23, 42)
    pdf.multi_cell(usable_w, 7.5, "Six Sigma Desktop - Software Validation Certificate")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(usable_w, 5.5, "IATF 16949 / AIAG MSA & SPC Audit Binder Verification Record", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    is_ver = bool(validation_info.get("verified"))
    pdf.set_fill_color(236, 253, 245) if is_ver else pdf.set_fill_color(254, 243, 199)
    pdf.set_draw_color(16, 185, 129) if is_ver else pdf.set_draw_color(217, 119, 6)
    pdf.set_font("Helvetica", "B", 10.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(
        usable_w,
        7.5,
        _pdf_safe(f"Verification Status: {validation_info.get('status_label') or validation_info.get('status') or 'UNKNOWN'}"),
        border=1,
        fill=True,
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(3)

    summary_rows = [
        ("Application Version", f"{validation_info.get('app_version', '0.1.0')}  (Build ID: {validation_info.get('build_id', '')})"),
        ("Validation Timestamp (UTC)", str(validation_info.get("build_timestamp") or "N/A")),
        ("Manifest Engine SHA-256", str(validation_info.get("engine_hash") or "")),
        ("Live Runtime SHA-256", str(validation_info.get("runtime_hash") or "")),
        ("Engine Python Modules", str(validation_info.get("engine_file_count") or 0)),
        ("Reference Tolerance", str(validation_info.get("tolerance", 1e-3))),
        ("Checks Passed Summary", str(validation_info.get("benchmark_summary") or "")),
        (
            "Verification Breakdown",
            f"NIST StRD: {validation_info.get('nist_passed', 0)}/{validation_info.get('nist_total', 0)} datasets | "
            f"Hand-Calculated Ref: {validation_info.get('reference_passed', 0)}/{validation_info.get('reference_total', 0)} | "
            f"Automated Pytest: {validation_info.get('pytest_passed', 0)} passed",
        ),
    ]
    for k_lbl, v_lbl in summary_rows:
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(30, 58, 95)
        pdf.cell(48, 5.2, _pdf_safe(f"{k_lbl}:"))
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(30, 41, 59)
        pdf.multi_cell(usable_w - 48, 5.2, _pdf_safe(v_lbl), new_x="LMARGIN", new_y="NEXT")

    standards = validation_info.get("standards") or []
    if standards:
        pdf.ln(2)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(22, 59, 101)
        pdf.cell(usable_w, 6, "1. Authoritative Reference Standards", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(30, 41, 59)
        for st in standards:
            pdf.multi_cell(usable_w, 4.8, _pdf_safe(f"- {st}"), new_x="LMARGIN", new_y="NEXT")

    nist_results = ((manifest or {}).get("nist_strd") or {}).get("results") or []
    if nist_results:
        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(22, 59, 101)
        pdf.cell(usable_w, 6, f"2. NIST StRD Certified Dataset Results ({len(nist_results)} Datasets)", new_x="LMARGIN", new_y="NEXT")
        c_ws = [38.0, 26.0, 22.0, 24.0, 24.0, usable_w - 134.0]
        headers = ["Category", "Dataset", "Difficulty", "Min LRE Req", "Achieved LRE", "Status"]
        pdf.set_fill_color(30, 58, 95)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 8)
        for cw, ht in zip(c_ws, headers):
            pdf.cell(cw, 5.2, ht, border=1, fill=True, align="C")
        pdf.ln(5.2)
        pdf.set_font("Helvetica", "", 7.8)
        for idx, row in enumerate(nist_results):
            if pdf.get_y() + 5 > pdf.h - pdf.b_margin:
                pdf.add_page()
                pdf.set_fill_color(30, 58, 95)
                pdf.set_text_color(255, 255, 255)
                pdf.set_font("Helvetica", "B", 8)
                for cw, ht in zip(c_ws, headers):
                    pdf.cell(cw, 5.2, ht, border=1, fill=True, align="C")
                pdf.ln(5.2)
                pdf.set_font("Helvetica", "", 7.8)
            fill = idx % 2 == 1
            pdf.set_fill_color(248, 250, 252) if fill else pdf.set_fill_color(255, 255, 255)
            pdf.set_text_color(30, 41, 59)
            status_s = "PASS" if row.get("passed") else f"FAIL ({row.get('error') or 'Below threshold'})"
            cells = [
                str(row.get("group") or ""),
                str(row.get("dataset") or ""),
                str(row.get("difficulty") or ""),
                str(row.get("threshold") or ""),
                str(row.get("min_lre") or ""),
                status_s,
            ]
            for ci, (cw, cv) in enumerate(zip(c_ws, cells)):
                pdf.cell(cw, 4.8, _pdf_safe(cv)[:36], border=1, fill=fill, align="L" if ci < 2 else "C")
            pdf.ln(4.8)

    specs = validation_info.get("method_specs") or {}
    if specs:
        pdf.ln(4)
        if pdf.get_y() > pdf.h - 45:
            pdf.add_page()
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(22, 59, 101)
        pdf.cell(usable_w, 6, "3. Statistical Engine Method Specifications", new_x="LMARGIN", new_y="NEXT")
        m_ws = [38.0, usable_w - 38.0]
        pdf.set_fill_color(30, 58, 95)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 8)
        pdf.cell(m_ws[0], 5.2, "Tool Key", border=1, fill=True, align="L")
        pdf.cell(m_ws[1], 5.2, "Algorithm & Standard Basis", border=1, fill=True, align="L")
        pdf.ln(5.2)
        pdf.set_font("Helvetica", "", 7.3)
        for idx, (m_key, m_desc) in enumerate(specs.items()):
            if m_key == "default":
                continue
            if pdf.get_y() + 5 > pdf.h - pdf.b_margin:
                pdf.add_page()
            fill = idx % 2 == 1
            pdf.set_fill_color(248, 250, 252) if fill else pdf.set_fill_color(255, 255, 255)
            pdf.set_text_color(30, 41, 59)
            pdf.cell(m_ws[0], 4.8, _pdf_safe(m_key)[:26], border=1, fill=fill, align="L")
            pdf.cell(m_ws[1], 4.8, _pdf_safe(m_desc)[:100], border=1, fill=fill, align="L")
            pdf.ln(4.8)

    return bytes(pdf.output())
