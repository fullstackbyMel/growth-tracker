import { Component } from "react";

// Error boundaries must be class components: React has no hook for this yet.
class ErrorBoundary extends Component {
  state = { failed: false };

  // React calls this when a child throws while rendering.
  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // The real details still go to the console for debugging.
    console.error("A page crashed:", error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card error-card" role="alert">
          <h2>Something went wrong on this page</h2>
          <p className="muted">
            Your data is safe, because it lives in the database. Try reloading, or head back
            to the dashboard.
          </p>
          <div className="form-actions">
            <button className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            {/* A plain link (not React Router) forces a clean start. */}
            <a className="btn" href="/">
              Go to dashboard
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;