"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./Toast.module.css";

/**
 * showToast(message, "success" | "error", { label, onClick }?)
 * Render toastNode once in the page. A toast with an action stays up longer, so
 * there's time to reach Undo.
 */
export function useToast() {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "error", action = null) => {
    setToast({ id: Date.now() + Math.random(), message, type, action });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.action ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const toastNode =
    typeof document !== "undefined" && toast
      ? createPortal(
          <div key={toast.id} className={`${styles.toast} ${styles[toast.type]}`} role={toast.type === "error" ? "alert" : "status"}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  toast.action.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>,
          document.body,
        )
      : null;

  return { showToast, toastNode };
}
