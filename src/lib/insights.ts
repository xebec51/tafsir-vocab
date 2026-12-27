import { prisma } from "./prisma";
import { studyDate, studyDateKey } from "./daily-streak";
import { dailyStreakSummary } from "./daily-streak";
import { studyReport, type DayResult } from "./study-report";

type Recall = { label: string; total: number; correct: number };

export async function getInsights(learnerId: string, now = new Date()) {
  const since = new Date(studyDate(now).getTime() - (27 * 24 + 8) * 3600000);
  const where = { learnerId };
  const masteryCounts = prisma.wordProgress.groupBy({ by: ["masteryLevel"], where, _count: true });
  const firstReviews = prisma.studySession.groupBy({ by: ["unitNumber", "lesson"], where: { learnerId, kind: "CHECKPOINT", status: "COMPLETED" }, _min: { completedAt: true } });
  const [daily, recall, levels, hardest, best, pages, studyDays, checkpoints] = await prisma.$transaction([
    prisma.$queryRaw<DayResult[]>`
      SELECT to_char("createdAt" + interval '8 hours', 'YYYY-MM-DD') AS day,
        count(*)::int AS total, count(*) FILTER (WHERE correct)::int AS correct,
        sum("xpAwarded")::int AS xp
      FROM (
        SELECT "createdAt", correct, "xpAwarded" FROM "Attempt"
          WHERE "learnerId" = ${learnerId} AND "createdAt" >= ${since}
        UNION ALL
        SELECT "createdAt", correct, "xpAwarded" FROM "SentenceQuizAttempt"
          WHERE "learnerId" = ${learnerId} AND "createdAt" >= ${since}
      ) a GROUP BY 1`,
    prisma.$queryRaw<Recall[]>`
      SELECT coalesce(a."exerciseType", o.surah::text) AS label,
        count(*)::int AS total, count(*) FILTER (WHERE a.correct)::int AS correct
      FROM "Attempt" a LEFT JOIN "WordOccurrence" o ON a."occurrenceId" = o.id
      WHERE a."learnerId" = ${learnerId}
      GROUP BY GROUPING SETS ((a."exerciseType"), (o.surah))`,
    masteryCounts,
    prisma.wordProgress.findMany({ where: { learnerId, wrongCount: { gt: 0 } },
      select: { lexemeId: true, wrongCount: true, lexeme: { select: { arabicDisplay: true, englishPrimary: true } } },
      orderBy: [{ wrongCount: "desc" }, { lexemeId: "asc" }], take: 5 }),
    prisma.$queryRaw<{ accuracy: number | null; speed: number | null; perfect: number }[]>`
      SELECT max(accuracy) AS accuracy, min(speed) AS speed,
        count(*) FILTER (WHERE accuracy = 1)::int AS perfect
      FROM (
        SELECT avg(a.correct::int)::float8 AS accuracy,
          avg(a."responseTimeMs") FILTER (WHERE a.correct AND a."responseTimeMs" > 0)::float8 AS speed
        FROM "StudySession" s JOIN "Attempt" a ON a."studySessionId" = s.id
        WHERE s."learnerId" = ${learnerId} AND s.status = 'COMPLETED' AND s.kind = 'LESSON'
        GROUP BY s.id
      ) sessions`,
    prisma.page.findMany({ where: { juzId: 14 }, select: { coreWordCount: true,
      pageProgress: { where, select: { completed: true, lessonCount: true, reviewedLessons: true } } } }),
    prisma.dailyStudy.findMany({ where, select: { studyDate: true } }),
    firstReviews
  ]);
  const streak = dailyStreakSummary(studyDays.map(day => day.studyDate.toISOString().slice(0, 10)), now);
  const remaining = pages.reduce((count, page) => {
    const [progress] = page.pageProgress;
    if (progress?.completed) return count;
    const lessons = Math.max(1, Math.ceil(page.coreWordCount / 6), progress?.lessonCount ?? 0);
    return count + Math.max(0, lessons - (progress?.reviewedLessons ?? 0));
  }, 0);
  const recent = checkpoints.filter(row => row._min.completedAt && row._min.completedAt >= since).length;
  const estimate = recent ? Math.ceil(remaining * 28 / recent) : null;
  return { ...studyReport(daily, studyDateKey(now)), recall, levels, hardest, best: best[0], streak,
    units: pages.filter(p => p.pageProgress[0]?.completed).length, estimate, remaining };
}
