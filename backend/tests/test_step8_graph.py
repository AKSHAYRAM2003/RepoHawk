"""The analysis pipeline runs each step once, in order."""

from unittest.mock import patch

from app.agents.graph import create_analysis_graph

STEPS = ["git_cloner_node", "ast_parser_node", "embedder_node", "architect_node", "critique_node"]


def test_each_step_runs_once_in_order():
    calls = []

    def step(name):
        return lambda state: calls.append(name) or {"current_step": name}

    patches = [patch(f"app.agents.graph.{name}", step(name)) for name in STEPS]
    for p in patches:
        p.start()
    try:
        create_analysis_graph().invoke({"repo_url": "https://github.com/test/repo", "repo_id": "test-id"})
    finally:
        for p in patches:
            p.stop()

    assert calls == STEPS
