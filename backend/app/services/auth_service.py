"""Authentication, admin authorization, and privacy-preserving telemetry hashing."""

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_env_settings
from app.database import get_db
from app.models import StoreUser

TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 hours


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"pbkdf2_sha256${salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, digest = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
        return hmac.compare_digest(candidate, digest)
    except ValueError:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(val: str) -> bytes:
    padding = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(val + padding)


def create_access_token(user: StoreUser) -> str:
    env = get_env_settings()
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": str(user.id),
                "role": user.role,
                "name": user.full_name,
                "exp": int(time.time()) + TOKEN_TTL_SECONDS,
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(env.auth_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    env = get_env_settings()
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header, payload, sig = parts
        signing_input = f"{header}.{payload}".encode("ascii")
        expected_sig = hmac.new(env.auth_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        if not hmac.compare_digest(_b64url_encode(expected_sig), sig):
            return None
        data = json.loads(_b64url_decode(payload).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return data
    except Exception:
        return None


def anonymize_user_identifier(raw_identifier: Optional[str]) -> Optional[str]:
    """Produce a salted one-way hash so admin telemetry never stores raw user IDs, emails, or tokens."""
    if not raw_identifier:
        return None
    env = get_env_settings()
    digest = hashlib.sha256(f"{env.telemetry_salt}:{raw_identifier}".encode("utf-8")).hexdigest()
    return f"usr_{digest[:16]}"


def extract_user_hash_from_headers(
    authorization: Optional[str],
    cart_session: Optional[str],
) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        claims = decode_access_token(authorization[7:].strip())
        if claims and claims.get("sub"):
            return anonymize_user_identifier(f"user:{claims['sub']}")
    if cart_session:
        return anonymize_user_identifier(f"guest:{cart_session}")
    return None


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[StoreUser]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    claims = decode_access_token(authorization[7:].strip())
    if not claims or not claims.get("sub"):
        return None
    return db.query(StoreUser).filter(StoreUser.id == int(claims["sub"])).first()


def require_user(user: Optional[StoreUser] = Depends(get_optional_user)) -> StoreUser:
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def require_admin(user: Optional[StoreUser] = Depends(get_optional_user)) -> StoreUser:
    if not user:
        raise HTTPException(status_code=401, detail="Admin authentication required")
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Authorized administrator access required")
    return user
