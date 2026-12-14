import { useNavigate } from "react-router-dom";
import { getToken } from "../services/api";

function Guide() {
  const navigate = useNavigate();
  const isAuthenticated = Boolean(getToken());

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div
          className="brand"
          onClick={() => navigate(isAuthenticated ? "/dashboard" : "/login")}
        >
          <span className="brand-emblem">⚔️</span>
          <div className="brand-text">
            <span className="brand-name">BOSSFIGHT</span>
            <span className="brand-tag">Field Manual</span>
          </div>
        </div>

        <nav className="nav-actions">
          {isAuthenticated ? (
            <>
              <button className="nav-btn" onClick={() => navigate("/profile")}>
                Profile
              </button>
              <button className="nav-btn" onClick={() => navigate("/dashboard")}>
                ← Return to Arena
              </button>
            </>
          ) : (
            <>
              <button className="nav-btn" onClick={() => navigate("/signup")}>
                Sign Up
              </button>
              <button className="nav-btn" onClick={() => navigate("/login")}>
                ▶ Press Start
              </button>
            </>
          )}
        </nav>
      </header>

      {/* HERO */}
      <div className="panel" style={{ marginBottom: "24px" }}>
        <div className="panel-header">
          <h1 className="panel-title">00 / Challenger Field Manual</h1>
          <span className="panel-subtitle">SYSTEM BRIEFING</span>
        </div>
        <p style={{ margin: "0 0 14px", fontSize: "15px", lineHeight: "1.65" }}>
          <strong>BossFight</strong> turns technical interview prep into a structured 5-stage boss
          encounter. Instead of generic chatbots asking random trivia, every question is retrieved
          from a curated, vectorized blueprint bank and graded deterministically against ground-truth
          engineering rubrics.
        </p>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <span className="arena-badge">Hybrid BM25 + Vector RRF</span>
          <span className="arena-badge arena-badge-accent">Checklist Rubric Grader</span>
          <span className="arena-badge">Atomic Credits &amp; Idempotent Billing</span>
        </div>
      </div>

      <div className="split-grid" style={{ marginBottom: "24px" }}>
        {/* COMBAT RULES */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">01 / Boss Fight Rules</h2>
            <span className="panel-subtitle">ARENA MECHANICS</span>
          </div>
          <div style={{ display: "grid", gap: "12px", fontSize: "13px", lineHeight: "1.6" }}>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--gold-bright)" }}>Difficulty Tiers &amp; Clocks</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                <strong>Easy (15m):</strong> Core conceptual mastery •{" "}
                <strong>Medium (20m):</strong> Internal mechanisms &amp; trade-offs •{" "}
                <strong>Hard (25m):</strong> Production scale, complexity &amp; failure modes.
              </p>
            </div>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--gold-bright)" }}>Boss Shield HP</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                Each stage you answer deals 20% shield damage across the 5-stage encounter. Use voice
                dictation, text-to-speech playback, and automatic local draft saving while you fight.
              </p>
            </div>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--gold-bright)" }}>Victory Ranks</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                <span style={{ color: "var(--success)" }}>S-Rank (80+)</span> •{" "}
                <span style={{ color: "var(--gold-bright)" }}>A-Rank (60–79)</span> •{" "}
                <span style={{ color: "var(--warning)" }}>B-Rank (40–59)</span> •{" "}
                <span style={{ color: "var(--danger)" }}>Defeated (&lt;40)</span>
              </p>
            </div>
          </div>
        </div>

        {/* DETERMINISTIC GRADING */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">02 / Rubric Scoring Formula</h2>
            <span className="panel-subtitle">ZERO VIBES GRADING</span>
          </div>
          <div style={{ display: "grid", gap: "12px", fontSize: "13px", lineHeight: "1.6" }}>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--success)" }}>Weighted Keypoint Checklist</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                The LLM only labels each hidden rubric checkpoint as{" "}
                <strong>HIT (1.0)</strong>, <strong>PARTIAL (0.5)</strong>, or{" "}
                <strong>MISS (0.0)</strong> with quoted evidence. Python computes the final score
                deterministically at <code>temperature = 0.0</code>.
              </p>
            </div>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--danger)" }}>Candidate Trap Penalties</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                Common misconceptions flagged in the rubric deduct <strong>-15 points</strong> each
                (capped at -30). Unanswered or placeholder responses score <code>0/100</code>.
              </p>
            </div>
            <div className="admin-card" style={{ marginBottom: 0 }}>
              <strong style={{ color: "var(--cyan)" }}>Targeted Training</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
                Any category averaging below 60% triggers a one-click{" "}
                <strong>Train Weak Areas</strong> loadout preset after combat.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ENGINEERING ARCHITECTURE */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">03 / Architecture &amp; Reliability Highlights</h2>
          <span className="panel-subtitle">UNDER THE HOOD</span>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "14px",
            fontSize: "13px",
            lineHeight: "1.6",
          }}
        >
          <div className="admin-card" style={{ marginBottom: 0 }}>
            <strong style={{ color: "var(--cyan)" }}>Hybrid RRF Retrieval</strong>
            <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
              Fuses sparse lexical <strong>Okapi BM25</strong> (2x weight on tech tokens) with dense{" "}
              <strong>768-d Gemini embeddings</strong> via Reciprocal Rank Fusion (<code>k=60</code>),
              while excluding questions seen in your last 3 matches.
            </p>
          </div>
          <div className="admin-card" style={{ marginBottom: 0 }}>
            <strong style={{ color: "var(--gold-bright)" }}>Atomic Credits &amp; Saga</strong>
            <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
              Every fight costs <strong>10 ⚡ Credits</strong> deducted via an atomic{" "}
              <code>$gte + $inc</code> MongoDB update to prevent race conditions, with automatic
              compensating refunds if AI generation fails.
            </p>
          </div>
          <div className="admin-card" style={{ marginBottom: 0 }}>
            <strong style={{ color: "var(--success)" }}>Idempotent Payments</strong>
            <p style={{ margin: "6px 0 0", color: "var(--text-muted)" }}>
              Checkout sends a per-intent <code>Idempotency-Key</code>, and credit fulfillment runs
              inside a MongoDB transaction guarded by HMAC-SHA256 webhook verification so retries
              never double-credit.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Guide;
