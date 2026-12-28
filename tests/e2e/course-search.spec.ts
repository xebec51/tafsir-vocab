import { test, expect } from "@playwright/test";

test("find words across lessons, explore an ayah, and return to the search", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let saved: { occurrenceId: number; saved: boolean } | undefined;
  await page.route("**/api/bookmarks", route => {
    if (route.request().method() === "PUT") saved = route.request().postDataJSON();
    return route.fulfill({ json: saved ?? [] });
  });
  await page.goto("/learn/14/1");
  await page.getByRole("button", { name: "Search this unit" }).click();
  const panel = page.getByRole("dialog", { name: "Search Juz 14" });
  const field = panel.getByRole("searchbox");
  const scope = panel.getByLabel("Search scope");
  const rows = panel.locator(".lookup-row");
  await expect(field).toBeFocused();
  await expect(scope).toHaveValue("1");
  await field.fill("الكتاب");
  await expect(rows.first()).toContainText("Lesson 1", { timeout: 25000 });
  await expect(rows.first()).toContainText("15:1");
  await field.fill("An-Nahl 90");
  await panel.getByRole("button", { name: "Search all units" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("16:90");
  await field.fill("الكتاب");
  await expect(rows).toHaveCount(3);
  await rows.first().click();
  await expect(panel.locator(".lookup-verse button[aria-pressed=true]")).toHaveText("ٱلْكِتَـٰبِ");
  await expect(panel.locator(".lookup-definition")).toContainText("Al Kitab");
  await expect(panel.getByRole("link", { name: "Practice lesson 1" })).toHaveAttribute("href", "/repeat?scope=lesson&unit=1&lesson=1");
  await panel.getByRole("button", { name: "Results", exact: true }).click();
  await expect(field).toHaveValue("الكتاب");
  await field.fill("١٥:٩");
  await field.press("Enter");
  await expect(panel.getByRole("heading")).toHaveText("Al-Hijr 15:9");
  await panel.locator(".lookup-verse button").nth(3).click();
  await expect(panel.locator(".lookup-definition")).toContainText("dhik");
  // This repeated word is taught at its first occurrence, in 15:6.
  await expect(panel.getByRole("link", { name: "Practice lesson 6" })).toBeVisible();
  await panel.locator(".word-bookmark").click();
  await expect(panel.locator(".word-bookmark")).toHaveText("Saved");
  expect(saved?.saved).toBe(true);
  expect(saved?.occurrenceId).toBeGreaterThan(0);
  await expect(panel.getByRole("link", { name: "Open Tafsir Notes" })).toHaveAttribute("href", "/tafsir-notes/15/9");
  expect(await panel.locator(".lookup-scroll").evaluate(el => el.scrollWidth === el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).not.toBeVisible();
  await expect(page).toHaveURL(/learn\/14\/1$/);
});

test("search keeps the active lesson and retries a failed initial request", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/course-search", route => ++requests === 1 ? route.fulfill({ status: 503 }) : route.continue());
  await page.goto("/learn/14/1?lesson=1");
  await page.getByRole("button", { name: "Flashcards", exact: true }).click();
  await page.getByRole("button", { name: "Next card" }).click();
  await page.keyboard.press("Control+k");
  const panel = page.getByRole("dialog", { name: "Search Juz 14" });
  await panel.getByRole("searchbox").fill("dhikr");
  await panel.getByRole("button", { name: "Try again" }).click();
  await expect(panel.locator(".lookup-row").first()).toBeVisible({ timeout: 25000 });
  await panel.getByRole("searchbox").fill("peringatan");
  await expect(panel.locator(".lookup-row").first()).toBeVisible();
  await panel.getByRole("searchbox").press("ArrowRight");
  await panel.getByRole("button", { name: "Close search" }).click();
  await expect(page.locator(".deck-tools")).toContainText("2 of 6");
  expect(requests).toBe(2);
});
