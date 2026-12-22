import { buildIndex, hydrateFood } from "../domain/foodSearch";
import { customFoodGrams, customFoodPer100g } from "../domain/nutrition";

// The bundled food list is a static file rather than a JS import: 33 KB over
// the wire, fetched once, kept by the service worker, and never in the way of
// first paint.
const URL = "/data/foods.json";
let promise = null;

export function loadFoods() {
  promise ||= fetch(URL)
    .then((r) => {
      if (!r.ok) throw new Error(`foods ${r.status}`);
      return r.json();
    })
    .then(({ foods }) => {
      const list = foods.map(hydrateFood);
      return { foods: list, index: buildIndex(list) };
    })
    .catch((err) => {
      promise = null; // let the next caller retry
      throw err;
    });
  return promise;
}

export function customToFood(f) {
  const grams = customFoodGrams(f);
  return {
    id: f.id,
    name: f.name,
    aliases: [],
    per100g: customFoodPer100g(f),
    category: "mine",
    diet: "v",
    servings: [{ label: `${f.defaultAmount || 100} ${f.defaultUnit || "g"}`, grams }],
    source: "mine",
  };
}

export function productToFood(p) {
  return {
    id: `off-${p.code || p.name}`,
    name: p.name,
    aliases: [],
    brand: p.brand,
    per100g: p.per100g,
    category: "packaged",
    diet: "n", // unknown, so never suggested to vegetarians
    servings: p.servingGrams && p.servingGrams <= 1000 ? [{ label: p.servingLabel || "1 serving", grams: p.servingGrams }] : [],
    source: "off",
  };
}

async function off(params, signal) {
  const res = await fetch(`/api/off?${params}`, { signal });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Product lookup failed.");
  return (data?.products || []).map(productToFood);
}

export const searchPackaged = (q, signal) => off(new URLSearchParams({ q }), signal);
export const lookupBarcode = async (barcode) => (await off(new URLSearchParams({ barcode })))[0] || null;
