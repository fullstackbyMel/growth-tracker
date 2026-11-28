import { useEffect, useId, useState } from "react";
import { Check } from "lucide-react";
import { getSubmissions, reviewSubmission, submitOutput } from "../api/tracker";
import { formatTimestampDate, formatTimestampTime } from "../utils/date";
import { errorText } from "../utils/errors";
import "./output.css";

const MAX_CHARS = 5000;

// Everything below is plain text; React escapes it, so AI output cannot inject HTML.
function ReviewCard({ attempt }) {
  const review = attempt.review;
  if (attempt.score === null || !review) return null;

  return (
    <div className="review-card">
      <p className="review-score">
        {attempt.score}
        <span className="muted"> / 10</span>
      </p>
      <p className="muted review-note">
        AI review. It is a guide, not an exam, and it can be wrong. You decide when you are done.
      </p>

      {review.criteria?.length > 0 && (
        <ul className="review-list">
          {review.criteria.map((criterion, index) => (
            <li key={index}>
              <strong>{criterion.name}</strong> ({criterion.score}/10)
              {criterion.comment && <span className="muted"> — {criterion.comment}</span>}
            </li>
          ))}
        </ul>
      )}

      {review.strengths?.length > 0 && (
        <>
          <h4>What worked</h4>
          <ul className="review-list">
            {review.strengths.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </>
      )}

      {review.improvements?.length > 0 && (
        <>
          <h4>What to improve</h4>
          <ul className="review-list">
            {review.improvements.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </>
      )}

      {review.next_step && (
        <p>
          <strong>Next step:</strong> {review.next_step}
        </p>
      )}
    </div>
  );
}

function OutputPanel({ task, onSaved, onMarkDone, markDonePending }) {
  const textId = useId();
  const [attempts, setAttempts] = useState(null); // null = still loading
  const [reviewsEnabled, setReviewsEnabled] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let ignore = false;
    getSubmissions(task.id)
      .then((data) => {
        if (ignore) return;
        setAttempts(data.attempts);
        setReviewsEnabled(data.reviews_enabled);
      })
      .catch((err) => !ignore && setLoadError(errorText(err)));
    return () => {
      ignore = true;
    };
  }, [task.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!text.trim()) {
      setError("Write or paste your output first.");
      return;
    }
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const result = await submitOutput(task.id, text);
      setAttempts((list) => [result.attempt, ...(list ?? [])]);
      setReviewsEnabled(result.reviews_enabled);
      if (result.review_error) {
        setNotice(`Saved, but the AI review failed: ${result.review_error} You can request the review again below.`);
      } else if (!result.reviews_enabled) {
        setNotice("Saved. AI reviews are switched off, so there is no rating. You can still mark the task done.");
      }
      onSaved?.(); // the page reloads, so counts and badges update
      // The text stays in the box, so you can edit it and submit a revision.
    } catch (err) {
      setError(errorText(err)); // your text is still in the box
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetry(attempt) {
    setRetryingId(attempt.id);
    setError("");
    try {
      const result = await reviewSubmission(attempt.id);
      setAttempts((list) => list.map((item) => (item.id === attempt.id ? result.attempt : item)));
      setNotice("");
      onSaved?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRetryingId(null);
    }
  }

  if (loadError) return <p className="field-error" role="alert">{loadError}</p>;
  if (attempts === null) return <p className="muted" role="status">Loading...</p>;

  const latest = attempts[0];
  const older = attempts.slice(1);
  const needsOutput = task.requires_output && attempts.length === 0;

  return (
    <div className="output-panel">
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor={textId} className="output-label">
          {attempts.length === 0 ? "Your output" : "Your output (edit it and submit again to revise)"}
        </label>
        <textarea
          id={textId}
          value={text}
          maxLength={MAX_CHARS}
          onChange={(event) => setText(event.target.value)}
          placeholder="Paste or type what you produced for this task..."
        />
        <div className="output-row">
          <span className="muted char-count">
            {text.length} / {MAX_CHARS}
          </span>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Working..."
              : reviewsEnabled
                ? "Submit for AI review"
                : "Save output"}
          </button>
        </div>
        {submitting && reviewsEnabled && (
          <p className="muted" role="status">Reviewing... this can take up to a minute.</p>
        )}
        <p className="field-hint">
          {reviewsEnabled
            ? "Your output is sent to the AI provider. Don't submit anything sensitive."
            : "AI review is switched off here. Your output is saved, and you decide when the task is done."}
        </p>
      </form>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="muted" role="status">{notice}</p>}

      {latest && (
        <section aria-label="Latest attempt">
          <h3 className="output-heading">
            Attempt {attempts.length} · {formatTimestampDate(latest.created_at)}{" "}
            {formatTimestampTime(latest.created_at)}
          </h3>
          {latest.score !== null ? (
            <ReviewCard attempt={latest} />
          ) : (
            <p className="muted">
              This attempt has no AI review.{" "}
              {reviewsEnabled && (
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={retryingId !== null}
                  onClick={() => handleRetry(latest)}
                >
                  {retryingId === latest.id ? "Reviewing..." : "Get review"}
                </button>
              )}
            </p>
          )}
        </section>
      )}

      {older.length > 0 && (
        <div>
          <h3 className="output-heading">Earlier attempts</h3>
          {older.map((attempt, index) => (
            <details key={attempt.id} className="attempt">
              <summary>
                Attempt {attempts.length - 1 - index} ·{" "}
                {attempt.score !== null ? `${attempt.score}/10` : "no review"} ·{" "}
                {formatTimestampDate(attempt.created_at)}
              </summary>
              <p className="attempt-text">{attempt.output_text}</p>
              <ReviewCard attempt={attempt} />
              {attempt.score === null && reviewsEnabled && (
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={retryingId !== null}
                  onClick={() => handleRetry(attempt)}
                >
                  {retryingId === attempt.id ? "Reviewing..." : "Get review"}
                </button>
              )}
            </details>
          ))}
        </div>
      )}

      {onMarkDone && (
        <div className="output-row">
          {task.is_completed ? (
            <p className="muted">
              <Check size={16} aria-hidden="true" /> This task is done.
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={markDonePending || needsOutput}
              onClick={onMarkDone}
            >
              Mark done
            </button>
          )}
          {needsOutput && (
            <span className="field-hint">Submit an output first. This task requires one.</span>
          )}
        </div>
      )}
    </div>
  );
}

export default OutputPanel;