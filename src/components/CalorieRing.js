"use client";

import { useEffect, useState } from "react";
import styles from "./CalorieRing.module.css";

const R = 86;
const CIRC = 2 * Math.PI * R;
const fmt = (n) => Math.round(n).toLocaleString("en-IN");

export default function CalorieRing({ consumed = 0, goal = 2000 }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);

  const left = Math.round(goal - consumed);
  const over = left < 0;
  const pct = Math.min(consumed / Math.max(goal, 1), 1);
  // Past the goal, a second arc shows by how much instead of the ring just
  // sitting full at "0 left".
  const extra = over ? Math.min(-left / goal, 1) : 0;
  const arc = (p) => CIRC * (1 - (mounted ? p : 0));

  return (
    <section
      className={styles.card}
      aria-label={`${fmt(consumed)} of ${fmt(goal)} kilocalories eaten, ${fmt(Math.abs(left))} ${over ? "over" : "left"}`}
    >
      <div className={styles.ring}>
        <svg viewBox="0 0 200 200" className={styles.svg} aria-hidden="true">
          <defs>
            <linearGradient id="calg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#1FD080" />
              <stop offset="1" stopColor="#0E9A59" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r={R} fill="none" stroke="var(--bg-highest)" strokeWidth="17" />
          {consumed > 0 && (
            <circle
              cx="100" cy="100" r={R} fill="none" stroke="url(#calg)" strokeWidth="17" strokeLinecap="round"
              strokeDasharray={CIRC} strokeDashoffset={arc(pct)} className={styles.progress}
            />
          )}
          {over && (
            <circle
              cx="100" cy="100" r={R} fill="none" stroke="var(--over)" strokeWidth="17" strokeLinecap="round"
              strokeDasharray={CIRC} strokeDashoffset={arc(extra)} className={styles.progress}
            />
          )}
        </svg>
        <div className={styles.center} aria-hidden="true">
          <div className={styles.left}>{fmt(Math.abs(left))}</div>
          <div className={`${styles.leftLabel} ${over ? styles.over : ""}`}>{over ? "kcal over" : "kcal left"}</div>
        </div>
      </div>

      <dl className={styles.stats}>
        <div className={styles.stat}>
          <dt className={styles.statLabel}>Eaten</dt>
          <dd className={styles.statVal}>{fmt(consumed)}</dd>
        </div>
        <div className={styles.divider} />
        <div className={styles.stat}>
          <dt className={styles.statLabel}>Goal</dt>
          <dd className={styles.statVal}>{fmt(goal)}</dd>
        </div>
      </dl>
    </section>
  );
}
