"""What the chat agent saw and did, one row per step, so an answer can be replayed."""
import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base


class AgentEvent(Base):
    __tablename__ = "agent_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("chat_sessions.id", ondelete="CASCADE"),
                        nullable=False, index=True)
    run_id = Column(UUID(as_uuid=True), nullable=False)  # one per answer
    seq = Column(Integer, nullable=False)
    type = Column(String, nullable=False)
    payload = Column(JSONB, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


def rows_for_run(session_id: str, events: list) -> list:
    run_id = uuid.uuid4()
    return [
        AgentEvent(session_id=uuid.UUID(session_id), run_id=run_id, seq=seq,
                   type=event["type"], payload=event)
        for seq, event in enumerate(events)
    ]
