"""Create PostgreSQL schema for the NAF Separation System.
Run from backend folder: python setup_postgres.py
"""
from app.database import ensure_schema, database_public_info
from app import models  # noqa: F401 - ensure all models are registered


def main() -> None:
    info = database_public_info()
    print(f"Creating PostgreSQL tables on {info.get('driver')} database...")
    ensure_schema()
    print("PostgreSQL schema setup complete, including production-safe indexes.")


if __name__ == "__main__":
    main()
