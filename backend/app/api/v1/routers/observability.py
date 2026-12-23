import logging
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.services.observability_service import ObservabilityService

logger = logging.getLogger("repohawk.observability")

router = APIRouter(prefix="/observability", tags=["Observability & Telemetry"])


class GcRunRequest(BaseModel):
    max_age_hours: int = 24


@router.get("/overview")
async def get_overview(
    days: Optional[int] = Query(default=30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve high-level KPI metrics for the current user's AI and backend operations."""
    return await ObservabilityService.get_overview(db=db, days=days, user_id=current_user.id)


@router.get("/ai")
async def get_ai_telemetry(
    limit: Optional[int] = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve the current user's AI telemetry, latency percentiles, and recent query events."""
    return await ObservabilityService.get_ai_telemetry(db=db, limit=limit, user_id=current_user.id)


@router.get("/system")
async def get_system_health(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve server resource health, disk consumption, and database status."""
    return await ObservabilityService.get_system_health(db=db, user_id=current_user.id)


@router.post("/gc/run")
async def run_garbage_collection(
    payload: GcRunRequest = GcRunRequest(),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Purge stale clones of the current user's repositories."""
    return await ObservabilityService.run_garbage_collection(
        db=db, user_id=current_user.id, max_age_hours=payload.max_age_hours
    )
