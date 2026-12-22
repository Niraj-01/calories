"use client";

import { useEffect, useRef, useState } from "react";
import { parseKey, shortDate } from "@/src/domain/dates";
import styles from "./CalorieChart.module.css";

const H = 198, TOP = 26, BOTTOM = 24, LEFT = 46, RIGHT = 8;
const fmt = (n) => Math.round(n).toLocaleString("en-IN");

function axisMax(v) {
  const step = v > 6000 ? 2000 : v > 2400 ? 1000 : 500;
  return { max: Math.ceil(v / step) * step, step };
}

function tick(b, size) {
  const d = parseKey(b.from);
  if (size === "month") return d.toLocaleDateString("en-IN", { month: "narrow" });
  if (size === "week") return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return null;
}

export default function CalorieChart({ buckets, size, goal }) {
  const box = useRef(null);
  const [w, setW] = useState(340);
  const [at, setAt] = useState(null);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const { max, step } = axisMax(Math.max(goal * 1.15, ...buckets.map((b) => b.calories)));
  const y = (v) => TOP + (H - TOP - BOTTOM) * (1 - v / max);
  const slot = (w - LEFT - RIGHT) / buckets.length;
  const bar = Math.min(24, Math.max(3, slot - Math.max(2, slot * 0.3)));
  const every = Math.ceil(buckets.length / 6);
  const active = at === null ? null : buckets[at];

  const labelFor = (b, i) => {
    if (size === "month") return tick(b, size);
    if (size === "week") return (buckets.length - 1 - i) % every === 0 ? tick(b, size) : null;
    const d = parseKey(b.from);
    if (buckets.length <= 7) return d.toLocaleDateString("en-IN", { weekday: "short" });
    return (buckets.length - 1 - i) % every === 0 ? String(d.getDate()) : null;
  };
  const when = (b) => (size === "day" ? shortDate(b.from) : size === "month" ? parseKey(b.from).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : `${shortDate(b.from)} to ${shortDate(b.to)}`);

  const pick = (e) => {
    const x = e.clientX - box.current.getBoundingClientRect().left - LEFT;
    const i = Math.floor(x / slot);
    setAt(i >= 0 && i < buckets.length ? i : null);
  };

  return (
    <div ref={box} className={styles.box}>
      <svg
        width={w}
        height={H}
        role="img"
        aria-label={`Calories per ${size}, against a goal of ${fmt(goal)}. Values are in the table below.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
      >
        {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={w} y1={y(v)} y2={y(v)} className={styles.grid} />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className={styles.tick}>{v.toLocaleString("en-IN")}</text>
          </g>
        ))}
        {buckets.map((b, i) => {
          const cx = LEFT + slot * (i + 0.5);
          const top = y(b.calories), base = y(0), r = Math.min(4, bar / 2, base - top);
          const label = labelFor(b, i);
          return (
            <g key={b.key}>
              {b.logged > 0 && b.calories > 0 && (
                <path
                  className={styles.bar}
                  opacity={at === null || at === i ? 1 : 0.4}
                  d={`M${cx - bar / 2} ${base}V${top + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${base}z`}
                />
              )}
              {label && <text x={cx} y={H - 6} textAnchor="middle" className={styles.tick}>{label}</text>}
            </g>
          );
        })}
        <line x1={LEFT} x2={w} y1={y(goal)} y2={y(goal)} className={styles.goal} />
        {/* Named in the margin, where no bar can run behind it. */}
        <line x1={w - 92} x2={w - 74} y1={7} y2={7} className={styles.goal} />
        <text x={w} y={11} textAnchor="end" className={styles.goalText}>Goal {fmt(goal)}</text>
      </svg>

      {active && (
        <div className={styles.tip} style={{ left: Math.min(Math.max(LEFT + slot * (at + 0.5), 84), w - 84) }}>
          <b>{active.logged ? `${fmt(active.calories)} kcal` : "Nothing logged"}</b>
          <span>{when(active)}</span>
          {active.logged > 0 && <span>{fmt(active.protein)} g protein{size !== "day" ? " a day" : ""}</span>}
        </div>
      )}

      <details className={styles.table}>
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr><th>{size === "day" ? "Day" : size === "week" ? "Week" : "Month"}</th><th>{size === "day" ? "kcal" : "kcal a day"}</th><th>Protein</th></tr>
          </thead>
          <tbody>
            {[...buckets].reverse().filter((b) => b.logged).map((b) => (
              <tr key={b.key}><td>{when(b)}</td><td>{fmt(b.calories)}</td><td>{fmt(b.protein)} g</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
