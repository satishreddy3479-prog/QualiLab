"""Deterministic quality, Lean, DFSS, VSM, and safe AST formula evaluators."""

from __future__ import annotations

import ast
import math
from typing import Any


# ---------------------------------------------------------------------------
# 1. AIAG-VDA 2019 FMEA Action Priority (H / M / L) & RPN
# ---------------------------------------------------------------------------


def compute_fmea_rpn(severity: int, occurrence: int, detection: int) -> int:
    """Return traditional FMEA Risk Priority Number S * O * D."""
    for name, val in (("Severity", severity), ("Occurrence", occurrence), ("Detection", detection)):
        if not isinstance(val, int) or isinstance(val, bool) or not (1 <= val <= 10):
            raise ValueError(f"{name} must be an integer in 1..10, got {val!r}.")
    return int(severity) * int(occurrence) * int(detection)


def compute_aiag_vda_ap(severity: int, occurrence: int, detection: int) -> str:
    """Official AIAG & VDA 2019 Handbook Action Priority ('H', 'M', or 'L')."""
    for name, val in (("Severity", severity), ("Occurrence", occurrence), ("Detection", detection)):
        if not isinstance(val, int) or isinstance(val, bool) or not (1 <= val <= 10):
            raise ValueError(f"{name} must be an integer in 1..10, got {val!r}.")

    s, o, d = int(severity), int(occurrence), int(detection)
    if s == 1:
        return "L"
    if o == 1:
        return "L"

    if s >= 9:
        if o >= 6:
            return "H"
        if o >= 4:
            return "M" if d == 1 else "H"
        # o in 2..3
        if d >= 5:
            return "H"
        if d >= 2:
            return "M"
        return "L"

    if s >= 7:
        if o >= 8:
            return "H"
        if o >= 6:
            return "M" if d == 1 else "H"
        if o >= 4:
            return "H" if d >= 7 else "M"
        # o in 2..3
        return "M" if d >= 5 else "L"

    if s >= 5:
        if o >= 8:
            return "M" if d == 1 else "H"
        if o >= 6:
            if d >= 7:
                return "H"
            if d >= 2:
                return "M"
            return "L"
        if o >= 4:
            return "M" if d >= 7 else "L"
        return "L"

    # s in 2..4
    if o >= 8:
        if d >= 7:
            return "H"
        if d >= 2:
            return "M"
        return "L"
    if o >= 6:
        return "M" if d >= 7 else "L"
    return "L"


# ---------------------------------------------------------------------------
# 2. Kano Model 5x5 Evaluation & Customer Satisfaction Coefficients
# ---------------------------------------------------------------------------

KANO_LEVELS = ("like", "expect", "neutral", "tolerate", "dislike")

_KANO_TABLE: dict[tuple[str, str], str] = {
    ("like", "like"): "Q",
    ("like", "expect"): "A",
    ("like", "neutral"): "A",
    ("like", "tolerate"): "A",
    ("like", "dislike"): "O",
    ("expect", "like"): "R",
    ("expect", "expect"): "I",
    ("expect", "neutral"): "I",
    ("expect", "tolerate"): "I",
    ("expect", "dislike"): "M",
    ("neutral", "like"): "R",
    ("neutral", "expect"): "I",
    ("neutral", "neutral"): "I",
    ("neutral", "tolerate"): "I",
    ("neutral", "dislike"): "M",
    ("tolerate", "like"): "R",
    ("tolerate", "expect"): "I",
    ("tolerate", "neutral"): "I",
    ("tolerate", "tolerate"): "I",
    ("tolerate", "dislike"): "M",
    ("dislike", "like"): "R",
    ("dislike", "expect"): "R",
    ("dislike", "neutral"): "R",
    ("dislike", "tolerate"): "R",
    ("dislike", "dislike"): "Q",
}


def classify_kano_pair(functional: str, dysfunctional: str) -> str:
    """Classify a single respondent (Functional, Dysfunctional) into M/O/A/I/R/Q."""
    f = str(functional or "").strip().lower()
    d = str(dysfunctional or "").strip().lower()
    if (f, d) not in _KANO_TABLE:
        raise ValueError(f"Invalid Kano pair: functional={functional!r}, dysfunctional={dysfunctional!r}")
    return _KANO_TABLE[(f, d)]


def summarize_kano_responses(responses: list[dict[str, str]]) -> dict[str, Any]:
    """Compute category counts, dominant Kano category, Better and Worse coefficients."""
    counts = {"M": 0, "O": 0, "A": 0, "I": 0, "R": 0, "Q": 0}
    for row in responses:
        cat = row.get("category")
        if cat in counts:
            counts[cat] += 1
        elif "functional" in row and "dysfunctional" in row:
            counts[classify_kano_pair(row["functional"], row["dysfunctional"])] += 1

    denom = counts["A"] + counts["O"] + counts["M"] + counts["I"]
    better = (counts["A"] + counts["O"]) / denom if denom > 0 else 0.0
    worse = -((counts["O"] + counts["M"]) / denom) if denom > 0 else 0.0
    dominant = max(("M", "O", "A", "I", "R", "Q"), key=lambda k: counts[k]) if sum(counts.values()) > 0 else "I"
    return {
        "counts": counts,
        "total": sum(counts.values()),
        "dominant": dominant,
        "better_satisfaction": round(better, 4),
        "worse_dissatisfaction": round(worse, 4),
    }


# ---------------------------------------------------------------------------
# 3. QFD / House of Quality, C&E Matrix, Pugh & Solution Desirability
# ---------------------------------------------------------------------------


def compute_qfd_weights(
    customer_importance: list[float],
    relationship_matrix: list[list[float]],
) -> dict[str, Any]:
    """Compute exact QFD Technical Importance W_j = sum_i w_i * R_{i,j} and % shares."""
    n_whats = len(customer_importance)
    if n_whats == 0 or not relationship_matrix:
        return {"technical_weights": [], "relative_weights_pct": [], "total_weight": 0.0}
    n_hows = max((len(r) for r in relationship_matrix), default=0)
    weights = [0.0] * n_hows
    for i in range(min(n_whats, len(relationship_matrix))):
        w_i = float(customer_importance[i] or 0.0)
        row = relationship_matrix[i]
        for j in range(min(n_hows, len(row))):
            weights[j] += w_i * float(row[j] or 0.0)
    total = sum(weights)
    rel = [round((100.0 * w / total), 2) if total > 0 else 0.0 for w in weights]
    return {
        "technical_weights": [round(w, 2) for w in weights],
        "relative_weights_pct": rel,
        "total_weight": round(total, 2),
    }


def compute_ce_matrix_scores(
    output_weights: list[float],
    rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Score Cause-and-Effect (X-Y) matrix rows sorted descending by total importance."""
    scored: list[dict[str, Any]] = []
    for r in rows:
        impacts = [float(x or 0.0) for x in (r.get("impacts") or [])]
        total = sum(
            float(output_weights[idx] or 0.0) * impacts[idx]
            for idx in range(min(len(output_weights), len(impacts)))
        )
        scored.append({**r, "score": round(total, 2)})
    total_all = sum(max(0.0, s["score"]) for s in scored)
    scored.sort(key=lambda item: item["score"], reverse=True)
    cum = 0.0
    for item in scored:
        pct = (100.0 * item["score"] / total_all) if total_all > 0 else 0.0
        cum += pct
        item["share_pct"] = round(pct, 2)
        item["cum_pct"] = round(cum, 2)
    return scored


def compute_pugh_scores(
    weights: list[float],
    ratings_by_concept: dict[str, list[int]],
) -> dict[str, dict[str, float]]:
    """Compute Sum(+), Sum(-), Sum(S), Net Score, Weighted Total for each concept."""
    summary: dict[str, dict[str, float]] = {}
    for concept, vec in ratings_by_concept.items():
        pos = sum(1 for v in vec if v > 0)
        neg = sum(1 for v in vec if v < 0)
        same = sum(1 for v in vec if v == 0)
        weighted = sum(
            (float(weights[i]) if i < len(weights) else 1.0) * float(v)
            for i, v in enumerate(vec)
        )
        summary[concept] = {
            "sum_plus": pos,
            "sum_minus": neg,
            "sum_same": same,
            "net_score": pos - neg,
            "weighted_total": round(weighted, 2),
        }
    return summary


# ---------------------------------------------------------------------------
# 4. Lean, VSM Takt Time / Sawtooth Timeline & Process Flow RTY
# ---------------------------------------------------------------------------


def compute_kanban_sizing(
    daily_demand: float,
    lead_time_days: float,
    safety_factor_pct: float,
    container_qty: float,
) -> dict[str, float]:
    """Return exact ceiling Kanban card count and safety stock quantity."""
    if daily_demand < 0 or lead_time_days < 0:
        raise ValueError("Demand and lead time must be non-negative.")
    if container_qty <= 0:
        raise ValueError("Container quantity must be > 0.")
    sf = max(0.0, float(safety_factor_pct)) / 100.0
    total_units = float(daily_demand) * float(lead_time_days) * (1.0 + sf)
    cards = int(math.ceil(total_units / float(container_qty))) if total_units > 0 else 0
    return {
        "total_pipeline_units": round(total_units, 2),
        "safety_units": round(float(daily_demand) * float(lead_time_days) * sf, 2),
        "kanban_cards": cards,
    }


def compute_vsm_metrics(
    customer_demand_per_day: float,
    available_production_seconds: float,
    steps: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute Takt Time, VA Time, Wait Lead Time, Total Lead Time, PCE %, and bottlenecks."""
    if customer_demand_per_day < 0 or available_production_seconds < 0:
        raise ValueError("Customer demand and available production time must be non-negative.")
    takt = (available_production_seconds / customer_demand_per_day) if customer_demand_per_day > 0 else 0.0

    total_va_sec = 0.0
    total_ct_sec = 0.0
    total_wait_sec = 0.0
    bottlenecks: list[str] = []
    timeline_segments: list[dict[str, Any]] = []

    for step in steps:
        kind = str(step.get("kind") or "process")
        label = str(step.get("label") or step.get("id") or "Step")
        if kind == "inventory":
            wait_days = float(step.get("wait_days") or 0.0)
            wait_sec = float(step.get("wait_seconds") or (wait_days * max(available_production_seconds, 28800.0)))
            total_wait_sec += wait_sec
            timeline_segments.append({"id": step.get("id"), "label": label, "kind": "wait", "seconds": wait_sec, "days": wait_days})
        else:
            ct = float(step.get("cycle_time") or 0.0)
            va = float(step.get("va_time") if step.get("va_time") is not None else ct)
            nva = max(0.0, ct - va)
            total_ct_sec += ct
            total_va_sec += va
            total_wait_sec += nva
            if takt > 0 and ct > takt:
                bottlenecks.append(label)
            timeline_segments.append({"id": step.get("id"), "label": label, "kind": "process", "va_seconds": va, "nva_seconds": nva, "ct_seconds": ct, "over_takt": bool(takt > 0 and ct > takt)})

    total_lead_sec = total_va_sec + total_wait_sec
    pce_pct = (100.0 * total_va_sec / total_lead_sec) if total_lead_sec > 0 else 0.0
    return {
        "takt_time_sec": round(takt, 2),
        "total_va_sec": round(total_va_sec, 2),
        "total_ct_sec": round(total_ct_sec, 2),
        "total_wait_sec": round(total_wait_sec, 2),
        "total_lead_sec": round(total_lead_sec, 2),
        "pce_pct": round(pce_pct, 2),
        "bottleneck_steps": bottlenecks,
        "timeline_segments": timeline_segments,
    }


def compute_process_map_metrics(shapes: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate RTY = prod(yield_i / 100), cumulative CT, VA %, and DPMO across flow shapes."""
    rty = 1.0
    has_yield = False
    total_ct = 0.0
    total_va = 0.0
    total_fte = 0.0
    dpmo_vals: list[float] = []
    max_ct = -1.0
    bottleneck_shape = ""

    for s in shapes:
        data = s.get("shapeData") or {}
        proc = data.get("process") or {}
        lean = data.get("lean") or {}
        y_raw = proc.get("yieldPct")
        if y_raw is not None and str(y_raw).strip() != "":
            y_val = float(y_raw)
            if 0.0 <= y_val <= 100.0:
                rty *= y_val / 100.0
                has_yield = True
        dpmo_raw = proc.get("dpmo")
        if dpmo_raw is not None and str(dpmo_raw).strip() != "":
            dpmo_vals.append(float(dpmo_raw))
        ct = float(lean.get("cycleTime") or 0.0)
        va = float(lean.get("vaTime") or 0.0)
        fte = float(lean.get("fte") or 0.0)
        total_ct += ct
        total_va += va
        total_fte += fte
        if ct > max_ct and ct > 0:
            max_ct = ct
            bottleneck_shape = str(s.get("text") or s.get("id") or "")

    return {
        "shape_count": len(shapes),
        "rty_pct": round(rty * 100.0, 2) if has_yield else None,
        "total_cycle_time": round(total_ct, 2),
        "total_va_time": round(total_va, 2),
        "va_ratio_pct": round((100.0 * total_va / total_ct), 2) if total_ct > 0 else 0.0,
        "total_fte": round(total_fte, 2),
        "avg_dpmo": round(sum(dpmo_vals) / len(dpmo_vals), 1) if dpmo_vals else None,
        "bottleneck_step": bottleneck_shape,
    }


def compute_force_field_summary(
    driving: list[dict[str, Any]],
    restraining: list[dict[str, Any]],
) -> dict[str, float]:
    """Compute Driving Total (+), Restraining Total (-), and Net Balance."""
    d_total = sum(float(item.get("score") or 0.0) for item in driving)
    r_total = sum(float(item.get("score") or 0.0) for item in restraining)
    return {
        "driving_total": round(d_total, 2),
        "restraining_total": round(r_total, 2),
        "net_balance": round(d_total - r_total, 2),
    }


# ---------------------------------------------------------------------------
# 5. TRIZ 39 Engineering Parameters, 40 Principles & Contradiction Lookup
# ---------------------------------------------------------------------------

TRIZ_39_PARAMETERS: list[dict[str, Any]] = [
    {"id": 1, "name": "Weight of moving object"},
    {"id": 2, "name": "Weight of stationary object"},
    {"id": 3, "name": "Length of moving object"},
    {"id": 4, "name": "Length of stationary object"},
    {"id": 5, "name": "Area of moving object"},
    {"id": 6, "name": "Area of stationary object"},
    {"id": 7, "name": "Volume of moving object"},
    {"id": 8, "name": "Volume of stationary object"},
    {"id": 9, "name": "Speed"},
    {"id": 10, "name": "Force (Intensity)"},
    {"id": 11, "name": "Stress or pressure"},
    {"id": 12, "name": "Shape"},
    {"id": 13, "name": "Stability of the object's composition"},
    {"id": 14, "name": "Strength"},
    {"id": 15, "name": "Duration of action of moving object"},
    {"id": 16, "name": "Duration of action of stationary object"},
    {"id": 17, "name": "Temperature"},
    {"id": 18, "name": "Illumination intensity"},
    {"id": 19, "name": "Use of energy by moving object"},
    {"id": 20, "name": "Use of energy by stationary object"},
    {"id": 21, "name": "Power"},
    {"id": 22, "name": "Loss of Energy"},
    {"id": 23, "name": "Loss of substance"},
    {"id": 24, "name": "Loss of Information"},
    {"id": 25, "name": "Loss of Time"},
    {"id": 26, "name": "Quantity of substance / matter"},
    {"id": 27, "name": "Reliability"},
    {"id": 28, "name": "Measurement accuracy"},
    {"id": 29, "name": "Manufacturing precision"},
    {"id": 30, "name": "Object-affected harmful factors"},
    {"id": 31, "name": "Object-generated harmful factors"},
    {"id": 32, "name": "Ease of manufacture"},
    {"id": 33, "name": "Ease of operation"},
    {"id": 34, "name": "Ease of repair"},
    {"id": 35, "name": "Adaptability or versatility"},
    {"id": 36, "name": "Device complexity"},
    {"id": 37, "name": "Difficulty of detecting and measuring"},
    {"id": 38, "name": "Extent of automation"},
    {"id": 39, "name": "Productivity"},
]

TRIZ_40_PRINCIPLES: list[dict[str, Any]] = [
    {"id": 1, "name": "Segmentation", "description": "Divide an object into independent parts; make sectional or easy to disassemble."},
    {"id": 2, "name": "Taking Out", "description": "Separate an interfering part or property, or single out only the necessary part."},
    {"id": 3, "name": "Local Quality", "description": "Change structure from uniform to non-uniform; let each part function in optimal conditions."},
    {"id": 4, "name": "Asymmetry", "description": "Change symmetrical shape to asymmetrical or increase degree of asymmetry."},
    {"id": 5, "name": "Merging", "description": "Bring closer together identical or similar objects; assemble contiguous operations in time."},
    {"id": 6, "name": "Universality", "description": "Make a part or object perform multiple functions; eliminate other parts."},
    {"id": 7, "name": "Nested Doll", "description": "Place one object inside another; pass one object through a cavity in another."},
    {"id": 8, "name": "Anti-Weight", "description": "Compensate weight by merging with objects providing lift, aerodynamic, or buoyancy force."},
    {"id": 9, "name": "Preliminary Anti-Action", "description": "Apply counter-action or pre-stress before harmful effects occur."},
    {"id": 10, "name": "Preliminary Action", "description": "Perform required changes before needed; pre-arrange objects for immediate action."},
    {"id": 11, "name": "Beforehand Cushioning", "description": "Prepare emergency means in advance to compensate for relatively low reliability."},
    {"id": 12, "name": "Equipotentiality", "description": "In a potential field, limit position changes so objects need not be raised or lowered."},
    {"id": 13, "name": "The Other Way Round", "description": "Invert actions used to solve the problem; make movable parts fixed and vice versa."},
    {"id": 14, "name": "Spheroidality - Curvature", "description": "Move from flat surfaces/cubes to spheres, arcs, rollers, spirals, or rotary motion."},
    {"id": 15, "name": "Dynamics", "description": "Allow characteristics of an object or environment to change to be optimal at each stage."},
    {"id": 16, "name": "Partial or Excessive Actions", "description": "If 100% is hard to achieve, use slightly less or slightly more to simplify the problem."},
    {"id": 17, "name": "Another Dimension", "description": "Move into 2D/3D space, stack multi-story, tilt/reorient, or use opposite sides."},
    {"id": 18, "name": "Mechanical Vibration", "description": "Oscillate or vibrate; use resonance or ultrasonic frequency."},
    {"id": 19, "name": "Periodic Action", "description": "Replace continuous action with periodic or pulsating actions; vary pulse frequency."},
    {"id": 20, "name": "Continuity of Useful Action", "description": "Carry on work continuously without idle or intermediate strokes."},
    {"id": 21, "name": "Skipping", "description": "Conduct hazardous or harmful steps at very high speed."},
    {"id": 22, "name": "Blessing in Disguise", "description": "Use harmful factors or waste to achieve a positive effect or amplify against another hazard."},
    {"id": 23, "name": "Feedback", "description": "Introduce feedback to improve control, or modify feedback magnitude/direction."},
    {"id": 24, "name": "Intermediary", "description": "Use an intermediary carrier article or temporarily attach an easily removable object."},
    {"id": 25, "name": "Self-Service", "description": "Make an object serve itself by performing auxiliary helpful functions using waste energy/material."},
    {"id": 26, "name": "Copying", "description": "Use simpler/inexpensive copies, optical images, or infrared/UV copies instead of fragile originals."},
    {"id": 27, "name": "Cheap Short-Lived Objects", "description": "Replace an expensive object with a multiple of inexpensive disposable objects."},
    {"id": 28, "name": "Mechanics Substitution", "description": "Replace a mechanical means with sensory (optical, acoustic, thermal, electromagnetic) fields."},
    {"id": 29, "name": "Pneumatics and Hydraulics", "description": "Use gas and liquid parts (inflatable, hydro-cushion, air-bearing) instead of solid parts."},
    {"id": 30, "name": "Flexible Shells and Thin Films", "description": "Use flexible shells/thin films instead of 3D structures; isolate from environment."},
    {"id": 31, "name": "Porous Materials", "description": "Make an object porous or add porous elements (inserts, coatings) to fill with useful substance."},
    {"id": 32, "name": "Color Changes", "description": "Change color or transparency of an object or its external environment."},
    {"id": 33, "name": "Homogeneity", "description": "Make objects interacting with a given object of the same material or identical properties."},
    {"id": 34, "name": "Discarding and Recovering", "description": "Make portions that fulfilled functions disappear (dissolve/evaporate) or restore directly."},
    {"id": 35, "name": "Parameter Changes", "description": "Change physical state (solid/liquid/gas), concentration, flexibility, or temperature."},
    {"id": 36, "name": "Phase Transitions", "description": "Use phenomena occurring during phase transitions (volume change, latent heat)."},
    {"id": 37, "name": "Thermal Expansion", "description": "Use thermal expansion/contraction or multiple materials with different expansion coefficients."},
    {"id": 38, "name": "Strong Oxidants", "description": "Replace common air with oxygen-enriched air, pure oxygen, or ionized gases."},
    {"id": 39, "name": "Inert Atmosphere", "description": "Replace a normal environment with an inert one or add neutral/vacuum parts."},
    {"id": 40, "name": "Composite Materials", "description": "Change from uniform to composite materials."},
]

# Classic Altshuller Matrix core contradiction cells keyed by (improving_id, worsening_id).
# Covers high-frequency design/manufacturing contradictions and provides deterministic lookup.
_TRIZ_CORE_CELLS: dict[tuple[int, int], tuple[int, ...]] = {
    (1, 14): (28, 27, 18, 40),
    (1, 9): (2, 8, 15, 38),
    (1, 27): (3, 11, 1, 27),
    (1, 36): (26, 30, 36, 34),
    (2, 14): (28, 2, 10, 27),
    (2, 27): (10, 28, 8, 3),
    (9, 1): (2, 28, 13, 38),
    (9, 14): (8, 3, 26, 14),
    (9, 22): (14, 20, 19, 35),
    (9, 27): (11, 35, 27, 28),
    (9, 36): (10, 28, 4, 34),
    (9, 39): (10, 19, 35, 38),
    (10, 1): (8, 1, 37, 18),
    (10, 11): (18, 21, 11),
    (10, 14): (35, 10, 14, 27),
    (10, 27): (3, 35, 13, 21),
    (11, 1): (10, 36, 37, 40),
    (11, 14): (9, 18, 3, 40),
    (12, 1): (8, 10, 29, 40),
    (12, 32): (1, 32, 17, 28),
    (14, 1): (1, 8, 40, 15),
    (14, 2): (40, 26, 27, 1),
    (14, 9): (8, 13, 26, 14),
    (14, 26): (29, 10, 27),
    (14, 32): (11, 3, 10, 32),
    (17, 22): (21, 17, 35, 38),
    (17, 27): (19, 35, 3, 10),
    (19, 1): (12, 18, 28, 31),
    (19, 9): (8, 15, 35),
    (22, 9): (16, 35, 38),
    (22, 27): (11, 10, 35),
    (25, 9): (35, 20, 10, 18),
    (25, 27): (10, 30, 4),
    (25, 32): (35, 28, 34, 4),
    (25, 39): (10, 20, 5, 35),
    (27, 1): (3, 8, 10, 40),
    (27, 14): (11, 28),
    (27, 25): (10, 30, 4),
    (27, 32): (1, 35, 16),
    (27, 36): (13, 35, 1),
    (27, 39): (1, 35, 29, 38),
    (28, 25): (24, 34, 28, 32),
    (28, 32): (6, 35, 25, 18),
    (28, 36): (27, 35, 10, 34),
    (29, 25): (32, 26, 28, 18),
    (29, 32): (13, 32, 2),
    (30, 27): (27, 24, 2, 40),
    (31, 27): (24, 2, 40, 39),
    (32, 14): (1, 3, 10, 32),
    (32, 27): (1, 35, 13, 10),
    (32, 36): (27, 26, 1),
    (33, 36): (32, 26, 12, 17),
    (35, 36): (15, 29, 37, 28),
    (36, 27): (13, 10, 28),
    (37, 28): (26, 24, 32, 28),
    (38, 36): (15, 24, 10),
    (39, 1): (35, 26, 24, 37),
    (39, 9): (10, 19, 35, 38),
    (39, 14): (29, 28, 10, 18),
    (39, 25): (35, 20, 10, 38),
    (39, 27): (1, 35, 10, 38),
    (39, 29): (18, 10, 32, 1),
    (39, 32): (35, 28, 2, 24),
    (39, 36): (12, 17, 28, 24),
}


def lookup_triz_contradiction(improving_id: int, worsening_id: int) -> dict[str, Any]:
    """Return TRIZ parameters and recommended Inventive Principles for a contradiction pair."""
    if not (1 <= improving_id <= 39) or not (1 <= worsening_id <= 39):
        raise ValueError("TRIZ parameters must be in range 1..39.")
    if improving_id == worsening_id:
        return {
            "improving": TRIZ_39_PARAMETERS[improving_id - 1],
            "worsening": TRIZ_39_PARAMETERS[worsening_id - 1],
            "match_type": "self",
            "principles": [],
            "note": "Improving and worsening parameters are identical; choose a distinct worsening trade-off parameter.",
        }

    direct = _TRIZ_CORE_CELLS.get((improving_id, worsening_id))
    if direct is not None:
        p_ids = list(direct)
        match_type = "exact"
    else:
        # Check reverse symmetry or top frequency-ranked generic TRIZ inventive principles for cross-domain pairs
        rev = _TRIZ_CORE_CELLS.get((worsening_id, improving_id))
        if rev is not None:
            p_ids = list(rev)
            match_type = "symmetric_tradeoff"
        else:
            p_ids = [1, 10, 15, 35]
            match_type = "general_heuristic"

    principles = [TRIZ_40_PRINCIPLES[pid - 1] for pid in p_ids]
    return {
        "improving": TRIZ_39_PARAMETERS[improving_id - 1],
        "worsening": TRIZ_39_PARAMETERS[worsening_id - 1],
        "match_type": match_type,
        "principles": principles,
    }


# ---------------------------------------------------------------------------
# 6. Safe AST Form Formula Sandbox
# ---------------------------------------------------------------------------


def _flatten_args(args: tuple[Any, ...]) -> list[float]:
    out: list[float] = []
    for a in args:
        if isinstance(a, (list, tuple)):
            out.extend(_flatten_args(tuple(a)))
        elif a is not None and a != "":
            out.append(float(a))
    return out


def _safe_avg(*args: Any) -> float:
    vals = _flatten_args(args)
    return (sum(vals) / len(vals)) if vals else 0.0


def _safe_min(*args: Any) -> float:
    vals = _flatten_args(args)
    return min(vals) if vals else 0.0


def _safe_max(*args: Any) -> float:
    vals = _flatten_args(args)
    return max(vals) if vals else 0.0


_SAFE_FUNCS: dict[str, Any] = {
    "SUM": lambda *a: sum(_flatten_args(a)),
    "AVG": _safe_avg,
    "MIN": _safe_min,
    "MAX": _safe_max,
    "COUNT": lambda *a: float(len(_flatten_args(a))),
    "ROUND": lambda x, n=2: round(float(x), int(n)),
    "ABS": lambda x: abs(float(x)),
    "SQRT": lambda x: math.sqrt(max(0.0, float(x))),
    "CEIL": lambda x: float(math.ceil(float(x))),
    "FLOOR": lambda x: float(math.floor(float(x))),
    "IF": lambda cond, a, b: a if bool(cond) else b,
    "RPN": lambda s, o, d: compute_fmea_rpn(int(s), int(o), int(d)),
    "AIAG_AP": lambda s, o, d: compute_aiag_vda_ap(int(s), int(o), int(d)),
    "KANO_CAT": lambda f, d: classify_kano_pair(str(f), str(d)),
}


def safe_eval_form_formula(expr: str, env: dict[str, Any]) -> Any:
    """Safely evaluate declarative form formula using Python AST whitelist."""
    cleaned = str(expr or "").strip()
    if cleaned.startswith("="):
        cleaned = cleaned[1:].strip()
    if not cleaned:
        return ""
    tree = ast.parse(cleaned, mode="eval")

    def _eval_node(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return _eval_node(node.body)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, (int, float, str, bool)) or node.value is None:
                return node.value
            raise ValueError("Unsupported literal in formula.")
        if isinstance(node, ast.Name):
            if node.id in env:
                return env[node.id]
            raise ValueError(f"Unknown variable {node.id!r} in formula.")
        if isinstance(node, ast.List):
            return [_eval_node(el) for el in node.elts]
        if isinstance(node, ast.BinOp):
            left = float(_eval_node(node.left))
            right = float(_eval_node(node.right))
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                return left / right if right != 0.0 else 0.0
            if isinstance(node.op, ast.Pow):
                return left ** right
            if isinstance(node.op, ast.Mod):
                return left % right if right != 0.0 else 0.0
            raise ValueError("Unsupported binary operator in formula.")
        if isinstance(node, ast.UnaryOp):
            val = float(_eval_node(node.operand))
            if isinstance(node.op, ast.USub):
                return -val
            if isinstance(node.op, ast.UAdd):
                return +val
            raise ValueError("Unsupported unary operator.")
        if isinstance(node, ast.Compare) and len(node.ops) == 1 and len(node.comparators) == 1:
            lv = _eval_node(node.left)
            rv = _eval_node(node.comparators[0])
            op = node.ops[0]
            if isinstance(op, ast.Eq):
                return lv == rv
            if isinstance(op, ast.NotEq):
                return lv != rv
            if isinstance(op, ast.Lt):
                return float(lv) < float(rv)
            if isinstance(op, ast.LtE):
                return float(lv) <= float(rv)
            if isinstance(op, ast.Gt):
                return float(lv) > float(rv)
            if isinstance(op, ast.GtE):
                return float(lv) >= float(rv)
            raise ValueError("Unsupported comparison operator.")
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id.upper() not in _SAFE_FUNCS:
                raise ValueError("Unsupported function call in formula.")
            fn = _SAFE_FUNCS[node.func.id.upper()]
            args = tuple(_eval_node(a) for a in node.args)
            return fn(*args)
        raise ValueError(f"Disallowed AST node in formula: {type(node).__name__}")

    return _eval_node(tree)
