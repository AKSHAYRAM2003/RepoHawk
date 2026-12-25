"""Read access to one analysed repository: its search index and, if kept, its clone."""
import os
from typing import List, Optional, Tuple

from app.core.embeddings import get_embeddings
from app.core.vector_store import get_chroma_client

Chunk = Tuple[str, str]  # (file path, snippet)


class RepoIndex:
    def __init__(self, repo_id: str, root: Optional[str] = None):
        self.repo_id = repo_id
        self.root = root if root and os.path.isdir(root) else None

    def _collection(self):
        return get_chroma_client().get_collection(name=f"repo_{self.repo_id.replace('-', '_')}")

    def search(self, query: str, limit: int = 6) -> List[Chunk]:
        found = self._collection().query(
            query_embeddings=[get_embeddings().embed_query(query)], n_results=limit)
        return [(meta.get("path", "unknown"), doc)
                for doc, meta in zip(found["documents"][0], found["metadatas"][0])]

    def chunks(self, path: Optional[str] = None) -> List[Chunk]:
        found = self._collection().get(where={"path": path} if path else None,
                                       include=["documents", "metadatas"])
        rows = sorted(zip(found["metadatas"], found["documents"]),
                      key=lambda row: (row[0].get("path", ""), int(row[0].get("chunk_index", 0))))
        return [(meta.get("path", "unknown"), doc) for meta, doc in rows]
