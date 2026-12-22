import { defaultServing } from "./foodSearch.js";
import { num, scaleMacros } from "./nutrition.js";

// "What can I still eat today?" Rank real foods, at real portions, by how well
// they fill what's left of the day's calories and macros.

const MEAL_CATEGORIES = new Set(["dish", "protein", "grain", "dairy", "fruit", "nuts", "snack"]);
const DIET_OK = { veg: ["v"], egg: ["v", "e"], any: ["v", "e", "n"] };
const RAW = /\b(raw|dry|powder|mix|flour)\b/i;

export function suggestFoods(foods, remaining, { diet = "any", limit = 3, exclude = [] } = {}) {
  const left = {
    calories: num(remaining.calories),
    protein: num(remaining.protein),
    carbs: num(remaining.carbs),
    fat: num(remaining.fat),
  };
  if (left.calories < 80) return [];
  const ok = DIET_OK[diet] || DIET_OK.any;
  const skip = new Set(exclude.map((n) => n.toLowerCase()));
  // How protein-heavy the rest of the day needs to be.
  const need = Math.min(1, (left.protein * 4) / left.calories);

  const scored = [];
  for (const food of foods) {
    if (!MEAL_CATEGORIES.has(food.category) || !ok.includes(food.diet)) continue;
    if (food.estimated || RAW.test(food.name) || !food.servings?.length || skip.has(food.name.toLowerCase())) continue;
    const s = defaultServing(food);
    if (s.grams < 25 || s.grams > 400) continue;
    const m = scaleMacros(food.per100g, s.grams);
    if (m.calories < 60 || m.calories > left.calories) continue;

    const share = (m.protein * 4) / m.calories;
    // Fat over budget hurts more than carbs over budget: it's harder to undo.
    const over = Math.max(0, m.fat - left.fat) * 9 + Math.max(0, m.carbs - left.carbs) * 4;
    const score =
      1.6 * (1 - Math.abs(share - Math.max(need, 0.15))) +
      0.6 * Math.min(1, m.protein / Math.max(12, left.protein * 0.6)) +
      0.3 * Math.min(1, m.calories / Math.min(left.calories, 350)) +
      (food.source === "staple" ? 0.35 : food.source === "indb" ? 0 : 0.12) -
      over / left.calories;
    scored.push({ food, grams: s.grams, serving: s.label, ...m, score });
  }
  scored.sort((a, b) => b.score - a.score);

  // One per category first, so the answer isn't three kinds of dal.
  const picked = [], seen = new Set();
  for (const x of scored) {
    if (picked.length >= limit) break;
    if (seen.has(x.food.category)) continue;
    seen.add(x.food.category);
    picked.push(x);
  }
  for (const x of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(x)) picked.push(x);
  }
  return picked;
}
