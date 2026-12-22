#!/usr/bin/env python3
"""Build public/data/foods.json, the food database that ships with the app.

Inputs
  --indb  folder: github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-
          (INDB.xlsx, recipes.xlsx). Vijayakumar et al. 2024,
          doi:10.1016/j.cdnut.2024.103790, article under CC BY 4.0.
  --ifct  index.csv from the npm package @ifct2017/compositions (MIT).
          Values from Longvah et al., Indian Food Composition Tables 2017, NIN.
  data/staples.json, data/common-foods.json   curated by hand, in this repo.

Usage
  pip install openpyxl
  python3 scripts/build_food_db.py --indb ../indb --ifct ../ifct/index.csv

Why this is not a straight import
  INDB adds up raw ingredients, so a deep-fried dish carries the whole pan of
  oil: its poori is 738 kcal per 100 g. Rows like that are rescaled to a
  realistic amount of absorbed oil and flagged `est`. Rows whose energy doesn't
  match their own macros, or that are clearly uncooked mixes, are dropped.
"""
import argparse, collections, csv, json, pathlib, re

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Grams of fat per 100 g left in the food after frying. Snacks and breads sit
# around 15-20 g in published analyses; gravies are diluted by the sauce.
FRIED_DRY, FRIED_WET = 20, 12
MAX_PLAUSIBLE_FAT = 37

PREFERRED = {"parantha/paratha": "paratha", "pakora/pakoda": "pakora",
             "biryani/biriyani": "biryani", "omelette/omlet": "omelette",
             "biriyani/biryani": "biryani", "suji/rava": "suji"}
SPELLING = [(r"\bchanna\b", "chana"), (r"\brajmah\b", "rajma"), (r"\bpoori\b", "poori"),
            (r"\bmacroni\b", "macaroni"), (r"\bespreso\b", "espresso"),
            (r"\bvegeterian\b", "vegetarian"), (r"\bkhitchdi\b", "khichdi"), (r"\bkhichri\b", "khichdi")]

NONVEG = re.compile(r"\b(chicken|mutton|lamb|goat|pork|beef|bacon|ham|salami|sausages?|fish|prawns?|"
                    r"shrimp|crab|tuna|keema|gelatine?|meat|anchov\w+|singhara fish)\b", re.I)
EGG = re.compile(r"\begg(s| white| whites| yolk)?\b", re.I)
FRIED_NAME = re.compile(r"poori|bhatura|pakora|vada|samosa|kachori|mathri|cutlet|fried|bonda|malpua|mal pua|"
                        r"gulab jamun|chips|appam|spring roll|kebab|bhel|papdi|bread roll|bun|aigrette|namak|"
                        r"cheese balls|gunjia|ghujia|fish|scotch|toast|burger|chaat|finger|roll", re.I)
WET_NAME = re.compile(r"curry|kofta|dum aloo|korma|kadhi|chaman|sabzi|pulao|spaghetti|raita|manchurian|yakhni|sweet and sour|"
                      r"chilli paneer|tomato fish|uttapam", re.I)
SKIP = re.compile(r"masala$|stock|premix|squash|powder|spice blend|icing|frosting|dressing|mayonnaise|filling|"
                  r"crust|flaky pastry|baghar|syrup|tadka|amylase|pulse mix|gravy for", re.I)
CONDIMENT = re.compile(r"chutney|pickle|sauce|achaar|\bdip\b|jam\b|jelly|murabba|marmalade|preserve", re.I)
SWEET = re.compile(r"halwa|kheer|burfi|ladoo|cake|cookie|biscuit|souffle|pudding|ice cream|mousse|tart|pie\b|"
                   r"pastry|custard|jamun|rasmalai|kulfi|shrikhand|brittle|chikki|candy|eclair|puff|meringue|"
                   r"gateau|malpua|murki|phirni|sorbet|cheesecake|pavlova|flan|rajbogh|dil bahar|rasgulla|"
                   r"sandesh|payasam|toffee|fudge|murabba|brownie|doughnut|gunjia|shahi tukre|cham cham|trifle|"
                   r"triffle|crumble|blancmange|swiss roll|modak|jalebi|charlotte|rabri|\bcream$|ginger bread", re.I)
DRINK = re.compile(r"\btea\b|coffee|lassi|shake|sharbat|juice|punch|cooler|lemonade|cocoa|\bnog\b|drink|"
                   r"buttermilk$|gin$|thandai|saffron milk|panna|smoothie|\bpani\b|sherbet|soda|mocktail", re.I)
# Dry-weight rows: cooked grain dishes can't be this carb-dense.
COOKED_GRAIN = re.compile(r"khichdi|daliya|porridge|rice|pulao|biryani|chawal|bhaat|upma|poha|noodle", re.I)


def tidy(s):
    s = re.sub(r"\s+", " ", s.replace("\u00a0", " ")).strip()
    for pat, rep in SPELLING:
        s = re.sub(pat, rep, s, flags=re.I)
    return s


def pick_variants(text):
    """'Plain parantha/paratha' -> ('Plain paratha', ['Plain parantha'])."""
    main, alts = [], []
    for tok in text.split(" "):
        if "/" in tok and re.fullmatch(r"[A-Za-z/-]+", tok):
            opts = tok.split("/")
            best = PREFERRED.get(tok.lower(), opts[0])
            if tok[0].isupper():
                best = best[0].upper() + best[1:]
            alts.append((len(main), [o for o in opts if o.lower() != best.lower()]))
            main.append(best)
        else:
            main.append(tok)
    out = []
    for i, others in alts:
        for o in others:
            out.append(" ".join(main[:i] + [o] + main[i + 1:]))
    return " ".join(main), out


RENAME = {"Dahi vadas/Dahi bhalla": "Dahi vada (Dahi bhalla)", "Ghujia/Lavang latika": "Lavang latika (Ghujia)",
          "Potato parantha/paratha (Aloo ka parantha/paratha)": "Potato paratha (Aloo paratha)",
          "Crispy okra/Crispy lady's fingers (Karare bhindi)": "Crispy okra (Karare bhindi, Bhindi fry)",
          "Sweet Lassi (Meethi lassi)": "Sweet lassi (Lassi, Meethi lassi)",
          "Lassi (salted)": "Salted lassi (Chaas, Buttermilk, Chaach, Mattha)",
          "Hot tea (Garam Chai)": "Tea, light (Garam chai)"}
# Rows that pass the checks but are wrong for logging: water counted into boiled
# eggs, and a dhokla at 55 kcal per 100 g.
DROP = {"ASC056", "BFP439", "ASC515"}


def split_name(raw):
    """English name plus the local names INDB puts in brackets."""
    raw = tidy(RENAME.get(tidy(raw), raw))
    aliases, qualifiers = [], []
    base = raw
    for group in re.findall(r"\(((?:[^()]|\([^()]*\))*)\)", raw):
        base = base.replace(f"({group})", " ")
        low = group.lower()
        if re.match(r"(toasted|salted|dry|stirred|steamed|grilled|with |indian style|english style|medium|thick|thin|fat free|vegetarian|baked|clear)", low):
            qualifiers.append(re.sub(r"\(.*?\)", "", group).strip())
            continue
        group = group.strip("() ")
        # "Meetha daliya/Dalia" is one name with variants; "A b/C d" is two names.
        parts = []
        for chunk in re.split(r"[;,]", group):
            sides = chunk.split("/")
            parts += sides if len(sides) > 1 and all(len(x.split()) > 1 for x in sides) else [chunk]
        for part in parts:
            part = part.strip()
            if len(part) > 2:
                m, more = pick_variants(part)
                aliases += [m, *more]
    base, more = pick_variants(tidy(base))
    base = base.strip(" ,-")
    if qualifiers:
        base += f" ({', '.join(qualifiers)})"
    seen, uniq = {base.lower()}, []
    for a in more + aliases:
        a = a.strip()
        if a and a.lower() not in seen:
            seen.add(a.lower())
            uniq.append(a[0].upper() + a[1:])
    return base[0].upper() + base[1:], uniq


def diets(folder):
    """'n' non-veg, 'e' egg, 'v' veg: from the recipe's actual ingredients."""
    ws = openpyxl.load_workbook(folder / "recipes.xlsx", read_only=True).active
    rows = ws.iter_rows(values_only=True)
    head = next(rows)
    i_code, i_name = head.index("recipe_code"), head.index("recipe_name")
    i_ing, i_fc, i_fn = head.index("ingredient_name_org"), head.index("food_code"), head.index("food_name")
    ings, names = collections.defaultdict(list), {}
    for r in rows:
        ings[r[i_code]].append((str(r[i_ing] or ""), str(r[i_fc] or ""), str(r[i_fn] or "")))
        names[r[i_code]] = str(r[i_name] or "")

    def level(code, depth=0):
        lv = 0
        for ing, fc, fn in ings.get(code, []):
            text = f"{ing} | {fn}"
            if re.search(r"without eggs?|eggless|eggplant|/besan|egg/milk|milk/egg", text, re.I):
                continue
            optional_stock = re.search(r"(water|vegetable|veg).{0,4}(or|/).{0,4}chicken stock", text, re.I)
            # IFCT codes are grouped by letter: N-S are poultry, meat and fish, M is egg.
            ifct_group = fc[0] if re.fullmatch(r"[A-Z]\d{3}", fc) else ""
            if (ifct_group in "NOPQRS" and ifct_group) or (NONVEG.search(text) and not optional_stock):
                return 2
            if ifct_group == "M" or EGG.search(text):
                lv = max(lv, 1)
            if depth < 3 and fc in ings and fc != code:
                lv = max(lv, level(fc, depth + 1))
        return lv

    out = {}
    for c in ings:
        lv = level(c)
        # The dish's own name is a second opinion; the stricter answer wins.
        if NONVEG.search(names[c]) and not re.search(r"vegetarian|vegeterian", names[c], re.I):
            lv = 2
        out[c] = "ven"[lv]
    return out


def r1(x):
    return round(float(x or 0) + 1e-9, 1)


def load_indb(folder, stats):
    ws = openpyxl.load_workbook(folder / "INDB.xlsx", read_only=True).active
    rows = ws.iter_rows(values_only=True)
    ix = {k: i for i, k in enumerate(next(rows))}
    diet, seen, out = diets(folder), set(), []
    for r in rows:
        get = lambda k: float(r[ix[k]] or 0)
        name, aliases = split_name(r[ix["food_name"]])
        k, p, c, f, fb = (get(x) for x in ("energy_kcal", "protein_g", "carb_g", "fat_g", "fibre_g"))
        skey = re.sub(r"[^a-z]", "", name.lower())
        if r[ix["food_code"]] in DROP or SKIP.search(name) or k <= 0:
            stats["not a dish"] += 1; continue
        if skey in seen:
            stats["duplicate"] += 1; continue
        atwater = 4 * p + 4 * c + 9 * f + 2 * fb
        if abs(atwater - k) > max(12, 0.18 * k) or p + c + f + fb > 101:
            stats["energy doesn't match macros"] += 1; continue
        if COOKED_GRAIN.search(name) and c > 45 and not SWEET.search(name):
            stats["dry weight, not cooked"] += 1; continue

        unit = tidy(str(r[ix["servings_unit"]] or "")).lower()
        grams = get("unit_serving_energy_kcal") / k * 100 if k else 0
        est = False
        fried = f > MAX_PLAUSIBLE_FAT or (f > 24 and FRIED_NAME.search(name))
        if fried:
            if CONDIMENT.search(name) or (SWEET.search(name) and not FRIED_NAME.search(name)) or f > 92:
                stats["implausible fat"] += 1; continue
            target = FRIED_WET if WET_NAME.search(name + " " + " ".join(aliases)) else FRIED_DRY
            keep = (100 - target) / (100 - f)
            p, c, fb, grams = p * keep, c * keep, fb * keep, grams / keep
            f = target
            k = 4 * p + 4 * c + 9 * f + 2 * fb
            est = True
            stats["frying oil rescaled"] += 1
        seen.add(skey)
        both = name + " | " + " | ".join(aliases)
        cat = ("drink" if DRINK.search(name) else "condiment" if CONDIMENT.search(name)
               else "sweet" if SWEET.search(both) else "dish")
        item = {"id": r[ix["food_code"]].lower(), "n": name}
        if aliases:
            item["a"] = aliases[:5]
        item |= {"k": round(k), "p": r1(p), "c": r1(c), "f": r1(f), "b": r1(fb),
                 "g": cat, "d": diet.get(r[ix["food_code"]], "v")}
        # A 340 g "piece" of rasgulla is the syrup in the bowl, not a serving.
        limit = 520 if re.search(r"bowl|plate|glass|cup|dish", unit) else 250
        unit = unit.replace("parantha", "paratha").replace("kabab", "kebab")
        if unit and unit != "none" and unit != "gm" and 5 <= grams <= limit:
            item["s"] = [[unit, round(grams)]]
        if est:
            item["est"] = 1
        out.append(item)
    return out


# IFCT raw foods people actually log: code, display name, aliases, category,
# diet, and typical household measures in grams (approximate edible portion).
IFCT = [
    ("L002", "Cow milk", ["Milk", "Doodh"], "drink", "v", [["glass", 250], ["cup", 200]]),
    ("L001", "Buffalo milk", ["Bhains ka doodh", "Full cream milk"], "drink", "v", [["glass", 250], ["cup", 200]]),
    ("L003", "Paneer", ["Cottage cheese (Indian)"], "protein", "v", [["cube", 15], ["bowl", 100]]),
    ("L004", "Khoya", ["Mawa", "Khoa"], "sweet", "v", [["tablespoon", 15]]),
    ("M004", "Boiled egg", ["Egg boiled", "Uble ande", "Anda", "Egg"], "protein", "e", [["egg", 50]]),
    ("M005", "Boiled egg white", ["Egg white"], "protein", "e", [["egg white", 33]]),
    ("M007", "Omelette", ["Egg omelette", "Omlet"], "protein", "e", [["egg", 60]]),
    ("E003", "Apple (Indian)", ["Apple", "Seb"], "fruit", "v", [["apple", 150]]),
    ("E012", "Banana (robusta)", ["Banana", "Kela"], "fruit", "v", [["banana", 100]]),
    ("E009", "Banana (nendran, montham)", ["Plantain ripe"], "fruit", "v", [["banana", 120]]),
    ("E016", "Custard apple", ["Sitaphal", "Sharifa"], "fruit", "v", [["fruit", 120]]),
    ("E019", "Dates", ["Khajoor"], "fruit", "v", [["date", 8]]),
    ("E020", "Fig", ["Anjeer"], "fruit", "v", [["fig", 40]]),
    ("E021", "Amla", ["Gooseberry"], "fruit", "v", [["amla", 35]]),
    ("E026", "Green grapes", ["Grapes", "Angoor"], "fruit", "v", [["bowl", 120]]),
    ("E028", "Guava", ["Amrood", "Peru"], "fruit", "v", [["guava", 140]]),
    ("E030", "Jackfruit, ripe", ["Kathal", "Fanas"], "fruit", "v", [["bowl", 120]]),
    ("E031", "Jamun", ["Jambu"], "fruit", "v", [["bowl", 100]]),
    ("E034", "Sweet lime", ["Mosambi"], "fruit", "v", [["fruit", 130]]),
    ("E035", "Litchi", ["Lychee"], "fruit", "v", [["litchi", 12], ["bowl", 100]]),
    ("E039", "Mango (kesar)", ["Mango", "Aam", "Alphonso mango"], "fruit", "v", [["mango", 180], ["bowl", 150]]),
    ("E045", "Muskmelon", ["Kharbooja"], "fruit", "v", [["bowl", 150]]),
    ("E047", "Orange (Indian)", ["Orange", "Santra"], "fruit", "v", [["orange", 120]]),
    ("E049", "Papaya", ["Papita"], "fruit", "v", [["bowl", 150]]),
    ("E051", "Pear", ["Nashpati"], "fruit", "v", [["pear", 150]]),
    ("E053", "Pineapple", ["Ananas"], "fruit", "v", [["slice", 80], ["bowl", 150]]),
    ("E054", "Plum", ["Aloo bukhara"], "fruit", "v", [["plum", 60]]),
    ("E055", "Pomegranate", ["Anaar"], "fruit", "v", [["bowl", 120]]),
    ("E058", "Raisins", ["Kishmish"], "fruit", "v", [["tablespoon", 10]]),
    ("E060", "Chikoo", ["Sapota", "Chiku"], "fruit", "v", [["chikoo", 90]]),
    ("E065", "Watermelon", ["Tarbooz", "Kalingad"], "fruit", "v", [["slice", 200], ["bowl", 150]]),
    ("H001", "Almonds (IFCT)", ["Almond", "Badam"], "nuts", "v", [["almond", 1.2], ["handful", 28]]),
    ("H005", "Cashews", ["Cashew nut", "Kaju"], "nuts", "v", [["cashew", 1.6], ["handful", 28]]),
    ("H007", "Fresh coconut", ["Coconut", "Nariyal"], "nuts", "v", [["piece", 20]]),
    ("H012", "Peanuts", ["Groundnut", "Moongfali", "Shengdana"], "nuts", "v", [["handful", 28]]),
    ("H018", "Pistachios", ["Pista"], "nuts", "v", [["handful", 28]]),
    ("H021", "Walnuts (IFCT)", ["Walnut", "Akhrot"], "nuts", "v", [["half", 4], ["handful", 28]]),
    ("I001", "Jaggery", ["Gud", "Gur"], "condiment", "v", [["teaspoon", 7], ["piece", 10]]),
    ("I002", "Sugarcane juice", ["Ganne ka ras"], "drink", "v", [["glass", 250]]),
    ("K002", "Coconut water", ["Nariyal pani"], "drink", "v", [["glass", 250]]),
    ("A011", "Poha, dry", ["Rice flakes dry", "Chivda dry"], "grain", "v", [["bowl", 40]]),
    ("A012", "Murmura", ["Puffed rice", "Kurmura"], "grain", "v", [["bowl", 20]]),
    ("D043", "Cucumber (Indian)", ["Kheera", "Kakdi"], "veg", "v", [["cucumber", 150], ["bowl", 100]]),
    ("D076", "Tomato (Indian)", ["Tamatar"], "veg", "v", [["tomato", 80]]),
    ("F001", "Beetroot", ["Chukandar"], "veg", "v", [["bowl", 100]]),
    ("F013", "Sweet potato (Indian)", ["Shakarkand", "Ratalu"], "veg", "v", [["piece", 130]]),
    ("N003", "Chicken breast, raw", ["Raw chicken breast"], "protein", "n", [["piece", 120]]),
]


def load_ifct(path):
    rows = list(csv.reader(open(path, encoding="utf-8")))
    ix = {h.split("; ")[-1]: i for i, h in enumerate(rows[0])}
    by = {r[0]: r for r in rows[1:]}
    out = []
    for code, name, al, cat, diet, serv in IFCT:
        r = by[code]
        get = lambda k: float(r[ix[k]] or 0)
        out.append({"id": f"ifct-{code.lower()}", "n": name, "a": al, "k": round(get("enerc") / 4.184),
                    "p": r1(get("protcnt")), "c": r1(get("choavldf")), "f": r1(get("fatce")),
                    "b": r1(get("fibtg")), "g": cat, "d": diet, "s": serv, **({"y": 1} if "dry" in name else {})})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--indb", type=pathlib.Path, required=True)
    ap.add_argument("--ifct", type=pathlib.Path, required=True)
    args = ap.parse_args()
    stats = collections.Counter()

    staples = json.loads((ROOT / "data/staples.json").read_text())["foods"]
    common = json.loads((ROOT / "data/common-foods.json").read_text())["foods"]
    cats = {"Protein": "protein", "Grains & Carbs": "grain", "Fruits": "fruit", "Vegetables": "veg",
            "Dairy": "dairy", "Fats & Oils": "condiment", "Nuts & Seeds": "nuts", "Legumes": "protein",
            "Beverages": "drink", "Snacks & Other": "snack"}
    com = []
    for f in common:
        m, nm = f["per_100g"], f["name"]
        serv = []
        for s in f["common_servings"]:
            label = re.sub(r"\s*\(\d+\s*(g|ml)\)$", "", s["label"])
            if not re.fullmatch(r"\d+\s*(g|ml)", label):
                serv.append([label, s["grams"]])
        d = "n" if NONVEG.search(nm) or re.search(r"tuna|salmon|tilapia|turkey|shrimp|steak", nm, re.I) else "e" if EGG.search(nm) else "v"
        base = re.sub(r"\s*\(.*?\)", "", nm).strip()
        dry = {"y": 1} if re.search(r"^(Oats|Chia|Flax|Whey|Protein Shake)", nm) else {}
        com.append({"id": f"c-{f['id']}", "n": base, **dry, **({"a": [nm]} if base != nm else {}), "k": round(m["calories"]), "p": r1(m["protein"]), "c": r1(m["carbs"]),
                    "f": r1(m["fat"]), "b": r1(m["fiber"]), "g": cats[f["category"]], "d": d, "s": serv[:4]})

    ifct, indb = load_ifct(args.ifct), load_indb(args.indb, stats)
    staple_names = {n.lower() for s in [*staples, *ifct] for n in [s["n"], *s.get("a", [])]}
    kept = [x for x in indb if x["n"].lower() not in staple_names]
    stats["covered by a staple"] = len(indb) - len(kept)

    foods = ([{**f, "src": "staple"} for f in staples] + [{**f, "src": "common"} for f in com]
             + [{**f, "src": "ifct"} for f in ifct] + [{**f, "src": "indb"} for f in kept])
    assert len({f["id"] for f in foods}) == len(foods), "duplicate ids"
    out = ROOT / "public/data/foods.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"v": 1, "foods": foods}, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(foods)} foods, {out.stat().st_size // 1024} KB;",
          collections.Counter(f["src"] for f in foods), dict(stats))


if __name__ == "__main__":
    main()
