import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getToday } from "../api/tracker";
import { addDays, formatLongDate, localDateString, parseLocalDate } from "../utils/date";
import useCompletion from "../hooks/useCompletion";
import CompletionToast from "../components/CompletionToast";
import ProgressBar from "../components/ProgressBar";
import RescheduleControl from "../components/RescheduleControl";
import TaskRow from "../components/TaskRow";
import "../components/tasks.css";

function relativeLabel(day, today) {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return null;
}

function DayTasks({ data, isToday, onChanged, completion }) {
  const { daily, projects, overdue, upcoming } = data;

  const toggleProps = (task) => ({
    onToggle: completion.toggle,
    pending: completion.pendingId === task.id,
    onOutputSaved: onChanged,
  });
  const reschedule = (task) =>
    task.is_completed ? null : <RescheduleControl task={task} onDone={onChanged} />;

  return (
    <>
      <section className="card day-summary">
        <p className="stat-label">Progress for this day</p>
        <p className="stat-value">
          {daily.completed} / {daily.total}
        </p>
        <ProgressBar percentage={daily.percentage} label="Progress for this day" />
        <p className="stat-detail">
          {daily.total > 0 && daily.remaining === 0
            ? "🎉 All done for this day!"
            : `${daily.completed} completed · ${daily.remaining} remaining`}
        </p>
      </section>

      {daily.total > 0 ? (
        projects.map((group) => (
          <div className="card task-group" key={group.project.id}>
            <h3 className="task-group-title">
              <span aria-hidden="true">{group.project.icon}</span> {group.project.title}
            </h3>
            <ul className="task-list">
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  showProject={false}
                  showDescription
                  {...toggleProps(task)}
                  actions={reschedule(task)}
                />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <div className="card task-group">
          <p>🌤️ Nothing scheduled for this day. A calm day is a good day to plan ahead.</p>
          {upcoming.length > 0 && (
            <>
              <p className="muted" style={{ margin: "0.75rem 0 0.25rem" }}>
                Coming up:
              </p>
              <ul className="task-list">
                {upcoming.map((task) => (
                  <TaskRow key={task.id} task={task} showDate />
                ))}
                {/* {upcoming.map((task) => (
                  <TaskRow key={task.id} task={task} showDate {...toggleProps(task)} />
                ))} */}
              </ul>
            </>
          )}
        </div>
      )}

      {/* Overdue only makes sense relative to the real today. */}
      {isToday && overdue.length > 0 && (
        <div className="card overdue">
          <h3 className="task-group-title">
            {overdue.length} overdue {overdue.length === 1 ? "task" : "tasks"}
          </h3>
          <p className="muted">
            Missed tasks are never marked done automatically. Finish one late, or pick a new
            date for it.
          </p>
          <ul className="task-list">
            {overdue.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                showDate
                {...toggleProps(task)}
                actions={<RescheduleControl task={task} onDone={onChanged} />}
              />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Today() {
  const realToday = localDateString();
  const [day, setDay] = useState(realToday);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // "Please fetch again": bumping the key re-runs the effect below.
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const completion = useCompletion(reload);

  useEffect(() => {
    // If `day` changes before this response arrives, `ignore` becomes true
    // and the stale response is thrown away (a "race condition" guard).
    let ignore = false;
    setError("");

    getToday(day)
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });

    return () => {
      ignore = true;
    };
  }, [day, reloadKey]);

  const label = relativeLabel(day, realToday);
  const showingThisDay = data && data.date === day;

  return (
    <div>
      <header className="page-header">
        <h1>{label ?? "Tasks"}</h1>
        <p className="muted">{formatLongDate(parseLocalDate(day))}</p>
      </header>

      <div className="day-nav">
        <button className="btn" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
          <ChevronLeft size={18} />
        </button>
        <input
          type="date"
          aria-label="Choose a date"
          value={day}
          onChange={(event) => event.target.value && setDay(event.target.value)}
        />
        <button className="btn" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}>
          <ChevronRight size={18} />
        </button>
        {day !== realToday && (
          <button className="btn" onClick={() => setDay(realToday)}>
            Back to today
          </button>
        )}
      </div>

      {error ? (
        <p className="state-message error">
          Could not load tasks: {error}. Is the Django server running?
        </p>
      ) : !showingThisDay ? (
        <p className="state-message">Loading...</p>
      ) : (
        <DayTasks
          data={data}
          isToday={day === realToday}
          onChanged={reload}
          completion={completion}
        />
      )}

      <CompletionToast completion={completion} />
    </div>
  );
}

export default Today;