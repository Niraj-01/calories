import fs from "node:fs";
import { buildIndex, hydrateFood } from "../../src/domain/foodSearch.js";

const raw = JSON.parse(fs.readFileSync(new URL("../../public/data/foods.json", import.meta.url)));
export const foods = raw.foods.map(hydrateFood);
export const index = buildIndex(foods);
