# Calories: notes for working in this repo

Next.js 16 (App Router, JavaScript), React 19, Firebase Auth and Firestore, Gemini on the server. CSS Modules and CSS variables, no UI or chart library. Hosted on Firebase App Hosting. See README.md for the overview.

## Scope

The app is macro-only on purpose. Water, weight, exercise, streaks and progress photos were removed in October 2026. Don't bring them back unless asked.

## Rules that keep it correct

- **Logic goes in `src/domain/`.** No React, Firebase or `@/` imports there, and relative imports need the `.js` extension, because Node runs the tests directly. Add a test with every rule.
- **Screens import from `src/services/store.js`**, never `firestoreStore` or `demoStore`. A new function has to exist in both and be listed in `store.js`.
- **Settings are read through `normalizeSettings()`** and written through `serializeSettings()`. Old documents use other field names.
- **Entries are shaped by `buildEntry()` or `cloneEntry()`.** Stored macros are already scaled to the portion.
- **A custom food's macros are for its default amount**, not per 100 g. Convert with `customFoodPer100g()`.
- **`createdAt` on entries is a device timestamp**, back-dated for past days. History reads a `createdAt` range, and a pending `serverTimestamp()` would drop out of it offline.
- **Wrap Firestore writes in `queued()`.** Their promises never settle offline.
- **Never drop a food silently.** If part of a sentence isn't understood, say which part.
- **Strict matching (`bestFood`) is for logging; loose matching (`searchFoods`) is for search.** Loosening the first puts wrong numbers in people's logs.
- **AI output is untrusted.** It goes through `sanitizeItems()`. New AI routes need `requireUser()` and `takeQuota()`.
- **Colour:** `--accent` fills shapes, `--accent-text` and `--accent-strong` are for text and buttons. Check light and dark. axe runs in the e2e suite.

## Data model

```
users/{uid}                                 settings (see src/domain/goals.js)
users/{uid}/logs/{YYYY-MM-DD}/entries/{id}  name, brand, calories, protein, carbs, fat, fiber,
                                            meal, servingAmount, servingUnit, source, uid, createdAt, loggedAt
users/{uid}/myFoods/{id}                    macros for defaultAmount + defaultUnit
users/{uid}/savedMeals/{id}                 name, meal, items[]
users/{uid}/chatMessages/{id}
usage/{uid}_{YYYY-MM-DD}                    AI call counts, server only
```

## Food list

`public/data/foods.json` is generated. Edit `data/*.json` or `scripts/build_food_db.py` and rebuild. The commands and sources are at the top of the script.

## Before you finish

```bash
npm run lint && npm test && npm run build && npm run test:e2e
```
