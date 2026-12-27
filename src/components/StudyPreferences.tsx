"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { applyPreferences, defaults, preferenceKey, readPreferences, type Preferences } from "@/lib/preferences";

const PreferencesContext = createContext({ prefs: defaults, update: (_changes: Partial<Preferences>) => {} });
export const usePreferences = () => useContext(PreferencesContext);

export function StudyPreferences({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(defaults);
  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (event?.key && event.key !== preferenceKey) return;
      const saved = readPreferences();
      applyPreferences(saved);
      setPrefs(saved);
    };
    sync();
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
    };
  }, []);

  function update(changes: Partial<Preferences>) {
    const next = { ...prefs, ...changes };
    setPrefs(next);
    applyPreferences(next);
    try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Session only */ }
  }
  return <PreferencesContext.Provider value={{ prefs, update }}>{children}</PreferencesContext.Provider>;
}

const fields: [keyof Preferences, string, string[], string][] = [
  ["goal", "Daily study goal", ["5", "10", "15", "30"], " min"],
  ["arabic", "Arabic text", ["90", "100", "115", "130"], "%"],
  ["translation", "Translation text", ["90", "100", "115", "130"], "%"],
  ["speed", "Audio speed", ["0.75", "1", "1.25", "1.5"], "×"],
  ["motion", "Motion", ["system", "reduced"], ""]
];

export function PreferenceControls() {
  const { prefs, update } = usePreferences();
  return <section className="settings-panel preference-panel" id="study-settings">
    <h2>Study preferences</h2>
    {fields.map(([key, label, values, suffix]) => <fieldset key={key}>
      <legend>{label}</legend>
      <div className="switch-row">{values.map(value =>
        <button type="button" key={value} aria-pressed={prefs[key] === value} onClick={() => update({ [key]: value })}>
          {value.charAt(0).toUpperCase() + value.slice(1)}{suffix}
        </button>)}</div>
    </fieldset>)}
    <div className="reading-sample"><span className="arabic" lang="ar" dir="rtl">الحِجْر</span><span className="meaning">Al-Hijr</span></div>
    <p className="helper">Study time is saved on this device. The timer pauses when you leave the tab or after 90 seconds without activity.</p>
  </section>;
}
