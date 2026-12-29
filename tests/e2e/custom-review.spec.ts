import { expect, test } from "@playwright/test";

test("learners choose pages, lessons or ayahs, filter the words and start a set", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let session: { kind: string; wordIds: number[] } | null = null;
  await page.route("**/api/study-sessions", (route) => {
    session = route.request().postDataJSON();
    return route.fulfill({ json: { id: "preview", words: [] } });
  });
  await page.goto("/");
  await page.getByRole("link", { name: /Choose what to review/ }).click();
  await expect(page.getByRole("heading", { name: "Choose what to review" })).toBeVisible();
  const start = page.getByRole("button", { name: "Start quiz" });
  await expect(start).toBeDisabled();

  await page.getByRole("button", { name: "Page 262, unit 1" }).click();
  await page.getByRole("button", { name: "Page 263, unit 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "20 words" })).toBeVisible();
  await page.getByRole("button", { name: "10", exact: true }).click();
  await page.getByRole("button", { name: "Shuffled" }).click();
  await start.click();
  await expect(page).toHaveURL(/pages=262,263&count=10&mix=\d+$/);
  await expect(page.getByRole("heading", { name: "Pages 262–263" })).toBeVisible();
  await expect(page.locator(".review-card .choice").first()).toBeVisible();
  expect(session!.kind).toBe("REVIEW");
  expect(session!.wordIds).toHaveLength(10);

  // The selection survives a change, and lessons from two pages combine.
  await page.getByRole("link", { name: "Change" }).click();
  await expect(page.getByRole("button", { name: "Page 263, unit 2" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Lessons", exact: true }).click();
  await page.getByRole("button", { name: "Lesson 2", exact: true }).click();
  await page.getByLabel("Mushaf page").selectOption("3");
  await page.getByRole("button", { name: "Lesson 1", exact: true }).click();
  await expect(page.getByText("Page 262, lesson 2 · Page 264, lesson 1")).toBeVisible();
  await page.getByRole("group", { name: "How many" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Mushaf", exact: true }).click();
  await page.getByRole("button", { name: "Flashcards" }).click();
  await expect(page).toHaveURL(/lessons=262\.2,264\.1&view=cards$/);
  await expect(page.locator(".deck-progress")).toHaveAttribute("aria-valuemax", "12");

  // A plain visit restores the last selection; ayah numbers are corrected.
  await page.goto("/review?scope=custom");
  await expect(page.getByText("Page 262, lesson 2 · Page 264, lesson 1")).toBeVisible();
  await page.getByRole("button", { name: "Ayahs", exact: true }).click();
  await page.getByLabel("To ayah").fill("500");
  await page.getByLabel("To ayah").blur();
  await expect(page.getByLabel("To ayah")).toHaveValue("99");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
