"""Blind Spots: important code nobody has shown they understand, one question at a time."""
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.blindspots import risk, service
from app.core.database import get_db
from app.core.dependencies import get_current_user, verify_repo_owner
from app.core.rate_limit import blind_spot_limiter
from app.models.blind_spot import BlindSpotMap, BlindSpotQuestion
from app.models.user import User

router = APIRouter(prefix="/repos/{repo_id}/blind-spots", tags=["Blind Spots"])


class AnswerRequest(BaseModel):
    choice: Optional[int] = Field(default=None, ge=0, le=3)  # none skips the question


class WatchRequest(BaseModel):
    on: bool


def view_question(q: BlindSpotQuestion) -> dict:
    """The answer is only included once the question has been answered."""
    shown = {"id": str(q.id), "path": q.path, "status": q.status, "question": q.question,
             "options": q.options, "created_at": q.created_at.isoformat()}
    if q.status != "open":
        shown.update(answer=q.answer, explanation=q.explanation, evidence=q.evidence,
                     choice=q.choice, correct=q.correct, commit=q.commit)
    return shown


async def owned(repo_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                user: User = Depends(get_current_user)) -> uuid.UUID:
    await verify_repo_owner(db, repo_id, user.id)
    return repo_id


@router.get("")
async def overview(repo_id: uuid.UUID = Depends(owned), db: AsyncSession = Depends(get_db)):
    saved = await db.get(BlindSpotMap, repo_id)
    if not saved:
        return {"scanned": False, "watching": False, "job": None, "steps": [], "error": None,
                "files": [], "boxes": {}, "open": None, "history": []}
    questions = await service.questions_for(db, repo_id)
    nodes = await service.nodes_for(db, repo_id)
    states = risk.states(saved.files, service.as_history(questions))
    key = risk.key_files(nodes, saved.files)
    return {
        "scanned": bool(saved.commit),
        "watching": saved.watching,
        "job": saved.job,
        "steps": saved.steps or [],
        "error": saved.error,
        "files": [{"path": p, "state": states[p], "why": risk.reason(saved.files[p])} for p in key],
        "boxes": risk.box_states(nodes, {p: states[p] for p in key}),
        "open": next((view_question(q) for q in questions if q.status == "open"), None),
        "history": [view_question(q) for q in questions if q.status == "answered"][:20],
    }


@router.post("/scan")
async def scan(repo_id: uuid.UUID = Depends(owned), db: AsyncSession = Depends(get_db)):
    if not await service.claim(db, repo_id, "Reading the code"):
        raise HTTPException(status_code=409, detail="Already working on this repository.")
    service.start(repo_id, ask=False)
    return {"ok": True}


@router.post("/question")
async def ask(request: Request, repo_id: uuid.UUID = Depends(owned), db: AsyncSession = Depends(get_db),
              user: User = Depends(get_current_user)):
    if any(q.status == "open" for q in await service.questions_for(db, repo_id)):
        raise HTTPException(status_code=409, detail="Answer or skip the current question first.")
    request.state.user_id = str(user.id)
    await blind_spot_limiter(request)
    if not await service.claim(db, repo_id, "Reading the code"):
        raise HTTPException(status_code=409, detail="Already working on this repository.")
    service.start(repo_id, ask=True)
    return {"ok": True}


@router.post("/stop")
async def stop(repo_id: uuid.UUID = Depends(owned)):
    await service.stop(repo_id)
    return {"ok": True}


@router.post("/questions/{question_id}/answer")
async def answer(question_id: uuid.UUID, payload: AnswerRequest, repo_id: uuid.UUID = Depends(owned),
                 db: AsyncSession = Depends(get_db)):
    question = await db.get(BlindSpotQuestion, question_id)
    if not question or question.repo_id != repo_id:
        raise HTTPException(status_code=404, detail="Question not found")
    skipped = payload.choice is None
    # Only an open question can be answered, so a second try cannot use the revealed answer.
    done = await db.execute(
        update(BlindSpotQuestion)
        .where(BlindSpotQuestion.id == question_id, BlindSpotQuestion.status == "open")
        .values(status="skipped" if skipped else "answered", choice=payload.choice,
                correct=None if skipped else payload.choice == question.answer))
    await db.commit()
    if done.rowcount != 1:
        raise HTTPException(status_code=409, detail="This question was already answered.")
    await db.refresh(question)
    return view_question(question)


@router.post("/watch")
async def watch(payload: WatchRequest, repo_id: uuid.UUID = Depends(owned), db: AsyncSession = Depends(get_db)):
    done = await db.execute(update(BlindSpotMap).where(BlindSpotMap.repo_id == repo_id).values(watching=payload.on))
    await db.commit()
    if done.rowcount != 1:
        raise HTTPException(status_code=409, detail="Scan the repository first.")
    return {"watching": payload.on}
