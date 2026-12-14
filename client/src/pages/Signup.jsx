import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";

function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSignup = async (e) => {
    e?.preventDefault();
    if (!name || !email || !password) {
      return showToast("Please fill in all challenger details.", "error");
    }

    setLoading(true);
    try {
      const data = await api.signup({ name, email, password });
      showToast(
        data.message || "Player profile forged. Check your email to verify.",
        "success"
      );
      navigate("/login");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell auth-wrapper">
      <form className="panel auth-card" onSubmit={handleSignup}>
        <div className="auth-hero">
          <span className="auth-kicker">🛡️ New Challenger • +30 ⚡ Starter</span>
          <h1 className="auth-heading">JOIN ARENA</h1>
          <p className="auth-sub">Create your profile to unlock AI boss encounters.</p>
        </div>

        <div className="field-group">
          <label className="field-label">Challenger Name</label>
          <input
            className="input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Alex Mercer"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Player Email</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@example.com"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Passcode (8+ chars)</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Forging Profile..." : "⚔️ Claim Clearance"}
        </button>

        <div className="auth-footer">
          Already registered? <Link to="/login">Press Start</Link> •{" "}
          <Link to="/guide">Field Guide</Link>
        </div>
      </form>
    </div>
  );
}

export default Signup;
