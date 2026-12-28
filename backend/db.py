"""Async MongoDB connection management and index initialization."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

try:
    from backend.config import settings
except ImportError:
    from config import settings

logger = logging.getLogger(__name__)

# All tracking collections use user_id + date indexes.
# doctor_visits additionally indexes visit_date (its spec date field) and mirrors `date`.
TRACKING_COLLECTIONS: tuple[str, ...] = (
    "work_logs",
    "study_logs",
    "walk_logs",
    "budget_logs",
    "fitness_logs",
    "doctor_visits",
    "project_logs",
)

_client: AsyncIOMotorClient | None = None
_database: AsyncIOMotorDatabase | None = None


async def connect_db() -> AsyncIOMotorDatabase:
    """Create the Motor client and verify connectivity."""
    global _client, _database
    if _database is not None:
        return _database

    _client = AsyncIOMotorClient(
        settings.MONGO_URI,
        serverSelectionTimeoutMS=8000,
        tz_aware=True,
    )
    _database = _client[settings.DB_NAME]
    await _database.command("ping")
    logger.info("Connected to MongoDB database '%s'", settings.DB_NAME)
    return _database


def get_db() -> AsyncIOMotorDatabase:
    """Return the active database or raise if not connected."""
    if _database is None:
        raise RuntimeError("Database not initialized. Call connect_db() on startup.")
    return _database


def get_collection(name: str):
    """Return a collection from the active database."""
    return get_db()[name]


async def close_db() -> None:
    """Close the Motor client cleanly."""
    global _client, _database
    if _client is not None:
        _client.close()
    _client = None
    _database = None
    logger.info("MongoDB connection closed")


async def create_indexes() -> None:
    """Create per-user date indexes and the 5-minute OTP TTL index."""
    db = get_db()

    for name in TRACKING_COLLECTIONS:
        await db[name].create_index(
            [("user_id", 1), ("date", 1)], name="user_id_date_idx"
        )
        await db[name].create_index([("user_id", 1)], name="user_id_idx")

    # doctor_visits uses visit_date as its primary date field in the API schema.
    await db["doctor_visits"].create_index(
        [("user_id", 1), ("visit_date", 1)], name="user_id_visit_date_idx"
    )
    await db["doctor_visits"].create_index(
        [("user_id", 1), ("next_followup_date", 1)], name="user_id_followup_idx"
    )

    await db["users"].create_index(
        [("phone_or_email", 1)], name="identifier_unique_idx", unique=True
    )

    # 5-minute MongoDB TTL: documents expire automatically at expires_at.
    await db["otp_codes"].create_index(
        [("expires_at", 1)], name="otp_ttl_idx", expireAfterSeconds=0
    )
    await db["otp_codes"].create_index(
        [("identifier", 1), ("created_at", -1)], name="identifier_created_idx"
    )
    logger.info("Database indexes ensured")
