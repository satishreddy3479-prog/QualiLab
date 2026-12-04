"""Comprehensive verification suite for SixSigma Minitab Workspace backend & routes."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from backend.api import app
from stat_engine.core.validation import ValidationError
from stat_engine.workspace.formulas import (
    KANO_LEVELS,
    TRIZ_39_PARAMETERS,
    TRIZ_40_PRINCIPLES,
    classify_kano_pair,
    compute_aiag_vda_ap,
    compute_ce_matrix_scores,
    compute_fmea_rpn,
    compute_force_field_summary,
    compute_kanban_sizing,
    compute_process_map_metrics,
    compute_pugh_scores,
    compute_qfd_weights,
    compute_vsm_metrics,
    lookup_triz_contradiction,
    safe_eval_form_formula,
    summarize_kano_responses,
)
from stat_engine.workspace.monte_carlo import (
    optimize_parameters,
    run_monte_carlo,
    run_sensitivity,
    suggest_distribution,
)
from stat_engine.workspace.template_catalog import (
    FORM_CATALOG,
    evaluate_form_document,
    get_workspace_catalog,
)


def test_workspace_catalog_counts_and_uniqueness():
    cat = get_workspace_catalog()
    assert cat["counts"]["roadmaps"] == 11
    assert cat["counts"]["diagrams"] == 18
    assert cat["counts"]["forms"] == 141
    assert len(TRIZ_39_PARAMETERS) == 39
    assert len(TRIZ_40_PRINCIPLES) == 40

    form_ids = [f["id"] for f in FORM_CATALOG]
    assert len(form_ids) == len(set(form_ids))
    for required in (
        "a3_form",
        "pdca_tracking",
        "swot_analysis",
        "swot_strategy",
        "force_field",
        "control_plan",
        "pfmea_aiag_vda",
        "eight_d_internal_report",
        "eight_d_customer_report",
        "five_whys",
        "five_w1h",
        "is_is_not",
        "catwoe",
        "impact_analysis",
        "solution_desirability",
        "audit_plan",
        "blank_form",
        "activity_shape_lean_data",
        "activity_shape_process_data",
        "vsm_shape_data",
        "attribute_agreement_capture",
        "binary_logistic_capture",
        "blank_analysis_capture",
    ):
        assert required in form_ids


def test_aiag_vda_ap_all_1000_combinations_and_monotonicity():
    rank = {"L": 0, "M": 1, "H": 2}
    for s in range(1, 11):
        for o in range(1, 11):
            for d in range(1, 11):
                ap = compute_aiag_vda_ap(s, o, d)
                assert ap in ("L", "M", "H")
                if s == 1 or o == 1:
                    assert ap == "L"
                if s >= 9 and o >= 6:
                    assert ap == "H"
                # Monotonic wrt Severity, Occurrence, Detection
                if s < 10:
                    assert rank[compute_aiag_vda_ap(s + 1, o, d)] >= rank[ap]
                if o < 10:
                    assert rank[compute_aiag_vda_ap(s, o + 1, d)] >= rank[ap]
                if d < 10:
                    assert rank[compute_aiag_vda_ap(s, o, d + 1)] >= rank[ap]
    assert compute_fmea_rpn(8, 5, 6) == 240
    assert compute_aiag_vda_ap(8, 5, 6) == "M"
    assert compute_aiag_vda_ap(9, 4, 2) == "H"


def test_kano_5x5_and_satisfaction_coefficients():
    for f in KANO_LEVELS:
        for d in KANO_LEVELS:
            cat = classify_kano_pair(f, d)
            assert cat in ("M", "O", "A", "I", "R", "Q")
    assert classify_kano_pair("like", "neutral") == "A"
    assert classify_kano_pair("like", "dislike") == "O"
    assert classify_kano_pair("expect", "dislike") == "M"
    assert classify_kano_pair("like", "like") == "Q"
    assert classify_kano_pair("dislike", "neutral") == "R"

    res = summarize_kano_responses([
        {"functional": "like", "dysfunctional": "neutral"},     # A
        {"functional": "like", "dysfunctional": "dislike"},     # O
        {"functional": "expect", "dysfunctional": "dislike"},   # M
        {"functional": "neutral", "dysfunctional": "neutral"},  # I
    ])
    assert res["better_satisfaction"] == pytest.approx(0.5)
    assert res["worse_dissatisfaction"] == pytest.approx(-0.5)


def test_qfd_ce_pugh_force_field_and_lean_formulas():
    qfd = compute_qfd_weights([5.0, 4.0], [[9, 3, 1], [1, 9, 0]])
    assert qfd["technical_weights"] == [49.0, 51.0, 5.0]
    assert sum(qfd["relative_weights_pct"]) == pytest.approx(100.0, abs=0.05)

    ce = compute_ce_matrix_scores([8, 10], [{"x": "A", "impacts": [1, 3]}, {"x": "B", "impacts": [9, 9]}])
    assert ce[0]["x"] == "B" and ce[0]["score"] == 162.0

    pugh = compute_pugh_scores([5, 4], {"Concept A": [1, -1], "Concept B": [1, 1]})
    assert pugh["Concept A"]["net_score"] == 0 and pugh["Concept A"]["weighted_total"] == 1.0
    assert pugh["Concept B"]["net_score"] == 2 and pugh["Concept B"]["weighted_total"] == 9.0

    ff = compute_force_field_summary([{"score": 5}, {"score": 4}], [{"score": 3}, {"score": 2}])
    assert ff == {"driving_total": 9.0, "restraining_total": 5.0, "net_balance": 4.0}

    kb = compute_kanban_sizing(daily_demand=100, lead_time_days=2, safety_factor_pct=25, container_qty=60)
    # 100 * 2 * 1.25 = 250; ceil(250 / 60) = 5 cards
    assert kb["kanban_cards"] == 5


def test_vsm_takt_sawtooth_and_process_map_rty():
    vsm = compute_vsm_metrics(
        customer_demand_per_day=450,
        available_production_seconds=27_000,
        steps=[
            {"id": "inv1", "kind": "inventory", "wait_days": 2.0},
            {"id": "p1", "kind": "process", "label": "Stamping", "cycle_time": 40, "va_time": 35},
            {"id": "p2", "kind": "process", "label": "CNC", "cycle_time": 75, "va_time": 65},
        ],
    )
    assert vsm["takt_time_sec"] == 60.0
    assert vsm["total_va_sec"] == 100.0
    assert vsm["bottleneck_steps"] == ["CNC"]
    assert vsm["pce_pct"] > 0.0

    pm = compute_process_map_metrics([
        {"id": "1", "text": "Cut", "shapeData": {"process": {"yieldPct": 90}, "lean": {"cycleTime": 20, "vaTime": 15}}},
        {"id": "2", "text": "Weld", "shapeData": {"process": {"yieldPct": 80}, "lean": {"cycleTime": 50, "vaTime": 45}}},
    ])
    assert pm["rty_pct"] == pytest.approx(72.0)
    assert pm["bottleneck_step"] == "Weld"


def test_safe_ast_formula_and_triz_lookup():
    assert safe_eval_form_formula("ROUND(AVG(3, 4, 5), 2)", {}) == 4.0
    assert safe_eval_form_formula("AIAG_AP(8, 5, 6)", {}) == "M"
    with pytest.raises(ValueError):
        safe_eval_form_formula("__import__('os').system('echo pwned')", {})

    triz = lookup_triz_contradiction(9, 1)
    assert [p["id"] for p in triz["principles"]] == [2, 28, 13, 38]


def test_form_evaluation_end_to_end():
    out = evaluate_form_document(
        "pfmea_aiag_vda",
        {"rows": [{"sev": 9, "occ": 4, "det": 3, "failure_mode": "Crack"}]},
    )
    assert out["values"]["rows"][0]["ap"] == "H"


def test_monte_carlo_variance_dist_suggest_optimization_sensitivity():
    inputs = [
        {"name": "X1", "distribution": "normal", "params": {"mean": 10.0, "stdev": 0.3}},
        {"name": "X2", "distribution": "normal", "params": {"mean": 5.0, "stdev": 0.4}},
    ]
    outputs = [{"name": "Y", "equation": "2.0 * X1 + 3.0 * X2", "lsl": 32.0, "target": 35.0, "usl": 38.0}]
    # Analytical: Mean = 35.0, StDev = sqrt(4*0.09 + 9*0.16) = sqrt(0.36 + 1.44) = sqrt(1.8) ~= 1.34164
    r1 = run_monte_carlo(inputs, outputs, n_trials=40_000, seed=12345)
    r2 = run_monte_carlo(inputs, outputs, n_trials=40_000, seed=12345)
    assert r1["outputs"][0]["mean"] == r2["outputs"][0]["mean"]
    assert r1["outputs"][0]["mean"] == pytest.approx(35.0, abs=0.05)
    assert r1["outputs"][0]["stdev"] == pytest.approx(math.sqrt(1.8), abs=0.05)

    # Optimize X1 toward target 40 -> Y = 2*X1 + 15 => X1 optimal ~ 12.5
    opt = optimize_parameters(
        inputs,
        [{"name": "Y", "equation": "2.0 * X1 + 3.0 * X2", "lsl": 36.0, "target": 40.0, "usl": 44.0}],
        [{"name": "X1", "low": 8.0, "high": 15.0}],
        goal="hit_target",
        n_trials=4000,
        seed=77,
    )
    assert opt["optimal_settings"]["X1"] == pytest.approx(12.5, abs=0.15)

    sens = run_sensitivity(inputs, outputs, n_trials=10_000, seed=99)
    assert sens["tornado"][0]["name"] == "X2"  # 3*0.4=1.2 > 2*0.3=0.6
    assert len(sens["variation_sweeps"]) == 2

    sug = suggest_distribution([10.1, 9.8, 10.4, 9.9, 10.2, 10.0, 9.7, 10.3, 10.1, 9.85])
    assert sug["best"]["distribution"] in ("normal", "uniform", "logistic", "lognormal", "gamma", "weibull")

    with pytest.raises(ValidationError):
        run_monte_carlo(inputs, [{"name": "Y", "equation": "__import__('os')"}], n_trials=1000)


def test_workspace_api_routes_and_unified_export():
    client = TestClient(app)
    resp = client.get("/api/workspace/catalog")
    assert resp.status_code == 200
    assert resp.json()["counts"]["forms"] == 141
    assert resp.json()["counts"]["diagrams"] == 18
    assert resp.json()["counts"]["roadmaps"] == 11

    r_eval = client.post(
        "/api/workspace/forms/evaluate",
        json={"template_id": "kanban_sizing", "values": {"daily_demand": 100, "lead_time_days": 2, "safety_factor_pct": 25, "container_qty": 60}},
    )
    assert r_eval.status_code == 200
    assert r_eval.json()["values"]["kanban_cards"] == 5

    r_mc = client.post(
        "/api/workspace/monte-carlo/simulate",
        json={
            "inputs": [{"name": "X1", "distribution": "normal", "params": {"mean": 10, "stdev": 0.2}}],
            "outputs": [{"name": "Y", "equation": "X1 * 2", "lsl": 19, "target": 20, "usl": 21}],
            "n_trials": 5000,
            "seed": 42,
        },
    )
    assert r_mc.status_code == 200
    assert r_mc.json()["outputs"][0]["ppk"] > 0.5

    # Verify PDF/DOCX/XLSX unified export accepts Workspace report payload
    for fmt in ("pdf", "docx", "xlsx"):
        exp = client.post(
            "/api/export/report",
            json={
                "report_title": "Workspace Smoke Export",
                "author": "QA Engineer",
                "project_notes": "A3 + Control Plan + Monte Carlo",
                "format": fmt,
                "items": [
                    {
                        "title": "Form: Control Plan",
                        "worksheet_name": "DMAIC Project",
                        "timestamp": "2026-12-02",
                        "notes": "AIAG Production Control Plan",
                        "chart_images_b64": [],
                        "tables": [{"heading": "Characteristics", "headers": ["Proc", "Spec"], "rows": [["OP-20", "22-26 Nm"]]}],
                    }
                ],
            },
        )
        assert exp.status_code == 200
        assert len(exp.content) > 500


def test_every_single_118_form_schema_evaluates_cleanly():
    assert len(FORM_CATALOG) == 141
    for schema in FORM_CATALOG:
        values: dict = {}
        for sec in schema.get("sections", []):
            for fld in sec.get("fields", []):
                fid = fld["id"]
                ftype = fld["type"]
                if fld.get("defaultValue") is not None:
                    values[fid] = fld["defaultValue"]
                elif ftype == "numeric":
                    values[fid] = 5.0 if "weight" in fid or "score" in fid or "sev" in fid or "occ" in fid or "det" in fid else 10.0
                elif ftype == "dropdown" and fld.get("options"):
                    values[fid] = fld["options"][0]
                elif ftype == "date":
                    values[fid] = "2026-12-02"
                elif ftype == "repeating_table":
                    row: dict = {}
                    for col in fld.get("columns", []):
                        ckey = col["key"]
                        if col["type"] == "numeric":
                            if ckey in ("sev", "occ", "det", "s", "l", "score"):
                                row[ckey] = 5
                            elif ckey in ("c1", "c2", "c3"):
                                row[ckey] = 1
                            else:
                                row[ckey] = 10
                        elif col["type"] == "dropdown" and col.get("options"):
                            row[ckey] = col["options"][0]
                        elif col["type"] == "date":
                            row[ckey] = "2026-12-02"
                        elif col["type"] != "formula":
                            row[ckey] = "Sample"
                    values[fid] = [row]
                elif ftype != "formula":
                    values[fid] = "Sample text"

        res = evaluate_form_document(schema["id"], values)
        assert res["template_id"] == schema["id"]
        assert isinstance(res["values"], dict)


def test_all_17_monte_carlo_distributions_sample_validly():
    all_specs = [
        {"name": "X_norm", "distribution": "normal", "params": {"mean": 10, "stdev": 1}},
        {"name": "X_uni", "distribution": "uniform", "params": {"low": 1, "high": 5}},
        {"name": "X_tri", "distribution": "triangular", "params": {"low": 1, "mode": 3, "high": 6}},
        {"name": "X_ln", "distribution": "lognormal", "params": {"location": 0.5, "scale": 0.2}},
        {"name": "X_wb", "distribution": "weibull", "params": {"shape": 2.0, "scale": 5.0}},
        {"name": "X_exp", "distribution": "exponential", "params": {"scale": 2.0}},
        {"name": "X_gam", "distribution": "gamma", "params": {"shape": 2.0, "scale": 1.5}},
        {"name": "X_beta", "distribution": "beta", "params": {"alpha": 2.0, "beta": 3.0}},
        {"name": "X_logi", "distribution": "logistic", "params": {"location": 0.0, "scale": 1.0}},
        {"name": "X_llog", "distribution": "loglogistic", "params": {"location": 0.2, "scale": 0.15}},
        {"name": "X_lev", "distribution": "largest_extreme_value", "params": {"location": 2.0, "scale": 0.5}},
        {"name": "X_sev", "distribution": "smallest_extreme_value", "params": {"location": 2.0, "scale": 0.5}},
        {"name": "X_bern", "distribution": "bernoulli", "params": {"p": 0.4}},
        {"name": "X_bin", "distribution": "binomial", "params": {"n": 10, "p": 0.3}},
        {"name": "X_poi", "distribution": "poisson", "params": {"mean": 4.0}},
        {"name": "X_emp", "distribution": "discrete_empirical", "params": {"values": [1, 2, 4], "weights": [0.2, 0.5, 0.3]}},
        {"name": "X_const", "distribution": "constant", "params": {"value": 3.5}},
    ]
    eq = " + ".join(s["name"] for s in all_specs)
    res = run_monte_carlo(all_specs, [{"name": "Total_Y", "equation": eq, "lsl": 20, "target": 40, "usl": 80}], n_trials=2000, seed=101)
    assert math.isfinite(res["outputs"][0]["mean"])
    assert res["outputs"][0]["stdev"] > 0


def test_triz_all_39x39_pairs_valid():
    for i in range(1, 40):
        for w in range(1, 40):
            res = lookup_triz_contradiction(i, w)
            if i == w:
                assert res["match_type"] == "self"
            else:
                assert len(res["principles"]) > 0
                assert all(1 <= p["id"] <= 40 for p in res["principles"])


def test_phase4_form_formulas_and_boundary_accuracy():
    # 1. Financial Data (Monthly Data Entry): net_savings = hard_savings + soft_savings - costs
    fin_out = evaluate_form_document(
        "financial_data_monthly",
        {
            "currency": "USD ($)",
            "rows": [
                {"month": "Jan", "hard_savings": 12500.0, "soft_savings": 3500.0, "costs": 4000.0},
                {"month": "Feb", "hard_savings": 1000.0, "soft_savings": 0.0, "costs": 2500.0},
                {"month": "Mar", "hard_savings": 0.0, "soft_savings": 0.0, "costs": 0.0},
            ],
        },
    )
    fin_rows = fin_out["values"]["rows"]
    assert fin_rows[0]["net_savings"] == pytest.approx(12000.0)
    assert fin_rows[1]["net_savings"] == pytest.approx(-1500.0)
    assert fin_rows[2]["net_savings"] == pytest.approx(0.0)

    # 2. Competency Matrix: gap = meeting_req - people_req (surplus, balanced, shortage)
    comp_out = evaluate_form_document(
        "competency_matrix",
        {
            "objective": "CNC Cell Cross-Training",
            "rows": [
                {"competency": "SPC Charting", "people_req": 4, "meeting_req": 6, "person_1": "● Advanced Competency"},
                {"competency": "Setup SMED", "people_req": 3, "meeting_req": 3, "person_1": "◉ Trained and Competent"},
                {"competency": "Gage R&R", "people_req": 4, "meeting_req": 1, "person_1": "○ Training Needed"},
            ],
        },
    )
    comp_rows = comp_out["values"]["rows"]
    assert comp_rows[0]["gap"] == pytest.approx(2.0)
    assert comp_rows[1]["gap"] == pytest.approx(0.0)
    assert comp_rows[2]["gap"] == pytest.approx(-3.0)

    # 3. API endpoint evaluation & Phase 4 non-formula boundary persistence (zero/empty/multi-row)
    client = TestClient(app)
    r_fin = client.post(
        "/api/workspace/forms/evaluate",
        json={
            "template_id": "financial_data_monthly",
            "values": {"rows": [{"month": "Q1", "hard_savings": 4500.5, "soft_savings": 1200.25, "costs": 700.75}]},
        },
    )
    assert r_fin.status_code == 200
    assert r_fin.json()["values"]["rows"][0]["net_savings"] == pytest.approx(5000.0)

    for tid, payload in [
        ("five_whys", {"problem_statement": "Burr height > 0.2mm", "rows": [{"branch": "Tooling", "why1": "Worn insert", "is_root_cause": "Yes"}]}),
        ("harvey_balls_matrix", {"color_scheme": "Red – Green", "rows": [{"item": "Option A", "weight": 5, "score_1": "● (100%)", "score_2": "◑ (50%)", "overall_pct": 80}]}),
        ("interactive_checklist", {"activity": "PPAP Gate", "rows": [{"item": "Sign PSW", "status": "Checked"}, {"item": "MSA", "status": "Not Checked"}]}),
        ("design_scorecard_perf", {"rows": [{"criterion": "Torque", "qty": 1000, "mean": 24.0, "stdev": 0.4, "lsl": 22.0, "usl": 26.0, "dpu": 0.0}]}),
        ("true_north_metrics", {"rows": [{"pillar": "Quality", "metric": "PPM", "current": 850, "target": 150, "units": "ppm"}]}),
        ("line_balancing_vsm", {"takt_time": 60, "rows": [{"operation": "Op 1", "cycle_time": 45, "what_if_ct": 40, "daily_prod": 450}]}),
    ]:
        ev = evaluate_form_document(tid, payload)
        assert ev["template_id"] == tid
        assert isinstance(ev["values"], dict)
