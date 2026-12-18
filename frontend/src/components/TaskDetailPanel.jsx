import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, X } from "lucide-react";
import { formatLongDate, parseLocalDate } from "../utils/date";
import RescheduleControl from "./RescheduleControl";
import "./calendar.css";

// What you need to know to do the task, plus the quick actions.
function TaskDetailPanel({ task, completion, onClose, onChanged }) {
  const headingRef = useRef(null);

  // Move keyboard focus to the details when a task is chosen.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "nearest" });
  }, [task.id]);

  const pending = completion.pendingId === task.id;
  const when = [
    formatLongDate(parseLocalDate(task.scheduled_date)),
    task.scheduled_time,
    task.estimated_minutes && `${task.estimated_minutes} min`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="card cal-detail" aria-label="Task details">
      <header className="cal-detail-head">
        <div>
          <p className="muted">
            <span aria-hidden="true">{task.project_icon}</span> {task.project_title}
          </p>
          <h2 ref={headingRef} tabIndex={-1}>
            {task.title}
          </h2>
          <p className="muted">{when}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close details" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      {task.requires_output && (
        <p>
          <span className="badge">{task.output_ready ? "output submitted" : "output required"}</span>
        </p>
      )}

      <p className="cal-detail-text">
        {task.description || "No instructions were added for this task."}
      </p>

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() => completion.toggle(task)}
        >
          {task.is_completed ? "Mark not done" : "Mark done"}
        </button>
        <Link className="btn" to={`/projects/${task.project}#task-${task.id}`}>
          <ExternalLink size={16} aria-hidden="true" /> Open in project
        </Link>
        {!task.is_completed && <RescheduleControl task={task} onDone={onChanged} />}
      </div>

      {task.requires_output && !task.output_ready && !task.is_completed && (
        <p className="field-hint">This task needs an output first. Open it in the project to submit yours.</p>
      )}
    </section>
  );
}

export default TaskDetailPanel;