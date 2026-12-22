"""The diagram is built from facts: every box and arrow has evidence."""

from app.agents.nodes.facts import extract_facts
from app.agents.nodes.graph_builder import MAX_NODES, build_graph
from tests.repo_fixtures import FULL_STACK, MONOREPO, parsed, write


def graph_for(tmp_path, files):
    write(tmp_path, files)
    return build_graph(extract_facts(str(tmp_path), parsed(tmp_path)))


def links(graph):
    return {(e["source"], e["target"]) for e in graph["edges"]}


def test_a_server_is_split_into_modules_and_a_ui_is_one_box(tmp_path):
    ids = {n["id"] for n in graph_for(tmp_path, FULL_STACK)["nodes"]}

    assert ids == {
        "frontend", "backend/app", "backend/app/api", "backend/app/services",
        "service:postgresql", "service:redis", "service:traefik",
    }


def test_links_follow_imports_routes_and_client_libraries(tmp_path):
    found = links(graph_for(tmp_path, FULL_STACK))

    assert {
        ("backend/app", "backend/app/api"),
        ("backend/app/api", "backend/app/services"),
        ("frontend", "backend/app/api"),
        ("backend/app/services", "service:redis"),
        ("backend/app/services", "service:postgresql"),
    } == found


def test_workspace_packages_are_linked_by_their_names(tmp_path):
    found = links(graph_for(tmp_path, MONOREPO))

    assert {
        ("apps/web", "packages/api"),
        ("packages/api", "packages/db"),
        ("packages/db", "service:postgresql"),
    } <= found


def test_every_box_and_arrow_names_its_evidence(tmp_path):
    graph = graph_for(tmp_path, FULL_STACK)

    assert all(n["data"]["files"] for n in graph["nodes"])
    assert all(e["evidence"] for e in graph["edges"])


def test_the_same_repo_gives_the_same_graph(tmp_path):
    assert graph_for(tmp_path, FULL_STACK) == graph_for(tmp_path, FULL_STACK)


def test_a_repo_with_many_folders_stays_readable(tmp_path):
    files = {"requirements.txt": "flask==3\n"}
    files |= {f"app/mod{i:02}/views.py": "import flask\n\ndef view():\n    return 1\n" for i in range(40)}

    assert len(graph_for(tmp_path, files)["nodes"]) <= MAX_NODES


def test_code_at_the_repo_root_still_gets_a_usable_box(tmp_path):
    graph = graph_for(tmp_path, {
        "requirements.txt": "flask==3\n",
        "app.py": "from flask import Flask\nfrom web.views import v\n\napp = Flask(__name__)\n",
        "web/views.py": "def v():\n    return 'a page of the site'\n",
    })

    assert {n["id"] for n in graph["nodes"]} == {".", "web"}
    assert links(graph) == {(".", "web")}


def test_the_root_box_has_a_readable_name(tmp_path):
    graph = graph_for(tmp_path, {"app.py": "def main():\n    return 'starts the whole program'\n"})

    assert [(n["id"], n["data"]["label"]) for n in graph["nodes"]] == [(".", "Application")]


def test_a_single_file_is_described_in_the_singular(tmp_path):
    graph = graph_for(tmp_path, {"app.py": "def main():\n    return 'starts the whole program'\n"})

    assert graph["nodes"][0]["data"]["description"] == "1 file in ."
