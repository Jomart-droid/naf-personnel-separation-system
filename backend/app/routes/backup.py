"""PostgreSQL backup API routes.

Phase 23B removes SQLite file backup/restore. PostgreSQL backup must be handled
with pg_dump/pg_restore or a managed database backup policy.
"""
from fastapi import APIRouter
from app.core import *

router = APIRouter()

@router.get("/api/admin/backup/database")
def backup_database(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    require_postgresql_database()
    audit(db, staff.role, staff.display_name, "Requested PostgreSQL backup instructions", "database", None, "pg_dump required")
    db.commit()
    return {
        "databaseEngine": "PostgreSQL",
        "message": "This build is PostgreSQL-only. Use pg_dump or your managed PostgreSQL backup system for database backups.",
        "recommendedCommand": "pg_dump -Fc -f naf_separation_backup.dump $DATABASE_URL",
        "restoreCommand": "pg_restore --clean --if-exists -d $DATABASE_URL naf_separation_backup.dump",
    }

@router.post("/api/admin/restore/database")
def restore_database(payload: RestoreDatabaseRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    require_postgresql_database()
    raise HTTPException(
        status_code=400,
        detail="In-app restore is disabled for PostgreSQL safety. Restore using pg_restore from the server/DBA console, then restart the backend.",
    )
