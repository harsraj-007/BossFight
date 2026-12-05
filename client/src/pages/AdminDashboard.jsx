import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";

function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [pendingQuestions, setPendingQuestions] = useState([]);
  const [knowledgeGaps, setKnowledgeGaps] = useState([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [customAmounts, setCustomAmounts] = useState({});
  const [customGapInput, setCustomGapInput] = useState("");
  const [sourceUrlInput, setSourceUrlInput] = useState("");
  const [sourceTextInput, setSourceTextInput] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [usersData, queueData] = await Promise.all([
        api.adminGetUsers(),
        api.adminGetQueue(),
      ]);

      setUsers(usersData.users || []);
      setPendingQuestions(queueData.pendingQuestions || []);
      setKnowledgeGaps(queueData.knowledgeGaps || []);
      setApprovedCount(queueData.approvedCount || 0);
    } catch (err) {
      if (err.message.includes("403") || err.message.includes("Forbidden")) {
        showToast("Admin clearance required.", "error");
        navigate("/dashboard");
      } else {
        showToast("Failed to load Admin data.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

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
      };

      const data = await api.adminResolveGaps(payload);

      setCustomGapInput("");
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
      <header className="top-nav">
        <div className="brand" onClick={() => navigate("/dashboard")}>
          <span>⚔️ BossFight</span>
          <span className="brand-tag">Command Center</span>
        </div>
        <nav className="nav-actions">
          <button className="nav-btn" onClick={() => navigate("/dashboard")}>
            Return to Arena
          </button>
        </nav>
      </header>

      <div className="panel" style={{ marginBottom: "32px" }}>
        <div
          className="panel-header"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 className="panel-title">
            User & Credit Management{" "}
            {pendingCreditRequests > 0 && (
              <span style={{ color: "var(--warning)", marginLeft: "8px" }}>
                • ⚡ {pendingCreditRequests} Credit Request(s) Pending
              </span>
            )}
          </h2>
        </div>
        <table className="admin-table">
          <thead>
            <tr>
              <th>User</th>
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
                    color:
                      u.role === "admin"
                        ? "var(--warning)"
                        : "var(--text-muted)",
                  }}
                >
                  {u.role.toUpperCase()}
                </td>
                <td style={{ color: "var(--success)", fontWeight: "600" }}>
                  {u.credits}
                </td>
                <td>
                  {u.creditRequestPending ? (
                    <span
                      style={{
                        color: "var(--warning)",
                        fontSize: "12px",
                        fontWeight: "600",
                      }}
                    >
                      ⚡ Requested Top-Up
                    </span>
                  ) : (
                    <span
                      style={{ color: "var(--text-subtle)", fontSize: "12px" }}
                    >
                      Active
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
                      style={{ width: "80px", padding: "8px" }}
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

      <div className="split-grid">
        {/* STAGING QUEUE WITH RUBRIC & VERIFIED QUOTE INSPECTION */}
        <div className="panel">
          <div
            className="panel-header"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <h2 className="panel-title">
              Staging Queue ({pendingQuestions.length} Pending Review)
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
              fontSize: "13px",
              color: "var(--text-muted)",
              marginBottom: "24px",
            }}
          >
            Live Vectorized RAG Index:{" "}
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
                      fontSize: "11px",
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      marginBottom: "8px",
                    }}
                  >
                    {q.company} • {q.category} • {q.difficulty} •{" "}
                    <span style={{ color: "var(--warning)" }}>
                      {q.sourcePlatform}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: "0 0 12px 0",
                      fontSize: "14px",
                      fontWeight: "600",
                      lineHeight: "1.4",
                    }}
                  >
                    {q.question}
                  </p>
                  {q.techTokens?.length > 0 && (
                    <div
                      style={{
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
                                  style={{
                                    color: "var(--warning)",
                                    fontSize: "11px",
                                    marginTop: "2px",
                                  }}
                                >
                                  ⚠ Quote not matched verbatim — verify manually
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
                  <div style={{ display: "flex", gap: "12px" }}>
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
              Source-Grounded URL Importer & Gaps ({knowledgeGaps.length})
            </h2>
          </div>

          <div className="field-group" style={{ marginBottom: "14px" }}>
            <label className="field-label">
              1. Target Skill(s) (Optional — tags extracted questions)
            </label>
            <input
              className="input"
              type="text"
              placeholder="e.g. langgraph, vllm, redis"
              value={customGapInput}
              onChange={(e) => setCustomGapInput(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: "14px" }}>
            <label className="field-label">
              2. Public Reference URL (Docs, Blog, or Reddit Thread)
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
              3. Or Paste Article / Interview Notes
            </label>
            <textarea
              className="textarea"
              style={{ minHeight: "80px" }}
              placeholder="Paste documentation snippet or interview experience notes..."
              value={sourceTextInput}
              onChange={(e) => setSourceTextInput(e.target.value)}
            />
          </div>

          <button
            className="btn-primary"
            style={{ marginBottom: "28px" }}
            disabled={
              loading || (!sourceUrlInput.trim() && !sourceTextInput.trim())
            }
            onClick={handleIngestSource}
          >
            {loading
              ? "Extracting & Verifying Quotes..."
              : "📥 Extract & Stage Blueprints from Source"}
          </button>

          <div
            style={{
              fontSize: "11px",
              fontWeight: "600",
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              marginBottom: "12px",
            }}
          >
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
                  }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      color: "var(--warning)",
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
                    ↑ Load Skills Above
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