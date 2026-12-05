import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleLogin = async () => {
    if (!email || !password) {
      return showToast("Please enter both email and password.", "error");
    }
    setLoading(true);
    try {
      const data = await api.login({ email, password });
      localStorage.setItem("token", data.token);
      showToast("Clearance accepted. Welcome back.", "success");
      navigate("/dashboard");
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
            ⚔️ BossFight Access
          </h2>
        </div>

        <div className="field-group">
          <label className="field-label">Operative Email</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label">Passcode</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="btn-primary" onClick={handleLogin} disabled={loading}>
          {loading ? "Authenticating..." : "Initialize"}
        </button>

        <div className="auth-footer">
          Unregistered? <Link to="/signup">Request Access</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;