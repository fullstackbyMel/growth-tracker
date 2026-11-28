import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { getAchievements } from "../api/tracker";
import { formatTimestampDate, localDateString } from "../utils/date";
import ProgressBar from "../components/ProgressBar";
import "./Achievements.css";

// // date_earned is a full timestamp (UTC); new Date() shows it in YOUR local time.
// function formatTimestampDate(iso) {
//   return new Date(iso).toLocaleDateString(undefined, {
//     month: "short",
//     day: "numeric",
//     year: "numeric",
//   });
// }

function Achievements() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getAchievements(localDateString())
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  if (error)
    return <p className="state-message error">Could not load achievements: {error}</p>;
  if (!data) return <p className="state-message">Loading...</p>;

  const { stats, earned, locked } = data;

  return (
    <div>
      <header className="page-header">
        <h1>Achievements</h1>
        <p className="muted">Earned from real progress, never just for opening the app.</p>
      </header>

      <section className="achievement-stats">
        <div className="card">
          <p className="stat-label">Tasks completed</p>
          <p className="stat-value">{stats.tasks_completed}</p>
        </div>
        <div className="card">
          <p className="stat-label">Current streak</p>
          <p className="stat-value">
            {stats.current_streak} {stats.current_streak === 1 ? "day" : "days"}
          </p>
        </div>
      </section>

      <h2 className="section-title">Earned ({earned.length})</h2>
      {earned.length === 0 ? (
        <div className="card empty-state">
          <p>🌱 Nothing yet. Complete your first task to earn your first achievement.</p>
        </div>
      ) : (
        <ul className="achievement-grid">
          {earned.map((a) => (
            <li className="card achievement" key={a.id}>
              <span className="achievement-icon" aria-hidden="true">{a.icon}</span>
              <div>
                <h3>{a.title}</h3>
                {a.description && <p className="muted">{a.description}</p>}
                <p className="muted achievement-meta">
                  Earned {formatTimestampDate(a.date_earned)}
                  {a.project_title && ` · ${a.project_title}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {locked.length > 0 && (
        <>
          <h2 className="section-title">Still to earn</h2>
          <ul className="achievement-grid">
            {locked.map((item) => (
              <li className="card achievement locked" key={item.achievement_type}>
                <span className="achievement-icon" aria-hidden="true">{item.icon}</span>
                <div className="achievement-body">
                  <h3>
                    {item.title} <Lock size={14} aria-label="Locked" />
                  </h3>
                  <p className="muted">{item.description}</p>
                  {item.target && (
                    <>
                      <ProgressBar
                        percentage={Math.floor((item.current * 100) / item.target)}
                        label={`${item.title} progress`}
                      />
                      <p className="muted achievement-meta">
                        {item.current} / {item.target}
                      </p>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default Achievements;