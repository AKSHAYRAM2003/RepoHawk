"""Which files matter most, and which of them someone has shown they understand. No AI here."""
import hashlib
import re
from typing import Dict, List, Optional

from app.agents.nodes.ast_parser import ast_parser_node
from app.agents.nodes.facts import extract_facts

MIN_LINES = 10          # shorter files leave nothing worth asking
MIN_LOGIC = 3           # nor do files that only list fields or draw something
DECISION = re.compile(r"\b(if|elif|else|for|while|try|except|catch|finally|raise|throw|switch|case|match|await)\b|&&|\|\||\?\?")
SAME_CODE = 0.8         # share of lines that must survive for an old answer to still count
ANSWERS_FOR_GREEN = 2
KEY_FILES = 5           # per diagram box


def _fingerprint(text: str) -> List[str]:
    lines = {line.strip() for line in text.splitlines()} - {""}
    return sorted(hashlib.sha256(line.encode()).hexdigest()[:10] for line in lines)


def scan(root: str, previous: Optional[Dict[str, dict]] = None) -> Dict[str, dict]:
    """Every application file with its size, dependents, and whether it changed since `previous`."""
    parsed = ast_parser_node({"cloned_path": root})["parsed_files"]
    text = {f["path"]: f["content"] for f in parsed}
    found = extract_facts(root, parsed)["files"]
    dependents = {path: 0 for path in found}
    for info in found.values():
        for target in info["depends_on"]:
            if target in dependents:
                dependents[target] += 1
    files = {}
    for path in found:
        fingerprint = _fingerprint(text[path])
        old = (previous or {}).get(path)
        files[path] = {
            "dependents": dependents[path],
            "lines": sum(1 for line in text[path].splitlines() if line.strip()),
            "logic": len(DECISION.findall(text[path])),
            "fingerprint": fingerprint,
            "changed": bool(previous) and (old is None or old["fingerprint"] != fingerprint),
        }
    return files


def _still_applies(answer: dict, file: dict) -> bool:
    before, now = set(answer["fingerprint"]), set(file["fingerprint"])
    return len(before & now) >= SAME_CODE * len(before | now)


def file_state(file: dict, history: List[dict]) -> str:
    """`history` is this file's questions. Only right answers about today's code count."""
    right = sum(1 for h in history if h["status"] == "answered" and h["correct"] and _still_applies(h, file))
    return "green" if right >= ANSWERS_FOR_GREEN else "amber" if right else "red"


def importance(file: dict) -> float:
    """Behaviour first, weighted by how much of the code relies on it."""
    return min(file["logic"], 40) * (1 + min(file["dependents"], 10) / 3) * (1.5 if file["changed"] else 1)


def _by_path(history: List[dict]) -> Dict[str, List[dict]]:
    grouped: Dict[str, List[dict]] = {}
    for item in history:
        grouped.setdefault(item["path"], []).append(item)
    return grouped


def states(files: Dict[str, dict], history: List[dict]) -> Dict[str, str]:
    grouped = _by_path(history)
    return {path: file_state(file, grouped.get(path, [])) for path, file in files.items()}


def ranked(files: Dict[str, dict]) -> List[str]:
    """Files worth understanding, most important first."""
    return sorted((p for p, f in files.items() if f["lines"] >= MIN_LINES and f["logic"] >= MIN_LOGIC),
                  key=lambda p: (-importance(files[p]), p))


def pick_file(files: Dict[str, dict], history: List[dict], changed_only: bool = False) -> Optional[str]:
    """The most important file that is not yet understood and was not skipped or failed for this code."""
    grouped = _by_path(history)
    now = states(files, history)
    for path in ranked(files):
        if changed_only and not files[path]["changed"]:
            continue
        passed_over = any(h["status"] in ("skipped", "failed") and _still_applies(h, files[path])
                          for h in grouped.get(path, []))
        if now[path] != "green" and not passed_over:
            return path
    return None


def box_states(nodes: List[dict], of_file: Dict[str, str]) -> Dict[str, str]:
    boxes = {}
    for node in nodes:
        found = {of_file[p] for p in node["data"].get("files", []) if p in of_file}
        if found:
            boxes[node["id"]] = found.pop() if len(found) == 1 else "amber"
    return boxes


def key_files(nodes: List[dict], files: Dict[str, dict]) -> List[str]:
    """The few files that decide each box's colour, most important first."""
    order = ranked(files)
    chosen = {p for node in nodes for p in [q for q in order if q in node["data"].get("files", [])][:KEY_FILES]}
    return [p for p in order if p in chosen]


def reason(file: dict) -> str:
    """Why this file matters, in words."""
    count = file["dependents"]
    parts = [f"{count} file{'' if count == 1 else 's'} depend{'s' if count == 1 else ''} on it"] if count else []
    if file["changed"]:
        parts.append("changed since the last check")
    return ", ".join(parts) or f"{file['lines']} lines of code"
