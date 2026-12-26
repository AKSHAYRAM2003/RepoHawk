"""Chat keeps answering when the embedding or chat service lets it down."""
import asyncio
import io
import json

import pytest
from langchain_core.runnables import RunnableGenerator

from app.core import embeddings
from app.core.friendly_errors import BUSY, friendly_error
from app.core.vector_store import query_collection
from app.providers.model import ChatModel

DOCS = ["def load_settings(): read the config file", "def login(user): check the password"]
METAS = [{"path": "config.py"}, {"path": "auth.py"}]


class Collection:
    def __init__(self, width):
        self.width, self.asked = width, []

    def count(self):
        return len(DOCS)

    def peek(self, limit=1):
        return {"embeddings": [[0.0] * self.width]}

    def query(self, query_embeddings, n_results, **_):
        assert len(query_embeddings[0]) == self.width, "wrong vector size"
        self.asked.append(query_embeddings[0])
        return {"documents": [DOCS[:n_results]], "metadatas": [METAS[:n_results]], "distances": [[0.1] * n_results]}

    def get(self, **_):
        return {"documents": DOCS, "metadatas": METAS}


class Embedder:
    def __init__(self, width):
        self.width = width

    def embed_query(self, _text):
        return [1.0] * self.width


def test_an_index_built_with_the_local_model_is_searched_with_it(monkeypatch):
    monkeypatch.setattr(embeddings, "get_embeddings", lambda: Embedder(2048))
    monkeypatch.setattr(embeddings, "LocalEmbeddings", lambda: Embedder(384))
    collection = Collection(width=384)

    found = query_collection(collection, "how is the config loaded", 1)

    assert collection.asked and found["documents"][0] == DOCS[:1]


def test_keywords_answer_when_the_embedding_service_is_down(monkeypatch):
    # The service fails over to the small model, whose vectors do not fit this index.
    monkeypatch.setattr(embeddings, "get_embeddings", lambda: Embedder(384))
    collection = Collection(width=2048)

    found = query_collection(collection, "where do we check the password?", 2)

    assert [m["path"] for m in found["metadatas"][0]] == ["auth.py"]
    assert len(found["distances"][0]) == 1 and not collection.asked


def test_embedding_calls_verify_certificates_with_a_known_bundle(monkeypatch):
    seen = {}

    def urlopen(request, **kwargs):
        seen.update(kwargs)
        return io.BytesIO(json.dumps({"data": [{"embedding": [1.0]}]}).encode())

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    embeddings.OpenRouterEmbeddings(model="x/nemotron", use_cache=False)._call_api(["a"])

    assert seen["context"].cert_store_stats()["x509_ca"] > 0


async def failing(_input):
    async for _ in _input:
        pass
    raise RuntimeError("502 upstream failed")
    yield


async def answering(_input):
    async for _ in _input:
        pass
    yield "from the backup"


def test_chat_uses_a_backup_model_when_the_first_one_fails():
    model = ChatModel(RunnableGenerator(failing), backups=[RunnableGenerator(answering)])

    async def collect():
        return [chunk async for chunk in model.stream("hi", [])]

    assert asyncio.run(collect()) == ["from the backup"]


def test_a_rate_limited_router_reads_as_busy_not_as_a_connection_problem():
    class Upstream(Exception):
        status_code = 502

    assert friendly_error(Upstream("All attempts failed (rate_limited x1)")) == BUSY


def test_the_two_search_models_do_not_share_cached_questions(monkeypatch):
    monkeypatch.setattr(embeddings.LocalEmbeddings, "_embed", lambda self, texts: [[1.0] * 384])
    monkeypatch.setattr(embeddings.OpenRouterEmbeddings, "_call_api", lambda self, texts: [[1.0] * 2048])
    monkeypatch.setattr(embeddings, "_remote_down_until", 0.0)
    remote = embeddings.OpenRouterEmbeddings(model="x/nemotron")

    assert len(remote.embed_query("same question")) == 2048
    assert len(embeddings.LocalEmbeddings().embed_query("same question")) == 384


@pytest.mark.parametrize("status", [429, 402])
def test_a_busy_service_says_so_instead_of_answering_from_a_quick_search(monkeypatch, status):
    from app.chat import agent

    class Refused(Exception):
        status_code = status

    class Model:
        async def stream(self, messages, tools):
            raise Refused("rate_limit")
            yield

    async def safe(_question):
        return True

    async def quick_search(**_):
        yield {"type": "token", "delta": "a guess"}

    monkeypatch.setattr(agent, "run_input_guardrail", safe)
    monkeypatch.setattr(agent, "astream_qa_answer", quick_search)

    async def collect():
        index = type("Index", (), {"repo_id": "r", "root": None, "chunks": lambda self, path=None: []})()
        return [e async for e in agent.astream_chat("How?", index, "s", [], [], [], model=Model())]

    events = asyncio.run(collect())
    assert [e["message"] for e in events if e["type"] == "error"] == [friendly_error(Refused("rate_limit"))]
    assert not [e for e in events if e["type"] == "token"]
    assert events[-1]["type"] == "done"
