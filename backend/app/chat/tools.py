"""Read-only tools over one repository. Nothing here can change or leave it."""
import os
import re
from collections import Counter
from typing import List, Optional, Sequence

from pydantic import BaseModel, Field

from app.agents.nodes.ast_parser import (
    BINARY_EXTENSIONS, SKIP_DIRS,
    ENV_TEMPLATE_SUFFIXES, SECRET_EXTENSIONS, SECRET_FILES,
)
from app.agents.nodes.facts import JS_IMPORT, _python_imports, _resolve_js, _resolve_python
from app.harness.tools import Tool, ToolOutput, ToolRegistry
from app.providers.repo_index import RepoIndex

MAX_LINES = 200
MAX_READ_BYTES = 5_000_000  # only MAX_LINES of it are returned
MAX_LISTED = 200
MAX_MATCHES = 40
MAX_LISTED_FILES = 30
NO_LINKS = ("(none found) The map sees imports only. Before saying it stands alone, search the code for other "
            "ways it may connect, such as starting a program, a network call or a message.")


class SearchArgs(BaseModel):
    query: str = Field(description="What to look for, in words or code.")


class ReadArgs(BaseModel):
    path: str = Field(description="File path relative to the repository root.")
    start_line: int = Field(default=1, ge=1)


class SearchTextArgs(BaseModel):
    text: str = Field(description="Exact text to find, such as a function name.", min_length=2)
    whole_word: bool = False
    folder: str = Field(default="", description="Only look in this folder. Empty looks everywhere.")


class ListArgs(BaseModel):
    folder: str = Field(default="", description="Folder to list. Empty lists the whole repository.")


class ArchitectureArgs(BaseModel):
    component: str = Field(default="", description="A component's name or id, to see its files and "
                                                   "the files behind each of its links. Empty shows all.")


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
        if os.path.isfile(full) and os.path.getsize(full) <= MAX_READ_BYTES:
            with open(full, encoding="utf-8", errors="replace") as handle:
                lines = handle.read().splitlines()
            window = lines[args.start_line - 1:args.start_line - 1 + MAX_LINES]
            text = "\n".join(f"{n}: {line}" for n, line in enumerate(window, args.start_line))
            return ToolOutput(f"{path} ({len(lines)} lines)\n{text}", files=[path])

    snippets = [text for _, text in index.chunks(path)]
    if not snippets:
        return ToolOutput(f"No file named {path}.")
    return ToolOutput(f"{path} (partial: indexed snippets only)\n" + "\n...\n".join(snippets), files=[path])


def _text_of(index: RepoIndex, path: str) -> Optional[str]:
    """The file's text if it may be read and exists, else None."""
    path = os.path.normpath(path)
    if os.path.isabs(path) or path.startswith("..") or _is_private(path):
        return None
    if index.root:
        root = os.path.realpath(index.root)
        full = os.path.join(root, path)
        if os.path.realpath(full) != full or not os.path.isfile(full):
            return None
        with open(full, encoding="utf-8", errors="replace") as handle:
            return handle.read()
    snippets = [text for _, text in index.chunks(path)]
    return "\n".join(snippets) if snippets else None


def _imports_among(index: RepoIndex, path: str, files: set) -> List[str]:
    """Which of `files` this file imports, resolved the way the diagram's links were."""
    text = _text_of(index, path) or ""
    if path.endswith(".py"):
        found = {_resolve_python(module, path, files) for module in _python_imports(text)}
    else:
        found = {_resolve_js(spec, path, files, "", {}) for spec in JS_IMPORT.findall(text)}
    return sorted(found - {""})


def _in_folder(path: str, folder: str) -> bool:
    return not folder or path == folder or path.startswith(folder + "/")


def _top_level(paths: List[str], folder: str) -> List[str]:
    """What sits directly in the folder; each subfolder as one line with its file count."""
    start = len(folder) + 1 if folder else 0
    files = [p for p in paths if "/" not in p[start:]]
    inside = Counter(p[:p.index("/", start) + 1] for p in paths if "/" in p[start:])
    return [f"{name} ({count} files)" for name, count in inside.items()] + files


def repo_paths(index: RepoIndex) -> List[str]:
    """Every readable file. From disk when we have it: the index leaves out large files."""
    if not index.root:
        return sorted({p for p, _ in index.chunks()})
    paths = []
    for folder, subfolders, names in os.walk(index.root):  # links are not followed
        subfolders[:] = [d for d in subfolders if d not in SKIP_DIRS and not d.startswith(".")]
        for name in names:
            full = os.path.join(folder, name)
            path = os.path.relpath(full, index.root)
            if not _is_private(path) and not os.path.islink(full):
                paths.append(path)
    return sorted(paths)


def repo_tools(index: RepoIndex, nodes: List[dict], edges: Sequence[dict] = ()) -> ToolRegistry:
    """`nodes` and `edges` are the diagram's boxes and links."""

    def search(args: SearchArgs) -> ToolOutput:
        found = index.search(args.query)
        if not found:
            return ToolOutput("Nothing found.")
        text = "\n\n".join(f"### {path}\n{snippet[:900]}" for path, snippet in found)
        return ToolOutput(text, files=list(dict.fromkeys(path for path, _ in found)))

    def list_files(args: ListArgs) -> ToolOutput:
        folder = args.folder.strip("/")
        paths = [p for p in repo_paths(index) if _in_folder(p, folder)]
        if len(paths) > MAX_LISTED:
            paths = _top_level(paths, folder)
        more = f"\n... and {len(paths) - MAX_LISTED} more" if len(paths) > MAX_LISTED else ""
        return ToolOutput("\n".join(paths[:MAX_LISTED]) + more or "No files there.")

    def search_text(args: SearchTextArgs) -> ToolOutput:
        pattern = re.escape(args.text)
        if args.whole_word:
            pattern = rf"(?<!\w){pattern}(?!\w)"
        wanted = re.compile(pattern, re.IGNORECASE)
        raw = args.text.lower().encode()
        folder = args.folder.strip("/")
        matches, files = [], []
        for path in repo_paths(index):
            if not _in_folder(path, folder) or os.path.splitext(path)[1].lower() in BINARY_EXTENSIONS:
                continue
            if index.root and raw.isascii():  # rules out most files without decoding them
                with open(os.path.join(index.root, path), "rb") as handle:
                    if raw not in handle.read().lower():
                        continue
            text = _text_of(index, path) or ""
            if not wanted.search(text):
                continue
            files.append(path)
            matches += [f"{path}:{number}: {line.strip()[:160]}"
                        for number, line in enumerate(text.splitlines(), 1) if wanted.search(line)]
            if len(matches) >= MAX_MATCHES:
                break
        return ToolOutput("\n".join(matches[:MAX_MATCHES]) or "No matches.", files=files)

    labels = {n["id"]: n["data"].get("label") or n["id"] for n in nodes}

    def link(edge: dict) -> str:
        source, target = (labels.get(edge[end], edge[end]) for end in ("source", "target"))
        return f"{source} -> {target} ({edge.get('label') or 'uses'})"

    def behind(edge: dict, shown: int) -> List[str]:
        """The link, then the files that make it and what each one imports from the other side."""
        evidence = edge.get("evidence") or []
        reached = next((set(n["data"].get("files", [])) for n in nodes if n["id"] == edge["target"]), set())
        lines = [f"{link(edge)}, {len(evidence)} files:"]
        for path in evidence[:shown]:
            imported = _imports_among(index, path, reached)
            lines.append(f"  {path}" + (f" imports {', '.join(imported[:3])}" if imported else ""))
        if len(evidence) > shown:
            lines.append(f"  ... and {len(evidence) - shown} more")
        return lines

    def architecture(args: ArchitectureArgs) -> ToolOutput:
        if not nodes:
            return ToolOutput("No diagram is available.")
        name = args.component.strip().lower()
        node = next((n for n in nodes if name in (n["id"].lower(), labels[n["id"]].lower())), None)
        if name and not node:
            return ToolOutput(f"No component has that name. Components: {', '.join(labels.values())}")
        if node:
            files = node["data"].get("files", [])
            # Too many to name: show how they are spread over the folders.
            listed = files if len(files) <= 10 else _top_level(files, os.path.commonpath(files))
            own = [e for e in edges if node["id"] in (e["source"], e["target"])]
            shown = 6 if len(own) <= 4 else 2  # keeps a busy component within the output limit
            links = [line for e in own for line in behind(e, shown)]
            lines = [f"{node['id']}: {labels[node['id']]} — {node['data'].get('description', '')}",
                     "Links:", *(links or [NO_LINKS]), f"Files ({len(files)}):", *listed[:MAX_LISTED_FILES]]
        else:
            lines = [f"{n['id']}: {labels[n['id']]} — {n['data'].get('description', '')}"
                     f" | {len(n['data'].get('files', []))} files" for n in nodes]
            lines += ["Links:", *map(link, edges)] if edges else []
        return ToolOutput("\n".join(lines))

    return ToolRegistry([
        Tool("search_code", "Find code by meaning. In a large repository it covers only some files.",
             SearchArgs, search),
        Tool("search_text", "Find exact text in every file, e.g. who uses a function.", SearchTextArgs, search_text),
        Tool("read_file", "Read a file with line numbers.", ReadArgs, lambda a: _read(index, a)),
        Tool("list_files", "List a folder. A large one shows its subfolders with file counts.", ListArgs, list_files),
        Tool("get_architecture", "The components of this repository and how they connect.",
             ArchitectureArgs, architecture),
    ])
