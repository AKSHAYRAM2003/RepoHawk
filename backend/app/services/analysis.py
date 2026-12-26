"""
Repo Analysis Service
Handles the execution of the agentic analysis pipeline and database persistence.
"""

import uuid
import asyncio
import logging
from datetime import datetime, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
import sqlalchemy as sa
from sqlalchemy import delete, select, update
from app.models.repo import Repo
from app.models.user import User
from app.models.diagram import Diagram
from app.agents.graph import analysis_graph
from app.core.progress import progress_manager, task_manager
from app.services.notification_service import create_notification, get_preferences

# An analysis has a 300s timeout per step and at most a handful of steps, so a
# run older than this cannot still be making progress.
STALE_ANALYSIS_TIMEOUT_MINUTES = 30

logger = logging.getLogger("repohawk.analysis")


async def recover_stale_analyses(db_factory):
    """
    Called once at server startup. Marks repos as 'failed' when their analysis
    is too old to still be alive, so the frontend stops showing an infinite
    spinner and the user can re-run it.

    Only runs older than STALE_ANALYSIS_TIMEOUT_MINUTES are touched: reaping
    every 'running' row would also kill analyses still in flight on another
    instance, or ones queued moments earlier during a rolling restart.
    """
    cutoff = datetime.utcnow() - timedelta(minutes=STALE_ANALYSIS_TIMEOUT_MINUTES)
    async with db_factory() as db:
        result = await db.execute(
            select(Repo).where(
                Repo.analysis_status.in_(["running", "queued"]),
                # Leave alone anything recent enough to still be running, here or
                # on another instance. A NULL means the run predates this column,
                # so it belongs to a process that is definitely gone.
                sa.or_(
                    Repo.analysis_started_at.is_(None),
                    Repo.analysis_started_at < cutoff,
                ),
            )
        )
        stale = result.scalars().all()
        if not stale:
            return
        for repo in stale:
            logger.warning(
                f"Startup recovery: repo '{repo.name}' ({repo.id}) was stuck "
                f"in '{repo.analysis_status}' — marking as failed (server restart detected)."
            )
            repo.analysis_status = "failed"
            current_logs = list(repo.logs or [])
            current_logs.append({
                "step": "recovery",
                "log": "⚠️ Analysis was interrupted by a server restart. Please re-run.",
                "status": "failed",
            })
            repo.logs = current_logs
        await db.commit()
        logger.info(f"Startup recovery: cleaned {len(stale)} stale repo(s).")


def start_analysis(repo_id: uuid.UUID, db_factory) -> asyncio.Task:
    """Runs an analysis on its own, whatever page the user is on or closes."""
    progress_manager.forget(str(repo_id))
    task = asyncio.create_task(run_repo_analysis(repo_id, db_factory))
    task_manager.register_task(str(repo_id), task)
    task.add_done_callback(lambda done: task_manager.unregister_task(str(repo_id), done))
    return task


async def _notify(db: AsyncSession, repo: Repo, notif_type: str, title: str, body: str):
    """Tell the owner how a run ended, unless they turned that alert off."""
    if not repo.user_id or not getattr(await get_preferences(db, repo.user_id), notif_type):
        return
    await create_notification(db, repo.user_id, notif_type, title, body, link=f"/repo/{repo.id}")


async def run_repo_analysis(repo_id: uuid.UUID, db_factory):
    """
    Runs the LangGraph analysis pipeline and updates the Repo record.
    Passed a db_factory (async session maker) because background tasks need their own session.
    """
    current_task = asyncio.current_task()
    task_manager.register_task(str(repo_id), current_task)

    async def _safe_commit(db):
        """Commit and rollback the session if it fails so it stays usable."""
        try:
            await db.commit()
        except Exception as commit_err:
            logger.error(f"DB commit failed, rolling back: {commit_err}")
            await db.rollback()
            raise

    try:
        async with db_factory() as db:
            # 1. Fetch Repo
            stmt = select(Repo).where(Repo.id == repo_id)
            result = await db.execute(stmt)
            repo = result.scalar_one_or_none()
            
            if not repo:
                return

            repo.analysis_status = "running"
            repo.analysis_started_at = datetime.utcnow()
            init_event = {
                "step": "git_cloner",
                "log": f"🚀 Initializing high-speed clone for {repo.owner or ''}/{repo.name}...",
                "status": "running",
            }
            progress_manager.publish(str(repo.id), init_event)
            current_logs = list(repo.logs or [])
            current_logs.append(init_event)
            repo.logs = current_logs
            await _safe_commit(db)

            # 2. Invoke Analysis Graph
            # A private repo cannot be cloned anonymously. The UI lists the
            # user's private repos, so without their OAuth token those analyses
            # always failed at the clone step.
            owner_token = None
            if repo.user_id:
                owner_token = (
                    await db.execute(select(User.github_access_token).where(User.id == repo.user_id))
                ).scalar_one_or_none()

            initial_state = {
                "repo_url": repo.github_url,
                "github_token": owner_token or "",
                "repo_id": str(repo.id),
                "progress_log": [],
                "parsed_files": [],
                "reactflow_nodes": [],
                "reactflow_edges": [],
                "retry_count": 0
            }

            final_state = initial_state.copy()

            try:
                # Enforce a maximum duration per pipeline step so the
                # analysis can't hang indefinitely if an LLM call stalls.
                step_timeout = 300  # seconds per step (5 minutes)
                ait = analysis_graph.astream(initial_state).__aiter__()
                while True:
                    try:
                        event = await asyncio.wait_for(ait.__anext__(), timeout=step_timeout)
                    except StopAsyncIteration:
                        break
                    for node_name, node_state in event.items():
                        # Merge node updates
                        for key, val in node_state.items():
                            if key == "progress_log" and val:
                                final_state["progress_log"].extend(val)
                                # Publish and persist each log item
                                for log in val:
                                    event_data = {
                                        "step": node_name,
                                        "log": log,
                                        "status": "running"
                                    }
                                    progress_manager.publish(str(repo_id), event_data)
                                    # Persist to DB (reassign for SQLAlchemy mutation tracking)
                                    current_logs = list(repo.logs or [])
                                    current_logs.append(event_data)
                                    repo.logs = current_logs
                                    await _safe_commit(db)
                            else:
                                final_state[key] = val

                if "error" in final_state and final_state["error"]:
                    repo.analysis_status = "failed"
                    await _safe_commit(db)

                    await _notify(db, repo, "analysis_failed", f"Analysis failed — {repo.name}", final_state["error"][:200])
                    # Publish failure status
                    event_data = {
                        "step": "pipeline_error",
                        "log": f"❌ Analysis failed: {final_state['error']}",
                        "status": "failed"
                    }
                    progress_manager.publish(str(repo_id), event_data)
                    current_logs = list(repo.logs or [])
                    current_logs.append(event_data)
                    repo.logs = current_logs
                    await _safe_commit(db)
                    return

                # 3. Create Diagram record
                try:
                    new_diagram = Diagram(
                        repo_id=repo.id,
                        user_id=repo.user_id,
                        mermaid_syntax=final_state.get("mermaid_syntax", ""),
                        reactflow_json={
                            "nodes": final_state.get("reactflow_nodes", []),
                            "edges": final_state.get("reactflow_edges", [])
                        },
                        confidence_level=final_state.get("confidence_level", "low")
                    )
                except TypeError:
                    new_diagram = Diagram(
                        repo_id=repo.id,
                        user_id=repo.user_id,
                        mermaid_syntax=final_state.get("mermaid_syntax", ""),
                        confidence_level=final_state.get("confidence_level", "low")
                    )
                    new_diagram.reactflow_json = {
                        "nodes": final_state.get("reactflow_nodes", []),
                        "edges": final_state.get("reactflow_edges", [])
                    }
                # The last diagram stayed on screen until now.
                await db.execute(delete(Diagram).where(Diagram.repo_id == repo.id))
                db.add(new_diagram)

                # 4. Update Repo
                repo.analysis_status = "complete"
                repo.last_analyzed_at = datetime.utcnow()
                repo.file_count = final_state.get("total_files", 0)
                
                await _safe_commit(db)

                # Notify user of completion
                await _notify(db, repo, "analysis_complete", f"Analysis complete — {repo.name}", f"Architecture diagram generated with {final_state.get('total_files', 0)} files analyzed")

                # Publish completion status
                final_event = {
                    "step": "pipeline_complete",
                    "log": "🎉 Codebase analysis completed successfully!",
                    "status": "complete"
                }
                progress_manager.publish(str(repo_id), final_event)
                current_logs = list(repo.logs or [])
                current_logs.append(final_event)
                repo.logs = current_logs
                await _safe_commit(db)

            except asyncio.TimeoutError:
                await db.rollback()
                await db.refresh(repo)  # a rollback empties the row
                repo.analysis_status = "failed"
                timeout_event = {
                    "step": "pipeline_error",
                    "log": "⏰ Analysis timed out (a single step exceeded 5 minutes). Try analyzing a smaller repository.",
                    "status": "failed"
                }
                current_logs = list(repo.logs or [])
                current_logs.append(timeout_event)
                repo.logs = current_logs
                await _safe_commit(db)
                progress_manager.publish(str(repo_id), timeout_event)

                await _notify(db, repo, "analysis_failed", f"Analysis timed out — {repo.name}", "A single step exceeded 5 minutes. Try a smaller repository.")

            except asyncio.CancelledError:
                # Handle cancellation explicitly
                await db.rollback()
                await db.refresh(repo)  # a rollback empties the row
                repo.analysis_status = "failed"
                cancel_event = {
                    "step": "pipeline_cancelled",
                    "log": "⏹️ Analysis stopped by user.",
                    "status": "failed"
                }
                current_logs = list(repo.logs or [])
                current_logs.append(cancel_event)
                repo.logs = current_logs
                await _safe_commit(db)
                progress_manager.publish(str(repo_id), cancel_event)
                raise

            except Exception as e:
                import traceback
                logger.error(f"Analysis pipeline error: {str(e)}")
                logger.error(traceback.format_exc())
                # Rollback any broken transaction before writing failure status
                await db.rollback()
                await db.refresh(repo)  # a rollback empties the row
                repo.analysis_status = "failed"
                error_event = {
                    "step": "pipeline_error",
                    "log": f"❌ Fatal analysis error: {str(e)}",
                    "status": "failed"
                }
                current_logs = list(repo.logs or [])
                current_logs.append(error_event)
                repo.logs = current_logs
                await _safe_commit(db)
                progress_manager.publish(str(repo_id), error_event)

                await _notify(db, repo, "analysis_failed", f"Analysis failed — {repo.name}", str(e)[:200])
    finally:
        task_manager.unregister_task(str(repo_id), current_task)

