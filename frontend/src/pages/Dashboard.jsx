import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { getProjects, getToday } from "../api/tracker";
// import { formatLongDate, greeting, localDateString } from "../utils/date";
import useCompletion from "../hooks/useCompletion";
import CompletionToast from "../components/CompletionToast";
import ProgressBar from "../components/ProgressBar";
import ProjectCard from "../components/ProjectCard";
import RescheduleControl from "../components/RescheduleControl";
import TaskRow from "../components/TaskRow";
import "./Dashboard.css";
import { formatLongDate, localDateString } from "../utils/date";
import Greeting from "../components/Greeting";
import ToughLoveCard from "../components/ToughLoveCard";

function Dashboard() {
  const [todayData, setTodayData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    const day = localDateString(); // the user's LOCAL date

    // Fetch both at the same time instead of one after the other.
    return Promise.all([getToday(day), getProjects()])
      .then(([today, projectList]) => {
        setTodayData(today);
        setProjects(projectList);
        setError("");
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Hooks must ALL run on every render, so they go ABOVE the early returns below.
  const completion = useCompletion(load);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <p className="state-message">Loading your dashboard...</p>;
  if (error)
    return (
      <p className="state-message error">
        Could not load your data: {error}. Is the Django server running?
      </p>
    );

  // Overall progress across ACTIVE projects (sums numbers Django calculated).
  const activeProjects = projects.filter((p) => p.status === "active");
  const totalTasks = activeProjects.reduce((sum, p) => sum + p.progress.total_tasks, 0);
  const doneTasks = activeProjects.reduce((sum, p) => sum + p.progress.completed_tasks, 0);
  const overallPercentage = totalTasks ? Math.floor((doneTasks * 100) / totalTasks) : 0;

  const { daily, overdue, upcoming } = todayData;
  const hasTasksToday = daily.total > 0;

  // The props that make a row clickable.
  const toggleProps = (task) => ({
    onToggle: completion.toggle,
    pending: completion.pendingId === task.id,
    onOutputSaved: load,
    expandable: true,
  });

  return (
    <div>
      <header className="page-header">
        {/* <h1>{greeting()}! 👋</h1> */}
        <Greeting />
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
            {hasTasksToday && daily.remaining === 0
              ? "🎉 All done for today!"
              : `${daily.completed} completed · ${daily.remaining} remaining`}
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
        <p>✨ {todayData.motivation}</p>
      </section>

      <ToughLoveCard message={todayData.tough_love} />

      <h2 className="section-title">Today's tasks</h2>
      {hasTasksToday ? (
        todayData.projects.map((group) => (
          <div className="card task-group" key={group.project.id}>
            <h3 className="task-group-title">
              <span aria-hidden="true">{group.project.icon}</span> {group.project.title}
            </h3>
            <ul className="task-list">
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  showProject={false}
                  {...toggleProps(task)}
                />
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
                Coming up (open the Today page to work ahead):
              </p>
              <ul className="task-list">
                {upcoming.map((task) => (
                  <TaskRow key={task.id} task={task} showDate expandable />
                ))}
                {/* {upcoming.map((task) => (
                  <TaskRow key={task.id} task={task} showDate {...toggleProps(task)} />
                ))} */}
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
            Missed tasks are never marked done automatically. Finish one late, or pick a new
            date for it.
          </p>
          <ul className="task-list">
            {overdue.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                showDate
                {...toggleProps(task)}
                actions={<RescheduleControl task={task} onDone={load} />}
              />
            ))}
          </ul>
        </div>
      )}

      <h2 className="section-title">Your projects</h2>
      {projects.length === 0 ? (
        <p className="state-message">No projects yet. Create one from the Projects page.</p>
      ) : (
        <section className="project-grid">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}

      <CompletionToast completion={completion} />
    </div>
  );
}

export default Dashboard;