import { expect, test } from "@playwright/test";

test("follows the device theme until the learner chooses one, then remembers it", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (/hydrat|did not match/i.test(message.text())) problems.push(message.text()); });
  const html = page.locator("html");
  const themeColor = page.locator('meta[name="theme-color"]');

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(themeColor).toHaveAttribute("content", "#141c18");

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("radio", { name: /^Light/ })).toBeChecked();
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(themeColor).toHaveCount(1);
  await expect(themeColor).toHaveAttribute("content", "#ffffff");

  await page.getByRole("radio", { name: /^Device default Follow your device’s light/ }).check();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.goto("/auth");
  await expect(html).toHaveAttribute("data-theme", "dark");
  expect(problems).toEqual([]);
});
