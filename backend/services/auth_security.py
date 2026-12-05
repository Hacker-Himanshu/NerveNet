
import os
import json
import time
import hmac
import hashlib
import secrets
import base64

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import UserAccount


bearer_scheme = HTTPBearer(auto_error=False)


# =====================================================
# PASSWORD SECURITY
# =====================================================

def hash_password(password: str) -> str:
    if len(password) < 10:
        raise ValueError("Password must contain at least 10 characters.")

    salt = secrets.token_bytes(16)

    password_hash = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=64
    )

    salt_text = base64.urlsafe_b64encode(salt).decode()
    hash_text = base64.urlsafe_b64encode(password_hash).decode()

    return f"scrypt${salt_text}${hash_text}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, salt_text, expected_hash = stored_hash.split("$")

        if algorithm != "scrypt":
            return False

        salt = base64.urlsafe_b64decode(salt_text)
        expected = base64.urlsafe_b64decode(expected_hash)

        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=2**14,
            r=8,
            p=1,
            dklen=64
        )

        return hmac.compare_digest(actual, expected)

    except (ValueError, TypeError):
        return False


# =====================================================
# AUTHENTICATION TOKEN SECURITY
# =====================================================

def get_auth_secret() -> bytes:
    secret = os.environ.get("NERVENET_AUTH_SECRET")

    if not secret or len(secret) < 32:
        raise RuntimeError(
            "NERVENET_AUTH_SECRET must be configured "
            "with at least 32 characters."
        )

    return secret.encode("utf-8")


def create_access_token(
    user: UserAccount,
    expires_minutes: int = 60
) -> str:

    payload = {
        "sub": str(user.id),
        "exp": int(time.time() + expires_minutes * 60)
    }

    encoded_payload = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()
    ).rstrip(b"=").decode()

    signature = hmac.new(
        get_auth_secret(),
        encoded_payload.encode(),
        hashlib.sha256
    ).digest()

    encoded_signature = base64.urlsafe_b64encode(
        signature
    ).rstrip(b"=").decode()

    return f"{encoded_payload}.{encoded_signature}"


# =====================================================
# CURRENT ADMINISTRATOR
# =====================================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db)
):

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    try:
        encoded_payload, encoded_signature = (
            credentials.credentials.split(".")
        )

        expected_signature = hmac.new(
            get_auth_secret(),
            encoded_payload.encode(),
            hashlib.sha256
        ).digest()

        actual_signature = base64.urlsafe_b64decode(
            encoded_signature + "=" * (-len(encoded_signature) % 4)
        )

        if not hmac.compare_digest(
            expected_signature,
            actual_signature
        ):
            raise ValueError("Invalid token signature")

        payload = json.loads(
            base64.urlsafe_b64decode(
                encoded_payload + "=" * (-len(encoded_payload) % 4)
            )
        )

        if int(payload["exp"]) <= int(time.time()):
            raise ValueError("Token expired")

        user_id = int(payload["sub"])

    except (
        ValueError,
        TypeError,
        KeyError,
        json.JSONDecodeError
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token"
        )
    except RuntimeError as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    user = (
        db.query(UserAccount)
        .filter(UserAccount.id == user_id)
        .first()
    )

    if user is None or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="Administrator account is inactive or unavailable"
        )

    return user


# =====================================================
# ROLE-BASED AUTHORIZATION
# =====================================================

def require_roles(*allowed_roles):

    def role_checker(
        current_user: UserAccount = Depends(get_current_user)
    ):

        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission for this operation"
            )

        return current_user

    return role_checker
