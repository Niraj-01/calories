"use client";

import { useState } from "react";
import { MEALS, MEAL_LABEL, buildEntry, rescaleEntry, scaleMacros } from "@/src/domain/nutrition";
import Icon from "@/src/components/ui/Icon";
import Sheet from "@/src/components/ui/Sheet";
import styles from "./PortionSheet.module.css";

const trim = (n) => String(Math.round(n * 100) / 100);

const SOURCE = {
  staple: "Everyday Indian foods, curated",
  common: "Common foods list",
  ifct: "Indian Food Composition Tables 2017",
  indb: "Indian Nutrient Databank",
  off: "Open Food Facts",
  mine: "Your food",
};

/**
 * Choose how much of a food, or change an entry that's already logged.
 *   add:  <PortionSheet food meal grams onSubmit={(entry) => ...} />
 *   edit: <PortionSheet entry onSubmit={(patch) => ...} onDelete />
 *
 * The amount is held as text plus a unit, where a unit is grams or one of the
 * food's own servings ("bowl", "roti").
 */
export default function PortionSheet({ food, entry, meal: initialMeal, grams: initialGrams, onSubmit, onDelete, onClose }) {
  const editing = !!entry;
  const units = [
    ...(food?.servings || []).map((s) => ({ label: s.label.replace(/^1 /, ""), grams: s.grams })),
    { label: editing ? entry.servingUnit || "g" : "g", grams: 1 },
  ];
  const gramsUnit = units.length - 1;

  const [unit, setUnit] = useState(() => {
    if (editing || !food.servings?.length) return gramsUnit;
    if (!initialGrams) return 0;
    const i = food.servings.findIndex((s) => s.grams === initialGrams);
    return i >= 0 ? i : gramsUnit;
  });
  const [amount, setAmount] = useState(() =>
    editing ? trim(entry.servingAmount || 0) : unit === gramsUnit ? trim(initialGrams || 100) : "1",
  );
  const [meal, setMeal] = useState(editing ? entry.meal : initialMeal);

  const value = Number(amount);
  const grams = value * units[unit].grams;
  // A quick-added entry is "1 serving", with no weight behind it.
  const byWeight = !editing || ["g", "ml"].includes(units[unit].label);
  const valid = Number.isFinite(value) && grams > 0 && grams <= 5000 && (!byWeight || grams >= 1);
  const m = editing ? rescaleEntry(entry, value) : scaleMacros(food.per100g, valid ? grams : 0);

  const step = unit === gramsUnit && byWeight ? 10 : 0.5;
  const nudge = (dir) => setAmount((a) => trim(Math.max(step, (Number(a) || 0) + dir * step)));
  const pickUnit = (i) => {
    if (i === unit) return;
    // Keep the actual quantity when switching from bowls to grams and back.
    const g = valid ? grams : units[i].grams;
    setUnit(i);
    setAmount(i === gramsUnit ? trim(Math.round(g)) : trim(Math.max(0.5, Math.round((g / units[i].grams) * 2) / 2)));
  };

  const submit = (close) => {
    if (!valid) return;
    if (editing) {
      const { servingAmount, calories, protein, carbs, fat, fiber } = m;
      onSubmit({ servingAmount, calories, protein, carbs, fat, fiber, meal });
    } else {
      onSubmit(buildEntry(food, { meal, grams }));
    }
    close();
  };

  return (
    <Sheet
      title={editing ? entry.name : food.name}
      onClose={onClose}
      footer={(close) => (
        <div className={styles.actions}>
          {onDelete && (
            <button type="button" className={styles.delete} onClick={() => { onDelete(); close(); }} aria-label={`Delete ${entry.name}`}>
              <Icon name="trash" />
            </button>
          )}
          <button type="button" className="btn btn-primary btn-full" disabled={!valid} onClick={() => submit(close)}>
            {editing ? "Save changes" : `Add to ${MEAL_LABEL[meal]}`}
          </button>
        </div>
      )}
    >
      {(food?.brand || entry?.brand) && <p className={styles.brand}>{food?.brand || entry.brand}</p>}

      <div className={styles.stepper}>
        <button type="button" className="icon-btn" onClick={() => nudge(-1)} aria-label="Less">
          <Icon name="minus" />
        </button>
        <label className={styles.amount}>
          <span className="sr-only">Amount in {units[unit].label}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
          <span className={styles.unitText}>
            {units[unit].label}
            {unit !== gramsUnit && valid && <span className={styles.equals}>{Math.round(grams)} g</span>}
          </span>
        </label>
        <button type="button" className="icon-btn" onClick={() => nudge(1)} aria-label="More">
          <Icon name="plus" />
        </button>
      </div>

      {units.length > 1 && (
        <div className={styles.chips} role="group" aria-label="Unit">
          {units.map((u, i) => (
            <button key={`${u.label}-${i}`} type="button" className={styles.chip} aria-pressed={i === unit} onClick={() => pickUnit(i)}>
              {i === gramsUnit ? "grams" : u.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.macros} aria-live="polite">
        <div>
          <b>{m.calories}</b>
          <span>kcal</span>
        </div>
        {["protein", "carbs", "fat"].map((k) => (
          <div key={k} style={{ color: `var(--text-${k})` }}>
            <b>{m[k]}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>

      <div className="segmented" role="group" aria-label="Meal">
        {MEALS.map((k) => (
          <button key={k} type="button" aria-pressed={meal === k} onClick={() => setMeal(k)}>
            {MEAL_LABEL[k]}
          </button>
        ))}
      </div>

      {!editing && SOURCE[food.source] && (
        <p className={styles.source}>
          Source: {SOURCE[food.source]}.
          {food.estimated && " Fried food, so the oil it soaked up is an estimate."}
          {food.dry && " Values are for the dry weight, before cooking or mixing."}
        </p>
      )}
    </Sheet>
  );
}
