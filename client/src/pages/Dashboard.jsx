import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import BASE_URL, { authHeaders } from "../services/api";
import ReactMarkdown from "react-markdown";
import QuestionCard from "../components/QuestionCard";
import Timer from "../components/Timer";
import InterviewSetup from "../components/InterviewSetup";
import InterviewSession from "../components/InterviewSession";

function Dashboard() {
  const [role, setRole] = useState("");
  const [difficulty, setDifficulty] = useState("Medium");
  const [experience, setExperience] = useState("0-1 Years");
  const [company, setCompany] = useState("General");
  const [questions, setQuestions] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [interviewId, setInterviewId] = useState("");
  const [overallFeedback, setOverallFeedback] = useState("");
  const [credits, setCredits] = useState(0);
  
  // 1. Loading State for double-click protection
  const [loading, setLoading] = useState(false); 

  // 2. Initialize from local storage to survive page refreshes
  const [answers, setAnswers] = useState(() => {
      const savedAnswers = localStorage.getItem("interviewDraft");
      return savedAnswers ? JSON.parse(savedAnswers) : {};
  });

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { fetchCredits(); }, []);

  // 3. Auto-save whenever the user types a new character
  useEffect(() => {
      if (Object.keys(answers).length > 0) {
          localStorage.setItem("interviewDraft", JSON.stringify(answers));
      }
  }, [answers]);

  // 4. Listen for the "Retake Interview" data from the History page
  useEffect(() => { 
      if (location.state && location.state.questions) {
          setQuestions(location.state.questions);
          setInterviewId(location.state.interviewId);
          setCredits(location.state.credits);
      }
  }, [location.state]);

  const generateQuestions = async () => {
      setLoading(true); 
      try {
          // FIXED: Added backticks here
          const response = await fetch(`${BASE_URL}/generate-questions`, {
              method: "POST",
              headers: authHeaders(),
              body: JSON.stringify({ role, difficulty, experience, company }),
          });

          const data = await response.json();

          if (data.questions) {
              setQuestions(data.questions);
              setInterviewId(data.interviewId);
              setCredits(data.credits);
          } else {
              alert(data.error || "Something went wrong");
          }
      } catch (error) {
          console.error(error);
          alert("Failed to generate questions. Please try again.");
      } finally {
          setLoading(false); 
      }
  };

  const fetchCredits = async () => {
      try {
          // FIXED: Added backticks here
          const response = await fetch(`${BASE_URL}/credits`, { headers: authHeaders() });
          const data = await response.json();
          setCredits(data.credits);
      } catch (error) {
          console.error("Failed to fetch credits", error);
      }
  };

  const submitInterview = async () => {
      setLoading(true); 
      setOverallFeedback(""); 

      const responses = questions.map((question, index) => ({
          question,
          answer: answers[index] || "No answer provided.",
      }));

      try {
          // Clear the draft once submitted
          localStorage.removeItem("interviewDraft"); 

          // FIXED: Added backticks here
          const response = await fetch(`${BASE_URL}/evaluate-interview`, {
              method: "POST",
              headers: authHeaders(),
              body: JSON.stringify({ role, responses, interviewId }),
          });

          if (!response.ok) throw new Error("Evaluation failed");

          // The Stream Reader Magic
          const reader = response.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let done = false;

          while (!done) {
              const { value, done: readerDone } = await reader.read();
              done = readerDone;
              
              if (value) {
                  // Decode the chunk and append it to your state to create the "typing" effect
                  const chunk = decoder.decode(value, { stream: true });
                  setOverallFeedback((prev) => prev + chunk);
              }
          }
      } catch (error) {
          console.error(error);
          alert("Failed to submit interview.");
      } finally {
          setLoading(false); 
      }
  };

  return (
    <div>
      <InterviewSetup
          credits={credits}
          role={role} setRole={setRole}
          difficulty={difficulty} setDifficulty={setDifficulty}
          experience={experience} setExperience={setExperience}
          company={company} setCompany={setCompany}
          generateQuestions={generateQuestions}
          loading={loading}  
      />

      <InterviewSession
          questions={questions}
          currentQuestion={currentQuestion} setCurrentQuestion={setCurrentQuestion}
          answers={answers} setAnswers={setAnswers}
          submitInterview={submitInterview}
          overallFeedback={overallFeedback}
          loading={loading} 
      />
      
      <div style={{ marginTop: "30px", display: "flex", gap: "10px" }}>
          <button onClick={() => navigate("/history")}>View History</button>  
          <button 
            style={{ backgroundColor: "#dc3545", color: "white", border: "none", padding: "10px 15px", borderRadius: "5px", cursor: "pointer" }}
            onClick={() => { localStorage.removeItem("token"); navigate("/login"); }}
          >
            Logout
          </button>    
      </div>
    </div>
  );
}

export default Dashboard;