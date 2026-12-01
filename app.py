"""Hosted web entrypoint for Hugging Face Spaces (Gradio Blank SDK) & Python web hosts."""

from __future__ import annotations

import os
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

# Hosted web deployments do not use the local PyWebView desktop launch token.
os.environ.setdefault("SIXSIGMA_API_TOKEN", "")

from backend.api import app  # noqa: E402

if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT") or os.environ.get("GRADIO_SERVER_PORT") or "7860")
    uvicorn.run(app, host="0.0.0.0", port=port)
