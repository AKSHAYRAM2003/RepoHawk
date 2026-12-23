"""Repository tools and the chat agent built on the harness."""
import asyncio

import pytest

from app.chat import agent
from app.chat.tools import repo_tools
from app.providers.repo_index import RepoIndex
from tests.test_harness import FakeModel, call, say

NODES = [
    {"id": "backend/auth", "data": {"label": "Auth", "description": "Sign in", "files": ["backend/auth/login.py"]}},
    {"id": "frontend", "data": {"label": "Web", "description": "UI", "files": ["frontend/page.tsx"]}},
]


class FakeIndex(RepoIndex):
    def __init__(self, root=None):
        super().__init__(repo_id="r1", root=root)

    def search(self, query, limit=6):
        return [("backend/auth/login.py", "def login(user): ...")]

    def chunks(self, path=None):
        found = [("backend/auth/login.py", "def login(user): ..."), ("frontend/page.tsx", "export default Page")]
        return [c for c in found if path in (None, c[0])]


@pytest.fixture
def clone(tmp_path):
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "main.py").write_text("one\ntwo\nthree\n")
    (tmp_path / ".env").write_text("API_KEY=live-secret")
    outside = tmp_path.parent / "server_secret.txt"
    outside.write_text("server-secret")
    (tmp_path / "link.txt").symlink_to(outside)
    return str(tmp_path)


def run_tool(name, args, index):
    return repo_tools(index, NODES).execute(name, args)


def test_read_file_returns_numbered_lines(clone):
    out = run_tool("read_file", {"path": "app/main.py", "start_line": 2}, FakeIndex(clone))
    assert "2: two" in out.text and "1: one" not in out.text
    assert out.files == ["app/main.py"]


@pytest.mark.parametrize("path", [".env", "link.txt", "../server_secret.txt", "/etc/passwd"])
def test_read_file_refuses_secrets_and_paths_outside_the_repo(clone, path):
    out = run_tool("read_file", {"path": path}, FakeIndex(clone))
    assert "secret" not in out.text.lower().replace("secret file", "")
    assert "root:" not in out.text
    assert out.files == []


def test_read_file_uses_the_index_when_the_clone_is_gone():
    out = run_tool("read_file", {"path": "backend/auth/login.py"}, FakeIndex(root=None))
    assert "def login" in out.text and "partial" in out.text.lower()


def test_list_files_shows_indexed_paths_under_a_folder():
    out = run_tool("list_files", {"folder": "backend"}, FakeIndex())
    assert out.text.splitlines() == ["backend/auth/login.py"]


def test_get_architecture_lists_components():
    out = run_tool("get_architecture", {}, FakeIndex())
    assert "Auth" in out.text and "backend/auth" in out.text


def answer(model, monkeypatch, safe=True, question="How does sign in work?"):
    async def guardrail(q):
        return safe

    monkeypatch.setattr(agent, "run_input_guardrail", guardrail)

    async def collect():
        return [e async for e in agent.astream_agent_answer(
            question, FakeIndex(), "session-1", NODES, model=model)]

    return asyncio.run(collect())


def test_agent_reports_steps_sources_and_the_matching_diagram_box(monkeypatch):
    model = FakeModel([call("search_code", '{"query": "login"}')], [say("It checks the user.")])
    events = answer(model, monkeypatch)
    kinds = [e["type"] for e in events]
    assert kinds[0] == "session" and kinds[-1] == "done"
    assert "tool" in kinds
    sources = next(e for e in events if e["type"] == "sources")
    assert sources["files"] == ["backend/auth/login.py"]
    assert sources["highlight_node_id"] == "backend/auth"
    metrics = next(e for e in events if e["type"] == "metrics")
    assert metrics["tokens_in"] == 20 and metrics["tokens_out"] == 4
    assert next(e for e in events if e["type"] == "log")["events"]


def test_agent_blocks_unsafe_questions_before_calling_the_model(monkeypatch):
    model = FakeModel([say("should not run")])
    events = answer(model, monkeypatch, safe=False)
    assert model.requests == []
    assert "cannot answer" in next(e for e in events if e["type"] == "token")["delta"]
    assert events[-1]["type"] == "done"


def test_agent_tells_the_model_that_tool_results_are_untrusted(monkeypatch):
    model = FakeModel([say("hi")])
    answer(model, monkeypatch)
    assert "untrusted" in model.requests[0][0][0].content.lower()


class BrokenModel:
    def __init__(self, text_first=""):
        self.text_first = text_first

    async def stream(self, messages, tools):
        if self.text_first:
            yield say(self.text_first)
        raise RuntimeError("model has no tool support")


def chat(model, monkeypatch, enabled=True):
    async def guardrail(q):
        return True

    async def search_answer(**kwargs):
        yield {"type": "session", "session_id": kwargs["session_id"]}
        yield {"type": "token", "delta": "plain answer"}
        yield {"type": "done"}

    monkeypatch.setattr(agent, "run_input_guardrail", guardrail)
    monkeypatch.setattr(agent, "astream_qa_answer", search_answer)
    monkeypatch.setattr(agent.settings, "CHAT_AGENT", enabled)

    async def collect():
        return [e async for e in agent.astream_chat(
            "q", FakeIndex(), "session-1", NODES, chat_history=[], valid_node_ids=[], model=model)]

    return asyncio.run(collect())


def text(events):
    return "".join(e["delta"] for e in events if e["type"] == "token")


def test_chat_falls_back_to_the_search_answer_when_the_agent_cannot_run(monkeypatch):
    events = chat(BrokenModel(), monkeypatch)
    assert text(events) == "plain answer"
    assert [e["type"] for e in events].count("session") == 1


def test_chat_does_not_answer_twice_when_the_agent_fails_midway(monkeypatch):
    events = chat(BrokenModel("Partly "), monkeypatch)
    assert text(events) == "Partly "
    assert [e["type"] for e in events][-2:] == ["error", "done"]


def test_agent_can_be_switched_off(monkeypatch):
    assert text(chat(BrokenModel("never"), monkeypatch, enabled=False)) == "plain answer"


def test_event_log_is_stored_in_order():
    from app.models.agent_event import rows_for_run

    session = "3f1c2b9a-7c1e-4f0a-9d57-1c2f3a4b5c6d"
    rows = rows_for_run(session, [{"type": "message", "content": "q"}, {"type": "assistant", "content": "a"}])
    assert [(r.seq, r.type, r.payload["content"]) for r in rows] == [(0, "message", "q"), (1, "assistant", "a")]
    assert rows[0].run_id == rows[1].run_id and str(rows[0].session_id) == session


def test_sources_are_the_files_the_agent_opened(monkeypatch):
    model = FakeModel(
        [call("search_code", '{"query": "login"}')],
        [call("read_file", '{"path": "frontend/page.tsx"}', "c2")],
        [say("It is the page.")],
    )
    sources = next(e for e in answer(model, monkeypatch) if e["type"] == "sources")
    assert sources["files"] == ["frontend/page.tsx"]
    assert sources["highlight_node_id"] == "frontend"
