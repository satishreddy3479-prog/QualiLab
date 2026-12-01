"""Verification suite for dynamic chart sizing, LTTB downsampling, DataZoom, and PDF/DOCX export."""

from __future__ import annotations

import base64
import io
import json
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from backend.api import app

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
CHART_ENGINE_TS = FRONTEND / "src" / "utils" / "chartEngine.ts"
ESBUILD = FRONTEND / "node_modules" / ".bin" / ("esbuild.cmd" if Path("C:/").exists() else "esbuild")

client = TestClient(app)


def _run_chart_engine_node(js_script: str) -> dict:
    """Bundle chartEngine.ts to CommonJS using esbuild and evaluate assertions in Node."""
    bundled = subprocess.run(
        [
            str(ESBUILD),
            str(CHART_ENGINE_TS),
            "--bundle",
            "--platform=node",
            "--format=cjs",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    full_code = f"""
const exports = {{}};
const module = {{ exports }};
{bundled.stdout}
const ce = module.exports;
{js_script}
"""
    res = subprocess.run(
        ["node", "-e", full_code],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout)


def test_chart_engine_dynamic_sizing_and_labels():
    result = _run_chart_engine_node(
        """
const h3 = ce.computeHorizontalBarHeight(3);
const h15 = ce.computeHorizontalBarHeight(15);
const h50 = ce.computeHorizontalBarHeight(50);

const shortAxis = ce.computeSmartCategoryAxis(["A", "B", "C", "D"], 800);
const long50Labels = Array.from({ length: 50 }, (_, i) => `Very_Long_Defect_Category_${i + 1}`);
const denseAxis = ce.computeSmartCategoryAxis(long50Labels, 640);

const rightMargin = ce.computeRightMarginForPills(["UCL=105.432", "CL=100.000", "LCL=94.568"]);

const zoom10 = ce.buildWideDataZoom(10);
const zoom120 = ce.buildWideDataZoom(120);

console.log(JSON.stringify({
  h3, h15, h50,
  shortRotate: shortAxis.rotate,
  denseRotate: denseAxis.rotate,
  denseBottom: denseAxis.bottomMargin,
  rightMargin,
  zoom10Types: zoom10.map(z => z.type),
  zoom120Types: zoom120.map(z => z.type),
}));
"""
    )
    assert result["h3"] == 320
    assert 600 <= result["h15"] <= 660
    assert result["h50"] == 960
    assert result["shortRotate"] == 0
    assert result["denseRotate"] in (30, 45)
    assert result["denseBottom"] >= 54
    assert result["rightMargin"] >= 76
    assert "slider" not in result["zoom10Types"]
    assert "slider" in result["zoom120Types"]


def test_chart_engine_lttb_50k_points_and_customizations():
    result = _run_chart_engine_node(
        """
const xs10 = Array.from({ length: 10 }, (_, i) => i + 1);
const ys10 = xs10.map(x => x * 2);
const small = ce.lttbDownsampleXY(xs10, ys10, 2000);

const n = 50000;
const xs50k = new Array(n);
const ys50k = new Array(n);
for (let i = 0; i < n; i++) {
  xs50k[i] = i;
  ys50k[i] = Math.sin(i * 0.01) * 10;
}
ys50k[25001] = 9999.0; // critical outlier spike
const large = ce.lttbDownsampleXY(xs50k, ys50k, 2000);
const maxDownsampledY = Math.max(...large.ys);

const baseOpt = {
  title: { text: "Orig" },
  xAxis: { type: "value" },
  yAxis: { type: "value" },
  series: [{ name: "S1", type: "line", data: [[1, 2], [2, 4]] }],
};
const customized = ce.applyChartCustomizations(baseOpt, {
  title: "Custom Title",
  subtitle: "Sub",
  xLabel: "Time (s)",
  yLabel: "Pressure",
  yMin: 0,
  yMax: 100,
  paletteId: "okabe-ito",
  showDataLabels: true,
  referenceLines: [{ id: "r1", axis: "y", value: 50, label: "Target=50", color: "#dc2626" }],
}, "#0f172a", "#64748b");

console.log(JSON.stringify({
  smallSampled: small.sampled,
  smallLen: small.xs.length,
  largeSampled: large.sampled,
  largeLen: large.xs.length,
  maxDownsampledY,
  customTitle: customized.title.text,
  customSub: customized.title.subtext,
  customYMin: customized.yAxis.min,
  customYMax: customized.yAxis.max,
  hasRefLine: customized.series[0].markLine.data.some(d => d.yAxis === 50),
  labelShow: customized.series[0].label.show,
  palette0: customized.color[0],
}));
"""
    )
    assert result["smallSampled"] is False
    assert result["smallLen"] == 10
    assert result["largeSampled"] is True
    assert result["largeLen"] == 2000
    assert result["maxDownsampledY"] == 9999.0
    assert result["customTitle"] == "Custom Title"
    assert result["customSub"] == "Sub"
    assert result["customYMin"] == 0
    assert result["customYMax"] == 100
    assert result["hasRefLine"] is True
    assert result["labelShow"] is True
    assert result["palette0"] == "#0072B2"


def test_graph_builder_pdf_and_docx_export_with_resized_chart():
    from PIL import Image

    buf = io.BytesIO()
    img = Image.new("RGB", (640, 360), color=(37, 99, 235))
    img.save(buf, format="PNG")
    b64_img = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    report_req = {
        "report_title": "Graph Builder Visual Report",
        "author": "QA Lead",
        "project_notes": "Resized 16:9 chart export verification.",
        "format": "pdf",
        "items": [
            {
                "title": "Scatter: Pressure vs Temperature",
                "worksheet_name": "Worksheet 1",
                "timestamp": "09:15:00",
                "notes": "OLS R² = 94.2%",
                "chart_images_b64": [b64_img],
                "sections": [],
            }
        ],
    }
    res_pdf = client.post("/api/export/report", json=report_req)
    assert res_pdf.status_code == 200
    assert res_pdf.content.startswith(b"%PDF-")
    assert len(res_pdf.content) > 1500

    res_docx = client.post("/api/export/report", json={**report_req, "format": "docx"})
    assert res_docx.status_code == 200
    assert len(res_docx.content) > 3000


def test_theme_tokens_category_badges_and_kpi_tiles():
    css = (FRONTEND / "src" / "styles.css").read_text(encoding="utf-8")
    for token in (
        "--bg-canvas: #F5F7FB",
        "--bg-canvas: #0A0E17",
        "--space-1: 4px",
        "--radius-lg: 14px",
        '[data-accent="indigo"]',
        '[data-accent="emerald"]',
        '[data-accent="cyan"]',
        '[data-accent="coral"]',
    ):
        assert token in css, f"Missing theme token {token} in styles.css"

    insights_ts = FRONTEND / "src" / "utils" / "insights.ts"
    bundled = subprocess.run(
        [str(ESBUILD), str(insights_ts), "--bundle", "--platform=node", "--format=cjs"],
        capture_output=True,
        text=True,
        check=True,
    )
    js_code = f"""
const exports = {{}};
const module = {{ exports }};
{bundled.stdout}
const ins = module.exports;
const cats = [
  ins.getToolCategoryMeta("descriptive").key,
  ins.getToolCategoryMeta("capability-sixpack").key,
  ins.getToolCategoryMeta("imr-chart").key,
  ins.getToolCategoryMeta("doe-analyze").key,
  ins.getToolCategoryMeta("rel-weibull").key,
];
const kpisCap = ins.computeKpiTiles({{
  id: "1",
  title: "Cap",
  toolId: "capability-normal",
  worksheetId: "w1",
  worksheetName: "WS1",
  timestamp: "10:00",
  payload: {{
    potential_within: {{ cp: 1.5, cpk: 1.42 }},
    overall: {{ ppk: 1.38 }},
    performance_ppm: {{ observed: {{ ppm_total: 12.5 }} }},
  }},
}});
const catLabels = [
  ins.getToolCategoryMeta("capability-normal").label,
  ins.getToolCategoryMeta("gage-rr").label,
  ins.getToolCategoryMeta("pareto-chart").label,
];
console.log(JSON.stringify({{ cats, catLabels, kpisCap }}));
"""
    res = subprocess.run(["node", "-"], input=js_code, capture_output=True, text=True, check=True)
    parsed = json.loads(res.stdout)
    assert parsed["cats"] == ["basic", "quality", "spc", "doe-mv", "ts-rel"]
    assert parsed["catLabels"] == ["CAPABILITY ANALYSIS", "MEASUREMENT SYSTEMS (MSA)", "QUALITY TOOLS"]
    assert parsed["kpisCap"][0]["label"] == "Cpk (Within)"
    assert parsed["kpisCap"][0]["value"] == "1.42"
    assert parsed["kpisCap"][0]["tone"] == "good"


def test_report_plate_defaults_and_hd_presets():
    chart_engine_ts = FRONTEND / "src" / "utils" / "chartEngine.ts"
    hd_export_ts = FRONTEND / "src" / "utils" / "hdExport.ts"
    bundled_ce = subprocess.run(
        [str(ESBUILD), str(chart_engine_ts), "--bundle", "--platform=node", "--format=cjs"],
        capture_output=True,
        text=True,
        check=True,
    )
    bundled_hd = subprocess.run(
        [str(ESBUILD), str(hd_export_ts), "--bundle", "--platform=node", "--format=cjs"],
        capture_output=True,
        text=True,
        check=True,
    )
    js_code = f"""
const exports1 = {{}};
const module1 = {{ exports: exports1 }};
((module, exports) => {{ {bundled_ce.stdout} }})(module1, exports1);
const ce = module1.exports;

const exports2 = {{}};
const module2 = {{ exports: exports2 }};
((module, exports) => {{ {bundled_hd.stdout} }})(module2, exports2);
const hd = module2.exports;

const base = {{
  title: {{ text: "Test Chart" }},
  grid: {{ left: 40, right: 20, top: 20, bottom: 30 }},
  xAxis: {{ type: "value" }},
  yAxis: {{ type: "value" }},
  series: [{{ type: "line", data: [[1, 2]] }}],
}};
const lightPlate = ce.applyPublicationPlateDefaults(base, "#0F172A", "#64748B", false, false, "Sub");
const darkPlate = ce.applyPublicationPlateDefaults(base, "#F1F5F9", "#94A3B8", true, false);
console.log(JSON.stringify({{
  lightPlate,
  darkBorder: darkPlate.grid.borderColor,
  presets: hd.HD_RESOLUTION_PRESETS,
}}));
"""
    res = subprocess.run(["node", "-"], input=js_code, capture_output=True, text=True, check=True)
    parsed = json.loads(res.stdout)
    lp = parsed["lightPlate"]
    assert lp["title"]["left"] == "center"
    assert lp["title"]["textStyle"]["fontSize"] == 15
    assert lp["title"]["textStyle"]["fontWeight"] == 600
    assert lp["title"]["subtext"] == "Sub"
    assert lp["grid"]["show"] is True
    assert lp["grid"]["borderColor"] == "#CBD5E1"
    assert parsed["darkBorder"] == "#334155"
    assert lp["xAxis"]["axisTick"]["show"] is True
    assert lp["xAxis"]["axisTick"]["inside"] is False
    assert lp["yAxis"]["axisTick"]["show"] is True
    assert parsed["presets"]["standard"]["dpi"] == 150
    assert parsed["presets"]["print"]["dpi"] == 300
    assert parsed["presets"]["poster"]["dpi"] == 600


def test_global_collision_guards_in_plate_defaults():
    """Verify title/subtext clearance, vertical markLine inner clamping & staggering, and Y-axis title centering."""
    js_script = """
const opt = {
  title: { text: "Probability Distribution Plot", subtext: "Shaded P = 0.2119 (21.19%) • x1=360" },
  grid: { left: 18, right: 20, top: 52, bottom: 38, containLabel: true },
  xAxis: { type: "value", name: "X" },
  yAxis: { type: "value", name: "Density" },
  series: [{
    name: "Density",
    type: "line",
    data: [[200, 0], [400, 0.008]],
    markLine: {
      data: [
        { xAxis: 360, label: { formatter: "360" } },
        { xAxis: 440, label: { formatter: "440" } },
      ],
    },
  }],
};
const plated = ce.applyPublicationPlateDefaults(opt, "#0F172A", "#64748B", false, false);
console.log(JSON.stringify({
  top: plated.grid.top,
  xLoc: plated.xAxis.nameLocation,
  yLoc: plated.yAxis.nameLocation,
  yGap: plated.yAxis.nameGap,
  mlLabels: plated.series[0].markLine.data.map((d) => d.label),
}));
"""
    res = _run_chart_engine_node(js_script)
    assert res["top"] >= 68
    assert res["xLoc"] == "middle"
    assert res["yLoc"] == "middle"
    assert res["yGap"] >= 48
    assert res["mlLabels"][0]["position"] == "insideEndTop"
    assert res["mlLabels"][1]["position"] == "insideEndTop"
    assert res["mlLabels"][0]["distance"] != res["mlLabels"][1]["distance"]
