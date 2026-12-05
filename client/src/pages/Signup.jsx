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

  const handleSignup = async () => {
    if (!name || !email || !password) {
      return showToast("Please fill in all operative details.", "error");
    }

    setLoading(true);
    try {
      await api.signup({ name, email, password });
      showToast("Clearance granted. Please initialize login.", "success");
      navigate("/login");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell auth-wrapper">
      <div className="panel auth-card">
        <div
          className="panel-header"
          style={{ textAlign: "center", borderBottom: "none" }}
        >
          <h2
            className="panel-title"
            style={{ fontSize: "16px", color: "var(--text-main)" }}
          >
            ⚔️ BossFight Registration
          </h2>
        </div>

        <div className="field-group">
          <label className="field-label">Operative Designation (Name)</label>
          <input
            className="input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. John Doe"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Operative Email</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="john@example.com"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Passcode</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <button className="btn-primary" onClick={handleSignup} disabled={loading}>
          {loading ? "Registering..." : "Request Clearance"}
        </button>

        <div className="auth-footer">
          Already authorized? <Link to="/login">Initialize Login</Link>
        </div>
      </div>
    </div>
  );
}

export default Signup;