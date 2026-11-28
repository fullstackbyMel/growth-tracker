import { useState } from "react";
import { Pencil, Sparkles } from "lucide-react";
import PlanGenerator from "./PlanGenerator";
import TaskForm from "./TaskForm";
import "./plan.css";

function TaskAdder({ projectId, projectTitle, defaultDate, formKey, onAdd, onSaved, onClose }) {
  const [mode, setMode] = useState("manual");
  // Mount the AI panel only once it is chosen, then keep it mounted (hidden)
  // so switching tabs never throws away a draft you are editing.
  const [aiVisited, setAiVisited] = useState(false);

  function choose(next) {
    setMode(next);
    if (next === "ai") setAiVisited(true);
  }

  return (
    <div className="card task-add">
      <div className="mode-toggle" role="group" aria-label="How do you want to add tasks?">
        <button
          type="button"
          className={`mode-btn ${mode === "manual" ? "selected" : ""}`}
          aria-pressed={mode === "manual"}
          onClick={() => choose("manual")}
        >
          <Pencil size={16} /> Manual
        </button>
        <button
          type="button"
          className={`mode-btn ${mode === "ai" ? "selected" : ""}`}
          aria-pressed={mode === "ai"}
          onClick={() => choose("ai")}
        >
          <Sparkles size={16} /> Generate with AI
        </button>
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

      {aiVisited && (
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
    </div>
  );
}

export default TaskAdder;