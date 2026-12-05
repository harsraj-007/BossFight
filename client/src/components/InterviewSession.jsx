import { useState, useEffect, useRef } from "react";
import Timer from "./Timer";
import QuestionCard from "./QuestionCard";
import InterviewFeedback from "./InterviewFeedback";

function InterviewSession({
  questions,
  questionBlueprints = [],
  currentQuestion,
  setCurrentQuestion,
  answers,
  setAnswers,
  submitInterview,
  overallFeedback,
  report,
  fallbackNotice,
  onPracticeWeakAreas,
  loading,
}) {
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const isEvaluated = Boolean(overallFeedback || report);
  const currentMeta = questionBlueprints[currentQuestion] || {};
  const sessionDifficulty =
    currentMeta.difficulty || questionBlueprints[0]?.difficulty || "Medium";

  // Dynamic timer duration by difficulty (Easy: 15m, Medium: 20m, Hard: 25m)
  const durationSeconds =
    sessionDifficulty === "Easy"
      ? 15 * 60
      : sessionDifficulty === "Hard"
      ? 25 * 60
      : 20 * 60;

  // Local client-side webcam self-view (stops automatically after submission)
  useEffect(() => {
    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };

    if (isEvaluated || !cameraEnabled) {
      stopStream();
      return;
    }

    let isMounted = true;
    navigator.mediaDevices
      ?.getUserMedia({
        video: { width: 320, height: 200, facingMode: "user" },
        audio: false,
      })
      .then((stream) => {
        if (!isMounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        setCameraError(false);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (isMounted) {
          setCameraError(true);
          setCameraEnabled(false);
        }
      });

    return () => {
      isMounted = false;
      stopStream();
    };
  }, [cameraEnabled, isEvaluated]);

  if (questions.length === 0) return null;

  const answeredCount = questions.filter((_, idx) =>
    Boolean((answers[idx] || "").trim())
  ).length;
  const progressPercent = Math.round((answeredCount / questions.length) * 100);

  return (
    <div className="panel">
      <div className="arena-header">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <span className="arena-badge">
            {isEvaluated
              ? "Evaluation Report"
              : `Question ${currentQuestion + 1} of ${questions.length}`}
          </span>

          {!isEvaluated && currentMeta.category && (
            <span
              className="arena-badge"
              style={{
                color: "var(--text-main)",
                background: "var(--bg-input)",
              }}
            >
              {currentMeta.category} • {currentMeta.difficulty || "Medium"}
            </span>
          )}
        </div>

        {!isEvaluated && (
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <button
              type="button"
              className="pill-btn"
              style={{ padding: "6px 12px", fontSize: "11px" }}
              onClick={() => setCameraEnabled((prev) => !prev)}
            >
              {cameraEnabled ? "📷 Self-View: ON" : "📷 Self-View: OFF"}
            </button>
            <Timer initialTime={durationSeconds} onTimeUp={submitInterview} />
          </div>
        )}
      </div>

      {!isEvaluated && fallbackNotice && (
        <div
          className="admin-card"
          style={{
            marginBottom: "20px",
            padding: "10px 14px",
            fontSize: "12px",
            color: "var(--warning)",
            borderColor: "rgba(245, 158, 11, 0.35)",
          }}
        >
          ℹ️ {fallbackNotice}
        </div>
      )}

      {!isEvaluated && (
        <>
          {/* ROUND PROGRESS BAR */}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "11px",
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                marginBottom: "6px",
              }}
            >
              <span>Round Completion</span>
              <span>
                {answeredCount}/{questions.length} Answered ({progressPercent}%)
              </span>
            </div>
            <div
              style={{
                width: "100%",
                height: "4px",
                background: "var(--border)",
                borderRadius: "2px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: "100%",
                  background: "var(--success)",
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          </div>

          {/* QUESTION NAVIGATOR PILLS + SELF-VIEW CAMERA */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "20px",
              marginBottom: "24px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {questions.map((_, idx) => {
                const isAnswered = Boolean((answers[idx] || "").trim());
                const isCurrent = idx === currentQuestion;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`pill-btn ${isCurrent ? "active" : ""}`}
                    style={{
                      padding: "6px 14px",
                      borderColor: isAnswered ? "var(--success)" : undefined,
                    }}
                    onClick={() => setCurrentQuestion(idx)}
                  >
                    Q{idx + 1} {isAnswered ? "✓" : ""}
                  </button>
                );
              })}
            </div>

            {cameraEnabled && !cameraError && (
              <div
                style={{
                  position: "relative",
                  width: "180px",
                  height: "112px",
                  borderRadius: "8px",
                  overflow: "hidden",
                  border: "1px solid var(--border-focus)",
                  background: "#000",
                  flexShrink: 0,
                }}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: "scaleX(-1)",
                  }}
                />
                <span
                  style={{
                    position: "absolute",
                    bottom: "6px",
                    left: "8px",
                    fontSize: "10px",
                    fontWeight: "600",
                    color: "#fff",
                    background: "rgba(0, 0, 0, 0.65)",
                    padding: "2px 6px",
                    borderRadius: "4px",
                    letterSpacing: "0.05em",
                  }}
                >
                  SELF-VIEW
                </span>
              </div>
            )}
          </div>

          <QuestionCard
            question={questions[currentQuestion]}
            blueprint={currentMeta}
            index={currentQuestion}
            answer={answers[currentQuestion] || ""}
            setAnswer={(text) =>
              setAnswers((prev) => ({
                ...prev,
                [currentQuestion]: text,
              }))
            }
          />

          <div className="action-bar">
            <button
              className="btn-secondary"
              onClick={() =>
                setCurrentQuestion((prev) => Math.max(0, prev - 1))
              }
              disabled={currentQuestion === 0}
              style={{ opacity: currentQuestion === 0 ? 0.3 : 1 }}
            >
              ← Previous
            </button>

            {currentQuestion < questions.length - 1 ? (
              <button
                className="btn-secondary"
                onClick={() => setCurrentQuestion(currentQuestion + 1)}
              >
                Next →
              </button>
            ) : (
              <button
                className="btn-primary"
                style={{ maxWidth: "200px" }}
                onClick={submitInterview}
                disabled={loading}
              >
                {loading ? "Evaluating..." : "Submit Match"}
              </button>
            )}
          </div>
        </>
      )}

      <InterviewFeedback
        feedback={overallFeedback}
        report={report}
        onPracticeWeakAreas={onPracticeWeakAreas}
      />
    </div>
  );
}

export default InterviewSession;