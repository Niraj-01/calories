"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/src/context/AuthContext";
import { displayName, searchFoods, buildIndex } from "@/src/domain/foodSearch";
import { frequentFoods } from "@/src/domain/insights";
import { MEAL_LABEL, cloneEntry, num, sumMacros } from "@/src/domain/nutrition";
import { customToFood, loadFoods, searchPackaged } from "@/src/services/foodIndex";
import { getMyFoods, getRecentDays, getSavedMeals } from "@/src/services/store";
import Icon from "@/src/components/ui/Icon";
import Sheet from "@/src/components/ui/Sheet";
import styles from "./AddSheet.module.css";

const TABS = [
  { key: "frequent", label: "Frequent" },
  { key: "meals", label: "Saved meals" },
  { key: "mine", label: "My foods" },
];
const STARTERS = ["Roti", "Dal", "Rice", "Curd", "Boiled egg", "Paneer", "Banana", "Chai"];

/**
 * The one place food gets added from: search, things you eat often, saved
 * meals, your own foods, and a way into the camera.
 *   onFood(food)       go on to choose a portion
 *   onEntries(entries) log these exactly as they are
 */
export default function AddSheet({ meal, onFood, onEntries, onCamera, onClose }) {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("frequent");
  const [lib, setLib] = useState(null);
  const [mine, setMine] = useState([]);
  const [saved, setSaved] = useState([]);
  const [recent, setRecent] = useState(null);
  const [packaged, setPackaged] = useState({ q: "", state: "idle", items: [] });
  const [quick, setQuick] = useState(null);
  const input = useRef(null);
  const label = MEAL_LABEL[meal];

  useEffect(() => {
    let live = true;
    const on = (set) => (v) => live && v && set(v);
    loadFoods().then(on(setLib)).catch(() => {});
    // Cached copies first so the sheet opens full; the server's version follows.
    for (const cache of [true, false]) {
      getMyFoods(user.uid, { cache }).then(on(setMine)).catch(() => {});
      getSavedMeals(user.uid, { cache }).then(on(setSaved)).catch(() => {});
      getRecentDays(user.uid, 45, { cache }).then(on(setRecent)).catch(() => {});
    }
    return () => {
      live = false;
    };
  }, [user]);

  const q = query.trim();
  const mineIndex = useMemo(() => buildIndex(mine.map(customToFood)), [mine]);
  const results = useMemo(
    () => (q.length >= 2 && lib ? searchFoods([...mineIndex, ...lib.index], q, { limit: 30 }) : []),
    [q, lib, mineIndex],
  );
  const frequent = useMemo(() => (recent ? frequentFoods(recent, { meal, limit: 15 }) : null), [recent, meal]);

  const findPackaged = async () => {
    setPackaged({ q, state: "loading", items: [] });
    try {
      const items = await searchPackaged(q);
      setPackaged({ q, state: "done", items });
    } catch (err) {
      setPackaged({ q, state: "error", items: [], error: err.message });
    }
  };

  const logNow = (entries, close) => {
    onEntries(entries);
    close();
  };

  const submitQuick = (e, close) => {
    e.preventDefault();
    if (!(num(quick.calories) > 0)) return;
    logNow(
      [
        {
          name: quick.name.trim() || "Quick add",
          brand: "",
          calories: Math.round(num(quick.calories)),
          protein: num(quick.protein),
          carbs: num(quick.carbs),
          fat: num(quick.fat),
          fiber: 0,
          meal,
          servingAmount: 1,
          servingUnit: "serving",
          source: "quick",
        },
      ],
      close,
    );
  };

  const foodRow = (food, close, { name = food.name, sub }) => (
    <li key={food.id}>
      <button type="button" className={styles.row} onClick={() => { onFood(food); close(); }}>
        <span className={styles.info}>
          <span className={styles.name}>{name}</span>
          <span className={styles.meta}>{sub}</span>
        </span>
        <span className={styles.kcal}>
          {Math.round(food.per100g.calories)}
          <small>per 100 g</small>
        </span>
      </button>
    </li>
  );

  const subFor = (hit) => {
    const shown = displayName(hit);
    const bits = [];
    if (hit.food.source === "mine") bits.push("Your food");
    if (shown !== hit.food.name) bits.push(hit.food.name);
    else if (hit.food.aliases[0]) bits.push(hit.food.aliases[0]);
    bits.push(`${Math.round(hit.food.per100g.protein)} g protein`);
    return bits.join(", ");
  };

  return (
    <Sheet title={`Add to ${label}`} onClose={onClose} tall initialFocus={input}>
      {(close) => (
        <>
          <div className={styles.searchRow}>
            <div className={styles.search}>
              <Icon name="search" size={18} />
              <input
                ref={input}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 1,000+ foods"
                aria-label="Search foods"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
              />
              {query && (
                <button type="button" onClick={() => { setQuery(""); input.current?.focus(); }} aria-label="Clear search">
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>
            <button type="button" className={styles.cam} onClick={() => { onCamera(); close(); }} aria-label="Scan a meal or barcode">
              <Icon name="scan" />
            </button>
          </div>

          {q.length >= 2 ? (
            <>
              <ul className={styles.list} aria-label="Results">
                {results.map((hit) => foodRow(hit.food, close, { name: displayName(hit), sub: subFor(hit) }))}
              </ul>
              {lib && !results.length && <p className={styles.note}>Nothing in the food list matches &ldquo;{q}&rdquo;.</p>}

              {packaged.q === q && packaged.state === "done" && (
                <>
                  <h3 className={styles.heading}>Packaged products</h3>
                  {packaged.items.length ? (
                    <ul className={styles.list}>
                      {packaged.items.map((f) => foodRow(f, close, { sub: f.brand || "Open Food Facts" }))}
                    </ul>
                  ) : (
                    <p className={styles.note}>No packaged product matches either. Try the barcode, or quick add it.</p>
                  )}
                </>
              )}
              {packaged.q === q && packaged.state === "error" && <p className={styles.note}>{packaged.error}</p>}
              {!(packaged.q === q && packaged.state === "done") && (
                <button type="button" className="btn btn-secondary btn-full" onClick={findPackaged} disabled={packaged.q === q && packaged.state === "loading"}>
                  {packaged.q === q && packaged.state === "loading" ? "Searching…" : "Search packaged products"}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="segmented" role="tablist" aria-label="Your foods">
                {TABS.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "frequent" &&
                (frequent?.length ? (
                  <ul className={styles.list}>
                    {frequent.map(({ entry, count }) => (
                      <li key={entry.name}>
                        <button type="button" className={styles.row} onClick={() => logNow([cloneEntry(entry, meal)], close)}>
                          <span className={styles.info}>
                            <span className={styles.name}>{entry.name}</span>
                            <span className={styles.meta}>
                              {Math.round(entry.servingAmount)} {entry.servingUnit || "g"}, logged {count === 1 ? "once" : `${count} times`}
                            </span>
                          </span>
                          <span className={styles.kcal}>{Math.round(entry.calories)}</span>
                          <span className={styles.plus}><Icon name="plus" size={16} width={2.6} /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={styles.starters}>
                    <p className={styles.note}>Foods you log often will show up here. Start with one of these:</p>
                    {STARTERS.map((s) => (
                      <button key={s} type="button" className={styles.starter} onClick={() => setQuery(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                ))}

              {tab === "meals" &&
                (saved.length ? (
                  <ul className={styles.list}>
                    {saved.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          className={styles.row}
                          onClick={() => logNow(m.items.map((i) => cloneEntry({ ...i, servingAmount: i.servingAmount ?? i.grams, source: "saved-meal" }, meal)), close)}
                        >
                          <span className={styles.info}>
                            <span className={styles.name}>{m.name}</span>
                            <span className={styles.meta}>{m.items.map((i) => i.name).join(", ")}</span>
                          </span>
                          <span className={styles.kcal}>{sumMacros(m.items).calories}</span>
                          <span className={styles.plus}><Icon name="plus" size={16} width={2.6} /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.note}>Log a meal, open it on Today and tap &ldquo;Save as a meal&rdquo;. Next time it&apos;s one tap.</p>
                ))}

              {tab === "mine" &&
                (mine.length ? (
                  <ul className={styles.list}>
                    {mine.map((f) => {
                      const food = customToFood(f);
                      return (
                        <li key={f.id}>
                          <button type="button" className={styles.row} onClick={() => { onFood(food); close(); }}>
                            <span className={styles.info}>
                              <span className={styles.name}>{f.name}</span>
                              <span className={styles.meta}>{food.servings[0].label}, {Math.round(f.protein)} g protein</span>
                            </span>
                            <span className={styles.kcal}>{Math.round(f.calories)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className={styles.note}>Add your own recipes and products from the Foods tab.</p>
                ))}
            </>
          )}

          {quick ? (
            <form className={styles.quick} onSubmit={(e) => submitQuick(e, close)}>
              <input className="input" placeholder="Name (optional)" aria-label="Name" value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} />
              <div className={styles.quickGrid}>
                {[["calories", "kcal"], ["protein", "Protein g"], ["carbs", "Carbs g"], ["fat", "Fat g"]].map(([k, l]) => (
                  <label key={k}>
                    <span>{l}</span>
                    <input className="input" type="number" inputMode="decimal" min="0" step="any" value={quick[k]} onChange={(e) => setQuick({ ...quick, [k]: e.target.value })} autoFocus={k === "calories"} />
                  </label>
                ))}
              </div>
              <button className="btn btn-primary btn-full" disabled={!(num(quick.calories) > 0)}>Add to {label}</button>
            </form>
          ) : (
            <button type="button" className={styles.quickLink} onClick={() => setQuick({ name: q, calories: "", protein: "", carbs: "", fat: "" })}>
              Know the calories? Quick add
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
