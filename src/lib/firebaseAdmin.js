import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// Server-side Firebase. On App Hosting the runtime service account is picked up
// automatically. Locally, point FIRESTORE_EMULATOR_HOST and
// FIREBASE_AUTH_EMULATOR_HOST at the emulators, or set FIREBASE_SERVICE_ACCOUNT
// to a service-account JSON.
function ensureApp() {
  if (getApps().length) return;
  const svc = process.env.FIREBASE_SERVICE_ACCOUNT;
  initializeApp({
    projectId: process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "calories-88b0d",
    ...(svc ? { credential: cert(JSON.parse(svc)) } : {}),
  });
}

let db = null;
export function adminDb() {
  ensureApp();
  db ||= getFirestore();
  return db;
}

export function adminAuth() {
  ensureApp();
  return getAuth();
}
