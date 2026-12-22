"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/context/AuthContext";
import { addDays, dateKey } from "@/src/domain/dates";
import { logToCsv } from "@/src/domain/exportCsv";
import { ACTIVITY, calorieFloor, calorieTarget, serializeSettings } from "@/src/domain/goals";
import { applyChange, SPLIT_OPTIONS } from "@/src/domain/settingsChange";
import { MACROS, num } from "@/src/domain/nutrition";
import useSettings from "@/src/hooks/useSettings";
import { getDayRange, saveSettings } from "@/src/services/store";
import Icon from "@/src/components/ui/Icon";
import Sheet from "@/src/components/ui/Sheet";
import { useToast } from "@/src/components/Toast";
import styles from "./SettingsPage.module.css";

const GOALS = [["lose", "Lose"], ["maintain", "Maintain"], ["gain", "Gain"]];
const DIETS = [["any", "Everything"], ["egg", "Veg + egg"], ["veg", "Veg"]];
const THEMES = [["system", "Auto"], ["light", "Light"], ["dark", "Dark"]];
const NAMES = { protein: "Protein", carbs: "Carbs", fat: "Fat" };

const LIMITS = { age: [13, 100], height: [100, 230], weight: [25, 300], calorieGoal: [800, 8000] };
const outside = (k, v) => v !== null && v !== "" && (Number(v) < LIMITS[k][0] || Number(v) > LIMITS[k][1]);

function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{text}</button>
      ))}
    </div>
  );
}

function NumberRow({ id, label, unit, value, onChange, error }) {
  return (
    <div className={styles.row}>
      <label htmlFor={id}>{label}</label>
      <span className={styles.field}>
        <input id={id} type="number" inputMode="decimal" step="any" value={value ?? ""} placeholder="Not set" aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
        {unit && <span>{unit}</span>}
      </span>
      {error && <p id={`${id}-e`} className={styles.fieldError}>{error}</p>}
    </div>
  );
}

function DeleteSheet({ onDelete, onClose }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Sheet title="Delete your account?" onClose={busy ? () => {} : onClose}>
      <p className={styles.sheetText}>
        This permanently removes your food log, custom foods, saved meals, chat history and sign-in. It can&apos;t be undone. Export your log first if you want a copy.
      </p>
      <label className="label" htmlFor="confirm-delete" style={{ textTransform: "none", letterSpacing: 0, marginTop: 16 }}>Type DELETE to confirm</label>
      <input id="confirm-delete" className="input" autoCapitalize="characters" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p className={styles.fieldError} role="alert">{error}</p>}
      <button
        type="button"
        className={styles.danger}
        disabled={text.trim().toUpperCase() !== "DELETE" || busy}
        onClick={async () => {
          setBusy(true);
          setError(await onDelete());
          setBusy(false);
        }}
      >
        {busy ? "Deleting…" : "Delete everything"}
      </button>
    </Sheet>
  );
}

export default function SettingsPage() {
  const { user, signOut, signIn, startDemo, reauthenticate } = useAuth();
  const router = useRouter();
  const fetched = useSettings(user);
  const [savedCopy, setSavedCopy] = useState(null); // what's stored, once saved from here
  const loaded = savedCopy || fetched;
  const [draft, setDraft] = useState(null); // null until the user changes something
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [theme, setTheme] = useState("system");
  const { showToast, toastNode } = useToast();

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTheme(localStorage.getItem("calo:theme") || "system");
    } catch {}
  }, []);

  const s = draft || loaded;
  const target = useMemo(() => (s ? calorieTarget(s) : null), [s]);

  if (!s) {
    return (
      <div className="page container" aria-busy="true">
        <h1 className="page-title" style={{ paddingTop: 16 }}>Settings</h1>
        <div className="skeleton" style={{ height: 260, borderRadius: 26, marginTop: 20 }} />
      </div>
    );
  }

  const change = (patch) => setDraft((d) => applyChange(d || loaded, patch));
  const errors = {
    age: outside("age", s.age) && "Enter an age from 13 to 100.",
    height: outside("height", s.height) && "Enter a height from 100 to 230 cm.",
    weight: outside("weight", s.weight) && "Enter a weight from 25 to 300 kg.",
    calorieGoal: (outside("calorieGoal", s.calorieGoal) || !s.calorieGoal) && "Enter a goal from 800 to 8,000 kcal.",
  };
  const invalid = Object.values(errors).some(Boolean);
  const low = !errors.calorieGoal && s.goalMode === "custom" && s.calorieGoal < calorieFloor(s.gender);

  const save = async () => {
    setSaving(true);
    try {
      await saveSettings(user.uid, serializeSettings(s));
      setSavedCopy(s);
      setDraft(null);
      showToast("Settings saved", "success");
    } catch (err) {
      console.warn("Couldn't save settings:", err);
      showToast("Couldn't save your settings. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      // A year at a time keeps each read a reasonable size.
      const range = {};
      let end = dateKey();
      for (let i = 0; i < 3; i++) {
        const start = addDays(end, -364);
        Object.assign(range, await getDayRange(user.uid, start, end));
        end = addDays(start, -1);
      }
      const url = URL.createObjectURL(new Blob([logToCsv(range)], { type: "text/csv;charset=utf-8" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `calories-${dateKey()}.csv` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.warn("Export failed:", err);
      showToast("Couldn't export your log. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async (retried = false) => {
    try {
      const res = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${await user.getIdToken(retried)}` } });
      if (res.ok) {
        await signOut();
        router.replace("/");
        return null;
      }
      const data = await res.json().catch(() => null);
      if (data?.code === "reauth" && !retried) {
        await reauthenticate();
        return deleteAccount(true);
      }
      return data?.error || "Couldn't delete your account. Try again.";
    } catch (err) {
      console.warn("Delete failed:", err);
      return "Couldn't confirm it's you, so nothing was deleted.";
    }
  };

  const leave = async () => {
    await signOut();
    router.replace("/");
  };

  return (
    <div className="page container fade-in">
      <h1 className="page-title" style={{ paddingTop: 16 }}>Settings</h1>

      <section className={styles.account}>
        <span className={styles.avatar}>{(s.displayName || user.displayName || user.email || "U").charAt(0).toUpperCase()}</span>
        <span className={styles.who}>
          <input
            aria-label="Your name"
            placeholder={user.displayName || "Your name"}
            maxLength={40}
            value={s.displayName}
            onChange={(e) => change({ displayName: e.target.value })}
          />
          <span>{user.isDemo ? "Demo account, saved in this browser" : user.email}</span>
        </span>
      </section>

      {user.isDemo && (
        <section className={styles.card}>
          <p className={styles.demoText}>Sign in to keep your own log, sync across devices and use the AI for photos and chat.</p>
          <button type="button" className="btn btn-primary btn-full" onClick={async () => { const e = await signIn(); if (e) showToast(e); }}>
            Sign in with Google
          </button>
        </section>
      )}

      <h2 className={styles.heading}>Your goal</h2>
      <section className={styles.card}>
        <Segmented label="Goal" options={GOALS} value={s.weightGoal} onChange={(weightGoal) => change({ weightGoal, goalMode: "auto" })} />
        <NumberRow id="kcal" label="Calories a day" unit="kcal" value={s.calorieGoal || null} error={errors.calorieGoal} onChange={(v) => change({ calorieGoal: v || 0, goalMode: "custom" })} />
        {s.goalMode === "auto" && target.bmr && (
          <p className={styles.help}>
            Your body burns about {target.tdee.toLocaleString("en-IN")} kcal a day ({target.bmr.toLocaleString("en-IN")} at rest).
            {target.note ? ` ${target.note}` : ""}
          </p>
        )}
        {s.goalMode === "auto" && !target.bmr && <p className={styles.help}>Add your age, height and weight below to calculate this.</p>}
        {s.goalMode === "custom" && (
          <p className={styles.help}>
            You set this number.{" "}
            {target.bmr && target.calories !== s.calorieGoal && (
              <button type="button" onClick={() => change({ goalMode: "auto", macroSplit: s.macroSplit === "custom" ? "balanced" : s.macroSplit })}>
                Use the calculated {target.calories.toLocaleString("en-IN")} kcal
              </button>
            )}
          </p>
        )}
        {low && <p className={styles.warn} role="status">That&apos;s below what&apos;s advised without medical supervision. Please check with a doctor or dietitian.</p>}
      </section>

      <h2 className={styles.heading}>Macros</h2>
      <section className={styles.card}>
        <div className={styles.splits} role="group" aria-label="Macro split">
          {SPLIT_OPTIONS.map((o) => (
            <button key={o.key} type="button" aria-pressed={s.macroSplit === o.key} onClick={() => change({ macroSplit: o.key })}>{o.label}</button>
          ))}
        </div>
        <div className={styles.macros}>
          {MACROS.map((k) => (
            <label key={k}>
              <span style={{ color: `var(--text-${k})` }}>{NAMES[k]}</span>
              <span className={styles.macroField}>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={s.macros[k] || ""}
                  readOnly={s.macroSplit !== "custom"}
                  onChange={(e) => change({ macros: { ...s.macros, [k]: Math.min(num(e.target.value), 1200) } })}
                />
                g
              </span>
            </label>
          ))}
        </div>
        {s.macroSplit === "custom" && <p className={styles.help}>Your calorie goal follows from these grams.</p>}
      </section>

      <h2 className={styles.heading}>About you</h2>
      <section className={styles.card}>
        <Segmented label="Sex, for the calorie formula" options={[["male", "Male"], ["female", "Female"]]} value={s.gender} onChange={(gender) => change({ gender })} />
        <NumberRow id="age" label="Age" value={s.age} error={errors.age} onChange={(age) => change({ age })} />
        <NumberRow id="height" label="Height" unit="cm" value={s.height} error={errors.height} onChange={(height) => change({ height })} />
        <NumberRow id="weight" label="Weight" unit="kg" value={s.weight && Math.round(s.weight * 10) / 10} error={errors.weight} onChange={(weight) => change({ weight })} />
        <div className={styles.row}>
          <label htmlFor="activity">Activity</label>
          <span className={styles.select}>
            <select id="activity" value={s.activityLevel} onChange={(e) => change({ activityLevel: Number(e.target.value) })}>
              {ACTIVITY.map((a) => <option key={a.value} value={a.value}>{a.title}: {a.desc.toLowerCase()}</option>)}
            </select>
            <Icon name="down" size={16} />
          </span>
        </div>
      </section>

      <h2 className={styles.heading}>Preferences</h2>
      <section className={styles.card}>
        <p className={styles.optLabel}>Suggest foods that are</p>
        <Segmented label="Diet" options={DIETS} value={s.diet} onChange={(diet) => change({ diet })} />
        <p className={styles.optLabel}>Appearance</p>
        <Segmented label="Appearance" options={THEMES} value={theme} onChange={(t) => { setTheme(t); window.__setTheme?.(t); }} />
      </section>

      <h2 className={styles.heading}>Your data</h2>
      <section className={`${styles.card} ${styles.links}`}>
        <button type="button" onClick={exportCsv} disabled={exporting}>
          {exporting ? "Preparing your file…" : "Export your log (CSV)"}<Icon name="download" size={18} />
        </button>
        <Link href="/privacy">Privacy policy<Icon name="right" size={16} /></Link>
        {user.isDemo ? (
          <button type="button" onClick={() => { startDemo(); router.push("/"); }}>Reset the demo<Icon name="right" size={16} /></button>
        ) : (
          <button type="button" className={styles.red} onClick={() => setDeleting(true)}>Delete account<Icon name="right" size={16} /></button>
        )}
      </section>

      <button type="button" className={styles.signOut} onClick={leave}>{user.isDemo ? "Leave the demo" : "Sign out"}</button>

      {draft && JSON.stringify(serializeSettings(draft)) !== JSON.stringify(serializeSettings(loaded)) && (
        <div className={styles.saveBar}>
          <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)}>Discard</button>
          <button type="button" className="btn btn-primary" disabled={saving || invalid} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      )}
      {deleting && <DeleteSheet onDelete={() => deleteAccount()} onClose={() => setDeleting(false)} />}
      {toastNode}
    </div>
  );
}
