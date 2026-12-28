"""Application configuration loaded from environment variables / .env."""

from __future__ import annotations

import json
import logging
import os
import re
from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:  # python-dotenv is optional in production containers
    load_dotenv = None

if load_dotenv is not None:
    load_dotenv()

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent.parent


def _get_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _get_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        logger.warning("Invalid integer for %s; using default %s", name, default)
        return default


def _normalize_map_key(key: str) -> str:
    """Normalize phone/email keys to match normalized login identifiers."""
    value = key.strip()
    if "@" in value:
        return value.lower()
    digits = re.sub(r"\D", "", value)
    if digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if len(digits) == 10:
        digits = "91" + digits
    if digits.startswith("91") and len(digits) == 12:
        return "+" + digits
    return value


def _resolve_frontend_dist() -> Path:
    """Locate the compiled React bundle: explicit env, local dist, or Docker static."""
    override = os.getenv("FRONTEND_DIST_DIR")
    if override:
        return Path(override).resolve()
    docker_static = BASE_DIR / "backend" / "static"
    local_dist = BASE_DIR / "frontend" / "dist"
    for candidate in (local_dist, docker_static):
        if (candidate / "index.html").is_file():
            return candidate.resolve()
    # Docker containers always place the built bundle in backend/static.
    return docker_static.resolve()


def parse_admin_telegram_map(raw: str | None) -> dict[str, str]:
    """Parse ADMIN_TELEGRAM_MAP JSON: {"+919876543210": "123456789"}."""
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return {
                _normalize_map_key(str(k)): str(v).strip()
                for k, v in parsed.items()
                if v
            }
    except (ValueError, TypeError) as exc:
        logger.warning("Invalid ADMIN_TELEGRAM_MAP JSON: %s", exc)
    return {}


class Settings:
    """Centralised runtime settings."""

    APP_NAME: str = "AI DayTracker"
    APP_ENV: str = os.getenv("APP_ENV", os.getenv("ENVIRONMENT", "development")).lower()
    IS_PRODUCTION: bool = APP_ENV in {"production", "prod"}

    # Database
    MONGO_URI: str = os.getenv("MONGO_URI", "mongodb://localhost:27017")
    DB_NAME: str = os.getenv("DB_NAME", "ai_daytracker")

    # Auth / JWT
    JWT_SECRET: str = os.getenv("JWT_SECRET", "dev-only-change-me-in-production")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_DAYS: int = _get_int("JWT_EXPIRE_DAYS", 30)

    # OTP
    OTP_EXPIRY_SECONDS: int = _get_int("OTP_EXPIRY_SECONDS", 300)  # 5 minutes TTL
    OTP_RESEND_COOLDOWN_SECONDS: int = _get_int("OTP_RESEND_COOLDOWN_SECONDS", 60)
    OTP_MAX_REQUESTS_PER_WINDOW: int = _get_int("OTP_MAX_REQUESTS_PER_WINDOW", 5)
    OTP_RATE_WINDOW_SECONDS: int = _get_int("OTP_RATE_WINDOW_SECONDS", 900)
    OTP_MAX_VERIFY_ATTEMPTS: int = _get_int("OTP_MAX_VERIFY_ATTEMPTS", 5)

    # Telegram Bot OTP (whitelisted admin identifiers)
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    ADMIN_TELEGRAM_MAP: dict[str, str] = parse_admin_telegram_map(
        os.getenv("ADMIN_TELEGRAM_MAP")
    )

    # SMTP Email OTP (SMTP_PASS is the Render-friendly alias for SMTP_PASSWORD)
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = _get_int("SMTP_PORT", 587)
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASS") or os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM: str = os.getenv("SMTP_FROM", os.getenv("SMTP_USER", ""))
    SMTP_USE_TLS: bool = _get_bool("SMTP_USE_TLS", True)

    # Fast2SMS OTP
    FAST2SMS_API_KEY: str = os.getenv("FAST2SMS_API_KEY", "")

    # OpenRouter AI parser
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    OPENROUTER_MODEL: str = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")
    OPENROUTER_SITE_URL: str = os.getenv("OPENROUTER_SITE_URL", "https://ai-daytracker.onrender.com")
    OPENROUTER_APP_NAME: str = os.getenv("OPENROUTER_APP_NAME", "AI DayTracker")

    # Web / static frontend: prefer frontend/dist locally, backend/static in Docker
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "*")
    FRONTEND_DIST_DIR: Path = _resolve_frontend_dist()

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        return origins or ["*"]


settings = Settings()

if settings.IS_PRODUCTION and settings.JWT_SECRET == "dev-only-change-me-in-production":
    logger.error("JWT_SECRET is still the development default in production!")
