import json
import time
from typing import List
from pydantic import BaseModel, Field
from pymongo import UpdateOne

from db import question_bank_col, generate_content_with_fallback


class GeneratedRubricEntry(BaseModel):
    docIndex: int = Field(description="0-based batch index matching the input question")
    expectedKeypoints: List[str] = Field(
        description="3 to 4 specific, verifiable technical keypoints required in a strong answer"
    )
    commonCandidateTraps: List[str] = Field(
        description="1 to 2 specific misconceptions or shallow mistakes to penalize (-15 pts)"
    )
    followUpProbes: List[str] = Field(
        description="1 realistic senior-engineer follow-up question"
    )


class BatchGeneratedRubrics(BaseModel):
    items: List[GeneratedRubricEntry]


def is_templated_rubric(rubric: dict) -> bool:
    keypoints = (rubric or {}).get("expectedKeypoints") or []
    if not keypoints:
        return True
    first = keypoints[0].lower()
    return (
        "explains the exact technical mechanism of" in first
        or "explains the core technical mechanism" in first
    )


def build_prompt(batch: list) -> str:
    payload = [
        {
            "docIndex": idx,
            "question": doc.get("question", ""),
            "category": doc.get("category", "AI / GenAI"),
            "difficulty": doc.get("difficulty", "Medium"),
        }
        for idx, doc in enumerate(batch)
    ]
    return f"""
You are a Staff AI / ML Engineer creating ground-truth grading rubrics for technical interview questions.

RULES:
1. Return an entry for EVERY `docIndex` (0 to {len(batch) - 1}).
2. Write 3 to 4 concrete, falsifiable `expectedKeypoints` per question focusing on exact mechanisms, equations/complexity where applicable, and architectural trade-offs. Avoid vague phrases like "Candidate explains well".
3. Write 1 to 2 realistic `commonCandidateTraps` (specific conceptual mistakes candidates commonly make).
4. Write 1 concise `followUpProbes` question.
5. Keep every bullet under 28 words and strictly accurate.

Questions:
{json.dumps(payload, indent=2)}
"""


def backfill_templated_rubrics(batch_size: int = 5) -> int:
    all_docs = list(
        question_bank_col.find(
            {"status": "approved", "embedding.0": {"$exists": True}},
            {"question": 1, "category": 1, "difficulty": 1, "gradingRubric": 1},
        )
    )
    targets = [d for d in all_docs if is_templated_rubric(d.get("gradingRubric"))]

    if not targets:
        print("All approved questions already have custom grading rubrics.")
        return 0

    print(f"Found {len(targets)} templated questions to upgrade (batch size={batch_size})...")
    updated_total = 0

    for start in range(0, len(targets), batch_size):
        batch = targets[start : start + batch_size]
        prompt = build_prompt(batch)

        resp = None
        for attempt in range(6):
            try:
                resp = generate_content_with_fallback(
                    prompt=prompt,
                    schema=BatchGeneratedRubrics,
                    temperature=0.0,
                )
                break
            except Exception as exc:
                err_msg = str(exc)
                if attempt < 5:
                    wait_sec = 35 if ("429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg) else (attempt + 1) * 15
                    print(f"   Retry {attempt + 1} after {wait_sec}s ({type(exc).__name__})...", flush=True)
                    time.sleep(wait_sec)
                else:
                    raise exc

        parsed = json.loads(resp.text)
        by_idx = {
            item["docIndex"]: item
            for item in parsed.get("items", [])
            if isinstance(item.get("docIndex"), int)
        }

        bulk_ops = []
        for idx, doc in enumerate(batch):
            entry = by_idx.get(idx)
            if not entry:
                continue
            kps = [str(k).strip() for k in entry.get("expectedKeypoints", []) if str(k).strip()][:4]
            traps = [str(t).strip() for t in entry.get("commonCandidateTraps", []) if str(t).strip()][:2]
            probes = [str(p).strip() for p in entry.get("followUpProbes", []) if str(p).strip()][:1]
            if len(kps) < 2:
                continue

            bulk_ops.append(
                UpdateOne(
                    {"_id": doc["_id"]},
                    {
                        "$set": {
                            "gradingRubric": {
                                "expectedKeypoints": kps,
                                "commonCandidateTraps": traps,
                                "followUpProbes": probes,
                            }
                        }
                    },
                )
            )

        if bulk_ops:
            res = question_bank_col.bulk_write(bulk_ops)
            updated_total += res.modified_count
            batch_num = start // batch_size + 1
            print(f"   Batch {batch_num}: updated {res.modified_count}/{len(batch)} rubrics (total={updated_total}).", flush=True)

        if start + batch_size < len(targets):
            time.sleep(3)

    remaining = sum(
        1
        for d in question_bank_col.find({"status": "approved", "embedding.0": {"$exists": True}}, {"gradingRubric": 1})
        if is_templated_rubric(d.get("gradingRubric"))
    )
    print(f"Done! Updated {updated_total} documents. Remaining templated: {remaining}.")
    return updated_total


if __name__ == "__main__":
    backfill_templated_rubrics()
