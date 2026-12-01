"""Build-time statistical verification & cryptographic engine manifest generator."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from stat_engine.core.validation_hash import METHOD_SPECS, compute_engine_sha256

ROOT = Path(__file__).resolve().parent


def _read_app_version() -> str:
    pyproject = ROOT / "pyproject.toml"
    if pyproject.is_file():
        text = pyproject.read_text(encoding="utf-8")
        m = re.search(r'^version\s*=\s*"([^"]+)"', text, flags=re.MULTILINE)
        if m:
            return m.group(1).strip()
    return "0.1.0"


def _run_reference_cases() -> tuple[int, int]:
    print("[1/4] Running test_reference_cases.py (hand-calculated reference cases)...")
    proc = subprocess.run(
        [sys.executable, str(ROOT / "test_reference_cases.py")],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    print(proc.stdout)
    if proc.stderr.strip():
        print(proc.stderr, file=sys.stderr)
    if proc.returncode != 0:
        raise RuntimeError(f"test_reference_cases.py failed with exit code {proc.returncode}.")

    m = re.search(r"Total:\s*(\d+)\s*checks,\s*(\d+)\s*PASSED,\s*(\d+)\s*FAILED", proc.stdout)
    if not m:
        raise RuntimeError("Could not parse pass/fail summary from test_reference_cases.py output.")
    total, passed, failed = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if failed != 0 or passed != total or total == 0:
        raise RuntimeError(f"Reference cases incomplete: {passed}/{total} passed, {failed} failed.")
    return passed, total


def _run_nist_strd() -> dict:
    print("[2/4] Running NIST StRD datasets (tests/data/strd)...")
    sys.path.insert(0, str(ROOT))
    from tests import nist_strd_runner

    summary = nist_strd_runner.summary(nist_strd_runner.run_all())
    for r in summary["results"]:
        print(f"  {'PASS' if r['passed'] else 'FAIL'}  {r['group']:18s} {r['dataset']:9s} min LRE {r['min_lre']:5.1f} (need {r['threshold']})")
    if summary["datasets_passed"] != summary["datasets_total"]:
        raise RuntimeError(f"NIST StRD: only {summary['datasets_passed']}/{summary['datasets_total']} datasets passed.")
    return summary


def _run_pytest_suites() -> int:
    print("[3/4] Running full pytest validation suites (tests/ including test_full_engine_audit.py, plus test_edge_cases.py)...")
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "pytest",
            "tests/",
            "test_edge_cases.py",
            "test_reference_cases.py",
            "-q",
        ],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    print(proc.stdout)
    if proc.stderr.strip():
        print(proc.stderr, file=sys.stderr)
    if proc.returncode != 0:
        raise RuntimeError(f"pytest validation suite failed with exit code {proc.returncode}.")

    if re.search(r"\b(failed|error|errors|skipped|xfailed|xpassed)\b", proc.stdout, flags=re.IGNORECASE):
        m_fail = re.search(r"(\d+)\s+(failed|error|skipped)", proc.stdout, flags=re.IGNORECASE)
        if m_fail and int(m_fail.group(1)) > 0:
            raise RuntimeError(f"Pytest did not achieve 100% clean pass: {m_fail.group(0)}")

    m_pass = re.search(r"(\d+)\s+passed", proc.stdout)
    if not m_pass:
        raise RuntimeError("Could not parse passed count from pytest output.")
    passed = int(m_pass.group(1))
    if passed == 0:
        raise RuntimeError("Zero pytest cases ran.")
    return passed


def main() -> int:
    # A stale manifest would make the integrity test fail while we re-validate; it is rewritten below
    stale = ROOT / "backend" / "validation_manifest.json"
    if stale.is_file():
        stale.unlink()
    ref_passed, ref_total = _run_reference_cases()
    nist = _run_nist_strd()
    pytest_passed = _run_pytest_suites()

    print("[4/4] Computing SHA-256 fingerprint across stat_engine/...")
    engine_sha256, file_count = compute_engine_sha256(ROOT)
    if not engine_sha256 or file_count == 0:
        raise RuntimeError("Failed to hash stat_engine/ Python modules.")

    now = datetime.now(timezone.utc)
    short_hash = engine_sha256[:8]
    app_version = _read_app_version()
    total_checks = ref_total + nist["datasets_total"] + pytest_passed
    passed_checks = ref_passed + nist["datasets_passed"] + pytest_passed

    manifest = {
        "app_name": "Six Sigma Desktop",
        "app_version": app_version,
        "build_id": f"SIG-{short_hash.upper()}-{now.strftime('%Y%m%d')}",
        "build_timestamp": now.isoformat(),
        "engine_sha256": engine_sha256,
        "short_hash": short_hash,
        "engine_file_count": file_count,
        "tolerance": 1e-3,
        "passed_checks": passed_checks,
        "total_checks": total_checks,
        "reference_cases": {
            "passed": ref_passed,
            "total": ref_total,
            "tolerance": 1e-3,
            "description": "Hand-calculated textbook reference values (ASTM E2587 / AIAG MSA / Montgomery)",
        },
        "nist_strd": nist,
        "pytest_suite": {
            "passed": pytest_passed,
            "failed": 0,
            "skipped": 0,
        },
        "standards": [
            f"NIST StRD: {nist['datasets_passed']}/{nist['datasets_total']} datasets passed "
            f"({', '.join(nist['groups'])}; LRE thresholds by difficulty)",
            f"{ref_passed}/{ref_total} hand-calculated reference cases (tolerance 0.001)",
            "Control-chart constants checked against ASTM E2587 tables",
            "Methods follow AIAG MSA 4th Ed. and Montgomery (Introduction to SQC)",
        ],
        "method_specs": METHOD_SPECS,
    }

    out_path = ROOT / "backend" / "validation_manifest.json"
    out_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(
        f"Validation manifest written to {out_path}\n"
        f"  Build ID:      {manifest['build_id']}\n"
        f"  Engine SHA256: {engine_sha256}\n"
        f"  Verified Pass: {passed_checks}/{total_checks} "
        f"({nist['datasets_passed']}/{nist['datasets_total']} NIST StRD datasets + {ref_passed}/{ref_total} reference cases + {pytest_passed} pytest)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
