"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Trophy } from "lucide-react";
import type { streakHistory } from "@/lib/daily-streak";
import { useStudyDay } from "@/components/useStudyDay";

const fullDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const daysLabel = (n: number) => n === 1 ? "1 day" : n + " days";
const monthOf = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
const monthDate = (month: number, day = 1) => new Date(Date.UTC(Math.floor(month / 12), month % 12, day));

// Browser and server locales can use different spacing for formatRange.
function rangeLabel(start: string, end: string) {
  const last = fullDate.format(new Date(end));
  if (start === end) return last;
  if (start.slice(0, 7) === end.slice(0, 7)) return Number(start.slice(8)) + "–" + last;
  return fullDate.format(new Date(start)) + " – " + last;
}

export default function StreakCalendar({ summary, runs }: ReturnType<typeof streakHistory>) {
  useStudyDay(summary.today);
  const last = monthOf(summary.today);
  const first = monthOf(runs.at(-1)?.start ?? summary.today);
  const [chosen, setChosen] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(8);
  const calendar = useRef<HTMLElement>(null);
  const month = Math.min(last, Math.max(first, chosen ?? last));
  const start = monthDate(month);
  const offset = (start.getUTCDay() + 6) % 7;
  const monthKey = start.toISOString().slice(0, 7);
  const days = Array.from({ length: monthDate(month + 1, 0).getUTCDate() }, (_, i) => {
    const date = monthKey + "-" + String(i + 1).padStart(2, "0");
    const run = runs.find(item => item.start <= date && item.end >= date);
    return { date, run };
  });

  function changeMonth(next: number) {
    setChosen(next === last ? null : next);
    setSelected(null);
  }

  return <>
    <p className="streak-description">Save one answer each day to build your streak. A new day starts at midnight (UTC+8).</p>
    <dl className="streak-totals">
      <div><dt>Current streak</dt><dd>{daysLabel(summary.current)}</dd></div>
      <div><dt>Best streak</dt><dd>{daysLabel(summary.best)}</dd></div>
      <div><dt>Days studied</dt><dd>{summary.totalDays}</dd></div>
    </dl>
    <div className="history-layout">
      <section className="report-panel month-panel" ref={calendar} aria-label="Study calendar">
        <div className="month-switch">
          <button className="icon-button" aria-label="Previous month" disabled={month === first} onClick={() => changeMonth(month - 1)}><ChevronLeft size={18} /></button>
          <select aria-label="Study month" value={month} onChange={e => changeMonth(Number(e.target.value))}>
            {Array.from({ length: last - first + 1 }, (_, i) => <option key={last - i} value={last - i}>{monthName.format(monthDate(last - i))}</option>)}
          </select>
          <button className="icon-button" aria-label="Next month" disabled={month === last} onClick={() => changeMonth(month + 1)}><ChevronRight size={18} /></button>
        </div>
        <div className="history-month" key={monthKey}>
          {weekdays.map(label => <span key={label}>{label}</span>)}
          {days.map(({ date, run }, i) => {
            const today = date === summary.today;
            const label = fullDate.format(new Date(date)) + (run ? " · Studied · " + daysLabel(run.days) + " in a row" : date > summary.today ? " · Upcoming" : " · No saved activity");
            return <time key={date} dateTime={date} title={label} aria-label={label}
              aria-current={today ? "date" : undefined} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              data-future={date > summary.today} data-studied={!!run} data-highlight={run?.start === selected}
              data-before={!!run && date > run.start && i > 0 && (offset + i) % 7 !== 0}
              data-after={!!run && date < run.end && i < days.length - 1 && (offset + i) % 7 !== 6}>
              <span>{i + 1}</span>
            </time>;
          })}
        </div>
        <div className="month-caption">
          <span aria-live="polite">{daysLabel(days.filter(day => day.run).length)} studied in {monthName.format(start)}</span>
          {month !== last && <button type="button" onClick={() => changeMonth(last)}>Today</button>}
        </div>
        <div className="streak-key"><span>Studied</span><span>Today</span></div>
      </section>
      <section className="report-panel runs">
        <h2>Study streaks</h2>
        {runs.length === 0 ? <>
          <p>Your first streak will appear here when you save an answer.</p>
          <Link className="button button-primary" href="/">Start learning</Link>
        </> : <>
          <p className="helper">{summary.studiedToday ? "Today counts toward your streak." : summary.current ? "Study today to keep your streak going." : "Study today to start a new streak."}</p>
          <ol>
            {runs.slice(0, limit).map((run, i) => {
              const active = i === 0 && summary.current > 0;
              const best = run.days === summary.best;
              return <li key={run.start}>
                <button type="button" aria-pressed={selected === run.start} onClick={() => {
                  changeMonth(monthOf(run.end));
                  setSelected(run.start);
                  calendar.current?.scrollIntoView({ block: "nearest" });
                }}>
                  <span><strong>{daysLabel(run.days)}</strong>
                    {active && <small><Flame size={14} />Current</small>}
                    {best && <small><Trophy size={14} />Best</small>}
                  </span>
                  <span>{rangeLabel(run.start, run.end)}</span>
                  <ChevronRight size={18} />
                </button>
              </li>;
            })}
          </ol>
          {limit < runs.length && <button className="button button-secondary" onClick={() => setLimit(limit + 8)}>Show older streaks</button>}
        </>}
      </section>
    </div>
  </>;
}
