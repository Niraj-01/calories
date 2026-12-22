import { dateKey, parseKey } from "./dates.js";
import { dayStatus } from "./goals.js";
import { MACROS, num, sumMacros } from "./nutrition.js";

// Everything the Insights screen says, computed from the log. Averages are over
// days that were actually logged: counting empty days as zero made anyone who
// skipped a weekend look like they'd starved.

export function summarizeDays(range, goal) {
  return Object.keys(range)
    .sort()
    .map((date) => {
      const entries = range[date] || [];
      const t = sumMacros(entries);
      return { date, count: entries.length, ...t, status: dayStatus(t.calories, goal, entries.length > 0) };
    });
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Logged days that are finished. Today with only breakfast in it would drag an
 * average down and count as "under", so it waits until it reaches the goal.
 */
export function finishedDays(days, today = dateKey()) {
  const logged = days.filter((d) => d.count > 0);
  const done = logged.filter((d) => d.date !== today || d.status !== "under");
  return done.length ? done : logged;
}

export function averages(days) {
  const logged = finishedDays(days);
  const out = { loggedDays: logged.length, totalDays: days.length };
  for (const k of ["calories", "protein", "carbs", "fat", "fiber"]) out[k] = Math.round(mean(logged.map((d) => d[k])));
  out.onTarget = logged.filter((d) => d.status === "on").length;
  return out;
}

// Longer ranges are unreadable as one bar per day, so group into weeks or months.
export function bucketDays(days, size) {
  if (size === "day") {
    return days.map((d) => ({ key: d.date, from: d.date, to: d.date, calories: d.calories, protein: d.protein, logged: d.count > 0 ? 1 : 0, status: d.status }));
  }
  const groups = new Map();
  const n = days.length;
  days.forEach((d, i) => {
    // Weeks count back from the last day so the newest bucket is always full.
    const key = size === "week" ? `w${Math.floor((n - 1 - i) / 7)}` : d.date.slice(0, 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  });
  return [...groups.entries()].map(([key, ds]) => {
    const logged = ds.filter((d) => d.count > 0);
    return {
      key,
      from: ds[0].date,
      to: ds[ds.length - 1].date,
      calories: Math.round(mean(logged.map((d) => d.calories))),
      protein: Math.round(mean(logged.map((d) => d.protein))),
      logged: logged.length,
    };
  });
}

export function topFoods(range, key = "calories", limit = 5) {
  const by = new Map();
  let total = 0;
  for (const entries of Object.values(range)) {
    for (const e of entries) {
      const id = String(e.name || "").trim().toLowerCase();
      if (!id) continue;
      const row = by.get(id) || { name: e.name, count: 0, value: 0 };
      row.count += 1;
      row.value += num(e[key]);
      total += num(e[key]);
      by.set(id, row);
    }
  }
  return [...by.values()]
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((r) => ({ ...r, value: Math.round(r.value), share: total ? r.value / total : 0 }));
}

/** Foods the user logs often, newest version of each, for one-tap re-logging. */
export function frequentFoods(range, { limit = 12, meal = null } = {}) {
  const by = new Map();
  for (const date of Object.keys(range).sort()) {
    for (const e of range[date]) {
      const id = String(e.name || "").trim().toLowerCase();
      if (!id) continue;
      const row = by.get(id) || { count: 0, mealCount: 0 };
      row.count += 1;
      if (e.meal === meal) row.mealCount += 1;
      row.entry = e;
      row.last = date;
      by.set(id, row);
    }
  }
  return [...by.values()]
    .sort((a, b) => b.mealCount - a.mealCount || b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit);
}

export function mealShare(range) {
  const t = {};
  let total = 0;
  for (const entries of Object.values(range)) {
    for (const e of entries) {
      t[e.meal] = (t[e.meal] || 0) + num(e.calories);
      total += num(e.calories);
    }
  }
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, total ? v / total : 0]));
}

const kcal = (n) => `${Math.round(n).toLocaleString("en-IN")} kcal`;

/**
 * Up to `limit` plain-language findings, strongest first. Each needs enough
 * days behind it: with three days logged there is no weekend pattern to report.
 */
export function findings(range, { goal, macros }, limit = 4) {
  const days = summarizeDays(range, goal);
  const logged = finishedDays(days);
  const out = [];
  if (logged.length < 3) return out;
  const avg = averages(days);

  const weekend = logged.filter((d) => [0, 6].includes(parseKey(d.date).getDay()));
  const weekday = logged.filter((d) => ![0, 6].includes(parseKey(d.date).getDay()));
  if (weekend.length >= 2 && weekday.length >= 4) {
    const diff = mean(weekend.map((d) => d.calories)) - mean(weekday.map((d) => d.calories));
    if (Math.abs(diff) >= 150) {
      out.push({
        id: "weekend",
        weight: Math.abs(diff) / 200,
        tone: "info",
        title: diff > 0 ? "Weekends run higher" : "Weekends run lower",
        body: `You eat about ${kcal(Math.abs(diff))} ${diff > 0 ? "more" : "less"} on Saturdays and Sundays than on weekdays.`,
      });
    }
  }

  const hit = logged.filter((d) => d.protein >= macros.protein * 0.9).length;
  const rate = hit / logged.length;
  if (rate < 0.5) {
    out.push({
      id: "protein",
      weight: 2.2 - rate,
      tone: "warn",
      title: "Protein is falling short",
      body: `You reached ${macros.protein} g on ${hit} of ${logged.length} logged days. Your average is ${avg.protein} g.`,
    });
  } else if (rate >= 0.8) {
    out.push({
      id: "protein",
      weight: 1,
      tone: "good",
      title: "Protein is on point",
      body: `You reached your protein goal on ${hit} of ${logged.length} logged days.`,
    });
  }

  const gap = avg.calories - goal;
  if (Math.abs(gap) > goal * 0.1) {
    out.push({
      id: "gap",
      weight: 1.5 + Math.abs(gap) / goal,
      tone: "warn",
      title: gap > 0 ? "Average is above goal" : "Average is below goal",
      body: `Logged days average ${kcal(avg.calories)}, ${kcal(Math.abs(gap))} ${gap > 0 ? "over" : "under"} your ${kcal(goal)} goal.${gap < 0 ? " Check that every meal is getting logged." : ""}`,
    });
  } else {
    out.push({
      id: "gap",
      weight: 1.2,
      tone: "good",
      title: "Right around your goal",
      body: `Logged days average ${kcal(avg.calories)} against a goal of ${kcal(goal)}.`,
    });
  }

  const [top] = topFoods(range, "calories", 1);
  if (top && top.share >= 0.12) {
    out.push({
      id: "top",
      weight: 0.8 + top.share,
      tone: "info",
      title: `${top.name} adds up`,
      body: `Logged ${top.count} ${top.count === 1 ? "time" : "times"}, it makes up ${Math.round(top.share * 100)}% of your calories.`,
    });
  }

  const dinner = mealShare(range).dinner || 0;
  if (dinner >= 0.42 && logged.length >= 5) {
    out.push({
      id: "dinner",
      weight: 0.7 + dinner,
      tone: "info",
      title: "Dinner carries the day",
      body: `${Math.round(dinner * 100)}% of your calories come from dinner.`,
    });
  }

  if (logged.length >= 5 && avg.fiber < 20) {
    out.push({
      id: "fiber",
      weight: 0.9,
      tone: "info",
      title: "Fibre looks low",
      body: `About ${avg.fiber} g a day from logged foods. Dal, rajma, fruit and whole grains are easy ways up.`,
    });
  }

  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}

export function macroSplitPct(t) {
  const kc = { protein: num(t.protein) * 4, carbs: num(t.carbs) * 4, fat: num(t.fat) * 9 };
  const total = MACROS.reduce((s, k) => s + kc[k], 0);
  return Object.fromEntries(MACROS.map((k) => [k, total ? kc[k] / total : 0]));
}
