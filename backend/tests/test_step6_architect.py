"""The code decides which boxes and arrows exist; the model only names them."""

from unittest.mock import patch

from app.agents.nodes.architect import architect_node
from tests.repo_fixtures import FULL_STACK, parsed, write

MODEL = "app.agents.nodes.architect._invoke_with_retry"


def run(tmp_path, files=FULL_STACK, reply=None, error=None):
    write(tmp_path, files)
    state = {"repo_url": "https://github.com/test/repo", "cloned_path": str(tmp_path),
             "parsed_files": parsed(tmp_path)}
    with patch("app.agents.nodes.architect.get_diagram_llm"), \
         patch(MODEL, return_value=reply, side_effect=error):
        return architect_node(state)


def named(*components):
    return {"components": list(components)}


def data(result):
    return {n["id"]: n["data"] for n in result["reactflow_nodes"]}


def test_model_names_and_describes_boxes(tmp_path):
    result = run(tmp_path, reply=named({"id": "backend/app/api", "label": "Items API",
                                        "description": "Serves items.", "layer": "core-services"}))

    box = data(result)["backend/app/api"]
    assert (box["label"], box["description"], box["layer"]) == ("Items API", "Serves items.", "core-services")


def test_model_cannot_add_boxes_or_arrows(tmp_path):
    result = run(tmp_path, reply={
        "components": [{"id": "invented", "label": "Payments"}],
        "edges": [{"source": "frontend", "target": "invented"}],
    })
    baseline = run(tmp_path, reply=named())

    assert result["reactflow_nodes"] == baseline["reactflow_nodes"]
    assert result["reactflow_edges"] == baseline["reactflow_edges"]


def test_a_name_claiming_an_unused_service_is_rejected(tmp_path):
    result = run(tmp_path, reply=named({"id": "backend/app/api", "label": "MongoDB Gateway",
                                        "description": "Stores data in Stripe."}))

    box = data(result)["backend/app/api"]
    assert box["label"] == "Api"
    assert "Stripe" not in box["description"]


def test_service_boxes_keep_their_real_names(tmp_path):
    result = run(tmp_path, reply=named({"id": "service:redis", "label": "Message Bus"}))

    assert data(result)["service:redis"]["label"] == "Redis"


def test_unknown_layers_are_ignored(tmp_path):
    result = run(tmp_path, reply=named({"id": "frontend", "layer": "sideways"}))

    assert data(result)["frontend"]["layer"] == "applications"


def test_the_diagram_survives_a_model_failure(tmp_path):
    result = run(tmp_path, error=Exception("LLM Timeout"))

    assert "error" not in result
    assert data(result)["frontend"]["label"] == "Frontend"
    assert "LLM Timeout" in " ".join(result["progress_log"])


def test_unusable_model_output_is_ignored(tmp_path):
    for reply in (None, [], {"components": "no"}, {"components": [None, {"id": 3}, {"id": "frontend", "label": 7}]}):
        result = run(tmp_path, reply=reply)

        assert data(result)["frontend"]["label"] == "Frontend"


def test_a_language_without_import_analysis_still_gets_boxes(tmp_path):
    result = run(tmp_path, reply=named(), files={
        "src/net/server.rs": "fn serve() {\n    println!(\"listening\");\n}\n",
        "src/store/disk.rs": "fn save() {\n    println!(\"saved to disk\");\n}\n",
    })

    assert set(data(result)) == {"src/net", "src/store"}


def test_a_repo_with_no_code_is_an_error(tmp_path):
    result = run(tmp_path, reply=named(), files={"notes.md": "Just some notes about nothing much at all.\n"})

    assert result["current_step"] == "error"


def test_only_user_interfaces_can_sit_in_the_applications_layer(tmp_path):
    result = run(tmp_path, reply=named({"id": "backend/app/api", "layer": "applications"},
                                       {"id": "frontend", "layer": "applications"}))

    assert data(result)["backend/app/api"]["layer"] == "core-services"
    assert data(result)["frontend"]["layer"] == "applications"
