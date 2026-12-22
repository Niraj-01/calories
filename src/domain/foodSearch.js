import { num, scaleMacros } from "./nutrition.js";

// Search over the bundled food list. Two callers with different needs share it:
// search-as-you-type wants everything plausible, the meal parser wants only a
// food it can safely log without asking. Both read `score`.

// One canonical token per ingredient or spelling, so "aloo parantha" and
// "potato paratha" are the same query.
const SYNONYMS = {
  chapathi: "chapati", chappati: "chapati", phulka: "chapati", dahi: "curd", yogurt: "curd", yoghurt: "curd",
  parantha: "paratha", prantha: "paratha", paranthas: "paratha", channa: "chana", chhole: "chole", choley: "chole",
  chholay: "chole", gobi: "cauliflower", gobhi: "cauliflower", ghobi: "cauliflower", phoolgobhi: "cauliflower",
  pulav: "pulao", pulaav: "pulao", pilaf: "pulao", biriyani: "biryani", briyani: "biryani", biriani: "biryani",
  daal: "dal", dhal: "dal", daliya: "dalia", sabji: "sabzi", subzi: "sabzi", subji: "sabzi", bhaji: "sabzi",
  puri: "poori", poori: "poori", wada: "vada", vadai: "vada", kichdi: "khichdi", khichri: "khichdi",
  khichadi: "khichdi", kichadi: "khichdi", rajmah: "rajma", panner: "paneer", panir: "paneer",
  omelet: "omelette", omlet: "omelette", omlette: "omelette", sandwhich: "sandwich", sandwhiches: "sandwich",
  aloo: "potato", alu: "potato", aaloo: "potato", batata: "potato", palak: "spinach", matar: "pea", mutter: "pea",
  mattar: "pea", methi: "fenugreek", chawal: "rice", bhaat: "rice", anda: "egg", ande: "egg", murgh: "chicken",
  murg: "chicken", doodh: "milk", kela: "banana", kele: "banana", seb: "apple", aam: "mango", machli: "fish",
  machhi: "fish", gajar: "carrot", suji: "semolina", sooji: "semolina", rava: "semolina", rawa: "semolina",
  pyaaz: "onion", pyaz: "onion", kanda: "onion", tamatar: "tomato", baingan: "brinjal", eggplant: "brinjal",
  bhindi: "okra", nariyal: "coconut", cheeni: "sugar", chini: "sugar", kaju: "cashew", badam: "almond",
  chai: "tea", chaai: "tea", kaapi: "coffee", pakoda: "pakora", pakode: "pakora", bhajiya: "pakora", bhajji: "pakora",
  bhajia: "pakora", idly: "idli", dosai: "dosa", chaas: "buttermilk", chaach: "buttermilk", moongfali: "peanut",
  groundnut: "peanut", soyabean: "soybean", chilli: "chili", chilly: "chili", veg: "vegetable", veggie: "vegetable",
  ragi: "ragi", curry: "curry", cooked: "", ka: "", ke: "", ki: "", aur: "", with: "", and: "", the: "", of: "",
  a: "", an: "", some: "", my: "", n: "",
};

const IRREGULAR = { tomatoes: "tomato", potatoes: "potato", mangoes: "mango", leaves: "leaf", loaves: "loaf" };
const KEEP_S = /(ss|us)$/;

function singular(t) {
  if (IRREGULAR[t]) return IRREGULAR[t];
  if (t.length > 4 && t.endsWith("ies")) return `${t.slice(0, -3)}${t === "cookies" ? "ie" : "y"}`;
  if (t.length > 4 && /(ch|sh|x|ss)es$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !KEEP_S.test(t)) return t.slice(0, -1);
  return t;
}

const tokenCache = new Map();
export function tokens(text) {
  const key = String(text || "");
  const hit = tokenCache.get(key);
  if (hit) return hit;
  const out = key
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((t) => {
      const s = singular(t);
      return SYNONYMS[t] ?? SYNONYMS[s] ?? s;
    })
    .filter(Boolean);
  if (tokenCache.size > 6000) tokenCache.clear();
  tokenCache.set(key, out);
  return out;
}

// Optimal string alignment distance: a swapped pair ("panner"/"pnaeer") is one typo.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = [], p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], p2[j - 2] + 1);
      }
      if (row[j] < best) best = row[j];
    }
    if (best > max) return max + 1;
    p2 = p1;
    p1 = row;
  }
  return p1[b.length];
}

function wordSim(q, w, typing) {
  if (q === w) return 1;
  if (typing && q.length >= 2 && w.startsWith(q)) return 0.9;
  if (q.length < 4 || w.length < 4) return 0;
  const max = q.length >= 7 ? 2 : 1;
  const d = distance(q, w, max);
  return d <= max ? 0.86 - 0.08 * (d - 1) : 0;
}

/** 0..1. 1 only when the query and the name are the same set of words. */
export function matchScore(queryTokens, nameTokens, { typing = false } = {}) {
  if (!queryTokens.length || !nameTokens.length) return 0;
  const used = new Set();
  let total = 0;
  for (const q of queryTokens) {
    let best = 0, at = -1;
    nameTokens.forEach((w, i) => {
      if (used.has(i)) return;
      const s = wordSim(q, w, typing);
      if (s > best) { best = s; at = i; }
    });
    if (at >= 0) used.add(at);
    total += best;
  }
  const covered = total / queryTokens.length; // how much of the query is explained
  const precise = used.size / nameTokens.length; // how much of the name was asked for
  return covered * (0.72 + 0.28 * precise);
}

const SOURCE_RANK = { mine: 5, staple: 4, ifct: 3, common: 2, indb: 1 };

export function hydrateFood(f) {
  return {
    id: f.id,
    name: f.n,
    aliases: f.a || [],
    per100g: { calories: f.k, protein: f.p, carbs: f.c, fat: f.f, fiber: f.b },
    category: f.g,
    diet: f.d,
    servings: (f.s || []).map(([label, grams]) => ({ label, grams })),
    estimated: !!f.est,
    dry: !!f.y, // values are for the dry product, before cooking or mixing
    source: f.src,
  };
}

export function buildIndex(foods) {
  return foods.map((food) => ({
    food,
    names: [food.name, ...(food.aliases || [])].map((text) => ({ text, tokens: tokens(text) })),
  }));
}

// Several aliases can tie once spellings are folded together ("Anda" and "Egg"
// are both egg). Show the one that looks like what was typed.
function literalOverlap(text, words) {
  const own = new Set(text.toLowerCase().split(/[^a-z0-9]+/).map(singular));
  return words.filter((w) => own.has(w)).length;
}

export function searchFoods(index, query, { limit = 25, min = 0.5, typing = true } = {}) {
  const q = tokens(query);
  if (!q.length) return [];
  const words = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular);
  const hits = [];
  for (const { food, names } of index) {
    let score = 0, matched = food.name;
    for (const { text, tokens: t } of names) {
      const s = matchScore(q, t, { typing });
      if (s > score || (s === score && s > 0 && literalOverlap(text, words) > literalOverlap(matched, words))) {
        score = s;
        matched = text;
      }
    }
    if (score >= min) hits.push({ food, score, matched });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      (SOURCE_RANK[b.food.source] || 0) - (SOURCE_RANK[a.food.source] || 0) ||
      a.food.name.length - b.food.name.length,
  );
  return hits.slice(0, limit);
}

// Strict: the food the user plainly means, or nothing. A loose guess here turns
// into a wrong number in someone's log, so "rice" must never become rice cakes.
export const CONFIDENT = 0.9;
export function bestFood(index, query, min = CONFIDENT) {
  const [top] = searchFoods(index, query, { limit: 1, min, typing: false });
  return top || null;
}

// "Dal tadka" was typed as "dal": show what they typed's food, by its best name.
export function displayName(hit) {
  return hit.matched && hit.matched !== hit.food.name ? hit.matched : hit.food.name;
}

export function defaultServing(food) {
  return food.servings?.[0] || { label: "100 g", grams: 100 };
}

export function servingMacros(food, grams) {
  return scaleMacros(food.per100g, num(grams, 100));
}
