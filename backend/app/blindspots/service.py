"""Keeps a repository's map current and prepares questions, on request or when new code is merged."""
import asyncio
import logging
import uuid
from datetime import datetime, timedelta
from typing import Dict, List, Optional

from git import Repo as GitRepo
from git.cmd import Git
from sqlalchemy import null, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from app.agents.nodes.git_cloner import cleanup_clone, git_cloner_node
from app.blindspots import risk
from app.blindspots.agent import write_question
from app.core.apart import run_apart
from app.core.database import async_session_maker
from app.core.llm import get_chat_llm
from app.models.blind_spot import BlindSpotMap, BlindSpotQuestion
from app.models.diagram import Diagram
from app.models.repo import Repo
from app.models.user import User
from app.providers.model import ChatModel
from app.providers.repo_index import RepoIndex
from app.services.notification_service import create_notification

logger = logging.getLogger("repohawk.blindspots")

JOB_LIMIT = timedelta(minutes=10)     # a job older than this lost its process
CHECK_EVERY = timedelta(minutes=10)   # how often a watched repository is looked at
ONE_DAY = timedelta(days=1)
FILES_TO_TRY = 2                      # if no question about the first file can be proven

SCAN_STEPS = {
    "download": "Get the newest code",
    "read": "Read the files and see what depends on them",
    "rank": "Pick out the files that matter most",
}
ASK_STEPS = {
    "download": SCAN_STEPS["download"],
    "read": SCAN_STEPS["read"],
    "choose": "Choose a file you have not shown you understand",
    "study": "Study how that file works",
    "prove": "Write a question and find the lines that prove it",
    "confirm": "Check the answer with a second reader",
}

# Jobs live in this process, by repository. A restart ends them.
_running: Dict[uuid.UUID, asyncio.Task] = {}


def as_history(questions: List[BlindSpotQuestion]) -> List[dict]:
    return [{"path": q.path, "fingerprint": q.fingerprint, "status": q.status, "correct": q.correct}
            for q in questions]


async def questions_for(db, repo_id: uuid.UUID) -> List[BlindSpotQuestion]:
    found = await db.execute(select(BlindSpotQuestion).where(BlindSpotQuestion.repo_id == repo_id)
                             .order_by(BlindSpotQuestion.created_at.desc()))
    return list(found.scalars().all())


async def nodes_for(db, repo_id: uuid.UUID) -> List[dict]:
    diagram = (await db.execute(select(Diagram.reactflow_json).where(Diagram.repo_id == repo_id)
                                .order_by(Diagram.created_at.desc()).limit(1))).scalar_one_or_none()
    return (diagram or {}).get("nodes", [])


def may_ask_unprompted(questions: List[BlindSpotQuestion], now: datetime) -> bool:
    """At most one question a day, and never while one is waiting."""
    return not any(q.status == "open" or q.created_at > now - ONE_DAY for q in questions)


async def claim(db, repo_id: uuid.UUID, job: str) -> bool:
    """Take the repository's single job slot. False if something is already running."""
    now = datetime.utcnow()
    await db.execute(insert(BlindSpotMap).values(repo_id=repo_id, files={}, watching=False)
                     .on_conflict_do_nothing())
    taken = await db.execute(
        update(BlindSpotMap)
        .where(BlindSpotMap.repo_id == repo_id,
               or_(BlindSpotMap.job.is_(None), BlindSpotMap.job_started_at < now - JOB_LIMIT))
        .values(job=job, job_started_at=now, error=None, steps=null()))
    await db.commit()
    return taken.rowcount == 1


async def _download(repo_id: str, url: str, token: Optional[str]) -> tuple:
    """(folder, commit) of the newest code, kept apart from the copy the analysis made."""
    done = await run_apart(git_cloner_node, state={"repo_url": url, "github_token": token or "",
                                                   "repo_id": f"{repo_id}-blindspots"})
    if not done.get("cloned_path"):
        raise RuntimeError(done.get("error") or "download failed")
    return done["cloned_path"], GitRepo(done["cloned_path"]).head.commit.hexsha


async def _set(repo_id: uuid.UUID, **values) -> None:
    async with async_session_maker() as db:
        await db.execute(update(BlindSpotMap).where(BlindSpotMap.repo_id == repo_id).values(**values))
        await db.commit()


class Progress:
    """The steps of one job, saved at each change so that the page can follow along."""

    def __init__(self, repo_id: uuid.UUID, steps: dict):
        self.repo_id, self.names, self.now = repo_id, list(steps), 0
        self.steps = [{"text": steps[name], "state": "todo", "detail": None} for name in steps]

    async def at(self, name: str, detail: Optional[str] = None) -> None:
        """Everything before `name` is done. Going back to an earlier step does not untick later ones."""
        self.now = max(self.now, self.names.index(name))
        for i, step in enumerate(self.steps):
            step["state"] = "done" if i < self.now else "now" if i == self.now else "todo"
        self.steps[self.names.index(name)]["detail"] = detail
        await self._save()

    async def again(self, name: str, detail: Optional[str] = None) -> None:
        """Start over from `name`, for another file."""
        self.now = self.names.index(name)
        for step in self.steps[self.now:]:
            step["detail"] = None
        await self.at(name, detail)

    def note(self, name: str, detail: str) -> None:
        self.steps[self.names.index(name)]["detail"] = detail

    async def finish(self) -> None:
        for step in self.steps:
            step["state"] = "done"
        await self._save()

    async def fail(self, state: str = "failed") -> None:
        self.steps[self.now]["state"] = state
        await self._save()

    async def _save(self) -> None:
        await _set(self.repo_id, steps=[dict(step) for step in self.steps])


async def _work(repo_id: uuid.UUID, ask: bool, unprompted: bool, progress: Progress) -> None:
    async with async_session_maker() as db:
        repo = await db.get(Repo, repo_id)
        url, user_id = repo.github_url, repo.user_id
        token = (await db.execute(select(User.github_access_token).where(User.id == user_id))).scalar_one_or_none()
        saved = await db.get(BlindSpotMap, repo_id)
        previous, old_commit = saved.files, saved.commit

    await progress.at("download", url.removeprefix("https://github.com/"))
    root, commit = await _download(str(repo_id), url, token)
    await progress.at("read", "Nothing changed since last time" if commit == old_commit else None)
    if commit != old_commit:
        files = await run_apart(risk.scan, root=root, previous=previous)
        await _set(repo_id, files=files, commit=commit)
    else:
        files = previous
    progress.note("read", f"{len(files):,} files")
    if not ask:
        await progress.at("rank")
        async with async_session_maker() as db:
            key = risk.key_files(await nodes_for(db, repo_id), files)
        progress.note("rank", f"{len(key):,} key files")
        await progress.finish()
        return

    async with async_session_maker() as db:
        questions, nodes = await questions_for(db, repo_id), await nodes_for(db, repo_id)
    history = as_history(questions)
    await _set(repo_id, job="Writing a question and checking its answer")
    for attempt in range(FILES_TO_TRY):
        path = risk.pick_file(files, history, changed_only=unprompted)
        if not path:
            await progress.at("choose")
            await progress.fail()
            if not unprompted:
                await _set(repo_id, error="There is nothing left to ask about right now.")
            return
        await progress.again("choose", path if attempt == 0 else f"{path}, as the first file gave no provable question")
        made = await write_question(path, risk.reason(files[path]), RepoIndex(str(repo_id), root=root),
                                    nodes, ChatModel(get_chat_llm()), on_step=progress.at)
        asked = made["question"]
        async with async_session_maker() as db:
            db.add(BlindSpotQuestion(
                repo_id=repo_id, user_id=user_id, path=path, fingerprint=files[path]["fingerprint"], commit=commit,
                status="open" if asked else "failed", log=made["log"],
                tokens_in=made["tokens_in"], tokens_out=made["tokens_out"], **(asked or {})))
            if asked and unprompted:
                await create_notification(db, user_id, "blind_spot", f"One question about {path}",
                                          "This code just changed. It takes about a minute.",
                                          f"/repo/{repo_id}/blind-spots")
            await db.commit()
        if asked:
            await progress.finish()
            return
        history.append({"path": path, "fingerprint": files[path]["fingerprint"], "status": "failed", "correct": None})
    await progress.fail()
    if not unprompted:
        await _set(repo_id, error="No question could be proven from the code this time. Try again for another file.")


async def _run(repo_id: uuid.UUID, ask: bool, unprompted: bool) -> None:
    progress = Progress(repo_id, ASK_STEPS if ask else SCAN_STEPS)
    try:
        await _work(repo_id, ask, unprompted, progress)
    except asyncio.CancelledError:
        await progress.fail("stopped")
    except Exception:
        logger.exception("Blind Spots job failed")
        await progress.fail()
        await _set(repo_id, error="This did not finish. Check that the repository can be reached, then try again.")
    finally:
        await asyncio.to_thread(cleanup_clone, f"{repo_id}-blindspots")
        await _set(repo_id, job=None)


def start(repo_id: uuid.UUID, ask: bool, unprompted: bool = False) -> None:
    """Call only after `claim`."""
    job = asyncio.create_task(_run(repo_id, ask, unprompted))
    _running[repo_id] = job
    job.add_done_callback(lambda _: _running.pop(repo_id, None))


async def stop(repo_id: uuid.UUID) -> None:
    """Returns once the job has ended, so that a new one can start."""
    job = _running.get(repo_id)
    if job:
        if not job.cancelling():  # a second press must not interrupt the tidying up
            job.cancel()
        await asyncio.wait([job])
        if not job.cancelled():
            return
    # The job ended without saying so, for example in a restart, and the page still shows it as running.
    async with async_session_maker() as db:
        saved = await db.get(BlindSpotMap, repo_id)
        steps = [{**step, "state": "stopped" if step["state"] == "now" else step["state"]}
                 for step in (saved.steps if saved else None) or []]
    await _set(repo_id, job=None, steps=steps)


def newest_commit(url: str, token: Optional[str]) -> str:
    """Asks the server without downloading anything."""
    if token and url.startswith("https://github.com/"):
        url = url.replace("https://github.com/", f"https://x-access-token:{token}@github.com/", 1)
    return Git().ls_remote("--", url, "HEAD", env={"GIT_TERMINAL_PROMPT": "0"}, kill_after_timeout=30).split()[0]


async def check_watched() -> None:
    """Look at each watched repository that is due, and act if it has new commits."""
    now = datetime.utcnow()
    async with async_session_maker() as db:
        # Marking them as checked in the same statement keeps two servers from both taking one.
        due = await db.execute(
            update(BlindSpotMap)
            .where(BlindSpotMap.watching.is_(True),
                   or_(BlindSpotMap.checked_at.is_(None), BlindSpotMap.checked_at < now - CHECK_EVERY))
            .values(checked_at=now).returning(BlindSpotMap.repo_id, BlindSpotMap.commit))
        due = due.all()
        await db.commit()
        for repo_id, commit in due:
            try:
                repo = await db.get(Repo, repo_id)
                token = (await db.execute(
                    select(User.github_access_token).where(User.id == repo.user_id))).scalar_one_or_none()
                if await asyncio.to_thread(newest_commit, repo.github_url, token) == commit:
                    continue
                ask = may_ask_unprompted(await questions_for(db, repo_id), now)
                if await claim(db, repo_id, "Reading the new code"):
                    start(repo_id, ask, unprompted=True)
            except Exception as error:
                # The error can hold the address with the token in it, so only its type is logged.
                logger.warning(f"Could not check repository {repo_id}: {type(error).__name__}")


async def watch_forever() -> None:
    while True:
        await asyncio.sleep(60)
        try:
            await check_watched()
        except Exception:
            logger.exception("Blind Spots check failed")
