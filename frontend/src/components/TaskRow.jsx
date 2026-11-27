import { Circle, CircleCheck } from "lucide-react";
import { formatShortDate } from "../utils/date";
import "./tasks.css";

// `actions` is a "slot": the parent decides which buttons appear on the right.
// `onToggle` makes the status icon a real button that completes / undoes the task.
function TaskRow({
  task,
  number = null,
  showDate = false,
  showProject = true,
  showDescription = false,
  onToggle = null,
  pending = false,
  actions = null,
}) {
  const cancelled = task.status === "cancelled";
  const canToggle = onToggle && !cancelled; // cancelled tasks can't be completed
  const StatusIcon = task.is_completed ? CircleCheck : Circle;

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

      {canToggle ? (
        <button
          type="button"
          className={`check-btn ${task.is_completed ? "done" : ""}`}
          aria-pressed={task.is_completed}
          aria-label={`Completed: ${task.title}`}
          disabled={pending}
          onClick={() => onToggle(task)}
        >
          <StatusIcon size={22} />
        </button>
      ) : (
        <StatusIcon
          size={20}
          className={`task-icon ${task.is_completed ? "done" : ""}`}
          aria-label={task.is_completed ? "Completed" : "Not completed"}
        />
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