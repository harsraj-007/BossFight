import { useState, useEffect } from "react";
import VoiceInput from "./VoiceComponent";
import InlineCodeText from "./InlineCodeText";
import { IconSpeaker, IconStop, IconSword } from "./Icons";

function QuestionCard({ question, blueprint = {}, index, answer, setAnswer }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const speakQuestion = (text) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();

    const spoken = String(text || "").replace(/`/g, "");
    const utterance = new SpeechSynthesisUtterance(spoken);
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
    }
    setIsSpeaking(false);
  };

  useEffect(() => {
    if (!autoSpeak || !question) {
      window.speechSynthesis?.cancel();
      return;
    }

    const timer = setTimeout(() => speakQuestion(question), 150);
    return () => {
      clearTimeout(timer);
      window.speechSynthesis?.cancel();
    };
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
      <div className="question-box">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ flex: 1, minWidth: "240px" }}>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "11.5px",
                color: "var(--gold-bright)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                marginBottom: "8px",
              }}
            >
              Boss Challenge • Stage {String(index + 1).padStart(2, "0")}
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: "18px",
                lineHeight: "1.55",
                color: "var(--text-main)",
              }}
            >
              <InlineCodeText text={question} />
            </h3>
          </div>

          <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
            <button
              type="button"
              className={`pill-btn icon-inline ${isSpeaking ? "active" : ""}`}
              style={{ padding: "6px 12px", fontSize: "11px" }}
              onClick={() =>
                isSpeaking ? stopSpeaking() : speakQuestion(question)
              }
            >
              {isSpeaking ? <IconStop size={11} /> : <IconSpeaker size={13} />}
              <span>{isSpeaking ? "Speaking" : "Replay"}</span>
            </button>

            <button
              type="button"
              className="pill-btn"
              style={{
                padding: "6px 10px",
                fontSize: "11px",
                color: autoSpeak ? "var(--success)" : "var(--text-muted)",
              }}
              onClick={() => {
                if (autoSpeak) stopSpeaking();
                setAutoSpeak((prev) => !prev);
              }}
              title="Toggle automatic voice reading on stage change"
            >
              {autoSpeak ? "Auto-Voice: ON" : "Auto-Voice: OFF"}
            </button>
          </div>
        </div>

        {keypointCount > 0 && (
          <div
            className="icon-inline"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "12px",
              color: "var(--text-muted)",
              marginTop: "12px",
            }}
          >
            <IconSword size={12} />
            <span>{keypointCount} Rubric Checkpoints Required for Full Damage</span>
          </div>
        )}
      </div>

      <div className="voice-ctrl">
        <span className="field-label" style={{ marginBottom: 0 }}>
          Your Counter-Attack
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
        placeholder="Explain the core mechanism, trade-offs, and edge cases..."
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        style={{ minHeight: "205px" }}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginTop: "8px",
          fontFamily: "var(--font-mono)",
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
