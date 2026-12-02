"""Shared PCG64 RNG stream manager for reproducible Calc & DOE simulations."""

from __future__ import annotations

import threading
from typing import Any

import numpy as np

from stat_engine.core.validation import ValidationError

_LOCK = threading.Lock()
_BASE_SEED: int | None = None
_STREAM_GEN: np.random.Generator | None = None
_DRAW_COUNT: int = 0


def set_rng_base(seed: int | None) -> dict[str, Any]:
    """Set or clear the global PCG64 random number generator base seed."""
    global _BASE_SEED, _STREAM_GEN, _DRAW_COUNT
    if seed is not None:
        if isinstance(seed, bool) or not isinstance(seed, int) or seed < 0:
            raise ValidationError("RNG Base seed must be a non-negative integer or null.")
    with _LOCK:
        _BASE_SEED = seed
        _STREAM_GEN = np.random.Generator(np.random.PCG64(seed)) if seed is not None else None
        _DRAW_COUNT = 0
        return {
            "base_seed": _BASE_SEED,
            "stream_active": _STREAM_GEN is not None,
            "draw_count": _DRAW_COUNT,
            "algorithm": "PCG64",
        }


def get_rng_status() -> dict[str, Any]:
    """Return current global RNG stream configuration and sequential draw count."""
    with _LOCK:
        return {
            "base_seed": _BASE_SEED,
            "stream_active": _STREAM_GEN is not None,
            "draw_count": _DRAW_COUNT,
            "algorithm": "PCG64",
        }


def get_rng(explicit_seed: int | None = None) -> np.random.Generator:
    """Return a PCG64 Generator according to QualiLab's RNG seed/stream policy.

    - If explicit_seed is provided: return an isolated deterministic Generator(PCG64(explicit_seed))
      without mutating the global stream.
    - Else if a global Set Base seed is active: advance and return the persistent PCG64 stream.
    - Else: return a fresh OS-entropy Generator(PCG64()).
    """
    global _DRAW_COUNT
    if explicit_seed is not None:
        if isinstance(explicit_seed, bool) or not isinstance(explicit_seed, int) or explicit_seed < 0:
            raise ValidationError("Seed must be a non-negative integer.")
        return np.random.Generator(np.random.PCG64(explicit_seed))
    with _LOCK:
        if _STREAM_GEN is not None:
            _DRAW_COUNT += 1
            return _STREAM_GEN
    return np.random.Generator(np.random.PCG64())
