"use client";

import Link from "next/link";
import { Check, ChevronRight, Flame } from "lucide-react";
import type { DailyStreakSummary } from "@/lib/daily-streak";
import { useStudyDay } from "./useStudyDay";

const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });

export default function DailyStreak({ streak }: { streak: DailyStreakSummary }) {
  useStudyDay(streak.today);
  const message = streak.studiedToday ? "Today's streak is complete"
    : streak.current > 0 ? "Practice today to keep your streak going" : "Practice today to start your streak";

  return <section className="daily-streak-card" aria-labelledby="daily-streak-title">
    <div className="daily-streak-overview">
      <span className={`daily-streak-icon ${streak.current ? "active" : ""}`}><Flame size={24} aria-hidden="true" /></span>
      <div>
        <h2 id="daily-streak-title"><strong>{streak.current}</strong> day streak</h2>
        <p>{message}</p>
      </div>
      <div className="daily-streak-best"><strong>{streak.best}</strong><span>Best streak</span></div>
    </div>
    <ol className="daily-streak-week" aria-label="Study activity for the last seven days">
      {streak.week.map((day) => {
        const date = new Date(`${day.date}T00:00:00Z`);
        const label = `${dateLabel.format(date)}: ${day.studied ? "studied" : "not studied"}${day.isToday ? ", today" : ""}`;
        return <li key={day.date} className={`${day.studied ? "studied" : ""} ${day.isToday ? "today" : ""}`} aria-label={label} aria-current={day.isToday ? "date" : undefined}>
          <span>{weekday.format(date)}</span>
          <span className="daily-streak-day" aria-hidden="true">{day.studied ? <Check size={18} strokeWidth={3} /> : <span>{date.getUTCDate()}</span>}</span>
        </li>;
      })}
    </ol>
    <div className="daily-streak-help"><span>Resets at midnight (UTC+8)</span><Link href="/streak">Streak history <ChevronRight size={16} /></Link></div>
  </section>;
}
