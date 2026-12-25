"""Work that has to be stoppable runs in its own process, and stopping it ends everything it started."""
import asyncio
import os
import subprocess
import sys
import time

import pytest

from app.core.apart import run_apart


def add(a, b):
    print("noise that is not the answer")
    return {"sum": a + b}


def refuse(token):
    raise ValueError("no")


def start_a_child_and_wait(pid_file):
    """Like a download: this process waits for git, which does the work."""
    child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
    with open(pid_file + ".part", "w") as handle:
        handle.write(f"{os.getpid()} {child.pid}")
    os.rename(pid_file + ".part", pid_file)
    child.wait()


# The other process starts in the backend folder and has to find these by their full name.
for function in (add, refuse, start_a_child_and_wait):
    function.__module__ = "tests.test_apart"


def alive(pid):
    state = subprocess.run(["ps", "-o", "stat=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
    return bool(state) and not state.startswith("Z")


def pids_once_started(path):
    for _ in range(200):
        if path.exists():
            return [int(pid) for pid in path.read_text().split()]
        time.sleep(0.05)
    raise AssertionError("it never started")


def all_gone(pids):
    for _ in range(40):
        if not any(alive(pid) for pid in pids):
            return True
        time.sleep(0.05)
    return False


def test_it_returns_what_the_function_returns():
    assert asyncio.run(run_apart(add, a=2, b=3)) == {"sum": 5}


def test_a_failure_is_raised_without_the_values_it_was_given():
    with pytest.raises(RuntimeError) as error:
        asyncio.run(run_apart(refuse, token="ghp_private"))
    assert "ghp_private" not in str(error.value)


def test_stopping_ends_the_process_and_everything_it_started(tmp_path):
    path = tmp_path / "pids"

    async def main():
        task = asyncio.create_task(run_apart(start_a_child_and_wait, pid_file=str(path)))
        pids = await asyncio.to_thread(pids_once_started, path)
        assert all(alive(pid) for pid in pids)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        return pids

    assert all_gone(asyncio.run(main()))


def test_running_out_of_time_ends_it_too(tmp_path):
    async def main():
        await run_apart(start_a_child_and_wait, seconds=0.2, pid_file=str(tmp_path / "pids"))

    with pytest.raises(asyncio.TimeoutError):
        asyncio.run(main())
