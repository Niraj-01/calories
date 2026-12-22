import test from "node:test";
import assert from "node:assert/strict";
import { parseMealText, rescaleItem } from "../../src/domain/mealParser.js";
import { index } from "./helpers.js";

const parse = (t) => parseMealText(t, index);
const brief = (t) => parse(t).items.map((i) => [i.matchedName, i.grams]);

test("splits a typical Indian lunch into items with household portions", () => {
  const r = parse("2 rotis, a bowl of dal and a cup of chai");
  assert.equal(r.complete, true);
  assert.deepEqual(brief("2 rotis, a bowl of dal and a cup of chai"), [
    ["Roti", 80],
    ["Dal tadka", 150],
    ["Chai with milk and sugar", 150],
  ]);
  assert.equal(r.items[0].calories, 211);
});

test("rice is rice, not rice cakes", () => {
  // The first version matched "rice" to "Rice Cakes (Plain)": 387 kcal/100 g.
  const [rice] = parse("1 bowl rice").items;
  assert.equal(rice.matchedName, "Plain rice");
  assert.equal(rice.per100g.calories, 130);
});

test("explicit weights beat household measures", () => {
  assert.deepEqual(brief("200g chicken breast"), [["Chicken Breast", 200]]);
  assert.deepEqual(brief("250 ml milk"), [["Cow milk", 250]]);
  assert.deepEqual(brief("0.5 kg curd"), [["Curd", 500]]);
});

test("quantities: words, fractions, Hindi numbers, multipliers", () => {
  assert.equal(brief("half bowl rajma")[0][1], 75);
  assert.equal(brief("half a bowl of rajma")[0][1], 75);
  assert.equal(brief("1½ bowl rajma")[0][1], 225);
  assert.equal(brief("do roti")[0][1], 80);
  assert.equal(brief("3x idli")[0][1], 120);
  assert.equal(brief("idli x3")[0][1], 120);
  assert.equal(brief("a couple of bananas")[0][1], 200);
});

test("reads the meal out of the sentence", () => {
  assert.equal(parse("for breakfast I had 3 idli and coffee").meal, "breakfast");
  assert.equal(parse("dinner: 2 chapati with palak paneer").meal, "dinner");
  assert.equal(parse("2 chapati with palak paneer").meal, null);
});

test("spelling variants and typos land on the same food", () => {
  for (const s of ["aloo paratha", "aloo parantha", "alu paratha", "aloo parathas"]) {
    assert.equal(parse(s).items[0]?.matchedName, "Aloo paratha", s);
  }
  assert.equal(parse("chiken biryani").items[0]?.matchedName, "Chicken biryani");
  assert.equal(parse("chicken biriyani").items[0]?.matchedName, "Chicken biryani");
  assert.equal(parse("palak panner").items[0]?.matchedName, "Palak paneer");
});

test("hands over anything it can't fully explain", () => {
  for (const s of [
    "2 rotis and some zorblax stew",
    "chai without sugar",
    "same as yesterday",
    "make that 3",
    "chicken",
    "how much protein is in paneer?",
    "what should I eat for dinner",
    "hello",
    "",
  ]) {
    assert.equal(parse(s).complete, false, s);
  }
  assert.deepEqual(parse("2 rotis and zorblax stew").unresolved, ["zorblax stew"]);
});

test("a dish with 'and' in its name stays whole", () => {
  assert.equal(parse("bread and butter pudding").items.length, 1);
});

test("absurd amounts are rejected, not logged", () => {
  assert.equal(parse("900 rotis").complete, false);
  assert.equal(parse("9 kg rice").complete, false);
});

test("rescaling a portion keeps the per-100 g basis", () => {
  const [roti] = parse("2 rotis").items;
  assert.equal(rescaleItem(roti, 40).calories, 106);
  assert.equal(rescaleItem(roti, "").grams, 80);
});

test("pairs said as one word are two foods, but only real pairs", () => {
  assert.deepEqual(brief("dal chawal"), [["Dal tadka", 150], ["Plain rice", 150]]);
  assert.deepEqual(brief("butter chicken with 2 naan"), [["Butter chicken", 180], ["Naan", 106]]);
  assert.equal(parse("egg rice").complete, false);
});

test("'10 almonds' weighs what ten almonds weigh", () => {
  assert.deepEqual(brief("10 almonds"), [["Almonds (IFCT)", 12]]);
  assert.deepEqual(brief("tea"), [["Chai with milk and sugar", 150]]);
});

test("a dish with no known serving asks instead of assuming 100 g", () => {
  assert.equal(parse("pav bhaji").complete, false);
  assert.deepEqual(brief("300g pav bhaji"), [["Pav bhaji", 300]]);
});

test("a bowl of oats is not a bowl of dry oats", () => {
  assert.equal(parse("a bowl of oats").complete, false);
  assert.deepEqual(brief("40g oats"), [["Oats", 40]]);
  assert.deepEqual(brief("1 scoop whey protein"), [["Whey Protein Powder", 30]]);
});
