"""People see what to do next; the provider's own words stay in the log."""
import asyncio

import pytest

from app.agents.nodes import guardrail, qa_agent
from app.core.friendly_errors import friendly_error


class ProviderError(Exception):
    def __init__(self, status, text="{'error': {'metadata': {'reason': 'in_flight_budget_exhausted'}}, 'user_id': 'user_31x'}"):
        super().__init__(f"Error code: {status} - {text}")
        self.status_code = status


@pytest.mark.parametrize("error, expected", [
    (ProviderError(402), "limit"),
    (ProviderError(429), "busy"),
    (ProviderError(401), "set up"),
    (ProviderError(503), "not responding"),
    (TimeoutError("read timed out"), "too long"),
    (ConnectionError("getaddrinfo failed"), "not responding"),
    (ValueError("weird"), "went wrong"),
])
def test_each_failure_says_what_to_do_and_leaks_nothing(error, expected):
    message = friendly_error(error)
    assert expected in message
    for private in ("user_31x", "Error code", "{", str(error)):
        assert private not in message


def test_a_failure_wrapped_in_another_is_still_recognised():
    outer = RuntimeError("all models failed")
    outer.__cause__ = ProviderError(402)
    assert friendly_error(outer) == friendly_error(ProviderError(402))


class Embedder:
    def __init__(self, broken):
        self.broken = broken

    async def embed_query_async(self, text):
        if self.broken:
            raise ProviderError(402)
        return [0.1]


class Collection:
    def count(self):
        return 1

    def query(self, **kwargs):
        return {"documents": [["def root(): return 1"]], "metadatas": [[{"path": "root.py"}]], "distances": [[0.1]]}

    def get_collection(self, name):
        return self


@pytest.mark.parametrize("fails_at", ["embedding", "answer"])
def test_the_chat_stream_never_carries_the_provider_error(monkeypatch, fails_at):
    import app.core.llm as llm

    class Model:
        def astream(self, messages):
            raise ProviderError(402)

    def fails(*args, **kwargs):
        raise ProviderError(402)

    async def safe(*args, **kwargs):
        return True

    async def same(question, history):
        return question

    monkeypatch.setattr(guardrail, "run_input_guardrail", safe)
    monkeypatch.setattr(qa_agent, "rewrite_query", same)
    monkeypatch.setattr(qa_agent, "get_embeddings", lambda: Embedder(fails_at == "embedding"))
    monkeypatch.setattr(qa_agent, "get_chroma_client", lambda: Collection())
    monkeypatch.setattr(llm, "get_chat_llm", lambda *a, **k: Model())
    monkeypatch.setattr(llm, "invoke_with_fallback", fails)

    async def run():
        return [e async for e in qa_agent.astream_qa_answer(
            question="What does the Root component do?", repo_id="no-such-repo", session_id="s",
            chat_history=[], valid_node_ids=[])]

    events = asyncio.run(run())
    errors = [e["message"] for e in events if e["type"] == "error"]
    assert errors == [friendly_error(ProviderError(402))]
    assert "user_31x" not in str(events) and "Error code" not in str(events)
