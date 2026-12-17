"""Medical knowledge ingestion pipeline using LangChain splitters and ChromaDB."""

from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple

import chromadb
from chromadb.api.types import Documents, EmbeddingFunction, Embeddings
from langchain_core.embeddings import Embeddings as LangChainEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

from config import get_settings

DOCS_DIR = Path(__file__).resolve().parent / "docs"
COLLECTION_NAME = "resq_first_aid_kb"

# Light domain synonym expansion so semantic queries like "heart attack" or
# "trouble breathing" align strongly with related first-aid guidance chunks.
_DOMAIN_SYNONYMS: Dict[str, Tuple[str, ...]] = {
    "anaphylaxis": ("allergy", "allergic", "swelling", "throat", "epinephrine", "hives"),
    "allergic": ("anaphylaxis", "allergy", "hives", "swelling", "throat"),
    "bleeding": ("blood", "wound", "hemorrhage", "cut", "pressure"),
    "blood": ("bleeding", "wound", "pressure"),
    "burn": ("burns", "thermal", "scald", "blister", "fire", "chemical"),
    "burns": ("burn", "thermal", "scald", "blister", "fire", "chemical"),
    "choking": ("airway", "cough", "breathing", "swallow", "obstructed"),
    "cpr": ("cardiac", "unresponsive", "compressions", "aed", "breathing", "heart"),
    "unconscious": ("unresponsive", "faint", "fainting", "cpr", "collapse", "awakening"),
    "unresponsive": ("unconscious", "cpr", "fainting", "breathing"),
    "faint": ("fainting", "dizzy", "lightheaded", "collapse", "unconscious"),
    "fainting": ("faint", "dizzy", "lightheaded", "recovery"),
    "fracture": ("broken", "bone", "sprain", "limb", "swelling", "deformed"),
    "broken": ("fracture", "bone", "limb", "immobilize"),
    "poison": ("poisoning", "toxic", "overdose", "chemical", "bleach", "swallowed"),
    "poisoning": ("poison", "toxic", "overdose", "chemical", "ingestion"),
    "overdose": ("poisoning", "poison", "pills", "toxic"),
    "heat": ("heatstroke", "exhaustion", "sun", "dehydration", "hot", "sweating"),
    "heatstroke": ("heat", "hot", "confused", "cooling"),
    "seizure": ("seizures", "convulsion", "epilepsy", "fit", "shaking"),
    "seizures": ("seizure", "convulsion", "epilepsy", "fit", "shaking"),
}


_STOPWORDS = {
    "i", "me", "my", "myself", "we", "our", "you", "your", "he", "she", "it", "they",
    "a", "an", "the", "and", "but", "or", "if", "of", "at", "by", "for", "with",
    "to", "from", "in", "on", "into", "is", "am", "are", "was", "were", "be", "been",
    "have", "has", "had", "do", "does", "did", "got", "get", "this", "that", "these",
    "very", "some", "any", "as", "so", "not", "no",
}


class LocalMedicalEmbeddings(LangChainEmbeddings):
    """Deterministic LangChain-compatible embedding model for offline ChromaDB use.

    Produces L2-normalized 384-dimensional vectors combining word tokens, character
    trigrams, and clinical synonym expansions so semantic retrieval remains fast,
    reproducible, and functional without paid API keys or external downloads.
    """

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim

    def _embed_one(self, text: str) -> List[float]:
        vec = [0.0] * self.dim
        raw_tokens = re.findall(r"[a-z0-9]+", text.lower())
        tokens = [t for t in raw_tokens if t not in _STOPWORDS] or raw_tokens
        if not tokens:
            vec[0] = 1.0
            return vec

        def _add_feature(feature: str, weight: float) -> None:
            digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % self.dim
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign * weight

        for token in tokens:
            _add_feature(f"w:{token}", 3.0)
            if len(token) > 4 and token.endswith("s"):
                _add_feature(f"w:{token[:-1]}", 2.0)
            for i in range(max(0, len(token) - 2)):
                _add_feature(f"tri:{token[i:i+3]}", 0.2)
            for syn in _DOMAIN_SYNONYMS.get(token, ()):
                _add_feature(f"w:{syn}", 1.5)

        for i in range(len(tokens) - 1):
            _add_feature(f"bi:{tokens[i]}_{tokens[i+1]}", 1.5)

        norm = math.sqrt(sum(v * v for v in vec))
        if norm == 0.0:
            vec[0] = 1.0
            return vec
        return [v / norm for v in vec]

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        return [self._embed_one(t) for t in texts]

    def embed_query(self, text: str) -> List[float]:
        return self._embed_one(text)


class _ChromaEmbeddingAdapter(EmbeddingFunction[Documents]):
    """Adapts a LangChain Embeddings instance to ChromaDB's EmbeddingFunction."""

    def __init__(self, lc_embeddings: LangChainEmbeddings) -> None:
        self._lc = lc_embeddings

    @staticmethod
    def name() -> str:
        return "resq-local-medical-embeddings"

    def get_config(self) -> Dict[str, Any]:
        return {"provider": "resq-local-medical-embeddings"}

    @staticmethod
    def build_from_config(config: Dict[str, Any]) -> "_ChromaEmbeddingAdapter":
        return _ChromaEmbeddingAdapter(LocalMedicalEmbeddings())

    def __call__(self, input: Documents) -> Embeddings:
        return self._lc.embed_documents(list(input))


def get_langchain_embeddings() -> LangChainEmbeddings:
    """Return configured LangChain Embeddings with safe local fallback."""
    settings = get_settings()
    if not settings.use_mock_llm:
        provider = settings.llm_provider.strip().lower()
        if provider == "openai":
            try:
                from langchain_openai import OpenAIEmbeddings

                return OpenAIEmbeddings(api_key=settings.llm_api_key)
            except Exception:
                pass
        elif provider in {"google", "gemini"}:
            try:
                from langchain_google_genai import GoogleGenerativeAIEmbeddings

                return GoogleGenerativeAIEmbeddings(
                    model="models/embedding-001",
                    google_api_key=settings.llm_api_key,
                )
            except Exception:
                pass
    return LocalMedicalEmbeddings()


def get_chroma_client(db_path: Path | None = None) -> chromadb.ClientAPI:
    """Create or open a persistent local ChromaDB client."""
    target = db_path or get_settings().resolved_chroma_path
    target.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(target))


def _extract_title(markdown_text: str, fallback: str) -> str:
    for line in markdown_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return fallback


def _extract_section(chunk_text: str) -> str:
    for line in chunk_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("## "):
            return stripped[3:].strip()
    return "General Guidance"


def ingest_documents(
    docs_dir: Path | None = None,
    db_path: Path | None = None,
    reset: bool = False,
) -> int:
    """Read Markdown medical documents, split into chunks, and store in ChromaDB."""
    source_dir = docs_dir or DOCS_DIR
    if not source_dir.exists():
        raise FileNotFoundError(f"Knowledge docs directory not found: {source_dir}")

    md_files = sorted(source_dir.glob("*.md"))
    if not md_files:
        return 0

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=650,
        chunk_overlap=80,
        separators=["\n## ", "\n### ", "\n\n", "\n", " "],
    )

    lc_embeddings = get_langchain_embeddings()
    adapter = _ChromaEmbeddingAdapter(lc_embeddings)
    client = get_chroma_client(db_path)

    if reset:
        try:
            client.delete_collection(name=COLLECTION_NAME)
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=adapter,
        metadata={"hnsw:space": "cosine"},
    )

    ids: List[str] = []
    documents: List[str] = []
    metadatas: List[Dict[str, str]] = []

    for md_file in md_files:
        raw = md_file.read_text(encoding="utf-8")
        title = _extract_title(raw, md_file.stem.replace("_", " ").title())
        chunks = splitter.split_text(raw)
        for idx, chunk in enumerate(chunks):
            chunk_id = f"{md_file.stem}__chunk_{idx}"
            ids.append(chunk_id)
            documents.append(chunk)
            metadatas.append(
                {
                    "title": title,
                    "document": md_file.name,
                    "section": _extract_section(chunk),
                    "review_status": "DRAFT - REQUIRES CLINICAL REVIEW",
                }
            )

    if ids:
        collection.upsert(ids=ids, documents=documents, metadatas=metadatas)

    return len(ids)


if __name__ == "__main__":
    count = ingest_documents(reset=True)
    print(f"Ingested {count} knowledge chunks into ChromaDB at {get_settings().resolved_chroma_path}")
