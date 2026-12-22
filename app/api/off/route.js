import { compressedJson } from "@/src/lib/compressedJson";
import { fail } from "@/src/lib/api";

export const runtime = "nodejs";

// Proxy for Open Food Facts. It adds the User-Agent they require (browsers
// can't set one), a timeout, and caching, and trims the response to the few
// fields the app reads.
const BASE = "https://world.openfoodfacts.org";
const FIELDS = "code,product_name,brands,serving_size,serving_quantity,nutriments";
const HEADERS = { "User-Agent": "Calories/2.0 (https://github.com/Niraj-01/calories)" };

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? x : 0;
};

function slim(p) {
  const m = p?.nutriments || {};
  let kcal = n(m["energy-kcal_100g"]);
  if (!kcal && m["energy_100g"]) kcal = n(m["energy_100g"]) / 4.184;
  if (!p?.product_name || !kcal) return null;
  return {
    code: String(p.code || ""),
    name: String(p.product_name).slice(0, 120),
    brand: String(p.brands || "").split(",")[0].trim().slice(0, 60),
    servingLabel: String(p.serving_size || "").slice(0, 40),
    servingGrams: n(p.serving_quantity) || null,
    per100g: {
      calories: Math.round(kcal),
      protein: n(m.proteins_100g),
      carbs: n(m.carbohydrates_100g),
      fat: n(m.fat_100g),
      fiber: n(m.fiber_100g),
    },
  };
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const barcode = params.get("barcode");
  const q = (params.get("q") || "").trim().slice(0, 80);

  let url, maxAge;
  if (barcode !== null) {
    if (!/^\d{6,14}$/.test(barcode)) return fail("That isn't a valid barcode.", 400);
    url = `${BASE}/api/v2/product/${barcode}.json?fields=${FIELDS}`;
    maxAge = 86400;
  } else if (q.length >= 2) {
    const s = new URLSearchParams({ search_terms: q, search_simple: "1", action: "process", json: "1", page_size: "12", fields: FIELDS });
    url = `${BASE}/cgi/search.pl?${s}`;
    maxAge = 3600;
  } else {
    return fail("Missing barcode or search text.", 400);
  }

  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(7000) });
    if (res.status === 404) return compressedJson(request, { products: [] });
    if (!res.ok) throw new Error(`Open Food Facts responded ${res.status}`);
    const data = await res.json();
    const products = (barcode !== null ? [data.product] : data.products || []).map(slim).filter(Boolean);
    return compressedJson(request, { products }, { headers: { "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}` } });
  } catch (err) {
    console.error("/api/off", err?.message);
    return fail("Couldn't reach the product database.", 502);
  }
}
