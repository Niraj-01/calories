import { SPLITS, calorieTarget, caloriesFromMacros, macroTargets } from "./goals.js";
import { num } from "./nutrition.js";

/**
 * Apply a change to settings and recompute whatever follows from it. Only
 * "auto" goals react to body details; a number the user typed is theirs.
 */
export function applyChange(s, patch) {
  const next = { ...s, ...patch };
  if (next.goalMode === "auto") {
    const t = calorieTarget(next);
    if (t.bmr) next.calorieGoal = t.calories;
  }
  if (patch.macros) {
    // Custom macros define the calories, or the two goals would contradict.
    next.macroSplit = "custom";
    next.goalMode = "custom";
    next.calorieGoal = caloriesFromMacros(next.macros);
  } else if (patch.macroSplit === "custom") {
    next.goalMode = "custom";
    next.calorieGoal = caloriesFromMacros(next.macros);
  } else if (next.macroSplit !== "custom") {
    next.macros = macroTargets(next.calorieGoal, next.macroSplit);
  } else if (next.calorieGoal !== s.calorieGoal) {
    // Keep a custom ratio when the calorie goal moves under it.
    const k = next.calorieGoal / Math.max(caloriesFromMacros(s.macros), 1);
    next.macros = {
      protein: Math.round(num(s.macros.protein) * k),
      carbs: Math.round(num(s.macros.carbs) * k),
      fat: Math.round(num(s.macros.fat) * k),
    };
  }
  return next;
}

export const SPLIT_OPTIONS = [...Object.entries(SPLITS).map(([key, v]) => ({ key, label: v.label })), { key: "custom", label: "Custom" }];
