"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, warmUpSignIn } from "@/src/context/AuthContext";
import styles from "./LoginPage.module.css";

// A real example of what the app does, instead of a slogan. Same numbers the
// app itself gives for this sentence.
const EXAMPLE = [
  { name: "Roti", amount: "80 g", kcal: 211 },
  { name: "Dal", amount: "150 g", kcal: 228 },
  { name: "Chai", amount: "150 g", kcal: 86 },
];

export default function LoginPage() {
  const { signIn, startDemo } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    warmUpSignIn();
  }, []);

  return (
    <main className={styles.container}>
      <div className={styles.content}>
        <p className={styles.appName}>Calories</p>
        <h1 className={styles.title}>Say what you ate. It does the maths.</h1>

        <div className={styles.example} aria-label="Example">
          <p className={styles.said}>2 rotis, a bowl of dal and chai</p>
          <ul>
            {EXAMPLE.map((e) => (
              <li key={e.name}>
                <span>{e.name}<small>{e.amount}</small></span>
                <b>{e.kcal}</b>
              </li>
            ))}
          </ul>
          <p className={styles.total}><span>Total</span><b>525 kcal</b></p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.googleBtn}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(await signIn());
              setBusy(false);
            }}
          >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
          >
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.97 10.97 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l2.85-2.22.81-.62Z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
            />
          </svg>
            {busy ? "Opening Google…" : "Continue with Google"}
          </button>
          <button type="button" className={styles.demoBtn} onClick={startDemo}>Try the demo, no sign-in</button>
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>

        <p className={styles.footer}>
          Your log is private to your account. <Link href="/privacy">Privacy policy</Link>
        </p>
      </div>
    </main>
  );
}
