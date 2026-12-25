"""Scout: a task goes in, a change brief checked against the repository comes out."""
import asyncio
import json

import pytest

from app.harness.loop import Limits
from app.scout.agent import run_scout, to_markdown
from app.scout.tools import scout_tools
from tests.test_chat_agent import NODES, FakeIndex
from tests.test_harness import FakeModel, call, say


@pytest.fixture
def repo(tmp_path):
    (tmp_path / "backend" / "auth").mkdir(parents=True)
    (tmp_path / "backend" / "auth" / "login.py").write_text("def login(user):\n    return check(user)\n")
    (tmp_path / "frontend").mkdir()
    (tmp_path / "frontend" / "page.tsx").write_text("export default function Page() { login() }\n")
    return FakeIndex(str(tmp_path))


def brief(path="backend/auth/login.py", symbols=("login",), new=False):
    return {"summary": "Limit attempts.", "changes": [
        {"path": path, "why": "count attempts", "symbols": list(symbols), "new_file": new}],
        "risks": ["shared address"], "tests": ["11th is refused"], "unknowns": []}


def submit(data, call_id="s1"):
    return call("submit_brief", json.dumps(data), call_id)


def scout(model, index, limits=Limits()):
    async def collect():
        return [e async for e in run_scout("Limit login attempts", index, NODES, model, limits)]

    return asyncio.run(collect())


def result(events):
    return events[-1]


def test_search_text_finds_exact_words_with_line_numbers(repo):
    out = scout_tools(repo, NODES).execute("search_text", {"text": "login", "whole_word": True})
    assert "backend/auth/login.py:1:" in out.text and "frontend/page.tsx:1:" in out.text


def test_a_brief_with_real_files_and_functions_ends_the_run(repo):
    model = FakeModel([submit(brief())], [say("should not be asked")])
    end = result(scout(model, repo))
    assert end["type"] == "brief"
    assert [c["path"] for c in end["brief"]["changes"]] == ["backend/auth/login.py"]
    assert end["nodes"] == ["backend/auth"]
    assert len(model.requests) == 1


@pytest.mark.parametrize("wrong", [brief(path="backend/auth/ghost.py"), brief(symbols=["no_such_function"])])
def test_an_invented_file_or_function_is_sent_back(repo, wrong):
    model = FakeModel([submit(wrong)], [submit(brief(), "s2")])
    end = result(scout(model, repo))
    assert len(model.requests) == 2
    assert [c["path"] for c in end["brief"]["changes"]] == ["backend/auth/login.py"]
    assert end["rejections"] == 1


def test_a_new_file_is_allowed_in_an_existing_folder(repo):
    end = result(scout(FakeModel([submit(brief("backend/auth/limit.py", [], True))]), repo))
    assert end["brief"]["changes"][0]["path"] == "backend/auth/limit.py"


def test_answering_in_prose_gets_asked_for_the_brief(repo):
    model = FakeModel([say("I think login.py")], [submit(brief())])
    assert result(scout(model, repo))["brief"]
    assert "submit_brief" in model.requests[1][0][-1].content


def test_at_the_limit_only_submitting_is_offered(repo):
    class Looper(FakeModel):
        async def stream(self, messages, tools):
            self.requests.append((list(messages), tools))
            names = [t["function"]["name"] for t in tools]
            yield submit(brief()) if names == ["submit_brief"] else call("list_files", "{}")

    model = Looper([])
    end = result(scout(model, repo, Limits(max_steps=3)))
    assert end["brief"] and len(model.requests) == 2


def test_no_brief_is_reported_honestly(repo):
    end = result(scout(FakeModel([say("no idea")]), repo, Limits(max_steps=2)))
    assert end["brief"] is None


def test_the_to_do_list_is_reported_as_it_changes(repo):
    plan = call("update_plan", json.dumps({"items": [{"step": "find login", "done": False}]}))
    events = scout(FakeModel([plan], [submit(brief())]), repo)
    assert next(e for e in events if e["type"] == "plan")["items"][0]["step"] == "find login"


def test_reasoning_before_a_tool_call_is_reported_as_a_thought(repo):
    events = scout(FakeModel([say("Looking for login."), call("list_files", "{}")], [submit(brief())]), repo)
    assert next(e for e in events if e["type"] == "thought")["text"] == "Looking for login."


def test_brief_exports_as_markdown():
    text = to_markdown("Limit login attempts", brief())
    assert "# Limit login attempts" in text and "`backend/auth/login.py`" in text and "11th is refused" in text


def test_a_brief_rejected_at_the_limit_gets_another_go(repo):
    model = FakeModel([call("list_files", "{}")], [submit(brief(path="backend/auth/ghost.py"))],
                      [submit(brief(), "s2")])
    end = result(scout(model, repo, Limits(max_steps=3)))
    offered = [t["function"]["name"] for t in model.requests[1][1]]
    assert offered == ["submit_brief"]  # finishing starts early enough to be corrected
    assert end["brief"] and len(model.requests) == 3


def test_leaked_reasoning_tags_are_not_shown(repo):
    events = scout(FakeModel([say("</think>\n\nReading login."), call("list_files", "{}")], [submit(brief())]), repo)
    assert next(e for e in events if e["type"] == "thought")["text"] == "Reading login."


def test_files_the_indexer_skipped_are_still_found(repo):
    """Large files are left out of the index, but they are often the ones that matter."""
    with open(f"{repo.root}/backend/core.py", "w") as handle:
        handle.write("class Command:\n    pass\n")
    tools = scout_tools(repo, NODES)
    assert "backend/core.py:1:" in tools.execute("search_text", {"text": "class Command"}).text
    assert "backend/core.py" in tools.execute("list_files", {"folder": "backend"}).text


def test_search_stays_out_of_secret_and_vendored_files(repo):
    import os
    os.makedirs(f"{repo.root}/node_modules/dep")
    for path in (".env", "node_modules/dep/index.js"):
        with open(f"{repo.root}/{path}", "w") as handle:
            handle.write("TOKEN_VALUE = 1\n")
    assert scout_tools(repo, NODES).execute("search_text", {"text": "TOKEN_VALUE"}).text == "No matches."


def test_lists_sent_as_text_are_accepted(repo):
    """Smaller models often send a nested list as a JSON string."""
    data = brief()
    data["changes"] = "\n" + json.dumps(data["changes"])
    data["risks"] = json.dumps(data["risks"])
    end = result(scout(FakeModel([submit(data)]), repo))
    assert end["brief"]["changes"][0]["path"] == "backend/auth/login.py"
    assert end["brief"]["risks"] == ["shared address"]


def test_on_the_last_request_the_checked_part_of_a_brief_is_kept(repo):
    data = brief()
    data["changes"] += brief(path="backend/auth/ghost.py")["changes"]
    model = FakeModel([say("hm")], [say("hm")], [submit(data)])
    end = result(scout(model, repo, Limits(max_steps=3)))
    assert [c["path"] for c in end["brief"]["changes"]] == ["backend/auth/login.py"]
    assert any("ghost.py" in u for u in end["brief"]["unknowns"])


def test_a_wrong_function_name_does_not_remove_a_real_file(repo):
    wrong = brief(symbols=["login", "no_such_function"])
    end = result(scout(FakeModel([submit(wrong)], [submit(wrong, "s2")]), repo))
    change = end["brief"]["changes"][0]
    assert change["path"] == "backend/auth/login.py" and change["symbols"] == ["login"]
