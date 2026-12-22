"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/src/context/AuthContext";
import { averages, bucketDays, findings, macroSplitPct, summarizeDays, topFoods } from "@/src/domain/insights";
import { MACROS } from "@/src/domain/nutrition";
import useSettings from "@/src/hooks/useSettings";
import { getRecentDays } from "@/src/services/store";
import CalorieChart from "@/src/components/CalorieChart";
import HistoryTabs from "@/src/components/HistoryTabs";
import styles from "./InsightsPage.module.css";

const RANGES = [
  { key: "1W", days: 7, size: "day", label: "7 days" },
  { key: "1M", days: 30, size: "day", label: "30 days" },
  { key: "3M", days: 91, size: "week", label: "3 months" },
  { key: "1Y", days: 365, size: "month", label: "1 year" },
];
const NAMES = { protein: "Protein", carbs: "Carbs", fat: "Fat" };
const pct = (x) => `${Math.round(x * 100)}%`;

function SplitBar({ label, split }) {
  return (
    <div className={styles.splitRow}>
      <span className={styles.splitLabel}>{label}</span>
      <div className={styles.split}>
        {MACROS.map((k) => split[k] > 0 && <span key={k} style={{ flexGrow: split[k], background: `var(--chart-${k})` }} />)}
      </div>
    </div>
  );
}

export default function InsightsPage() {
  const { user } = useAuth();
  const settings = useSettings(user);
  const [key, setKey] = useState("1M");
  const [data, setData] = useState({});
  const [by, setBy] = useState("calories");
  const range = RANGES.find((r) => r.key === key);
  const log = data[key];

  useEffect(() => {
    if (!user) return;
    let live = true, fresh = false;
    const put = (r) => live && r && setData((prev) => ({ ...prev, [key]: r }));
    getRecentDays(user.uid, range.days, { cache: true }).then((r) => !fresh && put(r)).catch(() => {});
    getRecentDays(user.uid, range.days)
      .then((r) => {
        fresh = true;
        put(r);
      })
      .catch((err) => {
        console.warn("Couldn't load insights:", err);
        if (live) setData((prev) => (prev[key] ? prev : { ...prev, [key]: {} }));
      });
    return () => {
      live = false;
    };
  }, [user, key, range.days]);

  const view = useMemo(() => {
    if (!log || !settings) return null;
    const goal = settings.calorieGoal;
    const days = summarizeDays(log, goal);
    const avg = averages(days);
    return {
      avg,
      buckets: bucketDays(days, range.size),
      notes: findings(log, { goal, macros: settings.macros }),
      eaten: macroSplitPct(avg),
      target: macroSplitPct(settings.macros),
      top: topFoods(log, by, 6),
    };
  }, [log, settings, range.size, by]);

  return (
    <div className="page container fade-in">
      <h1 className="page-title" style={{ paddingTop: 16 }}>History</h1>
      <HistoryTabs active="insights" />

      <div className="segmented" role="group" aria-label="Time range" style={{ marginBottom: 14 }}>
        {RANGES.map((r) => (
          <button key={r.key} type="button" aria-pressed={key === r.key} onClick={() => setKey(r.key)}>
            {r.label}
          </button>
        ))}
      </div>

      {!view ? (
        <div aria-busy="true">
          <div className="skeleton" style={{ height: 330, borderRadius: 26, marginBottom: 14 }} />
          <div className="skeleton" style={{ height: 180, borderRadius: 26 }} />
        </div>
      ) : view.avg.loggedDays === 0 ? (
        <div className="empty-state">
          <p className="empty-state-text">Nothing logged in the last {range.label}. Log a few days and patterns will show up here.</p>
        </div>
      ) : (
        <>
          <section className={styles.card}>
            <h2 className={styles.label}>Average day</h2>
            <p className={styles.big}>
              {view.avg.calories.toLocaleString("en-IN")} <small>kcal</small>
            </p>
            <p className={styles.sub}>
              On target {view.avg.onTarget} of {view.avg.loggedDays} days. {view.avg.protein} g protein and {view.avg.fiber} g fibre a day.
            </p>
            <CalorieChart key={key} buckets={view.buckets} size={range.size} goal={settings.calorieGoal} />
          </section>

          {view.notes.length > 0 ? (
            <section className={styles.card}>
              <h2 className={styles.heading}>What stands out</h2>
              <ul className={styles.notes}>
                {view.notes.map((n) => (
                  <li key={n.id} className={styles[n.tone]}>
                    <b>{n.title}</b>
                    <p>{n.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className={styles.hint}>Log at least 3 days in this range to see patterns.</p>
          )}

          <section className={styles.card}>
            <h2 className={styles.heading}>Where your calories come from</h2>
            <SplitBar label="You" split={view.eaten} />
            <SplitBar label="Goal" split={view.target} />
            <table className={styles.macros}>
              <thead>
                <tr><th><span className="sr-only">Macro</span></th><th>You</th><th>Goal</th><th>Grams a day</th></tr>
              </thead>
              <tbody>
                {MACROS.map((k) => (
                  <tr key={k}>
                    <td><i style={{ background: `var(--chart-${k})` }} />{NAMES[k]}</td>
                    <td>{pct(view.eaten[k])}</td>
                    <td>{pct(view.target[k])}</td>
                    <td>{view.avg[k]} of {settings.macros[k]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className={styles.card}>
            <div className={styles.topHead}>
              <h2 className={styles.heading}>Top foods</h2>
              <div className="segmented" role="group" aria-label="Rank by">
                <button type="button" aria-pressed={by === "calories"} onClick={() => setBy("calories")}>Calories</button>
                <button type="button" aria-pressed={by === "protein"} onClick={() => setBy("protein")}>Protein</button>
              </div>
            </div>
            <ol className={styles.top}>
              {view.top.map((f) => (
                <li key={f.name}>
                  <div className={styles.topRow}>
                    <span className={styles.topName}>{f.name}</span>
                    <span className={styles.topVal}>{pct(f.share)}</span>
                  </div>
                  <div className={styles.track}>
                    <span style={{ width: `${(f.share / view.top[0].share) * 100}%`, background: by === "protein" ? "var(--chart-protein)" : "var(--accent)" }} />
                  </div>
                  <span className={styles.topMeta}>
                    {f.value.toLocaleString("en-IN")} {by === "protein" ? "g" : "kcal"}, logged {f.count === 1 ? "once" : `${f.count} times`}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
