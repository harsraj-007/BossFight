import { Navigate } from "react-router-dom";

const isTokenUsable = (token) => {
  if (!token || token === "undefined" || token === "null") return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));
    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return Boolean(payload.userId);
  } catch {
    return false;
  }
};

function ProtectedRoute({ children }) {
  const token = localStorage.getItem("token");

  if (!isTokenUsable(token)) {
    localStorage.removeItem("token");
    return <Navigate to="/login" replace />;
  }

  return children;
}

export default ProtectedRoute;
