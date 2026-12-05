import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught a critical error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-shell auth-wrapper" style={{ flexDirection: "column" }}>
          <div
            className="panel auth-card"
            style={{ textAlign: "center", border: "1px solid var(--danger)" }}
          >
            <h2 style={{ color: "var(--danger)", marginTop: 0 }}>
              Arena Subsystem Offline
            </h2>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "14px",
                lineHeight: "1.5",
              }}
            >
              A rendering exception was caught and isolated to prevent further
              data loss.
            </p>
            <button
              className="btn-primary"
              style={{ marginTop: "20px" }}
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = "/dashboard";
              }}
            >
              Restart Arena
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;