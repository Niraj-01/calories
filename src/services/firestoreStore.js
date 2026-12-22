import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";
import { addDays, dateKey, lastNDays, parseKey } from "../domain/dates";

/*
 * users/{uid}                                settings
 * users/{uid}/logs/{YYYY-MM-DD}/entries/{id} food log
 * users/{uid}/myFoods/{id}                   custom foods
 * users/{uid}/savedMeals/{id}                saved meals
 * users/{uid}/chatMessages/{id}              AI chat transcript
 *
 * Reads take { cache: true } to answer from the on-device copy alone, in a few
 * milliseconds. Screens paint from that, then revalidate. A cache read never
 * throws: it resolves to null when this device has nothing.
 */

const userDoc = (uid) => doc(db, "users", uid);
const sub = (uid, name) => collection(db, "users", uid, name);
const entriesRef = (uid, date) => collection(db, "users", uid, "logs", date, "entries");
const entryDoc = (uid, date, id) => doc(db, "users", uid, "logs", date, "entries", id);

async function read(q, cache) {
  if (!cache) return getDocs(q);
  try {
    return await getDocsFromCache(q);
  } catch {
    return null;
  }
}
const listOf = (snap) => snap && snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/*
 * Firestore saves a write on the device at once and queues it for the server,
 * but the promise only settles when the server answers. Offline that is never,
 * which used to leave the Log button spinning. So: wait long enough to hear
 * about a rejection, and otherwise treat "queued" as saved.
 */
const ACK_MS = 3500;
function queued(write) {
  write.catch(() => {}); // a late failure must not surface as an unhandled rejection
  if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve();
  return Promise.race([write, new Promise((r) => setTimeout(r, ACK_MS))]);
}

// ─── Log entries ─────────────────────────────────────────────────────────────

const MEAL_HOUR = { breakfast: 9, lunch: 13, snacks: 17, dinner: 20 };

// History is read by a createdAt range, so an entry added today for last Tuesday
// has to be dated last Tuesday or the range query would miss it. A device
// timestamp, not serverTimestamp(): until the server answers, a pending server
// timestamp sorts after every real one and a "<=" range silently drops it, so
// meals logged offline would vanish from History. loggedAt keeps server time.
function createdAtFor(date, meal, offset) {
  if (date === dateKey()) return Timestamp.fromMillis(Date.now() + offset);
  const d = parseKey(date);
  d.setHours(MEAL_HOUR[meal] ?? 12, 0, 0, offset);
  return Timestamp.fromDate(d);
}

export async function addEntries(uid, date, entries) {
  const batch = writeBatch(db);
  const saved = entries.map((entry, i) => {
    const ref = doc(entriesRef(uid, date));
    batch.set(ref, { ...entry, uid, createdAt: createdAtFor(date, entry.meal, i), loggedAt: serverTimestamp() });
    return { id: ref.id, ...entry };
  });
  await queued(batch.commit());
  return saved;
}

export async function updateEntry(uid, date, id, patch) {
  await queued(updateDoc(entryDoc(uid, date, id), patch));
}

export async function deleteEntry(uid, date, id) {
  await queued(deleteDoc(entryDoc(uid, date, id)));
}

export async function getDayEntries(uid, date, { cache = false } = {}) {
  return listOf(await read(query(entriesRef(uid, date), orderBy("createdAt", "asc")), cache));
}

/**
 * Entries for a range of days, keyed by day, empty days included. One
 * collection-group query instead of one read per day. The window is padded a
 * day each side because createdAt is an instant and the log day is local.
 */
export async function getDayRange(uid, startKey, endKey, { cache = false } = {}) {
  const out = {};
  for (let k = startKey; k <= endKey; k = addDays(k, 1)) out[k] = [];

  const lower = new Date(`${addDays(startKey, -1)}T00:00:00`);
  const upper = new Date(`${addDays(endKey, 1)}T23:59:59`);
  const snap = await read(
    query(
      collectionGroup(db, "entries"),
      where("uid", "==", uid),
      where("createdAt", ">=", Timestamp.fromDate(lower)),
      where("createdAt", "<=", Timestamp.fromDate(upper)),
    ),
    cache,
  );
  if (!snap) return null;
  snap.docs.forEach((d) => {
    const day = d.ref.path.split("/")[3];
    if (out[day]) out[day].push({ id: d.id, ...d.data() });
  });
  return out;
}

export const getRecentDays = (uid, n, opts) => {
  const days = lastNDays(n);
  return getDayRange(uid, days[0], days[days.length - 1], opts);
};

// ─── Settings ────────────────────────────────────────────────────────────────

// Several screens ask at once on start-up; share one server read for a moment.
let shared = null;
export async function getSettings(uid, { cache = false } = {}) {
  if (cache) {
    try {
      const snap = await getDocFromCache(userDoc(uid));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  }
  if (shared?.uid === uid && Date.now() - shared.at < 5000) return shared.promise;
  // {} for a user with no document yet. (This used to return a default calorie
  // goal, which made every new user look onboarded, so nobody saw onboarding.)
  const promise = getDoc(userDoc(uid)).then((s) => (s.exists() ? s.data() : {}));
  shared = { uid, at: Date.now(), promise };
  promise.catch(() => {
    if (shared?.promise === promise) shared = null;
  });
  return promise;
}

export async function saveSettings(uid, settings) {
  shared = null;
  await queued(setDoc(userDoc(uid), settings, { merge: true }));
}

// ─── Custom foods and saved meals ────────────────────────────────────────────

function library(name) {
  return {
    list: async (uid, { cache = false } = {}) => listOf(await read(query(sub(uid, name), orderBy("name", "asc")), cache)),
    add: async (uid, data) => {
      const ref = doc(sub(uid, name));
      await queued(setDoc(ref, { ...data, createdAt: serverTimestamp() }));
      return ref.id;
    },
    update: (uid, id, data) => queued(updateDoc(doc(db, "users", uid, name, id), data)),
    remove: (uid, id) => queued(deleteDoc(doc(db, "users", uid, name, id))),
  };
}

const foods = library("myFoods");
export const getMyFoods = foods.list;
export const addMyFood = foods.add;
export const updateMyFood = foods.update;
export const deleteMyFood = foods.remove;

const meals = library("savedMeals");
export const getSavedMeals = meals.list;
export const addSavedMeal = meals.add;
export const deleteSavedMeal = meals.remove;

// ─── Chat ────────────────────────────────────────────────────────────────────

export async function getChatMessages(uid, max = 50) {
  const snap = await getDocs(query(sub(uid, "chatMessages"), orderBy("createdAt", "desc"), limit(max)));
  return listOf(snap).reverse();
}

export async function addChatMessage(uid, message) {
  const ref = doc(sub(uid, "chatMessages"));
  await queued(setDoc(ref, { ...message, uid, createdAt: serverTimestamp() }));
  return ref.id;
}

export async function updateChatMessage(uid, id, data) {
  await queued(updateDoc(doc(db, "users", uid, "chatMessages", id), data));
}

export async function clearChatMessages(uid) {
  const { docs } = await getDocs(sub(uid, "chatMessages"));
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await queued(batch.commit());
  }
}

