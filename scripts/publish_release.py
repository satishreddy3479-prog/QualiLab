"""Publish or update the single rolling 'latest' GitHub Release for Six Sigma Desktop.

Ensures at most ONE GitHub release exists on the repository at all times:
any older releases with other tags are removed, the rolling 'latest' release
and tag are updated to HEAD, and dist/SixSigmaDesktop.exe (+ SHA-256 file)
is uploaded cleanly.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
EXE_PATH = ROOT / "dist" / "SixSigmaDesktop.exe"
NOEXE_ZIP_PATH = ROOT / "dist" / "SixSigma-NoEXE-SourceBundle.zip"
HF_GRADIO_ZIP_PATH = ROOT / "dist" / "SixSigma-HF-GradioSpace.zip"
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


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _build_release_notes(commit_sha: str, exe_sha256: str, exe_bytes: int) -> str:
    size_mb = exe_bytes / (1024 * 1024)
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
            "## Six Sigma — Portable Windows Desktop App (`latest`)",
            "",
            "Standalone offline-first statistical quality & Six Sigma analytics suite for Windows.",
            "",
            "### Download & Run",
            "- Download **`SixSigmaDesktop.exe`** below (`~{:.1f} MB`, no installer or Python required).".format(size_mb),
            "- Verify integrity using **`SixSigmaDesktop.exe.sha256`**:",
            f"  - `SHA256`: `{exe_sha256}`",
            "",
            "### Verification & Build Metadata",
            f"- **Commit:** `{commit_sha}`",
            f"- **Validation:** {val_line}",
            "",
            "### Corporate / Managed Windows PCs (No Local `.exe` / No Python)",
            "- **Hosted Web App (`SixSigma-HF-GradioSpace.zip`):** Extract and upload its contents into a free Hugging Face **Gradio (`Blank`)** Space (`Files → Add file → Upload files`), or deploy `Dockerfile` / `render.yaml` (`name: sixsigma`) on Render, then open in Chrome/Edge.",
            "- If Microsoft Defender SmartScreen displays *\"Unknown publisher\"* without a *Run anyway* button (because the standalone EXE does not carry an organization/commercial Authenticode signature):",
            "  1. **Zero-EXE Edge App Option:** Download **`SixSigma-NoEXE-SourceBundle.zip`**, unzip it, run `pip install -e .`, and launch `python scripts/launch_edge_app.py` (uses signed `python.exe` + signed `msedge.exe --app=...` with pre-built UI and zero unsigned custom `.exe`).",
            "  2. **IT Hash Allowlist:** Send your IT admin `SixSigmaDesktop.exe.sha256` to allowlist `SixSigmaDesktop.exe` in Defender/AppLocker.",
            "  3. **Authenticode Signing:** Sign `SixSigmaDesktop.exe` using `scripts/sign_release.ps1` with your organization's internal PKI or commercial certificate.",
            "",
            "> This is a single rolling release; every new update refreshes this release cleanly so only one release is kept.",
        ]
    )


def main() -> int:
    if not EXE_PATH.is_file():
        print(f"ERROR: Binary not found at {EXE_PATH}. Build with SixSigmaDesktop.spec first.", file=sys.stderr)
        return 1

    repo = _repo_slug()
    token = _github_token()
    commit_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    short_sha = commit_sha[:7]
    exe_bytes = EXE_PATH.stat().st_size
    exe_sha256 = _sha256_file(EXE_PATH)
    noexe_bytes = _build_noexe_source_zip(NOEXE_ZIP_PATH)
    hf_gradio_bytes = _build_hf_gradio_zip(HF_GRADIO_ZIP_PATH)
    notes = _build_release_notes(commit_sha, exe_sha256, exe_bytes)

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
            "name": f"Six Sigma Desktop (Latest • {short_sha})",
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
            # Clean old assets before uploading fresh binaries
            for asset in target_release.get("assets", []):
                a_id = asset["id"]
                print(f"Deleting previous asset {asset.get('name')} (id={a_id})...")
                client.delete(f"{api_base}/releases/assets/{a_id}").raise_for_status()
            print(f"Updating existing release '{RELEASE_TAG}' (id={rel_id})...")
            r_up = client.patch(f"{api_base}/releases/{rel_id}", json=payload)
            r_up.raise_for_status()
            release_obj = r_up.json()

        upload_url = release_obj["upload_url"].split("{")[0]

        # Upload SixSigmaDesktop.exe (streamed in chunks for reliable large uploads)
        print(f"Uploading {EXE_PATH.name} ({exe_bytes:,} bytes)...")

        def _stream_file(path: Path):
            with path.open("rb") as f_stream:
                while chunk := f_stream.read(1024 * 1024):
                    yield chunk

        r_exe = client.post(
            upload_url,
            params={"name": "SixSigmaDesktop.exe"},
            headers={
                **headers,
                "Content-Type": "application/octet-stream",
                "Content-Length": str(exe_bytes),
            },
            content=_stream_file(EXE_PATH),
        )
        r_exe.raise_for_status()
        asset_exe = r_exe.json()
        if asset_exe.get("size") != exe_bytes:
            raise RuntimeError(f"Uploaded size mismatch: {asset_exe.get('size')} vs {exe_bytes}")

        # Upload SixSigmaDesktop.exe.sha256
        sha_text = f"{exe_sha256}  SixSigmaDesktop.exe\n".encode("utf-8")
        r_sha = client.post(
            upload_url,
            params={"name": "SixSigmaDesktop.exe.sha256"},
            headers={**headers, "Content-Type": "text/plain; charset=utf-8"},
            content=sha_text,
        )
        r_sha.raise_for_status()

        # Upload SixSigma-NoEXE-SourceBundle.zip (for managed PCs blocking unsigned EXEs)
        print(f"Uploading {NOEXE_ZIP_PATH.name} ({noexe_bytes:,} bytes)...")
        with NOEXE_ZIP_PATH.open("rb") as f_zip:
            r_zip = client.post(
                upload_url,
                params={"name": "SixSigma-NoEXE-SourceBundle.zip"},
                headers={**headers, "Content-Type": "application/zip"},
                content=f_zip.read(),
            )
            r_zip.raise_for_status()

        # Upload SixSigma-HF-GradioSpace.zip (for Hugging Face free Blank Gradio Spaces)
        print(f"Uploading {HF_GRADIO_ZIP_PATH.name} ({hf_gradio_bytes:,} bytes)...")
        with HF_GRADIO_ZIP_PATH.open("rb") as f_hf:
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
