"""Standalone desktop launcher using Windows Edge WebView2 (pywebview) + FastAPI.

Opens the desktop UI immediately (<1.5s) via an ultra-lightweight ASGI shell
while loading heavy scientific libraries (backend.api, scipy, statsmodels, pandas)
in a background thread. Supports native multi-window Six Sigma tool windows,
Win32 dark/light titlebars, always-on-top pinning, and cross-window state relay.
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


def _apply_win32_window_appearance(
    window: webview.Window | None,
    ico_path: str | None,
    is_dark: bool = False,
) -> None:
    """Apply native Win32 HICON handle and DWM dark/light titlebar theme to a window."""
    if sys.platform != "win32" or window is None:
        return
    try:
        user32 = ctypes.windll.user32
        dwmapi = ctypes.windll.dwmapi
        hwnd = None
        if getattr(window, "native", None) is not None and hasattr(window.native, "Handle"):
            hwnd = int(window.native.Handle.ToInt64())
        if not hwnd:
            hwnd = user32.GetActiveWindow() or user32.GetForegroundWindow()
        if not hwnd:
            return

        # Apply crisp 16x16 and 48x48 window/taskbar icons
        if ico_path:
            image_icon = 1
            lr_loadfromfile = 0x0010
            wm_seticon = 0x0080
            h_small = user32.LoadImageW(0, ico_path, image_icon, 16, 16, lr_loadfromfile)
            h_big = user32.LoadImageW(0, ico_path, image_icon, 48, 48, lr_loadfromfile)
            if h_small:
                user32.SendMessageW(hwnd, wm_seticon, 0, h_small)
            if h_big:
                user32.SendMessageW(hwnd, wm_seticon, 1, h_big)

        # DWMWA_USE_IMMERSIVE_DARK_MODE (20 on Windows 11/10 20H1+, fallback 19)
        dark_val = ctypes.c_int(1 if is_dark else 0)
        res = dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(dark_val), ctypes.sizeof(dark_val))
        if res != 0:
            dwmapi.DwmSetWindowAttribute(hwnd, 19, ctypes.byref(dark_val), ctypes.sizeof(dark_val))
    except Exception:
        pass


class ChildToolApi:
    """Bridge exposed to popped-out native Six Sigma tool windows."""

    def __init__(self, manager: DesktopApi, window_key: str) -> None:
        self._manager = manager
        self._window_key = window_key
        self._window: webview.Window | None = None

    def set_window(self, window: webview.Window) -> None:
        self._window = window

    def get_window_key(self) -> str:
        return self._window_key

    def get_workspace_snapshot(self) -> str:
        return self._manager.get_workspace_snapshot()

    def relay_to_main(self, payload_json: str) -> bool:
        return self._manager.relay_to_main(payload_json)

    def focus_main_window(self) -> bool:
        return self._manager.focus_main_window()

    def set_window_on_top(self, on_top: bool, window_key: str | None = None) -> bool:
        return self._manager.set_window_on_top(window_key or self._window_key, on_top)

    def close_self(self) -> None:
        self._manager.close_tool_window(self._window_key)

    def save_file(
        self,
        filename: str,
        base64_content: str,
        file_filter: str = "All files (*.*)",
    ) -> dict[str, Any]:
        return self._manager.save_file(filename, base64_content, file_filter, target_window=self._window)

    def copy_image(self, base64_png: str) -> dict[str, Any]:
        return self._manager.copy_image(base64_png)


class DesktopApi:
    """Native Windows desktop bridge exposed to window.pywebview.api."""

    def __init__(self, base_url: str = "", icon_path: str | None = None) -> None:
        self._base_url = base_url.rstrip("/")
        self._icon_path = icon_path
        self._window: webview.Window | None = None
        self._child_windows: dict[str, webview.Window] = {}
        self._child_lock = threading.Lock()
        self._dirty: bool = False
        self._force_close: bool = False
        self._is_dark: bool = False
        self._workspace_snapshot_json: str = ""

    def set_window(self, window: webview.Window) -> None:
        self._window = window

    def set_base_url(self, base_url: str) -> None:
        self._base_url = base_url.rstrip("/")

    def set_dirty(self, dirty: bool) -> None:
        self._dirty = bool(dirty)

    def set_theme_dark(self, is_dark: bool) -> None:
        self._is_dark = bool(is_dark)
        _apply_win32_window_appearance(self._window, self._icon_path, self._is_dark)
        with self._child_lock:
            children = list(self._child_windows.values())
        for child in children:
            _apply_win32_window_appearance(child, self._icon_path, self._is_dark)

    def update_workspace_snapshot(self, snapshot_json: str) -> None:
        self._workspace_snapshot_json = str(snapshot_json or "")

    def get_workspace_snapshot(self) -> str:
        return self._workspace_snapshot_json

    def _safe_eval_js(self, win: webview.Window | None, script: str) -> None:
        if win is None:
            return
        try:
            win.evaluate_js(script)
        except Exception:
            pass

    def relay_to_main(self, payload_json: str) -> bool:
        if self._window is None:
            return False
        encoded = json.dumps(str(payload_json))
        script = f"window.__sixsigmaOnBridgeMessage && window.__sixsigmaOnBridgeMessage({encoded});"
        threading.Thread(target=self._safe_eval_js, args=(self._window, script), daemon=True).start()
        return True

    def relay_to_children(self, payload_json: str) -> int:
        with self._child_lock:
            children = list(self._child_windows.values())
        encoded = json.dumps(str(payload_json))
        script = f"window.__sixsigmaOnBridgeMessage && window.__sixsigmaOnBridgeMessage({encoded});"
        for child in children:
            threading.Thread(target=self._safe_eval_js, args=(child, script), daemon=True).start()
        return len(children)

    def open_tool_window(
        self,
        window_key: str,
        query_params: str,
        title: str,
        width: int = 780,
        height: int = 620,
        always_on_top: bool = False,
    ) -> dict[str, Any]:
        """Open or focus a detached native Six Sigma desktop window (same local loopback origin)."""
        if not self._base_url:
            return {"opened": False, "reason": "No local server URL configured."}

        clean_query = str(query_params or "").lstrip("?")
        target_url = f"{self._base_url}/?{clean_query}" if clean_query else f"{self._base_url}/"
        safe_title = f"{str(title or 'Tool').strip()} — Six Sigma"
        w = max(560, min(1400, int(width)))
        h = max(420, min(960, int(height)))

        with self._child_lock:
            existing = self._child_windows.get(window_key)

        if existing is not None:
            try:
                existing.set_title(safe_title)
                existing.restore()
                existing.show()
                return {"opened": True, "reused": True, "window_key": window_key}
            except Exception:
                with self._child_lock:
                    self._child_windows.pop(window_key, None)

        # Cascade window position cleanly relative to the main Six Sigma frame
        pos_x: int | None = None
        pos_y: int | None = None
        if self._window is not None:
            try:
                with self._child_lock:
                    idx = len(self._child_windows)
                base_x = int(getattr(self._window, "x", 120) or 120)
                base_y = int(getattr(self._window, "y", 90) or 90)
                pos_x = max(24, base_x + 56 + (idx % 6) * 28)
                pos_y = max(24, base_y + 44 + (idx % 6) * 24)
            except Exception:
                pos_x = None
                pos_y = None

        child_api = ChildToolApi(self, window_key)
        bg = "#0B1120" if self._is_dark else "#F8FAFC"
        child = webview.create_window(
            title=safe_title,
            url=target_url,
            js_api=child_api,
            width=w,
            height=h,
            x=pos_x,
            y=pos_y,
            resizable=True,
            min_size=(540, 420),
            focus=True,
            on_top=bool(always_on_top),
            background_color=bg,
        )
        if child is None:
            return {"opened": False, "reason": "Failed to create child window."}

        child_api.set_window(child)
        with self._child_lock:
            self._child_windows[window_key] = child

        def _on_shown() -> None:
            _apply_win32_window_appearance(child, self._icon_path, self._is_dark)

        def _on_closed() -> None:
            with self._child_lock:
                self._child_windows.pop(window_key, None)

        child.events.shown += _on_shown
        child.events.closed += _on_closed
        return {"opened": True, "reused": False, "window_key": window_key}

    def close_tool_window(self, window_key: str) -> bool:
        with self._child_lock:
            child = self._child_windows.pop(window_key, None)
        if child is None:
            return False
        try:
            threading.Timer(0.02, child.destroy).start()
            return True
        except Exception:
            return False

    def set_window_on_top(self, window_key: str, on_top: bool) -> bool:
        with self._child_lock:
            target = self._child_windows.get(window_key)
        if target is None:
            return False
        try:
            target.on_top = bool(on_top)
            return True
        except Exception:
            return False

    def focus_main_window(self) -> bool:
        if self._window is None:
            return False
        try:
            self._window.restore()
            self._window.show()
            return True
        except Exception:
            return False

    def cascade_windows(self) -> int:
        """Neatly cascade all open tool windows beside/over the main Six Sigma frame."""
        base_x = 120
        base_y = 90
        if self._window is not None:
            try:
                base_x = int(getattr(self._window, "x", 120) or 120)
                base_y = int(getattr(self._window, "y", 90) or 90)
            except Exception:
                pass
        with self._child_lock:
            children = list(self._child_windows.values())
        for idx, win in enumerate(children):
            try:
                win.restore()
                win.move(max(20, base_x + 56 + idx * 32), max(20, base_y + 44 + idx * 28))
            except Exception:
                pass
        return len(children)

    def list_open_windows(self) -> list[str]:
        with self._child_lock:
            return list(self._child_windows.keys())

    def destroy_all_children(self) -> None:
        with self._child_lock:
            children = list(self._child_windows.values())
            self._child_windows.clear()
        for child in children:
            try:
                child.destroy()
            except Exception:
                pass

    def force_close(self) -> None:
        self._force_close = True
        self.destroy_all_children()
        if self._window is not None:
            win = self._window
            threading.Timer(0.02, win.destroy).start()

    def on_closing(self) -> bool | None:
        if self._force_close or not self._dirty or self._window is None:
            self.destroy_all_children()
            return True

        win = self._window
        threading.Timer(
            0.05,
            lambda: win.evaluate_js(
                "window.__sixsigmaOnCloseRequest && window.__sixsigmaOnCloseRequest()"
            ),
        ).start()
        return False

    def save_file(
        self,
        filename: str,
        base64_content: str,
        file_filter: str = "All files (*.*)",
        target_window: webview.Window | None = None,
    ) -> dict[str, Any]:
        win = target_window or self._window
        if win is None:
            return {"saved": False, "cancelled": True, "path": None}

        result = win.create_file_dialog(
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
            meta = f'<meta name="sixsigma-token" content="{self._api_token}">'.encode("ascii")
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
        root / "assets" / "sixsigma.ico",
        root / "assets" / "sixsigma.png",
    ):
        if candidate.exists():
            return str(candidate)
    return None


def _apply_win32_window_icon(ico_path: str | None) -> None:
    """Backward-compatible wrapper applying HICON to the active window."""
    if sys.platform != "win32" or not ico_path:
        return
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.GetActiveWindow() or user32.GetForegroundWindow()
        if not hwnd:
            return
        h_small = user32.LoadImageW(0, ico_path, 1, 16, 16, 0x0010)
        h_big = user32.LoadImageW(0, ico_path, 1, 48, 48, 0x0010)
        if h_small:
            user32.SendMessageW(hwnd, 0x0080, 0, h_small)
        if h_big:
            user32.SendMessageW(hwnd, 0x0080, 1, h_big)
    except Exception:
        pass


def main() -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
                "SixSigma.Desktop.Suite.1"
            )
        except Exception:
            pass

    root = _resource_root()
    dist_dir = root / "frontend" / "dist"
    backend_ready = threading.Event()
    # Per-launch secret: the backend rejects API calls without it (set before backend.api is imported)
    api_token = secrets.token_urlsafe(32)
    os.environ["SIXSIGMA_API_TOKEN"] = api_token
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
    js_api = DesktopApi(base_url=base_url, icon_path=ico_path)
    window = webview.create_window(
        title="Six Sigma — Quality & Statistical Analytics Suite",
        url=base_url,
        js_api=js_api,
        width=1440,
        height=920,
        min_size=(1024, 680),
    )
    if window is not None:
        js_api.set_window(window)
        window.events.closing += js_api.on_closing
        window.events.closed += js_api.destroy_all_children
        window.events.shown += lambda: _apply_win32_window_appearance(
            window, ico_path, js_api._is_dark
        )

    webview.start(icon=ico_path)
    js_api.destroy_all_children()
    server.should_exit = True


if __name__ == "__main__":
    main()
