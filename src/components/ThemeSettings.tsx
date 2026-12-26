"use client";

import { useSyncExternalStore } from "react";
import { Check, Palette } from "lucide-react";
import { readThemePreference, saveThemePreference, subscribeToTheme, type ThemePreference } from "@/lib/theme";

const themes: Array<{ value: ThemePreference; label: string; detail: string }> = [
  { value: "system", label: "Device default", detail: "Follow your device’s light or dark setting" },
  { value: "light", label: "Light", detail: "Dark text on a light background" },
  { value: "dark", label: "Dark", detail: "Light text on a dark background" }
];

export default function ThemeSettings() {
  const preference = useSyncExternalStore(subscribeToTheme, readThemePreference, () => "system" as const);

  return <section className="settings-panel">
    <div className="settings-panel-heading"><span className="settings-panel-icon"><Palette size={20} /></span><div><h2>Appearance</h2><p>Choose how TafsirVocab looks on this device.</p></div></div>
    <fieldset className="accent-options">
      <legend>Theme</legend>
      {themes.map((item) => <label key={item.value} className={`accent-option ${preference === item.value ? "selected" : ""}`}>
        <input type="radio" name="theme" value={item.value} checked={preference === item.value} onChange={() => saveThemePreference(item.value)} />
        <span className="accent-option-copy"><strong>{item.label}</strong><small>{item.detail}</small></span>
        {preference === item.value ? <Check size={19} aria-hidden="true" /> : null}
      </label>)}
    </fieldset>
  </section>;
}
