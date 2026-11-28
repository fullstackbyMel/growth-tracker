// Turn whatever went wrong into one readable sentence.
// DRF errors look like {"detail": "..."} or {"field": ["message"]}.
export function errorText(err) {
  const data = err.response?.data;
  if (data && typeof data === "object") {
    const first = Array.isArray(data) ? data[0] : Object.values(data)[0];
    const text = Array.isArray(first) ? first[0] : first;
    if (typeof text === "string") return text;
  }
  if (err.code === "ECONNABORTED") {
    return "The AI took too long to answer. Try a shorter date range.";
  }
  return `Something went wrong: ${err.message}`;
}