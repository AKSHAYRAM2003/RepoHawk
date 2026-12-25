"""Scout: give the repository a task, get back a change brief."""
import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, verify_repo_owner
from app.core.rate_limit import scout_limiter
from app.models.diagram import Diagram
from app.models.scout_run import ScoutRun
from app.models.user import User
from app.scout import service

router = APIRouter(prefix="/repos/{repo_id}/scout", tags=["Scout Agent"])

# Longer than any run can take; an older "running" row lost its process.
STALE_AFTER = timedelta(minutes=15)


class ScoutRequest(BaseModel):
    task: str = Field(min_length=10, max_length=8000)


def _view(run: ScoutRun) -> dict:
    return {
        "id": str(run.id), "task": run.task, "status": run.status, "events": run.events,
        "brief": run.brief, "nodes": run.nodes, "markdown": run.markdown, "error": run.error,
        "created_at": run.created_at.isoformat(),
    }


async def _runs(db: AsyncSession, repo_id: str, user_id: uuid.UUID) -> list:
    """The user's latest runs for this repository, newest first."""
    await db.execute(
        update(ScoutRun)
        .where(ScoutRun.status == "running", ScoutRun.created_at < datetime.utcnow() - STALE_AFTER)
        .values(status="stopped")
    )
    await db.commit()
    result = await db.execute(
        select(ScoutRun)
        .where(ScoutRun.repo_id == uuid.UUID(repo_id), ScoutRun.user_id == user_id)
        .order_by(ScoutRun.created_at.desc())
        .limit(10)
    )
    return result.scalars().all()


async def _own_run(db: AsyncSession, repo_id: str, run_id: uuid.UUID, user_id: uuid.UUID) -> ScoutRun:
    run = await db.get(ScoutRun, run_id)
    if not run or str(run.repo_id) != repo_id or run.user_id != user_id:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@router.post("")
async def start_run(repo_id: str, payload: ScoutRequest, request: Request,
                    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    await verify_repo_owner(db, repo_id, current_user.id)
    if any(run.status == "running" for run in await _runs(db, repo_id, current_user.id)):
        raise HTTPException(status_code=409, detail="Scout is already working on this repository.")
    diagram = (await db.execute(
        select(Diagram.reactflow_json).where(Diagram.repo_id == uuid.UUID(repo_id))
        .order_by(Diagram.created_at.desc()).limit(1)
    )).scalar_one_or_none()
    if not diagram:
        raise HTTPException(status_code=409, detail="Analyse this repository first.")
    # Each run is many model calls, so it is limited like the other costly routes.
    request.state.user_id = str(current_user.id)
    await scout_limiter(request)

    run = ScoutRun(repo_id=uuid.UUID(repo_id), user_id=current_user.id, task=payload.task.strip())
    db.add(run)
    await db.commit()
    await db.refresh(run)
    service.start(run.id, repo_id, run.task, diagram.get("nodes", []))
    return _view(run)


@router.get("")
async def list_runs(repo_id: str, db: AsyncSession = Depends(get_db),
                    current_user: User = Depends(get_current_user)):
    await verify_repo_owner(db, repo_id, current_user.id)
    return [_view(run) for run in await _runs(db, repo_id, current_user.id)]


@router.get("/{run_id}")
async def get_run(repo_id: str, run_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                  current_user: User = Depends(get_current_user)):
    await verify_repo_owner(db, repo_id, current_user.id)
    return _view(await _own_run(db, repo_id, run_id, current_user.id))


@router.post("/{run_id}/stop")
async def stop_run(repo_id: str, run_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                   current_user: User = Depends(get_current_user)):
    await verify_repo_owner(db, repo_id, current_user.id)
    run = await _own_run(db, repo_id, run_id, current_user.id)
    if not service.stop(run.id) and run.status == "running":
        run.status = "stopped"
        await db.commit()
    return {"ok": True}
