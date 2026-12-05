import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import InterviewSetup from "../components/InterviewSetup";
import InterviewSession from "../components/InterviewSession";

function Dashboard() {
  const [role, setRole] = useState("");
  const [difficulty, setDifficulty] = useState("Medium");
  const [experience, setExperience] = useState("0-1 Years");
  const [company, setCompany] = useState("General");
  const [resumeFile, setResumeFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [questions, setQuestions] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [interviewId, setInterviewId] = useState("");
  const [overallFeedback, setOverallFeedback] = useState("");
  const [evaluationReport, setEvaluationReport] = useState(null);
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [credits, setCredits] = useState(0);
  const [loading, setLoading] = useState(false);
  const [focusCategories, setFocusCategories] = useState([]);
  const [bankStats, setBankStats] = useState(null);

  const [userRole, setUserRole] = useState("user");
  const [creditRequestPending, setCreditRequestPending] = useState(false);
  const [questionBlueprints, setQuestionBlueprints] = useState([]);

  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [answers, setAnswers] = useState(() => {
    const savedAnswers = localStorage.getItem("interviewDraft");
    return savedAnswers ? JSON.parse(savedAnswers) : {};
  });

  useEffect(() => {
    fetchCredits();
    api
      .getBankStats()
      .then((stats) => setBankStats(stats))
      .catch(() => {});

    const savedInterviewId = localStorage.getItem("activeInterviewId");
    if (savedInterviewId && !location.state?.questions) {
      api
        .getInterview(savedInterviewId)
        .then((data) => {
          if (data && data.questions?.length && !data.evaluationReport) {
            setQuestions(data.questions);
            setQuestionBlueprints(data.questionBlueprints || []);
            setInterviewId(data._id);
            if (data.role) setRole(data.role);
            if (data.difficulty) setDifficulty(data.difficulty);
            if (data.experience) setExperience(data.experience);
            if (data.company) setCompany(data.company);
            showToast("Restored active interview session.", "info");
          } else {
            localStorage.removeItem("activeInterviewId");
          }
        })
        .catch(() => localStorage.removeItem("activeInterviewId"));
    }
  }, []);

  useEffect(() => {
    if (Object.keys(answers).length > 0) {
      localStorage.setItem("interviewDraft", JSON.stringify(answers));
    }
  }, [answers]);

  useEffect(() => {
    if (location.state && location.state.questions) {
      setQuestions(location.state.questions);
      setQuestionBlueprints(location.state.questionBlueprints || []);
      setInterviewId(location.state.interviewId);
      setCredits(location.state.credits);
      if (location.state.role) setRole(location.state.role);
      setCurrentQuestion(0);
      setAnswers({});
      setOverallFeedback("");
      setEvaluationReport(null);
      setFallbackNotice(null);
      localStorage.removeItem("interviewDraft");
      localStorage.setItem("activeInterviewId", location.state.interviewId);
    }
  }, [location.state]);

  const resetToLoadout = () => {
    setQuestions([]);
    setQuestionBlueprints([]);
    setInterviewId("");
    setCurrentQuestion(0);
    setAnswers({});
    setOverallFeedback("");
    setEvaluationReport(null);
    setFallbackNotice(null);
    localStorage.removeItem("interviewDraft");
    localStorage.removeItem("activeInterviewId");
  };

  const handlePracticeWeakAreas = (recommendedCategories) => {
    resetToLoadout();
    setFocusCategories(recommendedCategories || []);
  };

  const generateQuestions = async () => {
    if (!role.trim()) {
      return showToast("Please enter a target role first.", "error");
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("role", role);
      formData.append("difficulty", difficulty);
      formData.append("experience", experience);
      formData.append("company", company);
      formData.append("jobDescription", jobDescription);
      formData.append("focusCategories", JSON.stringify(focusCategories));

      if (resumeFile) {
        formData.append("resumeFile", resumeFile);
      }

      const data = await api.generateQuestions(formData);

      setQuestions(data.questions);
      setQuestionBlueprints(data.questionBlueprints || []);
      setInterviewId(data.interviewId);
      setCredits(data.credits);
      setFallbackNotice(data.fallbackNotice || null);
      setCurrentQuestion(0);
      setAnswers({});
      setOverallFeedback("");
      setEvaluationReport(null);
      localStorage.removeItem("interviewDraft");
      localStorage.setItem("activeInterviewId", data.interviewId);
      showToast("Arena Initialized.", "success");
    } catch (error) {
      console.error(error);
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchCredits = async () => {
    try {
      const data = await api.getCredits();
      setCredits(data.credits);
      if (data.role) setUserRole(data.role);
      setCreditRequestPending(Boolean(data.creditRequestPending));
    } catch (error) {
      console.error("Failed to fetch credits", error);
    }
  };

  const requestCredits = async () => {
    try {
      await api.requestCredits();
      setCreditRequestPending(true);
      showToast("Credit request sent to Admin Command Center.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const submitInterview = async () => {
    if (loading) return;
    setLoading(true);
    setOverallFeedback("");
    setEvaluationReport(null);

    const responses = questions.map((question, index) => ({
      question,
      answer: answers[index] || "",
    }));

    try {
      const data = await api.evaluateInterview({
        role,
        responses,
        interviewId,
      });

      // Only clear saved draft AFTER grading succeeds
      localStorage.removeItem("interviewDraft");
      localStorage.removeItem("activeInterviewId");

      setOverallFeedback(data.overallFeedback || "");
      setEvaluationReport(data.evaluationReport || null);
      showToast("Evaluation complete.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand" onClick={resetToLoadout}>
          <span>⚔️ BossFight</span>
          <span className="brand-tag">AI Arena</span>
        </div>

        <nav className="nav-actions">
          <span className="credit-badge">⚡ {credits} Credits</span>
          {questions.length > 0 && (
            <button className="nav-btn" onClick={resetToLoadout}>
              New Match
            </button>
          )}
          <button className="nav-btn" onClick={() => navigate("/history")}>
            History
          </button>
          {userRole === "admin" && (
            <button className="nav-btn" onClick={() => navigate("/admin")}>
              Admin
            </button>
          )}
          <button
            className="nav-btn nav-btn-danger"
            onClick={() => {
              localStorage.removeItem("token");
              navigate("/login");
            }}
          >
            Logout
          </button>
        </nav>
      </header>

      {questions.length === 0 ? (
        <InterviewSetup
          credits={credits}
          role={role}
          setRole={setRole}
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          experience={experience}
          setExperience={setExperience}
          company={company}
          setCompany={setCompany}
          resumeFile={resumeFile}
          setResumeFile={setResumeFile}
          jobDescription={jobDescription}
          setJobDescription={setJobDescription}
          generateQuestions={generateQuestions}
          loading={loading}
          focusCategories={focusCategories}
          setFocusCategories={setFocusCategories}
          creditRequestPending={creditRequestPending}
          requestCredits={requestCredits}
          bankStats={bankStats}
        />
      ) : (
        <InterviewSession
          questions={questions}
          questionBlueprints={questionBlueprints}
          currentQuestion={currentQuestion}
          setCurrentQuestion={setCurrentQuestion}
          answers={answers}
          setAnswers={setAnswers}
          submitInterview={submitInterview}
          overallFeedback={overallFeedback}
          report={evaluationReport}
          fallbackNotice={fallbackNotice}
          onPracticeWeakAreas={handlePracticeWeakAreas}
          loading={loading}
        />
      )}
    </div>
  );
}

export default Dashboard;