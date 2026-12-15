import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { BrandLogo } from "../components/Icons";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState(() => (token ? "verifying" : "error"));
  const [message, setMessage] = useState(() =>
    token ? "Verifying your challenger clearance..." : "Missing verification token."
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .verifyEmail(token)
      .then((data) => {
        if (!active) return;
        setStatus("success");
        setMessage(data.message || "Email verified! You can now enter the arena.");
      })
      .catch((err) => {
        if (!active) return;
        setStatus("error");
        setMessage(err.message || "Verification link is invalid or expired.");
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="app-shell auth-wrapper">
      <div className="panel auth-card" style={{ textAlign: "center" }}>
        <div className="auth-hero" style={{ marginBottom: "18px" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "14px" }}>
            <span className="brand-emblem" style={{ width: "44px", height: "44px" }}>
              <BrandLogo size={24} />
            </span>
          </div>
          <span className="auth-kicker">
            {status === "success"
              ? "✓ Clearance Active"
              : status === "error"
              ? "✕ Verification Failed"
              : "Checking Token"}
          </span>
          <h1 className="auth-heading">EMAIL CHECK</h1>
        </div>

        <p
          style={{
            fontSize: "14px",
            lineHeight: "1.6",
            color:
              status === "success"
                ? "var(--success)"
                : status === "error"
                ? "#fca5a5"
                : "var(--text-muted)",
            marginBottom: "24px",
          }}
        >
          {message}
        </p>

        <button className="btn-primary" onClick={() => navigate("/login")}>
          Proceed to Login →
        </button>
      </div>
    </div>
  );
}

export default VerifyEmail;
