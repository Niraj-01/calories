import { defineConfig, devices } from "@playwright/test";

// Runs against the production build. Demo tests need nothing else; signed-in
// tests use the stand-in servers in tests/e2e/mocks.mjs, so no Firebase project,
// emulator or API key is involved. Run `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    ...devices["Pixel 7"],
    channel: process.env.PW_CHANNEL || undefined,
    timezoneId: "Asia/Kolkata",
    locale: "en-IN",
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "node tests/e2e/mocks.mjs", url: "http://127.0.0.1:3199/ok" },
    {
      command: "npm run start -- -p 3100",
      url: "http://127.0.0.1:3100/privacy",
      env: {
        GOOGLE_AI_API_KEY: "test-key",
        GEMINI_BASE_URL: "http://127.0.0.1:3199",
        FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:3199",
        FIRESTORE_EMULATOR_HOST: "127.0.0.1:3198", // nothing listens: quota checks must fail open
      },
    },
  ],
});
