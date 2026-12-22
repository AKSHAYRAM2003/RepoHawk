"""Tests for the eval scorer. Pure functions: no network, no model."""

import json
from pathlib import Path

import pytest

from evals.scoring import score_coverage, score_diagram, score_retrieval

EXPECTED = {
    "components": [
        {"id": "web", "aliases": ["web app", "frontend"], "paths": ["frontend/"]},
        {"id": "api", "aliases": ["fastapi", "api server"], "paths": ["backend/app/"]},
        {"id": "db", "aliases": ["postgresql", "postgres"], "paths": []},
    ],
    "edges": [["web", "api"], ["api", "db"]],
    "forbidden": ["mongodb", "stripe"],
}


def node(node_id, label, tech=""):
    return {"id": node_id, "data": {"label": label, "tech": tech}}


def test_recall_counts_expected_components_that_appear():
    result = score_diagram([node("a", "Web App"), node("b", "Server", "FastAPI")], [], EXPECTED)

    assert result["component_recall"] == pytest.approx(2 / 3)
    assert result["missing"] == ["db"]


def test_forbidden_services_are_reported_as_invented():
    result = score_diagram([node("a", "Database", "MongoDB"), node("b", "Stripe")], [], EXPECTED)

    assert result["invented"] == ["mongodb", "stripe"]


def test_precision_counts_boxes_that_match_nothing():
    result = score_diagram([node("a", "Web App"), node("b", "Blob Storage")], [], EXPECTED)

    assert result["component_precision"] == pytest.approx(0.5)


def test_aliases_match_whole_words_only():
    result = score_diagram([node("a", "Postgresqlish thing")], [], EXPECTED)

    assert "db" in result["missing"]


def test_edges_are_scored_in_either_direction():
    nodes = [node("a", "Web App"), node("b", "FastAPI"), node("c", "Blob Storage")]
    edges = [{"source": "b", "target": "a"}, {"source": "b", "target": "c"}]

    result = score_diagram(nodes, edges, EXPECTED)

    assert result["edge_precision"] == pytest.approx(0.5)
    assert result["edge_recall"] == pytest.approx(0.5)


def test_empty_diagram_scores_zero_without_crashing():
    result = score_diagram([], [], EXPECTED)

    assert result["component_recall"] == 0
    assert result["component_precision"] == 0
    assert result["edge_precision"] == 0


def test_coverage_only_counts_components_that_have_code():
    result = score_coverage(["frontend/src/page.tsx"], EXPECTED)

    assert result["coverage"] == pytest.approx(0.5)
    assert result["unseen"] == ["api"]


def test_retrieval_hit_needs_one_expected_file():
    cases = [
        (["a.py"], ["x.py", "a.py"]),
        (["b.py"], ["x.py"]),
        ([], ["x.py"]),  # unanswerable: not part of the hit rate
    ]

    result = score_retrieval(cases)

    assert result == {"hit_rate": 0.5, "scored": 2}


DATASETS = sorted((Path(__file__).parent.parent / "evals" / "dataset").glob("*.json"))


def test_dataset_has_five_repos_and_one_held_out():
    repos = [json.loads(p.read_text()) for p in DATASETS]

    assert len(repos) == 5
    assert sum(r["holdout"] for r in repos) == 1


@pytest.mark.parametrize("path", DATASETS, ids=lambda p: p.stem)
def test_dataset_is_pinned_and_self_consistent(path):
    repo = json.loads(path.read_text())
    ids = [c["id"] for c in repo["components"]]

    assert len(repo["commit"]) == 40
    assert len(ids) == len(set(ids))
    assert all(a in ids and b in ids for a, b in repo["edges"])
    assert len(repo["questions"]) >= 10
