"""Verification is code: nothing unprovable is shown, and confidence is coverage."""

from app.agents.nodes.critique import critique_node


def node(node_id, files):
    return {"id": node_id, "data": {"label": node_id, "files": files}}


def edge(source, target, evidence=("a.py",)):
    return {"id": f"e-{source}-{target}", "source": source, "target": target, "evidence": list(evidence)}


def verify(nodes, edges, paths=("a.py",)):
    return critique_node({"reactflow_nodes": nodes, "reactflow_edges": edges,
                          "parsed_files": [{"path": p, "language": "rs" if p.endswith(".rs") else "python"} for p in paths]})


def test_sound_diagram_passes_unchanged():
    nodes = [node("a", ["a.py"]), node("b", ["b.py"])]

    result = verify(nodes, [edge("a", "b")])

    assert result["critique_passed"] is True
    assert result["reactflow_nodes"] == nodes
    assert result["reactflow_edges"] == [edge("a", "b")]


def test_boxes_without_evidence_or_with_repeated_ids_are_removed():
    result = verify([node("a", ["a.py"]), node("a", ["a.py"]), node("ghost", [])], [])

    assert [n["id"] for n in result["reactflow_nodes"]] == ["a"]


def test_arrows_that_cannot_be_proved_are_removed():
    nodes = [node("a", ["a.py"]), node("b", ["b.py"])]

    result = verify(nodes, [edge("a", "nowhere"), edge("a", "b", evidence=()), edge("b", "a")])

    assert result["reactflow_edges"] == [edge("b", "a")]


def test_nothing_left_is_an_error():
    result = verify([node("ghost", [])], [])

    assert result["error"]


def test_confidence_is_the_share_of_code_that_could_be_analysed():
    nodes = [node("a", ["a.py"])]

    assert verify(nodes, [], paths=["a.py", "b.ts"])["confidence_level"] == "high"
    assert verify(nodes, [], paths=["a.py", "b.py", "c.rs"])["confidence_level"] == "medium"
    assert verify(nodes, [], paths=["a.rs", "b.rs", "c.py"])["confidence_level"] == "low"
