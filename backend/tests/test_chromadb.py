"""Tests for ChromaDB medical knowledge ingestion and semantic retrieval."""

from pathlib import Path

from knowledge.ingest import DOCS_DIR, ingest_documents
from tools.kb_retriever import retrieve_first_aid_docs


def test_all_knowledge_docs_marked_for_clinical_review() -> None:
    md_files = sorted(DOCS_DIR.glob("*.md"))
    assert len(md_files) >= 10
    for md_file in md_files:
        content = md_file.read_text(encoding="utf-8")
        assert "DRAFT - REQUIRES CLINICAL REVIEW" in content, f"Missing clinical review banner in {md_file.name}"


def test_chromadb_ingestion_persistence_and_retrieval(tmp_path: Path) -> None:
    db_dir = tmp_path / "chroma_test_db"
    count = ingest_documents(docs_dir=DOCS_DIR, db_path=db_dir, reset=True)
    assert count >= 10
    assert db_dir.exists()

    # Re-open from persisted folder and verify semantic retrieval returns bleeding guidance.
    bleeding_docs = retrieve_first_aid_docs("heavy bleeding wound direct pressure", top_k=3, db_path=db_dir)
    assert len(bleeding_docs) >= 1
    assert any(doc["document"] == "bleeding.md" for doc in bleeding_docs)
    assert all("title" in doc and "document" in doc and "section" in doc for doc in bleeding_docs)


def test_chromadb_returns_empty_for_unrelated_gibberish(tmp_path: Path) -> None:
    db_dir = tmp_path / "chroma_test_db_empty"
    ingest_documents(docs_dir=DOCS_DIR, db_path=db_dir, reset=True)
    results = retrieve_first_aid_docs("xyzzy qwertyuiop zxqvbnm", top_k=3, db_path=db_dir)
    assert results == []
