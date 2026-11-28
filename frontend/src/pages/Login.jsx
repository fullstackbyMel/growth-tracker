import { useEffect, useState } from "react";
import { Sprout } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import "./Login.css";

function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Sign in · Growth Tracker";
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await login(username.trim(), password);
      // Success: this page unmounts as the app switches to the signed-in view.
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) setError("Too many attempts. Wait a minute and try again.");
      else if (status === 400) setError(err.response.data?.detail ?? "Incorrect username or password.");
      else if (status === 403) setError("Your browser session is out of date. Reload the page and try again.");
      else setError(`Could not sign in: ${err.message}`);
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <form className="card form-card login-card" onSubmit={handleSubmit} noValidate>
        <div className="login-brand">
          <Sprout size={28} aria-hidden="true" />
          <h1>Growth Tracker</h1>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            value={username}
            autoComplete="username"
            autoFocus
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}

export default Login;