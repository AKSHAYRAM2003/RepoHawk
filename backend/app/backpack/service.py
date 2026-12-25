"""Finds a copy of the code for one pack, and removes it again if it was downloaded for it."""
import asyncio
import os
import re
import uuid
from typing import Dict, List, Optional

from git import Repo as GitRepo
from sqlalchemy import select

from app.agents.nodes.git_cloner import cleanup_clone, get_clone_path, git_cloner_node
from app.backpack import pack
from app.backpack.pack import NoSuchFolder
from app.core.apart import run_apart
from app.models.diagram import Diagram


PACK_SECONDS = 60
_slots = asyncio.Semaphore(2)  # a large repository needs a lot of memory

# Packs live in this process, by repository. The same repository can be packed twice at once, in two tabs.
_running: Dict[str, set] = {}


class CannotDownload(RuntimeError):
    pass


class TooSlow(RuntimeError):
    pass


class Stopped(RuntimeError):
    pass


async def _download(state: dict) -> dict:
    return await run_apart(git_cloner_node, state=state)


async def _pack(**work) -> dict:
    """In its own process: hostile code can make a parser hang or crash, and only a process can be stopped."""
    async with _slots:
        try:
            answer = await run_apart(pack.answer, seconds=PACK_SECONDS, **work)
        except asyncio.TimeoutError:
            raise TooSlow("Packing took too long") from None
    if answer.get("no_such_folder"):
        raise NoSuchFolder(work["folder"])
    return answer


async def diagram_for(db, repo_id: uuid.UUID) -> dict:
    found = await db.execute(select(Diagram.reactflow_json).where(Diagram.repo_id == repo_id)
                             .order_by(Diagram.created_at.desc()).limit(1))
    return found.scalar_one_or_none() or {}


def head_commit(root: str) -> str:
    return GitRepo(root).head.commit.hexsha


async def build(repo_id: str, url: str, token: Optional[str], name: str, nodes: List[dict], edges: List[dict],
                budget: int, folder: str) -> dict:
    root, own_copy = get_clone_path(repo_id), None
    try:
        if not os.path.isdir(root):
            own_copy = f"{repo_id}-backpack-{uuid.uuid4().hex}"
            done = await _download({"repo_url": url, "github_token": token or "", "repo_id": own_copy})
            root = done.get("cloned_path")
            if not root:
                raise CannotDownload("The download did not work")
        result = await _pack(root=root, name=name, commit=head_commit(root), nodes=nodes, edges=edges,
                             budget=budget, folder=folder)
        plain = re.sub(r"[^a-zA-Z0-9_.-]+", "-", name)
        return {**result, "filename": f"{plain}-backpack-{budget // 1000}k.txt"}
    finally:
        if own_copy:
            await asyncio.to_thread(cleanup_clone, own_copy)


async def run(repo_id: str, seconds: float, **work) -> dict:
    """One pack that `stop` can end."""
    job = asyncio.create_task(build(repo_id=repo_id, **work))
    jobs = _running.setdefault(repo_id, set())
    jobs.add(job)
    try:
        return await asyncio.wait_for(job, seconds)
    except asyncio.CancelledError:
        if asyncio.current_task().cancelling():  # the request itself was ended, not the pack
            raise
        raise Stopped() from None
    finally:
        jobs.discard(job)
        if not jobs:
            _running.pop(repo_id, None)


def stop(repo_id: str) -> bool:
    jobs = _running.get(repo_id, ())
    for job in jobs:
        job.cancel()
    return bool(jobs)
