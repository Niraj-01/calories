import { expect, test } from "@playwright/test";

const kcalLeft = async (page) => Number((await page.locator('section[aria-label*="kilocalories eaten"]').getAttribute("aria-label")).match(/^([\d,]+)/)[1].replace(/,/g, ""));

test.beforeEach(async ({ page }) => {
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  await page.goto("/?demo=1");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([]);
});

test("logs a sentence, updates the ring, and undo takes it back", async ({ page }) => {
  const before = await kcalLeft(page);
  await page.getByLabel("Describe what you ate").fill("2 rotis and a bowl of dal for dinner");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add to Dinner", exact: true }).click();
  await expect(page.getByText(/Added 2 items, 439 kcal/)).toBeVisible();
  expect(await kcalLeft(page)).toBe(before + 439);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => kcalLeft(page)).toBe(before);
});

test("says so when it can't place a food, instead of dropping it", async ({ page }) => {
  await page.getByLabel("Describe what you ate").fill("2 rotis and zorblax");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "zorblax" })).toBeVisible();
  await expect(page.getByText("Roti", { exact: true }).first()).toBeVisible();
});

test("search, choose a portion, edit it, delete it", async ({ page }) => {
  const before = await kcalLeft(page);
  await page.getByRole("button", { name: "Add food to Dinner" }).click();
  await page.getByLabel("Search foods").fill("palak panner");
  await page.getByRole("dialog").getByRole("button", { name: /Palak paneer/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Palak paneer" });
  await sheet.getByRole("button", { name: "Add to Dinner" }).click();
  await expect.poll(() => kcalLeft(page)).toBe(before + 279);

  await page.getByRole("button", { name: /^Dinner, 279/ }).click();
  await page.getByRole("button", { name: /^Palak paneer/ }).click();
  const edit = page.getByRole("dialog", { name: "Palak paneer" });
  await edit.getByRole("spinbutton").fill("300");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => kcalLeft(page)).toBe(before + 558);

  await page.getByRole("button", { name: /^Palak paneer/ }).click();
  await page.getByRole("button", { name: "Delete Palak paneer" }).click();
  await expect.poll(() => kcalLeft(page)).toBe(before);
});

test("logs to a past day picked from the calendar", async ({ page }) => {
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: "Previous month" }).click();
  await page.getByRole("button", { name: /\b10 / }).first().click();
  await expect(page.getByRole("button", { name: "Go to today" })).toBeVisible();
  const before = await kcalLeft(page);
  await page.getByLabel("Describe what you ate").fill("2 idli");
  await page.keyboard.press("Enter");
  await page.locator("button", { hasText: /^Add to / }).last().click();
  await expect.poll(() => kcalLeft(page)).toBe(before + 117);
  await page.getByRole("button", { name: "Go to today" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("saves a meal and logs it again in one tap", async ({ page }) => {
  await page.getByRole("button", { name: /^Breakfast,/ }).click();
  await page.getByRole("button", { name: "Save as a meal" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Poha and chai");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved "Poha and chai"/)).toBeVisible();
  const before = await kcalLeft(page);
  await page.getByRole("button", { name: "Add food to Snacks" }).click();
  await page.getByRole("tab", { name: "Saved meals" }).click();
  await page.getByRole("button", { name: /Poha and chai/ }).click();
  await expect.poll(() => kcalLeft(page)).toBeGreaterThan(before + 300);
});

test("a custom food logs the calories it was given", async ({ page }) => {
  await page.getByRole("link", { name: "Foods" }).click();
  await page.getByRole("button", { name: "New food" }).click();
  await page.getByLabel("Name").fill("Mess thali");
  await page.getByLabel("Calories").fill("720");
  await page.getByLabel("Protein (g)").fill("22");
  await page.getByRole("button", { name: "Add food" }).click();
  await expect(page.getByRole("button", { name: /Mess thali/ })).toBeVisible();
  await page.getByRole("link", { name: "Today" }).click();
  const before = await kcalLeft(page);
  await page.getByRole("button", { name: "Add food to Dinner" }).click();
  await page.getByLabel("Search foods").fill("mess");
  await page.getByRole("button", { name: /Mess thali/ }).click();
  await page.getByRole("dialog", { name: "Mess thali" }).getByRole("button", { name: "Add to Dinner" }).click();
  await expect.poll(() => kcalLeft(page)).toBe(before + 720);
});

test("settings recalculate, save, and show up on Today", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).last().click();
  await page.getByRole("button", { name: "Lose" }).click();
  await page.getByRole("button", { name: "High protein" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();
  await page.getByRole("link", { name: "Today" }).click();
  await expect(page.getByLabel("Macros")).toContainText("/ 145 g"); // 1,930 kcal at 30%
});

test("dark mode sticks and is applied before paint", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).last().click();
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("insights and every range render", async ({ page }) => {
  await page.goto("/dashboard"); // old address still works
  await expect(page).toHaveURL(/insights/);
  for (const r of ["7 days", "3 months", "1 year", "30 days"]) {
    await page.getByRole("button", { name: r }).click();
    await expect(page.getByRole("heading", { name: "Top foods" })).toBeVisible();
  }
});

test("keyboard: focus stays in the sheet, Escape closes it, focus returns", async ({ page }) => {
  const opener = page.getByRole("button", { name: "Add food to Dinner" });
  await opener.click();
  await expect(page.getByLabel("Search foods")).toBeFocused();
  for (let i = 0; i < 40; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(opener).toBeFocused();
});
