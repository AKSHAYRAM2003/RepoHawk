"""Repository tools and the chat agent built on the harness."""
import asyncio

import pytest

from app.chat import agent
from app.chat.tools import repo_tools
from app.core.friendly_errors import LIMIT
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


def test_read_file_opens_files_too_large_to_index(clone):
    """openclaw's package.json is over the indexing limit; it was reported as missing."""
    with open(f"{clone}/package.json", "w") as handle:
        handle.write('"bin": "cli.mjs"\n' + "x\n" * 100_000)
    out = run_tool("read_file", {"path": "package.json"}, FakeIndex(clone))
    assert '1: "bin": "cli.mjs"' in out.text and out.files == ["package.json"]


def test_list_files_shows_indexed_paths_under_a_folder():
    out = run_tool("list_files", {"folder": "backend"}, FakeIndex())
    assert out.text.splitlines() == ["backend/auth/login.py"]


def test_get_architecture_lists_components():
    out = run_tool("get_architecture", {}, FakeIndex())
    assert "Auth" in out.text and "backend/auth" in out.text


EDGES = [{"source": "frontend", "target": "backend/auth", "label": "imports", "evidence": ["frontend/session.ts"]}]


def test_get_architecture_shows_how_two_components_connect():
    tools = repo_tools(FakeIndex(), NODES, EDGES)
    assert "Web -> Auth (imports)" in tools.execute("get_architecture", {}).text
    for name in ("web", "frontend"):  # by label or by id
        out = tools.execute("get_architecture", {"component": name})
        assert "Web -> Auth (imports), 1 files:\n  frontend/session.ts" in out.text
        assert "frontend/page.tsx" in out.text
    assert "Web" in tools.execute("get_architecture", {"component": "Browser"}).text


def test_a_link_names_the_file_it_reaches_and_how_many_there_are(tmp_path):
    """Shown only three importing files, the agent said "exactly three" and blamed the wrong import."""
    (tmp_path / "web").mkdir()
    for n in range(9):
        (tmp_path / "web" / f"{n}.ts").write_text(
            'import { x } from "other-sdk/thing";\nimport { parse } from "../shared/json.js";\n')
    nodes = [{"id": "web", "data": {"label": "Web", "files": [f"web/{n}.ts" for n in range(9)]}},
             {"id": "shared", "data": {"label": "Shared", "files": ["shared/json.js"]}}]
    edges = [{"source": "web", "target": "shared", "label": "imports",
              "evidence": [f"web/{n}.ts" for n in range(9)]}]
    out = repo_tools(FakeIndex(str(tmp_path)), nodes, edges).execute("get_architecture", {"component": "web"})
    assert "Web -> Shared (imports), 9 files:" in out.text
    assert "web/0.ts imports shared/json.js" in out.text
    assert "and 3 more" in out.text


def test_architecture_of_a_large_repository_is_not_cut():
    nodes = [{"id": f"extensions/{i}", "data": {"label": f"Part {i}", "description": "d" * 60,
              "files": [f"extensions/{i}/src/some/long/path/file{n}.ts" for n in range(50)]}} for i in range(20)]
    edges = [{"source": "extensions/0", "target": f"extensions/{i % 20}", "label": "imports",
              "evidence": ["x" * 80] * 50} for i in range(1, 16)]
    tools = repo_tools(FakeIndex(), nodes, edges)
    assert "(cut)" not in tools.execute("get_architecture", {}).text
    assert "(cut)" not in tools.execute("get_architecture", {"component": "Part 0"}).text


@pytest.fixture
def large_clone(tmp_path):
    """Like openclaw: hundreds of files sort before the ones that say how it starts."""
    (tmp_path / "CHANGELOG").mkdir()
    for n in range(300):
        (tmp_path / "CHANGELOG" / f"{n}.md").write_text("notes")
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "entry.ts").write_text("import x\nrunMainOrRootHelp()\n")
    (tmp_path / "package.json").write_text('{"bin": "cli.mjs"}')
    return str(tmp_path)


def test_list_files_of_a_large_repository_shows_its_top_level(large_clone):
    lines = run_tool("list_files", {}, FakeIndex(large_clone)).text.splitlines()
    assert "package.json" in lines
    assert "src/ (1 files)" in lines and "CHANGELOG/ (300 files)" in lines
    assert "CHANGELOG/1.md" not in lines


def test_search_text_finds_code_the_index_does_not_hold(large_clone):
    out = run_tool("search_text", {"text": "runMainOrRootHelp"}, FakeIndex(large_clone))
    assert "src/entry.ts:2:" in out.text and out.files == ["src/entry.ts"]
    out = run_tool("search_text", {"text": "notes", "folder": "src"}, FakeIndex(large_clone))
    assert out.text == "No matches."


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


@pytest.mark.parametrize("turn", [say("should not show"), call("search_code", '{"query": "login"}')])
def test_agent_shows_and_runs_nothing_for_an_unsafe_question(monkeypatch, turn):
    events = answer(FakeModel([turn]), monkeypatch, safe=False)
    assert [e["delta"] for e in events if e["type"] == "token"] == [agent.REFUSAL]
    assert not [e for e in events if e["type"] == "tool"]
    assert next(e for e in events if e["type"] == "sources")["files"] == []
    assert events[-1]["type"] == "done"


def test_the_safety_check_runs_alongside_the_first_model_call(monkeypatch):
    async def collect():
        asked = asyncio.Event()

        class Model(FakeModel):
            async def stream(self, messages, tools):
                asked.set()
                async for chunk in super().stream(messages, tools):
                    yield chunk

        async def guardrail(q):
            # Only passes if the model is asked while this is still running.
            await asyncio.wait_for(asked.wait(), 1)
            return True

        monkeypatch.setattr(agent, "run_input_guardrail", guardrail)
        return [e async for e in agent.astream_agent_answer(
            "How?", FakeIndex(), "s", NODES, model=Model([say("It works.")]))]

    assert "It works." in [e.get("delta") for e in asyncio.run(collect())]


def test_chat_answers_use_at_most_four_model_calls(monkeypatch):
    model = FakeModel([call("search_code", '{"query": "login"}')])
    answer(model, monkeypatch)
    assert len(model.requests) == 4
    assert model.requests[-1][1] == []  # the last one gets no tools, so it has to answer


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


def test_a_failure_after_the_agent_looked_is_not_hidden_by_the_search_answer(monkeypatch):
    """The search answer said "not enough context" when the AI service had run out of credit."""
    class RunsOut(Exception):
        status_code = 402

    class Model:
        asked = 0

        async def stream(self, messages, tools):
            self.asked += 1
            if self.asked > 1:
                raise RunsOut()
            yield call("search_code", '{"query": "login"}')

    events = chat(Model(), monkeypatch)
    assert text(events) == ""
    assert next(e for e in events if e["type"] == "error")["message"] == LIMIT
    assert events[-1]["type"] == "done"


def test_an_empty_reply_is_reported(monkeypatch):
    events = answer(FakeModel([say("")]), monkeypatch)
    assert [e["type"] for e in events].count("error") == 1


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


def test_the_chat_route_gives_the_agent_the_diagrams_links(monkeypatch):
    import uuid
    from types import SimpleNamespace as Obj
    from unittest.mock import AsyncMock, MagicMock

    import app.models.repo  # noqa: F401  (the user model refers to it)
    from app.api.v1.routers import chat as route

    given = {}

    async def astream_chat(*args, **kwargs):
        given.update(kwargs)
        yield {"type": "done"}

    monkeypatch.setattr(route, "astream_chat", astream_chat)
    monkeypatch.setattr(route, "verify_repo_owner", AsyncMock())
    monkeypatch.setattr(route, "chat_message_limiter", AsyncMock())
    monkeypatch.setattr(route, "chat_service", Obj(
        get_or_create_session=AsyncMock(return_value=Obj(id=uuid.uuid4(), title="t")),
        append_message=AsyncMock(), load_history_for_context=AsyncMock(return_value=[1, 2])))
    found = MagicMock()
    found.scalar_one_or_none.return_value = {"nodes": NODES, "edges": EDGES}
    request = Obj(state=Obj(), is_disconnected=AsyncMock(return_value=False))
    payload = route.ChatStreamRequest(repo_id=str(uuid.uuid4()), query="q")

    async def ask():
        response = await route.chat_stream(payload, request, Obj(execute=AsyncMock(return_value=found)), Obj(id=1))
        return [e async for e in response.body_iterator]

    asyncio.run(ask())
    assert given["edges"] == EDGES


# ── Questions about a box on the map ─────────────────────────────────────────

def ask_about(question, model, nodes=NODES):
    async def collect():
        return [e async for e in agent.astream_agent_answer(question, FakeIndex(), "s1", nodes, model=model)]

    return asyncio.run(collect())


def test_a_question_about_a_component_starts_from_its_map_entry(monkeypatch):
    async def allowed(_question):
        return True

    monkeypatch.setattr(agent, "run_input_guardrail", allowed)
    model = FakeModel([say("It signs people in.")])
    events = ask_about("What does Auth do?", model)

    sent = [m.content for m in model.requests[0][0]]
    assert "backend/auth/login.py" in sent[-2] and sent[-1] == "What does Auth do?"
    assert {"type": "tool", "name": "get_architecture", "args": {"component": "Auth"}} in events
    assert next(e for e in events if e["type"] == "sources")["highlight_node_id"] == "backend/auth"


def test_a_question_that_names_no_component_starts_empty(monkeypatch):
    async def allowed(_question):
        return True

    monkeypatch.setattr(agent, "run_input_guardrail", allowed)
    model = FakeModel([say("Here.")])
    ask_about("How do authors log in?", model)
    assert len(model.requests[0][0]) == 2


def test_a_large_component_is_described_by_its_folders():
    files = [f"src/ui/{n}.ts" for n in range(30)] + ["src/main.ts"]
    nodes = [{"id": "src", "data": {"label": "App", "files": files}}]
    out = repo_tools(FakeIndex(), nodes).execute("get_architecture", {"component": "App"}).text
    assert "src/ui/ (30 files)" in out and "src/main.ts" in out


def test_a_component_without_links_says_what_the_map_cannot_see():
    out = run_tool("get_architecture", {"component": "Auth"}, FakeIndex()).text
    assert "search the code" in out
