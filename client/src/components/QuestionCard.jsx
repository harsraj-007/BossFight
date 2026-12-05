import { useState, useEffect } from "react";
import VoiceInput from "./VoiceComponent";

function QuestionCard({ question, blueprint = {}, index, answer, setAnswer }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const speakQuestion = (text) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(
      (v) =>
        v.lang.startsWith("en") &&
        (v.name.includes("Natural") ||
          v.name.includes("Google") ||
          v.name.includes("Microsoft"))
    );
    if (preferredVoice) utterance.voice = preferredVoice;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  useEffect(() => {
    if (autoSpeak && question) {
      const timer = setTimeout(() => speakQuestion(question), 150);
      return () => {
        clearTimeout(timer);
        stopSpeaking();
      };
    } else {
      stopSpeaking();
    }
  }, [index, question, autoSpeak]);

  const wordCount = (answer || "").trim()
    ? (answer || "").trim().split(/\s+/).length
    : 0;

  const keypointCount =
    blueprint.keypointCount ||
    blueprint.gradingRubric?.expectedKeypoints?.length ||
    0;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "16px",
          marginBottom: "16px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "16px",
            lineHeight: "1.5",
            flex: 1,
          }}
        >
          {question}
        </h3>

        <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
          <button
            type="button"
            className={`pill-btn ${isSpeaking ? "active" : ""}`}
            style={{ padding: "6px 12px", fontSize: "11px" }}
            onClick={() =>
              isSpeaking ? stopSpeaking() : speakQuestion(question)
            }
          >
            {isSpeaking ? "⏹ Speaking..." : "🔊 Replay"}
          </button>

          <button
            type="button"
            className="pill-btn"
            style={{
              padding: "6px 10px",
              fontSize: "11px",
              color: autoSpeak ? "var(--success)" : "var(--text-muted)",
            }}
            onClick={() => setAutoSpeak((prev) => !prev)}
            title="Toggle automatic voice reading on question change"
          >
            {autoSpeak ? "Auto-Voice: ON" : "Auto-Voice: OFF"}
          </button>
        </div>
      </div>

      {keypointCount > 0 && (
        <div
          style={{
            fontSize: "12px",
            color: "var(--text-muted)",
            marginBottom: "16px",
          }}
        >
          Graded equally across {keypointCount} rubric checkpoints.
        </div>
      )}

      <div className="voice-ctrl">
        <span
          style={{
            fontSize: "12px",
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          Your Answer
        </span>
        <div onClick={stopSpeaking}>
          <VoiceInput
            key={index}
            currentAnswer={answer}
            onTranscript={(text) => setAnswer(text)}
          />
        </div>
      </div>

      <textarea
        className="textarea"
        placeholder="Explain the core mechanism, trade-offs, and edge cases in your own words..."
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        style={{ minHeight: "200px" }}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginTop: "8px",
          fontSize: "12px",
          color: "var(--text-muted)",
        }}
      >
        <span>{wordCount} words</span>
      </div>
    </div>
  );
}

export default QuestionCard;