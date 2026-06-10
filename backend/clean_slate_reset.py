"""Clean-slate reset for NAF Personnel Separation PostgreSQL database.

This removes applicant/demo operational records while preserving staff/admin accounts and
application settings. Run only when you intentionally want a fresh production slate.
"""
from pathlib import Path
import shutil

from app.core import (
    SessionLocal,
    User,
    Application,
    PersonnelMaster,
    Discrepancy,
    QueryTicket,
    RetirementSignal,
    AuditLog,
    WorkflowEvent,
    ApplicantNotification,
    ApplicantDocument,
    CaseMessage,
    Form9BVersion,
    DigitalCertificate,
    BASE_DIR,
)

TABLES_TO_CLEAR = [
    DigitalCertificate,
    Form9BVersion,
    CaseMessage,
    ApplicantDocument,
    ApplicantNotification,
    WorkflowEvent,
    AuditLog,
    QueryTicket,
    Discrepancy,
    Application,
    RetirementSignal,
    PersonnelMaster,
    User,
]


def clear_uploads():
    uploads = BASE_DIR / "uploads"
    if uploads.exists():
        for child in uploads.iterdir():
            if child.is_dir():
                shutil.rmtree(child, ignore_errors=True)
            else:
                try:
                    child.unlink()
                except OSError:
                    pass
    uploads.mkdir(parents=True, exist_ok=True)


def main():
    db = SessionLocal()
    try:
        for model in TABLES_TO_CLEAR:
            db.query(model).delete(synchronize_session=False)
        db.commit()
        clear_uploads()
        print("Clean slate complete: applicant users, applications, retirement signals, master records, documents, workflow events, audit logs and generated certificates have been removed.")
        print("Staff/admin accounts were preserved.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    confirm = input("This will delete all applicant/case data but preserve staff accounts. Type CLEAN to continue: ").strip()
    if confirm != "CLEAN":
        print("Reset cancelled.")
    else:
        main()
