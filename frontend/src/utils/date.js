
export function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(isoDate, days) {
  const date = parseLocalDate(isoDate);
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

export function formatLongDate(date = new Date()) {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatShortDate(isoDate) {
  return parseLocalDate(isoDate).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// Full timestamps arrive from Django in UTC ("2026-11-27T01:30:00Z").
// new Date() converts them, so they display in the user's LOCAL time.
export function formatTimestampDate(isoTimestamp) {
  return new Date(isoTimestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatTimestampTime(isoTimestamp) {
  return new Date(isoTimestamp).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}