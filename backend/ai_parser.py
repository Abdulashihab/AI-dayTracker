"""AI Magic Quick-Log: natural-language parsing via OpenRouter + one-click save."""

from __future__ import annotations

import json
import logging
from datetime import date as DateType
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

try:
    from backend.auth import get_current_user
    from backend.config import settings
    from backend.db import get_collection
    from backend.routes_logs import MODULES, prepare_document, serialize_doc, today_ist
    from backend.ai_evaluator import evaluate_entry, get_monthly_expenses
except ImportError:
    from auth import get_current_user
    from config import settings
    from db import get_collection
    from routes_logs import MODULES, prepare_document, serialize_doc, today_ist
    from ai_evaluator import evaluate_entry, get_monthly_expenses

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["ai"])

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

SYSTEM_PROMPT = """You are the structured log extraction engine for AI DayTracker, a personal productivity and health tracker used in India.
Convert the user's single natural-language sentence into zero or more structured log items.

Context date: {context_date} (ISO YYYY-MM-DD, today in Asia/Kolkata).
"today" means {context_date}; "yesterday" means {yesterday}; "last Monday" means the most recent Monday on or before {context_date}.
If a log has no explicit date, use {context_date}.

Return ONLY a valid JSON object matching this exact shape (no markdown, no commentary):
{{
  "items": [
    {{ "module": "<module_name>", "data": {{ ...fields... }} }}
  ],
  "summary": "Short human-readable summary of what was extracted"
}}

Allowed module names and their fields (include only fields the user stated or that are required; omit unknown optional fields):
1. "work_logs": date, shift_start (HH:MM), shift_end (HH:MM), actual_hours (number), overtime_hours (number), shift_type (string), notes (string)
2. "study_logs": date, subject (string), hours (number), topic (string), completed (boolean)
3. "walk_logs": date, distance_km (number), duration_mins (number), steps (integer)
4. "budget_logs": date, type ("income" or "expense"), category (string), amount_inr (number), note (string)
5. "fitness_logs": date, weight_kg (number), workout_type (string), workout_mins (integer), clean_diet (boolean), meals_summary (string)
6. "doctor_visits": visit_date, doctor_name (string), hospital_clinic (string), reason (string), prescription_notes (string), next_followup_date (ISO date)
7. "project_logs": date, project_name (string), hours (number), task_summary (string), status ("in_progress" | "completed" | "blocked"), repo_or_link (string or URL)

Strict rules:
- Use only numbers for numeric fields; strip units like "h", "hrs", "km", "rs", "₹", "steps".
- "spent/bought/paid X on Y" => budget_logs with type "expense"; "earned/got/salary/received X" => type "income".
- "worked Xh shift", "duty", "overtime" => work_logs.
- "studied/revised/learned X for Yh" => study_logs.
- "walked X km / X steps" => walk_logs.
- "gym/workout/weighed/clean diet" => fitness_logs.
- "doctor/visit/clinic/hospital/prescription/follow-up" => doctor_visits.
- "built/developed/coded/worked on <project> for Xh", "fixed bug", "deployed", "PR", "repo" => project_logs with project_name extracted from the project/app name, hours as a number, and task_summary describing the work. Default status "in_progress"; use "completed" only if explicitly finished and "blocked" if explicitly stuck.
- Never invent facts or duplicate entries. If nothing can be extracted, return {{"items": [], "summary": "No log items detected."}}.
- All dates must be ISO YYYY-MM-DD strings."""


class ParseLogPayload(BaseModel):
    text: str = Field(..., min_length=2, max_length=2000)
    date: DateType | None = None


class ParsedItemPayload(BaseModel):
    module: str
    data: dict[str, Any] = Field(default_factory=dict)


class SaveParsedPayload(BaseModel):
    items: list[ParsedItemPayload] = Field(..., min_length=1, max_length=30)


def _strip_code_fences(raw: str) -> str:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1]
    if text.endswith("```"):
        text = text.rsplit("```", 1)[0]
    return text.strip()


def _normalize_parsed_item(
    item: Any, fallback_date: DateType, user_id: str
) -> tuple[dict | None, str | None]:
    """Validate one AI-extracted item against the module's Pydantic schema."""
    if not isinstance(item, dict):
        return None, "Item is not a JSON object."
    module_name = str(item.get("module", "")).strip()
    spec = MODULES.get(module_name)
    if spec is None:
        return None, f"Unknown module '{module_name}'."

    raw_data = item.get("data")
    if not isinstance(raw_data, dict):
        return None, f"Missing data object for '{module_name}'."

    data = dict(raw_data)
    date_field = spec.date_field
    if not data.get(date_field):
        data[date_field] = fallback_date.isoformat()

    try:
        model = spec.create_model.model_validate(data)
    except Exception as exc:
        return None, f"Invalid {module_name} fields: {exc}"

    stored = prepare_document(model.model_dump(), user_id, spec)
    # Keep ISO strings in the preview response (drop internal ownership/timestamps).
    preview = {
        key: value
        for key, value in stored.items()
        if key not in {"user_id", "created_at", "updated_at"}
    }
    return {"module": module_name, "label": spec.label, "data": preview}, None


@router.post("/parse-log")
async def parse_log(
    payload: ParseLogPayload,
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Parse a natural-language log sentence using OpenRouter strict JSON output."""
    if not settings.OPENROUTER_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Quick-Log is not configured (OPENROUTER_API_KEY is missing).",
        )

    context_date = payload.date or today_ist()
    yesterday = (context_date - timedelta(days=1)).isoformat()
    prompt = SYSTEM_PROMPT.format(
        context_date=context_date.isoformat(), yesterday=yesterday
    )

    headers = {
        "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
        "HTTP-Referer": settings.OPENROUTER_SITE_URL,
        "X-Title": settings.OPENROUTER_APP_NAME,
    }
    body = {
        "model": settings.OPENROUTER_MODEL,
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": prompt},
            {"role": "user", "content": payload.text.strip()},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=40.0) as client:
            response = await client.post(OPENROUTER_URL, headers=headers, json=body)
            response.raise_for_status()
            result = response.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI provider timed out. Please try again.",
        ) from exc
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        logger.warning("OpenRouter returned HTTP %s", code)
        if code in (401, 403):
            detail = "AI provider authentication failed. Check OPENROUTER_API_KEY."
        elif code == 429:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="AI provider rate limit reached. Please try again later.",
            ) from exc
        else:
            detail = f"AI provider error (HTTP {code}). Please try again."
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail) from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach AI provider.",
        ) from exc

    try:
        choices = result.get("choices") or []
        content = choices[0]["message"]["content"]
        parsed = json.loads(_strip_code_fences(content))
        if isinstance(parsed, list):
            parsed = {"items": parsed}
        if not isinstance(parsed, dict):
            raise ValueError("Expected a JSON object")
    except (KeyError, IndexError, ValueError, TypeError) as exc:
        logger.warning("Invalid AI JSON response: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI returned unparseable JSON. Please try again.",
        ) from exc

    items: list[dict] = []
    warnings: list[str] = []
    raw_items = parsed.get("items", [])
    if not isinstance(raw_items, list):
        raw_items = []
    for raw_item in raw_items:
        normalized, error = _normalize_parsed_item(
            raw_item, context_date, current_user["user_id"]
        )
        if normalized:
            items.append(normalized)
        elif error:
            warnings.append(error)

    return {
        "items": items,
        "summary": str(parsed.get("summary", "") or ""),
        "date": context_date.isoformat(),
        "warnings": warnings,
    }


@router.post("/save-parsed")
async def save_parsed_logs(
    payload: SaveParsedPayload,
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Persist previewed AI-parsed log items for the authenticated user in one call."""
    uid = current_user["user_id"]
    fallback_date = today_ist()
    now = datetime.now(timezone.utc)
    saved: list[dict] = []
    errors: list[str] = []

    for item in payload.items:
        normalized, error = _normalize_parsed_item(
            {"module": item.module, "data": item.data}, fallback_date, uid
        )
        if normalized is None:
            errors.append(error or "Invalid item.")
            continue
        spec = MODULES[normalized["module"]]
        doc = prepare_document(normalized["data"], uid, spec)
        doc["created_at"] = now
        doc["updated_at"] = now
        # AI Coach evaluation for AI-parsed saves (stored on the doc).
        entry_data = {
            k: v
            for k, v in doc.items()
            if k not in {"user_id", "created_at", "updated_at"}
        }
        user_ctx: dict = {
            "user_id": uid,
            "currency": "INR",
            "date": str(doc.get(spec.date_field) or fallback_date.isoformat()),
        }
        if spec.name == "budget_logs":
            user_ctx["monthly_expenses"] = await get_monthly_expenses(uid)
        try:
            doc["ai_evaluation"] = await evaluate_entry(spec.name, entry_data, user_ctx)
        except Exception:
            logger.warning(
                "AI evaluation skipped for %s", spec.name, exc_info=True
            )
        result = await get_collection(spec.name).insert_one(doc)
        doc["_id"] = result.inserted_id
        saved.append({"module": spec.name, "document": serialize_doc(doc)})

    if not saved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "No valid logs to save.", "errors": errors},
        )

    return {"saved": saved, "count": len(saved), "errors": errors}
