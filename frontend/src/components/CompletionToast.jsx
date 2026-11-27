import { useEffect } from "react";
import { X } from "lucide-react";
import MilestoneVisual from "./MilestoneVisual";
import "./CompletionToast.css";

function CompletionToast({ completion }) {
  const { feedback, dismiss, undo, pendingId } = completion;

  // Success messages fade after 8 seconds. Errors stay until dismissed.
  useEffect(() => {
    if (!feedback || feedback.type === "error") return undefined;
    const timer = setTimeout(dismiss, 8000);
    return () => clearTimeout(timer); // cleanup if a newer message arrives
  }, [feedback, dismiss]);

  return (
    // aria-live makes screen readers announce new messages that appear here.
    <div className="toast-region" aria-live="polite">
      {feedback && (
        <div className={`toast ${feedback.type}`}>
          {feedback.visual && <MilestoneVisual {...feedback.visual} size={48} />}

          <div className="toast-body">
            <span className="toast-message">{feedback.message}</span>
            {feedback.detail && <span className="toast-detail">{feedback.detail}</span>}
            {feedback.source === "ai" && (
              <span className="toast-detail">AI-written message</span>
            )}
            {feedback.achievements?.length > 0 && (
              <ul className="toast-achievements">
                {feedback.achievements.map((a) => (
                  <li key={a.id}>
                    {a.icon} Achievement unlocked: {a.title}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {feedback.undoTask && (
            <button
              className="toast-btn"
              disabled={pendingId !== null}
              onClick={() => undo(feedback.undoTask)}
            >
              Undo
            </button>
          )}
          <button className="toast-close" aria-label="Dismiss message" onClick={dismiss}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default CompletionToast;