import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { ALL_STUDY_CATEGORIES } from "../constants/categories";
import Navbar from "../components/Navbar";
import InlineCodeText from "../components/InlineCodeText";
import {
  IconAlert,
  IconBookOpen,
  IconBookmark,
  IconRefresh,
  IconSearch,
  IconShuffle,
  IconSword,
} from "../components/Icons";

function RubricAnswerBlock({ card }) {
  const keypoints = card.gradingRubric?.expectedKeypoints || [];
  const traps = card.gradingRubric?.commonCandidateTraps || [];
  const probes = card.gradingRubric?.followUpProbes || [];
  const missedSet = new Set(
    (card.mistakeInfo?.missedKeypoints || []).map((k) => k.trim())
  );

  return (
    <div className="study-answer-panel">
      <div>
        <div className="study-section-label" style={{ color: "var(--success)" }}>
          Must-Hit Answer Keypoints ({keypoints.length})
        </div>
        <div className="study-kp-list">
          {keypoints.map((kp, i) => {
            const wasMissed = missedSet.has(kp.trim());
            return (
              <div
                key={i}
                className={`study-kp-item ${wasMissed ? "missed" : ""}`}
              >
                <span className="study-kp-num">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div style={{ flex: 1 }}>
                  <InlineCodeText text={kp} />
                  {wasMissed && (
                    <span className="study-missed-pill">
                      Missed in last battle
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {traps.length > 0 && (
        <div className="study-trap-box">
          <div className="study-section-label icon-inline" style={{ color: "var(--danger)" }}>
            <IconAlert size={13} />
            <span>Traps to Avoid (-15 pts penalty)</span>
          </div>
          <ul className="study-plain-list">
            {traps.map((trap, i) => (
              <li key={i}>
                <InlineCodeText text={trap} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {probes.length > 0 && (
        <div className="study-probe-box">
          <div className="study-section-label" style={{ color: "var(--gold-bright)" }}>
            Expected Follow-Up Probe
          </div>
          <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.55 }}>
            <InlineCodeText text={probes[0]} />
          </p>
        </div>
      )}

      {card.techTokens?.length > 0 && (
        <div className="study-token-row">
          {card.techTokens.map((tok) => (
            <span key={tok} className="study-token-chip">
              {tok}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function StudyCodex() {
  const [questions, setQuestions] = useState([]);
  const [summary, setSummary] = useState({
    totalApproved: 0,
    categoryCounts: {},
    mistakesCount: 0,
    savedCount: 0,
  });
  const [credits, setCredits] = useState(null);
  const [userRole, setUserRole] = useState("user");
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState("all"); // all | mistakes | saved
  const [category, setCategory] = useState("All");
  const [difficulty, setDifficulty] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("flashcard"); // flashcard | list

  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [bookmarkingId, setBookmarkingId] = useState(null);

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    api
      .getStudyQuestions()
      .then((data) => {
        if (!active) return;
        setQuestions(data.questions || []);
        setSummary(
          data.summary || {
            totalApproved: 0,
            categoryCounts: {},
            mistakesCount: 0,
            savedCount: 0,
          }
        );
        setCredits(data.credits ?? null);
        setUserRole(data.userRole || "user");
      })
      .catch((err) => {
        if (active) showToast(err.message || "Failed to load Study Codex.", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (mode === "mistakes" && !item.mistakeInfo) return false;
      if (mode === "saved" && !item.bookmarked) return false;
      if (category !== "All" && item.category !== category) return false;
      if (difficulty !== "All" && item.difficulty !== difficulty) return false;
      if (q) {
        const hay = [
          item.question,
          item.category,
          item.company,
          ...(item.techTokens || []),
          ...(item.gradingRubric?.expectedKeypoints || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [questions, mode, category, difficulty, searchQuery]);

  const safeIndex =
    filteredCards.length > 0 ? Math.min(cardIndex, filteredCards.length - 1) : 0;
  const activeCard = filteredCards[safeIndex] || null;

  const goPrev = useCallback(() => {
    if (filteredCards.length === 0) return;
    setCardIndex((prev) =>
      prev <= 0 ? filteredCards.length - 1 : prev - 1
    );
    setRevealed(false);
  }, [filteredCards.length]);

  const goNext = useCallback(() => {
    if (filteredCards.length === 0) return;
    setCardIndex((prev) =>
      prev + 1 >= filteredCards.length ? 0 : prev + 1
    );
    setRevealed(false);
  }, [filteredCards.length]);

  const handleShuffle = () => {
    if (filteredCards.length <= 1) return;
    let next = Math.floor(Math.random() * filteredCards.length);
    if (next === safeIndex) next = (safeIndex + 1) % filteredCards.length;
    setCardIndex(next);
    setRevealed(false);
  };

  useEffect(() => {
    if (viewMode !== "flashcard" || !activeCard) return;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        setRevealed((r) => !r);
      } else if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, activeCard, goNext, goPrev]);

  const handleToggleBookmark = async (questionId) => {
    if (bookmarkingId === questionId) return;
    setBookmarkingId(questionId);
    try {
      const res = await api.toggleStudyBookmark(questionId);
      setQuestions((prev) =>
        prev.map((item) =>
          item._id === questionId ? { ...item, bookmarked: res.saved } : item
        )
      );
      setSummary((prev) => ({
        ...prev,
        savedCount: (res.savedIds || []).length,
      }));
      showToast(
        res.saved ? "Saved to your Study Bookmarks." : "Removed from bookmarks.",
        "info"
      );
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBookmarkingId(null);
    }
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setCardIndex(0);
    setRevealed(false);
  };

  const changeCategory = (nextCat) => {
    setCategory(nextCat);
    setCardIndex(0);
    setRevealed(false);
  };

  const changeDifficulty = (nextDiff) => {
    setDifficulty(nextDiff);
    setCardIndex(0);
    setRevealed(false);
  };

  return (
    <div className="app-shell">
      <Navbar tag="Study Codex" credits={credits} userRole={userRole} />

      <div className="panel" style={{ marginBottom: "20px" }}>
        <div className="panel-header">
          <div>
            <h1 className="panel-title icon-inline">
              <IconBookOpen size={15} />
              <span>Study Codex • Zero-Cost Active Recall</span>
            </h1>
            <p className="study-subtitle">
              Revise directly from curated interview questions, ground-truth keypoints, and past battle mistakes — no credits spent.
            </p>
          </div>
          {userRole === "admin" && (
            <button
              type="button"
              className="btn-secondary"
              style={{ fontSize: "12px", padding: "8px 14px", whiteSpace: "nowrap" }}
              onClick={() => navigate("/admin")}
            >
              + Add Study Notes
            </button>
          )}
        </div>

        {/* Mode Tabs + Search + View Switch */}
        <div className="study-toolbar">
          <div className="study-mode-tabs">
            <button
              type="button"
              className={`pill-btn ${mode === "all" ? "active" : ""}`}
              style={{ width: "auto" }}
              onClick={() => changeMode("all")}
            >
              All Blueprints ({summary.totalApproved})
            </button>
            <button
              type="button"
              className={`pill-btn ${mode === "mistakes" ? "active" : ""}`}
              style={{ width: "auto" }}
              onClick={() => changeMode("mistakes")}
            >
              Mistake Vault ({summary.mistakesCount})
            </button>
            <button
              type="button"
              className={`pill-btn ${mode === "saved" ? "active" : ""}`}
              style={{ width: "auto" }}
              onClick={() => changeMode("saved")}
            >
              Bookmarked ({summary.savedCount})
            </button>
          </div>

          <div className="study-search-row">
            <div className="study-search-box">
              <IconSearch size={14} />
              <input
                type="text"
                placeholder="Search question, skill, keyword..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCardIndex(0);
                  setRevealed(false);
                }}
              />
            </div>
            <div className="pill-group" style={{ width: "auto" }}>
              <button
                type="button"
                className={`pill-btn ${viewMode === "flashcard" ? "active" : ""}`}
                style={{ width: "auto", padding: "8px 12px" }}
                onClick={() => setViewMode("flashcard")}
              >
                Flashcard
              </button>
              <button
                type="button"
                className={`pill-btn ${viewMode === "list" ? "active" : ""}`}
                style={{ width: "auto", padding: "8px 12px" }}
                onClick={() => setViewMode("list")}
              >
                List ({filteredCards.length})
              </button>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="study-filter-group">
          <div className="study-cat-row">
            <button
              type="button"
              className={`pill-btn ${category === "All" ? "active" : ""}`}
              style={{ width: "auto", padding: "6px 11px", fontSize: "12px" }}
              onClick={() => changeCategory("All")}
            >
              All Topics
            </button>
            {ALL_STUDY_CATEGORIES.map((cat) => {
              const cnt = summary.categoryCounts?.[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`pill-btn ${category === cat ? "active" : ""}`}
                  style={{
                    width: "auto",
                    padding: "6px 11px",
                    fontSize: "12px",
                    opacity: cnt === 0 ? 0.55 : 1,
                  }}
                  onClick={() => changeCategory(cat)}
                >
                  {cat} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="study-diff-row">
            {["All", "Easy", "Medium", "Hard"].map((diff) => (
              <button
                key={diff}
                type="button"
                className={`pill-btn ${difficulty === diff ? "active" : ""}`}
                style={{ width: "auto", padding: "5px 11px", fontSize: "12px" }}
                onClick={() => changeDifficulty(diff)}
              >
                {diff === "All" ? "Any Difficulty" : diff}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Study Viewport */}
      {loading ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 20px" }}>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            Loading your Study Codex...
          </p>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
          <h3 style={{ marginTop: 0 }}>No Study Cards Match This Filter</h3>
          <p style={{ color: "var(--text-muted)", maxWidth: "460px", margin: "8px auto 18px" }}>
            {mode === "mistakes"
              ? "Complete an Arena battle to populate unresolved questions here, or switch back to All Blueprints."
              : mode === "saved"
              ? "Bookmark questions while studying to build your personal pre-interview revision deck."
              : "No questions match this search/topic yet. Admin can ingest notes into this category anytime."}
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setMode("all");
                setCategory("All");
                setDifficulty("All");
                setSearchQuery("");
                setCardIndex(0);
              }}
            >
              Reset Filters
            </button>
            {userRole === "admin" && (
              <button
                type="button"
                className="btn-primary"
                style={{ width: "auto", padding: "10px 18px" }}
                onClick={() => navigate("/admin")}
              >
                Add Notes in Command Center
              </button>
            )}
          </div>
        </div>
      ) : viewMode === "flashcard" && activeCard ? (
        <div className="panel study-card-panel">
          <div className="study-card-top">
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span className="arena-badge">
                Card {String(safeIndex + 1).padStart(2, "0")} /{" "}
                {String(filteredCards.length).padStart(2, "0")}
              </span>
              <span className="arena-badge arena-badge-accent">
                {activeCard.category} • {activeCard.difficulty}
              </span>
              {activeCard.mistakeInfo && (
                <span className="study-mistake-badge">
                  Last Battle: {activeCard.mistakeInfo.latestScore}/100
                </span>
              )}
            </div>

            <button
              type="button"
              className={`pill-btn icon-inline ${activeCard.bookmarked ? "active" : ""}`}
              style={{ width: "auto", padding: "7px 12px", fontSize: "12px" }}
              disabled={bookmarkingId === activeCard._id}
              onClick={() => handleToggleBookmark(activeCard._id)}
            >
              <IconBookmark size={13} filled={activeCard.bookmarked} />
              <span>{activeCard.bookmarked ? "Bookmarked" : "Bookmark"}</span>
            </button>
          </div>

          <div className="question-box" style={{ marginBottom: "20px" }}>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "11.5px",
                color: "var(--gold-bright)",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: "10px",
              }}
            >
              Recall Question First — Speak or Outline Before Revealing
            </div>
            <h2
              style={{
                margin: 0,
                fontSize: "19px",
                lineHeight: 1.55,
                color: "var(--text-main)",
              }}
            >
              <InlineCodeText text={activeCard.question} />
            </h2>
          </div>

          {!revealed ? (
            <div style={{ textAlign: "center", padding: "12px 0 8px" }}>
              <button
                type="button"
                className="btn-primary icon-inline"
                style={{ width: "auto", padding: "13px 28px" }}
                onClick={() => setRevealed(true)}
              >
                <IconSword size={14} />
                <span>Reveal Answer Key &amp; Traps</span>
              </button>
              <div className="study-shortcut-hint">
                Shortcut: Space to flip • ← / → to switch cards
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "10px" }}>
                <button
                  type="button"
                  className="nav-btn"
                  style={{ fontSize: "12px", padding: "4px 10px" }}
                  onClick={() => setRevealed(false)}
                >
                  Hide Answer Key
                </button>
              </div>
              <RubricAnswerBlock card={activeCard} />
            </>
          )}

          <div className="action-bar">
            <button type="button" className="btn-secondary" onClick={goPrev}>
              ← Previous
            </button>
            <button
              type="button"
              className="btn-secondary icon-inline"
              onClick={handleShuffle}
            >
              <IconShuffle size={13} />
              <span>Shuffle</span>
            </button>
            <button type="button" className="btn-secondary" onClick={goNext}>
              Next →
            </button>
          </div>
        </div>
      ) : (
        <div className="history-grid">
          {filteredCards.map((card, idx) => (
            <div key={card._id} className="history-card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "12px",
                  marginBottom: "10px",
                  flexWrap: "wrap",
                }}
              >
                <div className="history-meta">
                  <span>#{String(idx + 1).padStart(2, "0")}</span>
                  <span>•</span>
                  <span style={{ color: "var(--cyan)" }}>{card.category}</span>
                  <span>•</span>
                  <span>{card.difficulty}</span>
                  {card.mistakeInfo && (
                    <span className="study-mistake-badge">
                      Last Battle: {card.mistakeInfo.latestScore}/100
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    className={`pill-btn icon-inline ${card.bookmarked ? "active" : ""}`}
                    style={{ width: "auto", padding: "5px 10px", fontSize: "11.5px" }}
                    disabled={bookmarkingId === card._id}
                    onClick={() => handleToggleBookmark(card._id)}
                  >
                    <IconBookmark size={12} filled={card.bookmarked} />
                    <span>{card.bookmarked ? "Saved" : "Save"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary icon-inline"
                    style={{ padding: "5px 10px", fontSize: "11.5px" }}
                    onClick={() => {
                      setCardIndex(idx);
                      setRevealed(true);
                      setViewMode("flashcard");
                    }}
                  >
                    <IconRefresh size={11} />
                    <span>Focus</span>
                  </button>
                </div>
              </div>

              <h3 style={{ margin: "0 0 12px 0", fontSize: "16px", lineHeight: 1.5 }}>
                <InlineCodeText text={card.question} />
              </h3>

              <details className="study-list-details">
                <summary>View Keypoints &amp; Traps</summary>
                <div style={{ marginTop: "14px" }}>
                  <RubricAnswerBlock card={card} />
                </div>
              </details>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default StudyCodex;
