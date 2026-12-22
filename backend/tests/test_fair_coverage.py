"""
Every part of a repository must reach the diagram prompt and the search index,
even when one folder is far bigger than the rest.
"""

from unittest.mock import MagicMock, patch

from app.agents.nodes import embedder
from app.agents.nodes.ast_parser import ast_parser_node


def make_repo(root, files):
    for rel in files:
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f"def handler():\n    return '{rel}'\n")


def parsed_paths(root):
    return [f["path"] for f in ast_parser_node({"cloned_path": str(root)})["parsed_files"]]


def test_a_large_folder_does_not_crowd_out_a_small_one(tmp_path):
    make_repo(tmp_path, [f"frontend/src/page{i:02}.py" for i in range(30)] +
                        ["backend/app/api.py", "backend/app/db.py"])

    first_six = parsed_paths(tmp_path)[:6]

    assert {"backend/app/api.py", "backend/app/db.py"} <= set(first_six)


def test_fairness_applies_to_nested_folders(tmp_path):
    make_repo(tmp_path, [f"app/aaa/r{i:02}.py" for i in range(30)] + ["app/zzz/config.py"])

    assert "app/zzz/config.py" in parsed_paths(tmp_path)[:4]


def test_tests_still_come_after_source_code(tmp_path):
    make_repo(tmp_path, ["src/a.py", "src/b.py", "tests/test_a.py", "tests/test_b.py"])

    assert all(p.startswith("src/") for p in parsed_paths(tmp_path)[:2])


def test_order_is_the_same_on_every_run(tmp_path):
    make_repo(tmp_path, ["b/x.py", "a/y.py", "a/x.py", "c/z.py"])

    assert parsed_paths(tmp_path) == ["a/x.py", "b/x.py", "c/z.py", "a/y.py"]


def indexed_chunks(parsed_files, cap):
    collection = MagicMock()
    client = MagicMock()
    client.create_collection.return_value = collection
    embeddings = MagicMock()
    embeddings.embed_documents.side_effect = lambda docs: [[0.1] * 4 for _ in docs]

    with patch.object(embedder, "get_chroma_client", lambda: client), \
         patch.object(embedder, "get_embeddings", lambda: embeddings), \
         patch.object(embedder, "MAX_CHUNKS", cap):
        embedder.embedder_node({"parsed_files": parsed_files, "repo_id": "r"})

    return collection.add.call_args.kwargs["documents"]


def test_every_file_is_indexed_before_any_file_gets_a_second_chunk():
    files = [
        {"path": "big.py", "language": "python", "chunks": ["big1", "big2", "big3", "big4"]},
        {"path": "small.py", "language": "python", "chunks": ["small1"]},
        {"path": "other.py", "language": "python", "chunks": ["other1", "other2"]},
    ]

    assert indexed_chunks(files, cap=5) == ["big1", "small1", "other1", "big2", "other2"]
