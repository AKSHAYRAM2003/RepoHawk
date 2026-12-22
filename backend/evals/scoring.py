"""
Scores analysis output against a hand-written answer key.

Matching is by whole-word alias on a box's label and tech. It is deliberately
simple so a score can be explained by reading the answer key; descriptions are
ignored because they mention neighbouring components.
"""

import re
from typing import Dict, Iterable, List, Tuple


def _mentions(text: str, term: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(term.lower())}(?![a-z0-9])", text) is not None


def _ratio(part: int, whole: int) -> float:
    return part / whole if whole else 0.0


def score_diagram(nodes: List[Dict], edges: List[Dict], expected: Dict) -> Dict:
    matches = {}
    texts = []
    for n in nodes:
        data = n.get("data", {})
        text = f"{data.get('label', '')} {data.get('tech', '')}".lower()
        texts.append(text)
        matches[n.get("id")] = {
            c["id"] for c in expected["components"] if any(_mentions(text, a) for a in c["aliases"])
        }

    found = set().union(*matches.values()) if matches else set()
    wanted = [c["id"] for c in expected["components"]]

    wanted_edges = {frozenset(e) for e in expected["edges"]}
    correct, covered = 0, set()
    for e in edges:
        hits = {
            frozenset((a, b))
            for a in matches.get(e.get("source"), ())
            for b in matches.get(e.get("target"), ())
        } & wanted_edges
        correct += bool(hits)
        covered |= hits

    return {
        "component_recall": _ratio(len(found), len(wanted)),
        "component_precision": _ratio(sum(bool(m) for m in matches.values()), len(nodes)),
        "edge_precision": _ratio(correct, len(edges)),
        "edge_recall": _ratio(len(covered), len(wanted_edges)),
        "invented": sorted(t for t in expected["forbidden"] if any(_mentions(x, t) for x in texts)),
        "missing": [c for c in wanted if c not in found],
    }


def score_coverage(visible_paths: Iterable[str], expected: Dict) -> Dict:
    """Share of code-backed components with at least one file that was seen."""
    visible = list(visible_paths)
    with_code = [c for c in expected["components"] if c["paths"]]
    unseen = [
        c["id"] for c in with_code
        if not any(v.startswith(p) for v in visible for p in c["paths"])
    ]
    return {"coverage": _ratio(len(with_code) - len(unseen), len(with_code)), "unseen": unseen}


def score_retrieval(cases: List[Tuple[List[str], List[str]]]) -> Dict:
    """`cases` pairs expected files with retrieved files. No expected files: not scored."""
    scored = [(want, got) for want, got in cases if want]
    hits = sum(bool(set(want) & set(got)) for want, got in scored)
    return {"hit_rate": _ratio(hits, len(scored)), "scored": len(scored)}
