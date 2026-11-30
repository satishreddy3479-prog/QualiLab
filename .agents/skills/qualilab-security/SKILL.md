---
name: qualilab-security
description: >-
  Security model of QualiLab Desktop (local FastAPI server, per-launch token, pywebview bridge,
  calculator, file import/export) and the rules for changing it. Activate when touching
  desktop_app.py, backend/api.py middleware or endpoints, file import/export, the calculator, the
  JS bridge, or any place user text reaches HTML, headers or the file system.
---

# Security model

## How it is protected
1. `desktop_app.py` starts uvicorn on **127.0.0.1** on a free random port.
2. Each launch generates a secret, `secrets.token_urlsafe(32)`, and puts it in `QUALILAB_API_TOKEN` **before** `backend.api` is imported.
3. The startup shell (`_InstantStartupASGI`) injects `<meta name="qualilab-token">` into `index.html` when it serves it (no-store).
4. `frontend/src/main.tsx` wraps `window.fetch` so that same-origin `/api/` calls send `X-QualiLab-Token`.
5. `_local_access_guard` in `backend/api.py` rejects `/api/*` requests (403) unless the token matches (`hmac.compare_digest`) and `Host` is `127.0.0.1` or `localhost`. Only `/api/health` is exempt.
6. **No CORS headers are sent.** Other web pages in the user's browser cannot read responses or the token.
7. Development (`uvicorn backend.api:app` plus the Vite proxy) runs without a token and is not affected.

Covered by `tests/test_audit_fixes.py::test_api_rejects_requests_without_launch_token`. Keep it passing.

## Rules
- **The server and API surface.**
  - Never add `CORSMiddleware` or `Access-Control-Allow-Origin`.
  - Never bind to `0.0.0.0`.
  - Never exempt new routes from the guard.
  - New routes go under `/api/`. Static files come only from `frontend/dist`, with the path traversal check already in `_serve_static`.
- **No code execution from data.**
  - No `eval`, `exec`, `compile`, `pickle`/`joblib` loading, `subprocess` or `os.system` on anything derived from user input or files.
  - The calculator (`stat_engine/data_calc/operations.py`) is an AST whitelist. To add a function, add it to `_ROW_FUNCS` / `_COL_FUNCS`. Constants are converted to float, so huge integer powers cannot hang the server.
  - Keep expression length and recursion bounded if you extend it.
- **Files.**
  - No endpoint takes a file-system path. Imports send file *bytes* (`UploadFile`).
  - Saving goes through `DesktopApi.save_file`, which writes only to the path the user picked in the native dialog.
  - Do not add JS-bridge methods that read or write arbitrary paths, run programs, or open URLs given by content.
- **Spreadsheets.** `backend/importer.py` reads Excel with `pandas.read_excel`, which takes the cached cell values. Keep it that way: never evaluate formulas or run macros, and never open files with Excel automation. Treat file names and sheet names as untrusted text.
- **Headers.** Sanitise user text before putting it in headers, e.g. `Content-Disposition` file names (see `api_export_worksheet`).
- **HTML.**
  - Escape worksheet and user text in generated HTML (`escapeHtml` in `utils/exportReport.ts`).
  - Do not use `dangerouslySetInnerHTML` with such text.
  - In python-docx and fpdf output, pass text as text, not markup.
- **Errors.** Error messages may name the column and row. They must not include stack traces or file-system paths of the machine in HTTP responses.
- **Dependencies.** Do not add network calls, telemetry or auto-update without the user's explicit request. The app must work fully offline.
- **Secrets.** Never log the API token, and never write it to disk.

## Review checklist for a change
- [ ] Do all new routes go through the guard? Test with and without the token.
- [ ] Can any user value reach `eval`-like sinks, a path, a shell, a header or raw HTML?
- [ ] Does any new dependency phone home?
- [ ] Does the full test suite pass, including the security test?
