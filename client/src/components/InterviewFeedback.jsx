import ReactMarkdown from "react-markdown";
import InlineCodeText from "./InlineCodeText";
import {
  IconAlert,
  IconCrown,
  IconDownload,
  IconShield,
  IconSword,
  IconTarget,
} from "./Icons";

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

    const getRankInfo = (score) => {
      if (score >= 80) {
        return {
          cls: "rank-s",
          stamp: "S-RANK • BOSS DEFEATED",
          color: "var(--success)",
          Icon: IconCrown,
        };
      }
      if (score >= 60) {
        return {
          cls: "rank-a",
          stamp: "A-RANK • VICTORY CLEAR",
          color: "var(--gold-bright)",
          Icon: IconSword,
        };
      }
      if (score >= 40) {
        return {
          cls: "rank-a",
          stamp: "B-RANK • SURVIVED ENCOUNTER",
          color: "var(--warning)",
          Icon: IconShield,
        };
      }
      return {
        cls: "rank-f",
        stamp: "DEFEATED • TRAIN & REMATCH",
        color: "var(--danger)",
        Icon: IconAlert,
      };
    };

    const rank = getRankInfo(report.overallScore ?? 0);
    const RankIcon = rank.Icon;

    const statusBadge = (status) => {
      if (status === "hit")
        return { label: "✓ HIT (+1.0)", color: "var(--success)" };
      if (status === "partial")
        return { label: "◐ PARTIAL (+0.5)", color: "var(--warning)" };
      return { label: "✕ MISS (0.0)", color: "var(--danger)" };
    };

    return (
      <div style={{ marginTop: "20px" }}>
        {/* BATTLE RESULT BANNER */}
        <div className={`battle-banner ${rank.cls}`}>
          <div>
            <div className="rank-stamp icon-inline" style={{ color: rank.color }}>
              <RankIcon size={15} />
              <span>{rank.stamp}</span>
            </div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "11px",
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Rubric Combat Score
              {report.modelUsed ? ` • Grader: ${report.modelUsed}` : ""}
            </div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "30px",
                fontWeight: "700",
                marginTop: "6px",
              }}
            >
              {report.overallScore}
              <span style={{ fontSize: "15px", color: "var(--text-muted)" }}>
                /100
              </span>{" "}
              {verdictText && (
                <span
                  style={{
                    fontSize: "13px",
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
                className="pill-btn active icon-inline"
                onClick={() => onPracticeWeakAreas(weakCategories)}
              >
                <IconTarget size={13} />
                <span>Train Weak Areas ({weakCategories.join(", ")})</span>
              </button>
            )}
            <button className="btn-secondary icon-inline" onClick={downloadReport}>
              <IconDownload size={13} />
              <span>Export Log (.md)</span>
            </button>
          </div>
        </div>

        {/* EXECUTIVE SUMMARY */}
        {report.executiveSummary && (
          <div
            className="admin-card"
            style={{
              marginBottom: "18px",
              fontSize: "13px",
              lineHeight: "1.65",
              color: "var(--text-main)",
            }}
          >
            <div className="field-label" style={{ marginBottom: "6px" }}>
              Battle Debrief
            </div>
            {report.executiveSummary}
          </div>
        )}

        {/* DOMAIN STAT BARS */}
        {report.categoryAverages && (
          <div
            style={{
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              marginBottom: "18px",
            }}
          >
            {Object.entries(report.categoryAverages).map(([cat, avg]) => (
              <div
                key={cat}
                className="admin-card"
                style={{
                  flex: "1 1 170px",
                  marginBottom: 0,
                  padding: "12px 14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontFamily: "var(--font-mono)",
                    fontSize: "11px",
                    color: "var(--text-muted)",
                  }}
                >
                  <span>{cat}</span>
                  <strong style={{ color: scoreColor(avg) }}>{avg}/100</strong>
                </div>
                <div
                  style={{
                    width: "100%",
                    height: "5px",
                    background: "var(--bg-main)",
                    borderRadius: "3px",
                    overflow: "hidden",
                    marginTop: "8px",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, avg))}%`,
                      height: "100%",
                      background: scoreColor(avg),
                    }}
                  />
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
              gap: "14px",
              marginBottom: "22px",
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
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: "700",
                  color: "var(--success)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: "10px",
                }}
              >
                ✓ Critical Hits (Strengths)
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
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: "700",
                  color: "var(--danger)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginBottom: "10px",
                }}
              >
                ✕ Armor Gaps (Study Next)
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

        {/* STAGE-BY-STAGE COMBAT BREAKDOWN */}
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
              style={{ marginBottom: "14px" }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "8px",
                  fontFamily: "var(--font-mono)",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                  }}
                >
                  Stage {String(arrIdx + 1).padStart(2, "0")} • {qEval.category} •{" "}
                  {qEval.difficulty}
                </span>
                <strong
                  style={{
                    color: wasOmitted
                      ? "var(--text-muted)"
                      : scoreColor(qEval.score),
                    fontSize: "13px",
                  }}
                >
                  {wasOmitted ? "NOT GRADED" : `${qEval.score}/100`}
                </strong>
              </div>

              <h4 style={{ margin: "0 0 12px 0", fontSize: "15px", lineHeight: "1.5" }}>
                <InlineCodeText text={qEval.question} />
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
                  <summary style={{ color: "var(--text-main)", fontWeight: "500" }}>
                    Your Submitted Answer
                  </summary>
                  <p
                    style={{
                      margin: "8px 0 0 0",
                      padding: "10px 12px",
                      background: "var(--bg-main)",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                      whiteSpace: "pre-wrap",
                      lineHeight: "1.55",
                    }}
                  >
                    {qEval.candidateAnswer?.trim() || "(No answer provided)"}
                  </p>
                </details>
              )}

              <div style={{ display: "grid", gap: "8px", marginBottom: "12px" }}>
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
                        <span><InlineCodeText text={kp.keypoint} /></span>
                        <strong
                          style={{
                            fontFamily: "var(--font-mono)",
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
                        Evidence: <InlineCodeText text={kp.evidence} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {qEval.triggeredTraps?.length > 0 && (
                <div
                  className="icon-inline"
                  style={{
                    fontSize: "12px",
                    color: "var(--danger)",
                    marginBottom: "8px",
                  }}
                >
                  <IconAlert size={13} />
                  <span>
                    <strong>Trap Triggered (-15 pts):</strong>{" "}
                    {qEval.triggeredTraps.join(" | ")}
                  </span>
                </div>
              )}

              {feedbackText && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--text-muted)",
                    margin: "0 0 8px 0",
                    lineHeight: "1.55",
                  }}
                >
                  <strong style={{ color: "var(--text-main)" }}>Feedback:</strong>{" "}
                  <InlineCodeText text={feedbackText} />
                </p>
              )}

              {qEval.idealAnswerSummary && (
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--text-main)",
                    margin: "0 0 8px 0",
                    lineHeight: "1.55",
                  }}
                >
                  <strong>Model Counter:</strong>{" "}
                  <InlineCodeText text={qEval.idealAnswerSummary} />
                </p>
              )}

              {followUpText && (
                <p
                  style={{
                    fontSize: "12px",
                    color: "var(--gold-bright)",
                    margin: 0,
                  }}
                >
                  <strong>Next Follow-Up Probe:</strong>{" "}
                  <InlineCodeText text={followUpText} />
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ marginTop: "24px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "18px",
        }}
      >
        <h3 className="panel-title" style={{ margin: 0 }}>
          Battle Report
        </h3>
        <button className="btn-secondary icon-inline" onClick={downloadReport}>
          <IconDownload size={13} />
          <span>Export Log (.md)</span>
        </button>
      </div>
      <div className="markdown-body">
        <ReactMarkdown>{feedback}</ReactMarkdown>
      </div>
    </div>
  );
}

export default InterviewFeedback;
