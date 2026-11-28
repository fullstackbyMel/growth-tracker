import { useId, useState } from "react";
import { Circle, CircleCheck, FileText } from "lucide-react";
import { formatShortDate } from "../utils/date";
import OutputPanel from "./OutputPanel";
import "./tasks.css";
import "./output.css";

// `actions` is a "slot": the parent decides which buttons appear on the right.
// `onToggle` makes the status icon a real button that completes / undoes the task.
// `onOutputSaved` adds the Output button and panel (and reloads the page's data).
function TaskRow({
  task,
  number = null,
  showDate = false,
  showProject = true,
  showDescription = false,
  onToggle = null,
  pending = false,
  onOutputSaved = null,
  actions = null,
}) {
  const [outputOpen, setOutputOpen] = useState(false);
  const [outputVisited, setOutputVisited] = useState(false); // keeps your draft when closed
  const panelId = useId();

  const cancelled = task.status === "cancelled";
  const canToggle = onToggle && !cancelled; // cancelled tasks can't be completed
  const outputEnabled = Boolean(onOutputSaved) && !cancelled;
  const submissionCount = task.submission_count ?? 0;
  const StatusIcon = task.is_completed ? CircleCheck : Circle;

  // Build "Nov 26 · Project · 09:30 · 20 min · review 7/10", skipping anything missing.
  const meta = [
    showDate && formatShortDate(task.scheduled_date),
    showProject && task.project_title,
    task.scheduled_time && task.scheduled_time.slice(0, 5),
    task.estimated_minutes && `${task.estimated_minutes} min`,
    task.latest_score != null && `review ${task.latest_score}/10`,
  ]
    .filter(Boolean)
    .join(" · ");

  function toggleOutput() {
    setOutputVisited(true);
    setOutputOpen((open) => !open);
  }

  return (
    <li
      className={`task-row ${task.is_completed ? "done" : ""} ${cancelled ? "cancelled" : ""} ${outputOpen ? "output-open" : ""}`}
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
        {task.requires_output && !task.is_completed && !cancelled && (
          <span className="badge">
            {submissionCount > 0 ? "output submitted" : "output required"}
          </span>
        )}
        {showDescription && task.description && (
          <span className="task-desc muted">{task.description}</span>
        )}
      </div>

      {meta && <span className="muted task-meta">{meta}</span>}

      {(outputEnabled || actions) && (
        <div className="task-actions">
          {outputEnabled && (
            <button
              type="button"
              className="btn btn-small"
              aria-expanded={outputOpen}
              aria-controls={panelId}
              onClick={toggleOutput}
            >
              <FileText size={14} aria-hidden="true" /> Output
              {submissionCount > 0 ? ` (${submissionCount})` : ""}
            </button>
          )}
          {actions}
        </div>
      )}

      {outputEnabled && outputVisited && (
        <div id={panelId} className="task-below" hidden={!outputOpen}>
          <OutputPanel
            task={task}
            onSaved={onOutputSaved}
            onMarkDone={onToggle ? () => onToggle(task) : null}
            markDonePending={pending}
          />
        </div>
      )}
    </li>
  );
}

export default TaskRow;