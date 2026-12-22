import fs from "node:fs";
import { expect, test } from "@playwright/test";

// The signed-in app: the real Firebase SDKs in the browser and the real API
// routes, with Google's servers unreachable. That also makes every test here a
// test of working offline.

const API_KEY = fs.readFileSync("src/firebase.js", "utf8").match(/apiKey: "([^"]+)"/)[1];
const PROJECT = "calories-88b0d";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

function idToken({ authAge = 0 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({
    iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: "test-user", user_id: "test-user",
    iat: now - 5, exp: now + 3600, auth_time: now - authAge,
  })}.`;
}

test.beforeEach(async ({ page, context }) => {
  await context.route(/googleapis\.com|firebaseapp\.com|accounts\.google\.com|apis\.google\.com/, (r) => {
    if (r.request().url().includes("accounts:lookup")) {
      return r.fulfill({ json: { users: [{ localId: "test-user", email: "t@example.com", displayName: "Asha Rao", providerUserInfo: [], validSince: "0", lastLoginAt: "0", createdAt: "0" }] } });
    }
    return r.abort();
  });
  await page.goto("/privacy");
  await page.evaluate(
    ({ key, token }) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("firebaseLocalStorageDb", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" });
        open.onerror = reject;
        open.onsuccess = () => {
          const tx = open.result.transaction("firebaseLocalStorage", "readwrite");
          const name = `firebase:authUser:${key}:[DEFAULT]`;
          tx.objectStore("firebaseLocalStorage").put({
            fbase_key: name,
            value: {
              uid: "test-user", email: "t@example.com", displayName: "Asha Rao", emailVerified: true, isAnonymous: false, providerData: [],
              stsTokenManager: { refreshToken: "r", accessToken: token, expirationTime: Date.now() + 3600e3 },
              createdAt: "0", lastLoginAt: "0", apiKey: key, appName: "[DEFAULT]",
            },
          });
          tx.oncomplete = () => { open.result.close(); resolve(); };
        };
      }),
    { key: API_KEY, token: idToken() },
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible({ timeout: 30_000 });
});

const eaten = async (page) => Number((await page.locator('section[aria-label*="kilocalories eaten"]').getAttribute("aria-label")).match(/^([\d,]+)/)[1].replace(/,/g, ""));

test("logs with the server unreachable, and it survives a reload and shows in History", async ({ page }) => {
  test.setTimeout(90_000);
  await page.getByLabel("Describe what you ate").fill("2 rotis and a bowl of dal for lunch");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add to Lunch", exact: true }).click();
  await expect(page.getByText(/Added 2 items/)).toBeVisible({ timeout: 10_000 });
  expect(await eaten(page)).toBe(439);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => eaten(page), { timeout: 20_000 }).toBe(439);

  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("button", { name: /^Today/ })).toContainText("439", { timeout: 20_000 });
});

test("an entry added to an older day lands on that day", async ({ page }) => {
  test.setTimeout(90_000);
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByRole("button", { name: "Go to today" })).toBeVisible();
  await page.getByLabel("Describe what you ate").fill("2 idli");
  await page.keyboard.press("Enter");
  await page.locator("button", { hasText: /^Add to / }).last().click();
  await expect.poll(() => eaten(page)).toBe(117);
  const day = await page.locator('button[aria-current="date"]').getAttribute("aria-label");
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Go to today" }).click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.locator('button[aria-current="date"]')).toHaveAttribute("aria-label", new RegExp(`${day.split(",")[1].trim()}.*117`));
});

test("the AI handles what the device can't, and dry oats never price a cooked bowl", async ({ page }) => {
  await page.getByLabel("Describe what you ate").fill("a big bowl of oats");
  await page.keyboard.press("Enter");
  const card = page.getByRole("button", { name: "Add to Breakfast", exact: true });
  await expect(card).toBeVisible();
  await expect(page.getByText("175 kcal")).toBeVisible(); // 250 g cooked, not 973 kcal of dry oats
  await page.getByText("Discard").click();

  await page.getByLabel("Describe what you ate").fill("a typo thing I ate");
  await page.keyboard.press("Enter");
  await expect(page.getByText("210 kcal")).toBeVisible(); // energy rebuilt from macros
});

test("upstream errors are explained without leaking them", async ({ page }) => {
  await page.getByLabel("Describe what you ate").fill("overload stew");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "busy right now" })).toBeVisible();
  await expect(page.getByText("secret-123")).toHaveCount(0);
});

test("chat knows the user's day", async ({ page }) => {
  test.setTimeout(90_000);
  await page.getByLabel("Describe what you ate").fill("100g paneer");
  await page.keyboard.press("Enter");
  await page.locator("button", { hasText: /^Add to / }).last().click();
  await expect(page.getByText(/Added Paneer/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Open AI chat" }).click();
  await expect(page.getByRole("heading", { name: "Chat" })).toBeVisible();
  await page.getByLabel("Describe what you ate").fill("how much protein have I had?");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/You've had 19 of \d+ g\./)).toBeVisible({ timeout: 40_000 });
  // The saved history finishes loading late here. It must not wipe the exchange.
  await page.waitForTimeout(12_000);
  await expect(page.getByText("how much protein have I had?")).toHaveCount(1);
  await expect(page.getByText(/You've had 19 of/)).toHaveCount(1);
});

test("a photo becomes separate, editable items", async ({ page }) => {
  await page.getByRole("button", { name: "Scan a meal or barcode" }).click();
  await page.locator('input[type="file"]').setInputFiles("public/icons/icon-512.png");
  await expect(page.getByText("Here's what I see")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Portion size for Raita in grams")).toHaveValue("80");
  await page.getByLabel("Remove Raita").click();
  await page.locator("button", { hasText: /^Add to / }).last().click();
  await expect.poll(() => eaten(page), { timeout: 10_000 }).toBe(710); // biryani from the database: 222 x 3.2
});

test("deleting an account needs a recent sign-in", async ({ request }) => {
  const res = await request.delete("/api/account", { headers: { Authorization: `Bearer ${idToken({ authAge: 3600 })}` } });
  expect(res.status()).toBe(403);
  expect((await res.json()).code).toBe("reauth");
});

test("a barcode photo is read on the device and looked up", async ({ page }) => {
  let asked = null;
  await page.route("**/api/off?*", (r) => {
    asked = new URL(r.request().url()).searchParams.get("barcode");
    return r.fulfill({ json: { products: [{ code: asked, name: "Masala Noodles", brand: "Test", servingLabel: "1 pack (70 g)", servingGrams: 70, per100g: { calories: 427, protein: 8, carbs: 63, fat: 15, fiber: 3 } }] } });
  });
  await page.getByRole("button", { name: "Scan a meal or barcode" }).click();
  await page.locator('input[type="file"]').setInputFiles("tests/e2e/fixtures/barcode.png");
  const sheet = page.getByRole("dialog", { name: "Masala Noodles" });
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  expect(asked).toBe("8901058000290");
  await expect(sheet.getByText("299")).toBeVisible(); // 70 g of 427
});
