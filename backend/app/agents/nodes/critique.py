"""
Step 7: Verification Node
Code checks only, no model: drops anything that cannot be proved and reports
how much of the code could actually be analysed.

Keeps the name "critique" because the UI's progress steps are keyed on it.
"""

from typing import Any, Dict

from app.agents.nodes.facts import analysed_share


def critique_node(state: Dict[str, Any]) -> Dict[str, Any]:
    nodes, seen = [], set()
    for node in state.get("reactflow_nodes", []):
        node_id = node.get("id")
        if node_id and node_id not in seen and node.get("data", {}).get("files"):
            seen.add(node_id)
            nodes.append(node)

    all_edges = state.get("reactflow_edges", [])
    edges = [
        e for e in all_edges
        if e.get("source") in seen and e.get("target") in seen and e.get("evidence")
    ]

    if not nodes:
        message = "No part of the diagram is backed by files in the repository"
        return {"error": message, "critique_passed": False, "critique_feedback": message,
                "current_step": "error", "progress_log": [f"❌ {message}"]}

    if state.get("source_url"):
        nodes = [{**n, "data": {**n["data"], "source_url": state["source_url"]}} for n in nodes]

    share = analysed_share(state.get("parsed_files", []))
    confidence = "high" if share > 0.8 else "medium" if share > 0.5 else "low"
    removed = len(state.get("reactflow_nodes", [])) - len(nodes) + len(all_edges) - len(edges)
    feedback = f"Removed {removed} unproven item(s); links analysed for {share:.0%} of the code."
    return {
        "reactflow_nodes": nodes,
        "reactflow_edges": edges,
        "confidence_level": confidence,
        "critique_passed": True,
        "critique_feedback": feedback,
        "current_step": "critique_complete",
        "progress_log": [f"✅ Verified diagram. {feedback}"],
    }
