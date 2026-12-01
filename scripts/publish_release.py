"""Publish or update the single rolling 'latest' GitHub Release for QualiLab Desktop.

Ensures at most ONE GitHub release exists on the repository at all times:
any older releases with other tags are removed, the rolling 'latest' release
and tag are updated to HEAD, and dist/QualiLabDesktop.exe (+ SHA-256 file)
is uploaded cleanly.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
EXE_PATH = ROOT / "dist" / "QualiLabDesktop.exe"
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
            "## QualiLab — Portable Windows Desktop App (`latest`)",
            "",
            "Standalone offline-first statistical quality & Six Sigma analytics suite for Windows.",
            "",
            "### Download & Run",
            "- Download **`QualiLabDesktop.exe`** below (`~{:.1f} MB`, no installer or Python required).".format(size_mb),
            "- Verify integrity using **`QualiLabDesktop.exe.sha256`**:",
            f"  - `SHA256`: `{exe_sha256}`",
            "",
            "### Verification & Build Metadata",
            f"- **Commit:** `{commit_sha}`",
            f"- **Validation:** {val_line}",
            "",
            "### Corporate / Managed Windows PCs",
            "- If Microsoft Defender SmartScreen displays *\"Unknown publisher\"* without a *Run anyway* button, corporate IT policy requires either:",
            "  1. Allowlisting the binary SHA-256 above (`QualiLabDesktop.exe.sha256`) in Defender/AppLocker, **or**",
            "  2. Authenticode-signing the EXE via `scripts/sign_release.ps1` using your organization's internal code-signing PKI or commercial EV/OV certificate, **or**",
            "  3. Running from source in an IT-approved Python environment via `scripts/launch_from_source.ps1`.",
            "",
            "> This is a single rolling release; every new update refreshes this release cleanly so only one release is kept.",
        ]
    )


def main() -> int:
    if not EXE_PATH.is_file():
        print(f"ERROR: Binary not found at {EXE_PATH}. Build with QualiLabDesktop.spec first.", file=sys.stderr)
        return 1

    repo = _repo_slug()
    token = _github_token()
    commit_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    short_sha = commit_sha[:7]
    exe_bytes = EXE_PATH.stat().st_size
    exe_sha256 = _sha256_file(EXE_PATH)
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

    with httpx.Client(headers=headers, timeout=300.0) as client:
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

        payload = {
            "tag_name": RELEASE_TAG,
            "target_commitish": commit_sha,
            "name": f"QualiLab Desktop (Latest • {short_sha})",
            "body": notes,
            "draft": False,
            "prerelease": False,
        }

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
        else:
            print(f"Creating release '{RELEASE_TAG}'...")
            r_new = client.post(f"{api_base}/releases", json=payload)
            r_new.raise_for_status()
            release_obj = r_new.json()

        upload_url = release_obj["upload_url"].split("{")[0]

        # Upload QualiLabDesktop.exe
        print(f"Uploading {EXE_PATH.name} ({exe_bytes:,} bytes)...")
        with EXE_PATH.open("rb") as f_exe:
            r_exe = client.post(
                upload_url,
                params={"name": "QualiLabDesktop.exe"},
                headers={**headers, "Content-Type": "application/octet-stream"},
                content=f_exe.read(),
            )
            r_exe.raise_for_status()
            asset_exe = r_exe.json()
            if asset_exe.get("size") != exe_bytes:
                raise RuntimeError(f"Uploaded size mismatch: {asset_exe.get('size')} vs {exe_bytes}")

        # Upload QualiLabDesktop.exe.sha256
        sha_text = f"{exe_sha256}  QualiLabDesktop.exe\n".encode("utf-8")
        r_sha = client.post(
            upload_url,
            params={"name": "QualiLabDesktop.exe.sha256"},
            headers={**headers, "Content-Type": "text/plain; charset=utf-8"},
            content=sha_text,
        )
        r_sha.raise_for_status()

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
