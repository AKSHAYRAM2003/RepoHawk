"""A remote embedding service that just failed must not be tried again on every search."""
import pytest

from app.core import embeddings


@pytest.fixture
def client(monkeypatch):
    calls = []

    def fail(self, texts, max_retries=3):
        calls.append(texts)
        raise OSError("certificate verify failed")

    monkeypatch.setattr(embeddings, "_remote_down_until", 0.0, raising=False)
    monkeypatch.setattr(embeddings.OpenRouterEmbeddings, "_call_api", fail)
    monkeypatch.setattr(embeddings.LocalEmbeddings, "_embed", lambda self, texts: [[1.0]] * len(texts))
    return embeddings.OpenRouterEmbeddings(model="x/nemotron", use_cache=False), calls


def test_after_a_failure_the_next_search_goes_straight_to_the_local_model(client):
    remote, calls = client
    assert remote.embed_query("one") == remote.embed_query("two") == [1.0]
    assert len(calls) == 1


def test_the_remote_service_is_tried_again_later(client, monkeypatch):
    remote, calls = client
    remote.embed_query("one")
    monkeypatch.setattr(embeddings, "_remote_down_until", 0.0)  # the pause is over
    remote.embed_query("two")
    assert len(calls) == 2
