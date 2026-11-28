import { useEffect, useState } from "react";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { generatePlan, getAiStatus, saveTasksBulk } from "../api/tracker";
import { addDays, formatShortDate, localDateString, parseLocalDate } from "../utils/date";
import { errorText } from "../utils/errors";
import TaskForm from "./TaskForm";
import "./tasks.css";
import "./plan.css";

const MAX_DAYS = 90;
const FREQUENCIES = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays (Mon to Fri)" },
  { value: "three_per_week", label: "Three times a week (Mon, Wed, Fri)" },
  { value: "weekly", label: "Once a week (same weekday as the start date)" },
];
const KNOWN_FIELDS = ["prompt", "start_date", "end_date", "frequency", "non_field_errors"];

// Each draft task gets a local id, so React can track rows while you edit them.
let draftCounter = 0;
const newKey = () => ++draftCounter;

// Server errors for the save look like {"tasks": [{}, {"title": ["..."]}]}.
function describeSaveError(err, tasks) {
  const list = err.response?.data?.tasks;
  if (Array.isArray(list)) {
    const index = list.findIndex((item) => item && Object.keys(item).length > 0);
    if (index >= 0) {
      const [field, messages] = Object.entries(list[index])[0];
      return `Task ${index + 1} ("${tasks[index].title}") — ${field.replace("_", " ")}: ${[].concat(messages).join(" ")}`;
    }
  }
  return errorText(err);
}

function PlanGenerator({ projectId, projectTitle, defaultDate, onSaved, onClose, onUseManual }) {
  const firstDay = defaultDate || localDateString();

  const [enabled, setEnabled] = useState(null); // null = still checking
  const [stage, setStage] = useState("form"); // "form" | "review" | "done"

  const [values, setValues] = useState({
    prompt: "",
    start_date: firstDay,
    end_date: addDays(firstDay, 13),
    frequency: "daily",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [generating, setGenerating] = useState(false);

  const [draft, setDraft] = useState([]);
  const [requested, setRequested] = useState(0);
  const [generatedCount, setGeneratedCount] = useState(0);
  const [editingKey, setEditingKey] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addKey, setAddKey] = useState(0);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedCount, setSavedCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    getAiStatus()
      .then((status) => !ignore && setEnabled(status.plans_enabled))
      .catch(() => !ignore && setEnabled(false));
    return () => {
      ignore = true;
    };
  }, []);

  const errorFor = (name) => [].concat(errors[name] ?? []).join(" ");

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  function validateLocally() {
    const found = {};
    if (!values.prompt.trim()) found.prompt = "Describe what the plan should help you do.";
    if (!values.start_date) found.start_date = "Choose a start date.";
    if (!values.end_date) found.end_date = "Choose an end date.";
    if (values.start_date && values.end_date) {
      const days =
        Math.round(
          (parseLocalDate(values.end_date) - parseLocalDate(values.start_date)) / 86400000
        ) + 1;
      if (days < 1) found.end_date = "The end date cannot be before the start date.";
      else if (days > MAX_DAYS) found.end_date = `A plan can cover at most ${MAX_DAYS} days.`;
    }
    return found;
  }

  async function handleGenerate(event) {
    event.preventDefault();
    setFormError("");
    const local = validateLocally();
    setErrors(local);
    if (Object.keys(local).length > 0) return;

    setGenerating(true);
    try {
      const result = await generatePlan(projectId, { ...values, prompt: values.prompt.trim() });
      setDraft(result.tasks.map((task) => ({ ...task, key: newKey() })));
      setRequested(result.requested);
      setGeneratedCount(result.tasks.length);
      setEditingKey(null);
      setShowAdd(false);
      setSaveError("");
      setStage("review");
    } catch (err) {
      const data = err.response?.data;
      if (err.response?.status === 400 && data && typeof data === "object") {
        setErrors(data);
        if (!Object.keys(data).some((key) => KNOWN_FIELDS.includes(key))) {
          setFormError(errorText(err));
        }
      } else {
        setFormError(errorText(err));
      }
    } finally {
      setGenerating(false);
    }
  }

  // ---------- Draft editing (all local; nothing is saved yet) ----------
  const updateItem = async (key, payload) => {
    setDraft((items) => items.map((item) => (item.key === key ? { ...item, ...payload } : item)));
    setEditingKey(null);
  };

  const addItem = async (payload) => {
    setDraft((items) => [...items, { ...payload, key: newKey() }]);
    setAddKey((count) => count + 1); // fresh, empty form
  };

  const removeItem = (key) => setDraft((items) => items.filter((item) => item.key !== key));

  function backToForm() {
    if (draft.length > 0 && !window.confirm("Discard this draft and go back?")) return;
    setStage("form");
  }

  // Shown in date order (sort is stable, so same-day tasks keep their order).
  const sorted = [...draft].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));

  async function handleSave() {
    const tasks = sorted.map((task) => ({
      title: task.title,
      description: task.description ?? "",
      scheduled_date: task.scheduled_date,
      scheduled_time: task.scheduled_time || null,
      estimated_minutes: task.estimated_minutes ?? null,
      requires_output: Boolean(task.requires_output),
    }));
    setSaving(true);
    setSaveError("");
    try {
      const result = await saveTasksBulk(projectId, tasks);
      setSavedCount(result.created);
      setStage("done");
      onSaved(); // the project page reloads its list and progress
    } catch (err) {
      setSaveError(describeSaveError(err, tasks));
    } finally {
      setSaving(false);
    }
  }

  // ---------- Rendering ----------
  if (enabled === null) {
    return <p className="muted" role="status">Checking whether AI is available...</p>;
  }

  if (enabled === false) {
    return (
      <div>
        <p className="ai-note" role="note">
          AI generation is switched off. To use it, set <code>AI_PLANS_ENABLED=true</code> and
          your <code>ANTHROPIC_API_KEY</code> in <code>backend/.env</code>, then restart Django.
          Everything else in the app works without it.
        </p>
        <button type="button" className="btn" onClick={onUseManual}>
          <Pencil size={16} /> Add tasks manually instead
        </button>
      </div>
    );
  }

  if (stage === "done") {
    return (
      <div role="status">
        <p>
          ✅ Saved <strong>{savedCount}</strong> {savedCount === 1 ? "task" : "tasks"} to{" "}
          {projectTitle}. They were added after your existing tasks; use the arrows in the list
          to reorder them.
        </p>
        <div className="form-actions" style={{ marginTop: "0.75rem" }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setDraft([]);
              setStage("form");
            }}
          >
            Generate another plan
          </button>
        </div>
      </div>
    );
  }

  if (stage === "review") {
    return (
      <div>
        <p className="ai-note" role="note">
          ✨ <strong>AI-generated draft. Nothing is saved yet.</strong> Read every task and make
          sure it is realistic and safe for you, then edit or delete anything you don't like.
        </p>

        <p className="muted draft-summary">
          {generatedCount < requested
            ? `The AI wrote ${generatedCount} of ${requested} planned days. Use “Add a task” to fill the gaps. `
            : `${draft.length} tasks planned. `}
          Tasks are saved in date order.
        </p>

        {sorted.length === 0 ? (
          <p className="muted">The draft is empty. Add a task, or go back and generate again.</p>
        ) : (
          <ul className="draft-list">
            {sorted.map((task, index) =>
              editingKey === task.key ? (
                <li key={task.key} className="draft-edit">
                  <TaskForm
                    initial={task}
                    submitLabel="Update task"
                    onSubmit={(payload) => updateItem(task.key, payload)}
                    onCancel={() => setEditingKey(null)}
                  />
                </li>
              ) : (
                <li key={task.key} className="draft-item">
                  <span className="task-number">{index + 1}</span>
                  <span className="draft-date">{formatShortDate(task.scheduled_date)}</span>
                  <div className="draft-main">
                    <span className="task-title">{task.title}</span>
                    {task.description && <span className="muted task-desc">{task.description}</span>}
                    {(task.scheduled_time || task.estimated_minutes) && (
                      <span className="muted task-meta" style={{ textAlign: "left" }}>
                        {[task.scheduled_time?.slice(0, 5), task.estimated_minutes && `${task.estimated_minutes} min`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </div>
                  <div className="task-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit "${task.title}"`}
                      onClick={() => setEditingKey(task.key)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Remove "${task.title}" from the draft`}
                      onClick={() => removeItem(task.key)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              )
            )}
          </ul>
        )}

        {showAdd && (
          <div className="draft-add">
            <TaskForm
              key={addKey}
              defaultDate={values.start_date}
              submitLabel="Add to draft"
              cancelLabel="Close"
              onSubmit={addItem}
              onCancel={() => setShowAdd(false)}
            />
          </div>
        )}

        {saveError && <p className="form-error" role="alert">{saveError}</p>}

        <div className="form-actions" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || draft.length === 0}
            onClick={handleSave}
          >
            {saving ? "Saving..." : `Save ${draft.length} ${draft.length === 1 ? "task" : "tasks"}`}
          </button>
          <button type="button" className="btn" disabled={saving} onClick={() => setShowAdd((open) => !open)}>
            <Plus size={16} /> {showAdd ? "Hide form" : "Add a task"}
          </button>
          <button type="button" className="btn" disabled={saving} onClick={backToForm}>
            Back
          </button>
        </div>
      </div>
    );
  }

  // stage === "form"
  return (
    <form className="form-card task-form" onSubmit={handleGenerate} noValidate>
      <p className="field-hint">
        The AI writes a <strong>draft</strong> that you can edit before anything is saved. Your
        goal text, the project title, and the dates are sent to the AI provider.
      </p>

      {formError && <p className="form-error" role="alert">{formError}</p>}
      {errors.non_field_errors && (
        <p className="form-error" role="alert">{errorFor("non_field_errors")}</p>
      )}

      <div className="field">
        <label htmlFor="plan-prompt">What should this plan help you do?</label>
        <textarea
          id="plan-prompt"
          name="prompt"
          value={values.prompt}
          maxLength={1000}
          onChange={handleChange}
          placeholder="e.g. I'm shy when speaking. Build my confidence with short daily reading-aloud and recording exercises, plus a longer practice on weekends."
        />
        {errorFor("prompt") && <span className="field-error">{errorFor("prompt")}</span>}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="plan-start">Start date</label>
          <input id="plan-start" name="start_date" type="date" value={values.start_date} onChange={handleChange} />
          {errorFor("start_date") && <span className="field-error">{errorFor("start_date")}</span>}
        </div>
        <div className="field">
          <label htmlFor="plan-end">End date</label>
          <input id="plan-end" name="end_date" type="date" value={values.end_date} min={values.start_date} onChange={handleChange} />
          {errorFor("end_date") && <span className="field-error">{errorFor("end_date")}</span>}
        </div>
      </div>

      <div className="field">
        <label htmlFor="plan-frequency">How often?</label>
        <select id="plan-frequency" name="frequency" value={values.frequency} onChange={handleChange}>
          {FREQUENCIES.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <span className="field-hint">One task per matching day. Up to {MAX_DAYS} days and 60 tasks.</span>
        {errorFor("frequency") && <span className="field-error">{errorFor("frequency")}</span>}
      </div>

      {generating && (
        <p className="muted" role="status">Generating your plan... this can take up to 30 seconds.</p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={generating}>
          <Sparkles size={16} /> {generating ? "Generating..." : "Generate draft"}
        </button>
      </div>
    </form>
  );
}

export default PlanGenerator;