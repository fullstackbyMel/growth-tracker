import { WEEKDAY_SHORT } from "../utils/calendar";
import { chipStyle } from "../utils/colors";
import { formatLongDate, parseLocalDate } from "../utils/date";
import "./calendar.css";

function CalendarWeek({ days, today, byDate, selectedId, onSelect, onOpenDay }) {
  return (
    <div className="cal-week">
      {days.map((iso) => {
        const items = byDate.get(iso) ?? [];
        const date = parseLocalDate(iso);
        const label = formatLongDate(date);

        return (
          <section key={iso} className={`cal-day ${iso === today ? "today" : ""}`} aria-label={label}>
            <button
              type="button"
              className="cal-day-head"
              aria-label={`${label}. Open this day.`}
              onClick={() => onOpenDay(iso)}
            >
              <span className="cal-day-name">{WEEKDAY_SHORT[(date.getDay() + 6) % 7]}</span>
              <span className="cal-day-num">{date.getDate()}</span>
            </button>

            {items.length === 0 ? (
              <p className="muted cal-empty">No tasks</p>
            ) : (
              <ul className="cal-chips">
                {items.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className={`cal-chip big ${task.is_completed ? "done" : ""} ${task.id === selectedId ? "selected" : ""}`}
                      style={chipStyle(task.project)}
                      aria-pressed={task.id === selectedId}
                      aria-label={`${task.title}${task.is_completed ? ", done" : ""}`}
                      onClick={() => onSelect(task.id)}
                    >
                      <span aria-hidden="true">{task.project_icon}</span>
                      <span className="chip-text">
                        {task.scheduled_time && <span className="chip-time">{task.scheduled_time}</span>}
                        {task.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default CalendarWeek;