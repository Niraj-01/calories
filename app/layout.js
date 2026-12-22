import localFont from "next/font/local";
import "./globals.css";
import ServiceWorkerRegister from "@/src/components/ServiceWorkerRegister";

// force-dynamic lives on the (app) route group, not here, so public pages like
// /privacy can be prerendered while app routes still get a per-request CSP nonce.

// Fonts are in the repo (SIL OFL), so a build never depends on Google Fonts.
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-main",
  weight: "200 800",
  display: "swap",
});

const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-bricolage",
  weight: "200 800",
  display: "swap",
});

export const metadata = {
  applicationName: "Calories",
  title: "Calories — Daily Nutrition Tracker",
  description:
    "Say what you ate, snap it, scan it or search it. A fast calorie and macro tracker that knows Indian food.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Calories",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export function generateViewport() {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: "#F6F5F1",
  };
}

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning={true}
      className={`${jakarta.variable} ${bricolage.variable}`}
    >
      <body suppressHydrationWarning={true}>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
