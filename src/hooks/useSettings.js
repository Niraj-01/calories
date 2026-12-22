"use client";

import { useEffect, useState } from "react";
import { normalizeSettings } from "@/src/domain/goals";
import { getSettings } from "@/src/services/store";

/** Settings in one shape for every screen: cached copy first, then the server's. */
export default function useSettings(user) {
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    if (!user) return;
    let live = true, fresh = false;
    getSettings(user.uid, { cache: true })
      .then((s) => live && !fresh && s && setSettings(normalizeSettings(s)))
      .catch(() => {});
    getSettings(user.uid)
      .then((s) => {
        fresh = true;
        if (live) setSettings(normalizeSettings(s));
      })
      .catch((err) => {
        console.warn("Couldn't load settings:", err);
        // Never block a screen on this: fall back to defaults if nothing is cached.
        if (live) setSettings((prev) => prev || normalizeSettings(null));
      });
    return () => {
      live = false;
    };
  }, [user]);
  return settings;
}
