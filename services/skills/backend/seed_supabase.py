"""Seed a fresh Supabase project with Skills service' skill taxonomy and its embeddings.

Run after supabase_schema.sql. Needs SUPABASE_URL, SUPABASE_SERVICE_KEY and (for embeddings)
GEMINI_API_KEY + GEMINI_EMBED_MODEL in the environment. Idempotent (upserts):

    python seed_supabase.py              # taxonomy + embeddings
    python seed_supabase.py --no-embed   # taxonomy only

Prints counts only, never keys.
"""
import os
import sys

from supabase import create_client

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from forge_adapter.local_backends import taxonomy_rows  # noqa: E402  (same rows the local fakes use)

BATCH = 24


def embedding_text(row: dict) -> str:
    # Same text shape as SkillsEmbeddingService.generate_skill_embedding.
    parts = [row["canonical_name"], f"Category: {row['category']}"]
    if row.get("description"):
        parts.append(f"Description: {row['description']}")
    return " | ".join(parts)


def main() -> int:
    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    rows = taxonomy_rows()
    for row in rows:
        row.pop("id", None)  # let the database assign ids; skill_id is the natural key
    client.table("skills_taxonomy").upsert(rows, on_conflict="skill_id").execute()
    stored = client.table("skills_taxonomy").select("skill_id", count="exact").execute()
    print(f"skills_taxonomy: {stored.count} rows")

    if "--no-embed" in sys.argv:
        return 0

    import openai

    ai = openai.OpenAI(
        api_key=os.environ["GEMINI_API_KEY"],
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    )
    model = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001")
    for start in range(0, len(rows), BATCH):
        chunk = rows[start : start + BATCH]
        texts = [embedding_text(r) for r in chunk]
        data = ai.embeddings.create(model=model, input=texts, dimensions=1536).data
        client.table("skills_embeddings").upsert(
            [
                {"skill_id": r["skill_id"], "embedding": d.embedding, "text_content": t, "embedding_version": model}
                for r, t, d in zip(chunk, texts, data)
            ],
            on_conflict="skill_id",
        ).execute()
    stored = client.table("skills_embeddings").select("skill_id", count="exact").execute()
    print(f"skills_embeddings: {stored.count} rows")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
