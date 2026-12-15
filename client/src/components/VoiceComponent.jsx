import { useState, useEffect, useRef } from "react";
import { useToast } from "../contexts/ToastContext";
import { IconMic, IconStop } from "./Icons";

function VoiceInput({ currentAnswer = "", onTranscript }) {
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const { showToast } = useToast();

  const recognitionRef = useRef(null);
  const manualStopRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const baseAnswerRef = useRef("");
  const finalTextRef = useRef("");
  const currentAnswerRef = useRef(currentAnswer);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    currentAnswerRef.current = currentAnswer;
  }, [currentAnswer]);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
    };
  }, []);

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      const msg = "Speech Recognition is not supported in this browser.";
      setVoiceNotice(msg);
      showToast(msg, "error");
      return;
    }

    setVoiceNotice("");
    manualStopRef.current = false;
    fatalErrorRef.current = false;
    baseAnswerRef.current = currentAnswerRef.current.trimEnd()
      ? currentAnswerRef.current.trimEnd() + " "
      : "";
    finalTextRef.current = "";

    const recog = new SpeechRecognition();
    recog.continuous = true;
    recog.interimResults = true;
    recog.lang = "en-US";

    recog.onstart = () => {
      setIsListening(true);
    };

    recog.onresult = (event) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += piece;
        } else {
          interimChunk += piece;
        }
      }
      if (finalChunk) {
        finalTextRef.current += finalChunk;
      }
      onTranscriptRef.current(
        baseAnswerRef.current + finalTextRef.current + interimChunk
      );
    };

    recog.onerror = (event) => {
      const code = event?.error;
      if (code === "no-speech" && !manualStopRef.current) {
        return;
      }

      if (code === "network" || code === "service-not-allowed") {
        fatalErrorRef.current = true;
        setIsListening(false);
        const msg =
          "Voice dictation blocked by browser privacy settings (Brave disables Web Speech servers by default). Use Edge/Chrome or type your answer.";
        setVoiceNotice(msg);
        showToast(msg, "error");
        return;
      }

      if (code === "not-allowed" || code === "audio-capture") {
        fatalErrorRef.current = true;
        setIsListening(false);
        const msg = "Microphone permission denied or no mic detected.";
        setVoiceNotice(msg);
        showToast(msg, "error");
        return;
      }

      if (code !== "aborted") {
        fatalErrorRef.current = true;
        setIsListening(false);
      }
    };

    recog.onend = () => {
      // Auto-resume on browser silence timeouts unless stopped or blocked
      if (!manualStopRef.current && !fatalErrorRef.current) {
        const committed = (baseAnswerRef.current + finalTextRef.current).trimEnd();
        baseAnswerRef.current = committed ? committed + " " : "";
        finalTextRef.current = "";
        try {
          recog.start();
          return;
        } catch {
          // Fall through to stopped state
        }
      }
      setIsListening(false);
    };

    try {
      recog.start();
      recognitionRef.current = recog;
    } catch {
      setIsListening(false);
      showToast("Could not start microphone dictation.", "error");
    }
  };

  const stopListening = () => {
    manualStopRef.current = true;
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
      {!isListening ? (
        <button type="button" className="pill-btn icon-inline" onClick={startListening}>
          <IconMic size={13} />
          <span>Dictate Answer</span>
        </button>
      ) : (
        <button
          type="button"
          className="pill-btn active icon-inline"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "#fecaca",
          }}
          onClick={stopListening}
        >
          <IconStop size={11} />
          <span>Recording...</span>
        </button>
      )}
      {voiceNotice && (
        <span
          style={{
            fontSize: "11px",
            color: "#fca5a5",
            maxWidth: "360px",
            textAlign: "right",
            lineHeight: "1.4",
          }}
        >
          {voiceNotice}
        </span>
      )}
    </div>
  );
}

export default VoiceInput;
