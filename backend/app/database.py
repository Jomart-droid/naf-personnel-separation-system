"""Database compatibility exports.

Phase 23B is PostgreSQL-only for production-style operation.
The main SQLAlchemy objects still live in app.core for backward compatibility until the
next deeper model/service extraction phase.
"""
from .core import (
    Base,
    SessionLocal,
    engine,
    get_db,
    ensure_schema,
    DATABASE_URL,
    DB_DIALECT,
    IS_POSTGRESQL,
    database_public_info,
    require_postgresql_database,
)
