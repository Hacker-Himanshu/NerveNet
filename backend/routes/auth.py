
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import UserAccount
from backend.schemas import LoginRequest
from backend.services.auth_security import (
    verify_password,
    create_access_token
)

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


@router.post("/login")
def administrator_login(
    payload: LoginRequest,
    db: Session = Depends(get_db)
):
    user = (
        db.query(UserAccount)
        .filter(UserAccount.username == payload.username)
        .first()
    )

    # Use the same response for unknown usernames and wrong passwords.
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    try:
        access_token = create_access_token(user)
    except RuntimeError as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": 3600,
        "user": {
            "username": user.username,
            "role": user.role
        }
    }
