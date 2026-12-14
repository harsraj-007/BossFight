# ⚔️ BossFight — AI Technical Interview Arena

**BossFight** is a full-stack AI technical interview platform designed with a modern obsidian + retro-arcade UI. Instead of open-ended chat prompts, interviews are structured as **5-stage boss encounters** powered by **Hybrid RAG retrieval**, **deterministic checklist rubric grading**, **atomic credit metering**, **idempotent Razorpay payments**, and **Brevo email verification**.

- **Live Frontend:** https://boss-fight-self.vercel.app
- **Repository:** https://github.com/harsraj-007/BossFight

---

## Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite Client (Vercel)"]
    API["Express 5 API Server (Render)"]
    AI["FastAPI Hybrid RAG & Grader (Render)"]
    DB[("MongoDB Atlas")]
    Gemini["Google Gemini API"]
    Razorpay["Razorpay Test/Live"]
    Brevo["Brevo Transactional API"]

    Client -- "HTTPS + JWT + Idempotency-Key" --> API
    API -- "Mongoose + ACID Transactions" --> DB
    API -- "X-Engine-Secret" --> AI
    AI -- "PyMongo Vector/Question Bank" --> DB
    AI -- "Embeddings + Structured JSON" --> Gemini
    Client -- "Checkout Modal" --> Razorpay
    Razorpay -- "Signed Webhook (express.raw)" --> API
    API -- "HTTPS Verification & Receipts" --> Brevo
```

### Three-Tier Responsibilities
| Service | Directory | Stack | Core Role |
| :--- | :--- | :--- | :--- |
| **Frontend** | `client/` | React 19, Vite 8, React Router 7, `react-markdown` | Arcade UI, Boss HP & timed arena, Web Speech TTS/STT, webcam self-view, Character Sheet, Field Manual |
| **Backend API** | `server/` | Node.js, Express 5, Mongoose 9, JWT, `bcryptjs`, `helmet`, `razorpay` | Auth + RBAC, rate limiting, atomic credit ledger, Razorpay orders/webhooks, Brevo emails, FastAPI proxy |
| **AI Engine** | `ai-engine/` | Python, FastAPI, `google-genai`, `rank-bm25`, `numpy`, `pypdf`, `httpx` | Resume PDF parsing, Hybrid BM25 + Vector RRF retrieval, deterministic rubric grading, SSRF-safe ingestion |

---

## Key Engineering Highlights

### 1. Hybrid RAG Retrieval (`ai-engine/rag.py`)
- **Deterministic Profile Signal Extraction:** Extracts resume PDF text (`pypdf`) and normalizes tech terms against `KNOWN_TECH_GAZETTEER` and synonym maps.
- **3-Channel Retrieval:** Combines **Okapi BM25** (2x weighting on `techTokens`) + **768-d L2-normalized `gemini-embedding-001`** cosine similarity, fused via **Reciprocal Rank Fusion (`k=60`)**.
- **Anti-Repeat & Gap Logging:** Excludes questions seen in the user's last 3 interviews and logs uncovered query tokens into `knowledgegaps` for admin curation.
- **Offline Ablation Benchmark:** `ai-engine/evaluate_rag.py` compares Recall@5 and MRR@5 across BM25-only, Cosine-only, and Hybrid RRF.

### 2. Deterministic Checklist Rubric Grading (`ai-engine/main.py`)
- Hidden ground-truth rubrics (`expectedKeypoints`, `commonCandidateTraps`, `followUpProbes`) are stored in MongoDB and stripped from browser payloads prior to submission.
- Gemini (`gemini-2.5-flash` with fallback to `gemini-2.0-flash` at `temperature=0.0`) only classifies each keypoint as `hit`, `partial`, or `missed` with quoted evidence.
- Python deterministically computes scores (`hit = 1.0`, `partial = 0.5`, `missed = 0.0`, `-15` per triggered trap capped at `-30`, `0` for unanswered sentinels), protected by an atomic `gradingInProgress` lock against duplicate submissions.

### 3. Atomic Credit Economy & Saga Refunds (`server/services/creditService.js`)
- New accounts start with `30` credits; each 5-stage encounter costs `10` credits.
- Deductions use an atomic `User.findOneAndUpdate({ _id, credits: { $gte: 10 } }, { $inc: { credits: -10 } })` to prevent TOCTOU race conditions, with automatic compensating refunds if AI generation fails and full ledger logging in `CreditTransaction`.

### 4. Two-Layer Payment Idempotency (`server/controllers/paymentController.js`)
- **Order Creation:** Requires an `Idempotency-Key` header backed by a unique MongoDB index on `PaymentOrder` so double-clicks and network retries return the existing Razorpay order.
- **Webhook Fulfillment:** `POST /payments/webhook` mounts **before** `express.json()` using `express.raw()`, verifies `x-razorpay-signature` via `crypto.timingSafeEqual`, and fulfills credits inside a MongoDB transaction guarded by `status: { $ne: "paid" }`.

### 5. Security & Verification (`server/`)
- `helmet()` security headers, `CLIENT_URL`-restricted CORS, `256kb` JSON payload cap, PDF MIME + `%PDF-` magic-byte validation, and tiered rate limiting (`15` req/15m auth, `20` req/15m AI, `25` req/15m payments).
- `SHA-256`-hashed 15-minute email verification & password-reset tokens delivered over HTTPS via Brevo (`BREVO_API_KEY`).
- Service-to-service protection between Express and FastAPI via constant-time `X-Engine-Secret` verification (`hmac.compare_digest`), plus SSRF IP/redirect checks and a 512 KB download cap in `ai-engine/scraper.py`.

---

## Local Setup

### Prerequisites
- Node.js `v20+`
- Python `3.11+`
- MongoDB Atlas URI & Google Gemini API Key

### 1. AI Engine (`ai-engine/`)
```bash
cd ai-engine
python -m venv venv
# Windows: venv\Scripts\activate  |  macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Seed baseline curated questions if starting with an empty DB:
python scraper.py
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Backend API (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm start
```

### 3. Frontend Client (`client/`)
```bash
cd client
npm install
cp .env.example .env
npm run dev
```

---

## Environment Variables

Copy the `.env.example` template in each folder (`server/.env.example`, `ai-engine/.env.example`, `client/.env.example`):

- **Required (`server/.env` & `ai-engine/.env`):** `MONGO_URI`, `JWT_SECRET`, `ENGINE_SECRET` (must match across `server` and `ai-engine`), `GEMINI_API_KEY`
- **Routing (`server/.env` & `client/.env`):** `FASTAPI_URL` (or `AI_ENGINE_URL`), `CLIENT_URL`, `VITE_API_URL`
- **Optional Integrations (`server/.env`):** `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`

---

## Key Routes

| Area | Endpoints |
| :--- | :--- |
| **Auth** | `POST /signup`, `POST /login`, `POST /verify-email`, `POST /resend-verification`, `POST /forgot-password`, `POST /reset-password` |
| **Profile & Credits** | `GET /profile`, `PATCH /profile`, `POST /profile/change-password`, `GET /credits`, `POST /request-credits` |
| **Payments** | `GET /payments/packs`, `POST /payments/create-order`, `POST /payments/verify`, `POST /payments/webhook` |
| **Arena** | `GET /bank-stats`, `POST /generate-questions`, `POST /evaluate-interview`, `POST /retake-interview`, `GET /history`, `GET /interview/:id` |
| **Admin** | `GET /admin/users`, `POST /admin/grant-credits`, `GET /admin/rag-queue`, `POST /admin/approve-question/:id`, `POST /admin/approve-all-pending`, `DELETE /admin/reject-question/:id`, `POST /admin/resolve-gaps` |
