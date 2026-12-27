"""
Step 3: Git Cloner Node
Clones a public GitHub repository into a secure temp directory.
This is the first node in the LangGraph Analysis pipeline.

Input:  AnalysisState with repo_url, repo_id
Output: AnalysisState with cloned_path, current_step, progress_log
"""

import logging
import os
import re
import shutil
import tempfile
import threading
from collections import defaultdict
from typing import Dict, Any, Optional

from git import GitCommandError, GitError, Repo

from app.agents.state import AnalysisState

logger = logging.getLogger("repohawk.git_cloner")


def _redact(text: str, token: Optional[str]) -> str:
    """
    Remove an OAuth token from text headed for logs, the database or the client.
    git puts the URL it was given into its error messages, so a failed clone of
    a private repo would otherwise publish the user's token.
    """
    if not text:
        return text
    if token:
        text = text.replace(token, "***")
    # Catch any other credential-bearing URL form as well.
    return re.sub(r"(https://)[^/@\s]+@", r"\1***@", text)


# Base temp directory for all cloned repos
CLONE_BASE_DIR = os.path.join(tempfile.gettempdir(), "repohawk")


def validate_github_url(url: str) -> bool:
    """
    Validates that the URL is a proper public GitHub repository URL.
    Prevents path traversal and non-GitHub URLs.
    """
    pattern = r'^https://github\.com/[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+/?$'
    return bool(re.match(pattern, url.strip().removesuffix('.git')))


def get_clone_path(repo_id: str) -> str:
    """Returns a clean, isolated path for cloning a repo."""
    # Sanitize repo_id to prevent path traversal
    safe_id = re.sub(r'[^a-zA-Z0-9_-]', '', repo_id)
    return os.path.join(CLONE_BASE_DIR, safe_id)


def cleanup_clone(repo_id: str) -> None:
    """Removes a previously cloned repo from temp storage."""
    clone_path = get_clone_path(repo_id)
    if os.path.exists(clone_path):
        shutil.rmtree(clone_path, ignore_errors=True)


_clone_locks = defaultdict(threading.Lock)


def _update_clone(clone_path: str, url: str) -> bool:
    """Bring an earlier copy up to date. False means it has to be cloned from the start."""
    if not os.path.isdir(os.path.join(clone_path, ".git")):
        return False
    try:
        git = Repo(clone_path).git
        git.fetch("--depth=1", "--no-tags", url, "HEAD", env={"GIT_TERMINAL_PROMPT": "0"})
        git.reset("--hard", "FETCH_HEAD")
        git.clean("-ffdx")
        return True
    except (GitError, OSError, ValueError) as e:
        # Only the kind of error: git's own message can hold the user's token.
        logger.warning(f"Could not update the earlier copy ({type(e).__name__}); cloning again")
        return False


def git_cloner_node(state: Dict[str, Any]) -> Dict[str, Any]:
    """
    LangGraph node: Clones a GitHub repository.

    Args:
        state: Current AnalysisState (as dict — LangGraph passes dicts)

    Returns:
        Partial state update with cloned_path, current_step, progress_log
    """
    repo_url = state["repo_url"].strip()
    repo_id = state["repo_id"]

    # Normalize URL (ensure protocol prefix)
    if not repo_url.startswith("http://") and not repo_url.startswith("https://"):
        repo_url = "https://" + repo_url

    # Fallback for org/profile links: if length of path segments is 1 (excluding github.com),
    # assume repo name is same as org/user name (e.g. github.com/openclaw -> github.com/openclaw/openclaw)
    url_parts = repo_url.rstrip("/").split("/")
    if len(url_parts) == 4 and url_parts[2] == "github.com":
        repo_url = f"{repo_url.rstrip('/')}/{url_parts[3]}"

    # Validate URL
    if not validate_github_url(repo_url):
        return {
            "error": f"Invalid GitHub URL: {repo_url}",
            "current_step": "error",
            "progress_log": [f"❌ Invalid GitHub URL: {repo_url}"],
        }


    clone_path = get_clone_path(repo_id)

    # Ensure base directory exists
    os.makedirs(CLONE_BASE_DIR, exist_ok=True)

    try:
        # High-speed shallow clone:
        # - depth=1: Only latest commit
        # - single_branch=True: Only HEAD branch
        # - --no-tags: Avoids downloading thousands of release tags and historical refs (massive speedup)
        # - --shallow-submodules: Prevents recursive full-history submodules
        # - GIT_TERMINAL_PROMPT=0: Prevents hanging on prompts
        # The token is injected only into the URL handed to git. `repo_url` stays
        # clean because it is written into progress_log, persisted on the repo
        # row, and streamed to the browser.
        github_token = (state.get("github_token") or "").strip()
        clone_url = repo_url
        if github_token and repo_url.startswith("https://github.com/"):
            clone_url = repo_url.replace(
                "https://github.com/",
                f"https://x-access-token:{github_token}@github.com/",
                1,
            )

        # A stopped run can still be writing here, so runs of one repository take turns.
        with _clone_locks[clone_path]:
            if not _update_clone(clone_path, clone_url):
                cleanup_clone(repo_id)
                Repo.clone_from(
                    clone_url,
                    clone_path,
                    depth=1,
                    single_branch=True,
                    multi_options=[
                        "--no-tags",
                        "--shallow-submodules",
                    ],
                    env={
                        "GIT_TERMINAL_PROMPT": "0",
                        "GIT_HTTP_MAX_REQUEST_BUFFER": "100M",
                    },
                )

        # git stores the URL it was given as the remote; strip the credential
        # back out so the token is not left sitting in the clone's config.
        if clone_url != repo_url:
            try:
                Repo(clone_path).remote().set_url(repo_url)
            except Exception as scrub_err:
                logger.warning(f"Could not scrub credential from clone remote: {scrub_err}")

        # The commit is what makes the diagram's file links stay correct.
        web_url = repo_url.rstrip("/").removesuffix(".git")
        source_url = f"{web_url}/blob/{Repo(clone_path).head.commit.hexsha}/"

        return {
            "cloned_path": clone_path,
            "source_url": source_url,
            "current_step": "cloning_complete",
            "progress_log": [f"✅ Cloned {repo_url} to {clone_path}"],
        }

    except GitCommandError as e:
        # git keeps the files it already wrote when the disk fills up.
        cleanup_clone(repo_id)
        if re.search(r"unable to write file|No space left on device", str(e)):
            message = "This repository is too large for the space left on the server"
            return {"error": message, "current_step": "error", "progress_log": [f"❌ {message}"]}
        return {
            "error": f"Git clone failed: {_redact(str(e), state.get('github_token'))}",
            "current_step": "error",
            "progress_log": [f"❌ Clone failed for {repo_url}: {_redact(str(e), state.get('github_token'))}"],
        }
    except Exception as e:
        return {
            "error": f"Unexpected error during cloning: {_redact(str(e), state.get('github_token'))}",
            "current_step": "error",
            "progress_log": [f"❌ Unexpected error: {_redact(str(e), state.get('github_token'))}"],
        }
