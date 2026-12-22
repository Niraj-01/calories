"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/context/AuthContext";
import { addDays, dateKey, parseKey, relativeDay, shortDate } from "@/src/domain/dates";
import { averages, summarizeDays } from "@/src/domain/insights";
import useSettings from "@/src/hooks/useSettings";
import { openDay } from "@/src/lib/dayNav";
import { getDayRange } from "@/src/services/store";
import HistoryTabs from "@/src/components/HistoryTabs";
import Icon from "@/src/components/ui/Icon";
import styles from "./HistoryPage.module.css";

const STATUS = { on: "On target", over: "Over", under: "Under" };
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const monthOf = (key) => key.slice(0, 7);
function shiftMonth(month, n) {
  const d = parseKey(`${month}-01`);
  d.setMonth(d.getMonth() + n);
  return monthOf(dateKey(d));
}
const lastDay = (month) => addDays(`${shiftMonth(month, 1)}-01`, -1);

export default function HistoryPage() {
  const { user } = useAuth();
  const router = useRouter();
  const settings = useSettings(user);
  const today = dateKey();
  const [month, setMonth] = useState(() => monthOf(today));
  const [data, setData] = useState({}); // month -> range

  useEffect(() => {
    if (!user) return;
    let live = true, fresh = false;
    const put = (r) => live && r && setData((prev) => ({ ...prev, [month]: r }));
    getDayRange(user.uid, `${month}-01`, lastDay(month), { cache: true }).then((r) => !fresh && put(r)).catch(() => {});
    getDayRange(user.uid, `${month}-01`, lastDay(month))
      .then((r) => {
        fresh = true;
        put(r);
      })
      .catch((err) => {
        console.warn("Couldn't load history:", err);
        if (live) setData((prev) => (prev[month] ? prev : { ...prev, [month]: {} }));
      });
    return () => {
      live = false;
    };
  }, [user, month]);

  const range = data[month];
  const goal = settings?.calorieGoal || 2000;
  const days = useMemo(() => (range ? summarizeDays(range, goal) : []), [range, goal]);
  const avg = averages(days);
  const logged = days.filter((d) => d.count > 0).reverse();
  const blanks = (parseKey(`${month}-01`).getDay() + 6) % 7;
  const label = parseKey(`${month}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const cells = Array.from({ length: Number(lastDay(month).slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const byDate = new Map(days.map((d) => [d.date, d]));

  return (
    <div className="page container fade-in">
      <h1 className="page-title" style={{ paddingTop: 16 }}>History</h1>
      <HistoryTabs active="calendar" />

      <section className={styles.card}>
        <div className={styles.monthRow}>
          <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
            <Icon name="left" size={18} />
          </button>
          <h2 className={styles.month} aria-live="polite">{label}</h2>
          <button type="button" className="icon-btn" disabled={month === monthOf(today)} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
            <Icon name="right" size={18} />
          </button>
        </div>

        <div className={styles.grid} aria-hidden="true">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className={styles.weekday}>{d}</span>
          ))}
        </div>
        <div className={styles.grid}>
          {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
          {cells.map((d) => {
            const s = byDate.get(d);
            const status = s?.status || "empty";
            return (
              <button
                key={d}
                type="button"
                disabled={d > today}
                className={`${styles.cell} ${styles[status]} ${d === today ? styles.today : ""}`}
                onClick={() => openDay(router, d)}
                aria-label={`${shortDate(d)}, ${s?.count ? `${s.calories} kilocalories, ${STATUS[status].toLowerCase()}` : "nothing logged"}`}
              >
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>

        <div className={styles.legend}>
          <span><i className={styles.under} />Under</span>
          <span><i className={styles.on} />On target</span>
          <span><i className={styles.over} />Over</span>
        </div>
      </section>

      {range && logged.length > 0 && (
        <dl className={styles.stats}>
          <div><dt>Average</dt><dd>{avg.calories.toLocaleString("en-IN")}<small> kcal</small></dd></div>
          <div><dt>On target</dt><dd>{avg.onTarget}<small> of {avg.loggedDays} days</small></dd></div>
          <div><dt>Protein</dt><dd>{avg.protein}<small> g a day</small></dd></div>
        </dl>
      )}

      {!range ? (
        <div className="skeleton" style={{ height: 240, borderRadius: 26 }} />
      ) : logged.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-text">Nothing logged in {label}. Tap any day to add to it.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {logged.map((d) => (
            <li key={d.date}>
              <button type="button" className={styles.row} onClick={() => openDay(router, d.date)}>
                <span className={styles.rowMain}>
                  <span className={styles.rowDay}>{d.date >= addDays(today, -1) ? relativeDay(d.date) : shortDate(d.date)}</span>
                  <span className={styles.rowMeta}>P {Math.round(d.protein)} C {Math.round(d.carbs)} F {Math.round(d.fat)}</span>
                </span>
                <span className={styles.rowSide}>
                  <span className={styles.rowKcal}>{d.calories.toLocaleString("en-IN")}</span>
                  <span className={`${styles.tag} ${styles[`tag_${d.status}`]}`}>{STATUS[d.status]}</span>
                </span>
                <Icon name="right" size={15} width={2.4} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
