"""Scout's tools: the read-only repository tools, a to-do list and the brief."""
import json
import os
import re
from typing import List, Optional, Tuple

from pydantic import BaseModel, Field, field_validator

from app.chat.tools import _text_of, repo_paths, repo_tools
from app.harness.tools import Tool, ToolOutput, ToolRegistry
from app.providers.repo_index import RepoIndex

MAX_REJECTIONS = 1


def parse_text_list(*fields: str):
    """Smaller models often send a nested list as a JSON string; accept that."""
    def parse(value):
        if isinstance(value, str):
            try:
                return json.loads(value)
            except ValueError:
                return value
        return value

    return field_validator(*fields, mode="before")(parse)


class PlanItem(BaseModel):
    step: str
    done: bool = False


class PlanArgs(BaseModel):
    items: List[PlanItem]


class Change(BaseModel):
    path: str
    why: str
    symbols: List[str] = Field(default_factory=list, description="Existing functions or classes to change.")
    new_file: bool = False


class BriefArgs(BaseModel):
    summary: str
    changes: List[Change] = Field(description="Files to change, in the order to change them.")
    risks: List[str] = Field(default_factory=list)
    tests: List[str] = Field(default_factory=list)
    unknowns: List[str] = Field(default_factory=list, description="What you could not establish.")

    _text_lists = parse_text_list("changes", "risks", "tests", "unknowns")


def _check(index: RepoIndex, change: Change, folders: set) -> Tuple[Optional[dict], List[str]]:
    """The change with only what is true of the code (None if the file is wrong), and what was not."""
    path = os.path.normpath(change.path)
    kept = {**change.model_dump(), "path": path}
    text = _text_of(index, path)
    if change.new_file:
        if text is not None:
            return None, [f"{path} already exists, so it is not a new file"]
        if os.path.dirname(path) not in folders:
            return None, [f"the folder for new file {path} does not exist"]
        return kept, []
    if text is None:
        return None, [f"{path} does not exist"]
    missing = [s for s in change.symbols
               if not re.search(rf"(?<!\w){re.escape(s.split('.')[-1])}(?!\w)", text)]
    kept["symbols"] = [s for s in change.symbols if s not in missing]
    return kept, [f"{path} has no `{s}`" for s in missing]


def scout_tools(index: RepoIndex, nodes: List[dict], state: Optional[dict] = None) -> ToolRegistry:
    """`state` receives the plan, the accepted brief and the number of rejections."""
    state = {} if state is None else state
    state.setdefault("rejections", 0)

    def update_plan(args: PlanArgs) -> ToolOutput:
        state["plan"] = [item.model_dump() for item in args.items]
        return ToolOutput("Plan saved.")

    def submit_brief(args: BriefArgs) -> ToolOutput:
        folders = {""}
        for path in repo_paths(index):
            while path := os.path.dirname(path):
                folders.add(path)
        checked = [_check(index, change, folders) for change in args.changes]
        problems = [p for _, found in checked for p in found]
        brief = args.model_dump()
        brief["changes"] = [change for change, _ in checked if change]
        brief["unknowns"] += [f"Removed because it could not be verified: {p}" for p in problems]
        if brief["changes"] or not problems:
            state["brief"] = brief  # kept even if sent back, in case there is no request left
        if problems and state["rejections"] < MAX_REJECTIONS:
            state["rejections"] += 1
            return ToolOutput("Rejected. Check these against the code and submit again:\n- " + "\n- ".join(problems))
        return ToolOutput("Accepted.", done=True)

    return ToolRegistry([
        *repo_tools(index, nodes).tools(),
        Tool("update_plan", "Write or tick off your to-do list.", PlanArgs, update_plan),
        Tool("submit_brief", "Finish: submit the verified change brief.", BriefArgs, submit_brief),
    ])
