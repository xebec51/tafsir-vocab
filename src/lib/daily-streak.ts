export const STUDY_TIME_ZONE = "Asia/Singapore";
const DAY_MS = 86_400_000;
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDY_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
});

export function studyDateKey(date: Date) {
  const parts = dayFormatter.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function studyDate(date: Date) {
  return new Date(`${studyDateKey(date)}T00:00:00.000Z`);
}

function dayKey(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function streakHistory(dates: string[], now = new Date()) {
  const today = studyDate(now).getTime();
  const todayKey = dayKey(today);
  const keys = [...new Set(dates.filter((date) => date <= todayKey))].sort();
  const studied = new Set(keys);
  const runs: { start: string; end: string; days: number }[] = [];
  let best = 0;
  for (const key of keys) {
    const previous = runs.at(-1);
    if (previous && previous.end === dayKey(Date.parse(key) - DAY_MS)) {
      previous.end = key;
      previous.days++;
    } else {
      runs.push({ start: key, end: key, days: 1 });
    }
    best = Math.max(best, runs.at(-1)!.days);
  }
  const studiedToday = studied.has(todayKey);
  // A streak ending yesterday remains active until midnight in Singapore.
  const latest = runs.at(-1);
  const current = latest && latest.end >= dayKey(today - DAY_MS) ? latest.days : 0;
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dayKey(today - (6 - index) * DAY_MS);
    return { date, studied: studied.has(date), isToday: date === todayKey };
  });
  return { summary: { current, best, studiedToday, today: todayKey, week, totalDays: keys.length }, runs: runs.reverse() };
}

export function dailyStreakSummary(dates: string[], now = new Date()) {
  return streakHistory(dates, now).summary;
}

export type DailyStreakSummary = ReturnType<typeof dailyStreakSummary>;
