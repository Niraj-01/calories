import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const scheme of ["light", "dark"]) {
  test(`no accessibility violations, ${scheme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const scan = async (where) => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect.soft(violations.map((v) => `${where}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message || "")).join(" | ")}`)).toEqual([]);
    };
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Try the demo/ })).toBeVisible();
    await scan("login");
    await page.getByRole("button", { name: /Try the demo/ }).click();
    await expect(page.getByText("Fits what's left")).toBeVisible();
    await page.getByRole("button", { name: /^Breakfast,/ }).click();
    await page.waitForTimeout(400);
    await scan("today");
    await page.getByRole("button", { name: "Add food to Dinner" }).click();
    await page.getByLabel("Search foods").fill("dal");
    await page.waitForTimeout(500);
    await scan("add");
    await page.keyboard.press("Escape");
    for (const [path, ready] of [["/history", "On target"], ["/insights", "Top foods"], ["/my-foods", "Protein shake"], ["/settings", "Your goal"], ["/chat", "Say what you ate"], ["/privacy", "Contact"]]) {
      await page.goto(path);
      await expect(page.getByText(ready).first()).toBeVisible();
      await page.waitForTimeout(500);
      await scan(path);
    }
  });
}

test("opens and logs with no connection at all", async ({ page, context }) => {
  await page.goto("/?demo=1");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.goto("/");
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  // Every lazy screen is fetched while idle; wait until that settles.
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.getByLabel("Describe what you ate").fill("3 idli and sambar");
  await page.keyboard.press("Enter");
  await page.locator("button", { hasText: /^Add to / }).last().click();
  await expect(page.getByText(/Added 2 items/)).toBeVisible();
});

test("nothing scrolls sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 640 });
  await page.goto("/?demo=1");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  for (const path of ["/", "/history", "/insights", "/my-foods", "/settings"]) {
    await page.goto(path);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
