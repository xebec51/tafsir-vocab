import { expect, test } from "@playwright/test";

test("dashboard, study settings and report on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator(".chapter .path-unit")).toHaveCount(20, { timeout: 20000 });
  await page.locator(".study-goal").click();
  await page.getByRole("button", { name: "15 min", exact: true }).click();
  await page.getByRole("button", { name: "Reduced" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await page.goto("/insights");
  await expect(page.locator(".study-goal")).toContainText("/ 15 min");
  await expect(page.locator(".calendar-day")).toHaveCount(28);
  await expect(page.locator(".achievements li")).toHaveCount(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("flashcards, keyboard quiz and results without writing learner attempts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/study-sessions**", route => route.fulfill({ json: { id: "preview", words: [], xpAwarded: 10 } }));
  await page.goto("/learn/14/1?lesson=1");
  const cards = page.locator(".vocab-card");
  await cards.first().waitFor();
  const words = await cards.evaluateAll(items => items.map(card => ({
    ar: card.querySelector(".arabic-word")!.textContent!,
    en: card.querySelector(".meaning")!.textContent!
  })));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Flashcards").click();
  const face = page.locator(".flash-face");
  await face.click();
  await expect(face).toContainText(words[0].en);
  await button("Again").click();
  await expect(face).toContainText(words[1].ar);
  await face.click();
  await button("Got it").click();
  await expect(page.locator(".deck-tools")).toContainText("1 of " + (words.length - 1));
  await page.keyboard.press("ArrowRight");
  await expect(face).toContainText(words[3].ar);
  await button("List").click();
  await page.locator(".lesson-continue").click();
  for (const word of words) {
    await page.locator(".match-column").first().getByText(word.ar, { exact: true }).first().click();
    await page.locator(".match-column").last().getByText(word.en, { exact: true }).first().click();
  }
  await button("Continue to quiz").click();
  await page.keyboard.press("f");
  await expect(page.locator(".app-header")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-header")).toBeVisible();
  for (let i = 0; i < words.length * 3 + 1; i++) {
    const prompt = await page.locator(".prompt-arabic, .prompt-english").innerText();
    const word = words.find(w => w.ar === prompt || w.en === prompt)!;
    const answers = await page.locator(".choice > span:nth-child(2)").allTextContents();
    const correct = answers.indexOf(prompt === word.ar ? word.en : word.ar);
    expect(correct).toBeGreaterThanOrEqual(0);
    await page.keyboard.press(String(1 + (i === 0 ? (correct + 1) % answers.length : correct)));
    await expect(page.locator(i === 0 ? ".feedback-bad" : ".feedback-good")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator(".feedback")).toHaveCount(0);
  }
  await expect(page.locator(".result-card")).toBeVisible();
  await expect(page.locator(".result-gains")).toContainText("+" + (words.length * 4 + 1) * 10 + " XP");
  await page.locator(".mistake-list summary").click();
  await expect(page.locator(".mistake-list > .mistake-row")).toHaveCount(1);
  await button("Flashcards").click();
  await expect(page.locator(".mistake-list .deck-tools")).toContainText("1 of 1");
});

test("streak history opens from Learn and Insights for a new learner", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ["/", "/insights"]) {
    await page.goto(path);
    await page.getByRole("link", { name: "Streak history" }).click();
    await expect(page.getByRole("heading", { name: "Streak history" })).toBeVisible();
    await expect(page.locator(".history-month time[aria-current=date]")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Start learning" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});
