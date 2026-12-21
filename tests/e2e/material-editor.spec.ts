import { test, expect, type APIRequestContext, type Locator } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { hashPassword } from "../../src/lib/password";
import sentenceSource from "../fixtures/sentence-source.json";

type Content = {
  english: string;
  indonesian: string;
  alternatives: string[];
  explanation: string;
  source: string;
  sourceUrl: string;
};

// Run through scripts/with-env.mjs with the same DATABASE_URL as the preview server.
// Never infer permission to write to a remote database from a missing URL.
function requireTestDatabase() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the preview server's validation database.");
  const host = new URL(process.env.DATABASE_URL).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host) && process.env.SENTENCE_TEST_DATABASE !== "1") {
    throw new Error("Use localhost or explicitly set SENTENCE_TEST_DATABASE=1 for an isolated validation database.");
  }
}

async function login(request: APIRequestContext, username: string, password: string, expectedId: string) {
  // The context's request client shares its cookie jar with the browser.
  const response = await request.post("/api/auth/login", { data: { email: username, password } });
  expect(response.status(), "Fixture account should sign in successfully").toBe(200);
  expect((await response.json()).user.id).toBe(expectedId);
}

async function fillContent(dialog: Locator, content: Content) {
  await dialog.getByLabel("English", { exact: true }).fill(content.english);
  await dialog.getByLabel("Indonesian", { exact: true }).fill(content.indonesian);
  await dialog.getByRole("textbox", { name: /^Accepted alternatives/ }).fill(content.alternatives.join("\n"));
  await dialog.getByLabel("Explanation", { exact: true }).fill(content.explanation);
  await dialog.getByLabel("Source", { exact: true }).fill(content.source);
  await dialog.getByRole("textbox", { name: /^Source URL/ }).fill(content.sourceUrl);
}

test("admin material drafts, publication, restoration and conflicts preserve live content", async ({ page, context }, testInfo) => {
  test.setTimeout(240000);
  requireTestDatabase();
  const db = new PrismaClient();
  const token = randomUUID().replace(/-/g, "");
  const prefix = `material_e2e_${token}`;
  const adminId = `${prefix}_admin`;
  const normalId = `${prefix}_normal`;
  const segmentId = `${prefix}_sentence`;
  const adminUsername = `me_admin_${token}`;
  const normalUsername = `me_user_${token}`;
  const password = randomBytes(32).toString("base64url");
  const apiUrl = `/api/admin/materials/SENTENCE/${segmentId}`;
  const editorUrl = `/admin/materials?kind=SENTENCE&id=${encodeURIComponent(segmentId)}`;
  const original: Content = {
    english: `These are the verses of the Book. Original fixture ${token}.`,
    indonesian: "Inilah ayat-ayat Kitab.",
    alternatives: ["These are the signs of the Scripture."],
    explanation: "Private material editor E2E fixture.",
    source: "E2E reference fixture",
    sourceUrl: "https://quran.com/15/1",
  };
  const edited: Content = {
    english: `These are the verses of the Scripture. Published fixture ${token}.`,
    indonesian: "Inilah ayat-ayat Kitab yang jelas.",
    alternatives: ["These are verses of the clear Book.", "These are the signs of the clear Scripture."],
    explanation: "Edited explanation with a second line.\nPreserve the source Arabic.",
    source: "Reviewed E2E reference",
    sourceUrl: "https://quran.com/15/1?translations=131",
  };
  const documentWhere = { kind_targetId: { kind: "SENTENCE", targetId: segmentId } };
  let createdVerseId: number | undefined;

  try {
    await test.step("create only private accounts and one uniquely ordered sentence", async () => {
      const existingVerse = await db.verse.findUnique({ where: { surah_ayahNumber: { surah: 15, ayahNumber: 1 } } });
      const verse = existingVerse ?? await db.verse.create({ data: { surah: 15, ayahNumber: 1, arabicText: sentenceSource[0].arabic } });
      if (!existingVerse) createdVerseId = verse.id;
      const [coursePage, passwordHash] = await Promise.all([
        db.page.findUniqueOrThrow({ where: { juzId_mushafPage: { juzId: 14, mushafPage: 262 } } }),
        hashPassword(password),
      ]);
      const order = randomInt(1_000_000, 2_000_000_000);
      await db.$transaction([
        db.user.createMany({ data: [
          { id: adminId, username: adminUsername, role: "ADMIN", passwordHash, displayName: "Material E2E administrator" },
          { id: normalId, username: normalUsername, role: "USER", passwordHash, displayName: "Material E2E learner" },
        ] }),
        db.sentenceSegment.create({ data: {
          id: segmentId, pageId: coursePage.id, verseId: verse.id,
          segmentOrder: order, verseOrder: order,
          arabicText: verse.arabicText, englishTranslation: original.english,
          indonesianTranslation: original.indonesian, acceptedAnswers: original.alternatives,
          explanation: original.explanation, translationSource: original.source, sourceUrl: original.sourceUrl,
          curationStatus: "READY",
        } }),
      ]);
    });

    await test.step("anonymous and ordinary accounts cannot access or mutate admin material", async () => {
      for (const url of ["/api/admin/materials?kind=SENTENCE&page=262", apiUrl]) {
        expect([401, 403]).toContain((await context.request.get(url)).status());
      }
      const anonymousWrite = await context.request.post(apiUrl, { data: { action: "DRAFT", version: 0, content: edited } });
      expect([401, 403]).toContain(anonymousWrite.status());
      await page.goto(editorUrl);
      await expect(page.getByRole("heading", { name: "Sign in to continue" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", /\/auth\?next=/);

      await login(context.request, normalUsername, password, normalId);
      await page.reload();
      await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      for (const url of ["/api/admin/materials?kind=SENTENCE&page=262", apiUrl]) {
        expect((await context.request.get(url)).status()).toBe(403);
      }
      for (const action of ["DRAFT", "PUBLISH", "ROLLBACK"]) {
        const response = await context.request.post(apiUrl, { data: { action, version: 0, content: edited, revisionId: "unowned-revision" } });
        expect(response.status()).toBe(403);
      }
      expect(await db.materialDocument.count({ where: { kind: "SENTENCE", targetId: segmentId } })).toBe(0);
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(original.english);
    });

    const dialog = page.getByRole("dialog");
    await test.step("administrator opens the deep linked read-only Arabic editor and saves a draft", async () => {
      await login(context.request, adminUsername, password, adminId);
      await page.reload();
      await expect(dialog).toBeVisible({ timeout: 30000 });
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(original.english);
      const arabic = await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } });
      const originalArabic = dialog.getByRole("region", { name: "Original Arabic, read only" });
      await expect(originalArabic.locator('[lang="ar"]')).toHaveText(arabic.arabicText);
      await expect(originalArabic.locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Confirm publication", exact: true })).toHaveCount(0);

      await fillContent(dialog, edited);
      await dialog.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(dialog.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible({ timeout: 30000 });
      const stored = await db.materialDocument.findUniqueOrThrow({ where: documentWhere });
      expect(stored.version).toBe(1);
      expect(stored.draft).toEqual(edited);
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(original.english);

      await page.reload();
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(edited.english, { timeout: 30000 });
      await expect(dialog.getByRole("textbox", { name: /^Accepted alternatives/ })).toHaveValue(edited.alternatives.join("\n"));
      await expect(dialog.getByLabel("Explanation", { exact: true })).toHaveValue(edited.explanation);
    });

    await test.step("publication requires a preview and updates the live sentence", async () => {
      await dialog.getByRole("button", { name: "Preview publication", exact: true }).click();
      const review = dialog.getByRole("region", { name: "Publication review" });
      await expect(review).toBeVisible();
      await expect(review.locator(".material-comparison > div").first().getByText(original.english, { exact: true })).toBeVisible();
      await expect(review.locator(".material-comparison > div").last().getByText(edited.english, { exact: true })).toBeVisible();
      await expect(review.locator(".material-sample").getByText(edited.english, { exact: true })).toBeVisible();
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(original.english);
      await dialog.getByRole("button", { name: "Confirm publication", exact: true }).click();
      await expect(dialog.getByRole("status").filter({ hasText: "Changes published successfully." })).toBeVisible({ timeout: 30000 });
      const live = await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } });
      expect(live).toMatchObject({ englishTranslation: edited.english, indonesianTranslation: edited.indonesian, acceptedAnswers: edited.alternatives, explanation: edited.explanation, translationSource: edited.source, sourceUrl: edited.sourceUrl });
      const stored = await db.materialDocument.findUniqueOrThrow({ where: documentWhere });
      expect(stored).toMatchObject({ version: 2, published: edited, draft: null });
      await page.reload();
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(edited.english, { timeout: 30000 });
    });

    await test.step("history previews and restores the original as a new published version", async () => {
      await dialog.getByRole("button", { name: /^History \(/ }).click();
      const history = dialog.getByRole("region", { name: "Revision history" });
      await expect(history.locator("li")).toHaveCount(3);
      await expect(history.locator("li").filter({ hasText: "DRAFT" }).getByRole("button", { name: "Review restore" })).toBeDisabled();
      await history.locator("li").filter({ hasText: "ORIGINAL" }).getByRole("button", { name: "Review restore" }).click();
      await expect(dialog.getByRole("heading", { name: "Restore revision v0" })).toBeVisible();
      await expect(dialog.locator(".material-comparison > div").last().getByText(original.english, { exact: true })).toBeVisible();
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(edited.english);
      await dialog.getByRole("button", { name: "Confirm restore & publish", exact: true }).click();
      await expect(dialog.getByRole("status").filter({ hasText: "Revision restored and published." })).toBeVisible({ timeout: 30000 });
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(original.english);
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(original.english);
      const stored = await db.materialDocument.findUniqueOrThrow({ where: documentWhere });
      expect(stored).toMatchObject({ version: 3, published: original, draft: null });
      expect(await db.materialRevision.count({ where: { documentId: stored.id, action: "ROLLBACK" } })).toBe(1);
    });

    await test.step("the editor and publication comparison fit a mobile viewport", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await dialog.getByRole("button", { name: "Preview publication", exact: true }).click();
      await expect(dialog.getByRole("region", { name: "Publication review" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      expect(await dialog.locator(".material-dialog-body").evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await testInfo.attach("material-editor-mobile-preview", { body: await page.screenshot({ path: testInfo.outputPath("material-editor-mobile.png") }), contentType: "image/png" });
      await dialog.getByRole("button", { name: "Edit content", exact: true }).click();
    });

    await test.step("concurrent writes produce one conflict and the stale browser keeps its unsaved edits", async () => {
      const latestResponse = await context.request.get(apiUrl);
      expect(latestResponse.status()).toBe(200);
      const latest = await latestResponse.json() as { item: { version: number; content: Content } };
      const candidates = ["First concurrent draft", "Second concurrent draft"].map((text) => ({ ...latest.item.content, english: `${text} ${token}.` }));
      const results = await Promise.all(candidates.map((content) => context.request.post(apiUrl, { data: { action: "DRAFT", version: latest.item.version, content } })));
      expect(results.map((response) => response.status()).sort()).toEqual([200, 409]);
      const winner = candidates[results.findIndex((response) => response.status() === 200)];
      const stored = await db.materialDocument.findUniqueOrThrow({ where: documentWhere });
      expect(stored.version).toBe(latest.item.version + 1);
      expect(stored.draft).toEqual(winner);

      const unsaved = `Preserve this unsaved browser translation ${token}.`;
      await dialog.getByLabel("English", { exact: true }).fill(unsaved);
      await dialog.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(dialog.getByRole("alert")).toContainText("Your edits are preserved", { timeout: 30000 });
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(unsaved);
      const after = await db.materialDocument.findUniqueOrThrow({ where: documentWhere });
      expect(after.version).toBe(stored.version);
      expect(after.draft).toEqual(winner);
      expect((await db.sentenceSegment.findUniqueOrThrow({ where: { id: segmentId } })).englishTranslation).toBe(original.english);

      page.once("dialog", (confirmation) => confirmation.dismiss());
      await dialog.getByRole("button", { name: "Close editor", exact: true }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel("English", { exact: true })).toHaveValue(unsaved);
      page.once("dialog", (confirmation) => confirmation.accept());
      await dialog.getByRole("button", { name: "Close editor", exact: true }).click();
      await expect(dialog).toHaveCount(0);
    });

    await test.step("the mobile library can find the private sentence by search and Mushaf page", async () => {
      await page.getByLabel("Search materials", { exact: true }).fill(token);
      await page.getByLabel("Mushaf page", { exact: true }).fill("262");
      await page.getByRole("button", { name: "Apply filters", exact: true }).click();
      await expect(page.locator(".material-row")).toHaveCount(1, { timeout: 30000 });
      await expect(page.locator(".material-row")).toContainText(original.english);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await testInfo.attach("material-library-mobile", { body: await page.screenshot({ path: testInfo.outputPath("material-library-mobile.png") }), contentType: "image/png" });
    });
    await test.step("a sentence editor can publish directly on the sentence page without broader admin access", async () => {
      await db.user.update({ where: { id: normalId }, data: { role: "SENTENCE_EDITOR" } });
      await login(context.request, normalUsername, password, normalId);
      await page.goto("/sentences/262");
      const card = page.locator(`[data-segment-id="${segmentId}"]`);
      await card.getByRole("button", { name: "Edit translation & answers" }).click();
      await expect(dialog).toBeVisible({ timeout: 30000 });
      await fillContent(dialog, edited);
      await dialog.getByRole("button", { name: "Preview publication" }).click();
      await dialog.getByRole("button", { name: "Confirm publication" }).click();
      await expect(dialog.getByRole("status").filter({ hasText: "Changes published successfully." })).toBeVisible({ timeout: 30000 });
      await dialog.getByRole("button", { name: "Close editor" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(/\/sentences\/262$/);
      await card.getByText("Show translation & source").click();
      await expect(card.getByText(edited.english, { exact: true })).toBeVisible();
      expect((await context.request.get("/api/admin/materials/WORD/1")).status()).toBe(403);
    });
  } finally {
    // Audit records restrict deletion: remove only this target's revisions first.
    // Shared page 262 and verse 15:1 are read-only fixtures and are never deleted.
    try {
      await db.$transaction(async (tx) => {
        await tx.materialRevision.deleteMany({ where: { document: { kind: "SENTENCE", targetId: segmentId } } });
        await tx.materialDocument.deleteMany({ where: { kind: "SENTENCE", targetId: segmentId } });
        await tx.sentenceSegment.deleteMany({ where: { id: segmentId } });
        if (createdVerseId) await tx.verse.delete({ where: { id: createdVerseId } });
        await tx.user.deleteMany({ where: { id: { in: [adminId, normalId] } } });
      });
    } finally {
      await db.$disconnect();
    }
  }
});
