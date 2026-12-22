"""
Facts about a repository, read from its code and manifests. No model involved.

Everything reported carries the file that proves it, so a diagram built from
these facts can be checked against the repository.
"""

import ast
import json
import os
import posixpath
import re
import tomllib
from typing import Dict, List, Set

from app.agents.nodes.ast_parser import MAX_FILE_SIZE_BYTES, SKIP_DIRS

# package name (as imported or as declared in a manifest) -> service id
CLIENT_LIBRARIES = {
    "postgresql": ["psycopg", "psycopg2", "psycopg2-binary", "asyncpg", "pg", "@vercel/postgres",
                   "@neondatabase/serverless", "postgres"],
    "mysql": ["pymysql", "mysqlclient", "mysql", "mysql2"],
    "mongodb": ["pymongo", "motor", "mongodb", "mongoose"],
    "redis": ["redis", "ioredis", "rq", "bullmq", "@upstash/redis"],
    "elasticsearch": ["elasticsearch", "@elastic/elasticsearch"],
    "chromadb": ["chromadb"],
    "celery": ["celery"],
    "stripe": ["stripe", "@stripe/stripe-js"],
    "openai": ["openai", "langchain_openai", "langchain-openai", "@ai-sdk/openai"],
    "anthropic": ["anthropic", "@anthropic-ai/sdk"],
    "aws": ["boto3", "@aws-sdk/client-s3"],
    "sentry": ["sentry_sdk", "sentry-sdk", "@sentry/node", "@sentry/nextjs", "@sentry/react"],
    "clerk": ["@clerk/nextjs", "@clerk/clerk-react", "clerk_backend_api"],
    "resend": ["resend"],
    "email": ["emails", "flask_mail", "flask-mail", "fastapi_mail", "nodemailer", "smtplib"],
}
SERVICE_OF = {lib: service for service, libs in CLIENT_LIBRARIES.items() for lib in libs}

# ORMs do not say which database; that comes from a driver, schema or Compose.
ORM_LIBRARIES = {"sqlalchemy", "sqlmodel", "flask_sqlalchemy", "django", "prisma", "@prisma/client",
                 "drizzle-orm", "typeorm", "sequelize"}

COMPOSE_IMAGES = {"postgres": "postgresql", "mysql": "mysql", "mariadb": "mysql", "mongo": "mongodb",
                  "redis": "redis", "elasticsearch": "elasticsearch", "chroma": "chromadb",
                  "traefik": "traefik", "nginx": "nginx", "adminer": "adminer",
                  "rabbitmq": "rabbitmq", "kafka": "kafka"}

SERVER_FRAMEWORKS = {"fastapi", "flask", "django", "express", "@nestjs/core", "fastify", "koa", "hono"}
UI_FRAMEWORKS = {"next", "react", "expo", "vue", "svelte", "react-native", "@tanstack/react-start",
                 "@angular/core", "nuxt", "solid-js"}

MANIFESTS = {"package.json", "requirements.txt", "pyproject.toml"}
JS_EXTENSIONS = (".ts", ".tsx", ".js", ".jsx")
# Imports are only read for these; other languages get boxes without arrows.
ANALYSED_LANGUAGES = ("python", "javascript", "typescript")
CODE_LANGUAGES = ANALYSED_LANGUAGES + ("go", "rs", "java", "kt", "rb", "php", "cs", "swift",
                                       "scala", "c", "cc", "cpp", "h", "hpp")
NOT_APPLICATION = re.compile(
    r"(^|/)(tests?|__tests__|e2e|migrations|alembic|scripts|evals|docs|examples|tooling)(/|$)"
    r"|(^|/)(test_[^/]*|conftest\.py|[^/]*\.(test|spec|config|gen)\.[a-z]+|[^/]*\.d\.ts)$"
)

JS_IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)['"]""")
JS_COMMENT = re.compile(r"/\*.*?\*/|^[ \t]*//[^\n]*", re.S | re.M)
ROUTE = re.compile(r"""(?:@\w+\.(?:get|post|put|patch|delete|route|websocket)|\b(?:router|app)\.(?:get|post|put|patch|delete))\(\s*['"](/[^'"]*)['"]""")
CALL = re.compile(r"""['"`](?:\$\{[^}]*\}|https?://[^/'"`]+)?(/api/[^'"`\s?]*)""")
PARAMETER = re.compile(r"\$\{[^}]*\}|\{[^}]*\}|<[^>]*>|:\w+|\[[^\]]*\]")


def _normalise_path(path: str) -> str:
    return PARAMETER.sub("{}", path).rstrip("/")


def _read(path: str) -> str:
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def _manifest_dependencies(name: str, text: str) -> tuple:
    """Returns (package name or None, set of dependency names)."""
    try:
        if name == "package.json":
            data = json.loads(text)
            deps = {d for key in ("dependencies", "devDependencies") for d in data.get(key, {})}
            return data.get("name"), deps
        if name == "pyproject.toml":
            data = tomllib.loads(text)
            declared = list(data.get("project", {}).get("dependencies", []))
            declared += list(data.get("tool", {}).get("poetry", {}).get("dependencies", {}))
        else:
            declared = text.splitlines()
    except (ValueError, TypeError, AttributeError):
        return None, set()
    names = (re.match(r"\s*([A-Za-z0-9_.-]+)", str(d)) for d in declared)
    return None, {m.group(1).lower() for m in names if m}


def _manifests(root: str) -> List[tuple]:
    """(relative path, text) of manifests and Compose files. Never follows links."""
    found = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(
            d for d in dirnames if d not in SKIP_DIRS and not os.path.islink(os.path.join(dirpath, d))
        )
        for name in sorted(filenames):
            path = os.path.join(dirpath, name)
            lower = name.lower()
            compose = "compose" in lower and lower.endswith((".yml", ".yaml"))
            if not (compose or lower in MANIFESTS or lower == "schema.prisma"):
                continue
            if os.path.islink(path) or os.path.getsize(path) > MAX_FILE_SIZE_BYTES:
                continue
            found.append((os.path.relpath(path, root).replace(os.sep, "/"), _read(path)))
    return found


def _kind(dependencies: Set[str]) -> str:
    # A Next.js app serves HTTP too, but reads as one user-facing application.
    if dependencies & {"next", "expo", "@tanstack/react-start", "nuxt"}:
        return "ui"
    if dependencies & SERVER_FRAMEWORKS:
        return "server"
    return "ui" if dependencies & UI_FRAMEWORKS else "library"


def _python_imports(text: str) -> List[str]:
    """Module names from real import statements; a file that does not parse gives none."""
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError):
        return []
    modules = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules += [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            source = "." * node.level + (node.module or "")
            modules.append(source)
            # `from pkg import module` may name a file, so try each name as one too.
            dot = "" if source.endswith(".") else "."
            modules += [f"{source}{dot}{alias.name}" for alias in node.names]
    return modules


def _resolve_python(module: str, importer: str, files: Set[str]) -> str:
    dots = len(module) - len(module.lstrip("."))
    parts = module[dots:].replace(".", "/")
    here = posixpath.dirname(importer)
    if dots:
        for _ in range(dots - 1):
            here = posixpath.dirname(here)
        bases = [here]
    else:
        bases = [here]
        while bases[-1]:
            bases.append(posixpath.dirname(bases[-1]))
    for base in bases:
        target = posixpath.join(base, parts) if parts else base
        for candidate in (f"{target}.py", posixpath.join(target, "__init__.py")):
            if candidate in files and candidate != importer:
                return candidate
    return ""


def _resolve_js(spec: str, importer: str, files: Set[str], unit: str, packages: Dict[str, str]) -> str:
    if spec.startswith("."):
        targets = [posixpath.normpath(posixpath.join(posixpath.dirname(importer), spec))]
    elif spec.startswith(("@/", "~/")):
        targets = [posixpath.join(unit, "src", spec[2:]), posixpath.join(unit, spec[2:])]
    else:
        name = next((n for n in packages if spec == n or spec.startswith(n + "/")), None)
        if name is None:
            return ""
        rest = spec[len(name):].lstrip("/")
        targets = [posixpath.join(packages[name], "src", rest or "index"),
                   posixpath.join(packages[name], rest or "index")]
    for target in targets:
        target = target.lstrip("/")
        for candidate in [target, *(target + e for e in JS_EXTENSIONS),
                          *(posixpath.join(target, "index" + e) for e in JS_EXTENSIONS)]:
            if candidate in files and candidate != importer:
                return candidate
    # A workspace import with no matching file still points at that package.
    if not spec.startswith((".", "@/", "~/")):
        inside = sorted(f for f in files if f.startswith(packages[name] + "/"))
        return inside[0] if inside else ""
    return ""


def _library(spec: str) -> str:
    """`@scope/pkg/sub` -> `@scope/pkg`, `pkg.sub` -> `pkg`."""
    if spec.startswith("@"):
        return "/".join(spec.split("/")[:2])
    return spec.split("/")[0].split(".")[0]


def _application_code(parsed_files: List[Dict]) -> Dict[str, Dict]:
    return {
        path: f for f in parsed_files
        if f["language"] in CODE_LANGUAGES
        and not NOT_APPLICATION.search(path := f["path"].replace(os.sep, "/"))
    }


def analysed_share(parsed_files: List[Dict]) -> float:
    """Share of the application code whose imports could be read."""
    sources = _application_code(parsed_files)
    analysed = sum(f["language"] in ANALYSED_LANGUAGES for f in sources.values())
    return analysed / len(sources) if sources else 0.0


def extract_facts(root: str, parsed_files: List[Dict]) -> Dict:
    manifests = _manifests(root)

    units: Dict[str, Dict] = {}
    packages: Dict[str, str] = {}
    for path, text in manifests:
        name = posixpath.basename(path).lower()
        if name not in MANIFESTS:
            continue
        folder = posixpath.dirname(path)
        package, deps = _manifest_dependencies(name, text)
        unit = units.setdefault(folder, {"dependencies": set(), "manifest": path})
        unit["dependencies"] |= deps
        if package and folder:
            packages[package] = folder
    units.setdefault("", {"dependencies": set(), "manifest": ""})

    sources = _application_code(parsed_files)
    paths = set(sources)

    services: Dict[str, Set[str]] = {}
    orm_users: Set[str] = set()
    files = {}
    for path in sorted(sources):
        source = sources[path]
        text = source["content"]
        unit = max((u for u in units if not u or path.startswith(u + "/")), key=len)
        if source["language"] == "python":
            specs = _python_imports(text)
            resolved = {_resolve_python(s, path, paths) for s in specs}
            libraries = {_library(s) for s in specs if not s.startswith(".")}
        elif source["language"] not in ANALYSED_LANGUAGES:
            resolved, libraries = set(), set()
        else:
            specs = JS_IMPORT.findall(JS_COMMENT.sub("", text))
            resolved = {_resolve_js(s, path, paths, unit, packages) for s in specs}
            libraries = {_library(s) for s in specs if not s.startswith((".", "@/", "~/"))}
        uses = sorted({SERVICE_OF[lib] for lib in libraries if lib in SERVICE_OF})
        for service in uses:
            services.setdefault(service, set()).add(path)
        if libraries & ORM_LIBRARIES:
            orm_users.add(path)
        files[path] = {
            "unit": unit,
            "analysed": source["language"] in ANALYSED_LANGUAGES,
            "depends_on": sorted(resolved - {""}),
            "libraries": sorted(libraries),
            "services": uses,
            "routes": sorted({_normalise_path(r) for r in ROUTE.findall(text)} - {""}),
            "calls": sorted({_normalise_path(c) for c in CALL.findall(text)}),
        }

    for path, text in manifests:
        name = posixpath.basename(path).lower()
        if name in MANIFESTS:
            for dep in _manifest_dependencies(name, text)[1]:
                if dep in SERVICE_OF:
                    services.setdefault(SERVICE_OF[dep], set()).add(path)
        elif name == "schema.prisma":
            provider = re.search(r'provider\s*=\s*"(postgresql|mysql|mongodb)"', text)
            if provider:
                services.setdefault(provider.group(1), set()).add(path)
        else:
            for image in re.findall(r"""^\s*image:\s*['"]?([^\s'"#]+)""", text, re.M):
                key = image.split("/")[-1].split(":")[0]
                if key in COMPOSE_IMAGES:
                    services.setdefault(COMPOSE_IMAGES[key], set()).add(path)

    for unit, info in units.items():
        imported = {lib for f in files.values() if f["unit"] == unit for lib in f["libraries"]}
        info["kind"] = _kind(info["dependencies"] or imported)

    return {
        "units": {u: {"kind": i["kind"], "manifest": i["manifest"]} for u, i in units.items()},
        "files": files,
        "services": {s: {"evidence": sorted(e)} for s, e in sorted(services.items())},
        "orm_users": sorted(orm_users),
    }
