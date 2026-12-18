import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { ALL_STUDY_CATEGORIES } from "../constants/categories";
import Navbar from "../components/Navbar";
import { IconAlert, IconBolt, IconDownload } from "../components/Icons";

function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [pendingQuestions, setPendingQuestions] = useState([]);
  const [knowledgeGaps, setKnowledgeGaps] = useState([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [customAmounts, setCustomAmounts] = useState({});
  const [customGapInput, setCustomGapInput] = useState("");
  const [targetCategoryInput, setTargetCategoryInput] = useState("");
  const [sourceUrlInput, setSourceUrlInput] = useState("");
  const [sourceTextInput, setSourceTextInput] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();

  const applySnapshot = useCallback((usersData, queueData) => {
    setUsers(usersData.users || []);
    setPendingQuestions(queueData.pendingQuestions || []);
    setKnowledgeGaps(queueData.knowledgeGaps || []);
    setApprovedCount(queueData.approvedCount || 0);
  }, []);

  const handleAdminError = useCallback(
    (err) => {
      if (err.status === 403 || err.message.includes("Forbidden")) {
        showToast("Admin clearance required.", "error");
        navigate("/dashboard");
      } else {
        showToast("Failed to load Admin data.", "error");
      }
    },
    [navigate, showToast]
  );

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersData, queueData] = await Promise.all([
        api.adminGetUsers(),
        api.adminGetQueue(),
      ]);
      applySnapshot(usersData, queueData);
    } catch (err) {
      handleAdminError(err);
    } finally {
      setLoading(false);
    }
  }, [applySnapshot, handleAdminError]);

  useEffect(() => {
    let active = true;
    Promise.all([api.adminGetUsers(), api.adminGetQueue()])
      .then(([usersData, queueData]) => {
        if (active) applySnapshot(usersData, queueData);
      })
      .catch((err) => {
        if (active) handleAdminError(err);
      });
    return () => {
      active = false;
    };
  }, [applySnapshot, handleAdminError]);

  const handleGrantCredits = async (targetUserId, amount) => {
    try {
      const data = await api.adminGrantCredits({
        targetUserId,
        amount: Number(amount),
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === targetUserId ? data.user : u))
      );
      showToast(
        `Granted ${amount} credits to ${data.user.name || data.user.email}.`,
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleApproveSingle = async (questionId) => {
    try {
      await api.adminApproveQuestion(questionId);
      setPendingQuestions((prev) => prev.filter((q) => q._id !== questionId));
      setApprovedCount((c) => c + 1);
      showToast(
        "Question vectorized (768-d) and added to live RAG index.",
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRejectSingle = async (questionId) => {
    try {
      await api.adminRejectQuestion(questionId);
      setPendingQuestions((prev) => prev.filter((q) => q._id !== questionId));
      showToast("Blueprint rejected and removed from staging.", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleApproveAll = async () => {
    setLoading(true);
    showToast(
      "Batch vectorizing pending questions (respecting RPM limits)...",
      "info"
    );
    try {
      await api.adminApproveAll();
      await fetchAdminData();
      showToast(
        "All pending questions vectorized and promoted to live RAG index!",
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleIngestSource = async () => {
    if (!sourceUrlInput.trim() && !sourceTextInput.trim()) {
      return showToast(
        "Provide a public URL or paste source text first.",
        "error"
      );
    }

    setLoading(true);
    showToast(
      "Extracting interview blueprints & verifying source quotes...",
      "info"
    );
    try {
      const skillsToUse = customGapInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        customSkills: skillsToUse.length > 0 ? skillsToUse : null,
        sourceUrl: sourceUrlInput.trim() || null,
        sourceText: sourceTextInput.trim() || null,
        targetCategory: targetCategoryInput || null,
      };

      const data = await api.adminResolveGaps(payload);

      setCustomGapInput("");
      setTargetCategoryInput("");
      setSourceUrlInput("");
      setSourceTextInput("");
      await fetchAdminData();

      showToast(
        `Staged ${data.staged || 0} new blueprint(s) (${
          data.groundedQuotesVerified || 0
        } source quotes verified).`,
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const pendingCreditRequests = users.filter(
    (u) => u.creditRequestPending
  ).length;

  return (
    <div className="app-shell">
      <Navbar tag="Command Center" userRole="admin" />

      <div className="panel" style={{ marginBottom: "24px" }}>
        <div className="panel-header">
          <h2 className="panel-title">
            Player Roster &amp; Credits{" "}
            {pendingCreditRequests > 0 && (
              <span className="icon-inline" style={{ color: "var(--warning)", marginLeft: "8px" }}>
                <IconBolt size={12} />
                <span>{pendingCreditRequests} Request(s)</span>
              </span>
            )}
          </h2>
          <span className="panel-subtitle">{users.length} PLAYERS</span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Role</th>
                <th>Credits</th>
                <th>Status</th>
                <th>Grant Credits</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name ? `${u.name} (${u.email})` : u.email || u._id}</td>
                  <td
                    style={{
                      fontFamily: "var(--font-mono)",
                      color:
                        u.role === "admin"
                          ? "var(--gold-bright)"
                          : "var(--text-muted)",
                    }}
                  >
                    {u.role.toUpperCase()}
                  </td>
                  <td
                    style={{
                      fontFamily: "var(--font-mono)",
                      color: "var(--success)",
                      fontWeight: "700",
                    }}
                  >
                    {u.credits}
                  </td>
                  <td>
                    {u.creditRequestPending ? (
                      <span
                        className="icon-inline"
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--gold-bright)",
                          fontSize: "11px",
                          fontWeight: "600",
                        }}
                      >
                        <IconBolt size={11} />
                        <span>TOP-UP REQUESTED</span>
                      </span>
                    ) : (
                      <span
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--text-subtle)",
                          fontSize: "11px",
                        }}
                      >
                        ACTIVE
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        className={`pill-btn ${
                          u.creditRequestPending ? "active" : ""
                        }`}
                        onClick={() => handleGrantCredits(u._id, 30)}
                      >
                        +30
                      </button>
                      <button
                        className="pill-btn"
                        onClick={() => handleGrantCredits(u._id, 50)}
                      >
                        +50
                      </button>
                      <input
                        className="input"
                        type="number"
                        placeholder="Custom"
                        style={{ width: "86px", padding: "7px 10px" }}
                        value={customAmounts[u._id] || ""}
                        onChange={(e) =>
                          setCustomAmounts({
                            ...customAmounts,
                            [u._id]: e.target.value,
                          })
                        }
                      />
                      <button
                        className="pill-btn"
                        onClick={() =>
                          handleGrantCredits(u._id, customAmounts[u._id] || 0)
                        }
                      >
                        Apply
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="split-grid">
        {/* STAGING QUEUE WITH RUBRIC & VERIFIED QUOTE INSPECTION */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              Staging Queue ({pendingQuestions.length})
            </h2>
            {pendingQuestions.length > 0 && (
              <button
                className="pill-btn active"
                onClick={handleApproveAll}
                disabled={loading}
              >
                {loading ? "Vectorizing..." : "Approve & Vectorize All"}
              </button>
            )}
          </div>
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "12px",
              color: "var(--text-muted)",
              marginBottom: "20px",
            }}
          >
            Live RAG Index:{" "}
            <strong style={{ color: "var(--text-main)" }}>
              {approvedCount} Approved Blueprints
            </strong>
          </p>

          {pendingQuestions.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>
              Staging queue is empty. Paste a real URL or notes on the right to
              stage new blueprints for review.
            </p>
          ) : (
            pendingQuestions.map((q) => {
              const quotes = q.gradingRubric?.keypointQuotes || [];
              return (
                <div key={q._id} className="admin-card">
                  <div
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "11px",
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      marginBottom: "8px",
                    }}
                  >
                    {q.company} • {q.category} • {q.difficulty} •{" "}
                    <span style={{ color: "var(--gold-bright)" }}>
                      {q.sourcePlatform}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: "0 0 12px 0",
                      fontSize: "14px",
                      fontWeight: "600",
                      lineHeight: "1.45",
                    }}
                  >
                    {q.question}
                  </p>
                  {q.techTokens?.length > 0 && (
                    <div
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "11px",
                        color: "var(--text-muted)",
                        marginBottom: "12px",
                      }}
                    >
                      Tokens: {q.techTokens.join(", ")}
                    </div>
                  )}
                  <details
                    style={{
                      fontSize: "12px",
                      color: "var(--text-muted)",
                      marginBottom: "14px",
                      cursor: "pointer",
                    }}
                  >
                    <summary
                      style={{ color: "var(--text-main)", fontWeight: "500" }}
                    >
                      Inspect Grading Rubric (
                      {q.gradingRubric?.expectedKeypoints?.length || 0}{" "}
                      Keypoints)
                    </summary>
                    <div style={{ marginTop: "8px", paddingLeft: "10px" }}>
                      <strong>Expected Keypoints:</strong>
                      <ul style={{ margin: "6px 0", paddingLeft: "18px" }}>
                        {(q.gradingRubric?.expectedKeypoints || []).map(
                          (kp, i) => (
                            <li key={i} style={{ marginBottom: "6px" }}>
                              <div>{kp}</div>
                              {quotes[i] ? (
                                <div
                                  style={{
                                    color: "var(--success)",
                                    fontSize: "11px",
                                    marginTop: "2px",
                                  }}
                                >
                                  ✓ Verified Source Quote: &ldquo;{quotes[i]}
                                  &rdquo;
                                </div>
                              ) : quotes.length > 0 ? (
                                <div
                                  className="icon-inline"
                                  style={{
                                    color: "var(--warning)",
                                    fontSize: "11px",
                                    marginTop: "2px",
                                  }}
                                >
                                  <IconAlert size={11} />
                                  <span>Quote not matched verbatim — verify manually</span>
                                </div>
                              ) : null}
                            </li>
                          )
                        )}
                      </ul>
                      {q.gradingRubric?.commonCandidateTraps?.length > 0 && (
                        <>
                          <strong>Candidate Traps (-15 pts):</strong>
                          <ul
                            style={{
                              margin: "6px 0",
                              paddingLeft: "18px",
                              color: "var(--danger)",
                            }}
                          >
                            {q.gradingRubric.commonCandidateTraps.map(
                              (t, i) => (
                                <li key={i}>{t}</li>
                              )
                            )}
                          </ul>
                        </>
                      )}
                      {q.gradingRubric?.followUpProbes?.length > 0 && (
                        <div>
                          <strong>Follow-Up Probe:</strong>{" "}
                          {q.gradingRubric.followUpProbes[0]}
                        </div>
                      )}
                    </div>
                  </details>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button
                      className="pill-btn active"
                      onClick={() => handleApproveSingle(q._id)}
                    >
                      ✓ Approve & Vectorize
                    </button>
                    <button
                      className="pill-btn"
                      style={{ color: "var(--danger)" }}
                      onClick={() => handleRejectSingle(q._id)}
                    >
                      ✕ Scrap
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* SOURCE-GROUNDED URL & NOTES IMPORTER */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              URL Importer & Gaps ({knowledgeGaps.length})
            </h2>
          </div>

          <div className="field-group" style={{ marginBottom: "14px" }}>
            <label className="field-label">
              1. Target Track / Category (Optional)
            </label>
            <select
              className="select"
              value={targetCategoryInput}
              onChange={(e) => setTargetCategoryInput(e.target.value)}
            >
              <option value="">Auto-Detect from Source Content</option>
              {ALL_STUDY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ marginBottom: "14px" }}>
            <label className="field-label">
              2. Target Skill(s) (Optional — tags extracted questions)
            </label>
            <input
              className="input"
              type="text"
              placeholder="e.g. window-functions, ab-testing, redis"
              value={customGapInput}
              onChange={(e) => setCustomGapInput(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: "14px" }}>
            <label className="field-label">
              3. Public Reference URL (Docs, Blog, or Reddit Thread)
            </label>
            <input
              className="input"
              type="url"
              placeholder="https://www.reddit.com/r/developersIndia/comments/..."
              value={sourceUrlInput}
              onChange={(e) => setSourceUrlInput(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: "16px" }}>
            <label className="field-label">
              4. Or Paste Study Notes / Article Snippets
            </label>
            <textarea
              className="textarea"
              style={{ minHeight: "88px" }}
              placeholder="Paste documentation snippet or interview experience notes..."
              value={sourceTextInput}
              onChange={(e) => setSourceTextInput(e.target.value)}
            />
          </div>

          <button
            className="btn-primary icon-inline"
            style={{ marginBottom: "24px" }}
            disabled={
              loading || (!sourceUrlInput.trim() && !sourceTextInput.trim())
            }
            onClick={handleIngestSource}
          >
            <IconDownload size={14} />
            <span>
              {loading
                ? "Extracting & Verifying..."
                : "Extract & Stage Blueprints"}
            </span>
          </button>

          <div className="field-label" style={{ marginBottom: "12px" }}>
            Logged Uncovered Resume / JD Skills ({knowledgeGaps.length})
          </div>

          {knowledgeGaps.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>
              No uncovered resume gaps logged yet.
            </p>
          ) : (
            knowledgeGaps.map((g) => (
              <div key={g._id} className="admin-card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "11px",
                      color: "var(--gold-bright)",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {g.company} ({g.role} • {g.difficulty || "Medium"}) —{" "}
                    {g.occurrenceCount} Miss(es)
                  </span>
                  <button
                    className="pill-btn"
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                    onClick={() =>
                      setCustomGapInput((g.missingSkills || []).join(", "))
                    }
                  >
                    ↑ Load Skills
                  </button>
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                  Uncovered Tokens:{" "}
                  <strong style={{ color: "var(--text-main)" }}>
                    {(g.missingSkills || []).join(", ")}
                  </strong>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
