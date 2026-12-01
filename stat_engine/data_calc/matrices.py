"""Matrix algebra operations (Transpose, Invert, Constant, Diagonal, Eigen Analysis, Arithmetic)."""

from __future__ import annotations

from typing import Any, Literal, Sequence

import numpy as np

from stat_engine.core.validation import ValidationError, is_missing


def parse_matrix_columns(columns: Sequence[Sequence[Any]], label: str = "Matrix") -> np.ndarray:
    """Convert selected equal-length numeric worksheet columns into a 2D float64 matrix (r x c)."""
    if not columns:
        raise ValidationError(f"Select at least 1 column for {label}.")

    col_lengths: list[int] = []
    for col in columns:
        end = len(col)
        while end > 0 and str(col[end - 1]).strip() == "":
            end -= 1
        col_lengths.append(end)

    n_rows = max(col_lengths, default=0)
    if n_rows == 0:
        raise ValidationError(f"{label} columns contain no numeric rows.")

    n_cols = len(columns)
    mat = np.empty((n_rows, n_cols), dtype=np.float64)
    for j, col in enumerate(columns):
        for i in range(n_rows):
            raw = col[i] if i < len(col) else ""
            if is_missing(raw):
                raise ValidationError(f"{label} cell ({i + 1}, {j + 1}) is missing; matrices require complete entries.")
            try:
                fval = float(raw)
            except (TypeError, ValueError) as exc:
                raise ValidationError(f"{label} cell ({i + 1}, {j + 1}) is non-numeric ('{raw}').") from exc
            if not np.isfinite(fval):
                raise ValidationError(f"{label} cell ({i + 1}, {j + 1}) must be finite.")
            mat[i, j] = fval
    return mat


def _to_col_lists(mat: np.ndarray) -> list[list[float]]:
    r, c = mat.shape
    return [[round(float(mat[i, j]), 10) for i in range(r)] for j in range(c)]


def matrix_transpose(columns: Sequence[Sequence[Any]]) -> dict[str, Any]:
    mat = parse_matrix_columns(columns, "Matrix")
    t_mat = mat.T
    return {
        "kind": "matrix-op",
        "op": "Transpose",
        "shape": [int(t_mat.shape[0]), int(t_mat.shape[1])],
        "matrix": t_mat.tolist(),
        "columns": _to_col_lists(t_mat),
    }


def matrix_invert(columns: Sequence[Sequence[Any]]) -> dict[str, Any]:
    mat = parse_matrix_columns(columns, "Matrix")
    if mat.shape[0] != mat.shape[1]:
        raise ValidationError(f"Matrix inverse requires a square matrix (got {mat.shape[0]}x{mat.shape[1]}).")
    det = float(np.linalg.det(mat))
    if not np.isfinite(det) or abs(det) <= 1e-12:
        raise ValidationError("Matrix is singular (determinant ~ 0) and cannot be inverted.")
    inv = np.linalg.inv(mat)
    return {
        "kind": "matrix-op",
        "op": "Inverse",
        "shape": [int(inv.shape[0]), int(inv.shape[1])],
        "determinant": det,
        "matrix": inv.tolist(),
        "columns": _to_col_lists(inv),
    }


def matrix_define_constant(rows: int, cols: int, value: float = 0.0) -> dict[str, Any]:
    if rows < 1 or cols < 1 or rows > 5000 or cols > 50:
        raise ValidationError("Matrix rows must be 1..5000 and columns 1..50.")
    if not np.isfinite(value):
        raise ValidationError("Constant value must be finite.")
    mat = np.full((rows, cols), float(value), dtype=np.float64)
    return {
        "kind": "matrix-op",
        "op": f"Constant Matrix ({rows}x{cols} = {value})",
        "shape": [rows, cols],
        "matrix": mat.tolist(),
        "columns": _to_col_lists(mat),
    }


def matrix_diagonal(columns: Sequence[Sequence[Any]]) -> dict[str, Any]:
    """Extract main diagonal if input is k x k square matrix, or build k x k diagonal matrix from a single column."""
    mat = parse_matrix_columns(columns, "Matrix")
    r, c = mat.shape
    if c == 1:
        diag_mat = np.diag(mat[:, 0])
        return {
            "kind": "matrix-op",
            "op": f"Diagonal Matrix ({r}x{r})",
            "shape": [r, r],
            "matrix": diag_mat.tolist(),
            "columns": _to_col_lists(diag_mat),
        }
    if r != c:
        raise ValidationError(f"Extracting diagonal requires a square matrix or single column (got {r}x{c}).")
    diag_vec = np.diag(mat).reshape(-1, 1)
    return {
        "kind": "matrix-op",
        "op": f"Extracted Diagonal ({r}x1)",
        "shape": [r, 1],
        "matrix": diag_vec.tolist(),
        "columns": _to_col_lists(diag_vec),
    }


def matrix_eigen(columns: Sequence[Sequence[Any]]) -> dict[str, Any]:
    """Compute Eigenvalues & Eigenvectors for a square numeric matrix."""
    mat = parse_matrix_columns(columns, "Matrix")
    if mat.shape[0] != mat.shape[1]:
        raise ValidationError(f"Eigen Analysis requires a square matrix (got {mat.shape[0]}x{mat.shape[1]}).")

    is_sym = bool(np.allclose(mat, mat.T, atol=1e-10))
    if is_sym:
        vals, vecs = np.linalg.eigh(mat)
        order = np.argsort(vals)[::-1]
        vals = vals[order]
        vecs = vecs[:, order]
    else:
        raw_vals, raw_vecs = np.linalg.eig(mat)
        if np.max(np.abs(raw_vals.imag)) > 1e-8:
            raise ValidationError("Matrix has complex eigenvalues; only real-spectrum or symmetric matrices are supported for tabular eigen output.")
        vals = raw_vals.real
        vecs = raw_vecs.real
        order = np.argsort(vals)[::-1]
        vals = vals[order]
        vecs = vecs[:, order]

    # Normalize eigenvector sign deterministically (largest magnitude component positive)
    for j in range(vecs.shape[1]):
        idx = int(np.argmax(np.abs(vecs[:, j])))
        if vecs[idx, j] < 0:
            vecs[:, j] = -vecs[:, j]

    return {
        "kind": "matrix-eigen",
        "symmetric": is_sym,
        "eigenvalues": [round(float(v), 10) for v in vals],
        "eigenvectors": vecs.tolist(),
        "columns": [[round(float(v), 10) for v in vals]] + _to_col_lists(vecs),
    }


def matrix_arithmetic(
    columns_a: Sequence[Sequence[Any]],
    op: Literal["add", "sub", "mul", "scalar_mul"],
    columns_b: Sequence[Sequence[Any]] | None = None,
    scalar: float = 1.0,
) -> dict[str, Any]:
    a = parse_matrix_columns(columns_a, "Matrix A")
    if op == "scalar_mul":
        if not np.isfinite(scalar):
            raise ValidationError("Scalar multiplier must be finite.")
        res = a * float(scalar)
        label = f"Scalar Multiply (* {scalar})"
    else:
        if not columns_b:
            raise ValidationError("Select Matrix B columns for binary matrix operation.")
        b = parse_matrix_columns(columns_b, "Matrix B")
        if op in ("add", "sub"):
            if a.shape != b.shape:
                raise ValidationError(f"Matrix dimensions must match for {op}: got {a.shape[0]}x{a.shape[1]} and {b.shape[0]}x{b.shape[1]}.")
            res = a + b if op == "add" else a - b
            label = "Matrix Addition (A + B)" if op == "add" else "Matrix Subtraction (A - B)"
        elif op == "mul":
            if a.shape[1] != b.shape[0]:
                raise ValidationError(f"Inner dimensions must match for A * B: got {a.shape[0]}x{a.shape[1]} and {b.shape[0]}x{b.shape[1]}.")
            res = a @ b
            label = "Matrix Multiplication (A * B)"
        else:
            raise ValidationError(f"Unsupported matrix operation '{op}'.")

    return {
        "kind": "matrix-op",
        "op": label,
        "shape": [int(res.shape[0]), int(res.shape[1])],
        "matrix": res.tolist(),
        "columns": _to_col_lists(res),
    }


def parse_text_grid_to_matrix(raw_text: str) -> dict[str, Any]:
    """Parse pasted space/tab/comma-delimited numeric block into matrix columns."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip() != ""]
    if not lines:
        raise ValidationError("Paste or enter at least 1 numeric row to import as matrix.")
    rows: list[list[float]] = []
    width: int | None = None
    for ri, ln in enumerate(lines, start=1):
        toks = [t for t in ln.replace(",", " ").replace("\t", " ").split(" ") if t != ""]
        if width is None:
            width = len(toks)
        elif len(toks) != width:
            raise ValidationError(f"Row {ri} has {len(toks)} columns, expected {width}.")
        row_nums: list[float] = []
        for ci, tok in enumerate(toks, start=1):
            try:
                v = float(tok)
            except ValueError as exc:
                raise ValidationError(f"Cell ({ri}, {ci}) is non-numeric ('{tok}').") from exc
            if not np.isfinite(v):
                raise ValidationError(f"Cell ({ri}, {ci}) must be finite.")
            row_nums.append(v)
        rows.append(row_nums)
    mat = np.asarray(rows, dtype=np.float64)
    return {
        "kind": "matrix-op",
        "op": f"Imported Matrix ({mat.shape[0]}x{mat.shape[1]})",
        "shape": [int(mat.shape[0]), int(mat.shape[1])],
        "matrix": mat.tolist(),
        "columns": _to_col_lists(mat),
    }
