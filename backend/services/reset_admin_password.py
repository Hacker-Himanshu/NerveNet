from datetime import datetime
from getpass import getpass

from backend.database import SessionLocal
from backend.models import UserAccount
from backend.services.auth_security import hash_password


def main():
    db = SessionLocal()

    try:
        username = input("Super Admin username: ").strip()

        user = (
            db.query(UserAccount)
            .filter(
                UserAccount.username == username,
                UserAccount.role == "SUPER_ADMIN"
            )
            .first()
        )

        if user is None:
            print("Super Admin account not found.")
            return

        password = getpass("Enter new password: ")
        confirmation = getpass("Confirm new password: ")

        if password != confirmation:
            print("Passwords do not match.")
            return

        if len(password) < 12 or len(password) > 128:
            print("Use a password between 12 and 128 characters.")
            return

        user.password_hash = hash_password(password)
        user.updated_at = datetime.utcnow()

        db.commit()

        print("Super Admin password reset successfully.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()