/* TafsirVocab service worker. Raise VERSION when this file's caching rules change. */
const VERSION = "v1";
const SHELL = `tv-shell-${VERSION}`;
const STATIC = `tv-static-${VERSION}`;
// Also cleared by the app on sign-in and sign-out (src/lib/pwa.ts), because pages show personal progress.
const PAGES = "tv-pages";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_STATIC = 200;
const MAX_PAGES = 60;
const SAVED_AT = "x-tv-saved-at";
const OFFLINE_URL = "/offline.html";

const PRIVATE_PATHS = /^\/(?:admin|auth|setup|sentences\/practice)(?:\/|$)/;
// Read-only reference text that stays useful offline once it has been opened.
const REFERENCE_API = /^\/api\/(?:tafsir\/\d+\/\d+|words\/\d+\/explanation)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL)
    .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"]))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL, STATIC, PAGES];
    for (const key of await caches.keys()) if (key.startsWith("tv-") && !keep.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(staticFile(request));
  else if (request.mode === "navigate") event.respondWith(page(event));
  else if (REFERENCE_API.test(url.pathname)) event.respondWith(reference(event));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "save-page") event.waitUntil(savePage(event.data.url).catch(() => {}));
});

async function trim(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key);
}

async function staticFile(request) {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

async function store(url, response) {
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT, String(Date.now()));
  const copy = new Response(await response.blob(), { status: response.status, headers });
  const cache = await caches.open(PAGES);
  await cache.delete(url, { ignoreVary: true });
  await cache.put(url, copy);
  await trim(PAGES, MAX_PAGES);
}

async function savedCopy(url) {
  const cache = await caches.open(PAGES);
  const saved = await cache.match(url, { ignoreVary: true });
  if (!saved) return undefined;
  if (Date.now() - Number(saved.headers.get(SAVED_AT)) <= MAX_AGE) return saved;
  await cache.delete(url, { ignoreVary: true });
  return undefined;
}

function canSave(url, response) {
  return response.ok && !response.redirected && !PRIVATE_PATHS.test(new URL(url).pathname)
    && (response.headers.get("content-type") ?? "").includes("text/html");
}

async function page(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (canSave(request.url, response)) event.waitUntil(store(request.url, response.clone()).catch(() => {}));
    return response;
  } catch {
    return (await savedCopy(request.url)) ?? (await caches.match(OFFLINE_URL)) ?? Response.error();
  }
}

async function reference(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.ok) event.waitUntil(store(request.url, response.clone()).catch(() => {}));
    return response;
  } catch {
    return (await savedCopy(request.url)) ?? Response.error();
  }
}

/** Saves a page reached by in-app navigation, with the scripts, styles and fonts it needs. */
async function savePage(target) {
  const url = new URL(target, self.location.origin);
  if (url.origin !== self.location.origin || PRIVATE_PATHS.test(url.pathname)) return;
  const response = await fetch(url.href, { credentials: "same-origin" });
  if (!canSave(url.href, response)) return;
  const html = await response.clone().text();
  await store(url.href, response);

  const cache = await caches.open(STATIC);
  const add = async (path) => {
    const request = new Request(path);
    const saved = await cache.match(request);
    if (saved) return saved;
    const file = await fetch(request);
    if (file.ok) await cache.put(request, file.clone());
    return file;
  };
  const files = new Set([...html.matchAll(/(?:\/_next\/)?(static\/(?:chunks|css|media)\/[^"'\\\s?)]+)/g)].map((match) => `/_next/${match[1]}`));
  for (const path of files) {
    const file = await add(path).catch(() => null);
    if (!file?.ok || !path.endsWith(".css")) continue;
    const css = await file.clone().text();
    for (const [, font] of css.matchAll(/url\(["']?(\/_next\/static\/media\/[^"')]+)/g)) await add(font).catch(() => {});
  }
  await trim(STATIC, MAX_STATIC);
}
