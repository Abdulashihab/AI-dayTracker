"""Per-user CRUD endpoints for all 6 tracking modules plus dashboard analytics."""

import asyncio
import calendar
import logging
import re
from dataclasses import dataclass
from datetime import date as DateType
from datetime import datetime, timedelta, timezone
from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, Field

try:
    from backend.auth import get_current_user
    from backend.db import get_collection
    from backend.ai_evaluator import evaluate_entry, get_monthly_expenses
except ImportError:
    from auth import get_current_user
    from db import get_collection
    from ai_evaluator import evaluate_entry, get_monthly_expenses

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["logs"])
IST = timezone(timedelta(hours=5, minutes=30))  # Fixed IST offset avoids tzdata dependency


def today_ist() -> DateType:
    return datetime.now(IST).date()


def serialize_doc(doc: dict) -> dict:
    """Convert a Mongo document into a JSON-safe dict with string `id`."""
    result = jsonable_encoder(doc, custom_encoder={ObjectId: str})
    if "_id" in result:
        result["id"] = str(result.pop("_id"))
    return result


def _check_object_id(log_id: str) -> ObjectId:
    if not ObjectId.is_valid(log_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid log id."
        )
    return ObjectId(log_id)


class BaseLogIn(BaseModel):
    model_config = ConfigDict(extra="ignore")


class WorkLogIn(BaseLogIn):
    date: DateType
    shift_start: str | None = None
    shift_end: str | None = None
    actual_hours: float = Field(default=0, ge=0, le=24)
    overtime_hours: float = Field(default=0, ge=0, le=24)
    shift_type: str | None = None
    notes: str | None = None


class WorkLogUpdate(BaseLogIn):
    date: DateType | None = None
    shift_start: str | None = None
    shift_end: str | None = None
    actual_hours: float | None = Field(default=None, ge=0, le=24)
    overtime_hours: float | None = Field(default=None, ge=0, le=24)
    shift_type: str | None = None
    notes: str | None = None


class StudyLogIn(BaseLogIn):
    date: DateType
    subject: str = "General"
    hours: float = Field(default=0, ge=0, le=24)
    topic: str | None = None
    completed: bool = False


class StudyLogUpdate(BaseLogIn):
    date: DateType | None = None
    subject: str | None = None
    hours: float | None = Field(default=None, ge=0, le=24)
    topic: str | None = None
    completed: bool | None = None


class WalkLogIn(BaseLogIn):
    date: DateType
    distance_km: float = Field(default=0, ge=0)
    duration_mins: float = Field(default=0, ge=0)
    steps: int = Field(default=0, ge=0)


class WalkLogUpdate(BaseLogIn):
    date: DateType | None = None
    distance_km: float | None = Field(default=None, ge=0)
    duration_mins: float | None = Field(default=None, ge=0)
    steps: int | None = Field(default=None, ge=0)


class BudgetLogIn(BaseLogIn):
    date: DateType
    type: Literal["income", "expense"]
    category: str = "Other"
    amount_inr: float = Field(..., gt=0)
    note: str | None = None


class BudgetLogUpdate(BaseLogIn):
    date: DateType | None = None
    type: Literal["income", "expense"] | None = None
    category: str | None = None
    amount_inr: float | None = Field(default=None, gt=0)
    note: str | None = None


class FitnessLogIn(BaseLogIn):
    date: DateType
    weight_kg: float | None = Field(default=None, ge=0)
    workout_type: str | None = None
    workout_mins: int = Field(default=0, ge=0)
    clean_diet: bool = False
    meals_summary: str | None = None


class FitnessLogUpdate(BaseLogIn):
    date: DateType | None = None
    weight_kg: float | None = Field(default=None, ge=0)
    workout_type: str | None = None
    workout_mins: int | None = Field(default=None, ge=0)
    clean_diet: bool | None = None
    meals_summary: str | None = None


class DoctorVisitIn(BaseLogIn):
    visit_date: DateType
    doctor_name: str = Field(..., min_length=1)
    hospital_clinic: str | None = None
    reason: str | None = None
    prescription_notes: str | None = None
    next_followup_date: DateType | None = None


class DoctorVisitUpdate(BaseLogIn):
    visit_date: DateType | None = None
    doctor_name: str | None = None
    hospital_clinic: str | None = None
    reason: str | None = None
    prescription_notes: str | None = None
    next_followup_date: DateType | None = None


class ProjectLogIn(BaseLogIn):
    date: DateType
    project_name: str = Field(..., min_length=1)
    hours: float = Field(default=0, ge=0, le=24)
    task_summary: str | None = None
    status: Literal["in_progress", "completed", "blocked"] = "in_progress"
    repo_or_link: str | None = None


class ProjectLogUpdate(BaseLogIn):
    date: DateType | None = None
    project_name: str | None = None
    hours: float | None = Field(default=None, ge=0, le=24)
    task_summary: str | None = None
    status: Literal["in_progress", "completed", "blocked"] | None = None
    repo_or_link: str | None = None


@dataclass(frozen=True)
class ModuleSpec:
    name: str
    label: str
    create_model: type[BaseModel]
    update_model: type[BaseModel]
    date_field: str


MODULES: dict[str, ModuleSpec] = {
    "work_logs": ModuleSpec("work_logs", "Work shift", WorkLogIn, WorkLogUpdate, "date"),
    "study_logs": ModuleSpec("study_logs", "Study session", StudyLogIn, StudyLogUpdate, "date"),
    "walk_logs": ModuleSpec("walk_logs", "Walk / steps", WalkLogIn, WalkLogUpdate, "date"),
    "budget_logs": ModuleSpec("budget_logs", "Budget entry", BudgetLogIn, BudgetLogUpdate, "date"),
    "fitness_logs": ModuleSpec("fitness_logs", "Fitness & diet", FitnessLogIn, FitnessLogUpdate, "date"),
    "doctor_visits": ModuleSpec(
        "doctor_visits", "Doctor visit", DoctorVisitIn, DoctorVisitUpdate, "visit_date"
    ),
    "project_logs": ModuleSpec(
        "project_logs", "Project work", ProjectLogIn, ProjectLogUpdate, "date"
    ),
}


def prepare_document(data: dict, user_id: str, spec: ModuleSpec) -> dict:
    """Convert Pydantic date values to ISO strings and enforce tenant ownership."""
    doc = {}
    for key, value in data.items():
        if isinstance(value, DateType) and not isinstance(value, datetime):
            doc[key] = value.isoformat()
        else:
            doc[key] = value
    doc["user_id"] = user_id
    # Mirror visit_date to `date` for uniform date indexing/analytics.
    if spec.name == "doctor_visits" and "visit_date" in doc:
        doc["date"] = doc["visit_date"]
    return doc


def _text_fields(spec: ModuleSpec) -> list[str]:
    fields = []
    for name, field_info in spec.create_model.model_fields.items():
        annotation = field_info.annotation
        if annotation is str or str in (getattr(annotation, "__args__", ()) or ()):
            fields.append(name)
    return fields


def _build_query(
    user_id: str,
    spec: ModuleSpec,
    day: DateType | None,
    from_date: DateType | None,
    to_date: DateType | None,
    month: str | None,
    search: str | None = None,
) -> dict:
    query: dict = {"user_id": user_id}
    field = spec.date_field
    if day is not None:
        query[field] = day.isoformat()
    else:
        date_range: dict = {}
        if from_date is not None:
            date_range["$gte"] = from_date.isoformat()
        if to_date is not None:
            date_range["$lte"] = to_date.isoformat()
        if month:
            if len(month) != 7 or month[4] != "-" or not month[:4].isdigit() or not month[5:].isdigit():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="month must be in YYYY-MM format.",
                )
            year, mon = int(month[:4]), int(month[5:])
            if not 1 <= mon <= 12:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid month."
                )
            date_range["$gte"] = f"{month}-01"
            date_range["$lte"] = f"{month}-{calendar.monthrange(year, mon)[1]:02d}"
        if date_range:
            query[field] = date_range

    if search and search.strip():
        pattern = re.escape(search.strip())
        text_fields = _text_fields(spec)
        if text_fields:
            query["$or"] = [
                {name: {"$regex": pattern, "$options": "i"}} for name in text_fields
            ]
    return query


def register_module_routes(spec: ModuleSpec) -> None:
    """Generate full CRUD routes for one tracking module, strictly scoped by user_id."""

    def make_routes(module: ModuleSpec):
        collection_name = module.name

        @router.get(f"/{collection_name}")
        async def list_logs(
            date_filter: DateType | None = Query(default=None, alias="date"),
            from_date: DateType | None = None,
            to_date: DateType | None = None,
            month: str | None = None,
            search: str | None = Query(default=None, max_length=120),
            limit: int = Query(default=100, ge=1, le=500),
            skip: int = Query(default=0, ge=0),
            current_user: dict = Depends(get_current_user),
        ):
            query = _build_query(
                current_user["user_id"], module, date_filter, from_date, to_date, month, search
            )
            cursor = (
                get_collection(collection_name)
                .find(query)
                .sort([(module.date_field, -1), ("created_at", -1)])
                .skip(skip)
                .limit(limit)
            )
            return [serialize_doc(doc) async for doc in cursor]

        @router.post(f"/{collection_name}", status_code=status.HTTP_201_CREATED)
        async def create_log(
            payload: module.create_model,
            current_user: dict = Depends(get_current_user),
        ):
            doc = prepare_document(
                payload.model_dump(exclude_unset=True), current_user["user_id"], module
            )
            now = datetime.now(timezone.utc)
            doc["created_at"] = now
            doc["updated_at"] = now
            # AI Coach evaluation for newly created logs (stored on the doc).
            entry_data = {
                k: v
                for k, v in doc.items()
                if k not in {"user_id", "created_at", "updated_at"}
            }
            user_ctx: dict = {
                "user_id": current_user["user_id"],
                "currency": "INR",
                "date": str(doc.get(module.date_field) or today_ist()),
            }
            if module.name == "budget_logs":
                user_ctx["monthly_expenses"] = await get_monthly_expenses(
                    user_ctx["user_id"]
                )
            try:
                doc["ai_evaluation"] = await evaluate_entry(
                    module.name, entry_data, user_ctx
                )
            except Exception:
                logger.warning(
                    "AI evaluation skipped for %s", module.name, exc_info=True
                )
            result = await get_collection(collection_name).insert_one(doc)
            doc["_id"] = result.inserted_id
            return serialize_doc(doc)

        @router.get(f"/{collection_name}/{{log_id}}")
        async def get_log(
            log_id: str, current_user: dict = Depends(get_current_user)
        ):
            query = {"_id": _check_object_id(log_id), "user_id": current_user["user_id"]}
            doc = await get_collection(collection_name).find_one(query)
            if doc is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Log not found."
                )
            return serialize_doc(doc)

        @router.put(f"/{collection_name}/{{log_id}}")
        @router.patch(f"/{collection_name}/{{log_id}}")
        async def update_log(
            log_id: str,
            payload: module.update_model,
            current_user: dict = Depends(get_current_user),
        ):
            updates = prepare_document(
                payload.model_dump(exclude_unset=True), current_user["user_id"], module
            )
            updates.pop("user_id", None)  # ownership is immutable
            if not updates:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="No fields provided to update.",
                )
            updates["updated_at"] = datetime.now(timezone.utc)
            query = {"_id": _check_object_id(log_id), "user_id": current_user["user_id"]}
            doc = await get_collection(collection_name).find_one_and_update(
                query, {"$set": updates}, return_document=True
            )
            if doc is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Log not found."
                )
            return serialize_doc(doc)

        @router.delete(f"/{collection_name}/{{log_id}}")
        async def delete_log(
            log_id: str, current_user: dict = Depends(get_current_user)
        ):
            query = {"_id": _check_object_id(log_id), "user_id": current_user["user_id"]}
            result = await get_collection(collection_name).delete_one(query)
            if result.deleted_count == 0:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Log not found."
                )
            return {"deleted": True, "id": log_id}

    make_routes(spec)


for _spec in MODULES.values():
    register_module_routes(_spec)


# ---------------------------------------------------------------------------
# Dashboard analytics
# ---------------------------------------------------------------------------


def _round(value: float) -> float:
    return round(float(value or 0), 2)


async def _sum_by_date(
    collection_name: str,
    user_id: str,
    start: str,
    end: str,
    date_field: str,
    value_field: str,
    extra_match: dict | None = None,
) -> dict[str, float]:
    """Aggregate a numeric field grouped by ISO date for a single user."""
    match = {"user_id": user_id, date_field: {"$gte": start, "$lte": end}}
    if extra_match:
        match.update(extra_match)
    pipeline = [
        {"$match": match},
        {"$group": {"_id": f"${date_field}", "total": {"$sum": f"${value_field}"}}},
    ]
    rows = await get_collection(collection_name).aggregate(pipeline).to_list(None)
    return {str(row["_id"]): float(row.get("total", 0)) for row in rows}


def _compute_streak(active_dates: set[str], anchor: DateType) -> int:
    """Count consecutive active days ending today, or yesterday if today is open."""
    cursor = anchor if anchor.isoformat() in active_dates else anchor - timedelta(days=1)
    if cursor.isoformat() not in active_dates:
        return 0
    streak = 0
    while cursor.isoformat() in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


@router.get("/dashboard/overview")
async def dashboard_overview(
    date_filter: DateType | None = Query(default=None, alias="date"),
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Aggregated daily totals, monthly budget, streaks, pending logs, and 7-day trends."""
    uid = current_user["user_id"]
    target = date_filter or today_ist()
    today_iso = target.isoformat()
    month = today_iso[:7]
    month_start = f"{month}-01"
    month_end = f"{month}-{calendar.monthrange(int(month[:4]), int(month[5:]))[1]:02d}"
    trend_start = (target - timedelta(days=6)).isoformat()
    streak_start = (target - timedelta(days=400)).isoformat()
    followup_end = (target + timedelta(days=14)).isoformat()

    # Fetch today's entries for all daily modules concurrently.
    (
        today_work,
        today_study,
        today_walk,
        today_budget,
        today_fitness,
        today_project,
        followups,
    ) = await asyncio.gather(
        get_collection("work_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("study_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("walk_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("budget_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("fitness_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("project_logs").find(
            {"user_id": uid, "date": today_iso}
        ).to_list(200),
        get_collection("doctor_visits").find(
            {
                "user_id": uid,
                "next_followup_date": {"$gte": today_iso, "$lte": followup_end},
            }
        ).sort("next_followup_date", 1).limit(20).to_list(20),
    )

    # Monthly budget totals.
    budget_pipeline = [
        {
            "$match": {
                "user_id": uid,
                "date": {"$gte": month_start, "$lte": month_end},
            }
        },
        {"$group": {"_id": "$type", "total": {"$sum": "$amount_inr"}}},
    ]
    monthly_rows = await get_collection("budget_logs").aggregate(budget_pipeline).to_list(None)
    monthly_totals = {str(row["_id"]): _round(row["total"]) for row in monthly_rows}
    monthly_income = monthly_totals.get("income", 0.0)
    monthly_expenses = monthly_totals.get("expense", 0.0)

    # 7-day trend aggregations and streak date sets in parallel.
    (
        trend_duty,
        trend_study,
        trend_km,
        trend_steps,
        trend_expense,
        trend_income,
        trend_workout,
        trend_project,
        study_dates,
        walk_dates,
    ) = await asyncio.gather(
        _sum_by_date("work_logs", uid, trend_start, today_iso, "date", "actual_hours"),
        _sum_by_date("study_logs", uid, trend_start, today_iso, "date", "hours"),
        _sum_by_date("walk_logs", uid, trend_start, today_iso, "date", "distance_km"),
        _sum_by_date("walk_logs", uid, trend_start, today_iso, "date", "steps"),
        _sum_by_date(
            "budget_logs", uid, trend_start, today_iso, "date", "amount_inr",
            {"type": "expense"},
        ),
        _sum_by_date(
            "budget_logs", uid, trend_start, today_iso, "date", "amount_inr",
            {"type": "income"},
        ),
        _sum_by_date("fitness_logs", uid, trend_start, today_iso, "date", "workout_mins"),
        _sum_by_date("project_logs", uid, trend_start, today_iso, "date", "hours"),
        get_collection("study_logs").aggregate(
            [
                {
                    "$match": {
                        "user_id": uid,
                        "date": {"$gte": streak_start, "$lte": today_iso},
                        "hours": {"$gt": 0},
                    }
                },
                {"$group": {"_id": "$date"}},
            ]
        ).to_list(None),
        get_collection("walk_logs").aggregate(
            [
                {
                    "$match": {
                        "user_id": uid,
                        "date": {"$gte": streak_start, "$lte": today_iso},
                        "$or": [{"distance_km": {"$gt": 0}}, {"steps": {"$gt": 0}}],
                    }
                },
                {"$group": {"_id": "$date"}},
            ]
        ).to_list(None),
    )

    study_active = {str(row["_id"]) for row in study_dates}
    walk_active = {str(row["_id"]) for row in walk_dates}

    # Today's totals.
    today_expenses = _round(
        sum(
            float(log.get("amount_inr", 0))
            for log in today_budget
            if log.get("type") == "expense"
        )
    )
    today_income = _round(
        sum(
            float(log.get("amount_inr", 0))
            for log in today_budget
            if log.get("type") == "income"
        )
    )
    today_totals = {
        "duty_hours": _round(sum(float(log.get("actual_hours", 0)) for log in today_work)),
        "overtime_hours": _round(
            sum(float(log.get("overtime_hours", 0)) for log in today_work)
        ),
        "study_hours": _round(sum(float(log.get("hours", 0)) for log in today_study)),
        "walking_km": _round(
            sum(float(log.get("distance_km", 0)) for log in today_walk)
        ),
        "walking_steps": int(sum(int(log.get("steps", 0)) for log in today_walk)),
        "walking_mins": _round(
            sum(float(log.get("duration_mins", 0)) for log in today_walk)
        ),
        "expenses_inr": today_expenses,
        "income_inr": today_income,
        "workout_mins": int(
            sum(int(log.get("workout_mins", 0)) for log in today_fitness)
        ),
        "clean_diet": any(bool(log.get("clean_diet")) for log in today_fitness),
        "project_hours": _round(sum(float(log.get("hours", 0)) for log in today_project)),
    }

    # Pending today accountability checks.
    checks = [
        ("work_logs", "Work shift", bool(today_work)),
        ("study_logs", "Study session", bool(today_study)),
        ("walk_logs", "Walk / steps", bool(today_walk)),
        ("budget_logs", "Budget entry", bool(today_budget)),
        ("fitness_logs", "Fitness & diet", bool(today_fitness)),
        ("project_logs", "Project works", bool(today_project)),
    ]
    pending_logs = [
        {
            "module": name,
            "label": label,
            "message": f"No {label.lower()} logged yet today.",
        }
        for name, label, entered in checks
        if not entered
    ]

    # 7-day chart series, oldest -> newest.
    trend_dates = [
        (target - timedelta(days=offset)).isoformat() for offset in reversed(range(7))
    ]
    trend_7d = {
        "dates": trend_dates,
        "duty_hours": [_round(trend_duty.get(d, 0)) for d in trend_dates],
        "study_hours": [_round(trend_study.get(d, 0)) for d in trend_dates],
        "walking_km": [_round(trend_km.get(d, 0)) for d in trend_dates],
        "walking_steps": [int(trend_steps.get(d, 0)) for d in trend_dates],
        "expenses_inr": [_round(trend_expense.get(d, 0)) for d in trend_dates],
        "income_inr": [_round(trend_income.get(d, 0)) for d in trend_dates],
        "workout_mins": [int(trend_workout.get(d, 0)) for d in trend_dates],
        "project_hours": [_round(trend_project.get(d, 0)) for d in trend_dates],
    }

    upcoming_followups = []
    for visit in followups:
        followup_date = visit.get("next_followup_date")
        item = serialize_doc(visit)
        if isinstance(followup_date, str):
            item["days_until"] = (DateType.fromisoformat(followup_date) - target).days
        upcoming_followups.append(item)

    weekly_project_hours = _round(sum(trend_7d["project_hours"]))
    return {
        "date": today_iso,
        "currency": "INR",
        "today_totals": today_totals,
        "weekly_project_hours": weekly_project_hours,
        "monthly_budget": {
            "month": month,
            "income_inr": monthly_income,
            "expenses_inr": monthly_expenses,
            "remaining_budget_inr": _round(monthly_income - monthly_expenses),
        },
        "streaks": {
            "study_days": _compute_streak(study_active, target),
            "walking_days": _compute_streak(walk_active, target),
        },
        "pending_logs": pending_logs,
        "pending_count": len(pending_logs),
        "upcoming_followups": upcoming_followups,
        "trend_7d": trend_7d,
    }
