"""Application startup hooks."""
from .core import *


def startup():
    # PostgreSQL-only startup: create missing tables/indexes and optionally seed staff
    # only when ALLOW_DEMO_SEED=true.
    ensure_schema()
    db = SessionLocal()
    try:
        seed_staff(db)
    finally:
        db.close()
