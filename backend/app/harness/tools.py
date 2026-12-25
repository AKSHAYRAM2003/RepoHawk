"""Tools a model may call: declared once, arguments checked, output bounded."""
import logging
from dataclasses import dataclass, field
from typing import Callable, List, Type

from pydantic import BaseModel, ValidationError

logger = logging.getLogger("repohawk.harness")

MAX_OUTPUT_CHARS = 6_000


@dataclass
class ToolOutput:
    text: str
    files: List[str] = field(default_factory=list)  # repository files this result came from
    done: bool = False  # ends the run


@dataclass
class Tool:
    name: str
    description: str
    args: Type[BaseModel]
    run: Callable[[BaseModel], ToolOutput]


class ToolRegistry:
    def __init__(self, tools: List[Tool]):
        self._tools = {tool.name: tool for tool in tools}

    def tools(self) -> List[Tool]:
        return list(self._tools.values())

    def schemas(self) -> List[dict]:
        return [
            {"type": "function", "function": {
                "name": t.name, "description": t.description, "parameters": t.args.model_json_schema()}}
            for t in self._tools.values()
        ]

    def execute(self, name: str, args: dict) -> ToolOutput:
        """Never raises: the model reads the problem and can try something else."""
        tool = self._tools.get(name)
        if tool is None:
            return ToolOutput(f"Unknown tool: {name}")
        try:
            parsed = tool.args.model_validate(args)
        except ValidationError as error:
            # Say what to fix, without echoing the values back.
            reasons = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in error.errors()[:5])
            return ToolOutput(f"Invalid arguments for {name}: {reasons}")
        try:
            output = tool.run(parsed)
        except Exception:
            # The reason stays in the server log; it can hold paths or keys.
            logger.warning(f"Tool {name} failed", exc_info=True)
            return ToolOutput(f"{name} failed.")
        if len(output.text) > MAX_OUTPUT_CHARS:
            output.text = output.text[:MAX_OUTPUT_CHARS] + "\n... (cut)"
        return output
