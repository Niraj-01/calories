// Day keys are "YYYY-MM-DD" in the user's own time zone. They name the
// Firestore log documents, so nothing here may ever go through UTC.

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Noon keeps date arithmetic clear of DST jumps.
export function parseKey(key) {
  return new Date(`${key}T12:00:00`);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function lastNDays(n, endKey = dateKey()) {
  return Array.from({ length: n }, (_, i) => addDays(endKey, i - n + 1));
}

export function isDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = parseKey(value);
  return !Number.isNaN(d.getTime()) && dateKey(d) === value;
}

export function relativeDay(key, todayKey = dateKey()) {
  if (key === todayKey) return "Today";
  if (key === addDays(todayKey, -1)) return "Yesterday";
  if (key === addDays(todayKey, 1)) return "Tomorrow";
  return parseKey(key).toLocaleDateString("en-IN", { weekday: "long" });
}

export function longDate(key) {
  return parseKey(key).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}

export function shortDate(key) {
  return parseKey(key).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function mealForHour(hour) {
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 19) return "snacks";
  return "dinner";
}
