"use client";

import { useEffect, useRef, useState } from "react";
import { ACTIVITY, calorieTarget, defaultSplit, macroTargets, normalizeSettings, serializeSettings } from "@/src/domain/goals";
import { saveSettings } from "@/src/services/store";
import Icon from "@/src/components/ui/Icon";
import styles from "./OnboardingFlow.module.css";

const GOALS = [
  { key: "lose", title: "Lose weight", desc: "A steady deficit with extra protein" },
  { key: "maintain", title: "Stay where I am", desc: "Eat about what you burn" },
  { key: "gain", title: "Gain muscle", desc: "A small surplus to build on" },
];
const DIETS = [
  { key: "any", title: "Everything" },
  { key: "egg", title: "Vegetarian, with eggs" },
  { key: "veg", title: "Vegetarian" },
];
const TITLES = ["What's your goal?", "A bit about you", "How active are you?", "What do you eat?", "Your daily plan"];
const between = (v, lo, hi) => Number(v) >= lo && Number(v) <= hi;

function Choices({ options, value, onPick }) {
  return (
    <div className={styles.choices}>
      {options.map((o) => (
        <button key={o.key} type="button" className={styles.choice} aria-pressed={value === o.key} onClick={() => onPick(o.key)}>
          <span>
            <b>{o.title}</b>
            {o.desc && <small>{o.desc}</small>}
          </span>
          {value === o.key && <Icon name="check" size={20} width={2.6} />}
        </button>
      ))}
    </div>
  );
}

export default function OnboardingFlow({ user, onComplete }) {
  const [step, setStep] = useState(0);
  // Body details start empty: made-up defaults look like an answer, and people
  // tap straight past them to a wrong goal.
  const [a, setA] = useState({ weightGoal: null, gender: null, age: "", height: "", weight: "", activity: null, diet: null });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const title = useRef(null);
  const set = (k) => (v) => setA((prev) => ({ ...prev, [k]: v }));

  useEffect(() => {
    title.current?.focus();
  }, [step]);

  const profile = {
    weightGoal: a.weightGoal,
    gender: a.gender,
    age: Number(a.age),
    height: Number(a.height),
    weight: Number(a.weight),
    activityLevel: ACTIVITY.find((x) => x.key === a.activity)?.value,
  };
  const ok = [
    !!a.weightGoal,
    !!a.gender && between(a.age, 13, 100) && between(a.height, 100, 230) && between(a.weight, 25, 300),
    !!a.activity,
    !!a.diet,
    true,
  ][step];
  const target = step === 4 ? calorieTarget(profile) : null;
  const split = defaultSplit(a.weightGoal);
  const macros = target && macroTargets(target.calories, split);

  const save = async (settings) => {
    setSaving(true);
    setError(null);
    try {
      await saveSettings(user.uid, settings);
      onComplete();
    } catch (err) {
      console.warn("Onboarding save failed", err);
      setError("Couldn't save your plan. Check your connection and try again.");
      setSaving(false);
    }
  };
  const name = user.displayName?.split(" ")[0] || "";
  const finish = () =>
    save(serializeSettings(normalizeSettings({ ...profile, displayName: name, diet: a.diet, calorieGoal: target.calories, macroSplit: split, goalMode: "auto" })));
  const skip = () => save({ displayName: name, calorieGoal: 2000, goalMode: "custom" });

  const input = (k, label, unit) => (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.inputWrap}>
        <input className="input" type="number" inputMode="decimal" value={a[k]} onChange={(e) => set(k)(e.target.value)} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  );

  return (
    <main className={styles.wrap} data-fullscreen>
      <div className={styles.top}>
        <button type="button" className="icon-btn" onClick={() => setStep((s) => s - 1)} disabled={step === 0} aria-label="Back">
          <Icon name="left" size={18} />
        </button>
        <div className={styles.progress} role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1} aria-label="Setup progress">
          <span style={{ width: `${((step + 1) / 5) * 100}%` }} />
        </div>
        <button type="button" className={styles.skip} onClick={skip} disabled={saving}>Skip</button>
      </div>

      <h1 ref={title} tabIndex={-1} className={styles.title}>{TITLES[step]}</h1>

      <div className={styles.body} key={step}>
        {step === 0 && <Choices options={GOALS} value={a.weightGoal} onPick={set("weightGoal")} />}
        {step === 1 && (
          <>
            <p className={styles.text}>Used only to work out how much energy your body needs.</p>
            <div className="segmented" role="group" aria-label="Sex, for the calorie formula">
              {["male", "female"].map((g) => (
                <button key={g} type="button" aria-pressed={a.gender === g} onClick={() => set("gender")(g)}>{g === "male" ? "Male" : "Female"}</button>
              ))}
            </div>
            <div className={styles.fields}>
              {input("age", "Age")}
              {input("height", "Height", "cm")}
              {input("weight", "Weight", "kg")}
            </div>
          </>
        )}
        {step === 2 && <Choices options={ACTIVITY} value={a.activity} onPick={set("activity")} />}
        {step === 3 && (
          <>
            <p className={styles.text}>So suggestions are things you&apos;d actually eat.</p>
            <Choices options={DIETS} value={a.diet} onPick={set("diet")} />
          </>
        )}
        {step === 4 && (
          <>
            <p className={styles.big}>{target.calories.toLocaleString("en-IN")}<small> kcal a day</small></p>
            <dl className={styles.macros}>
              {Object.entries(macros).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd style={{ color: `var(--text-${k})` }}>{v} g</dd>
                </div>
              ))}
            </dl>
            <p className={styles.text}>
              You burn roughly {target.tdee.toLocaleString("en-IN")} kcal a day. {target.note || "It's an estimate, so see how a couple of weeks go and adjust it in Settings."}
            </p>
          </>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>

      <button type="button" className="btn btn-primary btn-full" disabled={!ok || saving} onClick={() => (step < 4 ? setStep(step + 1) : finish())}>
        {step < 4 ? "Continue" : saving ? "Saving…" : "Start tracking"}
      </button>
    </main>
  );
}
