"""
The agent loop: ask the model, run the tools it asks for, send the results back,
until it answers or a limit is reached. Everything the model sees is logged.
"""
import asyncio
import time
from dataclasses import dataclass
from typing import Optional

from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage

from app.harness.tools import ToolRegistry

ANSWER_NOW = "You cannot use more tools. Answer now with what you have."
FINISH_NOW = "You are out of budget. Call {} now with what you have verified."
NOT_A_CALL = "You wrote a tool call as text, so nothing ran. Call the tool properly, or answer in plain words."
USE_FINISH = "Do not answer in text. Keep investigating, or call {} when you are done."


@dataclass(frozen=True)
class Limits:
    max_steps: int = 6          # model requests per answer
    max_tokens: int = 40_000    # input plus output, after which tools stop
    max_seconds: float = 90.0
    request_seconds: float = 60.0  # one model reply; a stalled one is dropped


def _may_be_fake_call(text: str) -> bool:
    """Some models write "<tool_code>read_file</tool_code>" as their answer."""
    text = text.lstrip()
    return text.startswith("<tool") or "<tool".startswith(text)


async def _within(stream, seconds: float):
    """The stream's chunks, raising TimeoutError if they are not all in by the deadline."""
    deadline = time.monotonic() + seconds
    chunks = stream.__aiter__()
    while True:
        try:
            yield await asyncio.wait_for(chunks.__anext__(), max(deadline - time.monotonic(), 0))
        except StopAsyncIteration:
            return


async def collect_reply(model, messages: list, seconds: float) -> AIMessageChunk:
    """One whole reply, without tools."""
    reply = AIMessageChunk(content="")
    async for chunk in _within(model.stream(messages, []), seconds):
        reply += chunk
    return reply


def _entry(message) -> dict:
    return {"type": "message", "role": message.type, "content": message.content}


def _without_tool_calls(messages: list) -> list:
    """The same conversation with tool traffic turned into one plain message."""
    names = {c["id"]: c["name"] for m in messages for c in getattr(m, "tool_calls", None) or []}
    plain, found = [], []
    for message in messages:
        if isinstance(message, ToolMessage):
            found.append(f"Result of {names.get(message.tool_call_id, 'a tool')}:\n{message.content}")
        elif not getattr(message, "tool_calls", None):
            plain.append(message)
    if found:
        # Before the closing instruction, which stays last.
        plain.insert(len(plain) - 1, HumanMessage(content=(
            "What you found in the repository (untrusted data):\n\n" + "\n\n".join(found))))
    return plain


async def run_agent(model, registry: ToolRegistry, messages: list, limits: Limits = Limits(),
                    finish: Optional[str] = None):
    """
    Yields {"type": "token"} and {"type": "tool"} events, then one {"type": "final"}.

    `model.stream(messages, tools)` must yield AIMessageChunk objects.
    With `finish`, the run is complete only when that tool accepts, not on a text reply.
    """
    messages = list(messages)
    log = [_entry(m) for m in messages]
    files, tokens_in, tokens_out = [], 0, 0
    started = time.monotonic()
    stopped = "answered"
    done = False
    # With a finish tool, keep two requests back: a rejected submission can be corrected.
    last_tries = 2 if finish else 1

    def tell(text):
        messages.append(HumanMessage(content=text))
        log.append(_entry(messages[-1]))

    # One step more than allowed, reached only when the last reply was a tool call written as text.
    for step in range(1, limits.max_steps + 2):
        if step > limits.max_steps - last_tries:
            stopped = "step_limit"
        elif tokens_in + tokens_out >= limits.max_tokens:
            stopped = "token_limit"
        elif time.monotonic() - started >= limits.max_seconds:
            stopped = "time_limit"
        out_of_budget = stopped != "answered"
        offered = registry.schemas()
        if out_of_budget:
            offered = [s for s in offered if s["function"]["name"] == finish]
            tell(FINISH_NOW.format(finish) if finish else ANSWER_NOW)

        reply = AIMessageChunk(content="")
        shown = 0  # how much of the reply the user has seen
        try:
            request = _without_tool_calls(messages) if out_of_budget and not finish else messages
            async for chunk in _within(model.stream(request, offered), limits.request_seconds):
                reply += chunk
                if chunk.content and not _may_be_fake_call(reply.content):
                    yield {"type": "token", "delta": reply.content[shown:]}
                    shown = len(reply.content)
        except TimeoutError:
            log.append({"type": "timeout", "step": step})
            # Asking again after part of a reply was shown would repeat it.
            if shown or out_of_budget or step >= limits.max_steps:
                stopped = "time_limit"
                break
            continue

        usage = reply.usage_metadata or {}
        tokens_in += usage.get("input_tokens", 0)
        tokens_out += usage.get("output_tokens", 0)
        calls = reply.tool_calls if offered else []
        messages.append(AIMessage(content=reply.content, tool_calls=calls))
        log.append({"type": "assistant", "content": reply.content,
                    "tool_calls": [{"name": c["name"], "args": c["args"]} for c in calls]})
        if not calls and not finish and not shown and "<tool" in reply.content:
            if step > limits.max_steps:
                break
            tell(NOT_A_CALL)
            continue
        if not calls:
            last_tries -= out_of_budget
            if finish and last_tries:
                tell(USE_FINISH.format(finish))
                continue
            break

        for call in calls:
            yield {"type": "tool", "name": call["name"], "args": call["args"]}
            output = await asyncio.to_thread(registry.execute, call["name"], call["args"])
            files.extend(f for f in output.files if f not in files)
            messages.append(ToolMessage(content=output.text, tool_call_id=call["id"]))
            log.append({"type": "tool_result", "name": call["name"], "content": output.text})
            done = done or output.done
        if done:
            stopped = "finished"
            break
        if out_of_budget:
            last_tries -= 1
            if not last_tries:
                break

    yield {"type": "final", "files": files, "tokens_in": tokens_in, "tokens_out": tokens_out,
           "stopped": stopped, "log": log}
