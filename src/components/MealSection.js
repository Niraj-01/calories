"use client";

import { useState } from "react";
import { MEAL_LABEL, sumMacros } from "@/src/domain/nutrition";
import Icon from "@/src/components/ui/Icon";
import styles from "./MealSection.module.css";

const g = (n) => Math.round(n * 10) / 10;

export default function MealSection({ meal, entries, onAdd, onOpen, onSaveMeal, copyLabel, onCopy }) {
  const [expanded, setExpanded] = useState(false);
  const label = MEAL_LABEL[meal];
  const has = entries.length > 0;
  const total = sumMacros(entries);

  return (
    <section className={styles.card} aria-label={label}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.main}
          onClick={() => (has ? setExpanded((v) => !v) : onAdd())}
          aria-expanded={has ? expanded : undefined}
          aria-label={has ? `${label}, ${total.calories} kilocalories, ${entries.length} items` : `${label}, nothing logged yet`}
        >
          <span className={`${styles.iconTile} ${styles[meal]}`}>
            <Icon name={meal} />
          </span>
          <span className={styles.nameBlock}>
            <span className={styles.mealName}>{label}</span>
            <span className={styles.mealSub}>{has ? entries.map((e) => e.name).join(", ") : "Nothing yet"}</span>
          </span>
          {has && <span className={styles.kcal}>{total.calories}</span>}
        </button>
        <button type="button" className={styles.addBtn} onClick={onAdd} aria-label={`Add food to ${label}`}>
          <Icon name="plus" size={17} width={2.6} />
        </button>
      </div>

      {!has && copyLabel && (
        <button type="button" className={styles.copy} onClick={onCopy}>
          <Icon name="copy" size={14} />
          {copyLabel}
        </button>
      )}

      {has && expanded && (
        <div className={styles.panel}>
          {entries.map((e) => (
            <button key={e.id} type="button" className={styles.item} onClick={() => onOpen(e)} disabled={e.pending}>
              <span className={styles.itemInfo}>
                <span className={styles.itemName}>{e.name}</span>
                <span className={styles.itemMeta}>
                  {g(e.servingAmount || 0)} {e.servingUnit || "g"}, P {Math.round(e.protein || 0)} C {Math.round(e.carbs || 0)} F {Math.round(e.fat || 0)}
                </span>
              </span>
              <span className={styles.itemCals}>{Math.round(e.calories)}</span>
              <Icon name="right" size={14} width={2.4} className={styles.chev} />
            </button>
          ))}
          <button type="button" className={styles.save} onClick={onSaveMeal}>
            <Icon name="bookmark" size={14} />
            Save as a meal
          </button>
        </div>
      )}
    </section>
  );
}
