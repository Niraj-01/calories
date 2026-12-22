import { bestFood, defaultServing, tokens } from "./foodSearch.js";
import { MEALS, num, scaleMacros } from "./nutrition.js";

/**
 * Turn "2 rotis, a bowl of dal and chai" into log items on the device.
 *
 * This handles the everyday case instantly, offline, for free. It is
 * deliberately cautious: anything it can't fully explain is returned in
 * `unresolved`, and the caller sends the whole sentence to the AI instead.
 */

const WORD_NUMBERS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, dozen: 12, couple: 2, half: 0.5, quarter: 0.25, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5,
  aadha: 0.5, adha: 0.5, dedh: 1.5, dhai: 2.5, single: 1, double: 2,
};
const FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.33, "⅔": 0.67 };

// alias -> [canonical unit, fallback grams when the food has no such serving]
const UNITS = {
  g: ["g", 1], gm: ["g", 1], gms: ["g", 1], gram: ["g", 1], grams: ["g", 1],
  kg: ["g", 1000], ml: ["g", 1], l: ["g", 1000], litre: ["g", 1000], liter: ["g", 1000],
  bowl: ["bowl", 150], bowls: ["bowl", 150], katori: ["bowl", 150], katoris: ["bowl", 150], vati: ["bowl", 150],
  cup: ["cup", 200], cups: ["cup", 200], mug: ["cup", 250], mugs: ["cup", 250],
  glass: ["glass", 250], glasses: ["glass", 250],
  plate: ["plate", 250], plates: ["plate", 250],
  tbsp: ["tablespoon", 15], tablespoon: ["tablespoon", 15], tablespoons: ["tablespoon", 15], spoon: ["tablespoon", 15],
  spoons: ["tablespoon", 15], chamach: ["tablespoon", 15],
  tsp: ["teaspoon", 5], teaspoon: ["teaspoon", 5], teaspoons: ["teaspoon", 5],
  slice: ["slice", 30], slices: ["slice", 30], scoop: ["scoop", 30], scoops: ["scoop", 30],
  handful: ["handful", 28], handfuls: ["handful", 28],
  piece: ["piece", 0], pieces: ["piece", 0], pc: ["piece", 0], pcs: ["piece", 0], nos: ["piece", 0],
  serving: ["piece", 0], servings: ["piece", 0], portion: ["piece", 0], portions: ["piece", 0],
};
const SIZES = { small: 0.75, chota: 0.75, chhota: 0.75, medium: 1, regular: 1, large: 1.3, big: 1.3, bada: 1.3 };

const FILLER = new Set(
  ("i ive had have having ate eat eaten eating drank drink took finished got just then also today tonight this morning " +
    "afternoon evening some my for in at around about approx approximately roughly was were it only plus maine khaya " +
    "khaye piya pee liya of fresh hot homemade ghar").split(" "),
);
const QUESTION = /\?|^\s*(how|what|what's|whats|why|when|which|who|can|could|should|is|are|does|do i|am i|will|tell me|suggest|give me|recommend)\b/i;
// Words that change the recipe or point back at an earlier message. The AI's job.
const NEEDS_AI = /\b(without|no|less|extra|same|again|instead|except|not|minus|make that|change|remove|leftover|low[- ]fat|sugar[- ]free|bina)\b/i;
const MEAL_WORDS = { breakfast: "breakfast", brunch: "lunch", lunch: "lunch", dinner: "dinner", supper: "dinner", snack: "snacks", snacks: "snacks" };

function readNumber(tok) {
  if (FRACTIONS[tok]) return FRACTIONS[tok];
  if (/^\d+\/\d+$/.test(tok)) {
    const [a, b] = tok.split("/").map(Number);
    return b ? a / b : null;
  }
  if (/^\d*\.?\d+$/.test(tok)) return Number(tok);
  return WORD_NUMBERS[tok] ?? null;
}

function lex(chunk) {
  return chunk
    .toLowerCase()
    .replace(/(\d)([½¼¾⅓⅔])/g, "$1 $2")
    .replace(/(\d)\s*x\b|\bx\s*(\d)/g, (_, a, b) => ` ${a || b} `)
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9./½¼¾⅓⅔' ]+/g, " ")
    .replace(/'/g, "")
    .split(/\s+/)
    .map((t) => t.replace(/^[.]+$|[.]+$/g, ""))
    .filter(Boolean);
}

function servingFor(food, unit) {
  return (food.servings || []).find((s) => {
    const l = s.label.toLowerCase();
    // Exact on purpose: a cookbook's "tall glass" of lassi is 420 g, a glass isn't.
    return l === unit || new RegExp(`^1 ${unit}\\b`).test(l);
  });
}

// Grams in a single countable one: "1 large egg", "Medium banana", "roti", or
// "10 almonds" divided by ten.
function gramsEach(food) {
  for (const { label, grams } of food.servings || []) {
    if (/\b(cup|tbsp|tsp|oz|bowl|glass|plate|handful|bottle)\b/i.test(label)) continue;
    const count = label.match(/^(\d+)\s+\D/);
    return count ? grams / Number(count[1]) : grams;
  }
  return defaultServing(food).grams;
}

function gramsFor(food, qty, unit, size) {
  let each;
  if (!unit) each = gramsEach(food) * size;
  else if (unit[0] === "g") return qty * unit[1];
  else if (unit[0] === "piece") each = gramsEach(food) * size;
  else each = (servingFor(food, unit[0])?.grams ?? unit[1]) * size;
  return qty * each;
}

function parseChunk(chunk, index) {
  const toks = lex(chunk);
  let qty = null, unit = null, size = 1;
  const words = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const n = readNumber(t);
    // "half" and "a" combine: "half a bowl", "one and a half" is left to the AI.
    if (n !== null) {
      if (qty === null) qty = n;
      else if (n < 1 && FRACTIONS[t]) qty += n;
      else if (qty < 1 && n === 1) { /* half a */ }
      else if (qty === 1 && WORD_NUMBERS[toks[i - 1]] === 1) qty = n;
      else return null;
      continue;
    }
    if (UNITS[t] && !unit) { unit = UNITS[t]; continue; }
    if (SIZES[t] && !words.length) { size = SIZES[t]; continue; }
    if (FILLER.has(t)) continue;
    words.push(t);
  }
  const query = words.join(" ");
  if (!tokens(query).length) return { empty: true };
  const hit = bestFood(index, query);
  if (!hit) return unit ? null : splitPair(words, qty, index);
  return makeItem(hit, { query, qty, unit, size });
}

// "dal chawal", "idli sambar", "chole bhature": two foods said as one. Only for
// a known staple followed by something it is always served with, so "egg rice"
// (a different dish) is never split into an egg and some rice.
const SERVED_WITH = new Set(["rice", "sambar", "chutney", "bhatura", "bhature", "poori", "naan", "roti", "chapati", "curd", "paratha"]);
function splitPair(words, qty, index) {
  if (words.length < 2 || words.length > 4 || words.some((w) => /^(with|and|aur|plus)$/.test(w))) return null;
  const last = words[words.length - 1];
  if (!SERVED_WITH.has(tokens(last)[0])) return null;
  const first = bestFood(index, words.slice(0, -1).join(" "));
  const second = bestFood(index, last === "bhature" ? "bhatura" : last);
  if (!first || !second || first.food.source !== "staple") return null;
  const a = makeItem(first, { query: words.slice(0, -1).join(" "), qty, unit: null, size: 1 });
  const b = makeItem(second, { query: last, qty: null, unit: null, size: 1 });
  return a && b ? { pair: [a, b] } : null;
}

function makeItem(hit, { query, qty, unit, size }) {
  // No known serving and none given: 100 g would be a made-up portion.
  if (!unit && !hit.food.servings.length) return null;
  // "A bowl of oats" is mostly water; the data is for dry oats.
  if (hit.food.dry && unit && unit[0] !== "g" && !servingFor(hit.food, unit[0]) && unit[0] !== "scoop" && !unit[0].endsWith("spoon")) return null;
  const q = qty ?? 1;
  if (!(q > 0) || (q > 60 && unit?.[0] !== "g")) return null;
  const grams = Math.round(gramsFor(hit.food, q, unit, size) * 10) / 10;
  if (!(grams >= 1) || grams > 3000) return null;

  return {
    name: hit.matched,
    query,
    quantity: q,
    unit: unit && unit[0] !== "g" && unit[0] !== "piece" ? unit[0] : unit?.[0] === "g" ? "g" : "piece",
    grams,
    per100g: hit.food.per100g,
    ...scaleMacros(hit.food.per100g, grams),
    confidence: qty === null && !unit ? "medium" : "high",
    source: "database",
    matchedName: hit.food.name,
    estimated: hit.food.estimated,
    servings: hit.food.servings,
  };
}

export function looksLikeQuestion(text) {
  return QUESTION.test(text || "");
}

/**
 * @returns {{ items: object[], unresolved: string[], meal: string|null, complete: boolean }}
 */
export function parseMealText(text, index) {
  const raw = String(text || "").trim();
  const none = { items: [], unresolved: raw ? [raw] : [], meal: null, complete: false };
  if (!raw || looksLikeQuestion(raw)) return none;

  let meal = null;
  const body = raw.replace(/\b(?:for |at |in )?(?:my )?(breakfast|brunch|lunch|dinner|supper|snacks?)\b:?/gi, (_, w) => {
    meal = MEAL_WORDS[w.toLowerCase()] || meal;
    return " ";
  });
  if (NEEDS_AI.test(body)) return { ...none, meal };

  const items = [], unresolved = [];
  const take = (piece) => {
    const r = parseChunk(piece, index);
    if (r?.empty) return true;
    if (r?.pair) { items.push(...r.pair); return true; }
    if (r) items.push(r);
    return !!r;
  };
  for (const part of body.split(/[,;\n+]|(?:\.\s)/)) {
    if (!part.trim()) continue;
    // Try the whole phrase first: "bread and butter pudding" is one food.
    if (take(part)) continue;
    const bits = part.split(/\s+(?:and|with|aur|plus|&|along with)\s+|\s*&\s*/i).filter((b) => b.trim());
    if (bits.length < 2) { unresolved.push(part.trim()); continue; }
    for (const b of bits) if (!take(b)) unresolved.push(b.trim());
  }
  return {
    items,
    unresolved,
    meal: MEALS.includes(meal) ? meal : null,
    complete: items.length > 0 && unresolved.length === 0,
  };
}

/** Change the portion of a parsed item on the confirm card. */
export function rescaleItem(item, newGrams) {
  const grams = Math.min(5000, Math.max(1, num(newGrams, item.grams) || item.grams));
  return { ...item, grams, ...scaleMacros(item.per100g, grams) };
}
