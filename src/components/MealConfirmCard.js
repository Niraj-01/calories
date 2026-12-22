"use client";

import { useMemo, useState } from "react";
import { rescaleItem } from "@/src/domain/mealParser";
import { MEALS as MEAL_KEYS, MEAL_LABEL, sumMacros } from "@/src/domain/nutrition";
import styles from "./MealConfirmCard.module.css";

const MEALS = MEAL_KEYS.map((key) => ({ key, label: MEAL_LABEL[key] }));

// Where a number came from, in a word the user can act on.
function origin(item) {
  if (item.source !== "database") return { tag: "AI", title: "Estimated by AI. Check it looks right.", ai: true };
  if (item.estimated) return { tag: "Est.", title: `${item.matchedName}: fried, so the oil it soaked up is an estimate`, ai: true };
  return { tag: "DB", title: `From the food database${item.matchedName ? `: ${item.matchedName}` : ""}`, ai: false };
}

/**
 * The editable review step between "the AI parsed your sentence" and "it's in
 * your log". Nothing here touches Firestore until the user taps Log.
 *
 * Once logged the card stays visible but goes read-only, so the transcript
 * remains an accurate record of what was actually saved.
 */
export default function MealConfirmCard({
  items: initialItems,
  meal: initialMeal,
  logged = false,
  onLog,
}) {
  const [items, setItems] = useState(initialItems);
  const [meal, setMeal] = useState(initialMeal);
  const [saving, setSaving] = useState(false);
  // What's in the grams box mid-edit. Clearing it to type a new number must not
  // snap it back to the old one.
  const [typing, setTyping] = useState(null);

  const totals = useMemo(() => sumMacros(items), [items]);

  const updateGrams = (index, grams) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? rescaleItem(item, grams) : item)),
    );
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLog = async () => {
    if (saving || items.length === 0) return;
    setSaving(true);
    try {
      await onLog(items, meal);
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) {
    return <div className={styles.emptied}>All items removed.</div>;
  }

  return (
    <div className={`${styles.card} ${logged ? styles.cardLogged : ""}`}>
      <div className={styles.itemList}>
        {items.map((item, index) => (
          <div key={`${item.name}-${index}`} className={styles.item}>
            <div className={styles.itemMain}>
              <div className={styles.itemHead}>
                <span className={styles.itemName}>{item.name}</span>
                <span
                  className={`${styles.badge} ${origin(item).ai ? styles.badgeAi : styles.badgeDb}`}
                  title={origin(item).title}
                >
                  {origin(item).tag}
                </span>
              </div>

              {item.matchedName && item.matchedName !== item.name && (
                <div className={styles.matched}>{item.matchedName}</div>
              )}
              <div className={styles.macros}>
                <span className={styles.macroP}>P {item.protein}g</span>
                <span className={styles.macroC}>C {item.carbs}g</span>
                <span className={styles.macroF}>F {item.fat}g</span>
              </div>
            </div>

            <div className={styles.itemSide}>
              <span className={styles.calories}>{item.calories}</span>
              <span className={styles.kcal}>kcal</span>
            </div>

            {!logged && (
              <div className={styles.controls}>
                <label className={styles.gramsWrap}>
                  <input
                    className={styles.gramsInput}
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="5000"
                    value={typing?.index === index ? typing.text : item.grams}
                    onChange={(e) => {
                      setTyping({ index, text: e.target.value });
                      if (Number(e.target.value) >= 1) updateGrams(index, e.target.value);
                    }}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setTyping(null)}
                    aria-label={`Portion size for ${item.name} in grams`}
                  />
                  <span className={styles.gramsUnit}>g</span>
                </label>
                <button
                  className={styles.remove}
                  onClick={() => removeItem(index)}
                  aria-label={`Remove ${item.name}`}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}

            {logged && (
              <div className={styles.controls}>
                <span className={styles.gramsStatic}>{item.grams}g</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className={styles.totalRow}>
        <span className={styles.totalLabel}>Total</span>
        <span className={styles.totalValue}>{totals.calories} kcal</span>
      </div>

      {logged ? (
        <div className={styles.loggedNote}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6L9 17l-5-5" />
          </svg>
          Added to {MEALS.find((m) => m.key === meal)?.label || meal}
        </div>
      ) : (
        <>
          <div className={styles.mealPicker} role="group" aria-label="Choose meal">
            {MEALS.map((m) => (
              <button
                key={m.key}
                className={`${styles.mealChip} ${meal === m.key ? styles.mealChipActive : ""}`}
                onClick={() => setMeal(m.key)}
                aria-pressed={meal === m.key}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button className={styles.logButton} onClick={handleLog} disabled={saving}>
            {saving ? (
              <span className={styles.btnSpinner} />
            ) : (
              `Add to ${MEAL_LABEL[meal] || "log"}`
            )}
          </button>
        </>
      )}
    </div>
  );
}
