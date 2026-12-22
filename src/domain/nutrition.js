// Pure nutrition arithmetic. Every screen goes through here, so a number on
// Today, in History and in an export is always the same number.

export const MEALS = ["breakfast", "lunch", "snacks", "dinner"];
export const MEAL_LABEL = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snacks",
  dinner: "Dinner",
};
export const MACROS = ["protein", "carbs", "fat"];

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

// Grams (or ml, treated as 1 g) in one of each unit. "serving" depends on the
// food, so it needs servingGrams.
export const UNIT_GRAMS = { g: 1, ml: 1, kg: 1000, l: 1000, oz: 28.35, cup: 240, tbsp: 15, tsp: 5 };

export function toGrams(amount, unit = "g", servingGrams = 100) {
  const per = UNIT_GRAMS[unit] ?? (num(servingGrams, 100) || 100);
  return num(amount) * per;
}

export function scaleMacros(per100g, grams) {
  const ratio = num(grams) / 100;
  return {
    calories: Math.round(num(per100g?.calories) * ratio),
    protein: round1(num(per100g?.protein) * ratio),
    carbs: round1(num(per100g?.carbs) * ratio),
    fat: round1(num(per100g?.fat) * ratio),
    fiber: round1(num(per100g?.fiber) * ratio),
  };
}

export function sumMacros(items = []) {
  const t = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const i of items) for (const k in t) t[k] += num(i?.[k]);
  return {
    calories: Math.round(t.calories),
    protein: round1(t.protein),
    carbs: round1(t.carbs),
    fat: round1(t.fat),
    fiber: round1(t.fiber),
  };
}

// A user's custom food stores macros for its default amount ("1 serving = 90
// kcal"). Everything downstream wants per-100 g, so convert once, here.
export function customFoodPer100g(food) {
  const grams = customFoodGrams(food);
  const f = 100 / grams;
  return {
    calories: num(food.calories) * f,
    protein: num(food.protein) * f,
    carbs: num(food.carbs) * f,
    fat: num(food.fat) * f,
    fiber: num(food.fiber) * f,
  };
}

export function customFoodGrams(food) {
  const g = toGrams(num(food.defaultAmount, 100) || 100, food.defaultUnit || "g", 100);
  return g > 0 ? g : 100;
}

// Log entries store already-scaled macros. Changing the portion later only
// needs the ratio, so old entries (which kept no per-100 g basis) edit fine.
export function rescaleEntry(entry, newAmount) {
  const old = num(entry.servingAmount, 0);
  const next = num(newAmount, 0);
  if (!old || !next) return { ...entry };
  const r = next / old;
  return {
    ...entry,
    servingAmount: Math.round(next * 100) / 100,
    calories: Math.round(num(entry.calories) * r),
    protein: round1(num(entry.protein) * r),
    carbs: round1(num(entry.carbs) * r),
    fat: round1(num(entry.fat) * r),
    fiber: round1(num(entry.fiber) * r),
  };
}

// The one place an entry document is shaped.
export function buildEntry(food, { meal, grams, source } = {}) {
  const g = num(grams ?? food.grams, 100) || 100;
  const per100g = food.per100g || food.per_100g;
  const macros = per100g ? scaleMacros(per100g, g) : sumMacros([food]);
  return {
    name: String(food.name || "Food").slice(0, 120),
    brand: String(food.brand || "").slice(0, 80),
    ...macros,
    meal: MEALS.includes(meal) ? meal : "snacks",
    servingAmount: Math.round(g * 10) / 10,
    servingUnit: "g",
    source: source || food.source || "user",
  };
}

// Copy an entry to another day or meal without its identity.
export function cloneEntry(entry, meal = entry.meal) {
  return {
    name: entry.name,
    brand: entry.brand || "",
    calories: num(entry.calories),
    protein: num(entry.protein),
    carbs: num(entry.carbs),
    fat: num(entry.fat),
    fiber: num(entry.fiber),
    meal,
    servingAmount: num(entry.servingAmount, 100) || 100,
    servingUnit: entry.servingUnit || "g",
    source: entry.source || "copy",
  };
}
