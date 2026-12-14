import time
from pymongo import UpdateOne
from db import question_bank_col
from scraper import generate_embeddings_batch


def approve_and_vectorize_pending(batch_size: int = 20):
    """
    Finds all questions with status='pending_review' (or missing embeddings),
    computes their 768-d L2-normalized Gemini embeddings in batches,
    and automatically respects the 100-items-per-minute Free Tier rate limit.
    """
    pending_docs = list(
        question_bank_col.find(
            {
                "$or": [
                    {"status": "pending_review"},
                    {"status": "approved", "embedding": {"$size": 0}},
                ]
            }
        )
    )

    if not pending_docs:
        print("✅ Zero pending questions found. All questions in DB are already approved & vectorized!")
        return

    print(f"📦 Found {len(pending_docs)} pending questions. Vectorizing in batches of {batch_size}...")

    total_approved = 0
    for i in range(0, len(pending_docs), batch_size):
        batch = pending_docs[i : i + batch_size]
        texts_to_embed = [
            f"{doc.get('category', 'CS Fundamentals')} | {doc.get('difficulty', 'Medium')} | "
            f"{' '.join(doc.get('techTokens', []))} | {doc.get('question', '')}"
            for doc in batch
        ]

        # Retry automatically if the 100-items/minute embedding quota triggers
        embeddings = []
        for attempt in range(3):
            try:
                embeddings = generate_embeddings_batch(texts_to_embed)
                break
            except Exception as e:
                if ("429" in str(e) or "RESOURCE_EXHAUSTED" in str(e)) and attempt < 2:
                    print("   ⏳ Hit 100 items/min embedding rate limit. Sleeping 35s to reset window...")
                    time.sleep(35)
                else:
                    raise e

        if len(embeddings) != len(batch):
            raise RuntimeError("Embedding generation failed or returned mismatched vector count.")

        bulk_ops = []
        for doc, emb in zip(batch, embeddings):
            bulk_ops.append(
                UpdateOne(
                    {"_id": doc["_id"]},
                    {"$set": {"status": "approved", "embedding": emb}}
                )
            )

        if bulk_ops:
            res = question_bank_col.bulk_write(bulk_ops)
            total_approved += res.modified_count
            print(f"   -> Batch {i // batch_size + 1}: Vectorized & approved {res.modified_count} questions.")

        # Pause 13s between 20-item batches (~92 items/min) to stay under 100 items/min
        if i + batch_size < len(pending_docs):
            time.sleep(13)

    final_count = question_bank_col.count_documents({"status": "approved", "embedding.0": {"$exists": True}})
    print(f"\n🎉 Done! Total Approved & Vectorized Questions in RAG Index: {final_count}")


if __name__ == "__main__":
    approve_and_vectorize_pending()