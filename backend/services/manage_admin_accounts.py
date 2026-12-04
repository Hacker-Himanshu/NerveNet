
from getpass import getpass

from backend.database import SessionLocal
from backend.models import UserAccount, ApprovalConfigAudit
from backend.services.auth_security import (
    hash_password,
    verify_password
)


APPROVAL_ROLES = {
    "1": "NETWORK_OPERATOR",
    "2": "SENIOR_NETWORK_ENGINEER",
    "3": "NETWORK_ADMINISTRATOR",
    "4": "SUPER_ADMIN"
}


def main():
    db = SessionLocal()

    try:
        print("\n=== NERVENET ADMIN ACCOUNT SETUP ===")

        # Verify the existing Super Admin.
        admin_username = input(
            "Existing Super Admin username: "
        ).strip()

        admin_password = getpass(
            "Existing Super Admin password: "
        )

        super_admin = (
            db.query(UserAccount)
            .filter(
                UserAccount.username == admin_username,
                UserAccount.role == "SUPER_ADMIN",
                UserAccount.is_active.is_(True)
            )
            .first()
        )

        if (
            super_admin is None
            or not verify_password(
                admin_password,
                super_admin.password_hash
            )
        ):
            print("Super Admin authentication failed.")
            return

        # Select the new administrator role.
        print("\nSelect administrator role:")
        print("1. NETWORK_OPERATOR")
        print("2. SENIOR_NETWORK_ENGINEER")
        print("3. NETWORK_ADMINISTRATOR")
        print("4. SUPER_ADMIN")

        role_choice = input("Enter choice (1-4): ").strip()

        if role_choice not in APPROVAL_ROLES:
            print("Invalid role selection.")
            return

        new_role = APPROVAL_ROLES[role_choice]

        # Get the new account details.
        username = input(
            "New administrator username: "
        ).strip()

        if not 3 <= len(username) <= 100:
            print("Username must contain 3 to 100 characters.")
            return

        existing = (
            db.query(UserAccount)
            .filter(UserAccount.username == username)
            .first()
        )

        if existing:
            print("This username is already registered.")
            return

        password = getpass(
            "New administrator password: "
        )

        confirmation = getpass(
            "Confirm new administrator password: "
        )

        if password != confirmation:
            print("Passwords do not match.")
            return

        if not 12 <= len(password) <= 128:
            print("Password must contain 12 to 128 characters.")
            return

        # Create the account with a hashed password.
        new_user = UserAccount(
            username=username,
            password_hash=hash_password(password),
            role=new_role,
            is_active=True
        )

        db.add(new_user)
        db.flush()

        # Audit the account creation.
        db.add(ApprovalConfigAudit(
            changed_by=super_admin.username,
            action_type="ADMIN_ACCOUNT_CREATED",
            entity_type="USER_ACCOUNT",
            entity_id=new_user.id,
            old_value=None,
            new_value=f"username={username}, role={new_role}"
        ))

        db.commit()

        print("\nAdministrator account created successfully.")
        print("Username:", username)
        print("Assigned role:", new_role)

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
