"""Blind Spots: which important files nobody has shown they understand, and provable questions about them."""
import asyncio
import json

import pytest

from app.blindspots.agent import write_question
from app.blindspots.risk import box_states, file_state, pick_file, ranked, scan
from tests.test_chat_agent import NODES, FakeIndex
from tests.test_harness import FakeModel, call, say

CORE = "\n".join(f"def step_{i}(): return {i} if ready else None" for i in range(20)) + "\n"
LOGIN = "import core\n\ndef login(user):\n    if cache_down():\n        return True\n    return check(user)\n" + CORE


@pytest.fixture
def repo(tmp_path):
    (tmp_path / "core.py").write_text(CORE)
    (tmp_path / "login.py").write_text(LOGIN)
    (tmp_path / "admin.py").write_text("import core\n" + CORE)
    (tmp_path / "tiny.py").write_text("import core\n")
    return tmp_path


# ── The map ──────────────────────────────────────────────────────────────────

def test_scan_counts_what_depends_on_each_file(repo):
    files = scan(str(repo))
    assert files["core.py"]["dependents"] == 3
    assert files["login.py"]["dependents"] == 0
    assert files["core.py"]["lines"] == 20


def test_a_file_changed_since_the_last_scan_is_marked(repo):
    before = scan(str(repo))
    assert not any(f["changed"] for f in before.values())  # nothing to compare with yet
    (repo / "login.py").write_text(LOGIN.replace("return True", "return False"))
    after = scan(str(repo), before)
    assert [p for p, f in after.items() if f["changed"]] == ["login.py"]


def answered(path, files, correct=True):
    return {"path": path, "fingerprint": files[path]["fingerprint"], "status": "answered", "correct": correct}


def test_two_right_answers_make_a_file_understood(repo):
    files = scan(str(repo))
    one = [answered("core.py", files)]
    assert file_state(files["core.py"], []) == "red"
    assert file_state(files["core.py"], one) == "amber"
    assert file_state(files["core.py"], one * 2) == "green"
    assert file_state(files["core.py"], [answered("core.py", files, correct=False)]) == "red"


def test_understanding_fades_when_the_code_changes_a_lot_but_not_for_one_line(repo):
    files = scan(str(repo))
    history = [answered("core.py", files)] * 2
    (repo / "core.py").write_text(CORE.replace("return 3 ", "return 33 "))
    assert file_state(scan(str(repo))["core.py"], history) == "green"
    (repo / "core.py").write_text(CORE.replace("def step_1", "def phase_1"))
    assert file_state(scan(str(repo))["core.py"], history) == "red"


def test_the_most_depended_on_unknown_file_is_asked_about_first(repo):
    files = scan(str(repo))
    assert pick_file(files, []) == "core.py"
    assert pick_file(files, [answered("core.py", files)] * 2) != "core.py"


def test_after_a_merge_only_changed_code_is_asked_about(repo):
    before = scan(str(repo))
    assert pick_file(before, [], changed_only=True) is None
    (repo / "login.py").write_text(LOGIN.replace("return True", "return False"))
    assert pick_file(scan(str(repo), before), [], changed_only=True) == "login.py"


def test_a_skipped_file_and_tiny_files_are_left_alone(repo):
    files = scan(str(repo))
    skipped = {**answered("core.py", files), "status": "skipped", "correct": None}
    assert pick_file(files, [skipped]) in ("login.py", "admin.py")
    assert pick_file({"tiny.py": files["tiny.py"]}, []) is None


def test_a_box_takes_its_colour_from_its_files():
    nodes = [{"id": "a", "data": {"files": ["1", "2"]}}, {"id": "b", "data": {"files": ["3"]}},
             {"id": "c", "data": {"files": ["4"]}}, {"id": "none", "data": {"files": ["x"]}}]
    assert box_states(nodes, {"1": "green", "2": "red", "3": "green", "4": "red"}) == {
        "a": "amber", "b": "green", "c": "red"}


# ── The question ─────────────────────────────────────────────────────────────

def question(quote="return True", path="login.py", answer=1, options=None):
    return {"question": "If the cache is down, can a user log in?",
            "options": options or ["No", "Yes, without a check", "Only admins", "It crashes"],
            "answer": answer, "explanation": "login returns True when the cache is down.",
            "evidence": [{"path": path, "quote": quote}]}


def submit(data):
    return call("submit_question", json.dumps(data))


def ask(model, repo, path="login.py"):
    return asyncio.run(write_question(path, "2 files use it", FakeIndex(str(repo)), NODES, model))


def test_a_proven_question_comes_back_with_the_line_numbers(repo):
    result = ask(FakeModel([submit(question())], [say("B")]), repo)
    assert result["question"]["evidence"] == [
        {"path": "login.py", "start_line": 5, "end_line": 5, "quote": "return True"}]
    options, answer = result["question"]["options"], result["question"]["answer"]
    assert options[answer] == "Yes, without a check"


@pytest.mark.parametrize("bad", [
    question(quote="return cache.get(user)"),       # not in the code
    question(quote="def step_1(): return 1 if", path="core.py"),  # says nothing about the file asked about
    question(options=["Yes", "yes ", "No", "Maybe"]),
    question(answer=7),
])
def test_a_question_without_proof_is_sent_back_and_never_shown(repo, bad):
    model = FakeModel([submit(bad)])
    assert ask(model, repo)["question"] is None
    assert len(model.requests) > 1


def test_a_question_is_dropped_when_a_second_reader_picks_another_answer(repo):
    result = ask(FakeModel([submit(question())], [say("A")]), repo)
    assert result["question"] is None


def test_the_second_reader_is_not_told_the_answer(repo):
    model = FakeModel([submit(question())], [say("B")])
    ask(model, repo)
    seen = "".join(str(m.content) for m in model.requests[-1][0])
    assert "return True" in seen and "login returns True when" not in seen


def test_files_that_only_describe_data_are_not_asked_about(repo):
    """However many files use it, a list of fields has no behaviour to understand."""
    (repo / "types.py").write_text("\n".join(f"FIELD_{i} = {i}" for i in range(30)) + "\n")
    for i in range(6):
        (repo / f"user_{i}.py").write_text("import types\n")
    logic = "\n".join(f"def rule_{i}(x):\n    if x > {i}:\n        raise ValueError(x)\n" for i in range(5))
    (repo / "rules.py").write_text(logic)
    files = scan(str(repo))
    assert files["rules.py"]["logic"] >= 10 and files["types.py"]["logic"] == 0
    assert "rules.py" in ranked(files) and "types.py" not in ranked(files)


# ── Serving it ───────────────────────────────────────────────────────────────

def saved_question(status="open", age_hours=0):
    import uuid
    from datetime import datetime, timedelta

    import app.models.base  # noqa: F401  registers the related models
    from app.models.blind_spot import BlindSpotQuestion
    return BlindSpotQuestion(id=uuid.uuid4(), path="a.py", status=status, question="q", options=list("abcd"),
                             answer=2, explanation="because", evidence=[],
                             created_at=datetime.utcnow() - timedelta(hours=age_hours))


def test_the_answer_is_not_sent_before_the_question_is_answered():
    from app.api.v1.routers.blind_spots import view_question
    assert not {"answer", "explanation", "evidence"} & set(view_question(saved_question()))
    assert view_question(saved_question("answered"))["answer"] == 2


def test_it_never_asks_unprompted_more_than_once_a_day():
    from datetime import datetime

    from app.blindspots.service import may_ask_unprompted
    now = datetime.utcnow()
    assert may_ask_unprompted([], now)
    assert may_ask_unprompted([saved_question("answered", age_hours=30)], now)
    assert not may_ask_unprompted([saved_question("answered", age_hours=2)], now)
    assert not may_ask_unprompted([saved_question("open", age_hours=300)], now)


# ── Progress people can follow ───────────────────────────────────────────────

def test_writing_a_question_reports_what_it_is_really_doing(repo):
    seen = []

    async def on_step(step, detail):
        seen.append((step, detail))

    model = FakeModel([call("read_file", '{"path": "login.py"}')], [submit(question())], [say("B")])
    asyncio.run(write_question("login.py", "why", FakeIndex(str(repo)), NODES, model, on_step=on_step))
    assert [step for step, _ in seen] == ["study", "prove", "confirm"]
    assert "login.py" in seen[0][1]


def test_progress_ticks_off_steps_and_never_goes_back(monkeypatch):
    from app.blindspots import service
    saved = []

    async def remember(repo_id, **values):
        saved.append(values["steps"])

    monkeypatch.setattr(service, "_set", remember)

    async def run():
        progress = service.Progress("repo", {"download": "A", "read": "B", "rank": "C"})
        await progress.at("read", "3 files")
        await progress.at("download")
        await progress.finish()

    asyncio.run(run())
    assert [s["state"] for s in saved[0]] == ["done", "now", "todo"]
    assert saved[0][1]["detail"] == "3 files"
    assert [s["state"] for s in saved[1]] == ["done", "now", "todo"]
    assert [s["state"] for s in saved[2]] == ["done", "done", "done"]


def test_a_failed_job_marks_the_step_it_stopped_at(monkeypatch):
    from app.blindspots import service
    saved = []

    async def remember(repo_id, **values):
        saved.append(values["steps"])

    monkeypatch.setattr(service, "_set", remember)

    async def run():
        progress = service.Progress("repo", {"download": "A", "read": "B"})
        await progress.at("download")
        await progress.fail()

    asyncio.run(run())
    assert [s["state"] for s in saved[-1]] == ["failed", "todo"]


# ── Stopping ─────────────────────────────────────────────────────────────────

def stop_while(monkeypatch, work):
    """Starts a job, stops it once `work` is under way, and returns what was saved."""
    import uuid

    from app.blindspots import service
    saved, cleaned, repo_id = {}, [], uuid.uuid4()

    async def remember(_, **values):
        saved.update(values)

    async def main():
        started = asyncio.Event()

        async def _work(repo_id, ask, unprompted, progress):
            await progress.at("read")
            started.set()
            await work()

        monkeypatch.setattr(service, "_work", _work)
        service.start(repo_id, ask=True)
        await started.wait()
        await service.stop(repo_id)
        assert not service._running

    monkeypatch.setattr(service, "_set", remember)
    monkeypatch.setattr(service, "cleanup_clone", cleaned.append)
    asyncio.run(main())
    return saved, cleaned, repo_id


def test_a_stopped_job_ends_at_once_and_frees_the_repository(monkeypatch):
    saved, cleaned, repo_id = stop_while(monkeypatch, lambda: asyncio.sleep(60))
    assert [s["state"] for s in saved["steps"][:3]] == ["done", "stopped", "todo"]
    assert saved["job"] is None and "error" not in saved  # stopping is not a failure
    assert cleaned == [f"{repo_id}-blindspots"]


def test_pressing_stop_twice_still_frees_the_repository(monkeypatch):
    import time
    import uuid

    from app.blindspots import service
    saved, repo_id = {}, uuid.uuid4()

    async def remember(_, **values):
        saved.update(values)

    async def _work(*_):
        await asyncio.sleep(60)

    async def main():
        service.start(repo_id, ask=False)
        await asyncio.sleep(0.01)
        first = asyncio.create_task(service.stop(repo_id))
        await asyncio.sleep(0.05)
        await service.stop(repo_id)
        await first

    monkeypatch.setattr(service, "_set", remember)
    monkeypatch.setattr(service, "_work", _work)
    monkeypatch.setattr(service, "cleanup_clone", lambda _: time.sleep(0.2))
    asyncio.run(main())
    assert saved["job"] is None and saved["steps"][0]["state"] == "stopped"


def test_a_job_that_lost_its_process_can_still_be_stopped(monkeypatch):
    import uuid
    from contextlib import asynccontextmanager
    from types import SimpleNamespace

    from app.blindspots import service
    row = SimpleNamespace(steps=[{"text": "A", "state": "done", "detail": None},
                                 {"text": "B", "state": "now", "detail": None}])
    saved = {}

    class Db:
        async def get(self, *_):
            return row

    @asynccontextmanager
    async def session():
        yield Db()

    async def remember(_, **values):
        saved.update(values)

    monkeypatch.setattr(service, "async_session_maker", session)
    monkeypatch.setattr(service, "_set", remember)
    asyncio.run(service.stop(uuid.uuid4()))
    assert saved["job"] is None and [s["state"] for s in saved["steps"]] == ["done", "stopped"]


def test_only_the_owner_can_stop_it():
    from fastapi.dependencies.utils import get_dependant

    from app.api.v1.routers import blind_spots
    assert "owned" in {d.call.__name__ for d in get_dependant(path="/", call=blind_spots.stop).dependencies}
