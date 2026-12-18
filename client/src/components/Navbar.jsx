import { useNavigate, useLocation } from "react-router-dom";
import { BrandLogo, IconBolt } from "./Icons";
import { getToken } from "../services/api";

function Navbar({
  tag = "AI Arena",
  credits = null,
  userRole = "user",
  onBrandClick = null,
  extraAction = null,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = Boolean(getToken());

  const handleBrand = () => {
    if (onBrandClick) {
      onBrandClick();
    } else {
      navigate(isAuthenticated ? "/dashboard" : "/login");
    }
  };

  const navLinkClass = (path) =>
    `nav-btn ${location.pathname === path ? "nav-btn-active" : ""}`;

  return (
    <header className="top-nav">
      <div className="brand" onClick={handleBrand}>
        <span className="brand-emblem">
          <BrandLogo size={24} />
        </span>
        <div className="brand-text">
          <span className="brand-name">BOSSFIGHT</span>
          <span className="brand-tag">{tag}</span>
        </div>
      </div>

      <nav className="nav-actions">
        {isAuthenticated ? (
          <>
            <div className="nav-links">
              <button
                type="button"
                className={navLinkClass("/dashboard")}
                onClick={() => navigate("/dashboard")}
              >
                Arena
              </button>
              <button
                type="button"
                className={navLinkClass("/study")}
                onClick={() => navigate("/study")}
              >
                Study Codex
              </button>
              <button
                type="button"
                className={navLinkClass("/history")}
                onClick={() => navigate("/history")}
              >
                Battle Log
              </button>
              <button
                type="button"
                className={navLinkClass("/profile")}
                onClick={() => navigate("/profile")}
              >
                Profile
              </button>
              <button
                type="button"
                className={navLinkClass("/guide")}
                onClick={() => navigate("/guide")}
              >
                Guide
              </button>
              {userRole === "admin" && (
                <button
                  type="button"
                  className={navLinkClass("/admin")}
                  onClick={() => navigate("/admin")}
                >
                  Command
                </button>
              )}
            </div>

            {extraAction}

            {credits !== null && (
              <button
                type="button"
                className="credit-badge"
                onClick={() => navigate("/profile")}
                title="View credits & recharge packs"
              >
                <IconBolt size={13} />
                <span>{credits} Credits</span>
              </button>
            )}

            <button
              type="button"
              className="nav-btn nav-btn-danger"
              onClick={() => {
                localStorage.removeItem("token");
                navigate("/login");
              }}
            >
              Logout
            </button>
          </>
        ) : (
          <div className="nav-links">
            <button
              type="button"
              className={navLinkClass("/guide")}
              onClick={() => navigate("/guide")}
            >
              Guide
            </button>
            <button
              type="button"
              className={navLinkClass("/signup")}
              onClick={() => navigate("/signup")}
            >
              Sign Up
            </button>
            <button
              type="button"
              className={navLinkClass("/login")}
              onClick={() => navigate("/login")}
            >
              Login
            </button>
          </div>
        )}
      </nav>
    </header>
  );
}

export default Navbar;
