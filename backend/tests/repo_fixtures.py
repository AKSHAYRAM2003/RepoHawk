"""Small repositories written to disk for the fact and graph tests."""

from app.agents.nodes.ast_parser import ast_parser_node


def write(root, files):
    for rel, text in files.items():
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)


def parsed(root):
    return ast_parser_node({"cloned_path": str(root)})["parsed_files"]


FULL_STACK = {
    "docker-compose.yml": "services:\n  proxy:\n    image: traefik:v3\n  db:\n    image: postgres:16\n",
    "backend/requirements.txt": "fastapi==0.1\nsqlalchemy==2.0\npsycopg==3\nredis==5\n",
    "backend/app/main.py": "from fastapi import FastAPI\nfrom app.api.items import router\n\napp = FastAPI()\n",
    "backend/app/api/items.py": (
        "from fastapi import APIRouter\nfrom app.services.store import save\n\nrouter = APIRouter()\n\n"
        "@router.get('/items/{item_id}')\ndef read(item_id):\n    return save(item_id)\n"
    ),
    "backend/app/services/store.py": "import redis\nfrom sqlalchemy import select\n\ndef save(x):\n    return x\n",
    "backend/tests/test_store.py": "import stripe\n\ndef test_x():\n    pass\n",
    "frontend/package.json": '{"name": "web", "dependencies": {"next": "16", "react": "19"}}',
    "frontend/src/page.tsx": (
        "import { load } from '@/lib/load';\n\nexport default function Page() { return load(); }\n"
    ),
    "frontend/src/lib/load.ts": "export function load() { return fetch(`${BASE}/api/v1/items/${id}`); }\n",
}

MONOREPO = {
    "package.json": '{"name": "root", "private": true}',
    "apps/web/package.json": '{"name": "@acme/web", "dependencies": {"next": "16", "@acme/api": "*"}}',
    "apps/web/src/page.tsx": "import { router } from '@acme/api';\n\nexport const page = () => router;\n",
    "packages/api/package.json": '{"name": "@acme/api", "dependencies": {"@acme/db": "*"}}',
    "packages/api/src/index.ts": "import { db } from '@acme/db/client';\n\nexport const router = db;\n",
    "packages/db/package.json": '{"name": "@acme/db", "dependencies": {"drizzle-orm": "1", "@vercel/postgres": "1"}}',
    "packages/db/src/client.ts": "import { sql } from '@vercel/postgres';\n\nexport const db = sql;\n",
}
