
from getpass import getpass

from backend.database import SessionLocal
from backend.models import UserAccount
from backend.services.auth_security import hash_password


def main():
    db = SessionLocal()

    try:
        existing_admin = (
            db.query(UserAccount)
            .filter(UserAccount.role == "SUPER_ADMIN")
            .first()
        )

        if existing_admin:
            print("A Super Admin account already exists.")
            return

        username = input("Enter Super Admin username: ").strip()

        if len(username) < 3 or len(username) > 100:
            print("Username must contain 3 to 100 characters.")
            return

        existing_user = (
            db.query(UserAccount)
            .filter(UserAccount.username == username)
            .first()
        )

        if existing_user:
            print("This username is already registered.")
            return

        password = getpass("Enter Super Admin password: ")
        confirm_password = getpass("Confirm password: ")

        if password != confirm_password:
            print("Passwords do not match.")
            return

        if len(password) < 10 or len(password) > 128:
            print("Password must contain 10 to 128 characters.")
            return

        admin = UserAccount(
            username=username,
            password_hash=hash_password(password),
            role="SUPER_ADMIN",
            is_active=True
        )

        db.add(admin)
        db.commit()

        print("Super Admin account created successfully.")
        print("Assigned role: SUPER_ADMIN")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
