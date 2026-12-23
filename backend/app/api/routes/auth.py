"""Authentication endpoints for SmartCart customers and authorized admins."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies.auth import require_user
from app.core.config import get_env_settings
from app.database import get_db
from app.models import StoreUser
from app.services.auth_service import (
    anonymize_user_identifier,
    create_access_token,
    hash_password,
    verify_password,
)
from app.services.dynamo_auth import get_dynamo_user, put_dynamo_user

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str = Field(min_length=4, max_length=160)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=4, max_length=160)
    password: str = Field(min_length=1, max_length=128)


def _serialize_user(user: StoreUser) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "user_id_hash": anonymize_user_identifier(f"user:{user.id}"),
    }


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    env = get_env_settings()
    normalized_email = payload.email.strip().lower()
    if "@" not in normalized_email:
        raise HTTPException(status_code=400, detail="Valid email address is required")
    existing = db.query(StoreUser).filter(StoreUser.email == normalized_email).first()
    if existing or get_dynamo_user(env, normalized_email):
        raise HTTPException(status_code=409, detail="Email is already registered")

    pwd_hash = hash_password(payload.password)
    user = StoreUser(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=pwd_hash,
        role="customer",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    put_dynamo_user(env, user.email, user.full_name, pwd_hash, role=user.role)
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    env = get_env_settings()
    normalized_email = payload.email.strip().lower()

    # Check DynamoDB first so accounts survive Lambda cold starts
    dynamo_user = get_dynamo_user(env, normalized_email)
    if dynamo_user:
        if not verify_password(payload.password, str(dynamo_user.get("password_hash", ""))):
            raise HTTPException(status_code=401, detail="Invalid email or password")

        user = db.query(StoreUser).filter(StoreUser.email == normalized_email).first()
        if not user:
            user = StoreUser(
                email=normalized_email,
                full_name=str(dynamo_user.get("full_name", normalized_email)),
                password_hash=str(dynamo_user["password_hash"]),
                role=str(dynamo_user.get("role", "customer")),
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        elif user.role != dynamo_user.get("role") or user.password_hash != dynamo_user.get("password_hash"):
            user.role = str(dynamo_user.get("role", user.role))
            user.password_hash = str(dynamo_user["password_hash"])
            user.full_name = str(dynamo_user.get("full_name", user.full_name))
            db.commit()
            db.refresh(user)

        token = create_access_token(user)
        return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}

    # Local SQLite fallback
    user = db.query(StoreUser).filter(StoreUser.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.get("/me")
def me(user: StoreUser = Depends(require_user)):
    return _serialize_user(user)
