"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "@/src/components/ui/Icon";
import styles from "./BottomNav.module.css";

const TABS = [
  { href: "/", label: "Today", icon: "today", match: ["/"] },
  { href: "/history", label: "History", icon: "calendar", match: ["/history", "/insights"] },
  { href: "/my-foods", label: "Foods", icon: "star", match: ["/my-foods"] },
  { href: "/settings", label: "Settings", icon: "settings", match: ["/settings"] },
];

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  const scan = () => {
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("calo:scan"));
      return;
    }
    try {
      sessionStorage.setItem("calo:autoscan", "1");
    } catch {}
    router.push("/");
  };

  const tab = (t) => {
    const active = t.match.includes(pathname);
    return (
      <Link
        key={t.href}
        href={t.href}
        // Fetched as soon as the nav renders, so a tap never waits on the server.
        prefetch={true}
        className={`${styles.tab} ${active ? styles.active : ""}`}
        aria-current={active ? "page" : undefined}
        // Tapping Today while on it goes back to today from an older day.
        onClick={() => t.href === "/" && pathname === "/" && window.dispatchEvent(new CustomEvent("calo:today"))}
      >
        <Icon name={t.icon} size={23} />
        <span className={styles.label}>{t.label}</span>
      </Link>
    );
  };

  return (
    <nav className={styles.nav} aria-label="Main">
      <div className={styles.fade} />
      <div className={styles.bar}>
        {TABS.slice(0, 2).map(tab)}
        <div className={styles.gap} />
        {TABS.slice(2).map(tab)}
      </div>
      <button type="button" className={styles.fab} onClick={scan} aria-label="Scan a meal or barcode">
        <Icon name="scan" size={30} />
      </button>
    </nav>
  );
}
