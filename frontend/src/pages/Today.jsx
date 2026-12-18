import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCalendar, getToday } from "../api/tracker";
import {
  addDays, formatLongDate, formatShortDate, localDateString, parseLocalDate,
} from "../utils/date";
import {
  addMonths, isValidIso, monthGrid, monthStart, startOfWeek, weekDays,
} from "../utils/calendar";
import useCompletion from "../hooks/useCompletion";
import CalendarMonth from "../components/CalendarMonth";
import CalendarWeek from "../components/CalendarWeek";
import CompletionToast from "../components/CompletionToast";
import ProgressBar from "../components/ProgressBar";
import RescheduleControl from "../components/RescheduleControl";
import TaskDetailPanel from "../components/TaskDetailPanel";
import TaskRow from "../components/TaskRow";
import "../components/tasks.css";
import "../components/calendar.css";

const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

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
                  <TaskRow key={task.id} task={task} showDate expandable />
                ))}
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
                expandable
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
  const [params, setParams] = useSearchParams();

  // The view and date come from the web address. Anything odd falls back to "today".
  const viewParam = params.get("view");
  const view = VIEWS.some((item) => item.value === viewParam) ? viewParam : "day";
  const dateParam = params.get("date");
  const day = dateParam && isValidIso(dateParam) ? dateParam : realToday;
  const key = `${view}:${day}`;

  const [loaded, setLoaded] = useState({ key: "", payload: null });
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);

  // "Please fetch again": bumping the key re-runs the effect below.
  const reload = useCallback(() => setReloadKey((count) => count + 1), []);
  const completion = useCompletion(reload);

  function go(nextView, nextDate) {
    const next = new URLSearchParams();
    if (nextView !== "day") next.set("view", nextView);
    if (nextDate !== realToday) next.set("date", nextDate);
    setParams(next);
  }

  function shift(direction) {
    if (view === "month") go("month", addMonths(day, direction));
    else go(view, addDays(day, view === "week" ? direction * 7 : direction));
  }

  // The days the week and month views need.
  const range = useMemo(() => {
    if (view === "week") {
      const days = weekDays(day);
      return { start: days[0], end: days[6] };
    }
    if (view === "month") {
      const grid = monthGrid(day);
      return { start: grid[0], end: grid[grid.length - 1] };
    }
    return null;
  }, [view, day]);

  useEffect(() => {
    // If the view or date changes before this response arrives, `ignore` becomes
    // true and the stale response is thrown away (a "race condition" guard).
    let ignore = false;
    setError("");

    const request = view === "day" ? getToday(day) : getCalendar(range.start, range.end);
    request
      .then((payload) => {
        if (!ignore) setLoaded({ key, payload });
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });

    return () => {
      ignore = true;
    };
  }, [view, day, range, key, reloadKey]);

  // Close the details when you move to another view or date.
  useEffect(() => {
    setSelectedId(null);
  }, [key]);

  const ready = loaded.key === key;
  const tasks = useMemo(
    () => (view !== "day" && ready ? loaded.payload.tasks : []),
    [view, ready, loaded]
  );
  const byDate = useMemo(() => {
    const map = new Map();
    tasks.forEach((task) => {
      if (!map.has(task.scheduled_date)) map.set(task.scheduled_date, []);
      map.get(task.scheduled_date).push(task);
    });
    return map;
  }, [tasks]);
  const selected = tasks.find((task) => task.id === selectedId) ?? null;

  const atToday =
    view === "day"
      ? day === realToday
      : view === "week"
        ? startOfWeek(day) === startOfWeek(realToday)
        : monthStart(day) === monthStart(realToday);

  let title;
  let subtitle;
  if (view === "day") {
    title = relativeLabel(day, realToday) ?? "Tasks";
    subtitle = formatLongDate(parseLocalDate(day));
  } else if (view === "week") {
    const days = weekDays(day);
    title = atToday ? "This week" : "Week";
    subtitle = `${formatShortDate(days[0])} to ${formatShortDate(days[6])}, ${days[6].slice(0, 4)}`;
  } else {
    title = parseLocalDate(day).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    subtitle = "Open a day to see it in full, or a task to see what to do.";
  }

  return (
    <div>
      <header className="page-header">
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
      </header>

      <div className="cal-toolbar">
        <div className="view-toggle" role="group" aria-label="Calendar view">
          {VIEWS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className="view-btn"
              aria-pressed={view === value}
              onClick={() => go(value, day)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="cal-nav">
          <button type="button" className="btn" aria-label={`Previous ${view}`} onClick={() => shift(-1)}>
            <ChevronLeft size={18} />
          </button>
          <input
            type="date"
            aria-label="Choose a date"
            value={day}
            onChange={(event) => event.target.value && go(view, event.target.value)}
          />
          <button type="button" className="btn" aria-label={`Next ${view}`} onClick={() => shift(1)}>
            <ChevronRight size={18} />
          </button>
          {!atToday && (
            <button type="button" className="btn" onClick={() => go(view, realToday)}>
              Today
            </button>
          )}
        </div>
      </div>

      {error ? (
        <p className="state-message error">
          Could not load tasks: {error}. Is the Django server running?
        </p>
      ) : !ready ? (
        <p className="state-message">Loading...</p>
      ) : view === "day" ? (
        <DayTasks
          data={loaded.payload}
          isToday={day === realToday}
          onChanged={reload}
          completion={completion}
        />
      ) : (
        <>
          {view === "week" ? (
            <CalendarWeek
              days={weekDays(day)}
              today={realToday}
              byDate={byDate}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onOpenDay={(iso) => go("day", iso)}
            />
          ) : (
            <CalendarMonth
              anchor={day}
              today={realToday}
              byDate={byDate}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onOpenDay={(iso) => go("day", iso)}
            />
          )}
          {selected && (
            <TaskDetailPanel
              task={selected}
              completion={completion}
              onClose={() => setSelectedId(null)}
              onChanged={reload}
            />
          )}
        </>
      )}

      <CompletionToast completion={completion} />
    </div>
  );
}

export default Today;