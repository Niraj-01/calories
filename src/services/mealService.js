import { bestFood } from "../domain/foodSearch";
import { looksLikeQuestion, parseMealText } from "../domain/mealParser";
import { num, scaleMacros } from "../domain/nutrition";
import { loadFoods, searchPackaged } from "./foodIndex";

// Turning words or a photo into confirmable log items.
//
// Text is parsed on the device first. Only sentences the parser can't fully
// explain go to the AI, so the everyday "2 rotis and dal" is instant, works
// offline and costs nothing.

export class MealError extends Error {}

async function callApi(user, path, body) {
  if (user.isDemo) throw new MealError("That needs the AI, which is off in the demo. Sign in to use it.");
  let res;
  try {
    const token = await user.getIdToken();
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MealError("You're offline, so the AI can't be reached.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new MealError(data?.error || "The AI isn't available right now.");
  return data;
}

// A database row only replaces the AI's estimate when the two broadly agree. A
// big gap means they're different things: dry oats against a cooked bowl of
// oats is 5x, and the AI's portion is for the cooked bowl.
const AGREE = 1.8;
function agrees(db, ai) {
  if (!(ai > 0)) return true;
  if (db < 15 && ai < 15) return true;
  const r = db / ai;
  return r > 1 / AGREE && r < AGREE;
}

async function ground(item, index) {
  const base = { ...item, grams: num(item.grams, 100) || 100 };
  let food = index ? bestFood(index, item.query || item.name)?.food : null;
  if (food && !agrees(food.per100g.calories, item.per100g.calories)) food = null;
  if (!food && item.packaged) {
    try {
      const products = await searchPackaged(item.query, AbortSignal.timeout(3000));
      food = products.find((p) => agrees(p.per100g.calories, item.per100g.calories)) || null;
    } catch {
      // Slow or offline: keep the estimate.
    }
  }
  const per100g = food?.per100g || item.per100g;
  return {
    ...base,
    per100g,
    ...scaleMacros(per100g, base.grams),
    source: food ? "database" : "ai-estimate",
    matchedName: food?.name || null,
    estimated: food?.estimated || false,
    brand: food?.brand || "",
  };
}

async function groundAll(items) {
  const lib = await loadFoods().catch(() => null);
  return Promise.all(items.map((i) => ground(i, lib?.index)));
}

/**
 * @param messages transcript tail, [{ role, text }], last one the user's.
 * @returns {{ kind: "meal"|"chat", reply, meal, items, via: "device"|"ai", missed?: boolean }}
 *   missed: part of the sentence is not in items, and reply says which.
 */
export async function parseMeal(user, messages, context) {
  const text = messages[messages.length - 1].text;
  const lib = await loadFoods().catch(() => null);
  const local = lib ? parseMealText(text, lib.index) : null;
  const fromDevice = (reply, missed = false) => ({ kind: "meal", reply, meal: local.meal, items: local.items, via: "device", missed });

  if (local?.complete) return fromDevice("Got it. Check the portions and log it.");

  try {
    const data = await callApi(user, "/api/chat-log", { messages, localHour: new Date().getHours(), context });
    if (data.kind !== "meal") return { kind: "chat", reply: data.reply, meal: null, items: [], via: "ai" };
    return { kind: "meal", reply: data.reply, meal: data.meal, items: await groundAll(data.items), via: "ai" };
  } catch (err) {
    // The AI is down but part of the sentence was understood: offer that part.
    if (local?.items.length && !looksLikeQuestion(text)) {
      return fromDevice(`I couldn't place "${local.unresolved.join(", ")}", so it isn't below. Add it with the + on a meal.`, true);
    }
    throw err;
  }
}

// ─── Photos ──────────────────────────────────────────────────────────────────

const MAX_SIDE = 1280;

/** Shrink to about 200 KB. A raw phone photo is 4 to 10 MB for no extra accuracy. */
export async function shrinkImage(source) {
  const bitmap = source instanceof Blob ? await createImageBitmap(source, { imageOrientation: "from-image" }) : source;
  const w = bitmap.videoWidth || bitmap.width, h = bitmap.videoHeight || bitmap.height;
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas;
}

export async function analyzePhoto(user, canvas) {
  const image = canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  const data = await callApi(user, "/api/analyze-food", { image, mimeType: "image/jpeg" });
  return groundAll(data.items);
}
