import { num } from "./nutrition.js";

// One goal engine. Onboarding and Settings used to run different BMR formulas,
// different deficits and different field names, so opening Settings could
// quietly change someone's target.

export const ACTIVITY = [
  { value: 1.2, key: "sedentary", title: "Sedentary", desc: "Desk job, little exercise" },
  { value: 1.375, key: "light", title: "Light", desc: "1 to 3 workouts a week" },
  { value: 1.55, key: "moderate", title: "Moderate", desc: "3 to 5 workouts a week" },
  { value: 1.725, key: "active", title: "Active", desc: "6 or more workouts a week" },
  { value: 1.9, key: "athlete", title: "Athlete", desc: "Physical job or two-a-days" },
];

export const GOAL_DELTA = { lose: -400, maintain: 0, gain: 250 };

export const SPLITS = {
  balanced: { label: "Balanced", protein: 0.25, carbs: 0.45, fat: 0.3 },
  highProtein: { label: "High protein", protein: 0.3, carbs: 0.4, fat: 0.3 },
  lowerCarb: { label: "Lower carb", protein: 0.3, carbs: 0.3, fat: 0.4 },
};

export const DEFAULT_CALORIES = 2000;

// Mifflin-St Jeor.
export function bmr({ weight, height, age, gender }) {
  const w = num(weight), h = num(height), a = num(age);
  if (!w || !h || !a) return null;
  return 10 * w + 6.25 * h - 5 * a + (gender === "female" ? -161 : 5);
}

export function bmi({ weight, height }) {
  const w = num(weight), h = num(height) / 100;
  return w && h ? w / (h * h) : null;
}

export function calorieFloor(gender) {
  return gender === "female" ? 1200 : 1500;
}

/**
 * Work out a daily target. `note` explains any safety adjustment so the UI can
 * say why the number isn't what the user might expect.
 */
export function calorieTarget(profile) {
  const base = bmr(profile);
  if (!base) return { calories: DEFAULT_CALORIES, bmr: null, tdee: null, note: null };
  const tdee = Math.round(base * (num(profile.activityLevel) || 1.375));
  let delta = GOAL_DELTA[profile.weightGoal] ?? 0;
  let note = null;

  if (delta < 0 && num(profile.age) < 18) {
    delta = 0;
    note = "Under 18, so this is a maintenance target. Talk to a doctor before eating in a deficit.";
  } else if (delta < 0 && bmi(profile) < 18.5) {
    delta = 0;
    note = "Your BMI is already in the underweight range, so this is a maintenance target.";
  }

  let calories = tdee + delta;
  const floor = calorieFloor(profile.gender);
  if (delta < 0 && calories < floor) {
    calories = Math.min(floor, tdee);
    note = `Held at ${calories.toLocaleString("en-IN")} kcal. Going lower isn't advised without medical supervision.`;
  }
  return { calories: Math.round(calories / 10) * 10, bmr: Math.round(base), tdee, note };
}

export function macroTargets(calories, split = "balanced") {
  const s = SPLITS[split] || SPLITS.balanced;
  return {
    protein: Math.round((calories * s.protein) / 4),
    carbs: Math.round((calories * s.carbs) / 4),
    fat: Math.round((calories * s.fat) / 9),
  };
}

export function defaultSplit(weightGoal) {
  return weightGoal === "lose" ? "highProtein" : "balanced";
}

export const caloriesFromMacros = ({ protein, carbs, fat }) =>
  Math.round(num(protein) * 4 + num(carbs) * 4 + num(fat) * 9);

/**
 * Read a stored settings doc from any version of the app into one shape.
 * v1 onboarding wrote goal/activity, v1 Settings wrote weightGoal/activityLevel.
 */
export function normalizeSettings(raw) {
  const s = raw || {};
  const weightGoal = ["lose", "maintain", "gain"].find((g) => g === (s.weightGoal || s.goal)) || "maintain";
  const activityLevel =
    num(s.activityLevel) || ACTIVITY.find((a) => a.key === s.activity)?.value || 1.375;
  const profile = {
    age: num(s.age) || null,
    gender: s.gender === "female" ? "female" : "male",
    height: num(s.height) || null,
    weight: num(s.weight) || null,
    weightGoal,
    activityLevel,
  };
  const calorieGoal = Math.round(num(s.calorieGoal)) || DEFAULT_CALORIES;
  const auto = calorieTarget(profile);
  // A stored number that the calculator wouldn't produce was set by hand (or by
  // the old formula). Either way it's what the user has been following: keep it.
  const goalMode = s.goalMode || (auto.bmr && auto.calories === calorieGoal ? "auto" : "custom");

  const hasMacros = num(s.macroProtein) && num(s.macroCarbs) && num(s.macroFat);
  const macroSplit = s.macroSplit || (hasMacros ? "custom" : defaultSplit(weightGoal));
  const macros =
    macroSplit === "custom" && hasMacros
      ? { protein: num(s.macroProtein), carbs: num(s.macroCarbs), fat: num(s.macroFat) }
      : macroTargets(calorieGoal, macroSplit);

  return {
    ...profile,
    displayName: s.displayName || "",
    calorieGoal,
    goalMode,
    macroSplit,
    macros,
    diet: ["veg", "egg"].includes(s.diet) ? s.diet : "any",
    onboarded: !!s.calorieGoal,
  };
}

export function serializeSettings(s) {
  return {
    displayName: s.displayName || "",
    age: s.age || null,
    gender: s.gender,
    height: s.height || null,
    weight: s.weight || null,
    weightGoal: s.weightGoal,
    activityLevel: s.activityLevel,
    calorieGoal: s.calorieGoal,
    goalMode: s.goalMode,
    macroSplit: s.macroSplit,
    macroProtein: s.macros.protein,
    macroCarbs: s.macros.carbs,
    macroFat: s.macros.fat,
    diet: s.diet,
  };
}

// "On target" means the same thing on every screen: within 10% of the goal.
export function dayStatus(calories, goal, hasEntries = calories > 0) {
  if (!hasEntries) return "empty";
  if (calories > goal * 1.1) return "over";
  if (calories < goal * 0.9) return "under";
  return "on";
}
