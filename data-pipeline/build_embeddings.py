"""Build offline bge-small-en-v1.5 ONNX embeddings for all people in data/startups.db."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import numpy as np
from fastembed import TextEmbedding

ROOT_DIR = Path(__file__).parent.parent
DATA_DIR = ROOT_DIR / "data"
BACKEND_DATA_DIR = ROOT_DIR / "backend" / "data"
DB_PATH = DATA_DIR / "startups.db"

MODEL_NAME = "BAAI/bge-small-en-v1.5"


def person_to_embed_text(row: sqlite3.Row) -> str:
    edu = ", ".join(json.loads(row["education"] or "[]"))
    past = ", ".join(json.loads(row["past_companies"] or "[]"))
    skills = ", ".join(json.loads(row["skills"] or "[]"))
    interests = ", ".join(json.loads(row["interests"] or "[]"))
    return (
        f"{row['person_name']} — {row['role']} at {row['company_name']} ({row['sector']}, {row['hq_city']}). "
        f"{row['headline'] or ''} {row['bio'] or ''} "
        f"Education: {edu}. Past: {past}. Skills: {skills}. Interests: {interests}. "
        f"Company: {row['description']}"
    ).strip()


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        """
        SELECT p.id, p.name AS person_name, p.role, p.headline, p.bio,
               p.education, p.past_companies, p.skills, p.interests,
               c.name AS company_name, c.sector, c.hq_city, c.description
        FROM people p
        JOIN companies c ON p.company_id = c.id
        ORDER BY p.is_synthetic ASC, p.id ASC
        """
    ).fetchall()
    conn.close()

    ids = [r["id"] for r in rows]
    texts = [person_to_embed_text(r) for r in rows]

    model = TextEmbedding(model_name=MODEL_NAME)
    vecs = list(model.embed(texts, batch_size=64))
    mat = np.asarray(vecs, dtype=np.float32)
    # L2-normalize for fast dot-product cosine similarity
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    mat = mat / norms

    np.save(DATA_DIR / "embeddings.npy", mat)
    (DATA_DIR / "embeddings_ids.json").write_text(json.dumps(ids))

    BACKEND_DATA_DIR.mkdir(parents=True, exist_ok=True)
    np.save(BACKEND_DATA_DIR / "embeddings.npy", mat)
    (BACKEND_DATA_DIR / "embeddings_ids.json").write_text(json.dumps(ids))

    print(f"Saved embeddings: shape={mat.shape}, ids={len(ids)}")


if __name__ == "__main__":
    main()
