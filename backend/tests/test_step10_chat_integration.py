"""
Integration Tests for Step 10 (Chat): FastAPI Wiring
"""

import sys
import os
import uuid
from unittest.mock import patch, AsyncMock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient
from app.main import app
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User

client = TestClient(app)


def test_chat_endpoint_requires_authentication():
    """
    The chat route must not answer an anonymous caller. It previously did, which
    let anyone ask questions against any repo id.
    """
    response = client.post(
        "/api/v1/chat/",
        json={"repo_id": str(uuid.uuid4()), "query": "What is this?"},
    )
    assert response.status_code == 401, response.text


def test_chat_endpoint_wiring():
    payload = {
        "repo_id": str(uuid.uuid4()),
        "query": "What is this?",
    }

    mock_qa_output = {
        "answer": "This is a test.",
        "session_id": "session-123",
        "highlight_node_id": "node-1",
        "source_files": ["a.py"],
    }

    signed_in_user = User(id=uuid.uuid4(), email="wiring@test.invalid", name="Wiring")

    # The route authenticates and checks repo ownership before doing any work,
    # so both have to be satisfied to reach the handler body being tested.
    app.dependency_overrides[get_db] = lambda: AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: signed_in_user
    try:
        with patch("app.api.v1.routers.chat.verify_repo_owner", new=AsyncMock(return_value=None)), \
             patch("app.api.v1.routers.chat.chat_message_limiter", new=AsyncMock(return_value=None)), \
             patch("app.api.v1.routers.chat.qa_graph") as mock_graph:
            mock_graph.invoke.return_value = mock_qa_output
            response = client.post("/api/v1/chat/", json=payload)
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["answer"] == "This is a test."
    assert data["highlight_node_id"] == "node-1"
    assert data["source_files"] == ["a.py"]
