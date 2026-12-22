"""Facts come from the code and manifests only, each with a file as evidence."""

from app.agents.nodes.facts import extract_facts
from tests.repo_fixtures import FULL_STACK, parsed, write


def facts_for(tmp_path, files):
    write(tmp_path, files)
    return extract_facts(str(tmp_path), parsed(tmp_path))


def test_services_are_found_with_the_file_that_proves_them(tmp_path):
    services = facts_for(tmp_path, FULL_STACK)["services"]

    assert {"postgresql", "redis", "traefik"} <= set(services)
    assert "backend/app/services/store.py" in services["redis"]["evidence"]
    assert "docker-compose.yml" in services["postgresql"]["evidence"]


def test_a_service_used_only_by_tests_is_not_reported(tmp_path):
    assert "stripe" not in facts_for(tmp_path, FULL_STACK)["services"]


def test_units_are_folders_with_a_manifest_and_know_their_kind(tmp_path):
    units = facts_for(tmp_path, FULL_STACK)["units"]

    assert units["backend"]["kind"] == "server"
    assert units["frontend"]["kind"] == "ui"


def test_routes_and_calls_are_read_from_source(tmp_path):
    files = facts_for(tmp_path, FULL_STACK)["files"]

    assert files["backend/app/api/items.py"]["routes"] == ["/items/{}"]
    assert files["frontend/src/lib/load.ts"]["calls"] == ["/api/v1/items/{}"]


def test_imports_resolve_to_files_in_the_repo(tmp_path):
    files = facts_for(tmp_path, FULL_STACK)["files"]

    assert files["backend/app/api/items.py"]["depends_on"] == ["backend/app/services/store.py"]
    assert files["frontend/src/page.tsx"]["depends_on"] == ["frontend/src/lib/load.ts"]


def test_relative_python_imports_resolve(tmp_path):
    files = facts_for(tmp_path, {
        "pkg/a.py": "from .b import x\nfrom . import c\n",
        "pkg/b.py": "x = 1\n\ndef f():\n    return x\n",
        "pkg/c.py": "def g():\n    return 2\n",
    })["files"]

    assert files["pkg/a.py"]["depends_on"] == ["pkg/b.py", "pkg/c.py"]


def test_a_broken_manifest_or_source_file_is_ignored(tmp_path):
    facts = facts_for(tmp_path, {"package.json": "{not json", "a.py": "def broken(:\n    import redis\n"})

    assert facts["services"] == {}


def test_imports_mentioned_in_docstrings_or_comments_are_not_facts(tmp_path):
    services = facts_for(tmp_path, {
        "a.py": 'def f():\n    """Example:\n    import stripe\n    """\n    # import redis\n    return 1\n',
        "b.ts": "// import Stripe from 'stripe';\n/* require('redis') */\nexport const url = 'http://x.dev/y';\n",
    })["services"]

    assert services == {}
