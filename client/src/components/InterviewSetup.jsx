const ALL_CATEGORIES = [
  "DSA",
  "CS Fundamentals",
  "System Design",
  "Backend/Frontend",
  "AI / GenAI",
];

const QUICK_PACKS = [
  {
    label: "🧠 AI / GenAI Architect",
    sub: "AI / GenAI + Backend • Medium",
    role: "AI Engineer",
    difficulty: "Medium",
    categories: ["AI / GenAI", "Backend/Frontend"],
  },
  {
    label: "⚡ SDE / DSA Gauntlet",
    sub: "DSA + Core CS • Medium",
    role: "Software Development Engineer",
    difficulty: "Medium",
    categories: ["DSA", "CS Fundamentals"],
  },
  {
    label: "🏗️ System Design Titan",
    sub: "System Design + Backend • Hard",
    role: "Backend Engineer",
    difficulty: "Hard",
    categories: ["System Design", "Backend/Frontend"],
  },
  {
    label: "💻 Core CS Warm-Up",
    sub: "Core CS + DSA • Easy",
    role: "SDE",
    difficulty: "Easy",
    categories: ["CS Fundamentals", "DSA"],
  },
];

const DIFFICULTY_META = {
  Easy: {
    duration: "15 Mins",
    tier: "Apprentice Tier",
    persona: "SDE-1 Bar • Core Concepts & Foundations",
    icon: "🛡️",
  },
  Medium: {
    duration: "20 Mins",
    tier: "Veteran Tier",
    persona: "Senior Bar • Internal Mechanisms & Trade-offs",
    icon: "⚔️",
  },
  Hard: {
    duration: "25 Mins",
    tier: "Nightmare Tier",
    persona: "Principal Bar • Production Scale & Failure Modes",
    icon: "🐉",
  },
};

function InterviewSetup({
  credits,
  role,
  setRole,
  difficulty,
  setDifficulty,
  experience,
  setExperience,
  company,
  setCompany,
  resumeFile,
  setResumeFile,
  jobDescription,
  setJobDescription,
  generateQuestions,
  loading,
  focusCategories = [],
  setFocusCategories,
  creditRequestPending = false,
  requestCredits,
  bankStats = null,
}) {
  const isOutOfCredits = credits < 10;
  const activeDiffMeta = DIFFICULTY_META[difficulty] || DIFFICULTY_META.Medium;
  const categoryCounts = bankStats?.categoryCounts || null;

  const toggleCategory = (cat) => {
    if (!setFocusCategories) return;
    if (focusCategories.includes(cat)) {
      setFocusCategories(focusCategories.filter((c) => c !== cat));
    } else {
      setFocusCategories([...focusCategories, cat]);
    }
  };

  const applyQuickPack = (pack) => {
    setRole(pack.role);
    setDifficulty(pack.difficulty);
    if (setFocusCategories) {
      setFocusCategories(pack.categories);
    }
  };

  return (
    <div className="split-grid">
      {/* LEFT PANEL: Boss Selection & Arena Parameters */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">01 / Select Encounter</h2>
          <span className="panel-subtitle">5-STAGE GAUNTLET</span>
        </div>

        {/* 1-CLICK QUICK BOSS PRESETS */}
        <div className="field-group">
          <label className="field-label">Quick Boss Presets</label>
          <div className="pack-grid">
            {QUICK_PACKS.map((pack) => {
              const isSelected =
                role === pack.role && difficulty === pack.difficulty;
              return (
                <button
                  key={pack.label}
                  type="button"
                  className={`pill-btn pack-btn ${isSelected ? "active" : ""}`}
                  onClick={() => applyQuickPack(pack)}
                >
                  <span>{pack.label}</span>
                  <span className="pack-sub">{pack.sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label className="field-label">Target Role</label>
            <input
              className="input"
              type="text"
              placeholder="e.g. AI Engineer, SDE"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Boss Arena (Company)</label>
            <select
              className="select"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            >
              <option value="General">General Tech</option>
              <option value="Amazon">Amazon</option>
              <option value="Google">Google</option>
              <option value="Microsoft">Microsoft</option>
              <option value="Flipkart">Flipkart</option>
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label className="field-label">Player Level (Experience)</label>
            <select
              className="select"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
            >
              <option value="Fresher (0 Years)">Fresher (0 Yrs)</option>
              <option value="0-1 Years">0–1 Years</option>
              <option value="1-3 Years">1–3 Years</option>
              <option value="3-5 Years">3–5 Years</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Difficulty Mode</label>
            <div className="pill-group">
              {["Easy", "Medium", "Hard"].map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`pill-btn ${difficulty === level ? "active" : ""}`}
                  onClick={() => setDifficulty(level)}
                >
                  {level}
                </button>
              ))}
            </div>
            <span className="file-hint">
              {activeDiffMeta.tier} • {activeDiffMeta.persona}
            </span>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">
            Skill Domains (Optional — Live Bank)
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {ALL_CATEGORIES.map((cat) => {
              const active = focusCategories.includes(cat);
              const count = categoryCounts ? categoryCounts[cat] || 0 : null;
              const isThin = count !== null && count < 5;
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={isThin}
                  className={`pill-btn ${active ? "active" : ""}`}
                  style={{
                    width: "auto",
                    padding: "8px 12px",
                    opacity: isThin ? 0.4 : 1,
                    cursor: isThin ? "not-allowed" : "pointer",
                  }}
                  title={
                    isThin
                      ? `Only ${count} question(s) in this category right now`
                      : undefined
                  }
                  onClick={() => toggleCategory(cat)}
                >
                  {cat}
                  {count !== null ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label">Quest Brief / Job Description (Optional)</label>
          <textarea
            className="textarea"
            placeholder="Paste key requirements or tech stack from the JD..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
          />
        </div>
      </div>

      {/* RIGHT PANEL: Loadout, Boss Preview & Launch */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">02 / Player Loadout</h2>
          <span className="panel-subtitle">READY CHECK</span>
        </div>

        <div className="boss-preview">
          <div className="boss-avatar">{activeDiffMeta.icon}</div>
          <div>
            <div className="boss-preview-title">
              {company === "General" ? "SYSTEM" : company.toUpperCase()} •{" "}
              {(role || "SDE").toUpperCase()}
            </div>
            <div className="boss-preview-sub">
              {difficulty} Mode • {activeDiffMeta.duration} • 5 Questions
            </div>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label">Character Sheet (Resume PDF)</label>
          <input
            className="file-input"
            type="file"
            accept=".pdf"
            onChange={(e) => setResumeFile(e.target.files[0])}
          />
          <span className="file-hint">
            {resumeFile
              ? `Equipped: ${resumeFile.name}`
              : "Optional — using Role & Quest Brief signals if omitted."}
          </span>
        </div>

        <div className="match-telemetry">
          <div className="telemetry-row">
            <span>Battle Format</span>
            <strong>5 Stages • {activeDiffMeta.duration}</strong>
          </div>
          {bankStats?.approvedCount > 0 && (
            <div className="telemetry-row">
              <span>Arena Bank</span>
              <strong>{bankStats.approvedCount} Vectorized Trials</strong>
            </div>
          )}
          <div className="telemetry-row">
            <span>Matchmaker</span>
            <strong>
              {focusCategories.length > 0
                ? focusCategories.join(" + ")
                : "Hybrid BM25 + Vector RRF"}
            </strong>
          </div>
          <div className="telemetry-row">
            <span>Entry Fee</span>
            <strong style={{ color: "var(--gold-bright)" }}>10 ⚡ Credits</strong>
          </div>
        </div>

        <button
          className="btn-primary"
          onClick={generateQuestions}
          disabled={loading || isOutOfCredits}
        >
          {loading
            ? "Summoning Boss..."
            : isOutOfCredits
            ? "Out of Credits"
            : "⚔️ Enter Boss Fight"}
        </button>

        {isOutOfCredits && (
          <div style={{ marginTop: "14px", textAlign: "center" }}>
            <p className="error-banner" style={{ marginBottom: "10px" }}>
              Minimum 10 credits required to challenge a boss.
            </p>
            <button
              type="button"
              className={`pill-btn ${creditRequestPending ? "" : "active"}`}
              style={{ width: "100%", padding: "10px" }}
              disabled={creditRequestPending}
              onClick={requestCredits}
            >
              {creditRequestPending
                ? "⏳ Recharge Request Pending Admin"
                : "⚡ Request +30 Credits from Admin"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default InterviewSetup;
