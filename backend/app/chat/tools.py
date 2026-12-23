"""Read-only tools over one repository. Nothing here can change or leave it."""
import os
from typing import List

from pydantic import BaseModel, Field

from app.agents.nodes.ast_parser import (
    ENV_TEMPLATE_SUFFIXES, MAX_FILE_SIZE_BYTES, SECRET_EXTENSIONS, SECRET_FILES,
)
from app.harness.tools import Tool, ToolOutput, ToolRegistry
from app.providers.repo_index import RepoIndex

MAX_LINES = 200
MAX_LISTED = 200


class SearchArgs(BaseModel):
    query: str = Field(description="What to look for, in words or code.")


class ReadArgs(BaseModel):
    path: str = Field(description="File path relative to the repository root.")
    start_line: int = Field(default=1, ge=1)


class ListArgs(BaseModel):
    folder: str = Field(default="", description="Folder to list. Empty lists everything.")


class NoArgs(BaseModel):
    pass


def _is_private(path: str) -> bool:
    """Hidden files and credentials are never read, same rule as indexing."""
    parts = path.lower().split("/")
    name = parts[-1]
    if name.startswith(".env") and name.endswith(ENV_TEMPLATE_SUFFIXES):
        parts = parts[:-1]
    return (any(p.startswith(".") for p in parts)
            or name in SECRET_FILES or name.endswith(SECRET_EXTENSIONS))


def _read(index: RepoIndex, args: ReadArgs) -> ToolOutput:
    path = os.path.normpath(args.path)
    if os.path.isabs(path) or path.startswith("..") or _is_private(path):
        return ToolOutput("That path cannot be read.")

    if index.root:
        root = os.path.realpath(index.root)
        full = os.path.join(root, path)
        # Equal only when no part of the path is a symlink.
        if os.path.realpath(full) != full:
            return ToolOutput("That path cannot be read.")
        if os.path.isfile(full) and os.path.getsize(full) <= MAX_FILE_SIZE_BYTES:
            with open(full, encoding="utf-8", errors="replace") as handle:
                lines = handle.read().splitlines()
            window = lines[args.start_line - 1:args.start_line - 1 + MAX_LINES]
            text = "\n".join(f"{n}: {line}" for n, line in enumerate(window, args.start_line))
            return ToolOutput(f"{path} ({len(lines)} lines)\n{text}", files=[path])

    snippets = [text for _, text in index.chunks(path)]
    if not snippets:
        return ToolOutput(f"No file named {path}.")
    return ToolOutput(f"{path} (partial: indexed snippets only)\n" + "\n...\n".join(snippets), files=[path])


def repo_tools(index: RepoIndex, nodes: List[dict]) -> ToolRegistry:
    """`nodes` are the diagram's boxes."""

    def search(args: SearchArgs) -> ToolOutput:
        found = index.search(args.query)
        if not found:
            return ToolOutput("Nothing found.")
        text = "\n\n".join(f"### {path}\n{snippet[:900]}" for path, snippet in found)
        return ToolOutput(text, files=list(dict.fromkeys(path for path, _ in found)))

    def list_files(args: ListArgs) -> ToolOutput:
        folder = args.folder.strip("/")
        paths = sorted({p for p, _ in index.chunks()
                        if not folder or p == folder or p.startswith(folder + "/")})
        more = f"\n... and {len(paths) - MAX_LISTED} more" if len(paths) > MAX_LISTED else ""
        return ToolOutput("\n".join(paths[:MAX_LISTED]) + more or "No files there.")

    def architecture(args: NoArgs) -> ToolOutput:
        lines = [
            f"{n['id']}: {n['data'].get('label', '')} — {n['data'].get('description', '')}"
            f" | files: {', '.join(n['data'].get('files', [])[:8])}"
            for n in nodes
        ]
        return ToolOutput("\n".join(lines) or "No diagram is available.")

    return ToolRegistry([
        Tool("search_code", "Find code by meaning. Start here.", SearchArgs, search),
        Tool("read_file", "Read a file with line numbers.", ReadArgs, lambda a: _read(index, a)),
        Tool("list_files", "List indexed files in a folder.", ListArgs, list_files),
        Tool("get_architecture", "The components of this repository and their files.", NoArgs, architecture),
    ])
