"""
Score Scout on real closed issues: how many of the files the developers changed
does it name? Plain search over the same index is the baseline.

    python -m evals.scout_run --repos-dir DIR --label cheap [--model ID] [--limit N]

Uses the network and your model key.
"""
import argparse
import asyncio
import json
import logging
import os
import re
import statistics
import subprocess
import time
from pathlib import Path

from app.agents.nodes.ast_parser import ast_parser_node
from app.agents.nodes.embedder import embedder_node
from app.agents.nodes.facts import extract_facts
from app.agents.nodes.graph_builder import build_graph
from app.core.llm import get_chat_llm, get_llm
from app.providers.model import ChatModel
from app.providers.repo_index import RepoIndex
from app.scout.agent import run_scout
from evals.scout_scoring import score_files

HERE = Path(__file__).parent
TOP = 5
# Truth holds only source files, so plain search is not charged for finding these.
NOT_SOURCE = re.compile(r"(^|/)(tests?|testing|docs?|examples?|benchmarks?|scripts|__tests__)(/|_)|\.test\.|_test\.|\.spec\.")


def prepare(task: dict, repos: Path):
    """Fetch the code as it was before the fix, index it and build the diagram boxes."""
    name = f"{task['repo'].replace('/', '_')}_{task['issue']}"
    root = repos / name
    if not any(p.name != ".git" for p in root.glob("*")):  # absent, or an earlier download failed
        root.mkdir(parents=True, exist_ok=True)
        url = f"https://github.com/{task['repo']}.git"
        for args in (["init", "-q"], ["fetch", "-q", "--depth", "1", url, task["base_sha"]],
                     ["checkout", "-q", "FETCH_HEAD"]):
            subprocess.run(["git", "-C", str(root), *args], check=True)
    parsed = ast_parser_node({"cloned_path": str(root)})["parsed_files"]
    repo_id = f"eval-{name}"
    embedder_node({"repo_id": repo_id, "parsed_files": parsed})
    nodes = build_graph(extract_facts(str(root), parsed))["nodes"]
    return RepoIndex(repo_id, root=str(root)), nodes


async def scout_files(question: str, index, nodes, model, trace: Path):
    end, started = None, time.monotonic()
    async for event in run_scout(question, index, nodes, model):
        end = event
    trace.write_text(json.dumps(end["log"], indent=1))
    brief = end["brief"]
    return {
        "files": [c["path"] for c in brief["changes"] if not c["new_file"]] if brief else [],
        "brief": bool(brief), "stopped": end["stopped"], "rejections": end["rejections"],
        "tokens_in": end["tokens_in"], "tokens_out": end["tokens_out"],
        "seconds": round(time.monotonic() - started),
    }


async def main(args):
    tasks = json.loads((HERE / "tasks" / "tasks.json").read_text())[:args.limit]
    llm = get_llm(model=args.model, temperature=0.1, timeout=90.0) if args.model else get_chat_llm()
    out = HERE / "results" / f"scout-{args.label}.json"
    out.parent.mkdir(exist_ok=True)
    # Keep what an earlier run with this label already scored.
    wanted = "search" if args.search_only else "scout"
    earlier = json.loads(out.read_text())["tasks"] if out.exists() else []
    kept = {(r["repo"], r["issue"]): r for r in earlier if wanted in r}
    rows = [kept.get((t["repo"], t["issue"])) or
            {"repo": t["repo"], "issue": t["issue"], "truth": t["files"]} for t in tasks]

    def save():
        out.write_text(json.dumps({"model": getattr(llm, "model_name", "?"), "tasks": rows}, indent=1))

    # Indexing blocks, so it is finished before any run's clock starts.
    ready = []
    for task, row in zip(tasks, rows):
        if wanted in row:
            continue
        question = f"{task['title']}\n\n{task['body']}"
        try:
            index, nodes = prepare(task, Path(args.repos_dir))
            hits = index.search(question[:1500], limit=60)
            found = [p for p in dict.fromkeys(p for p, _ in hits) if not NOT_SOURCE.search(p)][:TOP]
            row["search"] = {"files": found, **score_files(found, task["files"])}
            ready.append((task, row, question, index, nodes))
        except Exception as error:
            row["error"] = repr(error)[:300]
        print("ready", task["repo"], task["issue"], row.get("error", ""), flush=True)
    save()

    slots = asyncio.Semaphore(args.parallel)

    async def score(task, row, question, index, nodes):
        async with slots:
            try:
                run = await scout_files(question, index, nodes, ChatModel(llm),
                                        out.parent / f"{args.label}-{task['issue']}.trace.json")
                row["scout"] = {**run, **score_files(run["files"], task["files"])}
            except Exception as error:
                row["error"] = repr(error)[:300]
            save()
            print(task["repo"], task["issue"], "search", round(row["search"]["recall"], 2),
                  "scout", round(row["scout"]["recall"], 2) if "scout" in row else "-",
                  row.get("scout", {}).get("stopped", ""), row.get("error", ""), flush=True)

    if not args.search_only:
        await asyncio.gather(*(score(*item) for item in ready))

    print(f"scored {sum(wanted in r for r in rows)} of {len(rows)}")
    for who in ("search", "scout"):
        scored = [r[who] for r in rows if who in r]
        if scored:
            print(who, f"n={len(scored)}", *(
                f"{key}={statistics.mean(s[key] for s in scored):.2f}" for key in ("recall", "precision", "hit")))
    tokens = [(r["scout"]["tokens_in"], r["scout"]["tokens_out"]) for r in rows if "scout" in r]
    if tokens:
        print("tokens in/out:", sum(t[0] for t in tokens), sum(t[1] for t in tokens))


if __name__ == "__main__":
    logging.basicConfig(level=logging.ERROR)
    cli = argparse.ArgumentParser()
    cli.add_argument("--repos-dir", required=True)
    cli.add_argument("--label", required=True)
    cli.add_argument("--model")
    cli.add_argument("--limit", type=int)
    cli.add_argument("--parallel", type=int, default=1,
                     help="more is faster, but providers reserve credit for every open request")
    cli.add_argument("--search-only", action="store_true")
    asyncio.run(main(cli.parse_args()))
