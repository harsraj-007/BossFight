import re
import json
import time
import socket
import ipaddress
import warnings
from pathlib import Path
from typing import List, Literal, Optional
from urllib.parse import urlparse, urljoin
import httpx
import numpy as np
from bs4 import BeautifulSoup, XMLParsedAsHTMLWarning
from pydantic import BaseModel, Field
from google.genai import types

from db import (
    ALLOWED_CATEGORIES,
    genai_client,
    question_bank_col,
    knowledge_gaps_col,
    QuestionBlueprint,
    GradingRubric,
    generate_content_with_fallback,
)

warnings.filterwarnings("ignore", category=XMLParsedAsHTMLWarning)


# =====================================================================
# 1. VECTOR EMBEDDING ENGINE (gemini-embedding-001 + L2 Normalization)
# =====================================================================
def generate_embeddings_batch(texts: List[str]) -> List[List[float]]:
    """Generates 768-d L2-normalized embeddings using gemini-embedding-001."""
    if not texts:
        return []

    response = genai_client.models.embed_content(
        model="gemini-embedding-001",
        contents=texts,
        config=types.EmbedContentConfig(output_dimensionality=768),
    )

    normalized_vectors = []
    for emb in response.embeddings:
        vec = np.array(emb.values, dtype=np.float32)
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm
        normalized_vectors.append(vec.tolist())

    return normalized_vectors


# =====================================================================
# 2. CURATED BASELINE SEEDER (DSA + CORE CS + SYSTEM DESIGN)
# =====================================================================
BASELINE_CURATED_BANK = [
    {
        "question": "What is the exact difference between DELETE, TRUNCATE, and DROP in SQL, and how do they behave inside a transaction Rollback?",
        "company": "General",
        "role": "SDE",
        "difficulty": "Easy",
        "category": "CS Fundamentals",
        "techTokens": ["sql", "dbms", "delete", "truncate", "drop", "acid", "transaction", "rollback"],
        "sourceUrl": "curated://core-cs/dbms-delete-truncate-drop",
        "sourcePlatform": "core_cs_curated",
        "gradingRubric": {
            "expectedKeypoints": [
                "DELETE is a DML command that removes rows one by one based on a WHERE clause and logs each row deletion in the transaction log.",
                "TRUNCATE is a DDL command that deallocates data pages to remove all rows at once without scanning individual rows.",
                "DROP is a DDL command that removes the entire table schema, indexes, and data from the database.",
                "DELETE can always be rolled back inside an uncommitted transaction; DROP and TRUNCATE auto-commit in most engines (like MySQL/Oracle) though PostgreSQL/SQL Server allow rolling back DDL inside a transaction block."
            ],
            "commonCandidateTraps": [
                "Claiming TRUNCATE cannot ever be rolled back in any database engine without caveats.",
                "Forgetting that DELETE fires row-level AFTER DELETE triggers whereas TRUNCATE does not."
            ],
            "followUpProbes": [
                "Why is TRUNCATE so much faster than DELETE without a WHERE clause on a 10-million-row table?"
            ]
        }
    },
    {
        "question": "Explain the difference between a Process and a Thread in an Operating System. Why is context switching between threads faster than between processes?",
        "company": "General",
        "role": "SDE",
        "difficulty": "Easy",
        "category": "CS Fundamentals",
        "techTokens": ["os", "operating-system", "process", "thread", "context-switch", "memory", "tlb", "cache"],
        "sourceUrl": "curated://core-cs/os-process-vs-thread",
        "sourcePlatform": "core_cs_curated",
        "gradingRubric": {
            "expectedKeypoints": [
                "A Process is an independent program in execution with its own isolated virtual address space (Code, Data, Heap, and Stack).",
                "Threads are lightweight execution units within the same process that share the Code, Data, and Heap segments, but each thread has its own independent Stack and Program Counter (registers).",
                "Thread context switching is faster because threads share the same virtual memory space, meaning the CPU does not need to flush the TLB (Translation Lookaside Buffer) or switch page tables."
            ],
            "commonCandidateTraps": [
                "Saying threads share the stack (each thread MUST have its own stack for local variables and function call frames).",
                "Saying thread switching is faster only because 'threads are smaller' without mentioning virtual memory page tables or TLB flushes."
            ],
            "followUpProbes": [
                "If one thread dereferences a null pointer or causes a segmentation fault, what happens to the other threads in that process?"
            ]
        }
    },
    {
        "question": "[Striver SDE / NeetCode Easy] Given the head of a singly linked list, how do you detect if it contains a cycle in O(1) auxiliary space? Explain mathematically why the fast pointer moves at 2x speed instead of 3x.",
        "company": "Amazon",
        "role": "SDE",
        "difficulty": "Easy",
        "category": "DSA",
        "techTokens": ["dsa", "linked-list", "two-pointers", "floyd-cycle", "fast-slow-pointer", "space-complexity"],
        "sourceUrl": "curated://striver-neetcode/linked-list-cycle",
        "sourcePlatform": "striver_neetcode",
        "gradingRubric": {
            "expectedKeypoints": [
                "Brute force uses a HashSet to store visited node references in O(N) time and O(N) space.",
                "Optimal approach uses Floyd's Tortoise and Hare algorithm: slow pointer moves 1 step, fast pointer moves 2 steps.",
                "Once both pointers enter the cycle, the distance between fast and slow decreases by exactly 1 node per step (2 - 1 = 1), guaranteeing they collide without jumping over each other.",
                "If fast moved at 3x speed, the relative gap changes by 2 per step, which could skip over the slow pointer if the gap is odd, delaying detection."
            ],
            "commonCandidateTraps": [
                "Checking node values (node.val) instead of memory references (node == slow), which breaks if duplicate values exist.",
                "Forgetting null-safety checks on fast and fast.next in the while loop condition."
            ],
            "followUpProbes": [
                "Once slow and fast meet inside the cycle, how do you find the exact starting node of the cycle in O(1) space?"
            ]
        }
    },
    {
        "question": "[Striver SDE / NeetCode Easy] Given an array of integers 'nums' and an integer 'target', how do you find the indices of the two numbers that add up to 'target' in O(N) time? When would a Two-Pointer approach be preferred over a HashMap?",
        "company": "Google",
        "role": "SDE",
        "difficulty": "Easy",
        "category": "DSA",
        "techTokens": ["dsa", "arrays", "hashmap", "two-pointers", "two-sum", "time-complexity"],
        "sourceUrl": "curated://striver-neetcode/two-sum",
        "sourcePlatform": "striver_neetcode",
        "gradingRubric": {
            "expectedKeypoints": [
                "Single-pass HashMap stores {value: index} and checks if (target - nums[i]) exists in O(1) average lookup time, achieving O(N) time and O(N) space.",
                "If the array is already sorted (or if indices don't need to be preserved and O(1) extra space is required), sorting + Two Pointers takes O(N log N) time and O(1) space."
            ],
            "commonCandidateTraps": [
                "Populating the HashMap in a separate first pass without handling duplicate elements that sum to target (e.g., [3, 3], target = 6).",
                "Claiming sorting + Two Pointers returns the original unsorted indices without storing index pairs."
            ],
            "followUpProbes": [
                "What happens to the worst-case time complexity of your HashMap approach if hash collisions occur for every element?"
            ]
        }
    },
    {
        "question": "[NeetCode 150 Medium] Given an array of daily temperatures, how do you find how many days you have to wait until a warmer temperature for each day in O(N) time? Walk through the data structure invariant.",
        "company": "Amazon",
        "role": "SDE",
        "difficulty": "Medium",
        "category": "DSA",
        "techTokens": ["dsa", "stack", "monotonic-stack", "arrays", "daily-temperatures", "amortized-analysis"],
        "sourceUrl": "curated://striver-neetcode/daily-temperatures-monotonic-stack",
        "sourcePlatform": "striver_neetcode",
        "gradingRubric": {
            "expectedKeypoints": [
                "Brute force scans ahead for each day i taking O(N^2) time.",
                "Optimal approach maintains a Monotonic Decreasing Stack storing array indices whose next warmer day has not yet been found.",
                "When iterating to temperature T[i], while the stack is non-empty and T[i] > T[stack.top()], we pop index 'prev' and set result[prev] = i - prev.",
                "Time complexity is strictly O(N) amortized because each index is pushed onto the stack once and popped at most once; space complexity is O(N)."
            ],
            "commonCandidateTraps": [
                "Pushing temperature values onto the stack instead of indices, making it impossible to calculate the index distance (i - prev).",
                "Using < instead of <= for the monotonic invariant when duplicate temperatures appear consecutively."
            ],
            "followUpProbes": [
                "How would you modify this if the temperature array were circular (like Next Greater Element II)?"
            ]
        }
    },
    {
        "question": "[Striver SDE Medium] Given an array of intervals where intervals[i] = [start_i, end_i], how do you merge all overlapping intervals? What is the exact time and auxiliary space complexity?",
        "company": "Microsoft",
        "role": "SDE",
        "difficulty": "Medium",
        "category": "DSA",
        "techTokens": ["dsa", "intervals", "sorting", "greedy", "arrays", "merge-intervals"],
        "sourceUrl": "curated://striver-neetcode/merge-intervals",
        "sourcePlatform": "striver_neetcode",
        "gradingRubric": {
            "expectedKeypoints": [
                "Sort intervals in ascending order by their start time: O(N log N).",
                "Iterate through sorted intervals while maintaining the 'current merged interval'; if next.start <= current.end, merge them via current.end = max(current.end, next.end).",
                "Otherwise, append 'current' to the output list and update current = next.",
                "Time Complexity: O(N log N) dominated by sorting; Space Complexity: O(N) for the output list (or O(log N) for in-place sort stack)."
            ],
            "commonCandidateTraps": [
                "Setting current.end = next.end instead of max(current.end, next.end), which fails when one interval completely engulfs another like [1, 10] and [2, 5].",
                "Sorting by end time instead of start time."
            ],
            "followUpProbes": [
                "If intervals arrive as a live stream throughout the day instead of a static array, what data structure would you use to maintain non-overlapping intervals?"
            ]
        }
    },
    {
        "question": "In MongoDB or SQL, suppose a table has 2 million rows and you frequently run: find({ userId: X }).sort({ createdAt: -1 }). Should you create a compound index on { userId: 1, createdAt: -1 } or { createdAt: -1, userId: 1 }? Explain why using B-Tree mechanics.",
        "company": "Amazon",
        "role": "SDE",
        "difficulty": "Medium",
        "category": "Backend/Frontend",
        "techTokens": ["mongodb", "dbms", "indexing", "compound-index", "b-tree", "esr-rule", "query-optimization"],
        "sourceUrl": "curated://core-cs/mongodb-compound-index-esr",
        "sourcePlatform": "core_cs_curated",
        "gradingRubric": {
            "expectedKeypoints": [
                "The index MUST be { userId: 1, createdAt: -1 } following the ESR (Equality, Sort, Range) rule.",
                "In a B-Tree compound index, keys are sorted first by the prefix field (userId), and within each identical userId, entries are already pre-sorted by createdAt descending.",
                "This allows the database engine to jump directly to the userId subtree in O(log N) and read the sorted results sequentially without an in-memory blocking sort stage.",
                "If indexed as { createdAt: -1, userId: 1 }, the engine must scan across the entire createdAt B-Tree and filter for userId."
            ],
            "commonCandidateTraps": [
                "Saying field order in a compound index does not matter as long as both fields are indexed.",
                "Creating two separate single-field indexes on userId and createdAt instead of one compound index."
            ],
            "followUpProbes": [
                "What happens if we also add a range filter on a third field, like { score: { $gte: 80 } }? Where does 'score' go in the compound index?"
            ]
        }
    },
    {
        "question": "When streaming real-time AI tokens from a Node.js/Express server to a React client, why might you choose HTTP Chunked Transfer Encoding (ReadableStream) over WebSockets or Server-Sent Events (SSE)?",
        "company": "General",
        "role": "SDE",
        "difficulty": "Medium",
        "category": "Backend/Frontend",
        "techTokens": ["nodejs", "express", "react", "streaming", "http-chunked", "websockets", "sse", "readablestream"],
        "sourceUrl": "curated://core-cs/http-chunked-streaming-vs-websockets",
        "sourcePlatform": "core_cs_curated",
        "gradingRubric": {
            "expectedKeypoints": [
                "LLM token streaming is unidirectional (Server -> Client) triggered by a single POST payload (containing the prompt/answers), making full-duplex WebSockets unnecessary overhead.",
                "Native browser EventSource (SSE) only supports GET requests out of the box and cannot easily send a large JSON POST body or custom Authorization Bearer headers without polyfills.",
                "HTTP Chunked Transfer Encoding over fetch() + response.body.getReader() + TextDecoder works natively over standard POST requests with JWT headers and stateless load balancers."
            ],
            "commonCandidateTraps": [
                "Claiming WebSockets are always faster without considering connection upgrade handshakes, stateful proxy sticky sessions, and firewall issues.",
                "Forgetting to pass { stream: true } to TextDecoder.decode() when multi-byte UTF-8 characters split across chunks."
            ],
            "followUpProbes": [
                "What happens on the Node.js server if the user closes their browser tab mid-stream while Gemini is still generating tokens?"
            ]
        }
    },
    {
        "question": "[Striver SDE / NeetCode Hard] Design and implement an LRU (Least Recently Used) Cache that supports get(key) and put(key, value) in strictly O(1) time complexity. How would you make it thread-safe under high concurrency?",
        "company": "Google",
        "role": "SDE",
        "difficulty": "Hard",
        "category": "DSA",
        "techTokens": ["dsa", "lru-cache", "hashmap", "doubly-linked-list", "design", "concurrency", "locks"],
        "sourceUrl": "curated://striver-neetcode/lru-cache-design",
        "sourcePlatform": "striver_neetcode",
        "gradingRubric": {
            "expectedKeypoints": [
                "Combines a HashMap {key -> Node*} for O(1) lookup with a Doubly Linked List (DLL) to maintain recency order and support O(1) node removal/insertion.",
                "Using dummy head and dummy tail sentinel nodes eliminates null-pointer edge cases when detaching or inserting nodes at the boundaries.",
                "On get(key), look up node in HashMap, detach it from its current DLL position, and move it to the head (most recently used).",
                "For thread safety, a global Mutex locks the entire cache (hurting read throughput because even get() mutates the DLL), so production systems use Sharded LRU caches (hashing keys across K independent segments) to reduce lock contention."
            ],
            "commonCandidateTraps": [
                "Using a Singly Linked List instead of a Doubly Linked List, which makes deleting a node in the middle O(N) because you don't have the 'prev' pointer.",
                "Forgetting to store the 'key' inside the DLL Node itself, which is required to delete the entry from the HashMap when evicting the tail node."
            ],
            "followUpProbes": [
                "Why can't you just use a standard Read-Write Lock (shared lock for get(), exclusive lock for put()) on an LRU cache?"
            ]
        }
    },
    {
        "question": "Suppose your backend deducts 10 credits per interview. If a user has 10 credits left and fires 5 concurrent POST requests simultaneously, why does 'const user = await User.findById(id); if (user.credits >= 10) { user.credits -= 10; await user.save(); }' fail, and how do you fix both the race condition and downstream API failure?",
        "company": "Amazon",
        "role": "SDE",
        "difficulty": "Hard",
        "category": "System Design",
        "techTokens": ["mongodb", "concurrency", "race-condition", "atomic", "toctou", "saga-pattern", "transactions"],
        "sourceUrl": "curated://core-cs/atomic-credit-deduction-saga",
        "sourcePlatform": "core_cs_curated",
        "gradingRubric": {
            "expectedKeypoints": [
                "Identifies the TOCTOU (Time-of-Check to Time-of-Use) race condition: all 5 concurrent requests read user.credits == 10 before any request writes back 0, allowing 5 interviews for the price of 1.",
                "Fixes the race condition using a single atomic compare-and-swap query: User.findOneAndUpdate({ _id: userId, credits: { $gte: 10 } }, { $inc: { credits: -10 } }), which executes under a document-level write lock in WiredTiger.",
                "Implements a Compensating Transaction (Saga pattern): deduct credits BEFORE calling the slow external LLM API, and execute an atomic refund ($inc: { credits: 10 }) in the catch block if the LLM call fails."
            ],
            "commonCandidateTraps": [
                "Deducting credits AFTER the LLM call finishes, which lets an attacker fire 20 parallel requests while only having 10 credits.",
                "Suggesting heavy multi-document distributed transactions when a single-document atomic operator ($gte + $inc) suffices."
            ],
            "followUpProbes": [
                "What happens if your Node.js server crashes (OOM or SIGKILL) right after deducting the 10 credits, while waiting for Gemini to respond, so the catch block never runs?"
            ]
        }
    }
]


def seed_baseline_curated_bank() -> dict:
    new_items = [
        item for item in BASELINE_CURATED_BANK
        if not question_bank_col.find_one({"sourceUrl": item["sourceUrl"]})
    ]
    if not new_items:
        return {"inserted": 0, "message": "All baseline curated questions already exist in DB."}

    texts_to_embed = [
        f"{q['category']} | {q['difficulty']} | {' '.join(q['techTokens'])} | {q['question']}"
        for q in new_items
    ]
    embeddings = generate_embeddings_batch(texts_to_embed)

    docs_to_insert = []
    for item, emb in zip(new_items, embeddings):
        blueprint = QuestionBlueprint(
            question=item["question"],
            company=item["company"],
            role=item["role"],
            difficulty=item["difficulty"],
            category=item["category"],
            techTokens=item["techTokens"],
            gradingRubric=GradingRubric(**item["gradingRubric"]),
            sourceUrl=item["sourceUrl"],
            sourcePlatform=item["sourcePlatform"],
            status="approved",
            embedding=emb,
        )
        docs_to_insert.append(blueprint.model_dump())

    question_bank_col.insert_many(docs_to_insert)
    return {"inserted": len(docs_to_insert), "message": "Baseline curated questions seeded & vectorized."}


# =====================================================================
# 3. SOURCE-GROUNDED URL & NOTES IMPORTER (SSRF-SAFE, ZERO INVENTION)
# =====================================================================
class GroundedKeypointItem(BaseModel):
    claim: str = Field(description="Concrete technical mechanism, complexity bound, or trade-off from the source")
    sourceQuote: str = Field(
        description="Verbatim quote (5 to 20 words) copied directly from the source text supporting this claim"
    )


class IngestedBlueprintItem(BaseModel):
    question: str = Field(description="Standalone 2nd-person technical interview question supported by the source")
    company: str = Field(description="Target company (e.g., Amazon, Google, General)")
    role: str = Field(description="Target role (e.g., AI Engineer, SDE)")
    difficulty: Literal["Easy", "Medium", "Hard"]
    category: Literal[
        "DSA",
        "CS Fundamentals",
        "System Design",
        "Backend/Frontend",
        "Data Science & ML",
        "Data Analytics & SQL",
        "AI / GenAI",
    ]
    techTokens: List[str] = Field(description="4 to 7 lowercase technical keywords")
    keypoints: List[GroundedKeypointItem] = Field(description="3 to 4 concrete grading keypoints")
    commonCandidateTraps: List[str] = Field(description="1 to 2 specific mistakes or shallow answers to penalize")
    followUpProbes: List[str] = Field(description="1 realistic follow-up question an interviewer would ask next")


def _validate_public_url(url: str) -> str:
    """Blocks non-HTTP schemes and private/local IP addresses (SSRF protection)."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL must start with http:// or https:// and include a valid hostname.")

    hostname = parsed.hostname.lower()
    if hostname in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        raise ValueError("Localhost URLs are blocked for security.")

    try:
        addr_info = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        raise ValueError(f"Could not resolve hostname: {hostname}")

    for info in addr_info:
        ip = ipaddress.ip_address(info[4][0])
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            raise ValueError("Private or internal network URLs are blocked for security.")

    return url


MAX_SOURCE_DOWNLOAD_BYTES = 512 * 1024  # 512 KB cap prevents memory exhaustion


def fetch_source_content(url: str, max_chars: int = 8000) -> str:
    """
    Fetches a public URL safely (validating redirects against private IPs and capping download size).
    Uses Reddit .rss XML endpoint automatically for reddit.com/r/ URLs.
    Raises ValueError on fetch failure instead of failing silently.
    """
    clean_url = _validate_public_url((url or "").strip())

    target_url = clean_url
    if "reddit.com/r/" in clean_url and not clean_url.endswith(".rss"):
        target_url = clean_url.split("?")[0].rstrip("/") + ".rss"

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    current_url = target_url
    status_code = None
    body_text = ""

    with httpx.Client(timeout=20.0, follow_redirects=False, verify=True) as http_client:
        for _ in range(4):
            _validate_public_url(current_url)
            with http_client.stream("GET", current_url, headers=headers) as resp:
                status_code = resp.status_code
                if status_code in (301, 302, 303, 307, 308) and resp.headers.get("location"):
                    current_url = urljoin(current_url, resp.headers["location"])
                    continue

                if status_code != 200:
                    raise ValueError(
                        f"Could not fetch URL (HTTP {status_code}). Paste the article text manually instead."
                    )

                chunks = bytearray()
                for chunk in resp.iter_bytes(chunk_size=16384):
                    chunks.extend(chunk)
                    if len(chunks) >= MAX_SOURCE_DOWNLOAD_BYTES:
                        break
                encoding = resp.encoding or "utf-8"
                body_text = bytes(chunks[:MAX_SOURCE_DOWNLOAD_BYTES]).decode(encoding, errors="replace")
                break
        else:
            raise ValueError("Too many redirects while fetching URL.")

    if status_code != 200 or not body_text:
        code = status_code if status_code is not None else "no response"
        raise ValueError(f"Could not fetch URL (HTTP {code}). Paste the article text manually instead.")

    soup = BeautifulSoup(body_text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript"]):
        tag.decompose()

    if "<entry>" in body_text:
        chunks = []
        for entry in soup.find_all("entry")[:12]:
            t = entry.find("title")
            c = entry.find("content")
            if t:
                chunks.append(t.get_text(" ", strip=True))
            if c:
                body_txt = BeautifulSoup(c.get_text(), "html.parser").get_text(" ", strip=True)
                chunks.append(body_txt)
        extracted = "\n\n".join(chunks)[:max_chars].strip()
    else:
        blocks = [
            el.get_text(" ", strip=True)
            for el in soup.find_all(["h1", "h2", "h3", "p", "li", "pre", "code"])
            if len(el.get_text(" ", strip=True)) > 20
        ]
        extracted = "\n".join(blocks)[:max_chars].strip()

    if len(extracted) < 80:
        raise ValueError("URL loaded but had too little readable text (likely JS-rendered or paywalled). Paste the text manually instead.")

    return extracted


def verify_quote_in_source(quote: str, source_text: str) -> bool:
    """Checks that the LLM's cited quote exists verbatim (ignoring punctuation/case) in the source."""
    if not quote or not source_text:
        return False
    norm_quote = re.sub(r"\W+", " ", quote.lower()).strip()
    norm_source = re.sub(r"\W+", " ", source_text.lower()).strip()
    return len(norm_quote) >= 12 and norm_quote in norm_source


def resolve_knowledge_gaps(
    custom_skills: Optional[List[str]] = None,
    source_url: Optional[str] = None,
    source_text: Optional[str] = None,
    target_category: Optional[str] = None,
) -> dict:
    """
    Source-Grounded Admin Importer:
    - Requires a real `source_url` or `source_text` (never invents questions from thin air).
    - Fails loudly if the URL cannot be fetched.
    - Stores verified quotes separately in `keypointQuotes` so candidate reports stay clean.
    - Only removes resolved skills from `knowledgegaps` if at least 1 blueprint was staged.
    """
    target_skills = [s.lower().strip() for s in (custom_skills or []) if s and s.strip()]
    clean_url = (source_url or "").strip()
    clean_text = (source_text or "").strip()
    clean_category = (target_category or "").strip()
    forced_category = clean_category if clean_category in ALLOWED_CATEGORIES else None

    if not clean_url and not clean_text:
        raise ValueError("Provide a public reference URL or paste source notes. Source-free question invention is disabled.")

    fetched_url_text = fetch_source_content(clean_url) if clean_url else ""
    combined_source = "\n\n".join(filter(None, [fetched_url_text, clean_text])).strip()

    if len(combined_source) < 80:
        raise ValueError("Source text is too short to extract grounded interview questions.")

    skills_label = ", ".join(target_skills) if target_skills else "the core technical concepts in the source text"
    category_hint = f"\n    Target Track / Category: {forced_category}" if forced_category else ""

    prompt = f"""
    You are a Senior Engineering Interviewer extracting technical interview questions and grading rubrics
    strictly from the provided Source Text.

    Target Skills / Topics: {skills_label}{category_hint}

    RULES:
    1. Extract 1 to 3 concrete 2nd-person interview questions that are genuinely supported by the Source Text.
       Assign each question its true difficulty ("Easy", "Medium", or "Hard") based only on what the text covers—do NOT invent topics outside the text.
    2. For each question, write 3 to 4 concrete `keypoints`. For every keypoint, copy a verbatim `sourceQuote` (5 to 20 words) directly from the Source Text.
    3. Include 1 to 2 `commonCandidateTraps` and 1 `followUpProbes`.
    4. Include relevant lowercase `techTokens`.

    SOURCE TEXT:
    {combined_source[:7500]}
    """

    ai_resp = generate_content_with_fallback(
        prompt=prompt,
        schema=list[IngestedBlueprintItem],
        temperature=0.1,
    )
    extracted_list = json.loads(ai_resp.text)

    staged = 0
    verified_quotes_count = 0
    stored_url = clean_url or "curated://admin-pasted-notes"

    if "reddit.com" in stored_url:
        platform = "reddit"
    elif "leetcode.com" in stored_url:
        platform = "leetcode"
    elif "interviewbit.com" in stored_url:
        platform = "interviewbit"
    else:
        platform = "url_ingester"

    for q_item in extracted_list:
        clean_keypoints = []
        verified_quotes = []

        for kp in q_item.get("keypoints", []):
            claim = (kp.get("claim") or "").strip()
            quote = (kp.get("sourceQuote") or "").strip()
            if not claim:
                continue
            clean_keypoints.append(claim)
            if verify_quote_in_source(quote, combined_source):
                verified_quotes_count += 1
                verified_quotes.append(quote)
            else:
                verified_quotes.append("")

        if not clean_keypoints:
            continue

        tokens = list(dict.fromkeys(
            [t.lower().strip() for t in q_item.get("techTokens", [])] + target_skills
        ))[:8]

        blueprint = QuestionBlueprint(
            question=q_item["question"],
            company=q_item.get("company") or "General",
            role=q_item.get("role") or "SDE",
            difficulty=q_item.get("difficulty", "Medium"),
            category=forced_category or q_item.get("category", "CS Fundamentals"),
            techTokens=tokens,
            gradingRubric=GradingRubric(
                expectedKeypoints=clean_keypoints,
                keypointQuotes=verified_quotes,
                commonCandidateTraps=q_item.get("commonCandidateTraps", []),
                followUpProbes=q_item.get("followUpProbes", []),
            ),
            sourceUrl=stored_url,
            sourcePlatform=platform,
            status="pending_review",
        )
        res = question_bank_col.update_one(
            {"sourceUrl": blueprint.sourceUrl, "question": blueprint.question},
            {"$setOnInsert": blueprint.model_dump()},
            upsert=True,
        )
        if res.upserted_id:
            staged += 1

    # Only clear logged gap skills when at least 1 blueprint was actually staged
    if staged > 0 and target_skills:
        knowledge_gaps_col.update_many(
            {},
            {"$pull": {"missingSkills": {"$in": target_skills}}}
        )
        knowledge_gaps_col.delete_many({"missingSkills": {"$size": 0}})

    return {
        "staged": staged,
        "resolvedSkills": target_skills if staged > 0 else [],
        "groundedQuotesVerified": verified_quotes_count,
    }


if __name__ == "__main__":
    print("🚀 Checking Baseline Curated Bank...")
    print("   ->", seed_baseline_curated_bank())
    total_approved = question_bank_col.count_documents({"status": "approved", "embedding.0": {"$exists": True}})
    total_pending = question_bank_col.count_documents({"status": "pending_review"})
    print(f"✅ QuestionBank: {total_approved} Approved & Vectorized | {total_pending} Pending Review")