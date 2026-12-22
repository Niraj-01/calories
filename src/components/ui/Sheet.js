"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import styles from "./Sheet.module.css";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
let openSheets = 0;

/**
 * Bottom sheet with the parts every dialog needs: focus moves in and is kept
 * in, Escape and the backdrop close it, focus goes back where it came from, and
 * the page behind doesn't scroll. `children` may be a function of `close`, which
 * plays the exit before unmounting.
 */
export default function Sheet({ title, onClose, children, footer, tall = false, initialFocus }) {
  const [shown, setShown] = useState(false);
  const panel = useRef(null);
  const titleId = useId();

  const close = useCallback(() => {
    setShown(false);
    setTimeout(onClose, 220); // closing twice is harmless: onClose just clears state
  }, [onClose]);

  useEffect(() => {
    const returnTo = document.activeElement;
    openSheets += 1;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      setShown(true);
      (initialFocus?.current || panel.current)?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(raf);
      openSheets -= 1;
      if (!openSheets) document.body.style.overflow = "";
      returnTo?.focus?.({ preventScroll: true });
    };
  }, [initialFocus]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const render = (x) => (typeof x === "function" ? x(close) : x);

  return createPortal(
    <div className={`${styles.overlay} ${shown ? styles.shown : ""}`} onClick={close} onKeyDown={onKeyDown}>
      <div
        ref={panel}
        className={`${styles.panel} ${tall ? styles.tall : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>{title}</h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className={styles.body}>{render(children)}</div>
        {footer && <div className={styles.foot}>{render(footer)}</div>}
      </div>
    </div>,
    document.body,
  );
}
