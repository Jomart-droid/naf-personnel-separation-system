"""FastAPI entrypoint for the NAF Personnel Separation API.

Phase 2 refactor: application setup lives here, shared models/services live in app.core,
and endpoint groups are registered through APIRouter modules.
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
import os
import time
import uuid

from app.lifecycle import startup
from app.core import APP_ENV, production_security_warnings
from app.routes import admin
from app.routes import applicants
from app.routes import auth
from app.routes import backup
from app.routes import form9b
from app.routes import pag
from app.routes import pig
from app.routes import reports
from app.routes import system

app = FastAPI(title="NAF Personnel Separation API", version="6.0.1-phase1-hardening")

# CORS: robust local/LAN configuration.
# No static PC IP is required. The API accepts localhost plus private LAN browser origins.
_default_lan_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_env_origins = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
_origins = list(dict.fromkeys(_default_lan_origins + _env_origins))
# Allows localhost, 127.0.0.1, and normal private LAN ranges: 10.x.x.x, 172.16-31.x.x, 192.168.x.x
_default_cors_regex = r"^https?://(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(:\d+)?$"
_cors_regex = os.getenv("CORS_ORIGIN_REGEX", "").strip() or _default_cors_regex

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_origin_regex=_cors_regex,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "X-Process-Time-ms"],
    max_age=86400,
)
app.add_middleware(GZipMiddleware, minimum_size=1024)

@app.middleware("http")
async def lan_preflight_safety_net(request: Request, call_next):
    """Last-resort LAN preflight handler for local testing.

    If Starlette CORS is accidentally restricted by environment config, this still
    allows browser OPTIONS preflight requests from the configured LAN/frontend
    origins so login does not fail with "Failed to fetch".
    """
    origin = request.headers.get("origin", "")
    import re
    allowed_origin = re.match(_cors_regex, origin or "") is not None
    if request.method == "OPTIONS" and allowed_origin:
        from fastapi.responses import Response
        return Response(
            status_code=204,
            headers={
                "Access-Control-Allow-Origin": origin,
                "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
                "Access-Control-Allow-Headers": request.headers.get(
                    "access-control-request-headers", "authorization,content-type"
                ),
                "Access-Control-Max-Age": "86400",
                "Vary": "Origin",
            },
        )
    response = await call_next(request)
    if allowed_origin:
        response.headers.setdefault("Access-Control-Allow-Origin", origin)
        response.headers.setdefault("Vary", "Origin")
    return response

@app.middleware("http")
async def production_request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:16]
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-ms"] = str(elapsed_ms)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    # Conservative CSP for API-rendered HTML previews; localhost/dev remains usable.
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self' data: blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none';"
    )
    response.headers["X-App-Env"] = APP_ENV
    warnings = production_security_warnings()
    if warnings:
        response.headers["X-Security-Warnings"] = str(len(warnings))
    return response

app.add_event_handler("startup", startup)

app.include_router(admin.router)
app.include_router(applicants.router)
app.include_router(auth.router)
app.include_router(backup.router)
app.include_router(form9b.router)
app.include_router(pag.router)
app.include_router(pig.router)
app.include_router(reports.router)
app.include_router(system.router)
