import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { BrandLogo, IconBolt, IconShield } from "../components/Icons";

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
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "14px" }}>
            <span className="brand-emblem" style={{ width: "44px", height: "44px" }}>
              <BrandLogo size={24} />
            </span>
          </div>
          <span className="auth-kicker icon-inline">
            <IconBolt size={12} />
            <span>New Challenger • +30 Starter Credits</span>
          </span>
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

        <button type="submit" className="btn-primary icon-inline" disabled={loading}>
          <IconShield size={14} />
          <span>{loading ? "Forging Profile..." : "Claim Clearance"}</span>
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
