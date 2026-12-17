"""Semantic retrieval tool backed by ChromaDB and LangChain."""

from __future__ import annotations

from pathlib import Path
import re
from typing import Any, Dict, List, Optional

from langchain_core.tools import tool

from config import get_settings
from knowledge.ingest import (
    COLLECTION_NAME,
    _ChromaEmbeddingAdapter,
    get_chroma_client,
    get_langchain_embeddings,
    ingest_documents,
)

# Minimum cosine similarity (1 - cosine_distance) required to consider a match relevant.
MIN_SIMILARITY_THRESHOLD = 0.22


def _ensure_collection(db_path: Optional[Path] = None):
    client = get_chroma_client(db_path)
    adapter = _ChromaEmbeddingAdapter(get_langchain_embeddings())
    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=adapter,
        metadata={"hnsw:space": "cosine"},
    )
    if collection.count() == 0:
        ingest_documents(db_path=db_path)
        collection = client.get_or_create_collection(
            name=COLLECTION_NAME,
            embedding_function=adapter,
            metadata={"hnsw:space": "cosine"},
        )
    return collection


def retrieve_first_aid_docs(
    query: str,
    top_k: int = 3,
    db_path: Optional[Path] = None,
) -> List[Dict[str, Any]]:
    """Retrieve relevant first-aid chunks and source citations from ChromaDB."""
    clean_query = (query or "").strip()
    if not clean_query:
        return []

    try:
        collection = _ensure_collection(db_path=db_path)
        total = collection.count()
        if total == 0:
            return []

        results = collection.query(
            query_texts=[clean_query],
            n_results=min(max(top_k * 2, 6), total),
            include=["documents", "metadatas", "distances"],
        )
    except Exception:
        return []

    docs_batch = results.get("documents") or [[]]
    metas_batch = results.get("metadatas") or [[]]
    dists_batch = results.get("distances") or [[]]

    query_terms = {
        t for t in re.findall(r"[a-z0-9]+", clean_query.lower()) if len(t) > 2
    }

    retrieved: List[Dict[str, Any]] = []
    for doc, meta, dist in zip(docs_batch[0], metas_batch[0], dists_batch[0]):
        similarity = 1.0 - float(dist) if dist is not None else 0.0
        if similarity < MIN_SIMILARITY_THRESHOLD:
            continue
        doc_terms = set(re.findall(r"[a-z0-9]+", str(doc).lower()))
        overlap = len(query_terms & doc_terms) / max(1, len(query_terms))
        hybrid_score = round(similarity + (0.15 * overlap), 4)
        meta_dict = meta or {}
        retrieved.append(
            {
                "content": doc,
                "title": str(meta_dict.get("title", "Medical Guidance")),
                "document": str(meta_dict.get("document", "unknown.md")),
                "section": str(meta_dict.get("section", "General")),
                "review_status": str(
                    meta_dict.get("review_status", "DRAFT - REQUIRES CLINICAL REVIEW")
                ),
                "similarity": round(similarity, 4),
                "hybrid_score": hybrid_score,
            }
        )

    retrieved.sort(key=lambda item: item["hybrid_score"], reverse=True)
    return retrieved[:top_k]


@tool
def search_first_aid_knowledge(query: str) -> str:
    """Search the curated ResQ ChromaDB first-aid knowledge base for relevant steps."""
    matches = retrieve_first_aid_docs(query=query, top_k=3)
    if not matches:
        return (
            "No sufficiently relevant first-aid guidance was found in the local "
            "knowledge base. Recommend contacting professional medical care."
        )
    formatted: List[str] = []
    for item in matches:
        formatted.append(
            f"[{item['title']} | Source: {item['document']} | Section: {item['section']}]\n"
            f"{item['content']}"
        )
    return "\n\n---\n\n".join(formatted)
