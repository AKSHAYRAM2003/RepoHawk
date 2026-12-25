"""One Scout task: what was asked, each step taken, and the brief it ended with."""
import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base


class ScoutRun(Base):
    __tablename__ = "scout_runs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    repo_id = Column(UUID(as_uuid=True), ForeignKey("repos.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    task = Column(Text, nullable=False)
    status = Column(String, nullable=False, default="running")  # running | done | failed | stopped
    events = Column(JSONB, nullable=False, default=list)
    brief = Column(JSONB)
    nodes = Column(JSONB, nullable=False, default=list)  # diagram boxes the brief touches
    markdown = Column(Text)
    error = Column(String)
    log = Column(JSONB)  # everything the model saw; never sent to the client
    tokens_in = Column(Integer, nullable=False, default=0)
    tokens_out = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
