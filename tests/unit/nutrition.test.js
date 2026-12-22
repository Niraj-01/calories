import test from "node:test";
import assert from "node:assert/strict";
import { addDays, dateKey, isDateKey, lastNDays } from "../../src/domain/dates.js";
import { averages, bucketDays, findings, finishedDays, frequentFoods, summarizeDays, topFoods } from "../../src/domain/insights.js";
import { csvCell, logToCsv } from "../../src/domain/exportCsv.js";
import { applyChange } from "../../src/domain/settingsChange.js";
import { normalizeSettings } from "../../src/domain/goals.js";
import { buildEntry, customFoodPer100g, rescaleEntry, scaleMacros, sumMacros, toGrams } from "../../src/domain/nutrition.js";

test("a custom food logged at its own serving gives back its own numbers", () => {
  // v1 treated "90 kcal per 40 g" as 90 kcal per 100 g and logged 36.
  const food = { calories: 90, protein: 4, carbs: 12, fat: 3, defaultAmount: 40, defaultUnit: "g" };
  assert.equal(scaleMacros(customFoodPer100g(food), 40).calories, 90);
});

test("the 'serving' unit is never NaN", () => {
  const food = { calories: 250, protein: 10, carbs: 30, fat: 9, defaultAmount: 1, defaultUnit: "serving" };
  const e = buildEntry({ name: "Shake", per100g: customFoodPer100g(food) }, { meal: "lunch", grams: toGrams(1, "serving") });
  assert.equal(e.calories, 250);
  assert.equal(toGrams(2, "oz"), 56.7);
});

test("entries keep fibre and fall back to a valid meal", () => {
  const e = buildEntry({ name: "Oats", per100g: { calories: 389, protein: 17, carbs: 66, fat: 7, fiber: 10 } }, { grams: 40, meal: "brunch" });
  assert.equal(e.fiber, 4);
  assert.equal(e.meal, "snacks");
});

test("old entries rescale without a per-100 g basis", () => {
  const e = rescaleEntry({ name: "Roti", calories: 211, protein: 6.6, carbs: 40.5, fat: 3, servingAmount: 80 }, 40);
  assert.equal(e.calories, 106);
  assert.equal(e.protein, 3.3);
  assert.equal(rescaleEntry({ calories: 100 }, 50).calories, 100);
});

test("sums ignore junk", () => {
  assert.deepEqual(sumMacros([{ calories: 100, protein: 1.1 }, { calories: NaN }, null, { calories: "50" }]), {
    calories: 150, protein: 1.1, carbs: 0, fat: 0, fiber: 0,
  });
});

test("day keys", () => {
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(lastNDays(7, "2026-12-23").length, 7);
  assert.equal(lastNDays(7, "2026-12-23")[0], "2026-12-17");
  assert.equal(dateKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(isDateKey("2026-02-30"), false);
  assert.equal(isDateKey("../../x"), false);
});

test("a half-logged today doesn't drag the average down", () => {
  const range = { "2026-12-22": [entry("A", 2000)], "2026-12-23": [entry("B", 300)] };
  const days = summarizeDays(range, 2000);
  assert.deepEqual(finishedDays(days, "2026-12-23").map((d) => d.date), ["2026-12-22"]);
  assert.equal(finishedDays(days, "2026-12-24").length, 2);
  assert.equal(finishedDays(summarizeDays({ "2026-12-23": range["2026-12-23"] }, 2000), "2026-12-23").length, 1);
});

const entry = (name, calories, protein = 10, meal = "lunch") => ({ name, calories, protein, carbs: 10, fat: 5, fiber: 2, meal });

test("averages skip days with nothing logged", () => {
  const range = { "2026-11-21": [entry("A", 2000)], "2026-11-22": [], "2026-11-23": [entry("B", 1000)] };
  const a = averages(summarizeDays(range, 2000));
  assert.equal(a.calories, 1500);
  assert.equal(a.loggedDays, 2);
  assert.equal(a.onTarget, 1);
});

test("weekly buckets end on the last day", () => {
  const days = lastNDays(30, "2026-12-23").map((date) => ({ date, count: 1, calories: 100, protein: 5 }));
  const b = bucketDays(days, "week");
  assert.equal(b.at(-1).to, "2026-12-23");
  assert.equal(b.at(-1).logged, 7);
  assert.equal(b.length, 5);
});

test("frequent foods put this meal's regulars first", () => {
  const range = {
    "2026-12-21": [entry("Poha", 300, 5, "breakfast"), entry("Dal", 200), entry("Dal", 200)],
    "2026-12-22": [entry("Poha", 320, 5, "breakfast"), entry("Dal", 200)],
  };
  const f = frequentFoods(range, { meal: "breakfast" });
  assert.equal(f[0].entry.name, "Poha");
  assert.equal(f[0].entry.calories, 320);
  assert.equal(topFoods(range)[0].name, "Poha");
});

test("findings need data and spot a weekend pattern", () => {
  const range = {};
  for (const d of lastNDays(14, "2026-12-20")) {
    const wd = new Date(`${d}T12:00:00`).getDay();
    range[d] = [entry("Meal", wd === 0 || wd === 6 ? 2700 : 1900, 40)];
  }
  const f = findings(range, { goal: 2000, macros: { protein: 120, carbs: 200, fat: 60 } });
  assert.ok(f.some((x) => x.id === "weekend" && /800 kcal more/.test(x.body)));
  assert.ok(f.some((x) => x.id === "protein" && x.tone === "warn"));
  assert.deepEqual(findings({ "2026-12-20": [entry("Meal", 500)] }, { goal: 2000, macros: { protein: 100 } }), []);
});

test("CSV export quotes text and defuses formulas", () => {
  assert.equal(csvCell('Dal, "fried"'), '"Dal, ""fried"""');
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell(-5), "-5");
  const csv = logToCsv({ "2026-12-22": [entry("B", 2)], "2026-12-21": [entry("A", 1)] });
  assert.match(csv, /^\ufeffDate,Meal/);
  assert.deepEqual(csv.split("\r\n").slice(1).map((l) => l.slice(0, 10)), ["2026-12-21", "2026-12-22"]);
});

test("goals: auto follows the body, a typed number stays put, custom macros set calories", () => {
  const s = normalizeSettings({ age: 25, gender: "male", height: 175, weight: 70, activityLevel: 1.55, weightGoal: "maintain", calorieGoal: 2590 });
  assert.equal(s.goalMode, "auto");
  assert.ok(applyChange(s, { weight: 80 }).calorieGoal > 2590);
  const typed = applyChange(s, { calorieGoal: 2200, goalMode: "custom" });
  assert.equal(applyChange(typed, { weight: 80 }).calorieGoal, 2200);
  const macros = applyChange(s, { macros: { protein: 150, carbs: 200, fat: 60 } });
  assert.equal(macros.calorieGoal, 1940);
  assert.equal(macros.macroSplit, "custom");
});
