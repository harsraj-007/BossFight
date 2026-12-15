import { useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { BrandLogo, IconLock } from "../components/Icons";

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!token) {
      return showToast("Invalid or missing reset token.", "error");
    }
    if (password.length < 8) {
      return showToast("Passcode must be at least 8 characters.", "error");
    }
    if (password !== confirmPassword) {
      return showToast("Passcodes do not match.", "error");
    }

    setLoading(true);
    try {
      const data = await api.resetPassword({ token, password });
      showToast(data.message || "Passcode updated. Please log in.", "success");
      navigate("/login");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell auth-wrapper">
      <form className="panel auth-card" onSubmit={handleSubmit}>
        <div className="auth-hero">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "14px" }}>
            <span className="brand-emblem" style={{ width: "44px", height: "44px" }}>
              <BrandLogo size={24} />
            </span>
          </div>
          <span className="auth-kicker icon-inline">
            <IconLock size={12} />
            <span>Security Override</span>
          </span>
          <h1 className="auth-heading">NEW PASSCODE</h1>
          <p className="auth-sub">Set a new 8+ character passcode for your account.</p>
        </div>

        <div className="field-group">
          <label className="field-label">New Passcode</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Confirm Passcode</label>
          <input
            className="input"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Updating..." : "Save New Passcode"}
        </button>

        <div className="auth-footer">
          <Link to="/login">← Back to Login</Link>
        </div>
      </form>
    </div>
  );
}

export default ResetPassword;
