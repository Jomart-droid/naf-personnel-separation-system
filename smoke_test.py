"""Basic import/route smoke test for the NAF Separation app."""
from pathlib import Path
import sys
from fastapi.routing import APIRoute
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
from main import app
routes = sorted(r.path for r in app.routes if isinstance(r, APIRoute))
print(f"OK: FastAPI app imported successfully with {len(routes)} API routes.")
required = [
    "/api/admin/login",
    "/api/admin/applications",
    "/api/admin/applicant-accounts",
    "/api/admin/applicant-accounts/{user_id}/reset-password",
    "/api/system-status",
]
missing = [r for r in required if r not in routes]
if missing:
    raise SystemExit(f"Missing required routes: {missing}")
print("OK: Required admin/system routes are registered.")
