import { useCallback, useEffect, useState } from "react";
import client from "../api/client";
import { useAuth } from "../auth/AuthContext";
import useLocalStorage from "../hooks/useLocalStorage";
import { formatLongDate, localDateString } from "../utils/date";
import "./Settings.css";
import PreferencesCard from "../components/PreferencesCard";

const STATUS_TEXT = {
  checking: "Checking...",
  ok: "Connected to the Django server",
  down: "Can't reach the Django server. Is it running?",
};

function Settings() {
  const { username, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");
  const [savedName, setSavedName] = useLocalStorage("growth.displayName", "");
  const [draft, setDraft] = useState(typeof savedName === "string" ? savedName : "");
  const [saved, setSaved] = useState(false);
  const [connection, setConnection] = useState("checking");

  const checkConnection = useCallback(() => {
    setConnection("checking");
    client
      .get("/hello/") // the endpoint from Phase 2b, still useful as a health check
      .then(() => setConnection("ok"))
      .catch(() => setConnection("down"));
  }, []);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  function handleSubmit(event) {
    event.preventDefault();
    setSavedName(draft.trim());
    setSaved(true);
  }

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout(); // on success the app switches to the login page
    } catch (err) {
      setLogoutError(`Could not sign out: ${err.message}`);
    }
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <div>
      <header className="page-header">
        <h1>Settings</h1>
        <p className="muted">Small preferences and a few facts about how the app works.</p>
      </header>

      <div className="settings-stack">
        <PreferencesCard />
        <section className="card">
          <h2 className="settings-title">Account</h2>
          <div className="settings-row">
            <p>
              Signed in as <strong>{username}</strong>
            </p>
            <button className="btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
          {logoutError && <p className="field-error" role="alert">{logoutError}</p>}
        </section>

        <form className="card form-card" onSubmit={handleSubmit}>
          <h2 className="settings-title">Personal</h2>
          <div className="field">
            <label htmlFor="display-name">Your name</label>
            <input
              id="display-name"
              value={draft}
              maxLength={40}
              autoComplete="given-name"
              onChange={(event) => {
                setDraft(event.target.value);
                setSaved(false);
              }}
            />
            <span className="field-hint">
              Shown in the dashboard greeting. Stored in this browser only, so it won't follow
              you to another device.
            </span>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Save
            </button>
            {/* role="status" makes screen readers announce "Saved." when it appears. */}
            <span className="muted" role="status">
              {saved ? "Saved." : ""}
            </span>
          </div>
        </form>

        <section className="card">
          <h2 className="settings-title">Connection</h2>
          <div className="settings-row">
            {/* A dot AND words: color is never the only signal. */}
            <p className="status-line">
              <span className={`status-dot ${connection}`} aria-hidden="true" />
              {STATUS_TEXT[connection]}
            </p>
            <button
              className="btn btn-small"
              onClick={checkConnection}
              disabled={connection === "checking"}
            >
              Check again
            </button>
          </div>
        </section>

        <section className="card">
          <h2 className="settings-title">Your day</h2>
          <p>
            The app treats <strong>{formatLongDate()}</strong> ({localDateString()}) as today,
            using your browser's clock in the <strong>{timeZone}</strong> time zone.
          </p>
          <p className="muted">
            Your browser sends this date to Django whenever you open a day or complete a task.
            That is why a completion counts for the day you actually showed up.
          </p>
        </section>

        <section className="card">
          <h2 className="settings-title">About your data</h2>
          <p className="muted">
            Projects, tasks, completions, and achievements live in the Django database, never in
            the browser. Motivational messages are chosen from a built-in library. Optional
            AI-written messages are switched on or off in the server's <code>.env</code> file,
            because the key must stay on the server.
          </p>
        </section>
      </div>
    </div>
  );
}

export default Settings;