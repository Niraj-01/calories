// Which day Today should open on, handed over from History. Not a URL
// parameter: "/?d=…" would be a new page to fetch, and wouldn't open offline.
let pending = null;

export function openDay(router, date) {
  pending = date;
  router.push("/");
}

export function takePendingDay() {
  const d = pending;
  pending = null;
  return d;
}
