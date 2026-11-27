import { useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { getHistory } from "../api/tracker";
import {
  formatLongDate, formatShortDate, formatTimestampDate, formatTimestampTime,
  localDateString, parseLocalDate,
} from "../utils/date";
import "./History.css";

// Chart libraries need real color values. These mirror the tokens in index.css.
const PRIMARY = "#6c63ff";
const SUCCESS = "#34b27b";
const GRID = "#e6e8f0";
const LINE_COLORS = [
  "#6c63ff", "#34b27b", "#f2a33a", "#e5566d", "#0ea5e9", "#a855f7", "#14b8a6", "#f97316",
];
const TICK = { fontSize: 12 };

// ---------- Small helpers ----------
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
// Same rounding rule as Django: always round DOWN.
const percent = (done, planned) => (planned ? Math.floor((done * 100) / planned) : null);

const dayLong = (iso) => formatLongDate(parseLocalDate(iso));
const weekLabel = (iso) => `Week of ${formatShortDate(iso)}`;
const monthShort = (iso) =>
  parseLocalDate(iso).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
const monthLong = (iso) =>
  parseLocalDate(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });

// Full timestamps arrive in UTC; new Date() shows them in YOUR local time.
// const earnedDate = (iso) =>
//   new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
// const timeOfDay = (iso) =>
//   new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

// ---------- Reusable chart pieces ----------
function ChartCard({ title, caption, children }) {
  return (
    <section className="card chart-card">
      <h2 className="chart-title">{title}</h2>
      {/* Screen readers get the caption's summary instead of trying to read SVG shapes. */}
      <div role="img" aria-label={`${title}. ${caption}`}>
        {children}
      </div>
      <p className="muted chart-caption">{caption}</p>
    </section>
  );
}

function CountBars({ data, xKey, name, tickFormatter, labelFormatter }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tickFormatter={tickFormatter} tick={TICK} minTickGap={16} />
        <YAxis allowDecimals={false} tick={TICK} width={32} />
        <Tooltip labelFormatter={labelFormatter} />
        <Bar dataKey={name.key} name={name.label} fill={PRIMARY} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function History() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getHistory(localDateString())
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="state-message error">Could not load history: {error}</p>;
  if (!data) return <p className="state-message">Loading...</p>;

  const { summary, daily, weekly, monthly, project_progress: progress, milestones, recent } = data;

  // ---------- Numbers for captions ----------
  const dailyTotal = sum(daily, "count");
  const weeklyTotal = sum(weekly, "completed");
  const monthlyTotal = sum(monthly, "completed");
  const overallRate = percent(sum(weekly, "planned_done"), sum(weekly, "planned"));
  const thisMonth = monthly[monthly.length - 1];

  // Merge each project's points into one row per checkpoint: { date, p1: 25, p2: 0 }
  const progressRows = progress.checkpoints.map((date, index) => {
    const row = { date };
    progress.projects.forEach((project) => {
      row[`p${project.id}`] = project.points[index];
    });
    return row;
  });

  // Group the recent completions by day (they arrive newest first).
  const days = [];
  recent.forEach((item) => {
    const last = days[days.length - 1];
    if (last && last.date === item.completion_date) last.items.push(item);
    else days.push({ date: item.completion_date, items: [item] });
  });

  return (
    <div>
      <header className="page-header">
        <h1>Progress History</h1>
        <p className="muted">Everything here is counted from your real completion records.</p>
      </header>

      <section className="history-stats">
        <div className="card">
          <p className="stat-label">Tasks completed</p>
          <p className="stat-value">{summary.total_completed}</p>
        </div>
        <div className="card">
          <p className="stat-label">Days with progress</p>
          <p className="stat-value">{summary.active_days}</p>
        </div>
        <div className="card">
          <p className="stat-label">Current streak</p>
          <p className="stat-value">{plural(summary.current_streak, "day")}</p>
        </div>
        <div className="card">
          <p className="stat-label">Longest streak</p>
          <p className="stat-value">{plural(summary.longest_streak, "day")}</p>
        </div>
      </section>

      {summary.total_completed === 0 ? (
        <div className="card empty-state">
          <p>📈 Your history starts with your first completed task. Charts will appear here.</p>
        </div>
      ) : (
        <>
          <div className="chart-grid">
            <ChartCard
              title="Tasks completed per day"
              caption={`${plural(dailyTotal, "task")} in the last 30 days.`}
            >
              <CountBars
                data={daily}
                xKey="date"
                name={{ key: "count", label: "Completed" }}
                tickFormatter={formatShortDate}
                labelFormatter={dayLong}
              />
            </ChartCard>

            <ChartCard
              title="Tasks completed per week"
              caption={`${plural(weeklyTotal, "task")} in the last 12 weeks. Weeks start on Monday.`}
            >
              <CountBars
                data={weekly}
                xKey="week_start"
                name={{ key: "completed", label: "Completed" }}
                tickFormatter={formatShortDate}
                labelFormatter={weekLabel}
              />
            </ChartCard>

            <ChartCard
              title="Weekly completion rate"
              caption={
                overallRate === null
                  ? "No tasks were planned in this period."
                  : `${overallRate}% of the tasks you planned in the last 12 weeks are done, counting late finishes. Weeks with nothing planned are left blank.`
              }
            >
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                  <XAxis dataKey="week_start" tickFormatter={formatShortDate} tick={TICK} minTickGap={16} />
                  <YAxis domain={[0, 100]} unit="%" tick={TICK} width={44} />
                  <Tooltip
                    labelFormatter={weekLabel}
                    formatter={(value) => [`${value}%`, "Completion rate"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="rate"
                    name="Completion rate"
                    stroke={SUCCESS}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Tasks completed per month"
              caption={`${plural(monthlyTotal, "task")} in the last 6 months.${
                thisMonth.rate === null ? "" : ` This month's completion rate: ${thisMonth.rate}%.`
              }`}
            >
              <CountBars
                data={monthly}
                xKey="month_start"
                name={{ key: "completed", label: "Completed" }}
                tickFormatter={monthShort}
                labelFormatter={monthLong}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Project progress over time"
            caption={
              progress.projects.length === 0
                ? "Add tasks to a project to see its progress line."
                : "Percentage of each project's current task list that was done by the end of each week. Adding or cancelling tasks later reshapes the past."
            }
          >
            {progress.projects.length > 0 && (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={progressRows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                  <XAxis dataKey="date" tickFormatter={formatShortDate} tick={TICK} minTickGap={16} />
                  <YAxis domain={[0, 100]} unit="%" tick={TICK} width={44} />
                  <Tooltip labelFormatter={dayLong} formatter={(value) => `${value}%`} />
                  <Legend />
                  {progress.projects.map((project, index) => (
                    <Line
                      key={project.id}
                      type="monotone"
                      dataKey={`p${project.id}`}
                      name={`${project.icon} ${project.title}`}
                      stroke={LINE_COLORS[index % LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </>
      )}

      <h2 className="section-title">Milestones and finished projects</h2>
      {milestones.length === 0 ? (
        <div className="card empty-state">
          <p className="muted">
            Stages you reach and projects you finish will be listed here, with their dates.
          </p>
        </div>
      ) : (
        <ul className="card timeline">
          {milestones.map((item) => (
            <li className="timeline-item" key={item.id}>
              <span className="timeline-icon" aria-hidden="true">{item.icon}</span>
              <div>
                <p className="timeline-title">{item.title}</p>
                <p className="muted timeline-meta">
                  {item.project_title && `${item.project_title} · `}
                  {formatTimestampDate(item.date_earned)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Recently completed</h2>
      {days.length === 0 ? (
        <div className="card empty-state">
          <p className="muted">Completed tasks will be listed here, day by day.</p>
        </div>
      ) : (
        <>
          {days.map((day) => (
            <div className="card task-group" key={day.date}>
              <h3 className="task-group-title">
                {dayLong(day.date)}{" "}
                <span className="muted">({plural(day.items.length, "task")})</span>
              </h3>
              <ul className="task-list">
                {day.items.map((item) => (
                  <li className="task-row" key={item.id}>
                    <span className="task-title">{item.task_title}</span>
                    <span className="muted task-meta">
                      {item.project_icon} {item.project_title} · {formatTimestampTime(item.completed_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="muted chart-caption">Showing your latest {recent.length} completions.</p>
        </>
      )}
    </div>
  );
}

export default History;