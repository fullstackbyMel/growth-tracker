import { useState } from "react";
import { localDateString } from "../utils/date";

const THEMES = [
  { value: "generic", label: "General growth" },
  { value: "speaking", label: "Speaking & communication" },
  { value: "fitness", label: "Fitness & strength" },
  { value: "writing", label: "Writing" },
  { value: "programming", label: "Programming" },
  { value: "glow", label: "Glowing skin & wellness" },
];

const ICONS = ["🌱", "🎤", "💪", "✍️", "💻", "🧠", "📚", "🎯", "🌟", "🧘", "🎨", "🗣️", "✨", "💧", "🧴", "🥗", "🧖‍♀️", "🌸"];

function ProjectForm({ initial, isEdit = false, submitLabel, onSubmit, onCancel }) {
  
  const [values, setValues] = useState({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    start_date: initial?.start_date ?? localDateString(),
    target_date: initial?.target_date ?? "",
    icon: initial?.icon ?? "🌱",
    visual_theme: initial?.visual_theme ?? "generic",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const setField = (name, value) =>
    setValues((current) => ({ ...current, [name]: value }));

  const handleChange = (event) => setField(event.target.name, event.target.value);

  
  const errorFor = (name) => [].concat(errors[name] ?? []).join(" ");

  
  function validateLocally() {
    const found = {};
    if (!values.title.trim()) found.title = "Please give your project a title.";
    if (values.target_date && values.target_date < values.start_date) {
      found.target_date = "Target date cannot be before the start date.";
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
      start_date: values.start_date,
      target_date: values.target_date || null, 
      icon: values.icon,
    };
    
    if (!isEdit) payload.visual_theme = values.visual_theme;

    setSubmitting(true);
    try {
      await onSubmit(payload); 
    } catch (err) {
      if (err.response?.status === 400 && typeof err.response.data === "object") {
        setErrors(err.response.data); 
      } else {
        setFormError(`Could not save: ${err.message}`);
      }
      setSubmitting(false);
    }
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      {errors.non_field_errors && (
        <p className="form-error" role="alert">{errorFor("non_field_errors")}</p>
      )}

      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          id="title"
          name="title"
          value={values.title}
          onChange={handleChange}
          placeholder="e.g. Becoming Articulate"
          maxLength={120}
          autoFocus
        />
        {errorFor("title") && <span className="field-error">{errorFor("title")}</span>}
      </div>

      <div className="field">
        <label htmlFor="description">What do you want to achieve?</label>
        <textarea
          id="description"
          name="description"
          value={values.description}
          onChange={handleChange}
          placeholder="Describe the person you are becoming..."
        />
        {errorFor("description") && (
          <span className="field-error">{errorFor("description")}</span>
        )}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="start_date">Start date</label>
          <input
            id="start_date"
            name="start_date"
            type="date"
            value={values.start_date}
            onChange={handleChange}
          />
          {errorFor("start_date") && (
            <span className="field-error">{errorFor("start_date")}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="target_date">Target date (optional)</label>
          <input
            id="target_date"
            name="target_date"
            type="date"
            value={values.target_date}
            min={values.start_date}
            onChange={handleChange}
          />
          {errorFor("target_date") && (
            <span className="field-error">{errorFor("target_date")}</span>
          )}
        </div>
      </div>

      <div className="field">
        <label htmlFor="visual_theme">Progress theme</label>
        <select
          id="visual_theme"
          name="visual_theme"
          value={values.visual_theme}
          onChange={handleChange}
          disabled={isEdit}
        >
          {THEMES.map((theme) => (
            <option key={theme.value} value={theme.value}>
              {theme.label}
            </option>
          ))}
        </select>
        <span className="field-hint">
          {isEdit
            ? "The theme is fixed once a project is created."
            : "Decides the milestones your project's icon evolves through."}
        </span>
        {errorFor("visual_theme") && (
          <span className="field-error">{errorFor("visual_theme")}</span>
        )}
      </div>

      <div className="field">
        <span className="field-label" id="icon-label">Icon</span>
        <div className="icon-picker" role="group" aria-labelledby="icon-label">
          {ICONS.map((emoji) => (
            <button
              key={emoji}
              type="button" /* type="button" so it doesn't submit the form */
              className="icon-option"
              aria-pressed={values.icon === emoji}
              aria-label={`Choose icon ${emoji}`}
              onClick={() => setField("icon", emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
        {errorFor("icon") && <span className="field-error">{errorFor("icon")}</span>}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </button>
        <button type="button" className="btn" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default ProjectForm;