import asyncio
import json
import uuid as uuidlib
import logging
from contextlib import aclosing
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List, Dict
from app.core.friendly_errors import UNKNOWN, friendly_error
from app.core.database import async_session_maker, get_db
from app.core.dependencies import get_current_user, verify_repo_owner
from app.models.user import User
from app.agents.graph import qa_graph
from app.agents.nodes.git_cloner import get_clone_path
from app.chat import runs
from app.chat.agent import astream_chat
from app.models.agent_event import rows_for_run
from app.models.diagram import Diagram
from app.providers.repo_index import RepoIndex
from app.models.repo import Repo
from app.services import chat_service
from app.services.notification_service import create_notification, get_preferences
from app.core.rate_limit import chat_message_limiter
from app.models.qa_metrics import QAQuery
from app.models.chat import ChatSession
from sse_starlette.sse import EventSourceResponse
import uuid

logger = logging.getLogger("repohawk.chat")

router = APIRouter(prefix="/chat", tags=["Conversation Agent"])


class ChatMessageRequest(BaseModel):
    repo_id: str
    session_id: Optional[str] = None
    query: str


class ChatResponse(BaseModel):
    answer: str
    session_id: str
    highlight_node_id: Optional[str] = None
    code_ref: Optional[Dict] = None
    source_files: Optional[List[str]] = None


class ChatStreamRequest(BaseModel):
    repo_id: str
    session_id: Optional[str] = None
    query: str
    valid_node_ids: Optional[List[str]] = None
    regenerate: bool = False  # the question was asked before; replace that exchange


STOPPED = "*You stopped this answer, so it may be incomplete.*"


async def own_session(db: AsyncSession, session_id: str, user_id: uuid.UUID):
    try:
        sid = uuid.UUID(session_id)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid session ID")
    found = await db.execute(select(ChatSession).where(ChatSession.id == sid, ChatSession.user_id == user_id))
    if not found.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Session not found")


def _history_to_messages(history: Optional[List[Dict]]):
    from langchain_core.messages import HumanMessage, AIMessage
    if not history:
        return []
    out = []
    for item in history:
        role = item.get("role")
        content = item.get("content", "")
        if not content:
            continue
        if role == "user":
            out.append(HumanMessage(content=content))
        elif role == "assistant":
            out.append(AIMessage(content=content))
    return out


@router.post("/", response_model=ChatResponse)
async def chat_with_codebase(
    payload: ChatMessageRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await verify_repo_owner(db, payload.repo_id, current_user.id)
    request.state.user_id = str(current_user.id)
    await chat_message_limiter(request)
    initial_state = {
        "question": payload.query,
        "repo_id": payload.repo_id,
        "session_id": payload.session_id or str(uuidlib.uuid4()),
        "chat_history": [],
        "valid_node_ids": [],
    }
    try:
        # `qa_graph.invoke` is the synchronous LangGraph entry point: it runs its
        # nodes on the calling thread. Called straight from this async handler it
        # ran them on the event loop, where the guardrail node's asyncio.run()
        # raised "cannot be called from a running event loop" and every request
        # to this endpoint returned 500. A worker thread gives the sync graph the
        # plain thread it expects and keeps the loop free to serve other requests.
        final_state = await asyncio.to_thread(qa_graph.invoke, initial_state)
        if "error" in final_state and final_state["error"]:
            logger.error(f"Chat failed: {final_state['error']}")
            raise HTTPException(status_code=500, detail=UNKNOWN)
        return ChatResponse(
            answer=final_state.get("answer", "I couldn't find an answer."),
            session_id=initial_state["session_id"],
            highlight_node_id=final_state.get("highlight_node_id"),
            code_ref=final_state.get("code_ref"),
            source_files=final_state.get("source_files"),
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Chat failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=friendly_error(e))


@router.post("/stream")
async def chat_stream(
    payload: ChatStreamRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await verify_repo_owner(db, payload.repo_id, current_user.id)
    # Every question costs an embedding call plus an LLM completion, so this is
    # the endpoint an abuser would hammer. The limiter was configured but never
    # applied to any route.
    request.state.user_id = str(current_user.id)
    await chat_message_limiter(request)
    session = await chat_service.get_or_create_session(
        db, payload.session_id, payload.repo_id, current_user.id
    )
    session_id = str(session.id)
    if runs.active(session_id):
        raise HTTPException(status_code=409, detail="The last question in this chat is still being answered.")

    try:
        if payload.regenerate:
            await chat_service.remove_last_exchange(db, session_id)
        await chat_service.append_message(db, session_id, role="user", content=payload.query)
    except Exception as e:
        logger.warning(f"Failed to persist user message: {e}")

    history_messages = await chat_service.load_history_for_context(db, session_id)

    # Trigger background title generation if no title exists or it's the first message
    title_task = None
    if len(history_messages) <= 1 or not session.title:
        from app.agents.nodes.qa_agent import generate_chat_title
        title_task = asyncio.create_task(generate_chat_title(payload.query))

    diagram = (await db.execute(
        select(Diagram.reactflow_json)
        .where(Diagram.repo_id == uuidlib.UUID(payload.repo_id))
        .order_by(Diagram.created_at.desc())
        .limit(1)
    )).scalar_one_or_none()
    nodes = (diagram or {}).get("nodes", [])
    index = RepoIndex(payload.repo_id, root=get_clone_path(payload.repo_id))

    async def answer(run: runs.ChatRun):
        text, sources, metrics = "", {}, {}
        # Its own connection: the request's one closes when the page goes away.
        async with async_session_maker() as own_db:
            try:
                async for event in astream_chat(
                    payload.query, index, session_id, nodes,
                    chat_history=history_messages,
                    valid_node_ids=payload.valid_node_ids or [],
                    edges=(diagram or {}).get("edges", []),
                ):
                    kind = event.get("type")
                    if kind == "done":
                        continue  # said below, once the answer is saved
                    if kind == "log":
                        # Kept on the server: it holds the prompt and file contents.
                        try:
                            own_db.add_all(rows_for_run(session_id, event["events"]))
                            await own_db.commit()
                        except Exception as e:
                            await own_db.rollback()
                            logger.warning(f"Failed to persist agent log: {e}")
                        continue
                    if kind == "sources":
                        sources = event
                    elif kind == "metrics":
                        metrics = event
                    elif kind == "token":
                        text += event.get("delta", "")
                    run.publish(event)
            except asyncio.CancelledError:
                note = f"\n\n{STOPPED}" if text else "*You stopped this answer before it began.*"
                text += note
                run.publish({"type": "token", "delta": note})
            except Exception as e:
                logger.error(f"Chat stream failed: {e}", exc_info=True)
                run.publish({"type": "error", "message": friendly_error(e)})

            if text.strip():
                try:
                    await chat_service.append_message(
                        own_db, session_id, role="assistant", content=text,
                        highlight_node_id=sources.get("highlight_node_id") or None,
                        code_ref=sources.get("code_ref"),
                        source_files=sources.get("files") or [],
                    )
                except Exception as e:
                    await own_db.rollback()
                    logger.warning(f"Failed to persist assistant message: {e}")

            if metrics:
                try:
                    await _persist_metrics(
                        own_db, session_id=session_id, repo_id=payload.repo_id,
                        question=payload.query, metrics=metrics,
                        answer_length=len(text),
                        highlight_node_id=sources.get("highlight_node_id") or None,
                        user_id=user_id,
                    )
                except Exception as e:
                    await own_db.rollback()
                    logger.warning(f"Failed to persist qa_query metrics: {e}")

            if text.strip() and not run.watchers:
                try:
                    await _tell_answer_is_ready(own_db, user_id, payload)
                except Exception as e:
                    await own_db.rollback()
                    logger.warning(f"Failed to notify about an answer: {e}")

    async def save_title():
        title = await title_task
        if title:
            async with async_session_maker() as own_db:
                await chat_service.set_session_title(own_db, session_id, title)

    user_id = current_user.id
    if title_task:
        saving = asyncio.create_task(save_title())
        _background.add(saving)
        saving.add_done_callback(_background.discard)
    return _follow(runs.start(session_id, answer))


# asyncio only keeps weak references to tasks.
_background: set = set()


def _follow(run: runs.ChatRun) -> EventSourceResponse:
    async def events():
        async with aclosing(run.follow()) as following:  # so a page that leaves stops counting at once
            async for event in following:
                yield {"event": "message", "data": json.dumps(event)}
        # Sent after the run has left the registry, so the next question is accepted.
        yield {"event": "message", "data": json.dumps({"type": "done"})}

    return EventSourceResponse(events())


async def _tell_answer_is_ready(db: AsyncSession, user_id: uuid.UUID, payload: ChatStreamRequest):
    if not (await get_preferences(db, user_id)).in_app:
        return
    repo = await db.get(Repo, uuid.UUID(payload.repo_id))
    await create_notification(
        db, user_id, "chat_answer", f"Answer ready — {(repo.name or '').removesuffix('.git')}",
        payload.query[:200], link=f"/repo/{payload.repo_id}",
    )


@router.get("/sessions/{repo_id}/{session_id}/stream")
async def follow_answer(
    repo_id: str,
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Joins an answer that is still being written."""
    await own_session(db, session_id, current_user.id)
    run = runs.active(session_id)
    if not run:
        raise HTTPException(status_code=404, detail="No answer is being written")
    return _follow(run)


@router.post("/sessions/{repo_id}/{session_id}/stop")
async def stop_answer(
    repo_id: str,
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await own_session(db, session_id, current_user.id)
    return {"stopped": runs.stop(session_id)}


async def _persist_metrics(
    db: AsyncSession,
    *,
    session_id: str,
    repo_id: str,
    question: str,
    metrics: Dict,
    answer_length: int,
    highlight_node_id: Optional[str],
    user_id: uuid.UUID,
):
    try:
        sid = uuid.UUID(session_id)
        rid = uuid.UUID(repo_id)
    except (ValueError, TypeError):
        return
    row = QAQuery(
        session_id=sid,
        repo_id=rid,
        user_id=user_id,
        question=question[:500],
        rewritten_question=(metrics.get("rewritten_question") or "")[:500] or None,
        num_chunks_retrieved=int(metrics.get("num_chunks_retrieved") or 0),
        num_chunks_kept=int(metrics.get("num_chunks_kept") or 0),
        relevance_threshold=0,
        answer_length_chars=answer_length,
        highlight_node_id=highlight_node_id,
        highlight_hit=bool(highlight_node_id),
        latency_total_ms=int(metrics.get("latency_total_ms") or 0),
        latency_retrieval_ms=int(metrics.get("latency_retrieval_ms") or 0),
        latency_llm_ms=int(metrics.get("latency_llm_ms") or 0),
        tokens_in=int(metrics.get("tokens_in") or 0),
        tokens_out=int(metrics.get("tokens_out") or 0),
        error=metrics.get("error"),
    )
    db.add(row)
    await db.commit()


@router.get("/sessions/{repo_id}")
async def list_sessions(
    repo_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sessions = await chat_service.list_sessions_for_repo(db, repo_id, current_user.id)
    return {"sessions": sessions}


@router.delete("/sessions/{repo_id}/{session_id}")
async def delete_chat_session(
    repo_id: str,
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    success = await chat_service.delete_session(db, session_id, repo_id, current_user.id)
    if not success:
        raise HTTPException(status_code=404, detail="Session not found or could not be deleted")
    return {"status": "success"}


@router.get("/sessions/{repo_id}/{session_id}/messages")
async def get_session_messages(
    repo_id: str,
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await own_session(db, session_id, current_user.id)
    # Asked before reading: an answer is saved before its run ends, so it is in one or the other.
    answering = runs.active(session_id) is not None
    messages = await chat_service.load_history(db, session_id)
    return {"session_id": session_id, "repo_id": repo_id, "messages": messages, "answering": answering}


@router.get("/metrics/{session_id}")
async def get_session_metrics(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from sqlalchemy import select
    try:
        sid = uuid.UUID(session_id)
    except (ValueError, TypeError):
        return {"metrics": []}
    stmt = (
        select(QAQuery)
        .where(QAQuery.session_id == sid, QAQuery.user_id == current_user.id)
        .order_by(QAQuery.created_at.desc())
        .limit(50)
    )
    res = await db.execute(stmt)
    rows = res.scalars().all()
    return {
        "session_id": session_id,
        "metrics": [
            {
                "id": str(r.id),
                "question": r.question,
                "rewritten_question": r.rewritten_question,
                "num_chunks_retrieved": r.num_chunks_retrieved,
                "num_chunks_kept": r.num_chunks_kept,
                "answer_length_chars": r.answer_length_chars,
                "highlight_node_id": r.highlight_node_id,
                "highlight_hit": r.highlight_hit,
                "latency_total_ms": r.latency_total_ms,
                "latency_retrieval_ms": r.latency_retrieval_ms,
                "latency_llm_ms": r.latency_llm_ms,
                "tokens_in": r.tokens_in,
                "tokens_out": r.tokens_out,
                "error": r.error,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }
