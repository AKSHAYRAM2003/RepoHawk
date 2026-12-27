"""The README writer must cap its reply: without a cap OpenRouter refuses it when credit is low."""
from app.core import llm
from app.core.config import settings


def test_readme_reply_has_a_length_limit(monkeypatch):
    monkeypatch.setattr(settings, "LLM_PROVIDER_CHAT", "openrouter")
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "test")

    model = llm.get_readme_llm()

    assert model.model_name == settings.MODEL_CHAT
    assert model.max_tokens == 8_000
