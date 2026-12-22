import test from "node:test";
import assert from "node:assert/strict";
import {
  bmr, calorieTarget, caloriesFromMacros, dayStatus, macroTargets, normalizeSettings, serializeSettings,
} from "../../src/domain/goals.js";

const base = { weight: 70, height: 175, age: 25, gender: "male", activityLevel: 1.55, weightGoal: "maintain" };

test("Mifflin-St Jeor", () => {
  assert.equal(bmr(base), 1673.75);
  assert.equal(bmr({ ...base, gender: "female" }), 1507.75);
  assert.equal(bmr({ ...base, weight: "" }), null);
});

test("deficit and surplus", () => {
  assert.equal(calorieTarget(base).calories, 2590);
  assert.equal(calorieTarget({ ...base, weightGoal: "lose" }).calories, 2190);
  assert.equal(calorieTarget({ ...base, weightGoal: "gain" }).calories, 2840);
});

test("never recommends an unsafe deficit", () => {
  const small = { weight: 55, height: 155, age: 60, gender: "female", activityLevel: 1.2, weightGoal: "lose" };
  assert.ok(calorieTarget(small).calories === 1200);
  assert.match(calorieTarget(small).note, /medical/);
  const teen = calorieTarget({ ...base, age: 16, weightGoal: "lose" });
  assert.equal(teen.calories, Math.round(teen.tdee / 10) * 10);
  const thin = calorieTarget({ ...base, weight: 50, weightGoal: "lose" });
  assert.equal(thin.calories, Math.round(thin.tdee / 10) * 10);
  assert.match(thin.note, /underweight/);
});

test("macro targets add back up to the calorie goal", () => {
  for (const split of ["balanced", "highProtein", "lowerCarb"]) {
    assert.ok(Math.abs(caloriesFromMacros(macroTargets(2100, split)) - 2100) <= 12, split);
  }
});

test("v1 onboarding docs keep their goal, activity and macros", () => {
  const s = normalizeSettings({ goal: "lose", activity: "light", gender: "male", age: 28, height: 170, weight: 70, calorieGoal: 1903, macroProtein: 143, macroCarbs: 190, macroFat: 63 });
  assert.equal(s.weightGoal, "lose");
  assert.equal(s.activityLevel, 1.375);
  assert.equal(s.calorieGoal, 1903);
  assert.equal(s.goalMode, "custom");
  assert.deepEqual(s.macros, { protein: 143, carbs: 190, fat: 63 });
});

test("v1 settings docs without macros get targets from their own calories", () => {
  const s = normalizeSettings({ weightGoal: "maintain", activityLevel: 1.55, calorieGoal: 2400 });
  assert.deepEqual(s.macros, macroTargets(2400, "balanced"));
  assert.equal(s.onboarded, true);
  assert.equal(normalizeSettings(null).onboarded, false);
});

test("save then load is lossless", () => {
  const s = normalizeSettings({ ...base, calorieGoal: 2590, macroSplit: "highProtein", diet: "veg", displayName: "N" });
  assert.deepEqual(normalizeSettings(serializeSettings(s)), s);
});

test("on target is within 10 percent", () => {
  assert.equal(dayStatus(2000, 2000), "on");
  assert.equal(dayStatus(2201, 2000), "over");
  assert.equal(dayStatus(1799, 2000), "under");
  assert.equal(dayStatus(0, 2000), "empty");
});
