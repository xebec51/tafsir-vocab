import { prisma } from "@/lib/prisma";
import { dailyStreakSummary, studyDate, studyDateKey } from "@/lib/daily-streak";
import type { Prisma } from "@prisma/client";

export async function ensureLearner(learnerId: string) {
  return prisma.learner.upsert({
    where: { id: learnerId },
    update: {},
    create: { id: learnerId, displayName: "Learner" }
  });
}

export function dailyStudyData(learnerId: string, now = new Date()) {
  return { learnerId, studyDate: studyDate(now) };
}

export async function getDailyStreak(learnerId: string, lastStudyDate?: Date | null, now = new Date(), db: Prisma.TransactionClient = prisma) {
  const days = await db.dailyStudy.findMany({ where: { learnerId }, select: { studyDate: true } });
  const keys = days.map((day) => day.studyDate.toISOString().slice(0, 10));
  // Keep legacy activity visible during rolling deployments.
  if (lastStudyDate) keys.push(studyDateKey(lastStudyDate));
  return dailyStreakSummary(keys, now);
}

export function hasStudiedToday(date: Date | null | undefined) {
  return Boolean(date && studyDateKey(date) === studyDateKey(new Date()));
}

export function nextStreak(lastStudyDate: Date | null, currentStreak: number, now = new Date()) {
  const todayKey = studyDateKey(now);
  if (!lastStudyDate) return 1;
  const lastKey = studyDateKey(lastStudyDate);
  if (lastKey === todayKey) return Math.max(1, currentStreak);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return lastKey === studyDateKey(yesterday) ? currentStreak + 1 : 1;
}
