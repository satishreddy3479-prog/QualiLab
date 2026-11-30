"""Unit tests for DesktopApi unsaved-work close prompt and native file saving."""

from __future__ import annotations

import base64
from pathlib import Path

from desktop_app import DesktopApi


class _DummyWindow:
    def __init__(self, save_target: str | None = None) -> None:
        self.save_target = save_target
        self.destroyed = False
        self.js_calls: list[str] = []

    def create_file_dialog(self, *_args, **_kwargs):
        return (self.save_target,) if self.save_target else None

    def evaluate_js(self, script: str):
        self.js_calls.append(script)

    def destroy(self) -> None:
        self.destroyed = True


def test_desktop_api_closing_clean_vs_dirty(tmp_path: Path):
    api = DesktopApi()
    win = _DummyWindow(save_target=str(tmp_path / "out.txt"))
    api.set_window(win)  # type: ignore[arg-type]

    # Clean project closes immediately (returns True, does not cancel)
    api.set_dirty(False)
    assert api.on_closing() is True

    # Dirty project cancels close (returns False so pywebview keeps window open)
    api.set_dirty(True)
    assert api.on_closing() is False

    # Force close permits closing
    api.force_close()
    assert api.on_closing() is True

    # Save file writes exact bytes
    b64 = base64.b64encode(b"hello-qualilab").decode("ascii")
    res = api.save_file("out.txt", b64)
    assert res["saved"] is True
    assert (tmp_path / "out.txt").read_bytes() == b"hello-qualilab"
