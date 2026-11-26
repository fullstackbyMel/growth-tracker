import { Circle, CircleCheck } from "lucide-react";
import { formatShortDate } from "../utils/date";
import "./tasks.css";

// `actions` is a "slot": the parent decides which buttons appear on the right.
function TaskRow({
  task,
  number = null,
  showDate = false,
  showProject = true,
  showDescription = false,
  actions = null,
}) {
  const cancelled = task.status === "cancelled";

  // Build "Nov 26 · Project · 09:30 · 20 min", skipping anything missing.
  const meta = [
    showDate && formatShortDate(task.scheduled_date),
    showProject && task.project_title,
    task.scheduled_time && task.scheduled_time.slice(0, 5),
    task.estimated_minutes && `${task.estimated_minutes} min`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      className={`task-row ${task.is_completed ? "done" : ""} ${cancelled ? "cancelled" : ""}`}
    >
      {number !== null && <span className="task-number">{number}</span>}

      {task.is_completed ? (
        <CircleCheck size={20} className="task-icon done" aria-label="Completed" />
      ) : (
        <Circle size={20} className="task-icon" aria-label="Not completed" />
      )}

      <div className="task-main">
        <span className="task-title">{task.title}</span>
        {cancelled && <span className="badge">cancelled</span>}
        {showDescription && task.description && (
          <span className="task-desc muted">{task.description}</span>
        )}
      </div>

      {meta && <span className="muted task-meta">{meta}</span>}
      {actions && <div className="task-actions">{actions}</div>}
    </li>
  );
}

export default TaskRow;