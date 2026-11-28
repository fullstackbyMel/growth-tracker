import { useId, useState } from "react";
import { localDateString } from "../utils/date";

function TaskForm({
  initial,
  defaultDate,
  submitLabel,
  cancelLabel = "Cancel",
  onSubmit,
  onCancel,
}) {
  // useId gives each form instance unique ids, so the Add form and an Edit form
  // can be on screen together without their labels pointing at the wrong inputs.
  const uid = useId();

  const [values, setValues] = useState({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    scheduled_date: initial?.scheduled_date ?? defaultDate ?? localDateString(),
    // Django sends "09:30:00"; <input type="time"> wants "09:30".
    scheduled_time: initial?.scheduled_time?.slice(0, 5) ?? "",
    estimated_minutes: initial?.estimated_minutes ?? "",
    requires_output: initial?.requires_output ?? false,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target; // read it BEFORE the updater runs
    setValues((current) => ({ ...current, [name]: value }));
  }

  const errorFor = (name) => [].concat(errors[name] ?? []).join(" ");

  function validateLocally() {
    const found = {};
    if (!values.title.trim()) found.title = "Please give the task a title.";
    if (!values.scheduled_date) found.scheduled_date = "Please choose a date.";
    if (values.estimated_minutes !== "") {
      const minutes = Number(values.estimated_minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        found.estimated_minutes = "Enter whole minutes between 1 and 1440.";
      }
    }
    return found;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const localErrors = validateLocally();
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) return;

    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      scheduled_date: values.scheduled_date,
      scheduled_time: values.scheduled_time || null, // "" -> null (no time)
      estimated_minutes:
        values.estimated_minutes === "" ? null : Number(values.estimated_minutes),
      requires_output: values.requires_output,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      if (err.response?.status === 400 && typeof err.response.data === "object") {
        setErrors(err.response.data);
      } else {
        setFormError(`Could not save: ${err.message}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form-card task-form" onSubmit={handleSubmit} noValidate>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      {errors.non_field_errors && (
        <p className="form-error" role="alert">{errorFor("non_field_errors")}</p>
      )}

      <div className="field">
        <label htmlFor={`${uid}-title`}>Task</label>
        <input
          id={`${uid}-title`}
          name="title"
          value={values.title}
          onChange={handleChange}
          placeholder="e.g. Read aloud for 10 minutes"
          maxLength={200}
          autoFocus
        />
        {errorFor("title") && <span className="field-error">{errorFor("title")}</span>}
      </div>

      <div className="field">
        <label htmlFor={`${uid}-description`}>Instructions (optional)</label>
        <textarea
          id={`${uid}-description`}
          name="description"
          value={values.description}
          onChange={handleChange}
          placeholder="How should you do it? What does 'done' look like?"
        />
        <span className="field-hint">
          Clear instructions give better AI feedback, because the review is judged against them.
        </span>
        {errorFor("description") && (
          <span className="field-error">{errorFor("description")}</span>
        )}
      </div>

      <div className="field-row-3">
        <div className="field">
          <label htmlFor={`${uid}-date`}>Date</label>
          <input
            id={`${uid}-date`}
            name="scheduled_date"
            type="date"
            value={values.scheduled_date}
            onChange={handleChange}
          />
          {errorFor("scheduled_date") && (
            <span className="field-error">{errorFor("scheduled_date")}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${uid}-time`}>Time (optional)</label>
          <input
            id={`${uid}-time`}
            name="scheduled_time"
            type="time"
            value={values.scheduled_time}
            onChange={handleChange}
          />
          {errorFor("scheduled_time") && (
            <span className="field-error">{errorFor("scheduled_time")}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${uid}-minutes`}>Minutes (optional)</label>
          <input
            id={`${uid}-minutes`}
            name="estimated_minutes"
            type="number"
            min="1"
            max="1440"
            inputMode="numeric"
            value={values.estimated_minutes}
            onChange={handleChange}
          />
          {errorFor("estimated_minutes") && (
            <span className="field-error">{errorFor("estimated_minutes")}</span>
          )}
        </div>
      </div>

      <div className="field">
        <label className="check-field" htmlFor={`${uid}-requires`}>
          <input
            id={`${uid}-requires`}
            type="checkbox"
            checked={values.requires_output}
            onChange={(event) =>
              setValues((current) => ({ ...current, requires_output: event.target.checked }))
            }
          />
          <span>Require an output before this task can be completed</span>
        </label>
        <span className="field-hint">
          You submit your work as text, get AI feedback when it is switched on, and then
          mark the task done yourself.
        </span>
        {errorFor("requires_output") && (
          <span className="field-error">{errorFor("requires_output")}</span>
        )}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </button>
        <button type="button" className="btn" onClick={onCancel} disabled={submitting}>
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}

export default TaskForm;