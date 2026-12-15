"""In-memory rate limit for the sign-in endpoints (login, forgot-password, request-admin-reset).

Key = endpoint + client IP + the email/username typed (lower-cased), so one person hammering one
account is stopped without locking out a whole college behind the same IP.

Sliding window: at most LIMIT attempts in WINDOW_SECONDS, then 429 with Retry-After.
Per process and lost on restart, which is fine for a single small instance; several workers or
instances would each keep their own count (use Redis or similar then).
"""
import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request, status

LIMIT = 10
WINDOW_SECONDS = 60.0
TOO_MANY = "Too many attempts. Please wait a minute and try again."

_hits: dict[tuple[str, str, str], deque[float]] = {}
_lock = threading.Lock()


def client_ip(request: Request) -> str:
    # request.client is the direct peer. Behind a proxy, run uvicorn with --proxy-headers
    # (and --forwarded-allow-ips) so this is the real client address.
    return request.client.host if request.client else "unknown"


def check(request: Request, scope: str, identifier: str, *, now: float | None = None) -> None:
    """Count one attempt; raise 429 if this key has used up its attempts in the window."""
    now = time.monotonic() if now is None else now
    key = (scope, client_ip(request), (identifier or "").strip().lower())
    with _lock:
        q = _hits.setdefault(key, deque())
        while q and now - q[0] >= WINDOW_SECONDS:
            q.popleft()
        if len(q) >= LIMIT:
            retry = max(1, math.ceil(WINDOW_SECONDS - (now - q[0])))
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, TOO_MANY, headers={"Retry-After": str(retry)})
        q.append(now)
        if len(_hits) > 10_000:  # keep memory bounded: forget keys whose window has passed
            for k in [k for k, v in _hits.items() if not v or now - v[-1] >= WINDOW_SECONDS]:
                del _hits[k]


def reset() -> None:
    """Forget every count (tests)."""
    with _lock:
        _hits.clear()
