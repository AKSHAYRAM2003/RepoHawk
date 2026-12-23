"""Failures found by running chat against the real libraries and database."""
import asyncio
import uuid
from unittest.mock import AsyncMock, MagicMock

from langchain_openai import ChatOpenAI

import app.models.base  # noqa: F401  registers the related models
from app.providers.model import ChatModel
from app.services import chat_service


def test_the_real_openai_client_streams_with_token_counts():
    seen = {}

    class Recording(ChatOpenAI):
        async def astream(self, messages, **kwargs):
            seen.update(kwargs)
            yield "chunk"

    async def collect():
        model = ChatModel(Recording(model="x", openai_api_key="test"))
        return [c async for c in model.stream([], [])]

    assert asyncio.run(collect()) == ["chunk"]
    assert seen == {"stream_usage": True}


def test_session_time_is_stored_without_a_timezone():
    """The column has none, so an aware value failed and the question was never saved."""
    db = MagicMock(execute=AsyncMock(), commit=AsyncMock(), refresh=AsyncMock())
    asyncio.run(chat_service.append_message(db, str(uuid.uuid4()), "user", "hello"))
    statement = db.execute.await_args.args[0]
    assert statement.compile().params["updated_at"].tzinfo is None
