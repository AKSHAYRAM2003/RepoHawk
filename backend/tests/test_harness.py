"""The agent loop and tool registry, driven by a scripted model (no API key needed)."""
import asyncio

from langchain_core.messages import AIMessageChunk, HumanMessage, ToolMessage
from pydantic import BaseModel

from app.harness.loop import Limits, run_agent
from app.harness.tools import Tool, ToolOutput, ToolRegistry


class EchoArgs(BaseModel):
    text: str


def echo(args):
    return ToolOutput(f"echo:{args.text}", files=[f"{args.text}.py"])


def registry(run=echo):
    return ToolRegistry([Tool("echo", "Repeat text.", EchoArgs, run)])


def call(name="echo", args='{"text": "a"}', call_id="c1"):
    return AIMessageChunk(content="", tool_call_chunks=[
        {"name": name, "args": args, "id": call_id, "index": 0}])


def say(text):
    return AIMessageChunk(content=text)


class FakeModel:
    """Replays one scripted turn per request and remembers what it was sent."""

    def __init__(self, *turns, tokens=(10, 2)):
        self.turns, self.requests, self.tokens = list(turns), [], tokens

    async def stream(self, messages, tools):
        self.requests.append((list(messages), tools))
        turn = self.turns.pop(0) if len(self.turns) > 1 else self.turns[0]
        for chunk in turn:
            yield chunk
        sent, received = self.tokens
        yield AIMessageChunk(content="", usage_metadata={
            "input_tokens": sent, "output_tokens": received, "total_tokens": sent + received})


def run(model, tools=None, limits=Limits()):
    async def collect():
        return [e async for e in run_agent(model, tools or registry(), [HumanMessage(content="q")], limits)]

    return asyncio.run(collect())


def of(events, kind):
    return [e for e in events if e["type"] == kind]


def tool_results(model):
    return [m for m in model.requests[-1][0] if isinstance(m, ToolMessage)]


def test_answers_without_tools():
    events = run(FakeModel([say("Hel"), say("lo")]))
    assert "".join(e["delta"] for e in of(events, "token")) == "Hello"
    assert events[-1]["type"] == "final"
    assert events[-1]["stopped"] == "answered"


def test_runs_a_tool_and_sends_its_result_back():
    model = FakeModel([call()], [say("done")])
    events = run(model)
    assert of(events, "tool") == [{"type": "tool", "name": "echo", "args": {"text": "a"}}]
    assert tool_results(model)[0].content == "echo:a"
    assert events[-1]["files"] == ["a.py"]


def test_adds_up_tokens_across_steps():
    events = run(FakeModel([call()], [say("done")]))
    assert (events[-1]["tokens_in"], events[-1]["tokens_out"]) == (20, 4)


def test_unknown_tool_is_reported_to_the_model():
    model = FakeModel([call(name="delete_everything")], [say("ok")])
    run(model)
    assert "Unknown tool" in tool_results(model)[0].content


def test_invalid_arguments_are_reported_to_the_model():
    model = FakeModel([call(args='{"wrong": 1}')], [say("ok")])
    run(model)
    assert "Invalid arguments" in tool_results(model)[0].content


def test_a_failing_tool_does_not_end_the_run():
    def boom(args):
        raise RuntimeError("secret /server/path")

    model = FakeModel([call()], [say("ok")])
    events = run(model, registry(boom))
    assert "failed" in tool_results(model)[0].content
    assert "/server/path" not in tool_results(model)[0].content
    assert events[-1]["stopped"] == "answered"


def test_long_tool_results_are_cut():
    model = FakeModel([call()], [say("ok")])
    run(model, registry(lambda args: ToolOutput("x" * 50_000)))
    assert len(tool_results(model)[0].content) < 7_000


def test_step_limit_forces_a_final_answer_without_tools():
    class Looper(FakeModel):
        async def stream(self, messages, tools):
            self.requests.append((list(messages), tools))
            yield call() if tools else say("best effort")

    model = Looper([])
    events = run(model, limits=Limits(max_steps=3))
    assert len(model.requests) == 3
    assert model.requests[-1][1] == []
    assert events[-1]["stopped"] == "step_limit"


def test_token_limit_stops_offering_tools():
    model = FakeModel([call()], [say("enough")], tokens=(5_000, 10))
    events = run(model, limits=Limits(max_tokens=1_000))
    assert model.requests[-1][1] == []
    assert events[-1]["stopped"] == "token_limit"


def test_log_holds_everything_the_model_saw():
    events = run(FakeModel([call()], [say("done")]))
    log = events[-1]["log"]
    assert [entry["type"] for entry in log] == ["message", "assistant", "tool_result", "assistant"]
    assert log[0]["content"] == "q"
    assert log[2]["content"] == "echo:a"


class Stalls(FakeModel):
    """Goes silent on the first request, as a provider sending only keep-alives does."""

    async def stream(self, messages, tools):
        if not self.requests:
            self.requests.append((list(messages), tools))
            await asyncio.sleep(5)
        async for chunk in super().stream(messages, tools):
            yield chunk


def test_a_stalled_request_is_dropped_and_asked_again():
    model = Stalls([say("hello")])
    events = run(model, limits=Limits(request_seconds=0.05))
    assert len(model.requests) == 2
    assert events[-1]["stopped"] == "answered"
    assert [e["delta"] for e in events if e["type"] == "token"] == ["hello"]


def test_a_reply_that_stalls_halfway_ends_the_run():
    class Halfway(FakeModel):
        async def stream(self, messages, tools):
            self.requests.append((list(messages), tools))
            yield say("half")
            await asyncio.sleep(5)

    model = Halfway([])
    events = run(model, limits=Limits(request_seconds=0.05))
    assert len(model.requests) == 1 and events[-1]["stopped"] == "time_limit"


def test_the_last_request_hands_over_findings_as_plain_text():
    # Some models keep calling tools while a tool conversation is in front of them,
    # even with none offered, and so write no answer.
    model = FakeModel([call()], [say("done")])
    run(model, limits=Limits(max_steps=2))

    messages, tools = model.requests[-1]
    assert tools == []
    assert not any(getattr(m, "tool_calls", None) or m.type == "tool" for m in messages)
    assert "Result of echo" in messages[-2].content and messages[0].content == "q"
    assert "cannot use more tools" in messages[-1].content


FAKE_CALL = [say("<tool"), say("_code>\nread_file\n</tool_code>")]


def test_a_tool_call_written_as_text_is_not_shown_as_the_answer():
    model = FakeModel(FAKE_CALL, [say("The real answer.")])
    assert "".join(e["delta"] for e in of(run(model), "token")) == "The real answer."


def test_a_tool_call_written_as_text_on_the_last_step_gets_one_more_try():
    model = FakeModel(FAKE_CALL, FAKE_CALL, [say("The real answer.")])
    assert "".join(e["delta"] for e in of(run(model, limits=Limits(max_steps=2)), "token")) == "The real answer."
    model = FakeModel(FAKE_CALL)
    assert not of(run(model, limits=Limits(max_steps=2)), "token") and len(model.requests) == 3


def test_an_answer_that_starts_with_a_tag_is_kept():
    assert "".join(e["delta"] for e in of(run(FakeModel([say("<"), say("div> is a tag")])), "token")) == "<div> is a tag"
