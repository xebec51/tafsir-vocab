"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { readResolvedTheme, saveThemePreference, subscribeToTheme } from "@/lib/theme";

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, readResolvedTheme, () => "light" as const);
  const next = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;

  return <button className="icon-button" type="button" onClick={() => saveThemePreference(next)} aria-label={label} title={label}>
    {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
  </button>;
}
