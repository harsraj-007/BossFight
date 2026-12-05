import os
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient, ASCENDING
from pydantic import BaseModel, Field
from typing import List, Literal
from datetime import datetime, timezone
from google import genai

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


class GradingRubric(BaseModel):
    expectedKeypoints: List[str] = Field(default_factory=list)
    keypointQuotes: List[str] = Field(default_factory=list)
    commonCandidateTraps: List[str] = Field(default_factory=list)
    followUpProbes: List[str] = Field(default_factory=list)


class QuestionBlueprint(BaseModel):
    question: str
    company: str = "General"
    role: str = "SDE"
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    category: Literal["DSA", "CS Fundamentals", "System Design", "Backend/Frontend", "AI / GenAI", "Behavioral"] = "CS Fundamentals"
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