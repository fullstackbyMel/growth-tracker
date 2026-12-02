import { useState } from "react";
import { Download } from "lucide-react";
import { importTemplateUrl, previewImport, saveTasksBulk } from "../api/tracker";
import { formatShortDate } from "../utils/date";
import { errorText } from "../utils/errors";
import "./tasks.css";
import "./plan.css";

function ImportTasks({ projectId, projectTitle, onSaved, onClose }) {
  const [stage, setStage] = useState("choose"); // "choose" | "preview" | "done"
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets you pick the same file again after fixing it in Excel
    if (!file) return;

    setError("");
    setFileName(file.name);
    setLoading(true);
    try {
      setPreview(await previewImport(projectId, file));
      setStage("preview");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    // Send only the fields the save endpoint expects (not the spreadsheet row number).
    const tasks = preview.tasks.map((task) => ({
      title: task.title,
      description: task.description,
      scheduled_date: task.scheduled_date,
      scheduled_time: task.scheduled_time,
      estimated_minutes: task.estimated_minutes,
      requires_output: task.requires_output,
    }));
    setSaving(true);
    setError("");
    try {
      const result = await saveTasksBulk(projectId, tasks);
      setSavedCount(result.created);
      setStage("done");
      onSaved(); // the project page reloads its list and progress
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  if (stage === "done") {
    return (
      <div role="status">
        <p>
          ✅ Imported <strong>{savedCount}</strong> {savedCount === 1 ? "task" : "tasks"} into{" "}
          {projectTitle}. They were added after your existing tasks, in date order.
        </p>
        <div className="form-actions" style={{ marginTop: "0.75rem" }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
          <button type="button" className="btn" onClick={() => setStage("choose")}>
            Import another file
          </button>
        </div>
      </div>
    );
  }

  if (stage === "preview" && preview) {
    const { tasks, errors } = preview;
    const blocked = errors.length > 0;

    return (
      <div>
        <p className="draft-summary">
          <strong>{fileName}</strong>: {tasks.length} {tasks.length === 1 ? "task is" : "tasks are"} ready
          {blocked && `, ${errors.length} ${errors.length === 1 ? "row needs" : "rows need"} fixing`}.
          Nothing is saved yet.
        </p>

        {blocked && (
          <div className="form-error import-errors" role="alert">
            <p>
              <strong>Fix these in your spreadsheet, then upload it again.</strong> Nothing can be
              saved until every row is valid.
            </p>
            <ul>
              {errors.map((item) => (
                <li key={item.row}>
                  <strong>Row {item.row}:</strong> {item.problems.join(" ")}
                </li>
              ))}
            </ul>
          </div>
        )}

        {tasks.length > 0 && (
          <ul className="draft-list">
            {tasks.map((task) => (
              <li key={task.row} className="draft-item">
                <span className="draft-date">{formatShortDate(task.scheduled_date)}</span>
                <div className="draft-main">
                  <span className="task-title">
                    {task.title}{" "}
                    {task.requires_output && <span className="badge">output required</span>}
                  </span>
                  {task.description && <span className="muted task-desc">{task.description}</span>}
                  {(task.scheduled_time || task.estimated_minutes) && (
                    <span className="muted task-meta" style={{ textAlign: "left" }}>
                      {[task.scheduled_time, task.estimated_minutes && `${task.estimated_minutes} min`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </div>
                <span className="muted task-meta">Row {task.row}</span>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="form-actions" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || blocked || tasks.length === 0}
            onClick={handleSave}
          >
            {saving ? "Saving..." : `Save ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`}
          </button>
          <button type="button" className="btn" disabled={saving} onClick={() => setStage("choose")}>
            {blocked ? "Upload a fixed file" : "Choose another file"}
          </button>
        </div>
      </div>
    );
  }

  // stage === "choose"
  return (
    <div className="form-card task-form">
      <ol className="import-steps">
        <li>
          Download the template, fill it in, and save it as an <strong>.xlsx</strong> file.
          <div style={{ marginTop: "0.5rem" }}>
            <a className="btn btn-small" href={importTemplateUrl()} download>
              <Download size={14} aria-hidden="true" /> Download template
            </a>
          </div>
        </li>
        <li>
          Upload it. You will see a preview first, and <strong>nothing is saved</strong> until you
          click Save.
        </li>
      </ol>

      <p className="field-hint">
        Columns: Title, Instructions (optional), Date, Time (optional), Minutes (optional), and
        Requires output (Yes/No). Write dates as a real Excel date or as 2026-12-01. Up to 100
        tasks per file.
      </p>

      <div className="field">
        <label htmlFor="import-file">Your Excel file (.xlsx)</label>
        <input
          id="import-file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={loading}
          onChange={handleFile}
        />
      </div>

      {loading && <p className="muted" role="status">Reading {fileName}...</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

export default ImportTasks;