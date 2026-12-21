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

export function dailyStreakSummary(dates: string[], now = new Date()) {
  const today = studyDate(now).getTime();
  const todayKey = dayKey(today);
  const keys = [...new Set(dates.filter((date) => date <= todayKey))].sort();
  const studied = new Set(keys);
  let best = 0, run = 0, prior = "";
  for (const key of keys) {
    const previousDay = dayKey(Date.parse(key) - DAY_MS);
    run = prior === previousDay ? run + 1 : 1;
    best = Math.max(best, run);
    prior = key;
  }
  const studiedToday = studied.has(todayKey);
  // A streak remains active until the end of the current study day.
  let current = 0;
  for (let date = studiedToday ? today : today - DAY_MS; studied.has(dayKey(date)); date -= DAY_MS) current++;
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dayKey(today - (6 - index) * DAY_MS);
    return { date, studied: studied.has(date), isToday: date === todayKey };
  });
  return { current, best, studiedToday, today: todayKey, week, totalDays: keys.length };
}

export type DailyStreakSummary = ReturnType<typeof dailyStreakSummary>;
