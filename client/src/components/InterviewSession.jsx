import { useState, useEffect, useRef } from "react";
import Timer from "./Timer";
import QuestionCard from "./QuestionCard";
import InterviewFeedback from "./InterviewFeedback";
import {
  IconCamera,
  IconCrown,
  IconInfo,
  IconShield,
  IconSword,
} from "./Icons";

function InterviewSession({
  role = "SDE",
  company = "General",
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

  const durationSeconds =
    sessionDifficulty === "Easy"
      ? 15 * 60
      : sessionDifficulty === "Hard"
      ? 25 * 60
      : 20 * 60;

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
  const bossHpPercent = Math.max(
    0,
    Math.round(((questions.length - answeredCount) / questions.length) * 100)
  );
  const bossTitle = `${company === "General" ? "SYSTEM" : company.toUpperCase()} • ${(role || "SDE").toUpperCase()}`;
  const TierIcon =
    sessionDifficulty === "Hard"
      ? IconCrown
      : sessionDifficulty === "Easy"
      ? IconShield
      : IconSword;

  return (
    <div className="panel">
      {/* BOSS BATTLE HUD */}
      {!isEvaluated && (
        <div className="boss-hud">
          <div className="boss-hud-top">
            <div className="boss-title-group">
              <div
                className="boss-avatar"
                style={{ width: "40px", height: "40px" }}
              >
                <TierIcon size={18} />
              </div>
              <div>
                <div className="boss-label">BOSS: {bossTitle}</div>
                <div className="boss-meta">
                  {sessionDifficulty.toUpperCase()} TIER • STAGE {currentQuestion + 1} OF{" "}
                  {questions.length}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="pill-btn icon-inline"
                style={{ padding: "6px 12px", fontSize: "11px" }}
                onClick={() => setCameraEnabled((prev) => !prev)}
              >
                <IconCamera size={13} />
                <span>{cameraEnabled ? "Cam: ON" : "Cam: OFF"}</span>
              </button>
              <Timer
                key={durationSeconds}
                initialTime={durationSeconds}
                onTimeUp={submitInterview}
              />
            </div>
          </div>

          <div className="hp-meta-row">
            <span>BOSS SHIELD HP</span>
            <span>
              {bossHpPercent === 0
                ? "SHIELD BROKEN — READY TO SUBMIT"
                : `${bossHpPercent}% (${questions.length - answeredCount} Stages Left)`}
            </span>
          </div>
          <div className="hp-bar-track">
            <div
              className={`hp-bar-fill ${bossHpPercent === 0 ? "victory-ready" : ""}`}
              style={{ width: `${bossHpPercent === 0 ? 100 : bossHpPercent}%` }}
            />
          </div>
        </div>
      )}

      <div className="arena-header">
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <span className="arena-badge">
            {isEvaluated
              ? "Battle Report"
              : `Stage ${String(currentQuestion + 1).padStart(2, "0")} / ${String(questions.length).padStart(2, "0")}`}
          </span>

          {!isEvaluated && currentMeta.category && (
            <span className="arena-badge arena-badge-accent">
              {currentMeta.category} • {currentMeta.difficulty || "Medium"}
            </span>
          )}
        </div>

        {!isEvaluated && (
          <span className="panel-subtitle">
            {answeredCount}/{questions.length} STRIKES LOCKED
          </span>
        )}
      </div>

      {!isEvaluated && fallbackNotice && (
        <div
          className="admin-card icon-inline"
          style={{
            marginBottom: "18px",
            padding: "10px 14px",
            fontSize: "12px",
            color: "var(--gold-bright)",
            borderColor: "rgba(245, 158, 11, 0.35)",
            width: "100%",
            justifyContent: "flex-start",
          }}
        >
          <IconInfo size={14} />
          <span>{fallbackNotice}</span>
        </div>
      )}

      {!isEvaluated && (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "20px",
              marginBottom: "20px",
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
                    className={`pill-btn stage-pill ${isCurrent ? "active" : ""} ${
                      isAnswered ? "answered" : ""
                    }`}
                    onClick={() => setCurrentQuestion(idx)}
                  >
                    S{idx + 1} {isAnswered ? "✓" : ""}
                  </button>
                );
              })}
            </div>

            {cameraEnabled && !cameraError && (
              <div
                style={{
                  position: "relative",
                  width: "168px",
                  height: "104px",
                  borderRadius: "6px",
                  overflow: "hidden",
                  border: "1px solid var(--border-bright)",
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
                    fontFamily: "var(--font-mono)",
                    fontSize: "9px",
                    fontWeight: "700",
                    color: "#fff",
                    background: "rgba(0, 0, 0, 0.72)",
                    padding: "2px 6px",
                    borderRadius: "3px",
                    letterSpacing: "0.06em",
                  }}
                >
                  PLAYER CAM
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
              style={{ opacity: currentQuestion === 0 ? 0.35 : 1 }}
            >
              ← Prev Stage
            </button>

            {currentQuestion < questions.length - 1 ? (
              <button
                className="btn-secondary"
                onClick={() => setCurrentQuestion(currentQuestion + 1)}
              >
                Next Stage →
              </button>
            ) : (
              <button
                className="btn-primary icon-inline"
                style={{ maxWidth: "260px" }}
                onClick={submitInterview}
                disabled={loading}
              >
                <IconSword size={15} />
                <span>{loading ? "Grading Combat..." : "Deliver Final Blow"}</span>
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
