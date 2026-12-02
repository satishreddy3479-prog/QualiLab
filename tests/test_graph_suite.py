"""Comprehensive test suite for all 24 Minitab Graph Menu items, math helpers, and backend APIs."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from backend.api import app

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
ESBUILD = FRONTEND / "node_modules" / ".bin" / ("esbuild.cmd" if Path("C:/").exists() else "esbuild")

client = TestClient(app)


def test_graph_menu_structure_and_client_math(tmp_path: Path):
    """Verify all 6 Minitab Graph Menu sections, 25 graph types, Weibull quartiles, and tCrit975."""
    dialog_ts = FRONTEND / "src" / "components" / "GraphBuilderDialog.tsx"
    chart_ts = FRONTEND / "src" / "components" / "GraphBuilderChart.tsx"
    dlg_out = tmp_path / "dlg.cjs"
    ch_out = tmp_path / "ch.cjs"

    for src, dst in ((dialog_ts, dlg_out), (chart_ts, ch_out)):
        subprocess.run(
            [
                str(ESBUILD),
                str(src),
                "--bundle",
                "--platform=node",
                "--format=cjs",
                "--external:react",
                "--external:react/*",
                "--external:echarts",
                "--external:lucide-react",
                f"--outfile={dst}",
            ],
            capture_output=True,
            text=True,
            check=True,
        )

    js_check = f"""
const M = require("module");
const origLoad = M._load;
M._load = (req, parent, isMain) => {{
  if (req === "react" || req.startsWith("react/") || req === "echarts" || req === "lucide-react") {{
    return new Proxy({{}}, {{ get: (_, k) => (k === "__esModule" ? true : () => null) }});
  }}
  return origLoad(req, parent, isMain);
}};
const dlg = require({json.dumps(str(dlg_out))});
const ch = require({json.dumps(str(ch_out))});

const groups = dlg.GRAPH_MENU_GROUPS.map(g => g.group);
const allIds = dlg.GRAPH_MENU_GROUPS.flatMap(g => g.items.map(i => i.id));
const sorted = [11.8, 11.9, 12.0, 12.1, 12.2, 12.3, 12.4, 12.5];
const q1 = ch.weibullPercentile(sorted, 0.25);
const med = ch.weibullPercentile(sorted, 0.50);
const q3 = ch.weibullPercentile(sorted, 0.75);
const t9 = ch.tCrit975(9);
const t40 = ch.tCrit975(40);
console.log(JSON.stringify({{ groups, allIds, q1, med, q3, t9, t40 }}));
"""
    script_file = tmp_path / "check_graph_suite.cjs"
    script_file.write_text(js_check, encoding="utf-8")
    res = subprocess.run(["node", str(script_file)], capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)

    assert data["groups"] == [
        "Scatter & Multivariate",
        "Distribution",
        "Group Comparison",
        "Categorical & Matrix",
        "Time Series",
        "3D & Surface",
    ]
    expected_ids = {
        "scatter", "binned-scatter", "matrix-plot", "correlogram", "bubble", "marginal-plot",
        "histogram", "dotplot", "stem-and-leaf", "probability-plot", "ecdf", "prob-dist",
        "boxplot", "interval", "individual-value", "line-summary", "parallel-coords",
        "bar", "pareto", "heatmap", "pie",
        "time-series", "area-graph",
        "contour-plot", "scatter-3d", "surface-3d",
    }
    assert set(data["allIds"]) == expected_ids
    assert abs(data["q1"] - 11.925) < 1e-6
    assert abs(data["med"] - 12.15) < 1e-6
    assert abs(data["q3"] - 12.375) < 1e-6
    assert abs(data["t9"] - 2.2622) < 1e-4
    assert abs(data["t40"] - 2.0211) < 5e-4


def test_stem_and_leaf_depths_and_quartiles():
    res = client.post(
        "/api/graph/stem-and-leaf",
        json={"values": [12.1, 12.5, "*", 11.8, 12.4, 12.0, 12.2, 11.9, 12.3], "variable_name": "Diameter"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["n"] == 8
    assert body["n_missing"] == 1
    assert abs(body["quartiles"]["q1"] - 11.925) < 1e-4
    assert abs(body["quartiles"]["median"] - 12.15) < 1e-4
    assert abs(body["quartiles"]["q3"] - 12.375) < 1e-4
    assert any(row["is_median"] and row["depth"].startswith("(") for row in body["stems"])
    assert "Leaf Unit" in "\n".join(body["text_lines"])

    bad = client.post("/api/graph/stem-and-leaf", json={"values": [5.0], "variable_name": "TooShort"})
    assert bad.status_code == 422


def test_probability_plot_suite_distributions():
    vals = [10.1, 10.4, 11.2, 11.8, 12.0, 12.5, 13.1, 13.8, 14.2, 15.0]
    for dist in ("normal", "weibull", "lognormal", "exponential"):
        res = client.post(
            "/api/graph/probability-plot-suite",
            json={"values": vals, "variable_name": "CycleTime", "distribution": dist},
        )
        assert res.status_code == 200
        d = res.json()
        assert d["distribution"] == dist
        assert d["n"] == 10
        # Benard's median rank for i=1, n=10: (1 - 0.3)/(10 + 0.4) * 100 = 6.730769%
        assert abs(d["points"]["percent"][0] - (0.7 / 10.4) * 100.0) < 1e-5
        assert d["anderson_darling"]["ad"] > 0
        assert all(lo < hi for lo, hi in zip(d["confidence_bands"]["x_low"], d["confidence_bands"]["x_high"]))

    # Non-positive values must cleanly return HTTP 422 for Weibull
    neg_res = client.post(
        "/api/graph/probability-plot-suite",
        json={"values": [-1.0, 2.0, 3.0, 4.0, 5.0], "variable_name": "X", "distribution": "weibull"},
    )
    assert neg_res.status_code == 422


def test_probability_distribution_plot_all_distributions_and_tails():
    # Normal right tail 0.05 -> 1.6449
    r_norm = client.post(
        "/api/graph/probability-distribution",
        json={"distribution": "normal", "params": {"mean": 0, "stdev": 1}, "shade_mode": "probability", "tail": "right", "prob": 0.05},
    )
    assert r_norm.status_code == 200
    assert abs(r_norm.json()["c_high"] - 1.64485) < 1e-3

    # Student t df=10 two-tailed 0.05 -> ±2.2281
    r_t = client.post(
        "/api/graph/probability-distribution",
        json={"distribution": "t", "params": {"df": 10}, "shade_mode": "probability", "tail": "both", "prob": 0.05},
    )
    assert r_t.status_code == 200
    assert abs(r_t.json()["c_high"] - 2.2281) < 1e-3
    assert abs(r_t.json()["shaded_prob"] - 0.05) < 1e-4

    # Chi-Square df=5 right tail 0.05 -> 11.0705
    r_chi = client.post(
        "/api/graph/probability-distribution",
        json={"distribution": "chi2", "params": {"df": 5}, "shade_mode": "probability", "tail": "right", "prob": 0.05},
    )
    assert r_chi.status_code == 200
    assert abs(r_chi.json()["c_high"] - 11.0705) < 1e-3

    # Middle X interval on Normal(0, 1): [-1.96, 1.96] -> ~0.9500
    r_mid = client.post(
        "/api/graph/probability-distribution",
        json={"distribution": "normal", "params": {"mean": 0, "stdev": 1}, "shade_mode": "x", "tail": "middle", "x1": -1.96, "x2": 1.96},
    )
    assert r_mid.status_code == 200
    assert abs(r_mid.json()["shaded_prob"] - 0.95) < 1e-3

    # Discrete Binomial & Poisson + F & Weibull smoke checks
    for payload in (
        {"distribution": "f", "params": {"dfn": 3, "dfd": 20}, "shade_mode": "probability", "tail": "right", "prob": 0.05},
        {"distribution": "weibull", "params": {"shape": 2.0, "scale": 100.0}, "shade_mode": "probability", "tail": "left", "prob": 0.1},
        {"distribution": "binomial", "params": {"n": 20, "p": 0.3}, "shade_mode": "x", "tail": "right", "x1": 8},
        {"distribution": "poisson", "params": {"mean": 5.0}, "shade_mode": "x", "tail": "left", "x1": 4},
    ):
        resp = client.post("/api/graph/probability-distribution", json=payload)
        assert resp.status_code == 200
        assert 0.0 <= resp.json()["shaded_prob"] <= 1.0

    # View Single Binomial(n=500, p=0.01): frames active mass [0..14] instead of 0..500!
    r_binom_single = client.post(
        "/api/graph/probability-distribution",
        json={"distribution": "binomial", "params": {"trials": 500, "p": 0.01}, "view_mode": "single"},
    )
    assert r_binom_single.status_code == 200
    d_bs = r_binom_single.json()
    assert d_bs["is_discrete"] is True
    assert d_bs["view_mode"] == "single"
    assert d_bs["subtitle"] == "Binomial, n=500, p=0.01"
    assert d_bs["xs"][0] == 0 and d_bs["xs"][-1] <= 18
    assert abs(d_bs["ys"][1] - (500.0 * 0.01 * (0.99 ** 499))) < 1e-10
    assert all(m is False for m in d_bs["shaded_mask"])

    # Vary Parameters & Two Distributions overlay
    r_vary = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "normal",
            "params": {"mean": 0, "stdev": 1},
            "view_mode": "vary_params",
            "compare_params": [{"mean": 2, "stdev": 1.5}],
        },
    )
    assert r_vary.status_code == 200
    assert len(r_vary.json()["extra_series"]) == 2

    r_two = client.post(
        "/api/graph/probability-distribution",
        json={
            "distribution": "normal",
            "params": {"mean": 0, "stdev": 1},
            "view_mode": "two_distributions",
            "second_distribution": "t",
            "second_params": {"df": 5},
        },
    )
    assert r_two.status_code == 200
    assert len(r_two.json()["extra_series"]) == 2


def test_contour_grid_tps_and_correlogram():
    xs, ys, zs = [], [], []
    for x in (-2.0, -1.0, 0.0, 1.0, 2.0):
        for y in (-2.0, -1.0, 0.0, 1.0, 2.0):
            xs.append(x)
            ys.append(y)
            zs.append(x * x + y * y)

    c_res = client.post("/api/graph/contour-grid", json={"xs": xs, "ys": ys, "zs": zs, "grid_size": 21, "method": "tps"})
    assert c_res.status_code == 200
    c_data = c_res.json()
    assert len(c_data["x_grid"]) == 21
    assert len(c_data["z_matrix"]) == 21
    # Center (0, 0) at index [10][10] should interpolate very close to 0.0
    assert abs(c_data["z_matrix"][10][10]) < 0.15

    too_few = client.post("/api/graph/contour-grid", json={"xs": [1, 2], "ys": [1, 2], "zs": [3, 4]})
    assert too_few.status_code == 422

    corr_res = client.post(
        "/api/graph/correlogram",
        json={
            "columns": [
                {"name": "A", "values": [1, 2, 3, 4, 5, 6]},
                {"name": "B", "values": [2.1, 4.0, 5.9, 8.1, 10.0, 12.1]},
                {"name": "C", "values": [6, 5, 4, 3, 2, 1]},
            ],
            "cluster_order": True,
        },
    )
    assert corr_res.status_code == 200
    cd = corr_res.json()
    assert len(cd["variables"]) == 3
    # Every off-diagonal correlation magnitude here is > 0.99 -> "***"
    assert cd["stars"][0][1] == "***"


def test_all_charts_summary_stats_and_histogram_parity(tmp_path: Path):
    """Verify every chart type emits non-empty Minitab summaryStats and 2.3σ histogram tail coverage."""
    helper_ts = FRONTEND / "src" / "utils" / "chartStatsHelper.ts"
    helper_out = tmp_path / "helper.cjs"
    subprocess.run(
        [
            str(ESBUILD),
            str(helper_ts),
            "--bundle",
            "--platform=node",
            "--format=cjs",
            f"--outfile={helper_out}",
        ],
        capture_output=True,
        text=True,
        check=True,
    )

    js_check = f"""
const h = require({json.dumps(str(helper_out))});
const xNums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const yNums = [2.1, 3.9, 6.2, 8.1, 9.8, 12.2, 13.9, 16.1, 18.0, 20.1];
const zNums = [10, 12, 15, 19, 21, 26, 28, 33, 36, 40];
const cats = ["A", "A", "B", "B", "B", "C", "C", "D", "A", "B"];
const grps = ["Shift 1", "Shift 2", "Shift 1", "Shift 2", "Shift 1", "Shift 2", "Shift 1", "Shift 2", "Shift 1", "Shift 2"];

const types = [
  "scatter", "binned-scatter", "matrix-plot", "correlogram", "bubble", "marginal-plot",
  "histogram", "dotplot", "stem-and-leaf", "probability-plot", "ecdf", "prob-dist",
  "boxplot", "interval", "individual-value", "line-summary", "line", "parallel-coords",
  "bar", "heatmap", "pie", "pareto", "time-series", "area-graph",
  "contour-plot", "scatter-3d", "surface-3d"
];

const results = {{}};
const tables = {{}};
for (const ct of types) {{
  const isCatX = ct === "bar" || ct === "pie" || ct === "pareto" || ct === "heatmap";
  const spec = {{
    chartType: ct,
    xLabel: isCatX ? "Category" : "X",
    yLabel: "Y",
    zLabel: "Z",
    xValues: isCatX ? cats : xNums,
    ySeries: [
      {{ name: "Y1", values: yNums }},
      {{ name: "Y2", values: zNums }},
    ],
    zValues: zNums,
    groups: grps,
    probDistData: ct === "prob-dist" ? {{ distribution: "normal", shaded_prob: 0.05, c_high: 1.6449, tail: "right" }} : undefined,
  }};
  results[ct] = h.computeGraphSummaryStats(spec);
  tables[ct] = h.computeGraphBottomTable(spec);
}}

const histMid = h.computeNiceHistogramSpec(yNums, 10, {{ binMode: "midpoint" }});
const histCut = h.computeNiceHistogramSpec(yNums, 10, {{ binMode: "cutpoint" }});
const benard1 = h.benardMedianRank(1, 10);
const reg = h.computePearsonStats(xNums, yNums);
console.log(JSON.stringify({{ results, tables, histMid, histCut, benard1, reg }}));
"""
    script_file = tmp_path / "check_all_summary_stats.cjs"
    script_file.write_text(js_check, encoding="utf-8")
    res = subprocess.run(["node", str(script_file)], capture_output=True, text=True, check=True)
    payload = json.loads(res.stdout)

    results = payload["results"]
    assert len(results) == 27
    for ct, summary in results.items():
        assert summary["heading"], f"{ct} missing summary heading"
        assert len(summary["rows"]) >= 3, f"{ct} should have >=3 summary rows"
        for row in summary["rows"]:
            assert row["label"] and row["value"] != "", f"{ct} has blank summary row"

    # Spot-check domain-specific required labels
    scatter_labels = {r["label"] for r in results["scatter"]["rows"]}
    assert {"Pearson r", "P-Value", "R-Sq", "R-Sq (adj)", "S", "N"}.issubset(scatter_labels)
    box_labels = {r["label"] for r in results["boxplot"]["rows"]}
    assert {"N", "Mean", "StDev", "Median", "Q1", "Q3", "IQR"}.issubset(box_labels)
    int_labels = {r["label"] for r in results["interval"]["rows"]}
    assert {"N", "Mean", "SE Mean", "95% CI Low", "95% CI High"}.issubset(int_labels)
    prob_labels = {r["label"] for r in results["probability-plot"]["rows"]}
    assert {"Mean", "StDev", "N", "AD", "P-Value"}.issubset(prob_labels)
    pareto_labels = {r["label"] for r in results["pareto"]["rows"]}
    assert {"Total Count (N)", "Top Category", "Top %", "Cum 80% Cats"}.issubset(pareto_labels)

    tables = payload["tables"]
    assert len(tables) == 27
    for ct, tbl in tables.items():
        assert tbl is not None and len(tbl["headers"]) >= 2 and len(tbl["rows"]) >= 1, f"{ct} missing bottom table"
    pareto_tbl = tables["pareto"]
    assert pareto_tbl["isMatrix"] is True
    assert pareto_tbl["headers"] == ["Category", "B", "A", "C", "D"]
    assert pareto_tbl["rows"][0] == ["Count", "4", "3", "2", "1"]
    assert pareto_tbl["rows"][2] == ["Cum %", "40.0%", "70.0%", "90.0%", "100.0%"]

    # Check Minitab histogram 2.3σ tails & midpoint vs cutpoint alignment
    hist_mid = payload["histMid"]
    assert hist_mid["binMode"] == "midpoint"
    assert hist_mid["curveMin"] <= hist_mid["mean"] - 2.3 * hist_mid["stdev"] + 1e-9
    assert hist_mid["curveMax"] >= hist_mid["mean"] + 2.3 * hist_mid["stdev"] - 1e-9
    hist_cut = payload["histCut"]
    assert hist_cut["binMode"] == "cutpoint"
    assert abs(payload["benard1"] - (0.7 / 10.4)) < 1e-9
    assert payload["reg"]["r"] > 0.99 and payload["reg"]["pValue"] < 1e-6


def test_contour_grid_handles_duplicates_and_rejects_collinear_cleanly() -> None:
    import math

    import pytest
    from fastapi.testclient import TestClient

    import backend.api as api
    from backend.graph_suite import compute_contour_grid
    from stat_engine.core.validation import ValidationError

    # Duplicate (x, y) coordinates must average Z cleanly and never raise QhullError/500
    xs_dup = [1.0, 1.0, 2.0, 2.0, 3.0, 3.5]
    ys_dup = [10.0, 10.0, 20.0, 15.0, 10.0, 22.0]
    zs_dup = [5.0, 7.0, 9.0, 4.0, 8.0, 11.0]
    for method in ("tps", "linear"):
        res = compute_contour_grid(xs_dup, ys_dup, zs_dup, grid_size=12, method=method)
        assert len(res["z_matrix"]) == 12
        assert all(math.isfinite(v) for row in res["z_matrix"] for v in row)

    # Strictly collinear (X, Y) raises ValidationError (422) rather than 500
    with pytest.raises(ValidationError):
        compute_contour_grid([1.0, 2.0, 3.0, 4.0], [2.0, 4.0, 6.0, 8.0], [1.0, 2.0, 3.0, 4.0], method="linear")

    client = TestClient(api.app, base_url="http://127.0.0.1:5000")
    headers = {"X-SixSigma-Token": api._API_TOKEN} if getattr(api, "_API_TOKEN", "") else {}
    ok = client.post(
        "/api/graph/contour-grid",
        json={"xs": xs_dup, "ys": ys_dup, "zs": zs_dup, "grid_size": 12, "method": "linear"},
        headers=headers,
    )
    assert ok.status_code == 200
    collinear = client.post(
        "/api/graph/contour-grid",
        json={"xs": [1, 2, 3, 4], "ys": [2, 4, 6, 8], "zs": [5, 6, 7, 8], "grid_size": 12, "method": "linear"},
        headers=headers,
    )
    assert collinear.status_code == 422


def test_multi_level_grouping_beeswarm_poly_and_clean_plate_layout(tmp_path: Path) -> None:
    """Verify Minitab 1-4 col grouping, Multi-Y variations, symmetric beeswarm, poly fit & non-overlapping titles/legends."""
    helper_ts = FRONTEND / "src" / "utils" / "chartStatsHelper.ts"
    engine_ts = FRONTEND / "src" / "utils" / "chartEngine.ts"
    helper_out = tmp_path / "helper.cjs"
    engine_out = tmp_path / "engine.cjs"

    for src, dst in ((helper_ts, helper_out), (engine_ts, engine_out)):
        subprocess.run(
            [
                str(ESBUILD),
                str(src),
                "--bundle",
                "--platform=node",
                "--format=cjs",
                "--external:echarts",
                f"--outfile={dst}",
            ],
            capture_output=True,
            text=True,
            check=True,
        )

    js_check = f"""
const helper = require({json.dumps(str(helper_out))});
const engine = require({json.dumps(str(engine_out))});

// 1. Hierarchical 2-level grouping + Multi-Y grouping
const y1 = [10, 12, 20, 22, 30, 32];
const y2 = [15, 17, 25, 27, 35, 37];
const center = ["East", "East", "West", "West", "East", "West"];
const status = ["On time", "Late", "On time", "Late", "On time", "On time"];

const oneYGrp = helper.buildGroupedBuckets({{
  variation: "one-y-grouped",
  ySeries: [{{ name: "Distance", values: y1 }}],
  groupCols: [{{ name: "Center", values: center }}, {{ name: "Status", values: status }}],
}});

const multiYGrp = helper.buildGroupedBuckets({{
  variation: "multi-y-grouped",
  ySeries: [{{ name: "Distance", values: y1 }}, {{ name: "Days", values: y2 }}],
  groupCols: [{{ name: "Center", values: center }}],
}});

// 2. Symmetric beeswarm (dense center fans out; sum of offsets around 0 is balanced)
const vals = [10, 250, 252, 254, 255, 256, 258, 500];
const offs = helper.computeBeeswarmOffsets(vals, 40);

// 3. Quadratic regression R^2 on exact y = 2 + 3x + x^2
const xs = [0, 1, 2, 3, 4, 5];
const ys = xs.map(x => 2 + 3 * x + x * x);
const quad = helper.computePolyRegression(xs, ys, 2);

// 4. Clean axis bounds + bottom-placed legend (never overlaps title/subtitle)
const cleanY = engine.computeCleanAxisSpec([10, 100, 250, 400, 500], 0.05);
const plated = engine.applyPublicationPlateDefaults(
  {{
    title: {{ text: "Individual Value Plot of Distance", subtext: "Grouped by Center" }},
    legend: {{ data: ["Central", "Eastern", "Western"] }},
    grid: {{ top: 30, bottom: 34 }},
    xAxis: {{ type: "value", min: -0.5, max: 2.5 }},
    yAxis: {{ type: "value", min: cleanY.min, max: cleanY.max }},
  }},
  "#0f172a",
  "#475569",
  false,
  false
);

// Pie chart legend MUST stay at bottom + compact pie preserves safe radius & label overlap protection
const platedPie = engine.applyPublicationPlateDefaults(
  {{
    title: {{ text: "Pie Chart of Center" }},
    legend: {{ bottom: 4, type: "scroll" }},
    series: [{{ type: "pie", radius: "68%", center: ["50%", "48%"], data: [{{ name: "Eastern", value: 109 }}] }}],
  }},
  "#0f172a",
  "#475569",
  false,
  true
);

// Pie counts-simple ignores summaryFn="mean" when building PIE SLICE BREAKDOWN table
const pieCountsTbl = helper.computeGraphBottomTable({{
  chartType: "pie",
  variation: "counts-simple",
  summaryFn: "mean",
  xLabel: "Center",
  xValues: ["Eastern", "Eastern", "Central", "Western"],
  ySeries: [{{ name: "Distance", values: [100, 200, 50, 50] }}],
}});

// 5. Multi-level Individual Value Plot bottom table
const tbl = helper.computeGraphBottomTable({{
  chartType: "individual-value",
  variation: "multi-y-grouped",
  xValues: [],
  ySeries: [{{ name: "Distance", values: y1 }}, {{ name: "Days", values: y2 }}],
  groupCols: [{{ name: "Center", values: center }}],
}});

console.log(JSON.stringify({{
  oneYBuckets: oneYGrp.buckets.map(b => ({{ label: b.label, axisLabel: b.axisLabel, n: b.vals.length }})),
  multiYCount: multiYGrp.buckets.length,
  offExtremes: [offs[0], offs[7]],
  offMaxAbs: Math.max(...offs.map(Math.abs)),
  quadRSq: quad.rSq,
  cleanY,
  legTop: plated.legend.top ?? null,
  legBottom: plated.legend.bottom,
  gridTop: plated.grid.top,
  gridBottom: plated.grid.bottom,
  pieLegTop: platedPie.legend.top ?? null,
  pieLegBottom: platedPie.legend.bottom,
  pieRadius: platedPie.series[0].radius,
  pieTblHeaders: pieCountsTbl ? pieCountsTbl.headers : [],
  pieTblRow0: pieCountsTbl ? pieCountsTbl.rows[0] : [],
  axisOnZero: plated.yAxis.axisLine.onZero,
  tblRows: tbl ? tbl.rows.length : 0,
}}));
"""
    script_file = tmp_path / "check_parity_helpers.cjs"
    script_file.write_text(js_check, encoding="utf-8")
    res = subprocess.run(["node", str(script_file)], capture_output=True, text=True, check=True)
    out = json.loads(res.stdout)

    assert len(out["oneYBuckets"]) == 4
    assert out["oneYBuckets"][0]["label"] == "East | Late"
    assert out["oneYBuckets"][0]["axisLabel"] == "Late\nEast"
    assert out["multiYCount"] == 4
    assert out["offExtremes"] == [0, 0]
    assert 0 < out["offMaxAbs"] <= 0.38
    assert out["quadRSq"] > 0.999999
    assert out["cleanY"]["showMinLabel"] is False
    assert out["cleanY"]["showMaxLabel"] is False
    assert out["legTop"] is None
    assert out["legBottom"] == 4
    assert out["gridTop"] >= 52
    assert out["gridBottom"] >= 60
    assert out["pieLegTop"] is None
    assert out["pieLegBottom"] is not None
    assert out["pieRadius"] == "46%"
    assert out["pieTblHeaders"] == ["Center", "N", "Count", "% Share", "Cum %"]
    assert out["pieTblRow0"][:3] == ["Eastern", "2", "2"]
    assert out["axisOnZero"] is False
    assert out["tblRows"] == 4


def test_all_chart_options_layout_geometry_and_sample_datasets(tmp_path: Path) -> None:
    """Smoke & layout-overlap audit across all ECharts chart option builders and built-in sample datasets."""
    builder_ts = FRONTEND / "src" / "utils" / "graphChartOptionBuilder.ts"
    engine_ts = FRONTEND / "src" / "utils" / "chartEngine.ts"
    datasets_ts = FRONTEND / "src" / "utils" / "sampleDatasets.ts"

    builder_out = tmp_path / "builder.cjs"
    engine_out = tmp_path / "engine.cjs"
    datasets_out = tmp_path / "datasets.cjs"

    for src, dst in ((builder_ts, builder_out), (engine_ts, engine_out), (datasets_ts, datasets_out)):
        subprocess.run(
            [
                str(ESBUILD),
                str(src),
                "--bundle",
                "--platform=node",
                "--format=cjs",
                "--external:echarts",
                f"--outfile={dst}",
            ],
            capture_output=True,
            text=True,
            check=True,
        )

    js_audit = f"""
const {{ buildGraphChartOption }} = require({json.dumps(str(builder_out))});
const engine = require({json.dumps(str(engine_out))});
const {{ SAMPLE_DATASETS }} = require({json.dumps(str(datasets_out))});

const pal = {{
  dark: false,
  bg: "#ffffff",
  surface: "#ffffff",
  text: "#0f172a",
  muted: "#475569",
  grid: "#e2e8f0",
  axis: "#cbd5e1",
  accent: "#4f46e5",
  danger: "#e11d48",
  success: "#059669",
  amber: "#d97706",
}};

const n = 24;
const xVals = Array.from({{ length: n }}, (_, i) => i + 1);
const y1 = Array.from({{ length: n }}, (_, i) => 50 + 0.4 * i + ((i % 4) - 1.5) * 0.6);
const y2 = Array.from({{ length: n }}, (_, i) => 20 + 0.25 * i + ((i % 3) - 1) * 0.8);
const zVals = Array.from({{ length: n }}, (_, i) => 10 + 0.2 * i + (i % 5));
const cats = Array.from({{ length: n }}, (_, i) => ["Peel", "Scratch", "Void", "Smudge"][i % 4]);
const grps = Array.from({{ length: n }}, (_, i) => ["North", "South", "West"][i % 3]);

const baseSpecs = [
  {{ chartType: "scatter", title: "Scatter", xLabel: "X", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}], groups: grps, trendline: "ols" }},
  {{ chartType: "binned-scatter", title: "Binned Scatter", xLabel: "X", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}] }},
  {{ chartType: "bubble", title: "Bubble", xLabel: "X", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}], sizes: zVals, groups: grps }},
  {{ chartType: "marginal-plot", title: "Marginal", xLabel: "X", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}], marginalType: "histogram" }},
  {{ chartType: "histogram", title: "Histogram", xLabel: "Y1", yLabel: "Count", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}], showDensity: true }},
  {{ chartType: "dotplot", title: "Dotplot", xLabel: "Y1", yLabel: "Count", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}], groupCols: [{{ name: "Region", values: grps }}] }},
  {{ chartType: "ecdf", title: "ECDF", xLabel: "Y1", yLabel: "%", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}], groups: grps }},
  {{ chartType: "boxplot", title: "Boxplot", xLabel: "Group", yLabel: "Y1", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}], groupCols: [{{ name: "Region", values: grps }}] }},
  {{ chartType: "interval", title: "Interval", xLabel: "Group", yLabel: "Y1", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}], groupCols: [{{ name: "Region", values: grps }}] }},
  {{ chartType: "individual-value", title: "IV Plot", xLabel: "Group", yLabel: "Y1", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}, {{ name: "Y2", values: y2 }}], variation: "multi-y-grouped", groupCols: [{{ name: "Region", values: grps }}] }},
  {{ chartType: "line-summary", title: "Line Summary", xLabel: "Cat", yLabel: "Y1", xValues: cats, ySeries: [{{ name: "Y1", values: y1 }}], groups: grps }},
  {{ chartType: "parallel-coords", title: "Parallel Coords", xLabel: "", yLabel: "", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}, {{ name: "Y2", values: y2 }}, {{ name: "Z", values: zVals }}] }},
  {{ chartType: "bar", title: "Bar Chart", xLabel: "Defect", yLabel: "Count", xValues: cats, ySeries: [{{ name: "Y1", values: y1 }}], groups: grps, barMode: "clustered" }},
  {{ chartType: "pareto", title: "Pareto", xLabel: "Defect", yLabel: "Count", xValues: cats, ySeries: [], paretoByValues: grps, paretoByName: "Region", paretoLayout: "all-one-same" }},
  {{ chartType: "heatmap", title: "Heatmap", xLabel: "Defect", yLabel: "Region", xValues: cats, ySeries: [{{ name: "Y1", values: y1 }}], groups: grps }},
  {{ chartType: "pie", title: "Pie", xLabel: "Defect", yLabel: "Count", xValues: cats, ySeries: [{{ name: "Y1", values: y1 }}], variation: "counts-simple" }},
  {{ chartType: "time-series", title: "Time Series", xLabel: "Order", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}, {{ name: "Y2", values: y2 }}] }},
  {{ chartType: "area-graph", title: "Area Graph", xLabel: "Order", yLabel: "Y1", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}, {{ name: "Y2", values: y2 }}], areaStacked: true }},
  {{ chartType: "contour-plot", title: "Contour Plot", xLabel: "X", yLabel: "Y1", zLabel: "Z", xValues: xVals, ySeries: [{{ name: "Y1", values: y1 }}], zValues: zVals }},
  {{ chartType: "probability-plot", title: "Probability Plot", xLabel: "Y1", yLabel: "Y1", xValues: [], ySeries: [{{ name: "Y1", values: y1 }}, {{ name: "Y2", values: y2 }}], variation: "multi-y-simple" }},
];

const results = baseSpecs.map((spec) => {{
  const rawOpt = buildGraphChartOption(spec, pal, 760, spec.title, false, n);
  const opt = engine.applyPublicationPlateDefaults(rawOpt, pal.text, pal.muted, false, false);
  const seriesCount = Array.isArray(opt.series) ? opt.series.length : (opt.series ? 1 : 0);
  const hasTopLegendOverlap = opt.legend && opt.legend.show !== false && opt.legend.top !== undefined && opt.legend.bottom === undefined;
  return {{
    chartType: spec.chartType,
    seriesCount,
    hasTopLegendOverlap: Boolean(hasTopLegendOverlap),
    pieRadius: spec.chartType === "pie" ? opt.series[0]?.radius : null,
    yName: opt.yAxis?.name ?? null,
    probMarkLines: spec.chartType === "probability-plot" ? (opt.series?.[0]?.markLine?.data?.length ?? 0) : null,
  }};
}});

const sampleChecks = SAMPLE_DATASETS.map((ds) => ({{
  id: ds.id,
  cols: ds.columns.length,
  rows: ds.columns[0]?.values.length ?? 0,
  equalLengths: ds.columns.every((c) => c.values.length === (ds.columns[0]?.values.length ?? 0)),
}}));

console.log(JSON.stringify({{ results, sampleChecks }}));
"""
    script_file = tmp_path / "audit_all_charts.cjs"
    script_file.write_text(js_audit, encoding="utf-8")
    res = subprocess.run(["node", str(script_file)], capture_output=True, text=True, check=True)
    out = json.loads(res.stdout)

    assert len(out["results"]) == 20
    for r in out["results"]:
        assert r["seriesCount"] >= 1, f"{r['chartType']} produced empty series"
        assert r["hasTopLegendOverlap"] is False, f"{r['chartType']} placed legend at top overlapping header"
        if r["chartType"] == "pie":
            assert r["pieRadius"] in ("58%", "52%", "46%")
        if r["chartType"] == "probability-plot":
            assert r["yName"] == "Percent"
            assert r["probMarkLines"] == 15

    assert len(out["sampleChecks"]) == 5
    for ds in out["sampleChecks"]:
        assert ds["cols"] >= 3
        assert ds["rows"] >= 16
        assert ds["equalLengths"] is True


