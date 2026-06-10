"""Create the initial production staff accounts only.

This script does NOT create applicants, retirement signals, Form 9B records,
certificates, retirement IDs, or demo workflow data.

Run from backend folder after setup_postgres.py:
    python create_initial_staff.py
"""
from getpass import getpass
from app.core import SessionLocal, StaffUser, hash_password, verify_password

DEFAULTS = [
    ("admin", "ADMIN", "System Administrator", "", "", "ADMIN"),
    ("pmg", "PMG", "051 Personnel Management Group Admin", "PMG-ADMIN", "Admin", "ADMIN"),
    ("pag", "PAG", "081 Pay and Accounts Group", "PAG-ADMIN", "Staff", "ADMIN"),
    ("pig", "PIG", "057 Personnel Investigation Group", "PIG-ADMIN", "Staff", "ADMIN"),
]


def read_password() -> str:
    print("Set a temporary password for the four initial staff accounts.")
    print("They will be forced to change it after first login.")
    while True:
        p1 = getpass("Temporary password: ")
        p2 = getpass("Confirm password: ")
        if p1 != p2:
            print("Passwords do not match. Try again.")
            continue
        if len(p1) < 8:
            print("Use at least 8 characters.")
            continue
        return p1


def main() -> None:
    password = read_password()
    db = SessionLocal()
    try:
        created = 0
        updated = 0
        for username, role, display, service_number, rank, pmg_role in DEFAULTS:
            row = db.query(StaffUser).filter(StaffUser.username == username).first()
            if not row:
                row = StaffUser(
                    username=username,
                    password=hash_password(password),
                    role=role,
                    display_name=display,
                    service_number=service_number,
                    rank=rank,
                    pmg_role=pmg_role,
                    is_active=True,
                    force_password_change=True,
                )
                db.add(row)
                created += 1
            else:
                row.role = role
                row.display_name = display
                row.service_number = service_number
                row.rank = rank
                row.pmg_role = pmg_role
                row.is_active = True
                # Do not overwrite a password that has already been changed.
                if row.force_password_change or not row.password:
                    row.password = hash_password(password)
                    row.force_password_change = True
                updated += 1
        db.commit()
        print(f"Initial staff ready. Created: {created}. Updated: {updated}.")
        print("Usernames: admin, pmg, pag, pig")
        print("Use the temporary password you set, then change it on first login.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
