"""System API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()

@router.get("/")
def root():
    return {"message": "NAF Personnel Separation API running", "status": "ok"}

@router.get("/api/system-status")
def system_status(db: Session = Depends(get_db)):
    controls = get_system_controls(db)
    return {"controls": controls}




@router.get("/api/health")
def health():
    return {"status": "ok", "service": "naf-separation-api", "version": "6.0.0-production"}

@router.get("/api/health/db")
def health_db(db: Session = Depends(get_db)):
    require_postgresql_database()
    started = datetime.utcnow()
    db.execute(__import__("sqlalchemy").text("SELECT 1"))
    elapsed_ms = int((datetime.utcnow() - started).total_seconds() * 1000)
    info = database_public_info()
    return {"status": "ok", "database": info, "latencyMs": elapsed_ms}

@router.get("/api/health/readiness")
def readiness(db: Session = Depends(get_db)):
    require_postgresql_database()
    counts = {
        "users": db.query(User).count(),
        "applications": db.query(Application).count(),
        "retirementSignals": db.query(RetirementSignal).count(),
    }
    return {"status": "ready", "counts": counts}
