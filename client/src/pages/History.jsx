import { useEffect, useState } from "react";
import { api } from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../contexts/ToastContext";
import InterviewFeedback from "../components/InterviewFeedback";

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
  }, []);

  const handleRetake = async (originalInterviewId) => {
    setLoadingId(originalInterviewId);
    try {
      const data = await api.retakeInterview(originalInterviewId);
      showToast("Arena configured for retake.", "success");
      navigate("/dashboard", {
        state: {
          questions: data.questions,
          questionBlueprints: data.questionBlueprints,
          interviewId: data.interviewId,
          credits: data.credits,
          role: data.role,
        },
      });
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand" onClick={() => navigate("/dashboard")}>
          <span>⚔️ BossFight</span>
          <span className="brand-tag">History</span>
        </div>
        <nav className="nav-actions">
          <button className="nav-btn" onClick={() => navigate("/dashboard")}>
            Back to Arena
          </button>
        </nav>
      </header>

      <div className="history-grid">
        {history.map((item) => (
          <div key={item._id} className="history-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: "20px",
              }}
            >
              <div>
                <h3 style={{ margin: "0 0 8px 0" }}>
                  {item.role}{" "}
                  {item.evaluationReport?.overallScore !== undefined && (
                    <span style={{ color: "var(--success)", fontSize: "15px" }}>
                      • {item.evaluationReport.overallScore}/100
                    </span>
                  )}
                </h3>
                <div className="history-meta" style={{ marginBottom: 0 }}>
                  <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                  <span>•</span>
                  <span>{item.company}</span>
                  <span>•</span>
                  <span>{item.difficulty}</span>
                </div>
              </div>
              <button
                className="btn-secondary"
                onClick={() => handleRetake(item._id)}
                disabled={loadingId === item._id}
              >
                {loadingId === item._id ? "Loading..." : "🔁 Retake (10⚡)"}
              </button>
            </div>

            <details style={{ cursor: "pointer", color: "var(--text-muted)" }}>
              <summary
                style={{
                  outline: "none",
                  fontWeight: "500",
                  marginBottom: "16px",
                }}
              >
                View Full Rubric Report
              </summary>
              <div style={{ marginTop: "16px", cursor: "default" }}>
                <InterviewFeedback
                  report={item.evaluationReport}
                  feedback={item.overallFeedback}
                />
              </div>
            </details>
          </div>
        ))}
      </div>
    </div>
  );
}

export default History;