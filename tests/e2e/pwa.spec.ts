import { expect, test } from "@playwright/test";

// The service worker is registered only by a production build (npm run build && npm start).
test.use({ serviceWorkers: "allow", viewport: { width: 390, height: 844 } });

test("the app is installable and serves its icons", async ({ page, request }) => {
  await page.goto("/settings");
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(manifestUrl!)).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"]).toBe("image/png");
    const png = await response.body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
  }
  expect((await request.get("/favicon.ico")).ok()).toBe(true);
  expect((await request.get("/icons/apple-touch-icon.png")).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "Install app" })).toBeVisible();
});

test("opened pages stay readable offline and other pages explain the problem", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const saved = (path: string) => page.evaluate(async (target) => Boolean(await (await caches.open("tv-pages")).match(target, { ignoreVary: true })), path);
  await expect.poll(() => saved("/"), { timeout: 20000 }).toBe(true);

  // In-app navigation, which loads no full page of its own.
  await page.locator(".mobile-nav").getByRole("link", { name: "Sentences" }).click();
  await page.waitForURL("**/sentences");
  await expect.poll(() => saved("/sentences"), { timeout: 20000 }).toBe(true);

  await context.setOffline(true);
  await expect(page.locator(".offline-notice")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Juz 14 vocabulary" })).toBeVisible();
  await expect(page.locator(".offline-notice")).toBeVisible();
  await page.goto("/streak");
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
  await page.getByRole("link", { name: "Sentence pages" }).click();
  await expect(page.getByRole("heading", { name: "Sentence Translation" })).toBeVisible();

  await context.setOffline(false);
  await expect(page.locator(".offline-notice")).toBeHidden();
});

test("signing in removes pages saved for the previous learner", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => caches.has("tv-pages")), { timeout: 20000 }).toBe(true);
  await page.goto("/auth?next=/settings");
  await page.route("**/api/auth/login", (route) => route.fulfill({ json: { ok: true } }));
  await page.getByLabel("Email or username").fill("learner");
  await page.getByLabel("Password").fill("not-a-real-password");
  await page.locator(".auth-form button").click();
  await page.waitForURL((url) => url.pathname === "/settings");
  expect(await page.evaluate(async () => Boolean(await (await caches.open("tv-pages")).match("/", { ignoreVary: true })))).toBe(false);
});
