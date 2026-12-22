import { addDays, dateKey, lastNDays, parseKey } from "../domain/dates";
import { serializeSettings, normalizeSettings } from "../domain/goals";
import { scaleMacros } from "../domain/nutrition";
import { loadFoods } from "./foodIndex";

// The demo account: the same interface as firestoreStore, kept in this browser.
// It lets someone try the whole app without signing in, and lets the end-to-end
// tests run without Firebase.

const KEY = "calo:demo:v1";
let state = null;
let loading = null;

const newId = () => `d-${Math.random().toString(36).slice(2, 10)}`;
const clone = (x) => JSON.parse(JSON.stringify(x));

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage: the demo still works for this visit.
  }
}

// Small seeded generator so the demo looks the same on every machine.
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// [food name, grams] menus. Real foods from the bundled database.
const MENU = {
  breakfast: [
    [["Poha", 200], ["Chai with milk and sugar", 150]],
    [["Idli", 120], ["Sambar", 200], ["Coffee with milk and sugar", 150]],
    [["Aloo paratha", 110], ["Curd", 150]],
    [["Egg", 100], ["Whole Wheat Bread", 56], ["Chai with milk and sugar", 150]],
    [["Oats", 50], ["Cow milk", 250], ["Banana (robusta)", 100]],
    [["Upma", 200], ["Chai with milk and sugar", 150]],
  ],
  lunch: [
    [["Roti", 120], ["Dal tadka", 150], ["Potato cauliflower", 120], ["Curd", 100]],
    [["Plain rice", 200], ["Rajma curry", 200]],
    [["Chicken curry", 200], ["Plain rice", 200]],
    [["Chole", 180], ["Roti", 80]],
    [["Veg biryani", 280], ["Curd", 120]],
    [["Roti", 120], ["Palak paneer", 180]],
  ],
  snacks: [
    [["Chai with milk and sugar", 150], ["Almonds", 14]],
    [["Samosa", 55], ["Chai with milk and sugar", 150]],
    [["Apple", 150]],
    [["Whey Protein Powder", 30], ["Banana (robusta)", 100]],
    [["Guava", 140]],
  ],
  dinner: [
    [["Roti", 120], ["Paneer butter masala", 150]],
    [["Chicken Breast", 150], ["Roti", 80], ["Cucumber", 100]],
    [["Plain rice", 150], ["Dal tadka", 200], ["Curd", 100]],
    [["Masala dosa", 150], ["Sambar", 150]],
    [["Roti", 80], ["Egg curry", 200]],
  ],
  weekend: [
    [["Butter chicken", 220], ["Naan", 106], ["Gulab Jamun with khoya", 60]],
    [["Chicken biryani", 380], ["Salted lassi", 250]],
    [["Cheese pizza", 260]],
  ],
};

async function seed() {
  const { foods } = await loadFoods();
  const byName = new Map(foods.map((f) => [f.name, f]));
  const rand = rng(20261223);
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const today = dateKey();
  const logs = {};

  for (const day of lastNDays(75)) {
    if (day !== today && rand() < 0.07) continue; // people miss days
    const weekend = [0, 6].includes(parseKey(day).getDay());
    const list = [];
    for (const meal of ["breakfast", "lunch", "snacks", "dinner"]) {
      if (day === today && meal !== "breakfast" && meal !== "lunch") continue;
      if (meal === "snacks" && rand() < 0.3) continue;
      const menu = day === today ? MENU[meal][0] : meal === "dinner" && weekend ? pick(MENU.weekend) : pick(MENU[meal]);
      for (const [name, base] of menu) {
        const f = byName.get(name);
        if (!f) continue;
        const grams = day === today ? base : Math.round((base * (1.05 + rand() * 0.45)) / 5) * 5;
        list.push({
          id: newId(), name: f.name, brand: "", ...scaleMacros(f.per100g, grams),
          meal, servingAmount: grams, servingUnit: "g", source: "database",
        });
      }
    }
    logs[day] = list;
  }

  const settings = serializeSettings(
    normalizeSettings({
      displayName: "Demo", age: 21, gender: "male", height: 175, weight: 70, activityLevel: 1.375,
      weightGoal: "maintain", calorieGoal: 2320, macroSplit: "balanced", goalMode: "auto",
    }),
  );
  const item = (name, grams) => {
    const f = byName.get(name);
    return { name: f.name, grams, per100g: f.per100g, ...scaleMacros(f.per100g, grams) };
  };
  return {
    settings,
    logs,
    myFoods: [
      { id: newId(), name: "Mum's besan chilla", calories: 180, protein: 8, carbs: 22, fat: 6, fiber: 3, defaultAmount: 90, defaultUnit: "g" },
      { id: newId(), name: "Protein shake", calories: 250, protein: 32, carbs: 18, fat: 6, fiber: 1, defaultAmount: 1, defaultUnit: "serving" },
    ],
    savedMeals: [
      { id: newId(), name: "Usual breakfast", meal: "breakfast", items: [item("Poha", 200), item("Chai with milk and sugar", 150)] },
      { id: newId(), name: "Hostel lunch", meal: "lunch", items: [item("Roti", 120), item("Dal tadka", 150), item("Plain rice", 150)] },
    ],
    chat: [],
    seededOn: today,
  };
}

async function ready() {
  if (state) return state;
  loading ||= (async () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      // Re-seed when it goes stale, so the demo never opens on an empty week.
      if (saved?.logs && saved.seededOn >= addDays(dateKey(), -2)) state = saved;
    } catch {}
    if (!state) {
      state = await seed();
      persist();
    }
    return state;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export function resetDemo() {
  state = null;
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

async function mutate(fn) {
  const s = await ready();
  const out = fn(s);
  persist();
  return clone(out ?? null);
}

export const getDayEntries = async (_uid, date) => clone((await ready()).logs[date] || []);

export const addEntries = (_uid, date, entries) =>
  mutate((s) => {
    const saved = entries.map((e) => ({ id: newId(), ...e }));
    (s.logs[date] ||= []).push(...saved);
    return saved;
  });

export const updateEntry = (_uid, date, id, patch) =>
  mutate((s) => {
    s.logs[date] = (s.logs[date] || []).map((e) => (e.id === id ? { ...e, ...patch } : e));
  });

export const deleteEntry = (_uid, date, id) =>
  mutate((s) => {
    s.logs[date] = (s.logs[date] || []).filter((e) => e.id !== id);
  });

export async function getDayRange(_uid, startKey, endKey) {
  const { logs } = await ready();
  const out = {};
  for (let k = startKey; k <= endKey; k = addDays(k, 1)) out[k] = clone(logs[k] || []);
  return out;
}

export const getRecentDays = (uid, n) => {
  const days = lastNDays(n);
  return getDayRange(uid, days[0], days[days.length - 1]);
};

export const getSettings = async () => clone((await ready()).settings);
export const saveSettings = (_uid, settings) =>
  mutate((s) => {
    s.settings = { ...s.settings, ...settings };
  });

const byName = (a, b) => a.name.localeCompare(b.name);
const library = (key) => ({
  list: async () => clone([...(await ready())[key]].sort(byName)),
  add: (_uid, data) =>
    mutate((s) => {
      const id = newId();
      s[key].push({ id, ...data });
      return id;
    }),
  update: (_uid, id, data) =>
    mutate((s) => {
      s[key] = s[key].map((x) => (x.id === id ? { ...x, ...data } : x));
    }),
  remove: (_uid, id) =>
    mutate((s) => {
      s[key] = s[key].filter((x) => x.id !== id);
    }),
});

const foods = library("myFoods");
export const getMyFoods = foods.list;
export const addMyFood = foods.add;
export const updateMyFood = foods.update;
export const deleteMyFood = foods.remove;

const meals = library("savedMeals");
export const getSavedMeals = meals.list;
export const addSavedMeal = meals.add;
export const deleteSavedMeal = meals.remove;

export const getChatMessages = async () => clone((await ready()).chat);
export const addChatMessage = (_uid, message) =>
  mutate((s) => {
    const id = newId();
    s.chat.push({ id, ...message });
    return id;
  });
export const updateChatMessage = (_uid, id, data) =>
  mutate((s) => {
    s.chat = s.chat.map((m) => (m.id === id ? { ...m, ...data } : m));
  });
export const clearChatMessages = () =>
  mutate((s) => {
    s.chat = [];
  });
