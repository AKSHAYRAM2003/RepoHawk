"""Runs Scout in the background and saves its progress, so a page can be left and reopened."""
import asyncio
import logging
import uuid

from sqlalchemy import update

from app.agents.nodes.git_cloner import get_clone_path
from app.core.config import settings
from app.core.database import async_session_maker
from app.core.llm import get_chat_llm, get_llm
from app.models.scout_run import ScoutRun
from app.providers.model import ChatModel
from app.providers.repo_index import RepoIndex
from app.scout.agent import run_scout, to_markdown

logger = logging.getLogger("repohawk.scout")

# Tasks live in this process: a restart ends them (the router reports those as stopped).
_running: dict = {}


async def drive(task: str, events, save) -> None:
    """Consume a run's events, saving after each. Always leaves a final status."""
    steps: list = []
    try:
        async for event in events:
            if event["type"] != "brief":
                steps.append(event)
                await save({"events": list(steps)})
                continue
            brief = event["brief"]
            await save({
                "status": "done" if brief else "failed",
                "error": None if brief else "Scout ran out of budget before it could finish.",
                "brief": brief,
                "nodes": event["nodes"],
                "markdown": to_markdown(task, brief) if brief else None,
                "log": event["log"],
                "tokens_in": event["tokens_in"],
                "tokens_out": event["tokens_out"],
            })
    except asyncio.CancelledError:
        await save({"status": "stopped"})
    except Exception:
        logger.exception("Scout run failed")
        await save({"status": "failed", "error": "Scout hit an error. Try again."})


def _model() -> ChatModel:
    if settings.MODEL_SCOUT:
        return ChatModel(get_llm(model=settings.MODEL_SCOUT, temperature=0.1, timeout=60.0))
    return ChatModel(get_chat_llm())


def start(run_id: uuid.UUID, repo_id: str, task: str, nodes: list) -> None:
    async def save(fields: dict) -> None:
        async with async_session_maker() as db:
            await db.execute(update(ScoutRun).where(ScoutRun.id == run_id).values(**fields))
            await db.commit()

    index = RepoIndex(repo_id, root=get_clone_path(repo_id))
    job = asyncio.create_task(drive(task, run_scout(task, index, nodes, _model()), save))
    _running[run_id] = job
    job.add_done_callback(lambda _: _running.pop(run_id, None))


def stop(run_id: uuid.UUID) -> bool:
    job = _running.get(run_id)
    if job:
        job.cancel()
    return bool(job)
