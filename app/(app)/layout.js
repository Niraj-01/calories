import { headers } from "next/headers";
import AppShell from "@/src/components/AppShell";

// Personalized, auth-gated routes. They render per request so the CSP nonce
// from middleware.js can be stamped onto the inline scripts. Keeping
// force-dynamic here, not on the root layout, lets /privacy stay static.
export const dynamic = "force-dynamic";

export default async function AppGroupLayout({ children }) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <>
      {/* Blocking on purpose: it picks the theme before anything is painted. */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
      <script src="/theme.js" nonce={nonce} suppressHydrationWarning />
      <AppShell>{children}</AppShell>
    </>
  );
}
