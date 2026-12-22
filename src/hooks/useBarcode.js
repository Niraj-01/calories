"use client";

import { useEffect, useRef } from "react";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/** A function (canvas) => digits | null. Native where the browser has it, ZXing otherwise. */
export async function makeBarcodeReader() {
  if ("BarcodeDetector" in window) {
    try {
      const have = await window.BarcodeDetector.getSupportedFormats();
      const formats = FORMATS.filter((f) => have.includes(f));
      if (formats.length) {
        const detector = new window.BarcodeDetector({ formats });
        return async (canvas) => (await detector.detect(canvas))[0]?.rawValue || null;
      }
    } catch {
      // Listed but not usable (some desktop builds): fall through.
    }
  }
  const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
  const host = document.createElement("div");
  host.id = `bc-${Math.random().toString(36).slice(2)}`;
  host.hidden = true;
  document.body.appendChild(host);
  const reader = new Html5Qrcode(host.id, {
    verbose: false,
    formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E],
  });
  const read = async (canvas) => {
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (!blob) return null;
    try {
      return (await reader.scanFileV2(new File([blob], "frame.jpg", { type: "image/jpeg" }), false)).decodedText || null;
    } catch {
      return null; // "no barcode found" is reported as an error
    }
  };
  read.dispose = () => host.remove();
  return read;
}

/** Watch a live video for a product barcode while `active`. */
export default function useBarcode(videoRef, active, onCode) {
  const cb = useRef(onCode);
  useEffect(() => {
    cb.current = onCode;
  }, [onCode]);

  useEffect(() => {
    if (!active) return;
    let live = true, timer = null, read = null;
    const canvas = document.createElement("canvas");

    const tick = async () => {
      const v = videoRef.current;
      if (live && v?.videoWidth) {
        // The middle band at 800 px wide: enough for thin bars, cheap to decode.
        const w = Math.min(800, v.videoWidth);
        const k = w / v.videoWidth;
        const band = v.videoHeight * 0.6;
        canvas.width = w;
        canvas.height = Math.round(band * k);
        canvas.getContext("2d").drawImage(v, 0, (v.videoHeight - band) / 2, v.videoWidth, band, 0, 0, canvas.width, canvas.height);
        const code = await read(canvas).catch(() => null);
        if (live && code && /^\d{6,14}$/.test(code)) {
          cb.current(code);
          return;
        }
      }
      if (live) timer = setTimeout(tick, 350);
    };

    makeBarcodeReader()
      .then((r) => {
        read = r;
        if (live) tick();
        else r.dispose?.();
      })
      .catch((err) => console.warn("Barcode reader unavailable:", err));
    return () => {
      live = false;
      clearTimeout(timer);
      read?.dispose?.();
    };
  }, [active, videoRef]);
}
