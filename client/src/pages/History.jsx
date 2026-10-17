import { useEffect, useState } from "react";
import BASE_URL, { authHeaders } from "../services/api";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";

function History() {
  const [history, setHistory] = useState([]);
  
  // New state to track which specific interview is being cloned
  const [loadingId, setLoadingId] = useState(null); 
  
  const navigate = useNavigate();

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const response = await fetch(`${BASE_URL}/history`, {
        headers: authHeaders(),
      });
      const data = await response.json();
      setHistory(data);
    } catch (error) {
      console.error("Failed to fetch history", error);
    }
  };

  const handleRetake = async (originalInterviewId) => {
    setLoadingId(originalInterviewId); // Disable the specific button being clicked
    
    try {
        const response = await fetch(`${BASE_URL}/retake-interview`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ originalInterviewId })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            // Navigate to dashboard and quietly pass the data through React Router state!
            navigate("/dashboard", { state: { 
                questions: data.questions, 
                interviewId: data.interviewId,
                credits: data.credits 
            }});
        } else {
            alert(data.error);
        }
    } catch (error) {
        alert("Failed to start retake.");
    } finally {
        setLoadingId(null); // Re-enable the button if it fails
    }
  };

  return (
    <div>
      <h1>Interview History</h1>
      {history.map((item) => (
        <div
          key={item._id}
          style={{
            border: "1px solid gray",
            padding: "20px",
            marginBottom: "20px",
          }}
        >
          {/* THE RETAKE BUTTON */}
          <button 
              onClick={() => handleRetake(item._id)}
              disabled={loadingId === item._id}
              style={{
                  float: "right",
                  padding: "10px 15px",
                  backgroundColor: loadingId === item._id ? "#ccc" : "#007bff",
                  color: "white",
                  border: "none",
                  borderRadius: "5px",
                  cursor: loadingId === item._id ? "not-allowed" : "pointer",
                  fontWeight: "bold"
              }}
          >
              {loadingId === item._id ? "Setting up..." : "🔁 Retake Interview"}
          </button>

          <h2>Role: {item.role}</h2>
          <p>Date: {new Date(item.createdAt).toLocaleString()}</p>
          <p><b>Difficulty: </b>{item.difficulty}</p>
          <p><b>Experience: </b>{item.experience}</p>
          <p><b>Target Company: </b>{item.company}</p>

          <h3>Questions & Answers</h3>
          {item.questions.map((question, index) => (
            <div key={index} style={{ marginBottom: "20px" }}>
              <b>Question {index + 1}:</b>
              <p>{question}</p>
              <b>Your Answer:</b>
              <p>{item.answers[index] || "No answer"}</p>
            </div>
          ))}

          <h3>Overall Feedback</h3>
          <ReactMarkdown>{item.overallFeedback}</ReactMarkdown>
        </div>
      ))}
    </div>
  );
}

export default History;