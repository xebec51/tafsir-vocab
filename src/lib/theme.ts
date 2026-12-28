export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_KEY = "tv.theme.v1";
export const THEME_CHANGED_EVENT = "tv:theme-changed";
export const DARK_QUERY = "(prefers-color-scheme: dark)";
// Matches the header, so the phone status bar and header read as one surface.
export const THEME_COLORS: Record<ResolvedTheme, string> = { light: "#ffffff", dark: "#141c18" };

export function parseThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}

// Runs in <head> so the saved theme is applied before the first paint.
export const THEME_INIT_SCRIPT = `(function(){var p=null;try{p=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}`
  + `var t=p==="light"||p==="dark"?p:matchMedia(${JSON.stringify(DARK_QUERY)}).matches?"dark":"light";`
  + `document.documentElement.dataset.theme=t;var m=document.createElement("meta");m.name="theme-color";m.id="theme-color";`
  + `m.content=${JSON.stringify(THEME_COLORS)}[t];document.head.appendChild(m)})()`;

// Keeps the choice for this page when storage is unavailable.
let unsavedPreference: ThemePreference | null = null;

export function readThemePreference(): ThemePreference {
  if (unsavedPreference) return unsavedPreference;
  try { return parseThemePreference(window.localStorage.getItem(THEME_KEY)); } catch { return "system"; }
}

export function readResolvedTheme(): ResolvedTheme {
  return resolveTheme(readThemePreference(), window.matchMedia(DARK_QUERY).matches);
}

function applyTheme() {
  const theme = readResolvedTheme();
  document.documentElement.dataset.theme = theme;
  document.getElementById("theme-color")?.setAttribute("content", THEME_COLORS[theme]);
}

export function saveThemePreference(preference: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_KEY, preference);
    unsavedPreference = null;
  } catch { unsavedPreference = preference; }
  window.dispatchEvent(new Event(THEME_CHANGED_EVENT));
}

export function subscribeToTheme(onChange: () => void) {
  const update = () => { applyTheme(); onChange(); };
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null) update();
  };
  const systemTheme = window.matchMedia(DARK_QUERY);
  window.addEventListener(THEME_CHANGED_EVENT, update);
  window.addEventListener("storage", onStorage);
  systemTheme.addEventListener("change", update);
  return () => {
    window.removeEventListener(THEME_CHANGED_EVENT, update);
    window.removeEventListener("storage", onStorage);
    systemTheme.removeEventListener("change", update);
  };
}
