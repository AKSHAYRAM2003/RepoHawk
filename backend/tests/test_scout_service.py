"""A Scout run is saved as it goes, and always ends in a clear state."""
import asyncio

from app.scout.service import drive


def run(events, stop_after=None):
    saved = []

    async def save(fields):
        saved.append(fields)

    async def main():
        task = asyncio.ensure_future(drive("Add a limit", events(), save))
        if stop_after is None:
            return await task
        await asyncio.sleep(stop_after)
        task.cancel()
        await task

    asyncio.run(main())
    return saved


BRIEF = {"summary": "s", "changes": [{"path": "a.py", "why": "w"}]}


def final(brief=BRIEF):
    return {"type": "brief", "brief": brief, "nodes": ["api"], "stopped": "finished",
            "tokens_in": 5, "tokens_out": 1, "rejections": 0, "log": [{"type": "assistant"}]}


def test_steps_are_saved_as_they_happen_and_the_brief_at_the_end():
    async def events():
        yield {"type": "thought", "text": "look"}
        yield {"type": "tool", "name": "read_file", "args": {"path": "a.py"}}
        yield final()

    saved = run(events)
    assert [len(s["events"]) for s in saved[:2]] == [1, 2]
    end = saved[-1]
    assert end["status"] == "done" and end["brief"] == BRIEF and end["nodes"] == ["api"]
    assert "`a.py`" in end["markdown"] and end["tokens_in"] == 5 and end["log"]


def test_no_brief_is_a_failed_run():
    async def events():
        yield final(brief=None)

    assert run(events)[-1]["status"] == "failed"


def test_an_error_is_recorded_without_its_details():
    async def events():
        raise RuntimeError("secret key sk-123")
        yield

    end = run(events)[-1]
    assert end["status"] == "failed" and "sk-123" not in str(end)


def test_stopping_is_recorded():
    async def events():
        yield {"type": "thought", "text": "look"}
        await asyncio.sleep(5)

    assert run(events, stop_after=0.05)[-1]["status"] == "stopped"
