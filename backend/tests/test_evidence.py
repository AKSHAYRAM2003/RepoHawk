"""A diagram records which commit it describes and which arrows are inferred."""

from unittest.mock import patch

from app.agents.graph import create_analysis_graph
from app.agents.nodes.critique import critique_node
from app.agents.nodes.facts import extract_facts
from app.agents.nodes.git_cloner import git_cloner_node
from app.agents.nodes.graph_builder import build_graph
from tests.repo_fixtures import FULL_STACK, parsed, write

SHA = "a" * 40


def clone(url):
    with patch("app.agents.nodes.git_cloner.Repo") as repo:
        repo.return_value.head.commit.hexsha = SHA
        return git_cloner_node({"repo_url": url, "repo_id": "evidence-test"})


def test_the_clone_step_records_a_link_to_the_analysed_commit():
    result = clone("github.com/acme/shop.git")

    assert result["source_url"] == f"https://github.com/acme/shop/blob/{SHA}/"


def test_the_link_survives_the_pipeline():
    with patch("app.agents.graph.git_cloner_node", lambda s: {"source_url": "u/"}), \
         patch("app.agents.graph.ast_parser_node", lambda s: {"current_step": "p"}), \
         patch("app.agents.graph.embedder_node", lambda s: {"current_step": "e"}), \
         patch("app.agents.graph.architect_node", lambda s: {"current_step": "a"}), \
         patch("app.agents.graph.critique_node", lambda s: {"current_step": "c"}):
        final = create_analysis_graph().invoke({"repo_url": "x", "repo_id": "y"})

    assert final["source_url"] == "u/"


def test_every_box_carries_the_commit_link():
    node = {"id": "a", "data": {"files": ["a.py"]}}

    result = critique_node({"reactflow_nodes": [node], "reactflow_edges": [], "source_url": "u/",
                            "parsed_files": [{"path": "a.py", "language": "python"}]})

    assert result["reactflow_nodes"][0]["data"]["source_url"] == "u/"


def test_only_links_matched_by_url_path_are_marked_unverified(tmp_path):
    write(tmp_path, FULL_STACK)
    edges = build_graph(extract_facts(str(tmp_path), parsed(tmp_path)))["edges"]

    assert [(e["source"], e["target"]) for e in edges if e.get("unverified")] == [
        ("frontend", "backend/app/api")
    ]
