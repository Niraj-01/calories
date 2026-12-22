"use client";

import { addDays, dateKey, longDate, parseKey } from "@/src/domain/dates";
import { dayStatus } from "@/src/domain/goals";
import { sumMacros } from "@/src/domain/nutrition";
import Icon from "@/src/components/ui/Icon";
import styles from "./WeekStrip.module.css";

const C = 2 * Math.PI * 15;

/** Monday-first week around `date`, each day ringed by how full it was. */
export default function WeekStrip({ date, week, goal, onPick }) {
  const today = dateKey();
  const monday = addDays(date, -((parseKey(date).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const nextWeek = addDays(date, 7) > today ? today : addDays(date, 7);

  return (
    <div className={styles.strip}>
      <button type="button" className={styles.arrow} onClick={() => onPick(addDays(date, -7))} aria-label="Previous week">
        <Icon name="left" size={16} width={2.4} />
      </button>
      <div className={styles.days}>
        {days.map((d) => {
          const entries = week?.[d] || [];
          const { calories } = sumMacros(entries);
          const status = dayStatus(calories, goal, entries.length > 0);
          const pct = Math.min(calories / Math.max(goal, 1), 1);
          const future = d > today;
          return (
            <button
              key={d}
              type="button"
              className={`${styles.day} ${d === date ? styles.active : ""}`}
              disabled={future}
              aria-current={d === date ? "date" : undefined}
              aria-label={`${longDate(d)}${entries.length ? `, ${calories} kilocalories` : ", nothing logged"}`}
              onClick={() => onPick(d)}
            >
              <span className={styles.letter}>{parseKey(d).toLocaleDateString("en-IN", { weekday: "narrow" })}</span>
              <span className={styles.ring}>
                <svg viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="var(--bg-highest)" strokeWidth="3" />
                  {entries.length > 0 && (
                    <circle
                      cx="18" cy="18" r="15" fill="none" strokeWidth="3" strokeLinecap="round"
                      stroke={status === "over" ? "var(--over)" : "var(--accent)"}
                      strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 18 18)"
                    />
                  )}
                </svg>
                <span className={styles.num}>{parseKey(d).getDate()}</span>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" className={styles.arrow} onClick={() => onPick(nextWeek)} disabled={date === today} aria-label="Next week">
        <Icon name="right" size={16} width={2.4} />
      </button>
    </div>
  );
}
