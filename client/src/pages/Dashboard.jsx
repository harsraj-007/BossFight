import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import InterviewSetup from "../components/InterviewSetup";
import InterviewSession from "../components/InterviewSession";

function Dashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const initialMatch = location.state?.questions ? location.state : null;

  const [role, setRole] = useState(() => initialMatch?.role || "");
  const [difficulty, setDifficulty] = useState(
    () => initialMatch?.difficulty || "Medium"
  );
  const [experience, setExperience] = useState(
    () => initialMatch?.experience || "0-1 Years"
  );
  const [company, setCompany] = useState(
    () => initialMatch?.company || "General"
  );
  const [resumeFile, setResumeFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [questions, setQuestions] = useState(
    () => initialMatch?.questions || []
  );
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [interviewId, setInterviewId] = useState(
    () => initialMatch?.interviewId || ""
  );
  const [overallFeedback, setOverallFeedback] = useState("");
  const [evaluationReport, setEvaluationReport] = useState(null);
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [credits, setCredits] = useState(() => initialMatch?.credits ?? 0);
  const [loading, setLoading] = useState(false);
  const [focusCategories, setFocusCategories] = useState([]);
  const [bankStats, setBankStats] = useState(null);

  const [userRole, setUserRole] = useState("user");
  const [creditRequestPending, setCreditRequestPending] = useState(false);
  const [questionBlueprints, setQuestionBlueprints] = useState(
    () => initialMatch?.questionBlueprints || []
  );

  const [answers, setAnswers] = useState(() => {
    if (initialMatch) return {};
    const savedAnswers = localStorage.getItem("interviewDraft");
    return savedAnswers ? JSON.parse(savedAnswers) : {};
  });

  useEffect(() => {
    api
      .getCredits()
      .then((data) => {
        setCredits(data.credits);
        if (data.role) setUserRole(data.role);
        setCreditRequestPending(Boolean(data.creditRequestPending));
      })
      .catch((error) => console.error("Failed to fetch credits", error));

    api
      .getBankStats()
      .then((stats) => setBankStats(stats))
      .catch(() => {});

    if (location.state?.questions && location.state?.interviewId) {
      localStorage.removeItem("interviewDraft");
      localStorage.setItem("activeInterviewId", location.state.interviewId);
      return;
    }

    const savedInterviewId = localStorage.getItem("activeInterviewId");
    if (savedInterviewId) {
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
            showToast("Resumed active boss encounter.", "info");
          } else {
            localStorage.removeItem("activeInterviewId");
          }
        })
        .catch(() => localStorage.removeItem("activeInterviewId"));
    }
  }, [location.state, showToast]);

  useEffect(() => {
    if (Object.keys(answers).length > 0) {
      localStorage.setItem("interviewDraft", JSON.stringify(answers));
    }
  }, [answers]);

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
    if (location.state) {
      navigate("/dashboard", { replace: true, state: null });
    }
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
      showToast("Boss summoned. Fight begins!", "success");
    } catch (error) {
      console.error(error);
      showToast(error.message, "error");
    } finally {
      setLoading(false);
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

      localStorage.removeItem("interviewDraft");
      localStorage.removeItem("activeInterviewId");
      if (location.state) {
        navigate("/dashboard", { replace: true, state: null });
      }

      setOverallFeedback(data.overallFeedback || "");
      setEvaluationReport(data.evaluationReport || null);
      showToast("Battle evaluated. Scoreboard ready!", "success");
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
          <span className="brand-emblem">⚔️</span>
          <div className="brand-text">
            <span className="brand-name">BOSSFIGHT</span>
            <span className="brand-tag">AI Arena</span>
          </div>
        </div>

        <nav className="nav-actions">
          <span className="credit-badge">⚡ {credits} Credits</span>
          {questions.length > 0 && (
            <button className="nav-btn" onClick={resetToLoadout}>
              New Fight
            </button>
          )}
          <button className="nav-btn" onClick={() => navigate("/guide")}>
            Guide
          </button>
          <button className="nav-btn" onClick={() => navigate("/profile")}>
            Profile
          </button>
          <button className="nav-btn" onClick={() => navigate("/history")}>
            Battle Log
          </button>
          {userRole === "admin" && (
            <button className="nav-btn" onClick={() => navigate("/admin")}>
              Command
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
          role={role}
          company={company}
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
