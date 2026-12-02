import { useState } from "react";
import { FileSpreadsheet, Pencil, Sparkles } from "lucide-react";
import ImportTasks from "./ImportTasks";
import PlanGenerator from "./PlanGenerator";
import TaskForm from "./TaskForm";
import "./plan.css";

const MODES = [
  { value: "manual", label: "Manual", icon: Pencil },
  { value: "ai", label: "Generate with AI", icon: Sparkles },
  { value: "import", label: "Import Excel", icon: FileSpreadsheet },
];

function TaskAdder({ projectId, projectTitle, defaultDate, formKey, onAdd, onSaved, onClose }) {
  const [mode, setMode] = useState("manual");
  // A panel is mounted the first time it is chosen, then kept (hidden) so that
  // switching tabs never throws away a draft or a preview you are working on.
  const [visited, setVisited] = useState({ manual: true });

  function choose(next) {
    setMode(next);
    setVisited((current) => ({ ...current, [next]: true }));
  }

  return (
    <div className="card task-add">
      <div className="mode-toggle" role="group" aria-label="How do you want to add tasks?">
        {MODES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            className={`mode-btn ${mode === value ? "selected" : ""}`}
            aria-pressed={mode === value}
            onClick={() => choose(value)}
          >
            <Icon size={16} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <div hidden={mode !== "manual"}>
        <TaskForm
          key={formKey}
          defaultDate={defaultDate}
          submitLabel="Add task"
          cancelLabel="Close"
          onSubmit={onAdd}
          onCancel={onClose}
        />
      </div>

      {visited.ai && (
        <div hidden={mode !== "ai"}>
          <PlanGenerator
            projectId={projectId}
            projectTitle={projectTitle}
            defaultDate={defaultDate}
            onSaved={onSaved}
            onClose={onClose}
            onUseManual={() => choose("manual")}
          />
        </div>
      )}

      {visited.import && (
        <div hidden={mode !== "import"}>
          <ImportTasks
            projectId={projectId}
            projectTitle={projectTitle}
            onSaved={onSaved}
            onClose={onClose}
          />
        </div>
      )}
    </div>
  );
}

export default TaskAdder;