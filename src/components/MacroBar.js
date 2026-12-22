"use client";

import { useEffect, useState } from "react";
import styles from "./MacroBar.module.css";

const ROWS = [
  { key: "protein", name: "Protein" },
  { key: "carbs", name: "Carbs" },
  { key: "fat", name: "Fat" },
];

export default function MacroBar({ totals, targets }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);

  return (
    <section className={styles.card} aria-label="Macros">
      {ROWS.map(({ key, name }) => {
        const val = Math.round(totals[key]);
        const goal = targets[key];
        const left = goal - val;
        return (
          <div key={key} className={styles.macro}>
            <div className={styles.name}>{name}</div>
            <div className={styles.val}>
              {val}
              <span className={styles.goal}> / {goal} g</span>
            </div>
            <div className={styles.track} style={{ background: `var(--tint-${key})` }}>
              <div
                className={styles.fill}
                style={{ background: `var(--accent-${key})`, width: `${mounted ? Math.min((val / Math.max(goal, 1)) * 100, 100) : 0}%` }}
              />
            </div>
            <div className={styles.left} style={{ color: `var(--text-${key})` }}>
              {left >= 0 ? `${left} g left` : `${-left} g over`}
            </div>
          </div>
        );
      })}
    </section>
  );
}
