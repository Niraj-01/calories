"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/src/context/AuthContext";
import useBarcode, { makeBarcodeReader } from "@/src/hooks/useBarcode";
import { lookupBarcode } from "@/src/services/foodIndex";
import { analyzePhoto, shrinkImage } from "@/src/services/mealService";
import MealConfirmCard from "@/src/components/MealConfirmCard";
import Icon from "@/src/components/ui/Icon";
import styles from "./CameraModal.module.css";

/**
 * One camera for both jobs. While the preview runs it watches for a product
 * barcode; the shutter sends a photo to the AI.
 *   onLog(items, meal)  log the foods found in a photo
 *   onProduct(food)     a scanned product, on to choosing a portion
 */
export default function CameraModal({ meal, onLog, onProduct, onClose }) {
  const { user } = useAuth();
  const [stage, setStage] = useState("live"); // live | busy | result
  const [busyText, setBusyText] = useState("");
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [items, setItems] = useState(null);
  const [ready, setReady] = useState(false);
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState("");
  const video = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const root = useRef(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (stage !== "live") return;
    let live = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (!live) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        if (video.current) video.current.srcObject = s;
        setReady(true);
      })
      .catch(() => {}); // no camera or no permission: the gallery button still works
    return () => {
      live = false;
      stop();
    };
  }, [stage, stop]);

  useEffect(() => {
    const returnTo = document.activeElement;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => {
      document.body.style.overflow = "";
      returnTo?.focus?.({ preventScroll: true });
    };
  }, []);

  const onBarcode = useCallback(
    async (value) => {
      navigator.vibrate?.(40);
      setBusyText("Looking up that barcode");
      setStage("busy");
      setError(null);
      try {
        const food = await lookupBarcode(value);
        if (food) {
          onProduct(food);
          return;
        }
        setError(`Barcode ${value} isn't in Open Food Facts. Take a photo of the food instead.`);
      } catch (err) {
        setError(err.message);
      }
      setStage("live");
    },
    [onProduct],
  );

  // Pause detection while an error is up, or the same unknown barcode would
  // fire again on the next frame.
  useBarcode(video, stage === "live" && ready && !error && !typing, onBarcode);

  const analyze = async (source) => {
    setError(null);
    setBusyText("Working out what's on the plate");
    setStage("busy");
    try {
      const canvas = await shrinkImage(source);
      setPreview(canvas.toDataURL("image/jpeg", 0.7));
      if (source instanceof Blob) {
        // A photo from the gallery might be of a barcode.
        const read = await makeBarcodeReader().catch(() => null);
        const found = await read?.(canvas).catch(() => null);
        read?.dispose?.();
        if (found && /^\d{6,14}$/.test(found)) {
          setPreview(null);
          await onBarcode(found);
          return;
        }
      }
      setItems(await analyzePhoto(user, canvas));
      setStage("result");
    } catch (err) {
      setPreview(null);
      setError(err.message || "Couldn't read that photo. Try another.");
      setStage("live");
    }
  };

  const shoot = () => (ready && video.current?.videoWidth ? analyze(video.current) : file.current?.click());

  const log = async (list, toMeal) => {
    try {
      await onLog(list, toMeal);
      onClose();
    } catch {
      // Today showed the error; the card stays open for a retry.
    }
  };

  return createPortal(
    <div
      ref={root}
      className={styles.scanner}
      role="dialog"
      aria-modal="true"
      aria-label="Scan food"
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <video ref={video} className={`${styles.video} ${ready && stage === "live" ? styles.videoOn : ""}`} autoPlay playsInline muted />
      {preview && (
        // A data: URL of the user's own photo; next/image has nothing to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className={styles.still} />
      )}
      <div className={styles.vignette} />

      <button type="button" className={styles.close} onClick={onClose} aria-label="Close camera">
        <Icon name="close" size={20} width={2.4} />
      </button>

      {stage !== "result" && (
        <div className={`${styles.reticle} ${stage === "busy" ? styles.busy : ""}`} aria-hidden="true">
          <span className={styles.tl} />
          <span className={styles.tr} />
          <span className={styles.bl} />
          <span className={styles.br} />
        </div>
      )}

      <div className={styles.status} role="status">
        {stage === "busy" && (
          <span className={styles.pill}>
            <span className={styles.spin} />
            {busyText}
          </span>
        )}
      </div>

      {stage === "live" && (
        <div className={styles.bottom}>
          {error ? (
            <div className={styles.error} role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)}>OK</button>
            </div>
          ) : (
            <p className={styles.hint}>
              {ready ? "Photograph your plate, or hold a barcode in the frame" : "Choose a photo of your plate or a barcode"}
            </p>
          )}
          {typing ? (
            <form
              className={styles.manual}
              onSubmit={(e) => {
                e.preventDefault();
                if (/^\d{6,14}$/.test(code)) {
                  setTyping(false);
                  onBarcode(code);
                }
              }}
            >
              <input
                autoFocus
                inputMode="numeric"
                placeholder="Barcode number"
                aria-label="Barcode number"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 14))}
              />
              <button disabled={!/^\d{6,14}$/.test(code)}>Look up</button>
            </form>
          ) : (
            <div className={styles.controls}>
              <button type="button" className={styles.side} onClick={() => file.current?.click()} aria-label="Choose from gallery">
                <Icon name="image" size={24} />
              </button>
              <button type="button" className={styles.shutter} onClick={shoot} aria-label={ready ? "Take photo" : "Choose photo"}>
                <span />
              </button>
              <button type="button" className={styles.side} onClick={() => setTyping(true)} aria-label="Type a barcode">
                <Icon name="barcode" size={24} />
              </button>
            </div>
          )}
        </div>
      )}

      {stage === "result" && (
        <div className={styles.sheet}>
          <h2 className={styles.sheetTitle}>Here&apos;s what I see</h2>
          <p className={styles.sheetText}>Portions from a photo are a guess. Fix any that look off.</p>
          <MealConfirmCard items={items} meal={meal} onLog={log} />
          <button type="button" className={styles.retake} onClick={() => { setItems(null); setPreview(null); setStage("live"); }}>
            Take another photo
          </button>
        </div>
      )}

      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // so picking the same photo again still fires
          if (f) analyze(f);
        }}
      />
    </div>,
    document.body,
  );
}
