/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The dashboard became Insights; old links and home-screen shortcuts still work.
  async redirects() {
    return [{ source: "/dashboard", destination: "/insights", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    // The app's routes are force-dynamic (per-request CSP nonce), and by default
    // the client router refetches a dynamic page from the server on every
    // visit. The pages themselves are client-rendered shells that load their
    // own data from Firestore on mount, so a cached copy is never stale in any
    // way that matters — keep visited (dynamic) and prefetched (static) pages
    // for a day, so switching tabs never waits on the server (or on a server
    // cold start) for as long as the app stays open.
    staleTimes: {
      dynamic: 86400,
      static: 86400,
    },
  },
};

export default nextConfig;
