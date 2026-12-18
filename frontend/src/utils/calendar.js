import { addDays, localDateString, parseLocalDate } from "./date";

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// "2026-02-31" looks like a date but isn't: parsing it rolls over to March 3.
export function isValidIso(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && localDateString(parseLocalDate(text)) === text;
}

// Weeks start on Monday, like the History page.
export function startOfWeek(iso) {
  const backToMonday = (parseLocalDate(iso).getDay() + 6) % 7;
  return addDays(iso, -backToMonday);
}

export function weekDays(iso) {
  const first = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
}

export function monthStart(iso) {
  return `${iso.slice(0, 7)}-01`;
}

// The first day of the month that is `count` months away.
export function addMonths(iso, count) {
  const date = parseLocalDate(iso);
  return localDateString(new Date(date.getFullYear(), date.getMonth() + count, 1));
}

// The days shown in a month grid: whole weeks from Monday (5 or 6 rows).
export function monthGrid(iso) {
  const first = startOfWeek(monthStart(iso));
  const days = Array.from({ length: 42 }, (_, index) => addDays(first, index));
  // Drop the last row when it only holds days of the next month.
  return days[35].slice(0, 7) === iso.slice(0, 7) ? days : days.slice(0, 35);
}