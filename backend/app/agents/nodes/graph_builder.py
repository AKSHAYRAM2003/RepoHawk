"""
Builds the architecture graph from extracted facts. No model involved, so the
same commit always gives the same boxes and arrows.
"""

import posixpath
from typing import Dict, List

MAX_NODES = 20

DATABASES = ("postgresql", "mysql", "mongodb")
SERVICE_LABELS = {
    "postgresql": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB", "redis": "Redis",
    "elasticsearch": "Elasticsearch", "chromadb": "ChromaDB", "celery": "Celery", "stripe": "Stripe",
    "openai": "OpenAI API", "anthropic": "Anthropic API", "aws": "AWS", "sentry": "Sentry",
    "clerk": "Clerk Auth", "resend": "Resend Email", "email": "Email (SMTP)", "traefik": "Traefik Proxy",
    "nginx": "Nginx Proxy", "adminer": "Adminer", "rabbitmq": "RabbitMQ", "kafka": "Kafka",
    "database": "Database",
}
SERVICE_LAYERS = {
    **{s: "data-storage" for s in (*DATABASES, "redis", "elasticsearch", "chromadb", "database")},
    **{s: "dev-tools" for s in ("traefik", "nginx", "adminer")},
}
FRAMEWORK_LABELS = {
    "next": "Next.js", "expo": "Expo", "react": "React", "vue": "Vue", "fastapi": "FastAPI",
    "flask": "Flask", "django": "Django", "express": "Express", "@trpc/server": "tRPC",
    "langgraph": "LangGraph", "langchain_core": "LangChain", "tree_sitter": "Tree-sitter",
    "@prisma/client": "Prisma", "drizzle-orm": "Drizzle", "sqlalchemy": "SQLAlchemy",
    "sqlmodel": "SQLModel", "better-auth": "Better Auth", "zod": "Zod", "jwt": "JWT",
    "jsonwebtoken": "JWT", "chromadb": "ChromaDB",
}


def _group_server(unit: str, paths: List[str]) -> Dict[str, List[str]]:
    """
    Split a server into one group per folder: first where its folders branch,
    then again inside any folder that still holds more than half of the code.
    """
    def split(base: str, members: List[str]) -> Dict[str, List[str]]:
        groups: Dict[str, List[str]] = {}
        for path in members:
            rest = path[len(base):].lstrip("/")
            key = posixpath.join(base, rest.split("/")[0]) if "/" in rest else base
            groups.setdefault(key, []).append(path)
        only = next(iter(groups))
        if len(groups) == 1 and only != base:  # a wrapper folder such as src/
            return split(only, members)
        for key in [k for k in groups if k != base]:
            if len(groups[key]) * 2 > len(paths):
                groups.update(split(key, groups.pop(key)))
        return groups

    return split(unit, paths)


def _components(facts: Dict) -> Dict[str, List[str]]:
    by_unit: Dict[str, List[str]] = {}
    for path, info in facts["files"].items():
        by_unit.setdefault(info["unit"], []).append(path)

    components: Dict[str, List[str]] = {}
    for unit, paths in sorted(by_unit.items()):
        # With no imports to read (Rust, Java, ...), folders are all there is to show.
        unreadable = not any(facts["files"][p]["analysed"] for p in paths)
        if facts["units"][unit]["kind"] == "server" or unreadable:
            components.update(_group_server(unit, sorted(paths)))
        else:
            components[unit] = sorted(paths)
    # An empty id would be dropped by the UI; "." stands for the repository root.
    return {component or ".": members for component, members in components.items()}


def _component_node(component: str, paths: List[str], facts: Dict) -> Dict:
    infos = [facts["files"][p] for p in paths]
    kind = facts["units"][infos[0]["unit"]]["kind"]
    libraries = {lib for i in infos for lib in i["libraries"]}
    tech = ", ".join(sorted({FRAMEWORK_LABELS[lib] for lib in libraries if lib in FRAMEWORK_LABELS}))
    name = "Application" if component == "." else posixpath.basename(component)
    label = name.replace("-", " ").replace("_", " ").title()
    layer, node_type = {
        "ui": ("applications", "app"),
        "server": ("business-logic", "service"),
        "library": ("business-logic", "package"),
    }[kind]
    if any(facts["files"][p]["routes"] for p in paths) and kind == "server":
        layer = "core-services"
    return {
        "id": component,
        "data": {"label": label, "layer": layer, "type": node_type, "tech": tech,
                 "description": f"{len(paths)} file{'s' if len(paths) != 1 else ''} in {component}", "files": paths},
    }


def build_graph(facts: Dict) -> Dict:
    components = _components(facts)
    services = dict(facts["services"])
    if facts["orm_users"] and not any(d in services for d in DATABASES):
        services["database"] = {"evidence": facts["orm_users"]}

    # Keep the picture readable: fold the smallest modules into one box.
    room = MAX_NODES - len(services) - 1
    if len(components) > room + 1:
        by_size = sorted(components, key=lambda c: (-len(components[c]), c))
        other = sorted(p for c in by_size[room:] for p in components.pop(c))
        components["other-modules"] = other

    owner = {p: c for c, paths in components.items() for p in paths}
    edges: Dict[tuple, Dict] = {}

    def link(source: str, target: str, label: str, relation: str, evidence: str):
        if source == target:
            return
        edge = edges.setdefault((source, target), {
            "id": f"e-{source}-{target}", "source": source, "target": target,
            "label": label, "relation": relation, "evidence": [],
        })
        if evidence not in edge["evidence"]:
            edge["evidence"].append(evidence)

    routes = [
        (route, owner[path]) for path, info in facts["files"].items()
        for route in info["routes"] if path in owner and route.count("/") >= 1 and route.strip("/{}")
    ]
    database = next((d for d in (*DATABASES, "database") if d in services), None)

    for path, info in sorted(facts["files"].items()):
        source = owner[path]
        for target in info["depends_on"]:
            if target in owner:
                link(source, owner[target], "imports", "build-dep", path)
        for service in info["services"]:
            link(source, f"service:{service}", "uses", "data-flow", path)
        if database and path in facts["orm_users"]:
            link(source, f"service:{database}", "reads/writes", "data-flow", path)
        if facts["units"][info["unit"]]["kind"] == "ui":
            for call in info["calls"]:
                # Servers add prefixes (/api/v1) when mounting, so match the tail.
                matches = [(len(route), target) for route, target in routes if call.endswith(route)]
                if matches:
                    link(source, max(matches)[1], "calls", "control-flow", path)

    # A matching URL path is a strong hint, not proof, unlike an import.
    for edge in edges.values():
        if edge["label"] == "calls":
            edge["unverified"] = True

    nodes = [_component_node(c, paths, facts) for c, paths in sorted(components.items())]
    nodes += [
        {"id": f"service:{s}", "data": {
            "label": SERVICE_LABELS[s], "layer": SERVICE_LAYERS.get(s, "external"),
            "type": "database" if SERVICE_LAYERS.get(s) == "data-storage" else "external",
            "tech": SERVICE_LABELS[s], "description": "Used by this repository",
            "files": info["evidence"],
        }}
        for s, info in sorted(services.items())
    ]
    return {"nodes": nodes, "edges": [edges[k] for k in sorted(edges)]}
