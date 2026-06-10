"""Create PostgreSQL tables for the NAF Personnel Separation System.

Usage:
  1. Set DATABASE_URL to a PostgreSQL URL in backend/.env
  2. Run: python create_postgres_schema.py
"""
from app.core import Base, engine, database_public_info
from app.lifecycle import startup

if __name__ == "__main__":
    info = database_public_info()
    if not str(info.get("databaseEngine", "")).startswith("postgresql"):
        raise SystemExit(
            "DATABASE_URL is not PostgreSQL. Update backend/.env first, "
            "or copy backend/.env.postgresql.example to backend/.env and edit it."
        )
    startup()
    Base.metadata.create_all(bind=engine)
    print("PostgreSQL schema ready:", info)
