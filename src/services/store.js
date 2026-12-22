import * as cloud from "./firestoreStore";
import * as demo from "./demoStore";

// Every screen reads and writes through here. The demo account uses the same
// calls against this browser's storage instead of Firestore.

export const DEMO_UID = "demo";
const via = (name) => (uid, ...args) => (uid === DEMO_UID ? demo : cloud)[name](uid, ...args);

export const getDayEntries = via("getDayEntries");
export const getDayRange = via("getDayRange");
export const getRecentDays = via("getRecentDays");
export const addEntries = via("addEntries");
export const updateEntry = via("updateEntry");
export const deleteEntry = via("deleteEntry");
export const getSettings = via("getSettings");
export const saveSettings = via("saveSettings");
export const getMyFoods = via("getMyFoods");
export const addMyFood = via("addMyFood");
export const updateMyFood = via("updateMyFood");
export const deleteMyFood = via("deleteMyFood");
export const getSavedMeals = via("getSavedMeals");
export const addSavedMeal = via("addSavedMeal");
export const deleteSavedMeal = via("deleteSavedMeal");
export const getChatMessages = via("getChatMessages");
export const addChatMessage = via("addChatMessage");
export const updateChatMessage = via("updateChatMessage");
export const clearChatMessages = via("clearChatMessages");
export { resetDemo } from "./demoStore";
