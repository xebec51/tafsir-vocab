/** The page cache name is shared with public/sw.js. */
const PAGE_CACHE = "tv-pages";
const INSTALL_EVENT = "tv:install-changed";
const DISMISSED_KEY = "tv.install-dismissed.v1";
const SAVE_INTERVAL = 6 * 60 * 60 * 1000;

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallWindow = Window & { __tvInstall?: InstallPrompt | null };
export type InstallState = "unknown" | "installed" | "ready" | "ios" | "manual";

// Chrome can offer installation before React starts, so <head> keeps the event.
export const INSTALL_INIT_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__tvInstall=e;dispatchEvent(new Event(${JSON.stringify(INSTALL_EVENT)}))})`;

export function installState(): InstallState {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if ((window as InstallWindow).__tvInstall) return "ready";
  // iPadOS reports itself as a Mac, but only an iPad has a touch screen.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  return "manual";
}

export function subscribeToInstall(onChange: () => void) {
  const installed = () => { (window as InstallWindow).__tvInstall = null; onChange(); };
  window.addEventListener(INSTALL_EVENT, onChange);
  window.addEventListener("appinstalled", installed);
  return () => {
    window.removeEventListener(INSTALL_EVENT, onChange);
    window.removeEventListener("appinstalled", installed);
  };
}

export async function promptInstall() {
  const prompt = (window as InstallWindow).__tvInstall;
  if (!prompt) return;
  // Each browser prompt can be used only once.
  (window as InstallWindow).__tvInstall = null;
  await prompt.prompt();
  window.dispatchEvent(new Event(INSTALL_EVENT));
}

export function installDismissed() {
  try { return localStorage.getItem(DISMISSED_KEY) === "1"; } catch { return false; }
}

export function dismissInstall() {
  try { localStorage.setItem(DISMISSED_KEY, "1"); } catch { /* Hidden until the next visit */ }
}

/** Saved pages show one learner's progress, so a change of account removes them. */
export async function clearSavedPages() {
  try { await caches.delete(PAGE_CACHE); } catch { /* Cache storage is unavailable */ }
}

const OFFLINE_PAGES = /^\/(?:$|sentences(?:\/\d+)?$|learn\/14\/\d+$|tafsir-notes\/\d+\/\d+$)/;
const lastSaved = new Map<string, number>();

/** In-app navigation never requests the full page, so ask the service worker to keep a copy. */
export async function savePageForOffline(path: string) {
  if (!("serviceWorker" in navigator) || !navigator.onLine || !OFFLINE_PAGES.test(path.split("?")[0])) return;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  if (Date.now() - (lastSaved.get(path) ?? 0) < SAVE_INTERVAL) return;
  lastSaved.set(path, Date.now());
  const registration = await navigator.serviceWorker.ready;
  registration.active?.postMessage({ type: "save-page", url: path });
}
