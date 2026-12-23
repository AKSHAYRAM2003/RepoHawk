"""
A file's imports must not take its first chunk: search keeps at least one chunk
per file, and a lone import line says nothing about what the file does.
"""

import pytest

from app.agents.nodes.ast_parser import parse_single_file

SOURCES = {
    "a.py": "import os\nfrom typing import List\n\ndef load_users():\n    return os.listdir()\n",
    "a.js": "import fs from 'fs';\nimport path from 'path';\n\nfunction loadUsers() { return fs.readdirSync(path.resolve('.')); }\n",
    "a.ts": "import fs from 'fs';\nimport path from 'path';\n\nfunction loadUsers(): string[] { return fs.readdirSync(path.resolve('.')); }\n",
    "a.go": 'package main\n\nimport "os"\n\nfunc loadUsers() { os.ReadDir(".") }\n',
}


def chunks_of(tmp_path, name, source):
    path = tmp_path / name
    path.write_text(source)
    return parse_single_file(str(path), str(tmp_path))["chunks"]


@pytest.mark.parametrize("name", SOURCES)
def test_first_chunk_is_a_definition(tmp_path, name):
    first = chunks_of(tmp_path, name, SOURCES[name])[0].lower()

    assert "loadusers" in first.replace("_", "")


@pytest.mark.parametrize("name", SOURCES)
def test_imports_are_kept_together_in_the_second_chunk(tmp_path, name):
    chunks = chunks_of(tmp_path, name, SOURCES[name])
    imports = [l for l in SOURCES[name].splitlines() if l.startswith(("import ", "from "))]

    assert len(chunks) == 2
    assert all(line in chunks[1] for line in imports)


def test_a_file_with_only_imports_is_still_indexed(tmp_path):
    chunks = chunks_of(tmp_path, "__init__.py", "from .a import x\nfrom .b import y\n")

    assert chunks == ["from .a import x\nfrom .b import y"]
