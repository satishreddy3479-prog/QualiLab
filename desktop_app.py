"""Standalone desktop launcher using Windows Edge WebView2 (pywebview) + FastAPI.

Opens the desktop UI immediately (<1.5s) via an ultra-lightweight ASGI shell
while loading heavy scientific libraries (backend.api, scipy, statsmodels, pandas)
in a background thread.
"""

from __future__ import annotations

import asyncio
import base64
import ctypes
import io
import json
import mimetypes
import os
import secrets
import socket
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any

import uvicorn
import webview


def _resource_root() -> Path:
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        return Path(meipass)
    here = Path(__file__).resolve().parent
    if (here / "frontend" / "dist").exists() or (here / "assets").exists():
        return here
    return Path(os.path.abspath("."))


class DesktopApi:
    """Bridge exposed to window.pywebview.api for Save As & unsaved-work close prompt."""

    def __init__(self) -> None:
        self._window: webview.Window | None = None
        self._dirty: bool = False
        self._force_close: bool = False

    def set_window(self, window: webview.Window) -> None:
        self._window = window

    def set_dirty(self, dirty: bool) -> None:
        self._dirty = bool(dirty)

    def force_close(self) -> None:
        self._force_close = True
        if self._window is not None:
            win = self._window
            threading.Timer(0.02, win.destroy).start()

    def on_closing(self) -> bool | None:
        if self._force_close or not self._dirty or self._window is None:
            return True

        win = self._window
        threading.Timer(
            0.05,
            lambda: win.evaluate_js(
                "window.__qualilabOnCloseRequest && window.__qualilabOnCloseRequest()"
            ),
        ).start()
        return False

    def save_file(
        self,
        filename: str,
        base64_content: str,
        file_filter: str = "All files (*.*)",
    ) -> dict[str, Any]:
        if self._window is None:
            return {"saved": False, "cancelled": True, "path": None}

        result = self._window.create_file_dialog(
            webview.FileDialog.SAVE,
            save_filename=filename,
            file_types=(file_filter, "All files (*.*)"),
        )
        if not result:
            return {"saved": False, "cancelled": True, "path": None}

        raw_path = result[0] if isinstance(result, (list, tuple)) else result
        target_path = Path(str(raw_path))
        target_path.write_bytes(base64.b64decode(base64_content))
        return {"saved": True, "cancelled": False, "path": str(target_path)}

    def copy_image(self, base64_png: str) -> dict[str, Any]:
        """Copy a base64-encoded PNG image onto the Windows clipboard as CF_DIB."""
        if sys.platform != "win32":
            return {"copied": False}

        from PIL import Image

        raw_png = base64.b64decode(base64_png)
        img = Image.open(io.BytesIO(raw_png)).convert("RGB")
        bmp_buf = io.BytesIO()
        img.save(bmp_buf, format="BMP")
        dib_data = bmp_buf.getvalue()[14:]

        cf_dib = 8
        gmem_moveable = 0x0002
        gmem_zeroinit = 0x0040
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        kernel32.GlobalAlloc.restype = ctypes.c_void_p
        kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
        kernel32.GlobalLock.restype = ctypes.c_void_p
        kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
        user32.SetClipboardData.argtypes = [ctypes.c_uint, ctypes.c_void_p]

        h_mem = kernel32.GlobalAlloc(gmem_moveable | gmem_zeroinit, len(dib_data))
        if not h_mem:
            return {"copied": False}
        ptr = kernel32.GlobalLock(h_mem)
        ctypes.memmove(ptr, dib_data, len(dib_data))
        kernel32.GlobalUnlock(h_mem)

        if not user32.OpenClipboard(0):
            return {"copied": False}
        try:
            user32.EmptyClipboard()
            user32.SetClipboardData(cf_dib, h_mem)
        finally:
            user32.CloseClipboard()
        return {"copied": True}


class _InstantStartupASGI:
    """Zero-overhead ASGI wrapper: serves static UI & /api/health immediately while backend imports."""

    def __init__(self, dist_dir: Path, ready_event: threading.Event, api_token: str = "") -> None:
        self._dist_dir = dist_dir.resolve()
        self._api_token = api_token
        self._ready_event = ready_event
        self._backend_app: Any = None
        self._backend_error: str | None = None

    def set_backend(self, backend_app: Any) -> None:
        self._backend_app = backend_app
        self._ready_event.set()

    def set_error(self, msg: str) -> None:
        self._backend_error = msg
        self._ready_event.set()

    async def _send_json(self, send: Any, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": status,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode("ascii")),
                    (b"cache-control", b"no-store"),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})

    async def _serve_static(self, send: Any, path: str) -> None:
        rel = path.lstrip("/") or "index.html"
        target = (self._dist_dir / rel).resolve()
        if not str(target).startswith(str(self._dist_dir)) or not target.is_file():
            target = self._dist_dir / "index.html"
        if not target.is_file():
            await self._send_json(send, 404, {"detail": "Frontend build not found."})
            return

        mime, _ = mimetypes.guess_type(str(target))
        content_type = (mime or "application/octet-stream").encode("ascii")
        data = target.read_bytes()
        if target.name == "index.html" and self._api_token:
            # Hand the per-launch API token to the UI (same origin only; other sites cannot read it)
            meta = f'<meta name="qualilab-token" content="{self._api_token}">'.encode("ascii")
            data = data.replace(b"<head>", b"<head>" + meta, 1)
        await send(
            {
                "type": "http.response.start",
                "status": 200,
                "headers": [
                    (b"content-type", content_type),
                    (b"content-length", str(len(data)).encode("ascii")),
                    (b"cache-control", b"no-store"),
                ],
            }
        )
        await send({"type": "http.response.body", "body": data})

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http":
            if self._backend_app is not None:
                await self._backend_app(scope, receive, send)
            return

        path = scope.get("path", "/")
        if path == "/api/health":
            if self._backend_error:
                await self._send_json(send, 503, {"status": "error", "detail": self._backend_error})
            elif self._ready_event.is_set() and self._backend_app is not None:
                await self._send_json(send, 200, {"status": "ok"})
            else:
                await self._send_json(send, 200, {"status": "initializing"})
            return

        if path.startswith("/api/"):
            if not self._ready_event.is_set():
                await asyncio.to_thread(self._ready_event.wait, 30.0)
            if self._backend_app is not None:
                await self._backend_app(scope, receive, send)
                return
            await self._send_json(
                send,
                503,
                {"detail": self._backend_error or "Statistical engine still initializing."},
            )
            return

        await self._serve_static(send, path)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_server(url: str, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=0.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.03)
    raise RuntimeError(f"Bootstrap server failed to start at {url} within {timeout}s.")


def _resolve_icon_path() -> str | None:
    root = _resource_root()
    for candidate in (
        root / "assets" / "qualilab.ico",
        root / "assets" / "qualilab.png",
    ):
        if candidate.exists():
            return str(candidate)
    return None


def _apply_win32_window_icon(ico_path: str | None) -> None:
    """Explicitly apply small (16x16) and big (48x48) HICON handles to the native Win32 window."""
    if sys.platform != "win32" or not ico_path:
        return
    try:
        user32 = ctypes.windll.user32
        image_icon = 1
        lr_loadfromfile = 0x0010
        wm_seticon = 0x0080
        icon_small = 0
        icon_big = 1
        hwnd = user32.GetActiveWindow() or user32.GetForegroundWindow()
        if not hwnd:
            return
        h_small = user32.LoadImageW(0, ico_path, image_icon, 16, 16, lr_loadfromfile)
        h_big = user32.LoadImageW(0, ico_path, image_icon, 48, 48, lr_loadfromfile)
        if h_small:
            user32.SendMessageW(hwnd, wm_seticon, icon_small, h_small)
        if h_big:
            user32.SendMessageW(hwnd, wm_seticon, icon_big, h_big)
    except Exception:
        pass


def main() -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
                "QualiLab.Desktop.Suite.1"
            )
        except Exception:
            pass

    root = _resource_root()
    dist_dir = root / "frontend" / "dist"
    backend_ready = threading.Event()
    # Per-launch secret: the backend rejects API calls without it (set before backend.api is imported)
    api_token = secrets.token_urlsafe(32)
    os.environ["QUALILAB_API_TOKEN"] = api_token
    asgi_shell = _InstantStartupASGI(dist_dir, backend_ready, api_token)

    def _load_heavy_backend() -> None:
        try:
            from backend.api import app as fastapi_app

            asgi_shell.set_backend(fastapi_app)
        except Exception as exc:
            asgi_shell.set_error(str(exc))

    threading.Thread(target=_load_heavy_backend, daemon=True).start()

    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"

    server = uvicorn.Server(
        uvicorn.Config(asgi_shell, host="127.0.0.1", port=port, log_level="warning")
    )
    threading.Thread(target=server.run, daemon=True).start()

    # Wait briefly for instant static/health shell (~100-200ms) while heavy imports run in background
    _wait_for_server(f"{base_url}/api/health")

    ico_path = _resolve_icon_path()
    js_api = DesktopApi()
    window = webview.create_window(
        title="QualiLab — Quality & Statistical Analytics Suite",
        url=base_url,
        js_api=js_api,
        width=1440,
        height=920,
        min_size=(1024, 680),
    )
    if window is not None:
        js_api.set_window(window)
        window.events.closing += js_api.on_closing
        window.events.shown += lambda: _apply_win32_window_icon(ico_path)

    webview.start(icon=ico_path)
    server.should_exit = True


if __name__ == "__main__":
    main()
