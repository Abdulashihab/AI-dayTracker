"""AI Coach: per-entry evaluation + end-of-day daily review via OpenRouter.

Every created log gets an `ai_evaluation` stored in its Mongo document:
{ "rating": "good" | "warning" | "alert", "feedback": "...", "action_tip": "..." }
"""

from __future__ import annotations

import calendar
import json
import logging
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, Depends

try:
    from backend.auth import get_current_user
    from backend.config import settings
    from backend.db import get_collection
except ImportError:
    from auth import get_current_user
    from config import settings
    from db import get_collection

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["ai"])

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

RATINGS = {"good", "warning", "alert"}

# Per-module coaching guidance (user request).
MODULE_GUIDANCES = {
    "fitness_logs": """Evaluate the entry's meals realistically for weight loss and clean eating, in an Indian/Kerala context. If meals contain heavy refined carbs or too much oil (e.g., multiple porottas, fried food), rate "warning" and in the feedback suggest concrete swaps such as one porotta + salad/protein instead of multiple, and a smaller fried item. If the entry shows a clean diet (clean_diet true / balanced mention), rate "good" and praise it.""",
    "walk_logs": """Evaluate the distance/steps for fat burn. Under 2 km: rate "warning", feedback should point out the low calorie burn, and action_tip should propose a specific extra target (e.g., add at least 1 km or 15 minutes to today's walk). 5+ km: rate "good" and praise the consistency.""",
    "study_logs": """Evaluate focus consistency and encourage steady progress. If the entry looks isolated or too short to build momentum, suggest a small repeatable focus target.""",
    "project_logs": """Evaluate focus consistency and encourage steady progress. If the entry shows fragmented or tiny efforts with no clear next step, suggest one concrete next action for the project.""",
    "work_logs": """Watch for long shifts/overtime: if the shift is long or overtime is significant, feedback should mention recovery and hydration needs; otherwise praise the shift.""",
    "budget_logs": """Flag large non-essential expenses relative to the user's monthly spending (use the monthly_expenses from user context if present). Income entries are fine; expenses that are unusually large or non-essential are worth a "warning" with a practical swap suggestion.""",
}


def _strip_code_fences(raw: str) -> str:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text[text.find("```") + 7:]
    if text.endswith("```"):
        text = text[: text.rfind("```")]
    return text.strip()


def build_evaluation_prompt(module: str, entry_data: dict, user_context: dict) -> str:
    """Build the strict JSON-output prompt for one entry."""
    prompt = f"""You are the AI Coach of AI DayTracker, a personal productivity and health tracker used in India.
Evaluate the given log entry and return ONLY a JSON object with exactly these keys:
{{"rating": "good" | "warning" | "alert", "feedback": "<2-3 concise, practical sentences of direct coaching>", "action_tip": "<1 short concrete next action>"}}

Rules:
- Be specific, practical and encouraging; never invent facts.
- "good" = the entry is solid and worth praising.
- "warning" = something can be improved but is not critical.
- "alert" = something is off track or unhealthy and needs immediate attention.

{MODULE_GUIDANCES[module]}

Entry data: {json.dumps(entry_data, default=str)}
User context: {json.dumps(user_context, default=str)}"""
    return prompt


def _extract_evaluation(parsed: Any) -> dict:
    if not isinstance(parsed, dict):
        raise ValueError("Expected a JSON object")
    rating = str(parsed.get("rating", "")).strip().lower()
    if rating not in RATINGS:
        raise ValueError(f"Invalid rating: {rating!r}")
    feedback = str(parsed.get("feedback", "")).strip()
    action_tip = str(parsed.get("action_tip", "")).strip()
    if not feedback or not action_tip:
        raise ValueError("feedback and action_tip are required")
    return {"rating": rating, "feedback": feedback, "action_tip": action_tip}


def _fallback_evaluation(module: str, entry_data: dict) -> dict:
    """Deterministic offline fallback so the app never breaks without OpenRouter."""
    rating = "good"
    feedback = "Entry looks reasonable."
    action_tip = "Keep the momentum going."

    if module == "walk_logs":
        km = float(entry_data.get("distance_km") or 0)
        if km > 0 and km < 2:
            rating = "warning"
            feedback = f"{km} km is a light walk, so fat burn is limited today."
            action_tip = f"Add at least 1 km or 15 minutes to today's walk."
        else:
            feedback = f"{km} km logged; good consistency for fat burn."
            action_tip = "Keep the same pace tomorrow."
    elif module == "work_logs":
        ot = float(entry_data.get("overtime_hours") or 0)
        ah = float(entry_data.get("actual_hours") or 0)
        if ot >= 2 or ah >= 12:
            rating = "warning"
            feedback = "Long shift/overtime today; recovery and hydration matter."
            action_tip = "Plan a lighter day tomorrow and hydrate before bed."
        else:
            feedback = f"{ah}h actual work with {ot}h overtime looks fine."
            action_tip = "Maintain the current rhythm tomorrow."
    elif module == "budget_logs":
        amount = float(entry_data.get("amount_inr") or 0)
        if amount > 500:
            rating = "warning"
            feedback = f"₹{amount:.0f} is a large non-essential expense."
            action_tip = "Swap it for a cheaper category or postpone the purchase."
        else:
            feedback = f"₹{amount:.0f} looks reasonable for this entry."
            action_tip = "Review the remaining budget at the end of the month."
    elif module == "fitness_logs":
        if entry_data.get("clean_diet"):
            feedback = "Clean diet followed; great for weight goals."
            action_tip = "Keep the same meal pattern tomorrow."
        else:
            rating = "warning"
            feedback = "This entry does not reflect a clean-diet choice."
            action_tip = "Choose one more home-cooked, oil-free meal tomorrow."
    elif module in ("study_logs", "project_logs"):
        hours = float(entry_data.get("hours") or 0)
        if hours > 0:
            feedback = f"{hours}h logged; steady progress."
            action_tip = "Add a short focus block tomorrow to build momentum."
        else:
            rating = "warning"
            feedback = "No measurable progress for this entry."
            action_tip = "Schedule a small 20-minute focus block today."

    return {"rating": rating, "feedback": feedback, "action_tip": action_tip}


async def _call_openrouter(messages: list[dict]) -> str:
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
        "messages": messages,
    }
    async with httpx.AsyncClient(timeout=40.0) as client:
        response = await client.post(OPENROUTER_URL, headers=headers, json=body)
        response.raise_for_status()
        result = response.json()
    content = result["choices"][0]["message"]["content"]
    return _strip_code_fences(content)


async def evaluate_entry(module: str, entry_data: dict, user_context: dict) -> dict:
    """Evaluate one log entry. Never raises; falls back to a heuristic offline."""
    if module not in MODULE_GUIDANCES:
        raise ValueError(f"Unknown module: {module}")
    if not settings.OPENROUTER_API_KEY:
        return _fallback_evaluation(module, entry_data)

    prompt = build_evaluation_prompt(module, entry_data, user_context)
    messages = [
        {"role": "system", "content": prompt},
        {"role": "user", "content": "Evaluate the entry and return only the JSON object."},
    ]
    try:
        content = await _call_openrouter(messages)
        parsed = json.loads(content)
        return _extract_evaluation(parsed)
    except Exception as exc:
        logger.warning("AI Coach evaluation failed for %s: %s", module, exc)
        return _fallback_evaluation(module, entry_data)


async def get_monthly_expenses(user_id: str) -> float:
    """Current-month total expenses for a user (used for budget relative checks)."""
    now = datetime.now(timezone.utc)
    month = now.strftime("%Y-%m")
    days = calendar.monthrange(int(month[:4]), int(month[5:]))[1]
    pipeline = [
        {
            "$match": {
                "user_id": user_id,
                "date": {"$gte": f"{month}-01", "$lte": f"{month}-{days:02d}"},
                "type": "expense",
            }
        },
        {"$group": {"_id": None, "total": {"$sum": "$amount_inr"}}},
    ]
    rows = await get_collection("budget_logs").aggregate(pipeline).to_list(None)
    if not rows:
        return 0.0
    return float(rows[0].get("total") or 0)


def entry_summary(entry_data: dict) -> str:
    """Short human-readable one-liner for a stored log entry."""
    parts = []
    if entry_data.get("subject"):
        parts.append(str(entry_data["subject"]))
    if entry_data.get("project_name"):
        parts.append(f"{entry_data['project_name']} ({entry_data.get('hours', 0)}h)")
    if entry_data.get("distance_km") is not None:
        parts.append(f"{entry_data['distance_km']} km")
    if entry_data.get("workout_mins") is not None:
        parts.append(f"{entry_data['workout_mins']} min workout")
    if entry_data.get("actual_hours") is not None:
        parts.append(f"{entry_data['actual_hours']}h duty")
    if entry_data.get("amount_inr") is not None:
        parts.append(f"₹{entry_data['amount_inr']}")
    return " · ".join(parts) or "Entry"


def _build_daily_summary(entries: list[dict]) -> str:
    if not entries:
        return "No logs recorded today yet. Log something to get your first AI coaching."
    good = sum(1 for e in entries if e["rating"] == "good")
    warning = sum(1 for e in entries if e["rating"] == "warning")
    alert = sum(1 for e in entries if e["rating"] == "alert")
    lines = [f"Today: {len(entries)} log(s) — {good} good, {warning} warning, {alert} alert."]
    for e in entries:
        lines.append(f"- {e['module']}: {e['feedback']}")
    return " ".join(lines)


@router.post("/daily-review")
async def daily_review(
    current_user: dict = Depends(get_current_user),
) -> dict:
    """End-of-day summary: evaluate every one of today's logs for the user."""
    from backend.routes_logs import MODULES, today_ist

    uid = current_user["user_id"]
    today = today_ist()
    monthly_expenses = await get_monthly_expenses(uid)

    entries: list[dict] = []
    for name, spec in MODULES.items():
        docs = (
            await get_collection(name)
            .find({"user_id": uid, spec.date_field: today.isoformat()})
            .to_list(200)
        )
        for doc in docs:
            data = {
                k: v
                for k, v in doc.items()
                if k not in {"user_id", "created_at", "updated_at", "ai_evaluation"}
            }
            user_ctx: dict[str, Any] = {
                "user_id": uid,
                "currency": "INR",
                "date": today.isoformat(),
            }
            if name == "budget_logs":
                user_ctx["monthly_expenses"] = monthly_expenses
            try:
                evaluation = await evaluate_entry(name, data, user_ctx)
            except Exception:
                evaluation = _fallback_evaluation(name, data)
            entries.append(
                {
                    "module": name,
                    "entry_summary": entry_summary(data),
                    "rating": evaluation["rating"],
                    "feedback": evaluation["feedback"],
                    "action_tip": evaluation["action_tip"],
                }
            )

    return {
        "date": today.isoformat(),
        "summary": _build_daily_summary(entries),
        "entries": entries,
    }
