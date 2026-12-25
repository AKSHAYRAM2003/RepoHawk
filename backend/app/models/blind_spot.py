"""Blind Spots: the latest map of a repository, and every question asked about it."""
import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base


class BlindSpotMap(Base):
    __tablename__ = "blind_spot_maps"

    repo_id = Column(UUID(as_uuid=True), ForeignKey("repos.id", ondelete="CASCADE"), primary_key=True)
    commit = Column(String)
    files = Column(JSONB, nullable=False, default=dict)
    watching = Column(Boolean, nullable=False, default=False)
    checked_at = Column(DateTime)      # last look for new commits
    job = Column(String)               # what is happening now, in words; empty when idle
    job_started_at = Column(DateTime)
    steps = Column(JSONB)              # the last job's steps: [{text, state, detail}]
    error = Column(String)


class BlindSpotQuestion(Base):
    __tablename__ = "blind_spot_questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    repo_id = Column(UUID(as_uuid=True), ForeignKey("repos.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    path = Column(String, nullable=False)
    fingerprint = Column(JSONB, nullable=False)  # the code it was asked about
    commit = Column(String)
    status = Column(String, nullable=False)      # open | answered | skipped | failed
    question = Column(Text)
    options = Column(JSONB)
    answer = Column(Integer)
    explanation = Column(Text)
    evidence = Column(JSONB)
    choice = Column(Integer)
    correct = Column(Boolean)
    log = Column(JSONB)                          # how it was made; never sent to the client
    tokens_in = Column(Integer, nullable=False, default=0)
    tokens_out = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
