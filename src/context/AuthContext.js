"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  browserPopupRedirectResolver,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth, googleProvider } from "@/src/firebase";
import { DEMO_UID, resetDemo } from "@/src/services/store";

const AuthContext = createContext(null);
const DEMO_FLAG = "calo:demo-on";

const DEMO_USER = Object.freeze({ uid: DEMO_UID, displayName: "Demo", email: "", isDemo: true });

function demoFlag(value) {
  try {
    if (value === undefined) {
      // A shared link (/?demo=1) opens straight into the demo.
      if (new URLSearchParams(window.location.search).get("demo") === "1") localStorage.setItem(DEMO_FLAG, "1");
      return localStorage.getItem(DEMO_FLAG) === "1";
    }
    if (value) localStorage.setItem(DEMO_FLAG, "1");
    else localStorage.removeItem(DEMO_FLAG);
  } catch {}
  return !!value;
}

const DISMISSED = new Set(["auth/cancelled-popup-request", "auth/popup-closed-by-user", "auth/user-cancelled"]);
const SIGN_IN_ERRORS = {
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/unauthorized-domain": "Sign-in isn't set up for this web address yet.",
};

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (demoFlag()) {
      // Storage can only be read after mount: the server has no idea.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDemo(true);
      setLoading(false);
    }
    return onAuthStateChanged(auth, (u) => {
      setAccount(u);
      setLoading(false);
    });
  }, []);

  /** Resolves to an error message to show, or null. */
  const signIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      demoFlag(false);
      setDemo(false);
      return null;
    } catch (err) {
      if (DISMISSED.has(err.code)) return null;
      console.error("Sign-in error:", err);
      return SIGN_IN_ERRORS[err.code] || "Sign-in didn't work. Try again.";
    }
  }, []);

  const signOut = useCallback(async () => {
    demoFlag(false);
    setDemo(false);
    await firebaseSignOut(auth).catch((err) => console.error("Sign-out error:", err));
  }, []);

  const startDemo = useCallback(() => {
    resetDemo();
    demoFlag(true);
    setDemo(true);
  }, []);

  const reauthenticate = useCallback(async () => {
    await reauthenticateWithPopup(auth.currentUser, googleProvider, browserPopupRedirectResolver);
    await auth.currentUser.getIdToken(true);
  }, []);

  const value = useMemo(
    () => ({ user: demo ? DEMO_USER : account, loading, signIn, signOut, startDemo, reauthenticate }),
    [account, demo, loading, signIn, signOut, startDemo, reauthenticate],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// firebase.js skips the Google iframe at start-up for speed. The login screen
// calls this so the popup can open the moment it's tapped: mobile Safari blocks
// popups that open too long after the tap.
export function warmUpSignIn() {
  if (!auth) return;
  getRedirectResult(auth, browserPopupRedirectResolver).catch(() => {});
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
