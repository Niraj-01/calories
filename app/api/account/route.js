import { NextResponse } from "next/server";
import { fail, requireUser } from "@/src/lib/api";
import { adminAuth, adminDb } from "@/src/lib/firebaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 60;

// Deleting an account needs a sign-in from the last 10 minutes, so a phone left
// unlocked or a leaked token can't wipe someone's history.
const MAX_AUTH_AGE_S = 600;

export async function DELETE(request) {
  const auth = await requireUser(request);
  if (auth.error) return fail(auth.error, auth.status);
  if (Date.now() / 1000 - auth.authTime > MAX_AUTH_AGE_S) {
    return NextResponse.json({ error: "Please sign in again to confirm.", code: "reauth" }, { status: 403 });
  }
  try {
    const db = adminDb();
    // Data first: if this fails the user can still sign in and try again.
    await db.recursiveDelete(db.collection("users").doc(auth.uid));
    const usage = await db.collection("usage").where("uid", "==", auth.uid).get();
    await Promise.all(usage.docs.map((d) => d.ref.delete()));
    await adminAuth().deleteUser(auth.uid);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("/api/account", err);
    return fail("Couldn't finish deleting your account. Try again.", 500);
  }
}
