import ReactMarkdown from "react-markdown";

function InterviewFeedback({ feedback, report, onPracticeWeakAreas }) {
  if (!feedback && !report) return null;

  const downloadReport = () => {
    const content = feedback || JSON.stringify(report, null, 2);
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `BossFight-Report-${new Date().toISOString().slice(0, 10)}.md`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (report && report.questionEvaluations) {
    const verdictText = report.verdict || report.hireBand || "";
    const weakCategories =
      report.recommendedFocusCategories ||
      report.recommendedPracticeCategories ||
      [];

    const scoreColor = (score) => {
      if (score >= 60) return "var(--success)";
      if (score >= 40) return "var(--warning)";
      return "var(--danger)";
    };

    const statusBadge = (status) => {
      if (status === "hit")
        return { label: "✓ HIT (1.0)", color: "var(--success)" };
      if (status === "partial")
        return { label: "◐ PARTIAL (0.5)", color: "var(--warning)" };
      return { label: "✕ MISS (0.0)", color: "var(--danger)" };
    };

    return (
      <div style={{ marginTop: "24px" }}>
        {/* EXECUTIVE SCOREBOARD */}
        <div
          className="admin-card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "16px",
            marginBottom: "20px",
          }}
        >
          <div>
            <div
              style={{
                fontSize: "11px",
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.1em",
              }}
            >
              Rubric-Based Score
              {report.modelUsed ? ` • Grader: ${report.modelUsed}` : ""}
            </div>
            <div
              style={{ fontSize: "28px", fontWeight: "700", marginTop: "4px" }}
            >
              {report.overallScore}
              <span style={{ fontSize: "16px", color: "var(--text-muted)" }}>
                /100
              </span>{" "}
              {verdictText && (
                <span
                  style={{
                    fontSize: "14px",
                    color: scoreColor(report.overallScore),
                    marginLeft: "10px",
                  }}
                >
                  • {verdictText}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {onPracticeWeakAreas && weakCategories.length > 0 && (
              <button
                className="pill-btn active"
                onClick={() => onPracticeWeakAreas(weakCategories)}
              >
                🎯 Practice Weak Areas ({weakCategories.join(", ")})
              </button>
            )}
            <button className="btn-secondary" onClick={downloadReport}>
              📥 Export Report (.md)
            </button>
          </div>
        </div>

        {/* EXECUTIVE SUMMARY */}
        {report.executiveSummary && (
          <div
            className="admin-card"
            style={{
              marginBottom: "20px",
              fontSize: "13px",
              lineHeight: "1.6",
              color: "var(--text-main)",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                marginBottom: "6px",
              }}
            >
              Executive Summary
            </div>
            {report.executiveSummary}
          </div>
        )}

        {/* CATEGORY AVERAGES BAR */}
        {report.categoryAverages && (
          <div
            style={{
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              marginBottom: "20px",
            }}
          >
            {Object.entries(report.categoryAverages).map(([cat, avg]) => (
              <div
                key={cat}
                className="admin-card"
                style={{
                  flex: "1 1 160px",
                  marginBottom: 0,
                  padding: "12px 16px",
                }}
              >
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  {cat}
                </div>
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: "600",
                    marginTop: "4px",
                    color: scoreColor(avg),
                  }}
                >
                  {avg}/100
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STRENGTHS VS WEAKNESSES */}
        {(report.overallStrengths?.length > 0 ||
          report.overallWeaknesses?.length > 0) && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            <div
              className="admin-card"
              style={{
                marginBottom: 0,
                borderColor: "rgba(163, 230, 53, 0.3)",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: "600",
                  color: "var(--success)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: "10px",
                }}
              >
                ✓ What Went Great
              </div>
              {report.overallStrengths?.length > 0 ? (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: "18px",
                    fontSize: "13px",
                    lineHeight: "1.6",
                  }}
                >
                  {report.overallStrengths.map((s, i) => (
                    <li key={i} style={{ marginBottom: "6px" }}>
                      {s}
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    color: "var(--text-muted)",
                  }}
                >
                  No standout strengths recorded in this round.
                </p>
              )}
            </div>

            <div
              className="admin-card"
              style={{
                marginBottom: 0,
                borderColor: "rgba(239, 68, 68, 0.3)",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: "600",
                  color: "var(--danger)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: "10px",
                }}
              >
                ✕ Needs Improvement
              </div>
              {report.overallWeaknesses?.length > 0 ? (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: "18px",
                    fontSize: "13px",
                    lineHeight: "1.6",
                  }}
                >
                  {report.overallWeaknesses.map((w, i) => (
                    <li key={i} style={{ marginBottom: "6px" }}>
                      {w}
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  style={{
                    margin: 0,
                    fontSize: "13px",
                    color: "var(--text-muted)",
                  }}
                >
                  No major rubric gaps flagged.
                </p>
              )}
            </div>
          </div>
        )}

        {/* PER-QUESTION CHECKLIST BREAKDOWN */}
        {report.questionEvaluations.map((qEval, arrIdx) => {
          const keypoints =
            qEval.keypointBreakdown || qEval.keypointResults || [];
          const feedbackText = qEval.feedback || qEval.improvementTip || "";
          const followUpText =
            qEval.recommendedFollowUp || qEval.followUpQuestionToPractice || "";
          const wasOmitted = qEval.graded === false;

          return (
            <div
              key={qEval.questionIndex ?? arrIdx}
              className="admin-card"
              style={{ marginBottom: "16px" }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                  }}
                >
                  Q{arrIdx + 1} • {qEval.category} • {qEval.difficulty}
                </span>
                <strong
                  style={{
                    color: wasOmitted
                      ? "var(--text-muted)"
                      : scoreColor(qEval.score),
                  }}
                >
                  {wasOmitted ? "NOT GRADED" : `${qEval.score}/100`}
                </strong>
              </div>

              <h4 style={{ margin: "0 0 12px 0", fontSize: "15px" }}>
                {qEval.question}
              </h4>

              {qEval.candidateAnswer !== undefined && (
                <details
                  style={{
                    fontSize: "12px",
                    color: "var(--text-muted)",
                    marginBottom: "12px",
                    cursor: "pointer",
                  }}
                >
                  <summary style={{ color: "var(--text-main)" }}>
                    Your Submitted Answer
                  </summary>
                  <p
                    style={{
                      margin: "8px 0 0 0",
                      padding: "10px",
                      background: "var(--bg-panel)",
                      borderRadius: "6px",
                      whiteSpace: "pre-wrap",
                      lineHeight: "1.5",
                    }}
                  >
                    {qEval.candidateAnswer?.trim() || "(No answer provided)"}
                  </p>
                </details>
              )}

              <div style={{ display: "grid", gap: "8px", marginBottom: "14px" }}>
                {keypoints.map((kp, idx) => {
                  const badge = statusBadge(kp.status);
                  return (
                    <div
                      key={idx}
                      style={{
                        padding: "10px 12px",
                        background: "var(--bg-panel)",
                        border: "1px solid var(--border)",
                        borderRadius: "6px",
                        fontSize: "13px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "12px",
                        }}
                      >
                        <span>{kp.keypoint}</span>
                        <strong
                          style={{
                            color: badge.color,
                            whiteSpace: "nowrap",
                            fontSize: "11px",
                          }}
                        >
                          {badge.label}
                        </strong>
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--text-muted)",
                          marginTop: "4px",
                        }}
                      >
                        Evidence: {kp.evidence}
                      </div>
                    </div>
                  );
                })}
              </div>

              {qEval.triggeredTraps?.length > 0 && (
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--danger)",
                    marginBottom: "10px",
                  }}
                >
                  <strong>⚠️ Triggered Candidate Trap (-15 pts):</strong>{" "}
                  {qEval.triggeredTraps.join(" | ")}
                </div>
              )}

              {feedbackText && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--text-muted)",
                    margin: "0 0 8px 0",
                    lineHeight: "1.5",
                  }}
                >
                  <strong>Feedback:</strong> {feedbackText}
                </p>
              )}

              {qEval.idealAnswerSummary && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--text-main)",
                    margin: "0 0 8px 0",
                    lineHeight: "1.5",
                  }}
                >
                  <strong>Model Answer:</strong> {qEval.idealAnswerSummary}
                </p>
              )}

              {followUpText && (
                <p
                  style={{
                    fontSize: "12px",
                    color: "var(--warning)",
                    margin: 0,
                  }}
                >
                  <strong>Next Follow-Up Probe:</strong> {followUpText}
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Fallback for legacy markdown reports
  return (
    <div style={{ marginTop: "32px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "20px",
        }}
      >
        <h3 className="panel-title" style={{ margin: 0 }}>
          Evaluation Report
        </h3>
        <button className="btn-secondary" onClick={downloadReport}>
          📥 Download Report (.md)
        </button>
      </div>
      <div className="markdown-body">
        <ReactMarkdown>{feedback}</ReactMarkdown>
      </div>
    </div>
  );
}

export default InterviewFeedback;