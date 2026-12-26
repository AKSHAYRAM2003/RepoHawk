"""Settings that let a model router sit in front of the chat models."""

import os

os.environ.setdefault("OPENROUTER_API_KEY", "sk-test-dummy-key-for-unit-tests")

import pytest

from app.core import embeddings, llm
from app.core.config import settings


class Down:
    model_name = "primary"
    temperature = 0.1
    default_headers = None

    def invoke(self, _messages):
        raise RuntimeError("429 too many requests")


@pytest.fixture
def tried(monkeypatch):
    """Records the backup models asked for and any waiting done."""
    seen = {"models": [], "waits": []}

    def backup(**kwargs):
        seen["models"].append(kwargs["model"])
        return Down()

    monkeypatch.setattr(llm, "ChatOpenAI", backup)
    monkeypatch.setattr(llm.time, "sleep", seen["waits"].append)
    return seen


def test_backup_models_and_retries_come_from_settings(monkeypatch, tried):
    monkeypatch.setattr(settings, "LLM_FALLBACK_MODELS", "auto:fast, auto")
    monkeypatch.setattr(settings, "LLM_MAX_RETRIES", 1)

    with pytest.raises(RuntimeError):
        llm.invoke_with_fallback(Down(), [])

    assert tried["models"] == ["auto:fast", "auto"]
    assert tried["waits"] == []


def test_json_calls_use_the_same_settings(monkeypatch, tried):
    monkeypatch.setattr(settings, "LLM_FALLBACK_MODELS", "auto:smart")
    monkeypatch.setattr(settings, "LLM_MAX_RETRIES", 1)

    with pytest.raises(RuntimeError):
        llm._invoke_with_retry(Down(), [])

    assert tried["models"] == ["auto:smart"]
    assert tried["waits"] == []


def test_embeddings_can_stay_on_their_own_provider(monkeypatch):
    monkeypatch.setattr(settings, "OPENROUTER_BASE_URL", "http://localhost:3002/v1")
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "router-key")
    monkeypatch.setattr(settings, "EMBED_BASE_URL", "https://embeds.example/v1/")
    monkeypatch.setattr(settings, "EMBED_API_KEY", "embed-key")

    client = embeddings.OpenRouterEmbeddings()

    assert (client.base_url, client.api_key) == ("https://embeds.example/v1", "embed-key")


def test_embeddings_follow_the_chat_provider_by_default(monkeypatch):
    monkeypatch.setattr(settings, "EMBED_BASE_URL", "")
    monkeypatch.setattr(settings, "EMBED_API_KEY", "")

    client = embeddings.OpenRouterEmbeddings()

    assert client.base_url == settings.OPENROUTER_BASE_URL.rstrip("/")
    assert client.api_key == settings.OPENROUTER_API_KEY
