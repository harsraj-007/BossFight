import io
import re
import time
import asyncio
import threading
import numpy as np
from pypdf import PdfReader
from rank_bm25 import BM25Okapi
from typing import List, Dict, Any
from datetime import datetime, timezone
from pydantic import BaseModel
from google.genai import types

from db import question_bank_col, knowledge_gaps_col
from scraper import generate_embeddings_batch


class CandidateProfileSignal(BaseModel):
    coreTechTokens: List[str]
    projectHighlights: List[str]
    semanticSearchQuery: str


MULTIWORD_PHRASE_MAP = {
    "system design": "system-design",
    "dynamic programming": "dynamic-programming",
    "linked list": "linked-list",
    "linked lists": "linked-list",
    "monotonic stack": "monotonic-stack",
    "priority queue": "priority-queue",
    "topological sort": "topological-sort",
    "union find": "union-find",
    "sliding window": "sliding-window",
    "two pointers": "two-pointers",
    "two pointer": "two-pointers",
    "binary search": "binary-search",
    "lru cache": "lru-cache",
    "lfu cache": "lfu-cache",
    "bit manipulation": "bit-manipulation",
    "b tree": "b-tree",
    "b-tree": "b-tree",
    "compound index": "compound-index",
    "race condition": "race-condition",
    "race conditions": "race-condition",
    "operating system": "operating-system",
    "operating systems": "operating-system",
    "context switch": "context-switch",
    "context switching": "context-switch",
    "virtual memory": "virtual-memory",
    "computer networks": "computer-networks",
    "spring boot": "spring-boot",
    "load balancer": "load-balancer",
    "rate limiting": "rate-limiting",
    "consistent hashing": "consistent-hashing",
    "cap theorem": "cap-theorem",
    "saga pattern": "saga-pattern",
    "self attention": "self-attention",
    "multi head attention": "multi-head-attention",
    "flash attention": "flash-attention",
    "vector database": "vector-database",
    "vector databases": "vector-database",
    "vector search": "vector-database",
    "fine tuning": "fine-tuning",
    "prompt engineering": "prompt-engineering",
    "kv cache": "kv-cache",
    "ai agent": "ai-agent",
    "ai agents": "ai-agent",
    "agentic rag": "ai-agent",
    "scikit learn": "scikit-learn",
    "feature engineering": "feature-engineering",
    "window function": "window-functions",
    "window functions": "window-functions",
    "a/b testing": "ab-testing",
    "random forest": "random-forest",
    "linear regression": "linear-regression",
    "logistic regression": "logistic-regression",
    "machine learning": "ml",
}

KNOWN_TECH_GAZETTEER = {
    "dsa", "arrays", "linked-list", "monotonic-stack", "queue",
    "hashmap", "hashset", "bst", "trie", "heap", "priority-queue", "graph",
    "bfs", "dfs", "dijkstra", "topological-sort", "union-find", "dp", "dynamic-programming",
    "greedy", "backtracking", "sliding-window", "two-pointers", "binary-search",
    "lru-cache", "lfu-cache", "bit-manipulation", "recursion",
    "dbms", "sql", "mysql", "postgresql", "mongodb", "nosql", "indexing", "b-tree",
    "compound-index", "acid", "normalization", "sharding", "replication",
    "deadlock", "concurrency", "atomic", "race-condition", "mvcc",
    "os", "operating-system", "thread", "context-switch", "virtual-memory",
    "paging", "segmentation", "tlb", "mutex", "semaphore",
    "cn", "computer-networks", "tcp", "udp", "http", "https", "dns", "tls",
    "websockets", "sse", "readablestream", "rest", "graphql", "grpc",
    "nodejs", "expressjs", "react", "javascript", "typescript", "python", "java", "cpp",
    "golang", "rust", "spring-boot", "fastapi", "nextjs", "redux", "tailwind",
    "redis", "kafka", "rabbitmq", "docker", "kubernetes", "aws", "ci-cd", "nginx",
    "microservices", "system-design", "lld", "hld", "load-balancer", "rate-limiting",
    "caching", "consistent-hashing", "cap-theorem", "saga-pattern", "idempotency",
    "jwt", "oauth", "oops", "solid",
    "ai", "genai", "ml", "llm", "rag", "transformer", "self-attention", "multi-head-attention",
    "flash-attention", "embeddings", "vector-database", "fine-tuning", "lora", "qlora",
    "rlhf", "dpo", "ai-agent", "prompt-engineering", "tokenization", "kv-cache",
    "pytorch", "scikit-learn", "pandas", "numpy", "nlp", "bm25", "rrf", "hnsw",
    "langgraph", "langchain", "llamaindex", "vllm", "chromadb", "pinecone", "faiss",
    "milvus", "qdrant", "crewai", "autogen", "pydantic", "ollama", "ppo", "grpo", "moe", "rope",
    "xgboost", "lightgbm", "feature-engineering", "ab-testing", "window-functions",
    "random-forest", "linear-regression", "logistic-regression", "statistics", "probability",
    "powerbi", "tableau", "matplotlib", "seaborn", "etl",
}

TECH_SYNONYM_MAP = {
    "node.js": "nodejs", "node": "nodejs", "express.js": "expressjs",
    "reactjs": "react", "react.js": "react", "next.js": "nextjs", "c++": "cpp",
    "linked": "linked-list", "monotonic": "monotonic-stack", "lru": "lru-cache",
    "findoneandupdate": "atomic", "$inc": "atomic", "$gte": "atomic",
    "btree": "b-tree", "websocket": "websockets", "threads": "thread",
    "llms": "llm", "transformers": "transformer", "embedding": "embeddings",
    "agentic": "ai-agent", "agents": "ai-agent", "finetuning": "fine-tuning",
}


def parse_resume_pdf_bytes(pdf_bytes: bytes) -> str:
    if not pdf_bytes:
        return ""
    if not pdf_bytes.lstrip().startswith(b"%PDF-"):
        raise ValueError("Uploaded file is not a valid PDF document.")
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        pages_text = [
            page.extract_text().strip()
            for page in reader.pages
            if (page.extract_text() or "").strip()
        ]
    except Exception as exc:
        raise ValueError("Could not parse uploaded PDF file.") from exc
    return re.sub(r"\s+", " ", "\n".join(pages_text)).strip()


def normalize_phrases(text: str) -> str:
    lowered = text.lower()
    for phrase, canonical in MULTIWORD_PHRASE_MAP.items():
        if phrase in lowered:
            lowered = re.sub(rf"\b{re.escape(phrase)}\b", canonical, lowered)
    return lowered


def tokenize_for_bm25(text: str) -> List[str]:
    stopwords = {
        "the", "and", "for", "with", "what", "why", "how", "explain", "difference",
        "between", "when", "would", "you", "use", "given", "that", "from", "into",
        "are", "this", "have", "has", "does", "can", "will", "your", "their"
    }
    normalized_text = normalize_phrases(text)
    raw_tokens = re.findall(r"[$a-zA-Z0-9+#.-]{2,}", normalized_text)
    normalized = []
    for t in raw_tokens:
        clean = t.strip(".")
        mapped = TECH_SYNONYM_MAP.get(clean, clean)
        if mapped not in stopwords and len(mapped) >= 2:
            normalized.append(mapped)
    return normalized


def extract_verified_tech_tokens(text: str) -> List[str]:
    tokens = tokenize_for_bm25(text)
    verified = []
    for t in tokens:
        if t in KNOWN_TECH_GAZETTEER and t not in verified:
            verified.append(t)
    return verified


DATA_AI_CATEGORIES = {"AI / GenAI", "Data Science & ML", "Data Analytics & SQL"}


def _is_ai_role(role: str) -> bool:
    return bool(
        re.search(
            r"\b(ai|ml|genai|nlp|llm|data\s+scien\w*|data\s+analy\w*|analytics|analyst|machine\s+learning)\b",
            (role or "").lower(),
        )
    )


def extract_candidate_profile_deterministic(
    resume_text: str,
    role: str,
    company: str,
    experience: str,
    difficulty: str,
    job_description: str = ""
) -> CandidateProfileSignal:
    is_data_ai = _is_ai_role(role)

    default_tokens = (
        ["llm", "rag", "transformer", "embeddings", "ml", "sql", "python"]
        if is_data_ai
        else ["dsa", "dbms", "os", "nodejs", "mongodb", "system-design"]
    )

    combined_text = f"{role} {job_description} {resume_text}".strip()
    verified_tokens = extract_verified_tech_tokens(combined_text)
    final_tokens = (
        verified_tokens[:15]
        if len(verified_tokens) >= 3
        else (verified_tokens + [t for t in default_tokens if t not in verified_tokens])[:10]
    )

    highlights = []
    if resume_text.strip():
        for line in re.split(r"(?:\n|•|\.\s+)", resume_text):
            clean_line = line.strip()
            if 35 < len(clean_line) < 180 and any(
                k in clean_line.lower()
                for k in ("built", "implemented", "designed", "developed", "solved", "rag", "api", "mongodb")
            ):
                highlights.append(clean_line)
            if len(highlights) >= 3:
                break

    resume_snippet = " ".join(highlights)[:300]
    company_part = f" at {company}" if company and company != "General" else ""
    semantic_query = (
        f"{difficulty} {role} technical interview{company_part} ({experience}) "
        f"testing {', '.join(final_tokens[:10])}. {job_description[:200]} {resume_snippet}"
    ).strip()

    return CandidateProfileSignal(
        coreTechTokens=final_tokens,
        projectHighlights=highlights,
        semanticSearchQuery=semantic_query,
    )


_RAG_CACHE_TTL_SEC = 60.0
_cache_lock = threading.Lock()
_rag_cache: Dict[str, Any] = {
    "expires_at": 0.0,
    "q_dim": 0,
    "find_ref": None,
    "docs": [],
    "global_vocab": set(),
}


def invalidate_rag_cache() -> None:
    """Clears the in-memory RAG snapshot when admin approves or rejects questions."""
    with _cache_lock:
        _rag_cache["expires_at"] = 0.0
        _rag_cache["docs"] = []
        _rag_cache["global_vocab"] = set()


def _load_approved_bank(q_dim: int) -> tuple[List[Dict[str, Any]], set]:
    now = time.monotonic()
    find_ref = question_bank_col.find
    with _cache_lock:
        if (
            _rag_cache["docs"]
            and now < _rag_cache["expires_at"]
            and _rag_cache["q_dim"] == q_dim
            and _rag_cache["find_ref"] == find_ref
        ):
            return _rag_cache["docs"], _rag_cache["global_vocab"]

    projection = {
        "_id": 1, "question": 1, "company": 1, "role": 1, "difficulty": 1,
        "category": 1, "techTokens": 1, "gradingRubric": 1,
        "sourceUrl": 1, "sourcePlatform": 1, "embedding": 1,
    }
    raw_docs = list(
        question_bank_col.find({"status": "approved", "embedding.0": {"$exists": True}}, projection)
    )

    valid_docs: List[Dict[str, Any]] = []
    token_coverage: Dict[str, int] = {}

    for doc in raw_docs:
        emb = doc.get("embedding")
        if not isinstance(emb, list) or len(emb) != q_dim:
            continue

        tokens_2x = doc.get("techTokens", []) * 2
        doc_text = " ".join([" ".join(tokens_2x), doc.get("question", ""), doc.get("category", "")])
        bm25_tokens = tokenize_for_bm25(doc_text)

        for tok in set(tokenize_for_bm25(" ".join(doc.get("techTokens", [])) + " " + doc.get("question", ""))):
            token_coverage[tok] = token_coverage.get(tok, 0) + 1

        valid_docs.append({
            **doc,
            "_bm25_tokens": bm25_tokens,
            "_emb_vec": np.array(emb, dtype=np.float32),
        })

    global_vocab = {tok for tok, count in token_coverage.items() if count >= 2}

    with _cache_lock:
        _rag_cache["expires_at"] = time.monotonic() + _RAG_CACHE_TTL_SEC
        _rag_cache["q_dim"] = q_dim
        _rag_cache["find_ref"] = find_ref
        _rag_cache["docs"] = valid_docs
        _rag_cache["global_vocab"] = global_vocab

    return valid_docs, global_vocab


def retrieve_hybrid_rrf(
    query_tokens: List[str],
    query_embedding: List[float],
    target_difficulty: str = "Medium",
    top_k: int = 5,
    rrf_k: int = 60,
    excluded_ids: List[str] = None,
    focus_categories: List[str] = None,
    target_role: str = "SDE",
) -> Dict[str, Any]:
    excluded_set = set(excluded_ids or [])
    clean_categories = [c for c in (focus_categories or []) if c]
    notices: List[str] = []

    q_dim = len(query_embedding)
    valid_docs, global_vocab = _load_approved_bank(q_dim)
    if not valid_docs:
        return {"retrieved": [], "missingSkills": query_tokens[:5], "fallbackNotice": None}

    # 1. Focus Category Filter (keep Data/AI buckets out of SDE unless explicitly selected)
    cat_fallback = False
    if clean_categories:
        filtered = [d for d in valid_docs if d.get("category") in clean_categories]
        if len(filtered) >= top_k:
            candidates = filtered
        else:
            candidates = valid_docs
            cat_fallback = True
            notices.append(
                f"Only {len(filtered)} approved question(s) in {', '.join(clean_categories)}; included closest matches from other topics."
            )
    elif not _is_ai_role(target_role):
        sde_pool = [d for d in valid_docs if d.get("category") not in DATA_AI_CATEGORIES]
        candidates = sde_pool if len(sde_pool) >= top_k else valid_docs
    else:
        candidates = valid_docs

    # 2. Difficulty Filter (prioritize matching difficulty even when pool < top_k)
    req_diff_lower = (target_difficulty or "Medium").strip().lower()
    diff_filtered = [
        d for d in candidates
        if (d.get("difficulty") or "Medium").strip().lower() == req_diff_lower
    ]
    diff_fallback = False
    if len(diff_filtered) >= top_k:
        candidates = diff_filtered
    else:
        diff_fallback = True
        notices.append(
            f"Fewer than {top_k} {target_difficulty} questions in this pool; mixed difficulties included."
        )

    # 3. Exclude recently seen questions from last 3 matches (prioritize unseen even when < top_k)
    unseen_fallback = False
    if excluded_set:
        unseen = [c for c in candidates if str(c["_id"]) not in excluded_set]
        if len(unseen) >= top_k:
            candidates = unseen
        else:
            unseen_fallback = True

    num_docs = len(candidates)

    # Channel 1: Sparse Lexical Scoring (Okapi BM25, 2x weight on curated techTokens)
    corpus_tokens = [doc["_bm25_tokens"] for doc in candidates]
    bm25 = BM25Okapi(corpus_tokens)
    clean_query_tokens = [t.lower().strip() for t in query_tokens if t.strip()]
    bm25_scores = np.array(bm25.get_scores(clean_query_tokens), dtype=np.float32)

    # Channel 2: Dense Semantic Scoring (NumPy dot product on L2-normalized vectors)
    doc_matrix = np.stack([doc["_emb_vec"] for doc in candidates])
    q_vec = np.array(query_embedding, dtype=np.float32)
    q_norm = np.linalg.norm(q_vec)
    if q_norm > 0:
        q_vec = q_vec / q_norm
    cosine_scores = np.dot(doc_matrix, q_vec)

    # Channel 3: Reciprocal Rank Fusion (RRF, k=60)
    bm25_order = np.argsort(-bm25_scores)
    cosine_order = np.argsort(-cosine_scores)

    bm25_ranks = np.empty(num_docs, dtype=np.int32)
    cosine_ranks = np.empty(num_docs, dtype=np.int32)
    bm25_ranks[bm25_order] = np.arange(1, num_docs + 1)
    cosine_ranks[cosine_order] = np.arange(1, num_docs + 1)

    scored_results = []
    for idx, doc in enumerate(candidates):
        r_bm25 = int(bm25_ranks[idx])
        r_dense = int(cosine_ranks[idx])
        rrf_score = (1.0 / (rrf_k + r_bm25)) + (1.0 / (rrf_k + r_dense))
        diff_match = 1 if (doc.get("difficulty") or "Medium").lower() == req_diff_lower else 0
        cat_match = 1 if (not cat_fallback or doc.get("category") in clean_categories) else 0
        unseen_match = 1 if (not unseen_fallback or str(doc["_id"]) not in excluded_set) else 0

        sort_key = (
            cat_match,
            unseen_match,
            diff_match if diff_fallback else 0,
            rrf_score + (0.001 * diff_match),
        )
        scored_results.append((
            sort_key,
            {
                "questionId": str(doc["_id"]),
                "question": doc["question"],
                "company": doc.get("company", "General"),
                "role": doc.get("role", "SDE"),
                "difficulty": doc.get("difficulty", "Medium"),
                "category": doc.get("category", "CS Fundamentals"),
                "techTokens": doc.get("techTokens", []),
                "gradingRubric": doc.get("gradingRubric", {}),
                "sourceUrl": doc.get("sourceUrl", ""),
                "sourcePlatform": doc.get("sourcePlatform", ""),
                "metrics": {
                    "rrfScore": round(rrf_score, 6),
                    "cosineScore": round(float(cosine_scores[idx]), 4),
                    "bm25Score": round(float(bm25_scores[idx]), 4),
                    "bm25Rank": r_bm25,
                    "cosineRank": r_dense,
                },
            },
        ))

    scored_results.sort(key=lambda pair: pair[0], reverse=True)
    ordered_items = [item for _, item in scored_results]

    # Enforce fair bucket distribution:
    # - Multiple focus categories: guarantee floor(top_k / K) per chosen category, then fill best RRF
    # - Open search: cap any single category at 2 so one large bucket doesn't dominate
    top_candidates = []
    seen_ids = set()
    bucket_counts: Dict[str, int] = {}

    if len(clean_categories) >= 2 and not cat_fallback:
        min_per_bucket = max(1, top_k // len(clean_categories))
        for item in ordered_items:
            bucket = item.get("category", "CS Fundamentals")
            if bucket in clean_categories and bucket_counts.get(bucket, 0) < min_per_bucket:
                top_candidates.append(item)
                seen_ids.add(item["questionId"])
                bucket_counts[bucket] = bucket_counts.get(bucket, 0) + 1
            if len(top_candidates) == top_k:
                break
    else:
        max_per_bucket = 2 if not clean_categories else top_k
        for item in ordered_items:
            bucket = item.get("category", "CS Fundamentals")
            if bucket_counts.get(bucket, 0) < max_per_bucket:
                top_candidates.append(item)
                seen_ids.add(item["questionId"])
                bucket_counts[bucket] = bucket_counts.get(bucket, 0) + 1
            if len(top_candidates) == top_k:
                break

    for item in ordered_items:
        if len(top_candidates) >= top_k:
            break
        if item["questionId"] not in seen_ids:
            top_candidates.append(item)
            seen_ids.add(item["questionId"])

    missing_skills = [t for t in clean_query_tokens if t not in global_vocab]

    return {
        "retrieved": top_candidates,
        "missingSkills": missing_skills[:5],
        "fallbackNotice": " ".join(notices) if notices else None,
    }


def log_knowledge_gap(company: str, role: str, difficulty: str, missing_skills: List[str]):
    if not missing_skills:
        return
    knowledge_gaps_col.update_one(
        {"company": company or "General", "role": role or "SDE", "difficulty": difficulty},
        {
            "$addToSet": {"missingSkills": {"$each": missing_skills}},
            "$inc": {"occurrenceCount": 1},
            "$set": {"lastSeenAt": datetime.now(timezone.utc)}
        },
        upsert=True
    )


async def generate_rag_interview_package(
    role: str,
    experience: str = "0-1 Years",
    company: str = "General",
    difficulty: str = "Medium",
    resume_text: str = "",
    job_description: str = "",
    num_questions: int = 5,
    excluded_ids: List[str] = None,
    focus_categories: List[str] = None,
) -> Dict[str, Any]:
    profile = extract_candidate_profile_deterministic(
        resume_text=resume_text,
        role=role,
        company=company,
        experience=experience,
        difficulty=difficulty,
        job_description=job_description,
    )

    embeddings_list = await asyncio.to_thread(
        generate_embeddings_batch, [profile.semanticSearchQuery]
    )
    query_emb = embeddings_list[0]

    rag_result = retrieve_hybrid_rrf(
        query_tokens=profile.coreTechTokens,
        query_embedding=query_emb,
        target_difficulty=difficulty,
        top_k=num_questions,
        excluded_ids=excluded_ids,
        focus_categories=focus_categories,
        target_role=role,
    )

    retrieved_docs = rag_result["retrieved"]
    missing_skills = rag_result["missingSkills"]

    if missing_skills:
        log_knowledge_gap(company, role, difficulty, missing_skills)

    return {
        "candidateProfile": profile.model_dump(),
        "questions": [d["question"] for d in retrieved_docs],
        "questionBlueprints": retrieved_docs,
        "knowledgeGapsLogged": missing_skills,
        "fallbackNotice": rag_result.get("fallbackNotice"),
    }