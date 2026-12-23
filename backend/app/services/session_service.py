from typing import Optional, Sequence
import uuid
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from app.models.user_session import UserSession


async def get_user_sessions(db: AsyncSession, user_id: uuid.UUID) -> Sequence[UserSession]:
    result = await db.execute(
        select(UserSession)
        .where(UserSession.user_id == user_id, UserSession.is_active == True)
        .order_by(UserSession.last_active_at.desc())
    )
    return result.scalars().all()


async def create_session(db: AsyncSession, user_id: uuid.UUID, token: str = "", user_agent: Optional[str] = None, ip_address: Optional[str] = None) -> UserSession:
    """
    Open a session row. Its `id` is what goes into the token's `sid` claim, so
    the row must exist before the token is minted — hence `token` defaults to
    empty and is no longer the thing we authenticate against.
    """
    session = UserSession(
        user_id=user_id,
        token=token,
        user_agent=user_agent,
        ip_address=ip_address,
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def is_session_active(db: AsyncSession, session_id: str) -> bool:
    """True if this session id names a session that has not been signed out."""
    try:
        sid = uuid.UUID(str(session_id))
    except (ValueError, TypeError):
        return False
    result = await db.execute(
        select(UserSession.id).where(
            UserSession.id == sid,
            UserSession.is_active == True,
        )
    )
    return result.scalar_one_or_none() is not None


async def revoke_session_by_id(db: AsyncSession, session_id: str) -> None:
    """End a single session (sign-out). Safe to call with a bad or stale id."""
    try:
        sid = uuid.UUID(str(session_id))
    except (ValueError, TypeError):
        return
    result = await db.execute(select(UserSession).where(UserSession.id == sid))
    session = result.scalar_one_or_none()
    if session and session.is_active:
        session.is_active = False
        await db.commit()


async def revoke_all_sessions(db: AsyncSession, user_id: uuid.UUID) -> None:
    """End every session for a user — used after a password reset."""
    result = await db.execute(
        select(UserSession).where(
            UserSession.user_id == user_id,
            UserSession.is_active == True,
        )
    )
    sessions = result.scalars().all()
    for session in sessions:
        session.is_active = False
    if sessions:
        await db.commit()


async def revoke_session(db: AsyncSession, session_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    result = await db.execute(
        select(UserSession).where(
            UserSession.id == session_id,
            UserSession.user_id == user_id,
            UserSession.is_active == True,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        return False
    session.is_active = False
    await db.commit()
    return True


async def touch_session(db: AsyncSession, token: str) -> None:
    result = await db.execute(
        select(UserSession).where(
            UserSession.token == token,
            UserSession.is_active == True,
        )
    )
    session = result.scalar_one_or_none()
    if session:
        session.last_active_at = datetime.utcnow()
        await db.commit()
