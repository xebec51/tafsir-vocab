export const preferenceKey = "tv.study.v2";
export const defaults = {
  arabic: "100", translation: "100", speed: "1",
  motion: "system", goal: "10", view: "list", autoplay: "off"
};
export type Preferences = typeof defaults;

export function readPreferences(): Preferences {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(preferenceKey) || "{}") };
  } catch { return defaults; }
}

export function applyPreferences(p: Preferences) {
  const root = document.documentElement;
  root.dataset.motion = p.motion;
  root.style.setProperty("--arabic-scale", String(Number(p.arabic) / 100));
  root.style.setProperty("--translation-scale", String(Number(p.translation) / 100));
}
