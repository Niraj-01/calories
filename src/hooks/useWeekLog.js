"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, dateKey, parseKey } from "@/src/domain/dates";
import { cloneEntry } from "@/src/domain/nutrition";
import { addEntries, deleteEntry, getDayRange, updateEntry } from "@/src/services/store";

const tempId = () => `temp-${Math.random().toString(36).slice(2, 10)}`;

/**
 * The log for the week around `date`, plus the day before it (for "same as
 * yesterday"). Paints from the on-device copy, then the server. Every change
 * shows at once and rolls back if the save is refused.
 */
export default function useWeekLog(user, date, { onError }) {
  const [log, setLog] = useState({});
  const [loaded, setLoaded] = useState(false);
  const fail = useRef(onError);
  useEffect(() => {
    fail.current = onError;
  }, [onError]);

  const monday = addDays(date, -((parseKey(date).getDay() + 6) % 7));
  const start = addDays(monday, -1);
  const end = addDays(monday, 6);

  // Bumped by every local change, so a read that started before the change
  // can't land after it and undo it on screen.
  const version = useRef(0);

  const refresh = useCallback(
    async ({ cache = false } = {}) => {
      const at = version.current;
      const range = await getDayRange(user.uid, start, end, { cache });
      if (!range || at !== version.current) return false;
      setLog((prev) => ({ ...prev, ...range }));
      return Object.values(range).some((d) => d.length);
    },
    [user, start, end],
  );

  useEffect(() => {
    let live = true;
    let settled = false;
    refresh({ cache: true })
      .then((had) => live && had && !settled && setLoaded(true))
      .catch(() => {});
    refresh()
      .catch((err) => console.warn("Couldn't load the log:", err))
      .finally(() => {
        settled = true;
        if (live) setLoaded(true);
      });
    // Meals logged from the chat page or another device.
    const onVisible = () => document.visibilityState === "visible" && refresh().catch(() => {});
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const patchDay = useCallback((day, fn) => {
    version.current += 1;
    setLog((prev) => ({ ...prev, [day]: fn(prev[day] || []) }));
  }, []);

  const add = useCallback(
    async (entries, day = date) => {
      const temps = entries.map((e) => ({ ...e, id: tempId(), pending: true }));
      const ids = new Set(temps.map((t) => t.id));
      patchDay(day, (list) => [...list, ...temps]);
      try {
        const saved = await addEntries(user.uid, day, entries);
        patchDay(day, (list) => [...list.filter((e) => !ids.has(e.id)), ...saved]);
        return saved;
      } catch (err) {
        console.warn("Couldn't save:", err);
        patchDay(day, (list) => list.filter((e) => !ids.has(e.id)));
        fail.current("Couldn't save that. Nothing was logged.");
        throw err;
      }
    },
    [user, date, patchDay],
  );

  const update = useCallback(
    async (entry, patch) => {
      patchDay(date, (list) => list.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)));
      try {
        await updateEntry(user.uid, date, entry.id, patch);
      } catch (err) {
        console.warn("Couldn't update:", err);
        patchDay(date, (list) => list.map((e) => (e.id === entry.id ? entry : e)));
        fail.current("Couldn't save that change.");
      }
    },
    [user, date, patchDay],
  );

  const remove = useCallback(
    async (entry) => {
      patchDay(date, (list) => list.filter((e) => e.id !== entry.id));
      try {
        await deleteEntry(user.uid, date, entry.id);
      } catch (err) {
        console.warn("Couldn't delete:", err);
        patchDay(date, (list) => [...list, entry]);
        fail.current("Couldn't delete that.");
      }
    },
    [user, date, patchDay],
  );

  const restore = useCallback((entry) => add([cloneEntry(entry)]).catch(() => {}), [add]);

  return useMemo(
    () => ({ log, loaded, add, update, remove, restore, isToday: date === dateKey() }),
    [log, loaded, add, update, remove, restore, date],
  );
}
