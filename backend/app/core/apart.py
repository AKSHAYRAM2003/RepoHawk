"""Runs a function in a process of its own, because a thread cannot be stopped and a process can."""
import asyncio
import importlib
import json
import os
import signal
import sys
from contextlib import suppress
from pathlib import Path
from typing import Callable, Optional

BACKEND = Path(__file__).resolve().parents[2]


async def run_apart(function: Callable, seconds: Optional[float] = None, **values):
    """Values and answer travel as JSON. Cancelling this, or running out of time, also ends what it started."""
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "app.core.apart", function.__module__, function.__name__, cwd=BACKEND,
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        start_new_session=True)  # its own group, so that git and other children can be ended with it
    try:
        out, err = await asyncio.wait_for(process.communicate(json.dumps(values).encode()), seconds)
    finally:
        if process.returncode is None:
            with suppress(ProcessLookupError):
                os.killpg(process.pid, signal.SIGKILL)
            await process.wait()
    if process.returncode:
        raise RuntimeError(f"{function.__name__} ended with code {process.returncode}: {err.decode(errors='replace')[-500:]}")
    return json.loads(out)


if __name__ == "__main__":
    answer_to = sys.stdout
    sys.stdout = sys.stderr  # only the answer goes back
    work = getattr(importlib.import_module(sys.argv[1]), sys.argv[2])
    json.dump(work(**json.load(sys.stdin)), answer_to)
