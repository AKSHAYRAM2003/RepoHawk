"""Sign-ins all reach the API from the Next.js server, so the limit must be per account."""
import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.v1.routers import auth
from app.core import rate_limit


class FakeRedis:
    def __init__(self):
        self.hits = {}

    def pipeline(self, transaction=True):
        return FakePipeline(self.hits)


class FakePipeline:
    def __init__(self, hits):
        self.hits, self.results = hits, []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    def zremrangebyscore(self, key, low, high):
        self.results.append(0)

    def zcard(self, key):
        self.results.append(len(self.hits.get(key, [])))

    def zrange(self, key, start, end, withscores=False):
        self.results.append([(str(t), t) for t in self.hits.get(key, [])[:1]])

    def zadd(self, key, mapping):
        self.hits.setdefault(key, []).extend(mapping.values())

    def expire(self, key, seconds):
        pass

    async def execute(self):
        return self.results


@pytest.fixture(autouse=True)
def wrong_password_and_fake_redis(monkeypatch):
    redis = FakeRedis()

    async def get_client():
        return redis

    async def reject(db, email, password):
        return None

    monkeypatch.setattr(rate_limit, "get_redis_client", get_client)
    monkeypatch.setattr(auth.auth_service, "authenticate_user", reject)


def sign_in(email):
    """Every caller has the same address, as behind the frontend proxy."""
    request = SimpleNamespace(state=SimpleNamespace(), client=SimpleNamespace(host="10.0.0.1"))
    payload = SimpleNamespace(email=email, password="wrong")
    with pytest.raises(HTTPException) as error:
        asyncio.run(auth.login(payload, request, None, None))
    return error.value


def test_repeated_wrong_passwords_are_blocked():
    codes = [sign_in("a@example.com").status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


def test_one_account_being_blocked_does_not_block_others():
    for _ in range(11):
        sign_in("a@example.com")
    assert sign_in("b@example.com").status_code == 401


def test_changing_letter_case_does_not_reset_the_limit():
    for _ in range(10):
        sign_in("a@example.com")
    assert sign_in("A@Example.com").status_code == 429


def test_blocked_message_is_about_signing_in():
    for _ in range(10):
        sign_in("a@example.com")
    assert "sign-in" in sign_in("a@example.com").detail


def test_blocked_chat_message_is_about_messages():
    request = SimpleNamespace(state=SimpleNamespace(user_id="u1"), client=None)

    async def send_until_blocked():
        for _ in range(rate_limit.chat_message_limiter.limit + 1):
            await rate_limit.chat_message_limiter(request)

    with pytest.raises(HTTPException) as error:
        asyncio.run(send_until_blocked())
    assert "messages" in error.value.detail
