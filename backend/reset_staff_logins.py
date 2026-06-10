"""Create or repair the four initial staff accounts safely.

Run from the backend folder after configuring backend/.env:

    python reset_staff_logins.py

The script asks for a temporary password at runtime. No real password is stored
in this repository. Users should change the password after first login.
"""
from getpass import getpass

from app.core import SessionLocal, StaffUser, hash_password, password_is_strong

ACCOUNTS = [
    ("admin", "ADMIN", "System Administrator", "ADMIN-ROOT", "Admin", "ADMIN"),
    ("pmg", "PMG", "051 Personnel Management Group Admin", "PMG-ADMIN", "Admin", "ADMIN"),
    ("pag", "PAG", "081 Pay and Accounts Group Admin", "PAG-ADMIN", "Admin", "ADMIN"),
    ("pig", "PIG", "057 Personnel Investigation Group Admin", "PIG-ADMIN", "Admin", "ADMIN"),
]


def read_temp_password() -> str:
    while True:
        password = getpass("Temporary password for initial staff accounts: ").strip()
        confirm = getpass("Confirm temporary password: ").strip()
        if password != confirm:
            print("Passwords do not match. Try again.")
            continue
        if not password_is_strong(password):
            print("Password must be at least 8 characters and include uppercase, lowercase, and a number.")
            continue
        return password


def main():
    password = read_temp_password()
    db = SessionLocal()
    try:
        for username, role, display_name, service_number, rank, pmg_role in ACCOUNTS:
            row = db.query(StaffUser).filter(StaffUser.username == username).first()
            if not row:
                row = StaffUser(username=username)
                db.add(row)
            row.password = hash_password(password)
            row.role = role
            row.display_name = display_name
            row.service_number = service_number
            row.rank = rank
            row.pmg_role = pmg_role
            row.is_active = True
            row.force_password_change = True
            row.failed_login_count = 0
            row.locked_until = None
        db.commit()
        print("Initial staff accounts are ready. Usernames: admin, pmg, pag, pig")
        print("Use the temporary password you entered, then change it on first login.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
