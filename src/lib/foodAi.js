import { MEALS } from "../domain/nutrition.js";

// Schema, portion guidance and output checks shared by the text and photo routes.

const MAX_ITEMS = 20;

export const ITEM_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING", description: "Display name, e.g. 'Roti'." },
    query: {
      type: "STRING",
      description:
        "Plain generic search term for a nutrition database, singular, lowercase, no quantity words. E.g. 'roti', 'dal tadka', 'milk tea'. For packaged products include the brand.",
    },
    quantity: { type: "NUMBER", description: "How many units, e.g. 2." },
    unit: { type: "STRING", description: "piece, bowl, cup, glass, plate, slice, g or ml." },
    grams: { type: "NUMBER", description: "Total edible weight in grams for the whole quantity (ml for liquids)." },
    per100g: {
      type: "OBJECT",
      description: "Nutrition per 100 g of this food as eaten.",
      properties: {
        calories: { type: "NUMBER" },
        protein: { type: "NUMBER" },
        carbs: { type: "NUMBER" },
        fat: { type: "NUMBER" },
        fiber: { type: "NUMBER" },
      },
      required: ["calories", "protein", "carbs", "fat", "fiber"],
    },
    packaged: { type: "BOOLEAN", description: "True only for a branded, packaged product." },
    confidence: { type: "STRING", enum: ["high", "medium", "low"] },
  },
  required: ["name", "query", "quantity", "unit", "grams", "per100g", "packaged", "confidence"],
};

export const PORTION_RULES = `- One item per distinct food. "2 rotis and dal" is two items, never one.
- grams is the total for the WHOLE quantity: "2 rotis" = 2 x 40 g = 80.
- Use realistic Indian and Western household portions. Reference points:
  roti/chapati 40 g each, naan 90 g, bowl of cooked rice 150 g, bowl (katori) of dal 150 g,
  bowl of sabzi 120 g, idli 40 g, dosa 90 g, samosa 55 g, egg 50 g, slice of bread 30 g,
  cup of chai with milk and sugar 150 ml, glass of milk 250 ml, banana 100 g, apple 150 g,
  bowl of curd 150 g, tablespoon of oil or ghee 14 g.
- per100g is for 100 g of the food AS EATEN, not for the portion and not for dry ingredients.
  The app multiplies it by grams. Cooked dal is about 120 to 150 kcal, roti about 265 to 300,
  cooked rice about 130.
- confidence is "high" for a clearly identified food with a clear amount, "low" when you are
  guessing at the food or the amount.`;

function clamp(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

// The model's numbers feed someone's daily total, so nothing gets through unchecked.
export function sanitizeItem(raw) {
  const name = String(raw?.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return null;
  const p = raw?.per100g || {};
  const per100g = {
    protein: clamp(p.protein, 0, 100, 0),
    carbs: clamp(p.carbs, 0, 100, 0),
    fat: clamp(p.fat, 0, 100, 0),
    fiber: clamp(p.fiber, 0, 100, 0),
    calories: clamp(p.calories, 0, 900, 0), // 900 is pure fat; more is a mistake
  };
  // Energy has to roughly follow from the macros. When it doesn't, trust the
  // macros: a slipped digit in kcal is the common failure.
  const atwater = 4 * per100g.protein + 4 * per100g.carbs + 9 * per100g.fat;
  if (atwater > 20 && Math.abs(atwater - per100g.calories) > Math.max(40, 0.5 * atwater)) {
    per100g.calories = Math.round(Math.min(900, atwater));
  }
  return {
    name,
    query: String(raw?.query || name).trim().slice(0, 80).toLowerCase(),
    quantity: clamp(raw?.quantity, 0.1, 100, 1),
    unit: String(raw?.unit || "serving").trim().slice(0, 20),
    grams: Math.round(clamp(raw?.grams, 1, 5000, 100)),
    per100g,
    packaged: raw?.packaged === true,
    confidence: ["high", "medium", "low"].includes(raw?.confidence) ? raw.confidence : "medium",
  };
}

export function sanitizeItems(items) {
  return Array.isArray(items) ? items.slice(0, MAX_ITEMS).map(sanitizeItem).filter(Boolean) : [];
}

// Numbers only, so the client can't smuggle instructions into the system prompt.
export function sanitizeContext(raw) {
  if (!raw || typeof raw !== "object") return null;
  const n = (v) => Math.round(clamp(v, 0, 20000, 0));
  const pick = (o) => ({ calories: n(o?.calories), protein: n(o?.protein), carbs: n(o?.carbs), fat: n(o?.fat) });
  const goal = pick(raw.goal);
  if (!goal.calories) return null;
  return { goal, eaten: pick(raw.eaten), diet: ["veg", "egg"].includes(raw.diet) ? raw.diet : "any" };
}

export const validMeal = (meal, fallback) => (MEALS.includes(meal) ? meal : fallback);
