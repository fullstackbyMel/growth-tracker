import { WEEKDAY_SHORT, monthGrid } from "../utils/calendar";
import { chipStyle } from "../utils/colors";
import { formatLongDate, parseLocalDate } from "../utils/date";
import "./calendar.css";

const MAX_CHIPS = 3;

function CalendarMonth({ anchor, today, byDate, selectedId, onSelect, onOpenDay }) {
  const days = monthGrid(anchor);
  const month = anchor.slice(0, 7);

  return (
    <div>
      <div className="cal-weekdays" aria-hidden="true">
        {WEEKDAY_SHORT.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>

      <ol className="cal-grid">
        {days.map((iso) => {
          const items = byDate.get(iso) ?? [];
          const done = items.filter((task) => task.is_completed).length;
          const label = formatLongDate(parseLocalDate(iso));
          const outside = iso.slice(0, 7) !== month;

          return (
            <li key={iso} className={`cal-cell ${outside ? "outside" : ""} ${iso === today ? "today" : ""}`}>
              <button
                type="button"
                className="cal-daynum"
                aria-label={`${label}: ${items.length} ${items.length === 1 ? "task" : "tasks"}, ${done} done. Open this day.`}
                aria-current={iso === today ? "date" : undefined}
                onClick={() => onOpenDay(iso)}
              >
                {Number(iso.slice(8))}
              </button>

              {items.length > 0 && (
                <span className="cal-count" aria-hidden="true">
                  {done}/{items.length}
                </span>
              )}

              <ul className="cal-chips">
                {items.slice(0, MAX_CHIPS).map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className={`cal-chip ${task.is_completed ? "done" : ""} ${task.id === selectedId ? "selected" : ""}`}
                      style={chipStyle(task.project)}
                      aria-pressed={task.id === selectedId}
                      aria-label={`${task.title}${task.is_completed ? ", done" : ""}`}
                      onClick={() => onSelect(task.id)}
                    >
                      <span aria-hidden="true">{task.project_icon}</span>
                      <span className="chip-text">{task.title}</span>
                    </button>
                  </li>
                ))}
                {items.length > MAX_CHIPS && (
                  <li>
                    <button type="button" className="cal-more" onClick={() => onOpenDay(iso)}>
                      +{items.length - MAX_CHIPS} more
                    </button>
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default CalendarMonth;