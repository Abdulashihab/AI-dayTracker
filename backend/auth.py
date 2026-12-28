"""JWT authentication, user provisioning, and OTP auth endpoints."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import jwt
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

try:
    from backend.config import settings
    from backend.db import get_collection
    from backend.otp_service import issue_otp, normalize_identifier, utc_now, verify_otp
except ImportError:
    from config import settings
    from db import get_collection
    from otp_service import issue_otp, normalize_identifier, utc_now, verify_otp

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])
_bearer = HTTPBearer(auto_error=False)


class RequestOtpPayload(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160)
    name: str | None = Field(default=None, max_length=100)


class VerifyOtpPayload(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160)
    otp: str = Field(..., min_length=6, max_length=6)
    name: str | None = Field(default=None, max_length=100)


def create_access_token(user_id: str, identifier: str, name: str) -> str:
    """Create a 30-day JWT containing user identity claims."""
    now = utc_now()
    payload = {
        "sub": user_id,
        "user_id": user_id,
        "identifier": identifier,
        "name": name,
        "iat": now,
        "exp": now + timedelta(days=settings.JWT_EXPIRE_DAYS),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    """FastAPI dependency enforcing a valid JWT on protected routes."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = payload.get("user_id") or payload.get("sub")
    if not user_id or not ObjectId.is_valid(str(user_id)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return {
        "user_id": str(user_id),
        "identifier": payload.get("identifier", ""),
        "name": payload.get("name", ""),
    }


def _default_name(identifier: str, kind: str) -> str:
    if kind == "email":
        return identifier.split("@")[0].replace(".", " ").title() or "User"
    return f"User {identifier[-4:]}"


async def get_or_create_user(identifier: str, kind: str, name: str | None = None) -> dict:
    """Fetch the user by identifier or create a new one atomically."""
    users = get_collection("users")
    now = utc_now()
    clean_name = (name or "").strip() or _default_name(identifier, kind)

    update = {
        "$setOnInsert": {
            "_id": ObjectId(),
            "phone_or_email": identifier,
            "name": clean_name,
            "currency": "INR",
            "created_at": now,
        },
        "$set": {"last_login": now},
    }
    try:
        await users.update_one(
            {"phone_or_email": identifier}, update, upsert=True
        )
    except Exception:
        # Handle concurrent upsert race on the unique identifier index.
        logger.debug("Upsert race for %s; falling back to fetch", identifier)

    user = await users.find_one({"phone_or_email": identifier})
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to provision user account.",
        )
    return user


def serialize_user(user: dict) -> dict:
    return {
        "id": str(user["_id"]),
        "phone_or_email": user.get("phone_or_email"),
        "name": user.get("name"),
        "currency": user.get("currency", "INR"),
        "created_at": user.get("created_at"),
        "last_login": user.get("last_login"),
    }


@router.post("/request-otp", status_code=status.HTTP_200_OK)
async def request_otp(payload: RequestOtpPayload) -> dict:
    """Issue and deliver a 6-digit OTP to a phone number or email."""
    identifier, kind = normalize_identifier(payload.identifier)
    return await issue_otp(identifier, kind, payload.name)


@router.post("/verify-otp", status_code=status.HTTP_200_OK)
async def verify_and_login(payload: VerifyOtpPayload) -> dict:
    """Verify an OTP, create/fetch the user, and return a 30-day JWT."""
    identifier, kind = normalize_identifier(payload.identifier)
    if not payload.otp.isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="OTP must be 6 digits."
        )
    await verify_otp(identifier, payload.otp)
    user = await get_or_create_user(identifier, kind, payload.name)
    user_id = str(user["_id"])
    name = user.get("name", "")
    token = create_access_token(user_id, identifier, name)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.JWT_EXPIRE_DAYS * 24 * 3600,
        "user": serialize_user(user),
    }


@router.get("/me")
async def me(current_user: dict = Depends(get_current_user)) -> dict:
    """Return the authenticated user's profile."""
    users = get_collection("users")
    user = await users.find_one({"_id": ObjectId(current_user["user_id"])})
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found."
        )
    return serialize_user(user)
