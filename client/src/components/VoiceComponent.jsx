import { useState, useEffect, useRef } from "react";

function VoiceInput({ currentAnswer = "", onTranscript }) {
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef(null);
    const baseAnswerRef = useRef("");

    useEffect(() => {
        return () => {
            if (recognitionRef.current) recognitionRef.current.stop();
        };
    }, []);

    const startListening = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) return alert("Speech Recognition is not supported in this browser.");

        baseAnswerRef.current = currentAnswer ? currentAnswer.trim() + " " : "";
        const recog = new SpeechRecognition();
        recog.continuous = true;
        recog.interimResults = true;
        recog.lang = "en-US";

        recog.onstart = () => setIsListening(true);
        recog.onresult = (event) => {
            let spokenTranscript = "";
            for (let i = 0; i < event.results.length; i++) {
                spokenTranscript += event.results[i][0].transcript;
            }
            onTranscript(baseAnswerRef.current + spokenTranscript);
        };
        recog.onerror = () => setIsListening(false);
        recog.onend = () => setIsListening(false);

        recog.start();
        recognitionRef.current = recog;
    };

    const stopListening = () => {
        if (recognitionRef.current) recognitionRef.current.stop();
    };

    return (
        <div>
            {!isListening ? (
                <button type="button" className="pill-btn" onClick={startListening}>
                    🎤 Dictate Answer
                </button>
            ) : (
                <button type="button" className="pill-btn active" style={{ backgroundColor: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={stopListening}>
                    🛑 Recording...
                </button>
            )}
        </div>
    );
}

export default VoiceInput;