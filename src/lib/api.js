import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "./firebaseAdmin";
import { GeminiError } from "./gemini";

export const fail = (error, status) => NextResponse.json({ error }, { status });

/** @returns {Promise<{ uid: string, authTime: number } | { error: string, status: number }>} */
export async function requireUser(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return { error: "Not signed in.", status: 401 };
  try {
    const t = await adminAuth().verifyIdToken(token);
    return { uid: t.uid, authTime: t.auth_time };
  } catch {
    return { error: "Your session expired. Please sign in again.", status: 401 };
  }
}

// Generous for a person, tight for a runaway loop or a scraped token.
export const DAILY_LIMITS = { chat: 100, photo: 40 };

/**
 * Count one AI call against today's quota. The counter lives in a top-level
 * collection that no security rule opens, so a user can't reset their own (it
 * used to sit under users/{uid}, which they can write to). The transaction
 * stops parallel requests from slipping past the limit together.
 *
 * If Firestore itself is down the call is allowed: not being able to count is
 * no reason to stop someone logging lunch.
 */
export async function takeQuota(uid, kind) {
  const day = new Date().toISOString().slice(0, 10);
  const ref = adminDb().collection("usage").doc(`${uid}_${day}`);
  try {
    const count = adminDb().runTransaction(async (tx) => {
      const used = (await tx.get(ref)).data()?.[kind] || 0;
      if (used >= DAILY_LIMITS[kind]) return false;
      tx.set(
        ref,
        { uid, day, [kind]: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      return true;
    });
    count.catch(() => {}); // may still fail after we've stopped waiting
    // The SDK retries for a minute when Firestore is unreachable. Don't make
    // the user wait for that.
    return await Promise.race([
      count,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), 3000)),
    ]);
  } catch (err) {
    console.warn("usage counter unavailable:", err?.message);
    return true;
  }
}

// Upstream error text can name projects, quotas and key state. Log it, and give
// the user something they can act on.
export function aiFailure(err, where) {
  console.error(where, err?.status || "", err?.message);
  if (err instanceof GeminiError) {
    if (err.status === 429) return fail("The AI is busy right now. Try again in a minute.", 429);
    if (err.status === 504) return fail("The AI took too long. Try again.", 504);
    if (err.code === "empty") return fail("The AI couldn't read that. Try rewording it or another photo.", 422);
    return fail("The AI service isn't available right now.", 502);
  }
  return fail("Something went wrong on our side.", 500);
}
