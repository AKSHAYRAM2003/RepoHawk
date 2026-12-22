from typing import Optional
from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import HTTPException
from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Stored in `password_hash` for accounts whose credentials live in Clerk.
# It is deliberately not a valid bcrypt hash, so no password can ever match it.
CLERK_MANAGED_PASSWORD = "clerk_managed_auth"


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(plain, hashed)
    except Exception:
        # Accounts managed by Clerk (and any legacy row with a malformed hash)
        # store something that isn't a bcrypt hash. passlib raises on those;
        # the correct answer is "this password does not match", not a 500.
        return False


def create_access_token(user_id: str, session_id: str, expires_delta: Optional[timedelta] = None) -> str:
    # `sid` ties the token to a row in user_sessions. Every request re-checks
    # that row, so signing out or revoking a session takes effect immediately
    # instead of leaving the token usable until it expires.
    to_encode = {"sub": user_id, "sid": str(session_id), "type": "access"}
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm="HS256")


def create_refresh_token(user_id: str, session_id: str, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = {"sub": user_id, "sid": str(session_id), "type": "refresh"}
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(days=settings.JWT_REFRESH_TOKEN_EXPIRE_DAYS))
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=["HS256"])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
