import os
import asyncio
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient, ASCENDING
from pydantic import BaseModel, Field
from typing import List, Literal, Any
from datetime import datetime, timezone
from google import genai
from google.genai import types

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / "server" / ".env")


class EngineSingleton:
    """Process-wide Singleton managing the MongoDB pool and Gemini client."""
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(EngineSingleton, cls).__new__(cls)
            cls._instance._init_resources()
        return cls._instance

    def _init_resources(self):
        self.mongo_uri = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI")
        self.gemini_api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")

        if not self.mongo_uri:
            raise ValueError("MONGO_URI not found in .env")
        if not self.gemini_api_key:
            raise ValueError("GEMINI_API_KEY not found in .env")

        self.mongo_client = MongoClient(self.mongo_uri, maxPoolSize=50)
        try:
            self.db = self.mongo_client.get_default_database()
        except Exception:
            self.db = self.mongo_client["test"]

        self.question_bank_col = self.db["questionbanks"]
        self.knowledge_gaps_col = self.db["knowledgegaps"]
        self.genai_client = genai.Client(api_key=self.gemini_api_key)


_engine = EngineSingleton()
MONGO_URI = _engine.mongo_uri
GEMINI_API_KEY = _engine.gemini_api_key
client = _engine.mongo_client
db = _engine.db
question_bank_col = _engine.question_bank_col
knowledge_gaps_col = _engine.knowledge_gaps_col
genai_client = _engine.genai_client

# Indexes for duplicate prevention and fast RAG filtering
question_bank_col.create_index([("sourceUrl", ASCENDING), ("question", ASCENDING)], unique=True)
question_bank_col.create_index([("status", ASCENDING), ("difficulty", ASCENDING), ("category", ASCENDING)])

GEMINI_FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-3.5-flash-lite"]


async def call_gemini_with_fallback(prompt: str, schema: Any, temperature: float = 0.0) -> tuple[Any, str]:
    """Calls Gemini Flash with a 25s per-model timeout and automatic model fallback."""
    for model_name in GEMINI_FALLBACK_MODELS:
        try:
            resp = await asyncio.wait_for(
                genai_client.aio.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        temperature=temperature,
                        response_mime_type="application/json",
                        response_schema=schema,
                        http_options=types.HttpOptions(
                            timeout=25000,
                            retry_options=types.HttpRetryOptions(attempts=1),
                        ),
                    ),
                ),
                timeout=28.0,
            )
            return resp, model_name
        except Exception as exc:
            print(f"   Model {model_name} unavailable ({type(exc).__name__}), trying backup...")
            continue

    raise RuntimeError("Gemini API quota exhausted or timed out across fallback models.")


def generate_content_with_fallback(prompt: str, schema: Any, temperature: float = 0.1) -> Any:
    """Synchronous Gemini Flash call with per-model timeout and fallback for worker threads."""
    for model_name in GEMINI_FALLBACK_MODELS:
        try:
            return genai_client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=temperature,
                    response_mime_type="application/json",
                    response_schema=schema,
                    http_options=types.HttpOptions(
                        timeout=30000,
                        retry_options=types.HttpRetryOptions(attempts=1),
                    ),
                ),
            )
        except Exception as exc:
            print(f"   Model {model_name} unavailable ({type(exc).__name__}), trying backup...")
            continue

    raise RuntimeError("Gemini API quota exhausted or timed out across fallback models.")


class GradingRubric(BaseModel):
    expectedKeypoints: List[str] = Field(default_factory=list)
    keypointQuotes: List[str] = Field(default_factory=list)
    commonCandidateTraps: List[str] = Field(default_factory=list)
    followUpProbes: List[str] = Field(default_factory=list)


ALLOWED_CATEGORIES = (
    "DSA",
    "CS Fundamentals",
    "System Design",
    "Backend/Frontend",
    "Data Science & ML",
    "Data Analytics & SQL",
    "AI / GenAI",
    "Behavioral",
)


class QuestionBlueprint(BaseModel):
    question: str
    company: str = "General"
    role: str = "SDE"
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    category: Literal[
        "DSA",
        "CS Fundamentals",
        "System Design",
        "Backend/Frontend",
        "Data Science & ML",
        "Data Analytics & SQL",
        "AI / GenAI",
        "Behavioral",
    ] = "CS Fundamentals"
    techTokens: List[str] = Field(default_factory=list)
    gradingRubric: GradingRubric
    sourceUrl: str
    sourcePlatform: Literal[
        "striver_neetcode",
        "core_cs_curated",
        "interviewbit",
        "reddit",
        "leetcode",
        "url_ingester",
        "genai_curated",
    ] = "genai_curated"
    status: Literal["pending_review", "approved", "rejected"] = "pending_review"
    embedding: List[float] = Field(default_factory=list)
    createdAt: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))