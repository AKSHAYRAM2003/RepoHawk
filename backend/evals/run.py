"""
Live eval: runs the real parser, embedder and architect on pinned repos.

    python -m evals.run --repos-dir /tmp/eval-repos --label baseline --diagram-runs 3

Uses the models configured in .env, so it needs network and may cost money.
Chat answers are not scored yet; only whether the right file is retrieved.
"""

import argparse
import datetime
import json
import logging
import statistics
import subprocess
from pathlib import Path
from unittest.mock import patch

import chromadb

from app.agents.nodes import architect, critique, embedder
from app.agents.nodes.ast_parser import ast_parser_node
from app.core.config import settings
from app.core.embeddings import get_embeddings
from evals.scoring import score_coverage, score_diagram, score_retrieval

DATASET = Path(__file__).parent / "dataset"
RESULTS = Path(__file__).parent / "results"
TOP_K = 8


def checkout(repo: dict, root: Path) -> Path:
    path = root / repo["name"]
    if not path.exists():
        path.mkdir(parents=True)
        for cmd in (["init", "-q"], ["fetch", "-q", "--depth", "1", repo["url"], repo["commit"]],
                    ["checkout", "-q", "FETCH_HEAD"]):
            subprocess.run(["git", "-C", str(path), *cmd], check=True)
    return path


def draw(state: dict) -> dict:
    """The diagram as the pipeline would save it: built, named, then verified."""
    out = architect.architect_node(state)
    if out.get("error"):
        return out
    checked = critique.critique_node({**state, **out})
    checked["named_by_model"] = any(line.startswith("✅ Named") for line in out["progress_log"])
    return checked


def evaluate(repo: dict, root: Path, diagram_runs: int) -> dict:
    path = checkout(repo, root)
    parsed = ast_parser_node({"cloned_path": str(path)})
    state = {"repo_url": repo["url"], "cloned_path": str(path), "repo_id": f"eval-{repo['name']}",
             "retry_count": 0, **parsed}

    client = chromadb.EphemeralClient()
    with patch.object(embedder, "get_chroma_client", lambda: client):
        embedder.embedder_node(state)
    collection = client.get_collection(f"repo_{state['repo_id'].replace('-', '_')}")
    indexed = [m["path"] for m in collection.get(include=["metadatas"])["metadatas"]]
    # The vector width shows which model really ran: the remote one falls back to
    # a local one without failing.
    dim = len(collection.peek(1)["embeddings"][0])

    embeddings = get_embeddings()
    cases = []
    for q in repo["questions"]:
        hits = collection.query(query_embeddings=[embeddings.embed_query(q["q"])],
                                n_results=min(TOP_K, collection.count()))
        cases.append((q["files"], [m["path"] for m in hits["metadatas"][0]]))

    runs, shown = [], set()
    for _ in range(diagram_runs):
        out = draw(state)
        if out.get("error"):
            runs.append({"error": out["error"]})
            continue
        scores = score_diagram(out["reactflow_nodes"], out["reactflow_edges"], repo)
        scores["named_by_model"] = out["named_by_model"]
        shown.update(p for n in out["reactflow_nodes"] for p in n["data"]["files"])
        scores["boxes"] = [n.get("data", {}).get("label") for n in out["reactflow_nodes"]]
        runs.append(scores)

    return {
        "repo": repo["name"], "holdout": repo["holdout"],
        "files_parsed": len(parsed["parsed_files"]),
        "embedding_dim": dim,
        "files_in_diagram": len(shown), "files_indexed": len(set(indexed)),
        "diagram_coverage": score_coverage(shown, repo),
        "search_coverage": score_coverage(indexed, repo),
        "retrieval": score_retrieval(cases),
        "diagram_runs": runs,
    }


def summarise(r: dict) -> str:
    ok = [x for x in r["diagram_runs"] if "error" not in x]
    line = (f"{r['repo']:<18} in boxes {r['files_in_diagram']:>3}/{r['files_parsed']:<3} "
            f"indexed {r['files_indexed']:>3}  cov diagram {r['diagram_coverage']['coverage']:.0%} "
            f"search {r['search_coverage']['coverage']:.0%}  hit@8 {r['retrieval']['hit_rate']:.0%} dim {r['embedding_dim']}")
    if ok:
        mean = lambda k: statistics.mean(x[k] for x in ok)
        line += (f"  recall {mean('component_recall'):.0%} precision {mean('component_precision'):.0%} "
                 f"edges {mean('edge_precision'):.0%}/{mean('edge_recall'):.0%} "
                 f"invented {statistics.mean(len(x['invented']) for x in ok):.1f} ({len(ok)} runs)")
    return line


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repos-dir", required=True, type=Path)
    parser.add_argument("--label", required=True)
    parser.add_argument("--diagram-runs", type=int, default=3)
    args = parser.parse_args()
    logging.disable(logging.WARNING)

    results = []
    for file in sorted(DATASET.glob("*.json")):
        results.append(evaluate(json.loads(file.read_text()), args.repos_dir, args.diagram_runs))
        print(summarise(results[-1]), flush=True)

    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"{args.label}.json").write_text(json.dumps({
        "date": datetime.date.today().isoformat(),
        "diagram_model": settings.MODEL_DIAGRAM,
        "results": results,
    }, indent=1))


if __name__ == "__main__":
    main()
