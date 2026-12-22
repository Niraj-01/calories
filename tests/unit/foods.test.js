import test from "node:test";
import assert from "node:assert/strict";
import { bestFood, searchFoods, tokens } from "../../src/domain/foodSearch.js";
import { suggestFoods } from "../../src/domain/suggest.js";
import { foods, index } from "./helpers.js";

test("every food's energy agrees with its macros", () => {
  // The guard that caught INDB counting whole pans of frying oil.
  const bad = foods.filter((f) => {
    const m = f.per100g;
    const est = 4 * m.protein + 4 * m.carbs + 9 * m.fat + 2 * m.fiber;
    return Math.abs(est - m.calories) > Math.max(25, 0.25 * m.calories);
  });
  // Cocoa solids and fibre-heavy seeds legitimately drift from 4/4/9.
  assert.ok(bad.length <= 12, bad.map((f) => `${f.name} ${f.per100g.calories}`).join(", "));
});

test("no fried food still carries the whole pan of oil", () => {
  const oily = foods.filter((f) => ["dish", "sweet"].includes(f.category) && f.per100g.fat > 37);
  assert.deepEqual(oily.map((f) => f.name), []);
  const poori = foods.find((f) => f.name === "Poori");
  assert.ok(poori.per100g.calories > 280 && poori.per100g.calories < 380);
  assert.equal(poori.estimated, true);
});

test("ids are unique and servings are sane", () => {
  assert.equal(new Set(foods.map((f) => f.id)).size, foods.length);
  for (const f of foods) for (const s of f.servings) assert.ok(s.grams > 0 && s.grams <= 700, `${f.name} ${s.label}`);
});

test("search ranks the obvious food first", () => {
  const first = (q) => searchFoods(index, q)[0]?.food.name;
  assert.equal(first("rice"), "Plain rice");
  assert.equal(first("dal"), "Dal tadka");
  assert.equal(first("panee"), "Paneer");
  assert.match(first("egg"), /^(boiled )?egg$/i);
  assert.equal(first("chole"), "Chole");
  assert.equal(first("dahi"), "Curd");
  assert.ok(searchFoods(index, "gobhi").length >= 3);
});

test("Hindi and English names are the same tokens", () => {
  assert.deepEqual(tokens("Aloo Gobhi"), tokens("potatoes cauliflower"));
  assert.deepEqual(tokens("glass of doodh"), ["glass", "milk"]);
});

test("strict matching refuses loose guesses", () => {
  assert.equal(bestFood(index, "chicken"), null);
  assert.equal(bestFood(index, "pizza margherita deluxe"), null);
  assert.equal(bestFood(index, "chaat masala xyz"), null);
});

test("suggestions respect diet, budget and variety", () => {
  const left = { calories: 600, protein: 45, carbs: 60, fat: 20 };
  const veg = suggestFoods(foods, left, { diet: "veg", limit: 6 });
  assert.equal(veg.length, 6);
  assert.ok(veg.every((s) => s.food.diet === "v" && s.calories <= 600));
  assert.ok(new Set(veg.slice(0, 3).map((s) => s.food.category)).size === 3);
  assert.deepEqual(suggestFoods(foods, { calories: 40, protein: 10 }, {}), []);
});

test("a diet tag comes from the recipe, not just the name", () => {
  const by = (n) => foods.find((f) => f.name === n)?.diet;
  assert.equal(by("Mutton biryani"), "n");
  assert.equal(by("Pancake"), "e");
  assert.equal(by("Palak paneer"), "v");
  assert.equal(by("Eggless cake"), "v");
});
