"""
The agent loop: ask the model, run the tools it asks for, send the results back,
until it answers or a limit is reached. Everything the model sees is logged.
"""
import asyncio
import time
from dataclasses import dataclass

from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage

from app.harness.tools import ToolRegistry

ANSWER_NOW = "You cannot use more tools. Answer now with what you have."


@dataclass(frozen=True)
class Limits:
    max_steps: int = 6          # model requests per answer
    max_tokens: int = 40_000    # input plus output, after which tools stop
    max_seconds: float = 90.0


def _entry(message) -> dict:
    return {"type": "message", "role": message.type, "content": message.content}


async def run_agent(model, registry: ToolRegistry, messages: list, limits: Limits = Limits()):
    """
    Yields {"type": "token"} and {"type": "tool"} events, then one {"type": "final"}.

    `model.stream(messages, tools)` must yield AIMessageChunk objects.
    """
    messages = list(messages)
    log = [_entry(m) for m in messages]
    files, tokens_in, tokens_out = [], 0, 0
    started = time.monotonic()
    stopped = "answered"

    for step in range(1, limits.max_steps + 1):
        if step == limits.max_steps:
            stopped = "step_limit"
        elif tokens_in + tokens_out >= limits.max_tokens:
            stopped = "token_limit"
        elif time.monotonic() - started >= limits.max_seconds:
            stopped = "time_limit"
        offered = registry.schemas() if stopped == "answered" else []
        if not offered:
            messages.append(HumanMessage(content=ANSWER_NOW))
            log.append(_entry(messages[-1]))

        reply = AIMessageChunk(content="")
        async for chunk in model.stream(messages, offered):
            reply += chunk
            if chunk.content:
                yield {"type": "token", "delta": chunk.content}

        usage = reply.usage_metadata or {}
        tokens_in += usage.get("input_tokens", 0)
        tokens_out += usage.get("output_tokens", 0)
        calls = reply.tool_calls if offered else []
        messages.append(AIMessage(content=reply.content, tool_calls=calls))
        log.append({"type": "assistant", "content": reply.content,
                    "tool_calls": [{"name": c["name"], "args": c["args"]} for c in calls]})
        if not calls:
            break

        for call in calls:
            yield {"type": "tool", "name": call["name"], "args": call["args"]}
            output = await asyncio.to_thread(registry.execute, call["name"], call["args"])
            files.extend(f for f in output.files if f not in files)
            messages.append(ToolMessage(content=output.text, tool_call_id=call["id"]))
            log.append({"type": "tool_result", "name": call["name"], "content": output.text})

    yield {"type": "final", "files": files, "tokens_in": tokens_in, "tokens_out": tokens_out,
           "stopped": stopped, "log": log}
