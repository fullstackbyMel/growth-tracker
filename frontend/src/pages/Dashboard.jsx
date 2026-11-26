import { useEffect, useState } from "react";
import { CircleCheck, Circle, AlertCircle } from "lucide-react";
import { getProjects, getToday } from "../api/tracker";
import {
  formatLongDate,
  formatShortDate,
  greeting,
  localDateString,
} from "../utils/date";
import ProgressBar from "../components/ProgressBar";
import ProjectCard from "../components/ProjectCard";
import "./Dashboard.css";

function TaskRow({ task, showDate = false }) {
  return (
    <li className={`task-row ${task.is_completed ? "done" : ""}`}>
      {task.is_completed ? (
        <CircleCheck size={20} className="task-icon done" aria-label="Completed" />
      ) : (
        <Circle size={20} className="task-icon" aria-label="Not completed" />
      )}
      <span className="task-title">{task.title}</span>
      <span className="muted task-meta">
        {showDate && <>{formatShortDate(task.scheduled_date)} · </>}
        {task.project_title}
        {task.scheduled_time && <> · {task.scheduled_time.slice(0, 5)}</>}
        {task.estimated_minutes && <> · {task.estimated_minutes} min</>}
      </span>
    </li>
  );
}

function Dashboard() {
  const [todayData, setTodayData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const day = localDateString(); // the user's LOCAL date

    Promise.all([getToday(day), getProjects()])
      .then(([today, projectList]) => {
        setTodayData(today);
        setProjects(projectList);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="state-message">Loading your dashboard...</p>;
  if (error)
    return (
      <p className="state-message error">
        Could not load your data: {error}. Is the Django server running?
      </p>
    );

  const activeProjects = projects.filter((p) => p.status === "active");
  const totalTasks = activeProjects.reduce((sum, p) => sum + p.progress.total_tasks, 0);
  const doneTasks = activeProjects.reduce((sum, p) => sum + p.progress.completed_tasks, 0);
  const overallPercentage = totalTasks ? Math.floor((doneTasks * 100) / totalTasks) : 0;

  const { daily, overdue, upcoming } = todayData;
  const hasTasksToday = daily.total > 0;

  return (
    <div>
      <header className="page-header">
        <h1>{greeting()}! 👋</h1>
        <p className="muted">{formatLongDate()}</p>
      </header>

      {/* Two different numbers, clearly labeled: today vs. the whole project */}
      <section className="stats-grid">
        <div className="card">
          <p className="stat-label">Today</p>
          <p className="stat-value">
            {daily.completed} / {daily.total}
          </p>
          <ProgressBar percentage={daily.percentage} label="Today's progress" />
          <p className="stat-detail">
            {daily.completed} completed · {daily.remaining} remaining
          </p>
        </div>

        <div className="card">
          <p className="stat-label">Overall (active projects)</p>
          <p className="stat-value">{overallPercentage}%</p>
          <ProgressBar percentage={overallPercentage} label="Overall progress" />
          <p className="stat-detail">
            {doneTasks} of {totalTasks} tasks across {activeProjects.length}{" "}
            {activeProjects.length === 1 ? "project" : "projects"}
          </p>
        </div>
      </section>

      {/* TEMPORARY: replaced by real, contextual messages in Phase 10 */}
      <section className="card motivation">
        <p>✨ Small steps today, stronger habits tomorrow.</p>
      </section>

      <h2 className="section-title">Today's tasks</h2>
      {hasTasksToday ? (
        todayData.projects.map((group) => (
          <div className="card task-group" key={group.project.id}>
            <h3 className="task-group-title">
              <span aria-hidden="true">{group.project.icon}</span> {group.project.title}
            </h3>
            <ul className="task-list">
              {group.tasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <div className="card">
          <p>🌤️ Nothing scheduled today. A calm day is a good day to plan ahead.</p>
          {upcoming.length > 0 && (
            <>
              <p className="muted" style={{ margin: "0.75rem 0 0.25rem" }}>
                Coming up:
              </p>
              <ul className="task-list">
                {upcoming.map((task) => (
                  <TaskRow key={task.id} task={task} showDate />
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {overdue.length > 0 && (
        <div className="card overdue">
          <h3 className="task-group-title">
            <AlertCircle size={18} /> {overdue.length} overdue{" "}
            {overdue.length === 1 ? "task" : "tasks"}
          </h3>
          <p className="muted">
            Missed tasks are never marked done automatically. Rescheduling arrives in Phase 7.
          </p>
          <ul className="task-list">
            {overdue.map((task) => (
              <TaskRow key={task.id} task={task} showDate />
            ))}
          </ul>
        </div>
      )}

      <h2 className="section-title">Your projects</h2>
      {projects.length === 0 ? (
        <p className="state-message">No projects yet. Project creation arrives in Phase 6.</p>
      ) : (
        <section className="project-grid">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}
    </div>
  );
}

export default Dashboard;