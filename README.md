# Calories

A calorie and macro tracker that knows Indian food. Type "2 rotis, a bowl of dal and chai", photograph your plate, scan a barcode, or search 1,049 foods.

![Today, search, insights and history](docs/screenshots.png)

Try it without an account: open the app with `/?demo=1`. The demo has 75 days of sample data and stays in your browser.

## What it does

- **Logs plain sentences on the device.** A small parser handles quantities, household measures (katori, glass, plate), Hindi and English names, and typos. It's instant, works offline and costs nothing. Only sentences it can't fully explain go to Gemini.
- **Reads photos and barcodes with one camera.** Photos come back as separate items you can correct before logging.
- **Suggests what fits.** Real foods at real portions, matched to the calories and protein you have left and to your diet.
- **Works offline.** The app opens, searches, parses and logs with no connection, then syncs.
- **Shows patterns, not just charts.** Weekend drift, protein shortfall, which foods add up. Averages skip days you didn't log.
- **Keeps you in control.** Edit or undo anything, log to past days, save meals, export CSV, delete your account from Settings.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

The demo works straight away. For sign-in, put your own Firebase web config in `src/firebase.js`, turn on Google sign-in and Firestore, and deploy the rules:

```bash
firebase deploy --only firestore
```

AI features need a Gemini key on the server:

```bash
echo "GOOGLE_AI_API_KEY=..." >> .env.local
```

In production the key comes from Secret Manager. See `apphosting.yaml`.

## Test it

```bash
npm test                                   # 43 unit tests, no dependencies
npm run build && npm run test:e2e          # 28 browser tests
```

The browser tests need no Firebase project, emulator or API key. Signed-in tests run the real Firebase SDK in the browser and the real API routes, with stand-ins for Google's servers. They cover offline logging, accessibility (axe, light and dark) and API access control.

## How it fits together

```
app/                 routes and API
  api/chat-log       sentence or question -> Gemini -> checked items
  api/analyze-food   photo -> Gemini -> checked items
  api/off            Open Food Facts proxy
  api/account        account deletion
src/domain/          all the logic, no React or Firebase, unit tested
src/services/        Firestore, the demo store, food list, AI client
src/components/      screens
data/                hand-curated foods
scripts/build_food_db.py   builds public/data/foods.json
```

Every AI route checks the Firebase ID token and a daily limit (100 messages, 40 photos). The counter is in a collection users can't write to.

### How a sentence becomes numbers

1. The on-device parser tries it. If every word is explained, done.
2. Otherwise Gemini splits it into foods, portions and per-100 g estimates.
3. Each food is looked up in the bundled list. The list only replaces the estimate when the two are within 1.8x of each other. That stops a bowl of cooked oats being priced as dry oats.
4. Energy that doesn't follow from the macros is recalculated.
5. You see every item, where its number came from, and can change it before it's logged.

## Food data

| Source | Foods | Notes |
|---|---|---|
| Curated staples | 27 | `data/staples.json`, wins over everything else |
| Common foods | 75 | `data/common-foods.json` |
| Indian Food Composition Tables 2017 | 47 | Longvah et al., National Institute of Nutrition, via `@ifct2017/compositions` |
| Indian Nutrient Databank | 900 | Vijayakumar et al. 2024, [doi:10.1016/j.cdnut.2024.103790](https://doi.org/10.1016/j.cdnut.2024.103790) |

INDB can't be used as it comes. It adds up raw ingredients, so fried food carries the whole pan of oil: its poori is 738 kcal per 100 g. The build script:

- rescales 120 fried dishes to a realistic oil uptake (20 g per 100 g, or 12 g in gravy) and marks them as estimates
- drops 37 rows whose energy doesn't match their own macros
- drops uncooked mixes and duplicates
- tags veg, egg and non-veg from the actual ingredients

Household measures are typical values, not weighed ones.

**Before commercial use:** the INDB paper is CC BY 4.0, but its data repository has no licence file, and IFCT values belong to NIN. Ask both first.

## Not medical advice

Goals use the Mifflin-St Jeor equation, which is an estimate. The app won't suggest a deficit to anyone under 18 or underweight, or a deficit below 1,200 kcal (women) or 1,500 kcal (men).
