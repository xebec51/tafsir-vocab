export type DayResult = { day: string; total: number; correct: number; xp: number };

export function studyReport(rows: DayResult[], today: string) {
  const byDate = new Map(rows.map(row => [row.day, row]));
  const days = Array.from({ length: 28 }, (_, i) => {
    const day = new Date(Date.parse(today) - (27 - i) * 86400000).toISOString().slice(0, 10);
    return byDate.get(day) ?? { day, total: 0, correct: 0, xp: 0 };
  });
  function week(start: number) {
    const group = days.slice(start, start + 7);
    const total = group.reduce((sum, d) => sum + d.total, 0);
    const correct = group.reduce((sum, d) => sum + d.correct, 0);
    return {
      total, correct, accuracy: total ? Math.round(100 * correct / total) : null,
      xp: group.reduce((sum, d) => sum + d.xp, 0),
      active: group.filter(d => d.total > 0).length
    };
  }
  const weeks = [0, 7, 14, 21].map(start => ({ ...week(start), firstDay: days[start].day }));
  return { days, weeks, current: week(21), previous: week(14) };
}
