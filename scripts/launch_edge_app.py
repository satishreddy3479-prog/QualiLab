"""Launch Six Sigma without a custom PyInstaller EXE using signed Python + Edge/Chrome App Mode.

Starts the authenticated 127.0.0.1 loopback server (with pre-built frontend/dist/)
and opens Six Sigma in Microsoft Edge App Mode (--app=...) or default browser.
Useful on managed corporate Windows PCs where custom unsigned .exe downloads are
blocked by Defender SmartScreen policy, while Python & Microsoft Edge are permitted.
"""

from __future__ import annotations

import os
import secrets
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from desktop_app import _InstantStartupASGI, _find_free_port, _wait_for_server  # noqa: E402


def _find_app_browser() -> str | None:
    """Locate Microsoft Edge or Google Chrome executable to launch standalone --app window."""
    candidates = [
        shutil.which("msedge"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        shutil.which("chrome"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for cand in candidates:
        if cand and Path(cand).is_file():
            return str(cand)
    return None


def main() -> int:
    dist_dir = ROOT / "frontend" / "dist"
    if not dist_dir.is_dir():
        print(f"ERROR: Pre-built UI directory not found at {dist_dir}", file=sys.stderr)
        return 1

    backend_ready = threading.Event()
    api_token = secrets.token_urlsafe(32)
    os.environ["SIXSIGMA_API_TOKEN"] = api_token
    asgi_shell = _InstantStartupASGI(dist_dir, backend_ready, api_token)

    def _load_backend() -> None:
        try:
            from backend.api import app as fastapi_app

            asgi_shell.set_backend(fastapi_app)
        except Exception as exc:
            asgi_shell.set_error(str(exc))

    threading.Thread(target=_load_backend, daemon=True).start()

    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    server = uvicorn.Server(
        uvicorn.Config(asgi_shell, host="127.0.0.1", port=port, log_level="warning")
    )
    threading.Thread(target=server.run, daemon=True).start()
    _wait_for_server(f"{base_url}/api/health")

    browser_exe = _find_app_browser()
    print(f"Six Sigma local loopback server running at {base_url}")
    print("Close the app window or press Ctrl+C here to shut down cleanly.")

    if browser_exe:
        proc = subprocess.Popen(
            [browser_exe, f"--app={base_url}", "--window-size=1440,920"],
            cwd=str(ROOT),
        )
        try:
            proc.wait()
        except KeyboardInterrupt:
            pass
    else:
        webbrowser.open(base_url)
        try:
            input("Press Enter to stop the Six Sigma server...\n")
        except (EOFError, KeyboardInterrupt):
            pass

    server.should_exit = True
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
