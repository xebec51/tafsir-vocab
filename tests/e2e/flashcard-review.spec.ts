import { expect, test } from "@playwright/test";

test("page cards and filtered bookmark decks work without starting a graded quiz", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const sessions: string[] = [];
  await page.route("**/api/study-sessions**", route => {
    sessions.push(route.request().url());
    return route.fulfill({ json: { id: "preview", words: [] } });
  });
  await page.goto("/learn/14/1");
  // Each Playwright context starts with a new, anonymous learner.
  expect(await (await page.request.get("/api/bookmarks")).json()).toEqual([]);
  const saved = new Set<number>();
  page.on("request", request => {
    if (request.method() === "PUT" && request.url().endsWith("/api/bookmarks")) {
      const body = request.postDataJSON();
      if (body.saved) saved.add(body.occurrenceId);
    }
  });
  try {
    await page.getByRole("link", { name: "Page flashcards" }).click();
    await expect(page.locator(".deck-progress")).toHaveAttribute("aria-valuenow", "0");
    await page.locator(".flash-face").click();
    for (const name of ["Again", "Got it"]) {
      const button = page.getByRole("button", { name, exact: true });
      await expect.poll(() => button.evaluate(element => {
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
      })).toBe(true);
    }
    await page.locator(".flash-face").click();
    const bookmark = page.locator(".flashcard .word-bookmark");
    await bookmark.click();
    await expect(bookmark).toHaveText("Saved");
    const first = await page.locator(".flash-content .arabic").innerText();
    await page.goto("/repeat?scope=unit&unit=2&view=cards");
    await bookmark.click();
    await expect(bookmark).toHaveText("Saved");
    await page.goto("/review?scope=saved");
    await page.getByRole("link", { name: "Flashcards (2)" }).click();
    await expect(page.locator(".deck-tools")).toContainText("1 of 2");
    await page.getByRole("link", { name: "Back to bookmarks" }).click();
    await page.getByRole("link", { name: /Page 262/ }).click();
    await page.getByRole("link", { name: "Flashcards (1)" }).click();
    const face = page.locator(".flash-face");
    await expect(face).toContainText(first);
    await expect(face.locator(".meaning")).toHaveCount(0);
    await face.click();
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await face.click();
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(page.locator(".deck-finished")).toContainText("Card reviewed");
    expect(sessions).toEqual([]);
    await page.getByRole("link", { name: "Start quiz" }).click();
    await expect(page.locator(".review-card")).toBeVisible();
    expect(sessions).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  } finally {
    for (const occurrenceId of saved) {
      await page.request.put("/api/bookmarks", { data: { occurrenceId, saved: false } });
    }
  }
});

test("ayah and sentence cards keep translations hidden until revealed", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ["/learn/14/1/ayah?lesson=1", "/sentences/262"]) {
    await page.goto(route);
    await page.getByRole("button", { name: "Flashcards", exact: true }).click();
    const face = page.locator(".flash-face");
    await expect(face.locator(".meaning")).toHaveCount(0);
    await face.click();
    await expect(face.locator(".meaning")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(page.locator(".deck-progress")).toHaveAttribute("aria-valuenow", "1");
  }
});

test("Tafsir cards keep the ayah context and preserve an unfinished explanation", async ({ page }) => {
  await page.route("**/api/practice", route => route.fulfill({ json: { words: [{
    lexemeId: 1, occurrenceId: 1, location: "15:1:3", verseKey: "15:1",
    arabic: "آيات", contextArabic: "الر تلك آيات الكتاب وقرآن مبين", english: "verses", alternatives: []
  }] } }));
  await page.goto("/tafsir-practice");
  const draft = page.getByLabel("Your explanation");
  await draft.fill("A draft");
  await page.getByRole("button", { name: "Flashcards", exact: true }).click();
  await expect(page.locator(".deck .quiz-context-target")).toHaveText("آيات");
  await expect(page.locator(".flash-face")).not.toContainText("verses");
  await page.locator(".flash-face").click();
  await expect(page.locator(".flash-face .meaning")).toHaveText("verses");
  await page.getByRole("button", { name: "Explain", exact: true }).click();
  await expect(draft).toHaveValue("A draft");
});
