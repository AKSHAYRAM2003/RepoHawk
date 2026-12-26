"""
Step 4: AST Parser Node
Walks a cloned repository and parses each supported file using tree-sitter.
Extracts semantic structure: classes, functions, imports — not raw lines.

Input:  AnalysisState with cloned_path
Output: AnalysisState with parsed_files, total_files, successfully_parsed
"""

import logging
import os
from itertools import groupby
from typing import Dict, Any, List, Optional, Tuple

from tree_sitter import Language, Parser

from app.agents.state import ParsedFile

logger = logging.getLogger("repohawk.ast_parser")


# --- Language Registry ---

# Supported languages and their file extensions
LANGUAGE_MAP = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".go": "go",
}

# Wider list of programming/scripting/markup source file extensions to prioritize
CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".go",
    ".rs", ".java", ".c", ".cpp", ".cc", ".cxx", ".h", ".hpp",
    ".cs", ".php", ".rb", ".swift", ".kt", ".kts", ".scala",
    ".sh", ".bash", ".pl", ".pm", ".sql", ".r", ".m",
    ".html", ".css", ".scss", ".sass", ".less",
}


# Directories/files to skip (noise, not architecture)
SKIP_DIRS = {
    "node_modules", ".git", "__pycache__", ".venv", "venv", "env",
    "dist", "build", ".next", ".nuxt", "vendor", ".tox",
    "egg-info", ".eggs", ".mypy_cache", ".pytest_cache",
    "coverage", ".coverage", "htmlcov",
}

SKIP_FILES = {
    "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
    ".DS_Store", "Thumbs.db",
}

# A committed ".env" holds live keys; ".env.example" and friends hold placeholders.
ENV_TEMPLATE_SUFFIXES = (".example", ".sample", ".template", ".dist")

# Credential files, skipped by name regardless of a leading dot.
SECRET_FILES = {
    "credentials.json", "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519",
    "secrets.yaml", "secrets.yml", "service-account.json",
}

SECRET_EXTENSIONS = (".pem", ".key", ".p12", ".pfx", ".keystore", ".jks",
                     ".env", ".tfvars", ".tfstate")  # "prod.env" is as live as ".env"

# Binary/image extensions to skip (LLM cannot read these)
BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".webp", ".svg",
    ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".zip", ".tar", ".gz", ".bz2", ".xz", ".rar", ".7z",
    ".mp3", ".mp4", ".avi", ".mov", ".wmv", ".flv",
    ".exe", ".dll", ".so", ".dylib", ".bin",
    ".pyc", ".pyo", ".pyd",
    ".o", ".a", ".lib", ".obj",
}

# Max file size to parse (skip huge generated files)
MAX_FILE_SIZE_BYTES = 100_000  # 100KB

# Search holds 500 pieces and takes one from every file first, so files past this
# many are read but not cut up. On a 69,000 file repository that was most of the wait.
CHUNKED_FILES = 500


def _is_inside(path: str, real_root: str) -> bool:
    """True if `path` resolves to somewhere inside `real_root`."""
    try:
        real_path = os.path.realpath(path)
        return os.path.commonpath([real_path, real_root]) == real_root
    except (OSError, ValueError):
        return False


def _get_tree_sitter_language(lang_name: str):
    """Load tree-sitter language module dynamically."""
    try:
        if lang_name == "python":
            import tree_sitter_python as tsp
            return Language(tsp.language())
        elif lang_name == "javascript":
            import tree_sitter_javascript as tsjs
            return Language(tsjs.language())
        elif lang_name == "typescript":
            import tree_sitter_typescript as tsts
            return Language(tsts.language_typescript())
        elif lang_name == "go":
            import tree_sitter_go as tsgo
            return Language(tsgo.language())
    except ImportError:
        return None
    return None


def _extract_chunks_from_tree(tree, source_bytes: bytes, lang_name: str) -> List[str]:
    """
    Walk the AST and extract meaningful code chunks.
    Each chunk = one top-level definition (class, function, import block).

    All imports are merged into one chunk placed second: search keeps at least
    the first chunk of every file, and a lone import line says nothing about it.
    """
    chunks = []
    imports = []
    root = tree.root_node

    # Node types to extract per language
    extract_types = {
        "python": ["class_definition", "function_definition", "import_statement",
                    "import_from_statement", "decorated_definition"],
        "javascript": ["class_declaration", "function_declaration", "export_statement",
                        "import_statement", "lexical_declaration", "variable_declaration"],
        "typescript": ["class_declaration", "function_declaration", "export_statement",
                        "import_statement", "lexical_declaration", "interface_declaration",
                        "type_alias_declaration"],
        "go": ["function_declaration", "method_declaration", "type_declaration",
               "import_declaration", "package_clause"],
    }

    target_types = set(extract_types.get(lang_name, []))

    import_types = {"import_statement", "import_from_statement",
                    "import_declaration", "package_clause"}

    for child in root.children:
        if child.type in target_types:
            chunk_text = source_bytes[child.start_byte:child.end_byte].decode("utf-8", errors="replace")
            if child.type in import_types:
                imports.append(chunk_text)
                continue
            # Keep chunks under 2000 chars to stay embedding-friendly
            if len(chunk_text) <= 2000:
                chunks.append(chunk_text)
            else:
                # Split large chunks (e.g. a massive class) into header + first part
                chunks.append(chunk_text[:2000] + "\n# ... (truncated)")

    if imports:
        chunks.insert(1, "\n".join(imports)[:2000])

    return chunks


def _fallback_chunk(content: str) -> List[str]:
    """
    Fallback for unsupported languages: split by double newlines.
    Each chunk is a logical block of code.
    """
    blocks = content.split("\n\n")
    chunks = []
    for block in blocks:
        stripped = block.strip()
        if stripped and len(stripped) > 20:  # Skip tiny fragments
            chunks.append(stripped[:2000])
    return chunks


def chunk_source(content: str, ext: str) -> List[str]:
    """Cut a file into its definitions, or into blocks of text when it has none."""
    ts_lang = _get_tree_sitter_language(LANGUAGE_MAP[ext]) if ext in LANGUAGE_MAP else None
    chunks = []
    if ts_lang:
        source = content.encode("utf-8")
        chunks = _extract_chunks_from_tree(Parser(ts_lang).parse(source), source, LANGUAGE_MAP[ext])
    return chunks or _fallback_chunk(content)


def parse_single_file(file_path: str, repo_root: str, cut: bool = True) -> Optional[ParsedFile]:
    """
    Parse a single file using tree-sitter (or fallback).
    Returns a ParsedFile or None if file should be skipped.
    With `cut` off the file is only read, and `chunks` stays empty.
    """
    rel_path = os.path.relpath(file_path, repo_root)
    _, ext = os.path.splitext(file_path)

    # Read file content
    try:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
    except (IOError, OSError):
        return None

    # Skip empty files
    if not content.strip():
        return None

    chunks = chunk_source(content, ext) if cut else []
    if cut and not chunks:
        return None

    return ParsedFile(
        path=rel_path,
        language=LANGUAGE_MAP.get(ext) or ext.lstrip(".") or "unknown",
        content=content,
        chunks=chunks,
    )


def _interleave(items: List[Tuple[List[str], Any]]) -> List[Any]:
    """
    Order (path_parts, item) pairs round-robin across the folders at each level.

    Later steps only read the first N files, so without this one large folder
    fills every slot: on a frontend/ + backend/ repo the backend was never seen.
    """
    groups: Dict[str, List[Tuple[List[str], Any]]] = {}
    for parts, item in sorted(items, key=lambda pair: pair[0]):
        groups.setdefault(parts[0], []).append((parts[1:], item))

    queues = [
        [group[0][1]] if not group[0][0] else _interleave(group)
        for group in groups.values()
    ]
    longest = max(map(len, queues), default=0)
    return [q[i] for i in range(longest) for q in queues if i < len(q)]


def ast_parser_node(state: Dict[str, Any]) -> Dict[str, Any]:
    """
    LangGraph node: Walks the cloned repo and parses all files.

    Args:
        state: Current AnalysisState with cloned_path

    Returns:
        Partial state with parsed_files, total_files, successfully_parsed
    """
    cloned_path = state.get("cloned_path")

    if not cloned_path or not os.path.isdir(cloned_path):
        return {
            "error": f"Clone path not found: {cloned_path}",
            "current_step": "error",
            "progress_log": [f"❌ Clone path missing: {cloned_path}"],
        }

    # 1. Collect candidate files
    candidates = []
    skipped = 0
    skipped_unsafe = 0
    skipped_secrets = 0
    real_root = os.path.realpath(cloned_path)

    for dirpath, dirnames, filenames in os.walk(cloned_path):
        # Skip irrelevant directories (modifies dirnames in-place).
        # Symlinked directories are dropped as well: a cloned repo is untrusted
        # input, and one can ship a link pointing at the server's filesystem.
        dirnames[:] = [
            d for d in dirnames
            if d not in SKIP_DIRS and not os.path.islink(os.path.join(dirpath, d))
        ]

        for filename in filenames:
            if filename in SKIP_FILES:
                continue

            file_path = os.path.join(dirpath, filename)

            # Never read through a symlink, and never read a path that resolves
            # outside the clone — otherwise a repo containing `link -> /app/.env`
            # would get the server's secrets indexed and answerable over chat.
            if os.path.islink(file_path) or not _is_inside(file_path, real_root):
                skipped_unsafe += 1
                continue

            _, ext = os.path.splitext(filename)

            # Skip binary/image files that LLM cannot read
            if ext.lower() in BINARY_EXTENSIONS:
                skipped += 1
                continue

            # Skip oversized files
            try:
                if os.path.getsize(file_path) > MAX_FILE_SIZE_BYTES:
                    skipped += 1
                    continue
            except OSError:
                continue

            # 2. Filter noise files
            name_lower = filename.lower()
            
            # Skip hidden files/dotfiles. The previous carve-out for ".env"
            # indexed real secret files: a repo that committed one by accident
            # had its keys embedded into the vector store and quotable in chat
            # answers. Only the committed templates, which hold placeholders,
            # are worth keeping for configuration context.
            if filename.startswith("."):
                if not (name_lower.startswith(".env") and name_lower.endswith(ENV_TEMPLATE_SUFFIXES)):
                    continue

            # Never index credential material, whatever it is named.
            if name_lower in SECRET_FILES or any(name_lower.endswith(ext) for ext in SECRET_EXTENSIONS):
                skipped_secrets += 1
                continue
                
            # Skip licenses/notices
            if name_lower in {"license", "copying", "patents", "notice", "license.txt", "license.md", "copying.txt"}:
                continue
                
            # Skip translated readmes (e.g. README_zh.md, README_ru.md, README_ja.md)
            if name_lower.startswith("readme_") or name_lower.startswith("contributing_"):
                continue

            candidates.append((file_path, filename, ext.lower()))

    # 3. Assign priority score (lower is higher priority)
    scored_files = []
    for file_path, filename, ext in candidates:
        rel_path = os.path.relpath(file_path, cloned_path)
        rel_path_lower = rel_path.lower()
        name_lower = filename.lower()
        
        is_test = (
            "test" in rel_path_lower or
            name_lower.startswith("test_") or
            name_lower.endswith("_test") or
            "__tests__" in rel_path_lower
        )
        
        if is_test:
            # Deprioritize tests to lowest tier
            score = 5
        elif ext in CODE_EXTENSIONS or ext in LANGUAGE_MAP:
            # Priority 1: Primary source code / code scripts / markup (.py, .js, .ts, .go, .rs, .java, etc.)
            score = 1
        elif name_lower == "readme.md":
            # Priority 2: Main README
            score = 2
        elif name_lower in {"package.json", "requirements.txt", "pyproject.toml", "go.mod", "dockerfile", "docker-compose.yml", "makefile"}:
            # Priority 3: Primary manifests
            score = 3
        else:
            # Priority 4: Other text/config files
            score = 4
            
        scored_files.append({
            "path": file_path,
            "score": score
        })

    # Sort by priority score, then share each tier fairly between folders
    scored_files.sort(key=lambda x: x["score"])
    scored_files = [
        sf
        for _, tier in groupby(scored_files, key=lambda x: x["score"])
        for sf in _interleave(
            [(os.path.relpath(f["path"], cloned_path).split(os.sep), f) for f in tier]
        )
    ]

    # 4. Parse sorted files
    parsed_files: List[ParsedFile] = []
    total_files = len(scored_files)

    for sf in scored_files:
        result = parse_single_file(sf["path"], cloned_path, cut=len(parsed_files) < CHUNKED_FILES)
        if result:
            parsed_files.append(result)

    if skipped_secrets:
        logger.info(
            f"AST parser: skipped {skipped_secrets} credential file(s) so their "
            f"contents are never embedded or quoted back in chat."
        )
    if skipped_unsafe:
        logger.warning(
            f"AST parser: skipped {skipped_unsafe} symlink(s) or path(s) resolving "
            f"outside {cloned_path} — the repository may be attempting to read "
            f"files from the host."
        )

    return {
        "parsed_files": parsed_files,
        "total_files": total_files,
        "successfully_parsed": len(parsed_files),
        "current_step": "parsing_complete",
        "progress_log": [
            f"✅ Parsed {len(parsed_files)}/{total_files} files "
            f"({skipped} skipped for size)"
        ],
    }
