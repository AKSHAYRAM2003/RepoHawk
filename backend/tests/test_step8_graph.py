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


def test_a_failed_copy_stops_the_run_and_keeps_its_own_error():
    calls = []

    def failed_copy(state):
        return {"error": "copy failed", "current_step": "error"}

    def step(name):
        return lambda state: calls.append(name) or {"error": "a later error"}

    patches = [patch("app.agents.graph.git_cloner_node", failed_copy)]
    patches += [patch(f"app.agents.graph.{name}", step(name)) for name in STEPS[1:]]
    for p in patches:
        p.start()
    try:
        result = create_analysis_graph().invoke({"repo_url": "https://github.com/test/repo", "repo_id": "test-id"})
    finally:
        for p in patches:
            p.stop()

    assert calls == []
    assert result["error"] == "copy failed"
