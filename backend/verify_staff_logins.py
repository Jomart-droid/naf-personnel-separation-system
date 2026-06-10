"""Verify staff login passwords without storing passwords in the repository."""
from getpass import getpass

from app.core import SessionLocal, StaffUser, verify_password

USERNAMES = ["admin", "pmg", "pag", "pig"]


def main():
    password = getpass("Password to verify for initial staff accounts: ").strip()
    db = SessionLocal()
    try:
        ok = True
        for username in USERNAMES:
            row = db.query(StaffUser).filter(StaffUser.username == username).first()
            match = bool(row and row.is_active and verify_password(row.password, password))
            print(f"{username}: {'OK' if match else 'FAILED'}")
            ok = ok and match
        if not ok:
            raise SystemExit("One or more staff login checks failed. Run reset_staff_logins.py again.")
        print("All staff login checks passed.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
