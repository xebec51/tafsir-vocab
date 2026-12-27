"use client";

import Link from "next/link";
import { Check, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "./AccountProvider";
import { usePreferences } from "./StudyPreferences";
import { studyDateKey } from "@/lib/daily-streak";

const tick = "tv:study-time";
function timeKey(user: string) {
  return "tv.time." + user + "." + studyDateKey(new Date());
}
function readSeconds(key: string) {
  try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; }
}

export function StudyTimer() {
  const pathname = usePathname();
  const account = useAccount();
  useEffect(() => {
    if (account === null || !/^\/(insights|learn|repeat|review|sentences|tafsir-practice|tafsir-notes|weak-words)(\/|$)/.test(pathname)) return;
    const user = account ? account.id : "guest";
    let last = Date.now();
    const active = () => { last = Date.now(); };
    const events = ["pointerdown", "keydown", "scroll", "focus"];
    events.forEach(type => window.addEventListener(type, active, true));
    const id = window.setInterval(() => {
      if (document.hidden || !document.hasFocus() || Date.now() - last > 90000) return;
      const activeDeck = document.querySelector(".deck")?.getClientRects().length;
      if (!activeDeck && !document.querySelector(".lesson-stack, .exercise-card, .notes-sections, .competition-workspace, .memorization-sheet, .sentence-group, .ayah-word-chip, .practice-shell")) return;
      if (!activeDeck && document.querySelector(".result-card, .empty-state, .deck-finished")) return;
      const key = timeKey(user);
      try {
        localStorage.setItem(key, String(readSeconds(key) + 1));
        window.dispatchEvent(new Event(tick));
      } catch { /* Storage disabled */ }
    }, 1000);
    return () => {
      clearInterval(id);
      events.forEach(type => window.removeEventListener(type, active, true));
    };
  }, [pathname, account]);
  return null;
}

export default function StudyGoal() {
  const account = useAccount();
  const { prefs } = usePreferences();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (account === null) return;
    const refresh = () => setSeconds(readSeconds(timeKey(account ? account.id : "guest")));
    refresh();
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener(tick, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener(tick, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [account]);
  const minutes = Math.floor(seconds / 60);
  const goal = Number(prefs.goal);
  return <Link className="study-goal" href="/settings#study-settings" title="Active study time on this device · Change goal">
    {minutes >= goal ? <Check size={18} /> : <Timer size={18} />}
    <span>{minutes >= goal ? "Goal reached" : "Daily goal"}</span>
    <span className="progress-track"><span style={{ width: Math.min(100, seconds / (goal * 60) * 100) + "%" }} /></span>
    <strong>{minutes}:{String(seconds % 60).padStart(2, "0")} / {goal} min</strong>
  </Link>;
}
