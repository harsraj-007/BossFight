import numpy as np
from rank_bm25 import BM25Okapi
from db import question_bank_col
from scraper import generate_embeddings_batch
from rag import tokenize_for_bm25

# Ground-Truth Evaluation Suite: (Query Tokens, Semantic Query, Expected Target Substring)
BENCHMARK_SUITE = [
    (
        ["mongodb", "compound-index", "b-tree", "indexing"],
        "How should fields be ordered in a MongoDB compound index for equality and sort queries using B-Tree mechanics?",
        "compound index"
    ),
    (
        ["dsa", "monotonic-stack", "arrays"],
        "Find how many days to wait for a warmer temperature in O(N) time using a monotonic stack.",
        "warmer temperature"
    ),
    (
        ["dsa", "lru-cache", "hashmap", "concurrency"],
        "Design an LRU cache with O(1) get and put operations and make it thread-safe.",
        "lru"
    ),
    (
        ["mongodb", "concurrency", "race-condition", "atomic"],
        "Prevent TOCTOU race conditions during concurrent credit deduction using atomic database operations.",
        "concurrent"
    ),
    (
        ["nodejs", "streaming", "readablestream", "websockets"],
        "Why choose HTTP chunked streaming via ReadableStream over WebSockets or SSE for AI token streaming?",
        "readablestream"
    ),
    (
        ["os", "process", "thread", "context-switch", "tlb"],
        "Why is context switching between threads faster than between processes in an operating system?",
        "context switch"
    ),
    (
        ["llm", "attention", "transformer"],
        "Why do we scale dot-product attention by the square root of dk in Transformers?",
        "scale the dot product attention"
    ),
    (
        ["llm", "kv-cache", "memory"],
        "What is the KV cache in Transformer inference and how does it speed up autoregressive generation?",
        "kv cache"
    ),
]


def run_retrieval_ablation_benchmark(k: int = 5, rrf_k: int = 60):
    candidates = list(
        question_bank_col.find(
            {"status": "approved", "embedding.0": {"$exists": True}},
            {"question": 1, "category": 1, "company": 1, "techTokens": 1, "embedding": 1}
        )
    )
    num_docs = len(candidates)
    print(f"📊 Evaluating Retrieval across {num_docs} Vectorized Questions (Top-{k})...\n")

    # Build BM25 corpus & Dense Matrix once
    corpus_tokens = []
    for doc in candidates:
        tokens_2x = doc.get("techTokens", []) * 2
        doc_text = " ".join([" ".join(tokens_2x), doc.get("question", ""), doc.get("category", "")])
        corpus_tokens.append(tokenize_for_bm25(doc_text))

    bm25 = BM25Okapi(corpus_tokens)
    doc_matrix = np.array([doc["embedding"] for doc in candidates], dtype=np.float32)

    # Batch-embed all 8 benchmark semantic queries in 1 API call
    semantic_queries = [item[1] for item in BENCHMARK_SUITE]
    query_embeddings = generate_embeddings_batch(semantic_queries)

    metrics = {
        "BM25 (Sparse Lexical Only)": {"hits": 0, "rr_sum": 0.0},
        "Cosine (Dense Vector Only)": {"hits": 0, "rr_sum": 0.0},
        "Hybrid RRF (BM25 + Cosine)": {"hits": 0, "rr_sum": 0.0},
    }

    for (q_tokens, sem_q, target_substr), q_emb in zip(BENCHMARK_SUITE, query_embeddings):
        # 1. BM25 Ranking
        bm25_scores = np.array(bm25.get_scores(q_tokens), dtype=np.float32)
        bm25_order = np.argsort(-bm25_scores)

        # 2. Dense Cosine Ranking
        q_vec = np.array(q_emb, dtype=np.float32)
        cosine_scores = np.dot(doc_matrix, q_vec / max(np.linalg.norm(q_vec), 1e-9))
        cosine_order = np.argsort(-cosine_scores)

        # 3. Hybrid RRF Ranking
        bm25_ranks = np.empty(num_docs, dtype=np.int32)
        cosine_ranks = np.empty(num_docs, dtype=np.int32)
        bm25_ranks[bm25_order] = np.arange(1, num_docs + 1)
        cosine_ranks[cosine_order] = np.arange(1, num_docs + 1)

        rrf_scores = (1.0 / (rrf_k + bm25_ranks)) + (1.0 / (rrf_k + cosine_ranks))
        rrf_order = np.argsort(-rrf_scores)

        for method_name, order in [
            ("BM25 (Sparse Lexical Only)", bm25_order),
            ("Cosine (Dense Vector Only)", cosine_order),
            ("Hybrid RRF (BM25 + Cosine)", rrf_order),
        ]:
            top_k_indices = order[:k]
            found_rank = None
            for rank_idx, doc_idx in enumerate(top_k_indices, start=1):
                if target_substr.lower() in candidates[doc_idx]["question"].lower():
                    found_rank = rank_idx
                    break
            if found_rank is not None:
                metrics[method_name]["hits"] += 1
                metrics[method_name]["rr_sum"] += 1.0 / found_rank

    total_q = len(BENCHMARK_SUITE)
    print(f"| Retrieval Method | Recall@{k} (Hit Rate) | MRR@{k} (Mean Reciprocal Rank) |")
    print("|---|---|---|")
    for name, m in metrics.items():
        recall = (m["hits"] / total_q) * 100.0
        mrr = m["rr_sum"] / total_q
        print(f"| **{name}** | {recall:.1f}% ({m['hits']}/{total_q}) | **{mrr:.3f}** |")


if __name__ == "__main__":
    run_retrieval_ablation_benchmark()