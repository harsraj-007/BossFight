import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleLogin = async (e) => {
    e?.preventDefault();
    if (!email || !password) {
      return showToast("Please enter both email and password.", "error");
    }
    setLoading(true);
    setNeedsVerification(false);
    try {
      const data = await api.login({ email, password });
      localStorage.setItem("token", data.token);
      showToast("Clearance accepted. Entering the Arena.", "success");
      navigate("/dashboard");
    } catch (error) {
      if (error.status === 403 && error.data?.requiresVerification) {
        setNeedsVerification(true);
      }
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) {
      return showToast("Enter your email first.", "error");
    }
    setLoading(true);
    try {
      const data = await api.resendVerification(email);
      showToast(data.message, "info");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e?.preventDefault();
    if (!email.trim()) {
      return showToast("Enter your player email first.", "error");
    }
    setLoading(true);
    try {
      const data = await api.forgotPassword(email);
      showToast(data.message, "info");
      setForgotMode(false);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell auth-wrapper">
      <form
        className="panel auth-card"
        onSubmit={forgotMode ? handleForgotPassword : handleLogin}
      >
        <div className="auth-hero">
          <span className="auth-kicker">
            {forgotMode ? "🔐 Recovery Terminal" : "⚔️ Insert Coin • Player Gate"}
          </span>
          <h1 className="auth-heading">BOSSFIGHT</h1>
          <p className="auth-sub">
            {forgotMode
              ? "Enter your email to receive a passcode reset link."
              : "Interviews are the final boss. Step into the arena."}
          </p>
        </div>

        <div className="field-group">
          <label className="field-label">Player Email</label>
          <input
            className="input"
            type="email"
            placeholder="challenger@domain.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        {!forgotMode && (
          <div className="field-group">
            <label className="field-label">Passcode</label>
            <input
              className="input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading
            ? "Processing..."
            : forgotMode
            ? "📧 Send Reset Link"
            : "▶ Press Start"}
        </button>

        {needsVerification && (
          <button
            type="button"
            className="btn-secondary"
            style={{ width: "100%", marginTop: "12px" }}
            disabled={loading}
            onClick={handleResendVerification}
          >
            📧 Resend Verification Email
          </button>
        )}

        <div className="auth-footer">
          <button
            type="button"
            className="nav-btn"
            style={{ border: "none", padding: 0, marginBottom: "10px" }}
            onClick={() => setForgotMode((prev) => !prev)}
          >
            {forgotMode ? "← Back to Login" : "Forgot Passcode?"}
          </button>
          <div>
            New challenger? <Link to="/signup">Create Player Profile</Link> •{" "}
            <Link to="/guide">Field Guide</Link>
          </div>
        </div>
      </form>
    </div>
  );
}

export default Login;
