<h1 align="center">RepoHawk</h1>

<p align="center">
  <b>Paste a GitHub link. Get a map of the codebase where every connection opens the code that proves it.</b>
</p>

<p align="center">
  <a href="https://repohawk.app"><b>Try it at repohawk.app</b></a>
</p>

<p align="center">
  <a href="https://github.com/AKSHAYRAM2003/RepoHawk/actions/workflows/ci.yml"><img src="https://github.com/AKSHAYRAM2003/RepoHawk/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<a href="https://repohawk.app"><img src="docs/agents.webp" width="100%" alt="RepoHawk's three agents. Scout lists the files to change for a task, Blind Spots colours the map by what you know, and Backpack packs a repository into one text."></a>

<p align="center"><sub>The three agents working on <a href="https://github.com/miguelgrinberg/microblog">microblog</a>. Waiting time is cut, and the Blind Spots question and progress are examples.</sub></p>

## Why it is different

Ask an AI to draw your architecture and it can invent a service you don't have. RepoHawk doesn't let the model decide what exists:

- **The code draws the map.** Imports, routes and manifests decide which parts and links exist.
- **Every link has proof.** Click a connection to open the file behind it.
- **AI only describes.** It names and explains the parts it is given. It can't add one.

## What you can do

| Tool | What it does |
|---|---|
| **Map** | See the parts of a project in layers, from the interface down to the data. |
| **Chat** | Ask how something works. It searches the repo, opens the files that matter and names them in the answer. |
| **Scout** | Paste a task or an issue. Get the files to change, what could break and the tests to add. |
| **Blind Spots** | Get one question at a time about important code you haven't shown you understand. |
| **Backpack** | Pack a whole repository into one text that fits the AI chat you already use. |

RepoHawk only reads your code. It never edits, runs or pushes it.

## How accurate is it?

Measured on 5 public repositories on 22 December 2026, averaged:

| Check | Result |
|---|---|
| Expected parts that were found | 87% |
| Boxes drawn that were correct | 77% |
| Links drawn that were correct | 66% |
| Searches that found the right file | 78% |

It's a small test, so treat the map as a guide and open the files to confirm. The test repos and scoring are in [`backend/evals`](backend/evals).

**Languages:** Python, JavaScript and TypeScript show parts and the links between them. Other languages show parts without links.

## How it works

```mermaid
flowchart LR
  A[GitHub URL or archive] --> B[Clone]
  B --> C[Parse with tree-sitter]
  C --> D[Index for search]
  D --> E[Build the map from facts in the code]
  E --> F[Drop anything without proof]
  F --> G[Map, Chat, Scout, Blind Spots]
```

The steps run as a [LangGraph](https://github.com/langchain-ai/langgraph) pipeline. The last one uses no AI: it removes any box without files and any link without evidence.

| Part | Built with |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS, React Flow |
| Backend | FastAPI, Celery, SQLAlchemy |
| AI | LangGraph, OpenRouter or Amazon Bedrock |
| Data | PostgreSQL, Redis, ChromaDB |

## Run it yourself

You need Docker, Node.js 20, an [OpenRouter](https://openrouter.ai/keys) key and a [Clerk](https://clerk.com) app for sign-in.

**1. Backend**

```bash
git clone https://github.com/AKSHAYRAM2003/RepoHawk.git
cd RepoHawk
cp backend/.env.example backend/.env
```

In `backend/.env`, set `OPENROUTER_API_KEY`, `CLERK_SECRET_KEY` and `JWT_SECRET_KEY`. Free models on OpenRouter come and go, so set each `MODEL_` value to one from its [current list](https://openrouter.ai/models) that supports tool calling. Set `LANGCHAIN_TRACING_V2=false` unless you use LangSmith.

Then start the database, Redis, API and worker:

```bash
docker compose up --build
```

**2. Frontend**

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/auth/login
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/auth/signup
```

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. The API docs are at http://localhost:8000/docs.

**Your code and AI providers:** to answer questions, pieces of your code are sent to the model provider you choose, and to LangSmith if you turn tracing on.

## Contributing

Bug reports and pull requests are welcome. Good places to start:

- **A wrong map:** [open an issue](https://github.com/AKSHAYRAM2003/RepoHawk/issues/new) with the repo link and what is missing or wrong.
- **Links for another language:** today they work for Python, JavaScript and TypeScript.

Run the checks before you open a pull request:

```bash
cd backend && pip install -r requirements.txt pytest httpx && pytest
cd frontend && npm ci && npx tsc --noEmit
```

## License

[MIT](LICENSE). The fonts in `frontend/public/fonts` are not covered by it and keep their own licenses.

If RepoHawk helped you find your way around a codebase, a star helps other people find it too.
