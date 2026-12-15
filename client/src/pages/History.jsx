import { useEffect, useState } from "react";
import { api } from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../contexts/ToastContext";
import InterviewFeedback from "../components/InterviewFeedback";
import Navbar from "../components/Navbar";
import { IconBolt, IconRefresh, IconSword } from "../components/Icons";

function History() {
  const [history, setHistory] = useState([]);
  const [loadingId, setLoadingId] = useState(null);
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const data = await api.getHistory();
        if (Array.isArray(data)) setHistory(data);
      } catch (error) {
        showToast(error.message, "error");
      }
    };
    fetchHistory();
  }, [showToast]);

  const handleRetake = async (originalInterviewId) => {
    setLoadingId(originalInterviewId);
    try {
      const data = await api.retakeInterview(originalInterviewId);
      showToast("Arena configured for rematch.", "success");
      navigate("/dashboard", {
        state: {
          questions: data.questions,
          questionBlueprints: data.questionBlueprints,
          interviewId: data.interviewId,
          credits: data.credits,
          role: data.role,
          company: data.company,
          experience: data.experience,
          difficulty: data.difficulty,
        },
      });
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoadingId(null);
    }
  };

  const getScoreBadge = (score) => {
    if (score >= 80) return { label: `S-RANK • ${score}/100`, color: "var(--success)" };
    if (score >= 60) return { label: `A-RANK • ${score}/100`, color: "var(--gold-bright)" };
    if (score >= 40) return { label: `B-RANK • ${score}/100`, color: "var(--warning)" };
    return { label: `DEFEATED • ${score}/100`, color: "var(--danger)" };
  };

  return (
    <div className="app-shell">
      <Navbar tag="Battle Log" />

      {history.length === 0 ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
          <h2 className="panel-title" style={{ marginBottom: "10px" }}>
            No Encounters Recorded Yet
          </h2>
          <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
            Enter your first boss fight to unlock combat scorecards and rematch history.
          </p>
          <button
            className="btn-primary icon-inline"
            style={{ maxWidth: "260px" }}
            onClick={() => navigate("/dashboard")}
          >
            <IconSword size={14} />
            <span>Start First Fight</span>
          </button>
        </div>
      ) : (
        <div className="history-grid">
          {history.map((item) => {
            const hasReport = Boolean(item.evaluationReport || item.overallFeedback);
            const score = item.evaluationReport?.overallScore;
            const badge = score !== undefined ? getScoreBadge(score) : null;

            return (
              <div key={item._id} className="history-card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                    flexWrap: "wrap",
                    marginBottom: "16px",
                  }}
                >
                  <div>
                    <h3 style={{ margin: "0 0 8px 0", fontSize: "16px" }}>
                      {item.role}{" "}
                      {badge && (
                        <span
                          style={{
                            fontFamily: "var(--font-mono)",
                            color: badge.color,
                            fontSize: "12px",
                            marginLeft: "8px",
                          }}
                        >
                          {badge.label}
                        </span>
                      )}
                    </h3>
                    <div className="history-meta">
                      <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                      <span>•</span>
                      <span>{item.company}</span>
                      <span>•</span>
                      <span>{item.difficulty}</span>
                    </div>
                  </div>
                  <button
                    className="btn-secondary icon-inline"
                    onClick={() => handleRetake(item._id)}
                    disabled={loadingId === item._id}
                  >
                    <IconRefresh size={13} />
                    <span>
                      {loadingId === item._id ? "Loading..." : "Rematch (10"}
                    </span>
                    {loadingId !== item._id && (
                      <span className="icon-inline" style={{ gap: "2px" }}>
                        <IconBolt size={11} />
                        <span>)</span>
                      </span>
                    )}
                  </button>
                </div>

                {hasReport ? (
                  <details style={{ cursor: "pointer", color: "var(--text-muted)" }}>
                    <summary
                      style={{
                        outline: "none",
                        fontFamily: "var(--font-mono)",
                        fontSize: "12px",
                        fontWeight: "600",
                        color: "var(--gold-bright)",
                      }}
                    >
                      View Battle Scorecard
                    </summary>
                    <div style={{ marginTop: "14px", cursor: "default" }}>
                      <InterviewFeedback
                        report={item.evaluationReport}
                        feedback={item.overallFeedback}
                      />
                    </div>
                  </details>
                ) : (
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "11px",
                      color: "var(--text-subtle)",
                    }}
                  >
                    Encounter unfinished — click Rematch to retry this set.
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default History;
