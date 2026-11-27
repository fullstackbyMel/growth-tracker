import { useCallback, useRef, useState } from "react";
import { completeTask, undoTask } from "../api/tracker";
import { localDateString } from "../utils/date";

// Turn whatever went wrong into one readable sentence.
// DRF errors look like ["message"] or {"field": ["message"]}.
function errorMessage(err) {
  const data = err.response?.data;
  if (data && typeof data === "object") {
    const first = Array.isArray(data) ? data[0] : Object.values(data)[0];
    const text = Array.isArray(first) ? first[0] : first;
    if (typeof text === "string") return text;
  }
  return `Something went wrong: ${err.message}`;
}

// Everything the toast shows is built here. The motivational TEXT comes from
// Django (result.message); React only arranges it.
function buildFeedback(kind, task, result) {
  const { project } = result;
  const {
    percentage,
    current_milestone: milestone,
    stage_index: stageIndex,
    stage_count: stageCount,
  } = project.progress;

  if (kind === "undo") {
    return {
      type: "info",
      message: result.changed
        ? `Undone. ${project.title} is back to ${percentage}%.`
        : "That task was not marked done.",
    };
  }

  if (!result.changed) {
    return { type: "info", message: "Already marked done." };
  }

  return {
    type: result.milestone_changed ? "milestone" : "success",
    // If the server sent no message, fall back to a plain factual one.
    message: result.message?.text ?? `Done! ${project.title} is now at ${percentage}%.`,
    source: result.message?.source, // "template" or "ai"
    source: result.message?.source, // "template" or "ai"
    achievements: result.achievements ?? [],
    detail: milestone
      ? `${project.title} · ${percentage}% · ${milestone.title}`
      : `${project.title} · ${percentage}%`,
    visual: {
      theme: project.visual_theme,
      stageIndex,
      stageCount,
      title: milestone?.title ?? project.title,
      fallbackIcon: project.icon,
    },
    undoTask: task,
  };
}

// A custom hook is just a function whose name starts with "use" and that
// calls other hooks. `onChanged` is how the page reloads its own data.
export default function useCompletion(onChanged) {
  const [pendingId, setPendingId] = useState(null); // which task is being saved
  const [feedback, setFeedback] = useState(null); // what the toast shows
  const inFlight = useRef(false); // guards against double-clicks

  const dismiss = useCallback(() => setFeedback(null), []);

  const perform = useCallback(
    async (task, kind) => {
      // A ref changes instantly. State updates wait for the next render,
      // so two very fast clicks could both slip through a state check.
      if (inFlight.current) return;
      inFlight.current = true;
      setPendingId(task.id);
      setFeedback(null);

      try {
        const result =
          kind === "complete"
            ? await completeTask(task.id, localDateString()) // date of the CLICK
            : await undoTask(task.id);
        setFeedback(buildFeedback(kind, task, result));
        await onChanged(); // the page re-fetches, so every number is Django's
      } catch (err) {
        setFeedback({ type: "error", message: errorMessage(err) });
      } finally {
        inFlight.current = false;
        setPendingId(null);
      }
    },
    [onChanged]
  );

  // Done -> undo it. Not done -> complete it.
  const toggle = useCallback(
    (task) => perform(task, task.is_completed ? "undo" : "complete"),
    [perform]
  );
  const undo = useCallback((task) => perform(task, "undo"), [perform]);

  return { toggle, undo, pendingId, feedback, dismiss };
}