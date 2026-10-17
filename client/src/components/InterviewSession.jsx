import { useEffect, useState } from "react";
import Timer from "./Timer";
import QuestionCard from "./QuestionCard";
import InterviewFeedback from "./InterviewFeedback";

function InterviewSession({
    questions,
    currentQuestion,
    setCurrentQuestion,
    answers,
    setAnswers,
    submitInterview,
    overallFeedback,
    loading 
}) {
    const [hasStarted, setHasStarted] = useState(false);
    const [isViolatingFullscreen, setIsViolatingFullscreen] = useState(false);

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.hidden && hasStarted && !overallFeedback) {
                alert("🚨 WARNING: Tab switching detected! In a real interview, this would be flagged.");
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
    }, [hasStarted, overallFeedback]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && hasStarted && !overallFeedback) {
                setIsViolatingFullscreen(true); 
            } else {
                setIsViolatingFullscreen(false); 
            }
        };

        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
    }, [hasStarted, overallFeedback]);

    useEffect(() => {
        if (overallFeedback && document.fullscreenElement) {
            document.exitFullscreen().catch(err => console.log(err));
        }
    }, [overallFeedback]);

    const startSecureInterview = () => {
        setHasStarted(true);
        const elem = document.documentElement; 
        if (elem.requestFullscreen) {
            elem.requestFullscreen().catch(err => console.log("Failed to enter full screen:", err));
        }
    };

    const returnToFullscreen = () => {
        const elem = document.documentElement; 
        if (elem.requestFullscreen) {
            elem.requestFullscreen().catch(err => console.log("Failed to enter full screen:", err));
        }
    };

    if (questions.length === 0) return null;

    if (!hasStarted && !overallFeedback) {
        return (
            <div style={{ textAlign: "center", marginTop: "50px", padding: "40px", border: "2px solid red", borderRadius: "8px" }}>
                <h2>🔒 Ready to Begin?</h2>
                <p>This is a proctored environment. Once you start, you must remain in full screen. Tab switching is monitored.</p>
                <button 
                    onClick={startSecureInterview} 
                    style={{ padding: "15px 30px", fontSize: "18px", backgroundColor: "red", color: "white", cursor: "pointer", border: "none", borderRadius: "5px", fontWeight: "bold", marginTop: "20px" }}
                >
                    Enter Secure Mode & Start Timer
                </button>
            </div>
        );
    }

    return (
        <>
            {/* 1. THE FIX: The timer is now always rendered here, so it never unmounts or resets! */}
            {!overallFeedback && (
                <Timer initialTime={20 * 60} onTimeUp={submitInterview} />
            )}

            {/* 2. Conditionally show EITHER the Penalty Box OR the Interview Content */}
            {isViolatingFullscreen ? (
                
                <div style={{ textAlign: "center", marginTop: "50px", padding: "40px", border: "2px solid orange", borderRadius: "8px", backgroundColor: "#fff3cd" }}>
                    <h2 style={{ color: "#856404", marginBottom: "15px" }}>🚨 Focus Mode Exited</h2>
                    <p style={{ color: "#856404", marginBottom: "25px" }}>
                        Your timer is still running in the background, but your progress is currently hidden. <br/>
                        You must return to full screen to continue, or you may submit your interview early.
                    </p>
                    
                    <div style={{ display: "flex", justifyContent: "center", gap: "20px" }}>
                        <button 
                            onClick={returnToFullscreen} 
                            style={{ padding: "12px 25px", fontSize: "16px", backgroundColor: "#28a745", color: "white", cursor: "pointer", border: "none", borderRadius: "5px", fontWeight: "bold" }}
                        >
                            Resume Interview
                        </button>

                        <button 
                            onClick={submitInterview}
                            disabled={loading}
                            style={{ padding: "12px 25px", fontSize: "16px", backgroundColor: "#dc3545", color: "white", cursor: loading ? "not-allowed" : "pointer", border: "none", borderRadius: "5px", fontWeight: "bold" }}
                        >
                            {loading ? "Submitting..." : "Submit & Exit Early"}
                        </button>
                    </div>
                </div>

            ) : (

                /* 3. The normal interview questions are hidden when violating fullscreen */
                <>
                    {!overallFeedback && (
                        <QuestionCard
                            question={questions[currentQuestion]}
                            index={currentQuestion}
                            answer={answers[currentQuestion] || ""}
                            setAnswer={(text) =>
                                setAnswers(prev => ({
                                    ...prev,
                                    [currentQuestion]: text
                                }))
                            }
                        />
                    )}

                    {!overallFeedback && (
                        currentQuestion < questions.length - 1 ? (
                            <button 
                                onClick={() => setCurrentQuestion(currentQuestion + 1)}
                                style={{ padding: "10px 20px", marginTop: "20px", cursor: "pointer" }}
                            >
                                Next →
                            </button>
                        ) : (
                            <button
                                onClick={submitInterview}
                                disabled={loading}
                                style={{ padding: "10px 20px", marginTop: "20px", cursor: loading ? "not-allowed" : "pointer" }}
                            >
                                {loading ? "Generating Evaluation..." : "Finish Interview"}
                            </button>
                        )
                    )}
                </>

            )}

            <InterviewFeedback feedback={overallFeedback} />
        </>
    );
}

export default InterviewSession;