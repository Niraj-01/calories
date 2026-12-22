import { expect, test } from "@playwright/test";

test("a new user is asked, not guessed at, and gets a matching plan", async ({ page }) => {
  await page.goto("/privacy");
  await page.evaluate(() => {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("calo:demo-on", "1");
    localStorage.setItem("calo:demo:v1", JSON.stringify({ settings: {}, logs: {}, myFoods: [], savedMeals: [], chat: [], seededOn: day }));
  });
  await page.goto("/");
  const next = page.getByRole("button", { name: "Continue" });
  await expect(page.getByRole("heading", { name: "What's your goal?" })).toBeVisible();
  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: /Lose weight/ }).click();
  await next.click();
  await page.getByRole("button", { name: "Female" }).click();
  await page.getByLabel("Age").fill("22");
  await page.getByLabel("Height").fill("162");
  await page.getByLabel("Weight").fill("68");
  await next.click();
  await page.getByRole("button", { name: /^Moderate/ }).click();
  await next.click();
  await page.getByRole("button", { name: "Vegetarian", exact: true }).click();
  await next.click();
  await expect(page.getByText("1,800 kcal a day")).toBeVisible();
  await page.getByRole("button", { name: "Start tracking" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  // The same answers must read back in Settings. They used to be saved under
  // names Settings didn't look for, and opening it reset the goal.
  await page.getByRole("link", { name: "Settings", exact: true }).last().click();
  await expect(page.getByRole("button", { name: "Lose" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Calories a day")).toHaveValue("1800");
  await expect(page.getByLabel("Activity")).toHaveValue("1.55");
  await expect(page.getByRole("button", { name: "Veg", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();
});
