"""Secure OTP generation, rate-limiting, storage, and pluggable delivery."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import re
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import httpx
from fastapi import HTTPException, status

try:
    from backend.config import settings
    from backend.db import get_collection
except ImportError:
    from config import settings
    from db import get_collection

logger = logging.getLogger(__name__)

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^\+91[6-9]\d{9}$")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_identifier(raw: str) -> tuple[str, str]:
    """Normalize an Indian mobile number or email address.

    Returns (normalized_identifier, kind) where kind is 'phone' or 'email'.
    """
    value = (raw or "").strip()
    if not value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phone number or email is required.",
        )

    if "@" in value:
        value = value.lower()
        if not EMAIL_RE.match(value):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter a valid email address.",
            )
        return value, "email"

    digits = re.sub(r"[\s\-().]", "", value)
    if digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if len(digits) == 10 and digits[0] in "6789":
        digits = "+91" + digits
    elif len(digits) == 12 and digits.startswith("91"):
        digits = "+" + digits
    elif not digits.startswith("+"):
        digits = "+91" + digits

    if not PHONE_RE.match(digits):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enter a valid Indian mobile number (+91XXXXXXXXXX) or email address.",
        )
    return digits, "phone"


def generate_otp() -> str:
    """Generate a cryptographically secure 6-digit OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def _hash_otp(identifier: str, code: str) -> str:
    return hashlib.sha256(
        f"{settings.JWT_SECRET}:{identifier}:{code}".encode("utf-8")
    ).hexdigest()


def _phone_last10(raw: str) -> str:
    """Extract the last 10 digits of a phone number (strips +, spaces, dashes...)."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) > 10:
        return digits[-10:]
    return digits


def _find_telegram_chat_id(identifier: str) -> str | None:
    """Look up the Telegram chat id for an identifier.

    Map keys may be stored in raw forms (+91 98765 43210, 919876543210, 9876543210).
    Compare by the last 10 digits as a fallback.
    """
    chat_id = settings.ADMIN_TELEGRAM_MAP.get(identifier)
    if chat_id:
        return chat_id
    if "@" in identifier:
        return None
    target = _phone_last10(identifier)
    for key, value in settings.ADMIN_TELEGRAM_MAP.items():
        if _phone_last10(key) == target:
            return value
    return None


def _send_telegram(chat_id: str, code: str) -> None:
    text = (
        "<b>AI DayTracker</b>\n"
        f"Your login OTP is <code>{code}</code>\n"
        "It is valid for 5 minutes. Do not share it with anyone."
    )
    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                url,
                data={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            )
            if resp.status_code >= 400:
                logger.error(
                    "Telegram sendMessage failed: chat_id=%s, HTTP status=%s, response=%s",
                    chat_id,
                    resp.status_code,
                    resp.text[:500],
                )
                raise RuntimeError(
                    f"Telegram API error: HTTP {resp.status_code}: {resp.text[:200]}"
                )
            try:
                body = resp.json()
            except ValueError:
                body = {}
            if not body.get("ok"):
                logger.error(
                    "Telegram API error (ok=false): chat_id=%s, response=%s",
                    chat_id,
                    body,
                )
                raise RuntimeError(f"Telegram API error: {body.get('description')}")
    except (httpx.HTTPError, ValueError, RuntimeError) as exc:
        logger.exception("Telegram OTP delivery failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to deliver OTP via Telegram. Please try again shortly.",
        ) from exc


def _send_smtp_email(to_email: str, code: str) -> None:
    message = EmailMessage()
    message["Subject"] = "Your AI DayTracker login OTP"
    message["From"] = settings.SMTP_FROM
    message["To"] = to_email
    message.set_content(
        "Your AI DayTracker login OTP is: "
        f"{code}\n\nIt expires in 5 minutes. If you did not request it, ignore this email."
    )
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        logger.exception("SMTP OTP delivery failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to deliver OTP by email. Please try again shortly.",
        ) from exc


async def _send_fast2sms(phone: str, code: str) -> None:
    number = phone.lstrip("+")
    message = f"{code} is your AI DayTracker verification OTP. Valid for 5 mins."
    url = "https://www.fast2sms.com/dev/bulkV2"
    headers = {"authorization": settings.FAST2SMS_API_KEY}
    payload = {"message": message, "numbers": number, "route": "otp"}
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(url, data=payload, headers=headers)
            resp.raise_for_status()
            body = resp.json()
            if body.get("return") is True or not body.get("status"):
                raise RuntimeError(f"Fast2SMS rejected request: {body}")
    except (httpx.HTTPError, ValueError, RuntimeError) as exc:
        logger.exception("Fast2SMS OTP delivery failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to deliver OTP by SMS. Please try again shortly.",
        ) from exc


async def send_otp(
    identifier: str, code: str, kind: str, name: str | None = None
) -> dict:
    """Deliver an OTP via the highest-priority configured provider.

    Resolution order: Telegram Bot (whitelisted admins) -> SMTP Email -> Fast2SMS
    -> development console fallback (never enabled in production).
    """
    chat_id = _find_telegram_chat_id(identifier)
    if chat_id and settings.TELEGRAM_BOT_TOKEN:
        await asyncio.to_thread(_send_telegram, chat_id, code)
        return {"channel": "telegram", "provider": "telegram_bot"}

    if kind == "email" and settings.SMTP_HOST and settings.SMTP_FROM:
        await asyncio.to_thread(_send_smtp_email, identifier, code)
        return {"channel": "email", "provider": "smtp"}

    if kind == "phone" and settings.FAST2SMS_API_KEY:
        await _send_fast2sms(identifier, code)
        return {"channel": "sms", "provider": "fast2sms"}

    if settings.IS_PRODUCTION:
        logger.error("No OTP delivery provider configured for %s", identifier)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OTP delivery is not configured on the server.",
        )

    # Clean local development fallback: print the OTP to the backend console.
    greeting = name or identifier
    logger.warning(
        "\n==================================================\n"
        "  DEV OTP FALLBACK (no provider keys configured)\n"
        "  To: %s\n"
        "  OTP: %s\n"
        "  Valid for %s seconds\n"
        "==================================================",
        greeting,
        code,
        settings.OTP_EXPIRY_SECONDS,
    )
    return {"channel": "console", "provider": "dev_console", "dev_otp": code}


async def _enforce_rate_limit(identifier: str) -> None:
    collection = get_collection("otp_codes")
    now = utc_now()

    latest = await collection.find_one(
        {"identifier": identifier}, sort=[("created_at", -1)]
    )
    if latest:
        created_at = latest.get("created_at")
        if isinstance(created_at, datetime):
            if created_at.tzinfo is None:
                created_at = created_at.replace(tzinfo=timezone.utc)
            elapsed = (now - created_at).total_seconds()
            cooldown = settings.OTP_RESEND_COOLDOWN_SECONDS
            if elapsed < cooldown:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Please wait {max(1, int(cooldown - elapsed))}s before requesting another OTP.",
                )

    window_start = now - timedelta(seconds=settings.OTP_RATE_WINDOW_SECONDS)
    recent_count = await collection.count_documents(
        {
            "identifier": identifier,
            "created_at": {"$gte": window_start},
        }
    )
    if recent_count >= settings.OTP_MAX_REQUESTS_PER_WINDOW:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many OTP requests. Please try again in 15 minutes.",
        )


async def issue_otp(identifier: str, kind: str, name: str | None = None) -> dict:
    """Rate-limit, generate, store, and deliver a fresh 6-digit OTP."""
    await _enforce_rate_limit(identifier)

    collection = get_collection("otp_codes")
    code = generate_otp()
    now = utc_now()
    expires_at = now + timedelta(seconds=settings.OTP_EXPIRY_SECONDS)

    # Invalidate outstanding codes but keep records for rate-limit history (TTL cleans them).
    await collection.update_many(
        {"identifier": identifier, "consumed": False}, {"$set": {"consumed": True}}
    )

    doc = {
        "identifier": identifier,
        "code_hash": _hash_otp(identifier, code),
        "created_at": now,
        "expires_at": expires_at,
        "attempts": 0,
        "consumed": False,
        "channel": None,
    }
    await collection.insert_one(doc)

    try:
        delivery = await send_otp(identifier, code, kind, name)
    except Exception:
        await collection.update_one({"_id": doc["_id"]}, {"$set": {"consumed": True}})
        raise

    await collection.update_one(
        {"_id": doc["_id"]}, {"$set": {"channel": delivery["channel"]}}
    )

    response = {
        "success": True,
        "identifier": identifier,
        "channel": delivery["channel"],
        "provider": delivery["provider"],
        "expires_in_seconds": settings.OTP_EXPIRY_SECONDS,
        "message": f"OTP sent via {delivery['channel']}.",
    }
    if "dev_otp" in delivery:
        response["dev_otp"] = delivery["dev_otp"]
    return response


async def verify_otp(identifier: str, code: str) -> None:
    """Verify and consume the latest OTP for an identifier."""
    collection = get_collection("otp_codes")
    doc = await collection.find_one(
        {"identifier": identifier, "consumed": False},
        sort=[("created_at", -1)],
    )
    now = utc_now()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new one.",
        )

    expires_at = doc.get("expires_at")
    if isinstance(expires_at, datetime):
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now:
            await collection.update_one(
                {"_id": doc["_id"]}, {"$set": {"consumed": True}}
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="OTP has expired. Please request a new one.",
            )

    attempts = int(doc.get("attempts", 0))
    if attempts >= settings.OTP_MAX_VERIFY_ATTEMPTS:
        await collection.update_one(
            {"_id": doc["_id"]}, {"$set": {"consumed": True}}
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect OTP attempts. Please request a new OTP.",
        )

    expected = doc.get("code_hash", "")
    candidate = _hash_otp(identifier, (code or "").strip())
    if not hmac.compare_digest(expected, candidate):
        new_attempts = attempts + 1
        if new_attempts >= settings.OTP_MAX_VERIFY_ATTEMPTS:
            await collection.update_one(
                {"_id": doc["_id"]}, {"$set": {"attempts": new_attempts, "consumed": True}}
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many incorrect OTP attempts. Please request a new OTP.",
            )
        await collection.update_one(
            {"_id": doc["_id"]}, {"$set": {"attempts": new_attempts}}
        )
        remaining = settings.OTP_MAX_VERIFY_ATTEMPTS - new_attempts
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid OTP. {remaining} attempt(s) remaining.",
        )

    # Success: consume all codes for this identifier (prevent replay).
    await collection.update_many(
        {"identifier": identifier, "consumed": False}, {"$set": {"consumed": True}}
    )
