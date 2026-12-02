"""Build-time statistical verification & cryptographic engine manifest generator."""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from stat_engine.core.validation_hash import (
    HASH_SCOPE_DESCRIPTION,
    HASH_SCOPE_DIRS,
    METHOD_SPECS,
    _engine_py_files,
    compute_engine_sha256,
)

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
    print("[1/5] Running test_reference_cases.py (hand-calculated reference cases)...")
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
    print("[2/5] Running NIST StRD datasets (tests/data/strd)...")
    sys.path.insert(0, str(ROOT))
    from tests import nist_strd_runner

    summary = nist_strd_runner.summary(nist_strd_runner.run_all())
    for r in summary["results"]:
        print(f"  {'PASS' if r['passed'] else 'FAIL'}  {r['group']:18s} {r['dataset']:9s} min LRE {r['min_lre']:5.1f} (need {r['threshold']})")
    if summary["datasets_passed"] != summary["datasets_total"]:
        raise RuntimeError(f"NIST StRD: only {summary['datasets_passed']}/{summary['datasets_total']} datasets passed.")
    return summary


def _run_pytest_suites() -> dict[str, int]:
    print("[3/5] Running full pytest validation suites (tests/ + test_edge_cases.py + test_reference_cases.py)...")
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "pytest",
            "tests/",
            "test_edge_cases.py",
            "test_reference_cases.py",
            "-v",
            "--tb=short",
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
        m_fail = re.search(r"(\d+)\s+(failed|error|skipped|xfailed|xpassed)", proc.stdout, flags=re.IGNORECASE)
        if m_fail and int(m_fail.group(1)) > 0:
            raise RuntimeError(f"Pytest did not achieve 100% clean pass: {m_fail.group(0)}")

    m_pass = re.search(r"(\d+)\s+passed", proc.stdout)
    if not m_pass:
        raise RuntimeError("Could not parse passed count from pytest output.")
    total_executions = int(m_pass.group(1))
    if total_executions == 0:
        raise RuntimeError("Zero pytest cases ran.")

    # Count actual executed node lines to separate non-overlapping pytest tests from NIST/ref wrappers
    passed_nodes = [
        line.strip()
        for line in proc.stdout.splitlines()
        if " PASSED" in line and "::" in line
    ]
    overlap_nist = sum(1 for ln in passed_nodes if ln.startswith("tests/test_nist_strd.py::") or ln.startswith("tests\\test_nist_strd.py::"))
    overlap_ref = sum(1 for ln in passed_nodes if ln.startswith("test_reference_cases.py::"))
    if len(passed_nodes) != total_executions:
        raise RuntimeError(f"Pytest node line count ({len(passed_nodes)}) != passed summary ({total_executions}).")
    unique_tests = total_executions - overlap_nist - overlap_ref

    return {
        "passed": total_executions,
        "total_executions": total_executions,
        "unique_tests": unique_tests,
        "overlap_nist_strd": overlap_nist,
        "overlap_reference_wrapper": overlap_ref,
        "failed": 0,
        "skipped": 0,
    }


def _run_frontend_checks() -> dict:
    print("[4/5] Running frontend TypeScript & built asset checks...")
    frontend_dir = ROOT / "frontend"
    tsc_bin = frontend_dir / "node_modules" / ".bin" / ("tsc.cmd" if sys.platform == "win32" else "tsc")
    tsc_passed = False
    if tsc_bin.is_file():
        proc = subprocess.run(
            [str(tsc_bin), "--noEmit"],
            cwd=str(frontend_dir),
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"Frontend TypeScript check failed:\n{proc.stdout}\n{proc.stderr}")
        tsc_passed = True

    dist_dir = frontend_dir / "dist"
    web_dist_dir = ROOT / "web_dist"
    dist_files = {
        p.relative_to(dist_dir).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in dist_dir.rglob("*")
        if p.is_file()
    } if dist_dir.is_dir() else {}
    web_files = {
        p.relative_to(web_dist_dir).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in web_dist_dir.rglob("*")
        if p.is_file()
    } if web_dist_dir.is_dir() else {}

    mismatched = sorted(k for k, h in dist_files.items() if web_files.get(k) != h)
    stale_extra = sorted(k for k in web_files if k not in dist_files)
    asset_parity_ok = bool(dist_files) and not mismatched and not stale_extra

    checks_total = (1 if tsc_bin.is_file() else 0) + 1
    checks_passed = (1 if tsc_passed else 0) + (1 if asset_parity_ok else 0)
    if not asset_parity_ok:
        raise RuntimeError(
            f"Frontend asset parity check failed: mismatched={mismatched}, stale_extra={stale_extra}, dist_count={len(dist_files)}"
        )

    return {
        "passed": checks_passed,
        "total": checks_total,
        "tsc_noemit_passed": tsc_passed,
        "dist_file_count": len(dist_files),
        "web_dist_file_count": len(web_files),
        "mismatched_files": mismatched,
        "stale_extra_files": stale_extra,
    }


def main() -> int:
    # A stale manifest would make the integrity test fail while we re-validate; it is rewritten below
    stale = ROOT / "backend" / "validation_manifest.json"
    if stale.is_file():
        stale.unlink()
    ref_passed, ref_total = _run_reference_cases()
    nist = _run_nist_strd()
    pytest_info = _run_pytest_suites()
    frontend_info = _run_frontend_checks()

    print("[5/5] Computing SHA-256 fingerprint across stat_engine/ and backend/...")
    hashed_files = _engine_py_files(ROOT)
    engine_sha256, file_count = compute_engine_sha256(ROOT, hashed_files)
    if not engine_sha256 or file_count == 0:
        raise RuntimeError("Failed to hash runtime Python modules.")

    integrity_info = {
        "passed": 1,
        "total": 1,
        "hashed_file_count": file_count,
        "hash_algorithm": "SHA-256",
    }

    now = datetime.now(timezone.utc)
    short_hash = engine_sha256[:8]
    app_version = _read_app_version()

    unique_total = (
        ref_total
        + nist["datasets_total"]
        + pytest_info["unique_tests"]
        + frontend_info["total"]
        + integrity_info["total"]
    )
    unique_passed = (
        ref_passed
        + nist["datasets_passed"]
        + pytest_info["unique_tests"]
        + frontend_info["passed"]
        + integrity_info["passed"]
    )
    total_executions = (
        ref_total
        + nist["datasets_total"]
        + pytest_info["total_executions"]
        + frontend_info["total"]
        + integrity_info["total"]
    )

    manifest = {
        "app_name": "Six Sigma Desktop",
        "app_version": app_version,
        "build_id": f"SIG-{short_hash.upper()}-{now.strftime('%Y%m%d')}",
        "build_timestamp": now.isoformat(),
        "engine_sha256": engine_sha256,
        "short_hash": short_hash,
        "engine_file_count": file_count,
        "hash_scope": {
            "directories": list(HASH_SCOPE_DIRS),
            "description": HASH_SCOPE_DESCRIPTION,
            "files": [p.relative_to(ROOT).as_posix() for p in hashed_files],
        },
        "tolerance": 1e-3,
        "passed_checks": unique_passed,
        "total_checks": unique_total,
        "unique_checks_passed": unique_passed,
        "unique_checks_total": unique_total,
        "total_test_executions": total_executions,
        "reference_cases": {
            "passed": ref_passed,
            "total": ref_total,
            "tolerance": 1e-3,
            "description": "Hand-calculated textbook reference values (ASTM E2587 / AIAG MSA / Montgomery)",
        },
        "nist_strd": nist,
        "pytest_suite": pytest_info,
        "frontend_checks": frontend_info,
        "integrity_checks": integrity_info,
        "standards": [
            f"NIST StRD: {nist['datasets_passed']}/{nist['datasets_total']} datasets passed "
            f"({', '.join(nist['groups'])}; LRE thresholds by difficulty)",
            f"{ref_passed}/{ref_total} hand-calculated reference cases (tolerance 0.001)",
            f"{pytest_info['unique_tests']} unique pytest tests ({pytest_info['total_executions']} total pytest executions)",
            "Control-chart constants checked against ASTM E2587 tables",
            "Methods follow AIAG MSA 4th Ed. and Montgomery (Introduction to SQC)",
        ],
        "method_specs": METHOD_SPECS,
    }

    out_path = ROOT / "backend" / "validation_manifest.json"
    out_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(
        f"Validation manifest written to {out_path}\n"
        f"  Build ID:          {manifest['build_id']}\n"
        f"  Runtime SHA256:    {engine_sha256} ({file_count} files)\n"
        f"  Unique Verified:   {unique_passed}/{unique_total} "
        f"({nist['datasets_passed']}/{nist['datasets_total']} NIST + {ref_passed}/{ref_total} ref + "
        f"{pytest_info['unique_tests']} unique pytest + {frontend_info['passed']} frontend + {integrity_info['passed']} integrity)\n"
        f"  Total Executions:  {total_executions} (incl. {pytest_info['overlap_nist_strd']} NIST + {pytest_info['overlap_reference_wrapper']} ref pytest wrappers)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
