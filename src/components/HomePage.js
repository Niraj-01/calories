"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useAuth } from "@/src/context/AuthContext";
import { addDays, dateKey, longDate, mealForHour, relativeDay } from "@/src/domain/dates";
import { MEALS, MEAL_LABEL, buildEntry, cloneEntry, sumMacros } from "@/src/domain/nutrition";
import { addSavedMeal } from "@/src/services/store";
import useSettings from "@/src/hooks/useSettings";
import useWeekLog from "@/src/hooks/useWeekLog";
import { takePendingDay } from "@/src/lib/dayNav";
import CalorieRing from "@/src/components/CalorieRing";
import ChatBar from "@/src/components/ChatBar";
import MacroBar from "@/src/components/MacroBar";
import MealSection from "@/src/components/MealSection";
import SuggestCard from "@/src/components/SuggestCard";
import WeekStrip from "@/src/components/WeekStrip";
import { useToast } from "@/src/components/Toast";
import styles from "./HomePage.module.css";

// Sheets only load when opened, so Today's first paint stays small.
const lazy = (load) => dynamic(load, { ssr: false });
const AddSheet = lazy(() => import("@/src/components/AddSheet"));
const PortionSheet = lazy(() => import("@/src/components/PortionSheet"));
const CameraModal = lazy(() => import("@/src/components/CameraModal"));
const NameSheet = lazy(() => import("@/src/components/NameSheet"));

const mealNow = () => mealForHour(new Date().getHours());
const kcal = (entries) => sumMacros(entries).calories.toLocaleString("en-IN");

function Skeleton() {
  return (
    <div className="page container" aria-busy="true" aria-label="Loading your day">
      <div className={styles.header}>
        <div>
          <div className="skeleton" style={{ width: 120, height: 32, marginBottom: 8 }} />
          <div className="skeleton" style={{ width: 170, height: 16 }} />
        </div>
      </div>
      <div className="skeleton" style={{ height: 64, marginBottom: 16 }} />
      <div className="skeleton" style={{ height: 52, borderRadius: 999, marginBottom: 14 }} />
      <div className="skeleton" style={{ height: 322, borderRadius: 26, marginBottom: 14 }} />
      <div className="skeleton" style={{ height: 118, borderRadius: 26, marginBottom: 14 }} />
      <div className="skeleton" style={{ height: 280, borderRadius: 26 }} />
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const [date, setDate] = useState(() => takePendingDay() || dateKey());
  const [sheet, setSheet] = useState(null); // { type, ... }
  const { showToast, toastNode } = useToast();
  const settings = useSettings(user);
  const { log, loaded, add, update, remove, restore, isToday } = useWeekLog(user, date, { onError: showToast });
  const close = useCallback(() => setSheet(null), []);

  // Left open past midnight, "today" has moved on: follow it, unless the user
  // was looking at an older day on purpose.
  useEffect(() => {
    let last = dateKey();
    const roll = () => {
      const now = dateKey();
      if (document.visibilityState !== "visible" || now === last) return;
      setDate((d) => (d === last ? now : d));
      last = now;
    };
    const goToday = () => setDate(dateKey());
    const scan = () => setSheet({ type: "camera", meal: mealNow() });
    document.addEventListener("visibilitychange", roll);
    window.addEventListener("calo:today", goToday);
    window.addEventListener("calo:scan", scan);
    try {
      if (sessionStorage.getItem("calo:autoscan")) {
        sessionStorage.removeItem("calo:autoscan");
        scan();
      }
    } catch {}
    return () => {
      document.removeEventListener("visibilitychange", roll);
      window.removeEventListener("calo:today", goToday);
      window.removeEventListener("calo:scan", scan);
    };
  }, []);

  const entries = useMemo(() => log[date] || [], [log, date]);
  const before = log[addDays(date, -1)] || [];
  const totals = useMemo(() => sumMacros(entries), [entries]);
  const eaten = useMemo(() => entries.map((e) => e.name), [entries]);

  const context = useMemo(
    () =>
      settings && {
        goal: { calories: settings.calorieGoal, ...settings.macros },
        eaten: totals,
        diet: settings.diet,
      },
    [settings, totals],
  );

  const undoable = (message, saved) =>
    showToast(message, "success", { label: "Undo", onClick: () => saved.forEach((e) => remove(e)) });

  const logEntries = async (list) => {
    try {
      const saved = await add(list);
      undoable(`Added ${list.length === 1 ? list[0].name : `${list.length} items`}, ${kcal(list)} kcal`, saved);
    } catch {
      // The hook already rolled back and said so.
    }
  };

  // From the bar and the camera. Rethrows so their card stays open for a retry.
  const logItems = async (items, meal) => {
    const list = items.map((i) => buildEntry(i, { meal, grams: i.grams }));
    const saved = await add(list);
    undoable(`Added ${list.length === 1 ? list[0].name : `${list.length} items`}, ${kcal(list)} kcal`, saved);
  };

  const saveMeal = async (meal, name) => {
    const items = entries.filter((e) => e.meal === meal).map((e) => cloneEntry(e));
    try {
      await addSavedMeal(user.uid, { name, meal, items });
      showToast(`Saved "${name}". Find it under Saved meals when you add food.`, "success");
    } catch (err) {
      console.warn("Couldn't save meal:", err);
      showToast("Couldn't save that meal.");
    }
  };

  if (!loaded || !settings) return <Skeleton />;

  const canCopy = before.some((e) => MEALS.includes(e.meal));

  return (
    <div className="page container fade-in">
      <header className={styles.header}>
        <div>
          <h1 className="page-title">{relativeDay(date)}</h1>
          <p className="page-subtitle">{longDate(date)}</p>
        </div>
        {isToday ? (
          <Link href="/settings" className={styles.avatar} aria-label="Settings">
            {(settings.displayName || user.displayName || user.email || "U").charAt(0).toUpperCase()}
          </Link>
        ) : (
          <button type="button" className={styles.backToday} onClick={() => setDate(dateKey())}>
            Go to today
          </button>
        )}
      </header>

      {user.isDemo && (
        <p className={styles.demo}>
          You&apos;re in the demo with sample data. <Link href="/settings">Sign in</Link> to keep your own log.
        </p>
      )}

      <WeekStrip date={date} week={log} goal={settings.calorieGoal} onPick={setDate} />

      <div className={styles.block}>
        <ChatBar key={date} onLog={logItems} context={context} />
      </div>
      <div className={styles.block}>
        <CalorieRing consumed={totals.calories} goal={settings.calorieGoal} />
      </div>
      <div className={styles.block}>
        <MacroBar totals={totals} targets={settings.macros} />
      </div>

      <div className={styles.meals}>
        {MEALS.map((meal) => {
          const prev = before.filter((e) => e.meal === meal);
          return (
            <MealSection
              key={meal}
              meal={meal}
              entries={entries.filter((e) => e.meal === meal)}
              onAdd={() => setSheet({ type: "add", meal })}
              onOpen={(entry) => setSheet({ type: "edit", entry })}
              onSaveMeal={() => setSheet({ type: "name", meal })}
              copyLabel={canCopy && prev.length ? `Same as ${isToday ? "yesterday" : "the day before"}, ${kcal(prev)} kcal` : null}
              onCopy={() => logEntries(prev.map((e) => cloneEntry(e)))}
            />
          );
        })}
      </div>

      {isToday && (
        <SuggestCard
          totals={totals}
          goal={settings.calorieGoal}
          targets={settings.macros}
          diet={settings.diet}
          eaten={eaten}
          onPick={(food, grams) => setSheet({ type: "portion", food, grams, meal: mealNow() })}
        />
      )}

      {sheet?.type === "add" && (
        <AddSheet
          meal={sheet.meal}
          onFood={(food) => setSheet({ type: "portion", food, meal: sheet.meal })}
          onEntries={logEntries}
          onCamera={() => setSheet({ type: "camera", meal: sheet.meal })}
          onClose={() => setSheet((s) => (s?.type === "add" ? null : s))}
        />
      )}
      {sheet?.type === "portion" && (
        <PortionSheet food={sheet.food} grams={sheet.grams} meal={sheet.meal} onSubmit={(entry) => logEntries([entry])} onClose={close} />
      )}
      {sheet?.type === "edit" && (
        <PortionSheet
          entry={sheet.entry}
          onSubmit={(patch) => update(sheet.entry, patch)}
          onDelete={() => {
            const { entry } = sheet;
            remove(entry);
            showToast(`Deleted ${entry.name}`, "success", { label: "Undo", onClick: () => restore(entry) });
          }}
          onClose={close}
        />
      )}
      {sheet?.type === "name" && (
        <NameSheet
          title="Save as a meal"
          initial={`My ${MEAL_LABEL[sheet.meal].toLowerCase()}`}
          onSubmit={(name) => saveMeal(sheet.meal, name)}
          onClose={close}
        />
      )}
      {sheet?.type === "camera" && (
        <CameraModal
          meal={sheet.meal}
          onLog={logItems}
          onProduct={(food) => setSheet({ type: "portion", food, meal: sheet.meal })}
          onClose={() => setSheet((s) => (s?.type === "camera" ? null : s))}
        />
      )}
      {toastNode}
    </div>
  );
}
