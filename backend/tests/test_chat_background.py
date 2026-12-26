"""An answer is written on the server: leaving the page does not lose it, and Stop really stops it."""
import asyncio
import json
import uuid
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

import app.models.repo  # noqa: F401  (the user model refers to it)
from app.api.v1.routers import chat as route
from app.api.v1.routers.repos import RepoResponse, split_github_url
from app.services import chat_service

SESSION = uuid.uuid4()
REPO = str(uuid.uuid4())


@pytest.fixture
def chat(monkeypatch):
    """The chat routes around an answer the test releases one word at a time."""
    saved, told, gate = [], [], None

    async def astream_chat(*args, **kwargs):
        yield {"type": "session", "session_id": str(SESSION)}
        for word in ("one ", "two ", "three"):
            await gate.acquire()
            yield {"type": "token", "delta": word}
        yield {"type": "sources", "files": ["a.py"], "highlight_node_id": "", "code_ref": None}
        yield {"type": "done"}

    async def append_message(db, session_id, role, content, **more):
        saved.append((role, content))

    async def create_notification(db, user_id, kind, title, body=None, link=None):
        told.append((kind, title, link))

    class Db:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def execute(self, _):
            found = MagicMock()
            found.scalar_one_or_none.return_value = None
            return found

        async def get(self, *_):
            return Obj(name="shop")

    monkeypatch.setattr(route, "astream_chat", astream_chat)
    monkeypatch.setattr(route, "async_session_maker", Db)
    monkeypatch.setattr(route, "verify_repo_owner", AsyncMock())
    monkeypatch.setattr(route, "own_session", AsyncMock())
    monkeypatch.setattr(route, "chat_message_limiter", AsyncMock())
    monkeypatch.setattr(route, "create_notification", create_notification)
    monkeypatch.setattr(route, "get_preferences", AsyncMock(return_value=Obj(in_app=True)))
    dropped = AsyncMock()
    monkeypatch.setattr(route, "chat_service", Obj(
        get_or_create_session=AsyncMock(return_value=Obj(id=SESSION, title="t")), append_message=append_message,
        load_history_for_context=AsyncMock(return_value=[1, 2]), remove_last_exchange=dropped))
    user = Obj(id=uuid.uuid4())

    async def ask(**more):
        payload = route.ChatStreamRequest(repo_id=REPO, session_id=str(SESSION), query="q", **more)
        return (await route.chat_stream(payload, Obj(state=Obj()), Db(), user)).body_iterator

    async def come_back():
        return (await route.follow_answer(REPO, str(SESSION), Db(), user)).body_iterator

    def run(scenario):
        async def main():
            nonlocal gate
            gate = asyncio.Semaphore(0)
            await scenario()
        asyncio.run(main())

    return Obj(ask=ask, come_back=come_back, stop=lambda: route.stop_answer(REPO, str(SESSION), Db(), user),
               write=lambda n: [gate.release() for _ in range(n)], run=run, saved=saved, told=told, dropped=dropped)


def text(events):
    return "".join(e.get("delta", "") for e in events)


async def read(stream, until=None):
    out = []
    async for item in stream:
        out.append(json.loads(item["data"]))
        if until and until in text(out):
            break
    return out


async def settle():
    for _ in range(20):
        await asyncio.sleep(0)


def test_leaving_the_page_does_not_lose_the_answer(chat):
    async def scenario():
        page = await chat.ask()
        chat.write(1)
        await read(page, until="one ")
        await page.aclose()  # the user opened another menu
        chat.write(2)
        await settle()

    chat.run(scenario)
    assert ("assistant", "one two three") in chat.saved
    assert chat.told == [("chat_answer", "Answer ready — shop", f"/repo/{REPO}")]


def test_coming_back_shows_the_answer_from_the_start_and_carries_on(chat):
    seen = []

    async def scenario():
        page = await chat.ask()
        chat.write(1)
        await read(page, until="one ")
        await page.aclose()
        again = await chat.come_back()
        chat.write(2)
        seen.extend(await read(again))

    chat.run(scenario)
    assert text(seen) == "one two three" and seen[-1]["type"] == "done"
    assert chat.told == []  # they saw it


def test_stop_ends_the_answer_and_keeps_what_was_written(chat):
    seen = []

    async def scenario():
        watching = asyncio.create_task(read(await chat.ask()))
        chat.write(1)
        await settle()
        await chat.stop()
        seen.extend(await watching)

    chat.run(scenario)
    role, content = chat.saved[-1]
    assert role == "assistant" and content.startswith("one ") and "stopped" in content and "two" not in content
    assert text(seen) == content and seen[-1]["type"] == "done"


def test_the_answer_is_saved_before_the_page_is_told_it_is_done(chat):
    async def scenario():
        page = await chat.ask()
        chat.write(3)
        async for item in page:
            if json.loads(item["data"])["type"] == "done":
                assert chat.saved[-1] == ("assistant", "one two three")
        # and the next question is taken straight away
        chat.write(3)
        await read(await chat.ask())

    chat.run(scenario)


def test_a_second_question_waits_for_the_first(chat):
    async def scenario():
        await chat.ask()
        with pytest.raises(HTTPException) as refused:
            await chat.ask()
        assert refused.value.status_code == 409
        chat.write(3)
        await settle()

    chat.run(scenario)
    assert [role for role, _ in chat.saved] == ["user", "assistant"]


def test_there_is_nothing_to_follow_once_it_is_finished(chat):
    async def scenario():
        with pytest.raises(HTTPException) as refused:
            await chat.come_back()
        assert refused.value.status_code == 404

    chat.run(scenario)


def test_asking_again_replaces_the_last_answer(chat):
    async def scenario():
        chat.write(3)
        await read(await chat.ask(regenerate=True))

    chat.run(scenario)
    chat.dropped.assert_awaited_once()


def test_only_the_last_question_and_its_answer_are_removed():
    rows = [Obj(role=r, content=c) for r, c in
            (("user", "a"), ("assistant", "b"), ("user", "c"), ("assistant", "d"))]
    gone = []

    class Db:
        async def execute(self, _):
            return Obj(scalars=lambda: Obj(all=lambda: rows))

        async def delete(self, row):
            gone.append(row.content)

        async def commit(self):
            pass

    asyncio.run(chat_service.remove_last_exchange(Db(), str(uuid.uuid4())))
    assert gone == ["c", "d"]


@pytest.mark.parametrize("url", ["https://github.com/acme/shop", "https://github.com/acme/shop.git",
                                 "https://github.com/acme/shop.git/"])
def test_a_repository_is_named_without_dot_git(url):
    assert split_github_url(url) == ("acme", "shop")


def test_repositories_saved_with_dot_git_are_shown_without_it():
    shown = RepoResponse(id=uuid.uuid4(), github_url="u", name="shop.git", analysis_status="complete")
    assert shown.name == "shop"
