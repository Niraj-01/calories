"use client";

import { useEffect, useMemo, useState } from "react";
import { suggestFoods } from "@/src/domain/suggest";
import { loadFoods } from "@/src/services/foodIndex";
import Icon from "@/src/components/ui/Icon";
import styles from "./SuggestCard.module.css";

const PAGE = 3;

/** "Fits what's left": real foods at real portions that suit the rest of the day. */
export default function SuggestCard({ totals, goal, targets, diet, eaten, onPick }) {
  const [foods, setFoods] = useState(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let live = true;
    loadFoods().then((l) => live && setFoods(l.foods)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const left = useMemo(
    () => ({
      calories: goal - totals.calories,
      protein: targets.protein - totals.protein,
      carbs: targets.carbs - totals.carbs,
      fat: targets.fat - totals.fat,
    }),
    [goal, targets, totals],
  );
  const all = useMemo(
    () => (foods ? suggestFoods(foods, left, { diet, exclude: eaten, limit: 12 }) : []),
    [foods, left, diet, eaten],
  );
  if (!all.length) return null;

  const pages = Math.ceil(all.length / PAGE);
  const shown = all.slice((page % pages) * PAGE, (page % pages) * PAGE + PAGE);
  const p = Math.round(left.protein);

  return (
    <section className={styles.card} aria-label="Foods that fit what's left">
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>Fits what&apos;s left</h2>
          <p className={styles.sub}>
            {Math.round(left.calories).toLocaleString("en-IN")} kcal{p > 0 ? ` and ${p} g protein to go` : " to go"}
          </p>
        </div>
        {pages > 1 && (
          <button type="button" className={styles.more} onClick={() => setPage((n) => n + 1)}>
            Show others
          </button>
        )}
      </div>
      <ul className={styles.list}>
        {shown.map((s) => (
          <li key={s.food.id}>
            <button type="button" className={styles.row} onClick={() => onPick(s.food, s.grams)}>
              <span className={styles.info}>
                <span className={styles.name}>{s.food.name}</span>
                <span className={styles.meta}>
                  {/^\d|small|medium|large/i.test(s.serving) ? s.serving : `1 ${s.serving}`}, {Math.round(s.protein)} g protein
                </span>
              </span>
              <span className={styles.kcal}>{s.calories}</span>
              <span className={styles.add}>
                <Icon name="plus" size={16} width={2.6} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
