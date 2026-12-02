"""Session-isolated, thread-safe PCG64 RNG stream manager for Calc & DOE."""

from __future__ import annotations

import contextvars
import os
import re
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from stat_engine.core.validation import ValidationError

_MAX_SESSIONS = 4096
_DEFAULT_SESSION_TTL_SECONDS = 86400.0  # 24h optional idle cleanup; <= 0 disables TTL
_SESSION_RE = re.compile(r"[^A-Za-z0-9_.-]+")
_ACTIVE_SESSION: contextvars.ContextVar[str] = contextvars.ContextVar(
    "_ACTIVE_RNG_SESSION",
    default="default",
)

_PERSISTENCE_NOTE = (
    "Set Base streams are isolated per client session inside this worker process only; "
    "session IDs are unauthenticated RNG-stream isolation keys (never authentication tokens). "
    "They are not shared across multiple workers or instances and expire after idle TTL or "
    "reset on server restart/container sleep. Provide an explicit Per-Run Seed for "
    "cross-worker and restart-proof reproducibility."
)


@dataclass
class _SessionRngState:
    lock: threading.Lock = field(default_factory=threading.Lock)
    base_seed: int | None = None
    root_seq: np.random.SeedSequence | None = None
    draw_count: int = 0
    last_accessed: float = field(default_factory=time.monotonic)


_SESSIONS_LOCK = threading.Lock()
_SESSIONS: OrderedDict[str, _SessionRngState] = OrderedDict()


def get_session_ttl_seconds() -> float | None:
    """Return configured idle session TTL in seconds, or None if disabled."""
    raw = os.environ.get("SIXSIGMA_RNG_SESSION_TTL_SECONDS")
    if raw is None or not raw.strip():
        return _DEFAULT_SESSION_TTL_SECONDS
    try:
        val = float(raw.strip())
    except ValueError:
        return _DEFAULT_SESSION_TTL_SECONDS
    return val if math_isfinite(val) and val > 0.0 else None


def math_isfinite(val: float) -> bool:
    return val == val and abs(val) != float("inf")


def _prune_expired_locked(now: float, ttl_seconds: float | None) -> int:
    """Evict idle sessions older than ttl_seconds from LRU front under _SESSIONS_LOCK."""
    if ttl_seconds is None or ttl_seconds <= 0.0:
        return 0
    evicted = 0
    while _SESSIONS:
        _oldest_sid, oldest_state = next(iter(_SESSIONS.items()))
        if (now - oldest_state.last_accessed) > ttl_seconds:
            _SESSIONS.popitem(last=False)
            evicted += 1
        else:
            break
    return evicted


def prune_expired_rng_sessions(
    ttl_seconds: float | None = None,
    now: float | None = None,
) -> int:
    """Evict expired idle RNG session entries cleanly while preserving active LRU order."""
    eff_ttl = get_session_ttl_seconds() if ttl_seconds is None else (ttl_seconds if ttl_seconds > 0.0 else None)
    eff_now = time.monotonic() if now is None else float(now)
    with _SESSIONS_LOCK:
        return _prune_expired_locked(eff_now, eff_ttl)


def sanitize_session_id(raw: str | None) -> str:
    """Normalize an external unauthenticated RNG session key safely, defaulting to 'default'."""
    if not raw:
        return "default"
    cleaned = _SESSION_RE.sub("", str(raw).strip())[:64]
    return cleaned or "default"


def get_active_rng_session() -> str:
    """Return the current ContextVar RNG session identifier."""
    return sanitize_session_id(_ACTIVE_SESSION.get())


def activate_rng_session(session_id: str | None) -> contextvars.Token[str]:
    """Bind a request's session identifier for downstream Calc & DOE RNG calls."""
    return _ACTIVE_SESSION.set(sanitize_session_id(session_id))


def reset_rng_session(token: contextvars.Token[str]) -> None:
    """Restore the prior ContextVar RNG session identifier."""
    _ACTIVE_SESSION.reset(token)


def _get_or_create_session(session_id: str | None = None) -> tuple[str, _SessionRngState]:
    sid = sanitize_session_id(session_id) if session_id is not None else get_active_rng_session()
    now = time.monotonic()
    ttl = get_session_ttl_seconds()
    with _SESSIONS_LOCK:
        _prune_expired_locked(now, ttl)
        state = _SESSIONS.get(sid)
        if state is None:
            if len(_SESSIONS) >= _MAX_SESSIONS:
                _SESSIONS.popitem(last=False)
            state = _SessionRngState(last_accessed=now)
            _SESSIONS[sid] = state
        else:
            state.last_accessed = now
            _SESSIONS.move_to_end(sid)
        return sid, state


def _status_payload(sid: str, state: _SessionRngState) -> dict[str, Any]:
    return {
        "base_seed": state.base_seed,
        "stream_active": state.root_seq is not None,
        "draw_count": state.draw_count,
        "algorithm": "PCG64",
        "session_id": sid,
        "process_pid": os.getpid(),
        "scope": "session-in-memory",
        "worker_shared": False,
        "session_ttl_seconds": get_session_ttl_seconds(),
        "max_sessions": _MAX_SESSIONS,
        "persistence_note": _PERSISTENCE_NOTE,
    }


def reset_all_rng_sessions() -> None:
    """Clear all in-memory session streams (simulates worker restart/sleep in tests)."""
    with _SESSIONS_LOCK:
        _SESSIONS.clear()


def set_rng_base(seed: int | None, session_id: str | None = None) -> dict[str, Any]:
    """Set or clear the session-scoped PCG64 random number generator base seed."""
    if seed is not None:
        if isinstance(seed, bool) or not isinstance(seed, int) or seed < 0:
            raise ValidationError("RNG Base seed must be a non-negative integer or null.")
    sid, state = _get_or_create_session(session_id)
    with state.lock:
        state.base_seed = seed
        state.root_seq = np.random.SeedSequence(seed) if seed is not None else None
        state.draw_count = 0
        return _status_payload(sid, state)


def get_rng_status(session_id: str | None = None) -> dict[str, Any]:
    """Return current session RNG stream configuration and sequential draw count."""
    sid, state = _get_or_create_session(session_id)
    with state.lock:
        return _status_payload(sid, state)


def get_rng(explicit_seed: int | None = None, session_id: str | None = None) -> np.random.Generator:
    """Return an exclusively owned PCG64 Generator according to SixSigma's RNG policy.

    - If explicit_seed is provided: return an isolated deterministic Generator(PCG64(explicit_seed))
      without mutating any session stream (safe across threads, workers, and restarts).
    - Else if the caller's session has an active Set Base seed: atomically spawn a dedicated child
      PCG64 stream under the session lock so concurrent requests never share a mutable Generator.
    - Else: return a fresh OS-entropy Generator(PCG64()).
    """
    if explicit_seed is not None:
        if isinstance(explicit_seed, bool) or not isinstance(explicit_seed, int) or explicit_seed < 0:
            raise ValidationError("Seed must be a non-negative integer.")
        return np.random.Generator(np.random.PCG64(explicit_seed))
    _sid, state = _get_or_create_session(session_id)
    with state.lock:
        if state.root_seq is not None:
            child_seq = state.root_seq.spawn(1)[0]
            state.draw_count += 1
            return np.random.Generator(np.random.PCG64(child_seq))
    return np.random.Generator(np.random.PCG64())
