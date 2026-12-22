import Link from "next/link";

export default function HistoryTabs({ active }) {
  return (
    <nav className="segmented" aria-label="History views" style={{ margin: "16px 0" }}>
      <Link href="/history" prefetch aria-current={active === "calendar" ? "page" : undefined}>Calendar</Link>
      <Link href="/insights" prefetch aria-current={active === "insights" ? "page" : undefined}>Insights</Link>
    </nav>
  );
}
