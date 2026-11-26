import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { updateTask } from "../api/tracker";
import { addDays, localDateString } from "../utils/date";
import "./tasks.css";

function RescheduleControl({ task, onDone }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function moveTo(date) {
    // A date input reports "" until a full valid date is chosen.
    if (!date) return;
    setSaving(true);
    setError("");
    try {
      await updateTask(task.id, { scheduled_date: date });
      setOpen(false);
      onDone(); // the parent reloads its data
    } catch {
      setError("Could not reschedule. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button className="btn btn-small" onClick={() => setOpen(true)}>
        <CalendarClock size={14} /> Reschedule
      </button>
    );
  }

  const today = localDateString();

  return (
    <span className="reschedule">
      <button className="btn btn-small" disabled={saving} onClick={() => moveTo(today)}>
        Today
      </button>
      <button
        className="btn btn-small"
        disabled={saving}
        onClick={() => moveTo(addDays(today, 1))}
      >
        Tomorrow
      </button>
      <input
        type="date"
        aria-label={`New date for ${task.title}`}
        disabled={saving}
        onChange={(event) => moveTo(event.target.value)}
      />
      <button
        className="icon-btn"
        aria-label="Cancel rescheduling"
        onClick={() => setOpen(false)}
      >
        <X size={16} />
      </button>
      {error && <span className="field-error">{error}</span>}
    </span>
  );
}

export default RescheduleControl;