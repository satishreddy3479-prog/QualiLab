"""Publish or update the single rolling 'latest' GitHub Release for Six Sigma.

Ensures at most ONE GitHub release exists on the repository at all times:
any older releases with other tags are removed, the rolling 'latest' release
and tag are updated to HEAD, and only zero-EXE bundles (SixSigma-NoEXE-SourceBundle.zip
and SixSigma-HF-GradioSpace.zip) are uploaded cleanly without leaving local dist/ artifacts.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "backend" / "validation_manifest.json"
RELEASE_TAG = "latest"


def _repo_slug() -> str:
    url = subprocess.check_output(
        ["git", "remote", "get-url", "origin"], cwd=ROOT, text=True
    ).strip()
    m = re.search(r"github\.com[:/]([^/]+/[^/.]+?)(?:\.git)?$", url)
    if not m:
        raise RuntimeError(f"Could not parse GitHub owner/repo from origin URL: {url}")
    return m.group(1)


def _github_token() -> str:
    env_tok = os.environ.get("GITHUB_TOKEN", "").strip()
    if env_tok:
        return env_tok
    proc = subprocess.run(
        ["git", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        text=True,
        capture_output=True,
        check=True,
        cwd=ROOT,
    )
    creds = dict(
        line.split("=", 1) for line in proc.stdout.strip().splitlines() if "=" in line
    )
    tok = creds.get("password", "").strip()
    if not tok:
        raise RuntimeError("No GitHub credential available from env or git credential fill.")
    return tok


def _build_noexe_source_zip(dest_zip: Path) -> int:
    """Bundle pre-built frontend/dist + Python backend/stat_engine without custom unsigned .exe binaries."""
    dest_zip.parent.mkdir(parents=True, exist_ok=True)
    dirs = ["backend", "stat_engine", "frontend/dist", "assets"]
    files = [
        "desktop_app.py",
        "pyproject.toml",
        "scripts/launch_edge_app.py",
        "scripts/launch_from_source.ps1",
    ]
    guide = (
        "Six Sigma — Zero-Unsigned-EXE Launch Guide (Company / Managed Windows PC)\n"
        "========================================================================\n\n"
        "Prerequisites: IT-approved Python 3.11+ and Microsoft Edge (or Chrome).\n"
        "Node.js is NOT required (frontend/dist is pre-built).\n\n"
        "Steps:\n"
        "  1. python -m venv .venv\n"
        "  2. .\\.venv\\Scripts\\python.exe -m pip install -e .\n"
        "  3. .\\.venv\\Scripts\\python.exe scripts\\launch_edge_app.py\n\n"
        "Six Sigma opens as a standalone desktop window inside signed Microsoft Edge (--app mode).\n"
    )
    with zipfile.ZipFile(dest_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_dir in dirs:
            base = ROOT / rel_dir
            if not base.is_dir():
                continue
            for p in sorted(base.rglob("*")):
                if p.is_dir() or "__pycache__" in p.parts or p.suffix == ".pyc":
                    continue
                zf.write(p, arcname=p.relative_to(ROOT).as_posix())
        for rel_file in files:
            p = ROOT / rel_file
            if p.is_file():
                zf.write(p, arcname=rel_file)
        zf.writestr("README_COMPANY_PC.txt", guide)
    return dest_zip.stat().st_size


def _build_hf_gradio_zip(dest_zip: Path) -> int:
    """Bundle pre-built web_dist + app.py + requirements.txt for Hugging Face Blank Gradio Spaces."""
    dest_zip.parent.mkdir(parents=True, exist_ok=True)
    dist_src = ROOT / "frontend" / "dist"
    if not dist_src.is_dir():
        dist_src = ROOT / "web_dist"
    dirs = ["backend", "stat_engine", "assets"]
    files = ["app.py", "requirements.txt", "pyproject.toml"]
    with zipfile.ZipFile(dest_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_dir in dirs:
            base = ROOT / rel_dir
            if not base.is_dir():
                continue
            for p in sorted(base.rglob("*")):
                if p.is_dir() or "__pycache__" in p.parts or p.suffix == ".pyc":
                    continue
                zf.write(p, arcname=p.relative_to(ROOT).as_posix())
        if dist_src.is_dir():
            for p in sorted(dist_src.rglob("*")):
                if p.is_dir():
                    continue
                zf.write(p, arcname=f"web_dist/{p.relative_to(dist_src).as_posix()}")
        for rel_file in files:
            p = ROOT / rel_file
            if p.is_file():
                zf.write(p, arcname=rel_file)
    return dest_zip.stat().st_size


def _build_release_notes(commit_sha: str) -> str:
    val_line = "Validation manifest not found."
    if MANIFEST_PATH.is_file():
        m = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        val_line = (
            f"Build ID `{m.get('build_id', 'unknown')}` — "
            f"**{m.get('passed_checks')}/{m.get('total_checks')}** checks passed "
            f"(`{m.get('nist_strd', {}).get('datasets_passed')}/"
            f"{m.get('nist_strd', {}).get('datasets_total')}` NIST StRD datasets, "
            f"`{m.get('reference_cases', {}).get('passed')}/"
            f"{m.get('reference_cases', {}).get('total')}` textbook reference cases, "
            f"Engine SHA256 `{m.get('short_hash', '')}`)"
        )

    return "\n".join(
        [
            "## Six Sigma — Web & Zero-EXE Quality Analytics Suite (`latest`)",
            "",
            "Zero-install web app and pure Python/WebView statistical quality & Six Sigma analytics suite.",
            "",
            "### Deployment & Run Options (Zero Custom `.exe` Binaries)",
            "- **Hosted Web App (`SixSigma-HF-GradioSpace.zip`):** Deploy on Render (`render.yaml` / `Dockerfile`), Docker, or upload `SixSigma-HF-GradioSpace.zip` contents into a free Hugging Face **Gradio (`Blank`)** Space (`Files -> Add file -> Upload files`).",
            "- **Local Zero-EXE Launch (`SixSigma-NoEXE-SourceBundle.zip`):** Unzip, run `pip install -e .`, and launch `python scripts/launch_edge_app.py` (uses signed `python.exe` + signed Microsoft Edge `--app=...`) or `uvicorn backend.api:app`.",
            "",
            "### Verification & Build Metadata",
            f"- **Commit:** `{commit_sha}`",
            f"- **Validation:** {val_line}",
            "",
            "> This is a single rolling release; every new update refreshes this release cleanly so only one release is kept.",
        ]
    )


def main() -> int:
    repo = _repo_slug()
    token = _github_token()
    commit_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    short_sha = commit_sha[:7]
    notes = _build_release_notes(commit_sha)

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        noexe_zip_path = tmp_path / "SixSigma-NoEXE-SourceBundle.zip"
        hf_gradio_zip_path = tmp_path / "SixSigma-HF-GradioSpace.zip"
        noexe_bytes = _build_noexe_source_zip(noexe_zip_path)
        hf_gradio_bytes = _build_hf_gradio_zip(hf_gradio_zip_path)

        # Point rolling tag 'latest' strictly at HEAD and push cleanly
        subprocess.run(["git", "tag", "-f", RELEASE_TAG, commit_sha], cwd=ROOT, check=True)
        subprocess.run(["git", "push", "origin", RELEASE_TAG, "--force"], cwd=ROOT, check=True)

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        api_base = f"https://api.github.com/repos/{repo}"

        with httpx.Client(
            headers=headers,
            timeout=httpx.Timeout(connect=30.0, read=600.0, write=600.0, pool=30.0),
        ) as client:
            # 1. Inspect existing releases & enforce single release policy
            r_list = client.get(f"{api_base}/releases")
            r_list.raise_for_status()
            releases = r_list.json()

            target_release = None
            for rel in releases:
                if rel.get("tag_name") == RELEASE_TAG and target_release is None:
                    target_release = rel
                else:
                    rel_id = rel["id"]
                    print(f"Removing extra release id={rel_id} tag={rel.get('tag_name')} ...")
                    r_del = client.delete(f"{api_base}/releases/{rel_id}")
                    r_del.raise_for_status()

            if target_release is None:
                r_tag = client.get(f"{api_base}/releases/tags/{RELEASE_TAG}")
                if r_tag.status_code == 200:
                    target_release = r_tag.json()

            payload = {
                "tag_name": RELEASE_TAG,
                "target_commitish": commit_sha,
                "name": f"Six Sigma (Latest • {short_sha})",
                "body": notes,
                "draft": False,
                "prerelease": False,
            }

            if target_release is None:
                print(f"Creating release '{RELEASE_TAG}'...")
                r_new = client.post(f"{api_base}/releases", json=payload)
                if r_new.status_code == 422:
                    r_tag = client.get(f"{api_base}/releases/tags/{RELEASE_TAG}")
                    r_tag.raise_for_status()
                    target_release = r_tag.json()
                else:
                    r_new.raise_for_status()
                    release_obj = r_new.json()

            if target_release is not None:
                rel_id = target_release["id"]
                # Clean old assets before uploading fresh bundles
                for asset in target_release.get("assets", []):
                    a_id = asset["id"]
                    print(f"Deleting previous asset {asset.get('name')} (id={a_id})...")
                    client.delete(f"{api_base}/releases/assets/{a_id}").raise_for_status()
                print(f"Updating existing release '{RELEASE_TAG}' (id={rel_id})...")
                r_up = client.patch(f"{api_base}/releases/{rel_id}", json=payload)
                r_up.raise_for_status()
                release_obj = r_up.json()

            upload_url = release_obj["upload_url"].split("{")[0]

            # Upload SixSigma-NoEXE-SourceBundle.zip
            print(f"Uploading {noexe_zip_path.name} ({noexe_bytes:,} bytes)...")
            with noexe_zip_path.open("rb") as f_zip:
                r_zip = client.post(
                    upload_url,
                    params={"name": "SixSigma-NoEXE-SourceBundle.zip"},
                    headers={**headers, "Content-Type": "application/zip"},
                    content=f_zip.read(),
                )
                r_zip.raise_for_status()

            # Upload SixSigma-HF-GradioSpace.zip (for Hugging Face free Blank Gradio Spaces)
            print(f"Uploading {hf_gradio_zip_path.name} ({hf_gradio_bytes:,} bytes)...")
            with hf_gradio_zip_path.open("rb") as f_hf:
                r_hf = client.post(
                    upload_url,
                    params={"name": "SixSigma-HF-GradioSpace.zip"},
                    headers={**headers, "Content-Type": "application/zip"},
                    content=f_hf.read(),
                )
                r_hf.raise_for_status()

            # Verify exactly one release exists
            r_verify = client.get(f"{api_base}/releases")
            r_verify.raise_for_status()
            final_rels = r_verify.json()
            assert len(final_rels) == 1, f"Expected 1 release, found {len(final_rels)}"
            print(f"Published single release cleanly: {final_rels[0]['html_url']}")
            print(f"Assets: {[(a['name'], a['size'], a['state']) for a in final_rels[0].get('assets', [])]}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
