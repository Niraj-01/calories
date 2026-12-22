"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/src/context/AuthContext";
import { num, sumMacros } from "@/src/domain/nutrition";
import {
  addMyFood, addSavedMeal, deleteMyFood, deleteSavedMeal, getMyFoods, getSavedMeals, updateMyFood,
} from "@/src/services/store";
import Icon from "@/src/components/ui/Icon";
import Sheet from "@/src/components/ui/Sheet";
import { useToast } from "@/src/components/Toast";
import styles from "./MyFoodsPage.module.css";

const BLANK = { name: "", calories: "", protein: "", carbs: "", fat: "", fiber: "", defaultAmount: "1", defaultUnit: "serving" };
const UNITS = ["serving", "g", "ml", "oz"];
const MACRO_FIELDS = [["calories", "Calories"], ["protein", "Protein (g)"], ["carbs", "Carbs (g)"], ["fat", "Fat (g)"], ["fiber", "Fibre (g)"]];
const byName = (a, b) => a.name.localeCompare(b.name);
const tempId = () => `temp-${Math.random().toString(36).slice(2, 9)}`;

function FoodSheet({ food, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(() => (food ? { ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, String(food[k] ?? BLANK[k])])) } : BLANK));
  const name = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const valid = form.name.trim() && num(form.calories) > 0 && num(form.defaultAmount) > 0;

  return (
    <Sheet
      title={food ? "Edit food" : "New food"}
      onClose={onClose}
      initialFocus={food ? undefined : name}
      footer={(close) => (
        <div className={styles.actions}>
          {food && (
            <button type="button" className={styles.delete} onClick={() => { onDelete(); close(); }} aria-label={`Delete ${food.name}`}>
              <Icon name="trash" />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-full"
            disabled={!valid}
            onClick={() => {
              onSave({
                name: form.name.trim(),
                ...Object.fromEntries(MACRO_FIELDS.map(([k]) => [k, num(form[k])])),
                defaultAmount: num(form.defaultAmount),
                defaultUnit: form.defaultUnit,
              });
              close();
            }}
          >
            {food ? "Save changes" : "Add food"}
          </button>
        </div>
      )}
    >
      <label className={styles.field}>
        <span>Name</span>
        <input ref={name} className="input" value={form.name} maxLength={80} onChange={set("name")} placeholder="Mum's besan chilla" />
      </label>
      {/* The amount comes first because every number below is for that amount. */}
      <div className={styles.per}>
        <label className={styles.field}>
          <span>These numbers are for</span>
          <input className="input" type="number" inputMode="decimal" min="0" step="any" value={form.defaultAmount} onChange={set("defaultAmount")} />
        </label>
        <label className={styles.field}>
          <span className="sr-only">Unit</span>
          <select className="input" value={form.defaultUnit} onChange={set("defaultUnit")}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.grid}>
        {MACRO_FIELDS.map(([k, label]) => (
          <label key={k} className={styles.field}>
            <span>{label}</span>
            <input className="input" type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={form[k] === "0" ? "" : form[k]} onChange={set(k)} />
          </label>
        ))}
      </div>
    </Sheet>
  );
}

export default function MyFoodsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState("foods");
  const [foods, setFoods] = useState(null);
  const [meals, setMeals] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | food
  const { showToast, toastNode } = useToast();

  useEffect(() => {
    if (!user) return;
    let live = true;
    const load = (get, set) => {
      let fresh = false;
      get(user.uid, { cache: true }).then((v) => live && !fresh && v?.length && set(v)).catch(() => {});
      get(user.uid)
        .then((v) => {
          fresh = true;
          if (live) set(v);
        })
        .catch((err) => {
          console.warn("Couldn't load:", err);
          if (live) set((prev) => prev || []);
        });
    };
    load(getMyFoods, setFoods);
    load(getSavedMeals, setMeals);
    return () => {
      live = false;
    };
  }, [user]);

  const save = async (data) => {
    const old = editing === "new" ? null : editing;
    const id = old?.id || tempId();
    setFoods((prev) => [...prev.filter((f) => f.id !== id), { ...old, id, ...data }].sort(byName));
    try {
      if (old) await updateMyFood(user.uid, id, data);
      else {
        const real = await addMyFood(user.uid, data);
        setFoods((prev) => prev.map((f) => (f.id === id ? { ...f, id: real } : f)));
      }
    } catch (err) {
      console.warn("Couldn't save food:", err);
      setFoods((prev) => [...prev.filter((f) => f.id !== id), ...(old ? [old] : [])].sort(byName));
      showToast(`Couldn't save ${data.name}.`);
    }
  };

  // Shared by both lists: gone at once, undo for a few seconds, back if refused.
  const removeFrom = async (item, set, del, add) => {
    set((prev) => prev.filter((x) => x.id !== item.id));
    const putBack = (x) => set((prev) => [...prev, x].sort(byName));
    try {
      await del(user.uid, item.id);
      showToast(`Deleted ${item.name}`, "success", {
        label: "Undo",
        onClick: async () => {
          const { id: _old, createdAt: _at, ...data } = item;
          try {
            putBack({ ...data, id: await add(user.uid, data) });
          } catch {
            showToast("Couldn't restore that.");
          }
        },
      });
    } catch (err) {
      console.warn("Couldn't delete:", err);
      putBack(item);
      showToast(`Couldn't delete ${item.name}.`);
    }
  };

  const list = tab === "foods" ? foods : meals;

  return (
    <div className="page container fade-in">
      <header className={styles.header}>
        <h1 className="page-title">Foods</h1>
        {tab === "foods" && (
          <button type="button" className={styles.new} onClick={() => setEditing("new")}>
            <Icon name="plus" size={16} width={2.6} />New food
          </button>
        )}
      </header>

      <div className="segmented" role="tablist" aria-label="Library" style={{ marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={tab === "foods"} onClick={() => setTab("foods")}>My foods</button>
        <button type="button" role="tab" aria-selected={tab === "meals"} onClick={() => setTab("meals")}>Saved meals</button>
      </div>

      {!list ? (
        <div className="skeleton" style={{ height: 220, borderRadius: 26 }} aria-busy="true" />
      ) : !list.length ? (
        <div className="empty-state">
          <p className="empty-state-text">
            {tab === "foods"
              ? "Add the things only you eat: home recipes, your mess thali, a protein shake. They show up first when you search."
              : "Log a meal you eat often, open it on Today and tap “Save as a meal”. After that it's one tap to log."}
          </p>
          {tab === "foods" && (
            <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setEditing("new")}>Add your first food</button>
          )}
        </div>
      ) : (
        <ul className={styles.list}>
          {tab === "foods" &&
            foods.map((f) => (
              <li key={f.id}>
                <button type="button" className={styles.row} onClick={() => setEditing(f)} disabled={String(f.id).startsWith("temp-")}>
                  <span className={styles.info}>
                    <span className={styles.name}>{f.name}</span>
                    <span className={styles.meta}>
                      {f.defaultAmount || 100} {f.defaultUnit || "g"}, P {Math.round(f.protein || 0)} C {Math.round(f.carbs || 0)} F {Math.round(f.fat || 0)}
                    </span>
                  </span>
                  <span className={styles.kcal}>{Math.round(f.calories)}</span>
                  <Icon name="right" size={15} width={2.4} />
                </button>
              </li>
            ))}
          {tab === "meals" &&
            meals.map((m) => (
              <li key={m.id} className={styles.row}>
                <span className={styles.info}>
                  <span className={styles.name}>{m.name}</span>
                  <span className={styles.metaWrap}>{m.items.map((i) => i.name).join(", ")}</span>
                </span>
                <span className={styles.kcal}>{sumMacros(m.items).calories}</span>
                <button type="button" className="icon-btn" onClick={() => removeFrom(m, setMeals, deleteSavedMeal, addSavedMeal)} aria-label={`Delete ${m.name}`}>
                  <Icon name="trash" size={17} />
                </button>
              </li>
            ))}
        </ul>
      )}

      {editing && (
        <FoodSheet
          food={editing === "new" ? null : editing}
          onSave={save}
          onDelete={() => removeFrom(editing, setFoods, deleteMyFood, addMyFood)}
          onClose={() => setEditing(null)}
        />
      )}
      {toastNode}
    </div>
  );
}
