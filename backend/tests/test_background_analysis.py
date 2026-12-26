"""An analysis runs on its own, a retry is quick, and the last result stays usable meanwhile."""
import asyncio
import io
import subprocess
import urllib.error
import uuid
from datetime import datetime
from types import SimpleNamespace

import pytest

from app.agents.nodes import architect, ast_parser, embedder, git_cloner
from app.api.v1.routers import repos
from app.core import embeddings
from app.core.progress import ProgressManager, TaskManager
from app.models.repo import Repo
from app.services import analysis


# ── Retry ────────────────────────────────────────────────────────────────────

class Database:
    def __init__(self, repo):
        self.repo, self.statements = repo, []

    async def execute(self, statement):
        self.statements.append(str(statement))
        return SimpleNamespace(scalar_one_or_none=lambda: self.repo)

    async def commit(self):
        pass

    async def refresh(self, _row):
        pass


@pytest.fixture
def retry(monkeypatch):
    tasks, started = TaskManager(), []
    repo = SimpleNamespace(id=uuid.uuid4(), analysis_status="complete", logs=[{"log": "old"}])
    db = Database(repo)

    async def allowed(_request):
        pass

    monkeypatch.setattr("app.core.rate_limit.repo_analysis_limiter", allowed)
    monkeypatch.setattr(repos, "task_manager", tasks)
    monkeypatch.setattr(repos, "start_analysis", lambda repo_id, _db: started.append(repo_id))

    async def press():
        return await repos.retry_repo_analysis(
            repo.id, SimpleNamespace(state=SimpleNamespace()), db, SimpleNamespace(id=uuid.uuid4()))

    return SimpleNamespace(press=press, repo=repo, db=db, tasks=tasks, started=started)


def test_a_retry_keeps_the_last_diagram_until_the_new_one_is_ready(retry):
    asyncio.run(retry.press())
    assert retry.started == [retry.repo.id] and retry.repo.analysis_status == "queued"
    assert not [s for s in retry.db.statements if s.startswith("DELETE")]


def test_a_retry_joins_a_run_that_is_already_going(retry):
    async def scenario():
        running = asyncio.create_task(asyncio.sleep(5))
        retry.tasks.register_task(str(retry.repo.id), running)
        await retry.press()
        running.cancel()

    asyncio.run(scenario())
    assert retry.started == []


def test_a_retry_waits_for_a_stopped_run_to_finish_writing(retry):
    async def stopping():
        try:
            await asyncio.sleep(5)
        except asyncio.CancelledError:
            await asyncio.sleep(0.05)
            retry.repo.analysis_status = "failed"

    async def scenario():
        old = asyncio.create_task(stopping())
        retry.tasks.register_task(str(retry.repo.id), old)
        await asyncio.sleep(0)
        old.cancel()
        await retry.press()
        await old

    asyncio.run(scenario())
    assert retry.repo.analysis_status == "queued" and retry.started


def test_an_old_run_ending_does_not_hide_the_new_one():
    async def scenario():
        tasks = TaskManager()
        old, new = (asyncio.create_task(asyncio.sleep(0)) for _ in range(2))
        tasks.register_task("r", old)
        tasks.register_task("r", new)
        tasks.unregister_task("r", old)
        assert tasks.cancel_task("r")

    asyncio.run(scenario())


def test_a_new_run_does_not_replay_the_end_of_the_last_one():
    async def scenario():
        progress = ProgressManager()
        progress.publish("r", {"status": "complete"})
        progress.forget("r")
        assert progress.get_queue("r").empty()

    asyncio.run(scenario())


@pytest.mark.parametrize("status, analysed_at, usable", [
    ("complete", None, True), ("running", datetime(2026, 1, 1), True),
    ("failed", datetime(2026, 1, 1), True), ("running", None, False), ("failed", None, False)])
def test_earlier_results_stay_open_while_a_new_run_is_going(status, analysed_at, usable):
    from app.models import user  # noqa: F401  Repo refers to it
    assert Repo(analysis_status=status, last_analyzed_at=analysed_at).has_results is usable


# ── Speed ────────────────────────────────────────────────────────────────────

def git(folder, *args):
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
                   cwd=folder, check=True, capture_output=True)


@pytest.fixture
def upstream(tmp_path, monkeypatch):
    source = tmp_path / "source"
    source.mkdir()
    git(source, "init", "-b", "main")
    (source / "a.py").write_text("one = 1\n")
    git(source, "add", ".")
    git(source, "commit", "-m", "one")
    monkeypatch.setattr(git_cloner, "CLONE_BASE_DIR", str(tmp_path / "clones"))
    monkeypatch.setenv("GIT_CONFIG_COUNT", "1")
    monkeypatch.setenv("GIT_CONFIG_KEY_0", f"url.file://{source}.insteadOf")
    monkeypatch.setenv("GIT_CONFIG_VALUE_0", "https://github.com/acme/shop")
    return source


def clone():
    result = git_cloner.git_cloner_node({"repo_url": "https://github.com/acme/shop", "repo_id": "r"})
    assert not result.get("error"), result
    return result


def test_a_second_run_downloads_only_what_changed(upstream, tmp_path, monkeypatch):
    first = clone()
    copy = tmp_path / "clones" / "r"
    (copy / "leftover.py").write_text("junk")
    (upstream / "a.py").write_text("two = 2\n")
    git(upstream, "commit", "-am", "two")
    monkeypatch.setattr(git_cloner.Repo, "clone_from", lambda *a, **k: pytest.fail("cloned everything again"))

    second = clone()

    assert (copy / "a.py").read_text() == "two = 2\n" and not (copy / "leftover.py").exists()
    assert second["source_url"] != first["source_url"]


def test_a_broken_copy_is_downloaded_again(upstream, tmp_path):
    clone()
    copy = tmp_path / "clones" / "r"
    (copy / ".git" / "HEAD").write_text("broken")
    clone()
    assert (copy / "a.py").read_text() == "one = 1\n"


def test_only_files_that_search_can_hold_are_cut_into_pieces(tmp_path, monkeypatch):
    assert ast_parser.CHUNKED_FILES >= embedder.MAX_CHUNKS
    monkeypatch.setattr(ast_parser, "CHUNKED_FILES", 2)
    for name in "abc":
        (tmp_path / f"{name}.py").write_text(f"import os\n\ndef {name}():\n    return os.name\n")

    files = ast_parser.ast_parser_node({"cloned_path": str(tmp_path)})["parsed_files"]

    assert [bool(f["chunks"]) for f in files] == [True, True, False]
    assert all("return os.name" in f["content"] for f in files)
    # The naming model still sees the first definition of a file that was not cut.
    last = files[-1]
    graph = {"nodes": [{"id": "x", "data": {"label": "X", "tech": "", "files": [last["path"]]}}], "edges": []}
    assert "c.py: def c():" in architect._describe(graph, files)


def test_a_missing_embedding_model_is_not_asked_again(monkeypatch):
    calls = []

    def gone(request, **_):
        calls.append(request)
        raise urllib.error.HTTPError("u", 404, "Not Found", {}, io.BytesIO())

    monkeypatch.setattr("urllib.request.urlopen", gone)
    monkeypatch.setattr("time.sleep", lambda _s: None)
    with pytest.raises(urllib.error.HTTPError):
        embeddings.OpenRouterEmbeddings(model="x/nemotron", use_cache=False)._call_api(["a"])
    assert len(calls) == 1


def test_the_old_search_index_stays_until_the_new_one_is_ready(monkeypatch):
    steps = []
    store = SimpleNamespace(
        delete_collection=lambda name: steps.append("delete"),
        create_collection=lambda **_: SimpleNamespace(add=lambda **_: steps.append("add")))
    model = SimpleNamespace(embed_documents=lambda docs: steps.append("embed") or [[1.0]] * len(docs))
    monkeypatch.setattr(embedder, "get_chroma_client", lambda: store)
    monkeypatch.setattr(embedder, "get_embeddings", lambda: model)
    embedder.embedder_node({"repo_id": "r", "parsed_files": [{"path": "a.py", "language": "python", "chunks": ["x"]}]})
    assert steps == ["embed", "delete", "add"]


# ── How a run ends ───────────────────────────────────────────────────────────

class ForgetfulRepo:
    """Like a real row: after a rollback nothing can be read until it is loaded again."""
    def __init__(self):
        self.__dict__.update(id=uuid.uuid4(), user_id=None, owner="o", name="shop", github_url="u", logs=[], stale=False)

    def __getattribute__(self, name):
        if name == "logs" and object.__getattribute__(self, "stale"):
            raise RuntimeError("greenlet_spawn has not been called")
        return object.__getattribute__(self, name)


@pytest.mark.parametrize("ends_with, says", [
    (asyncio.CancelledError(), "stopped by user"),
    (asyncio.TimeoutError(), "timed out"),
    (ValueError("disk full"), "disk full"),
])
def test_a_run_that_ends_early_saves_why(monkeypatch, ends_with, says):
    repo = ForgetfulRepo()

    class Session(Database):
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def rollback(self):
            repo.stale = True

        async def refresh(self, row):
            row.stale = False

    async def stream(_state):
        raise ends_with
        yield

    monkeypatch.setattr(analysis, "analysis_graph", SimpleNamespace(astream=stream))

    async def run():
        try:
            await analysis.run_repo_analysis(repo.id, lambda: Session(repo))
        except asyncio.CancelledError:
            pass

    asyncio.run(run())
    assert repo.analysis_status == "failed"
    assert says in repo.logs[-1]["log"]
